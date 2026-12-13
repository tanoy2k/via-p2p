import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { ViaCore } from '../core/service.js';

async function makeTempCore(name) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `via-pin-test-${name}-`));
  const core = new ViaCore({ directory: dir, protect: b => b, unprotect: b => b, discovery: false, peerPort: 0, localPort: 0 });
  await core.start();
  return { core, dir };
}

test('Chat.pinMessage pins, unpins, enforces idempotency, auto-clears on delete & caps at 25 per thread', async () => {
  const { core, dir } = await makeTempCore('unit');
  try {
    const peerId = 'peer-pin-1';
    core.state.messages.push({
      id: 'm-1',
      direct: true,
      peerId,
      direction: 'out',
      text: 'Clave importante de despliegue',
      at: Date.now() - 5000,
      author: 'Ana',
    });

    // Pin explicitly
    const r1 = core.chat.pinMessage('m-1', { pinned: true });
    assert.equal(r1.ok, true);
    assert.equal(r1.pinned, true);
    assert.equal(typeof r1.pinnedAt, 'number');
    assert.equal(core.state.messages[0].pinned, true);

    // Idempotent re-pin preserves pinned state
    const r2 = core.chat.pinMessage('m-1', { pinned: true });
    assert.equal(r2.pinned, true);

    // Toggle unpin when pinned omitted
    const r3 = core.chat.pinMessage('m-1');
    assert.equal(r3.pinned, false);
    assert.equal(core.state.messages[0].pinned, undefined);

    // Unknown message throws clean error
    assert.throws(() => core.chat.pinMessage('non-existent'), /Mensaje no encontrado/i);

    // Enforce 25 pinned messages limit per thread
    for (let i = 0; i < 26; i++) {
      core.state.messages.push({
        id: `m-cap-${i}`,
        direct: true,
        peerId,
        direction: 'out',
        text: `Nota #${i}`,
        at: Date.now() + i,
        author: 'Ana',
      });
    }
    for (let i = 0; i < 25; i++) {
      const res = core.chat.pinMessage(`m-cap-${i}`, { pinned: true });
      assert.equal(res.pinned, true);
    }
    assert.throws(
      () => core.chat.pinMessage('m-cap-25', { pinned: true }),
      /25 mensajes fijados/i
    );

    // Deleting a pinned message frees a slot and leaves no orphan
    core.chat.deleteMessage('m-cap-0');
    const afterDel = core.chat.pinMessage('m-cap-25', { pinned: true });
    assert.equal(afterDel.pinned, true);
  } finally {
    await core.stop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('Two-core E2EE /peer/chat/pin propagates pin/unpin and rejects foreign peer spoofing', async () => {
  const a = await makeTempCore('alice');
  const b = await makeTempCore('bob');
  try {
    // Pair Alice <-> Bob directly in state (same pattern as remote-approval.test.js)
    const peerB = { ...b.core.me, host: '127.0.0.1', port: b.core.peerPort };
    const peerA = { ...a.core.me, host: '127.0.0.1', port: a.core.peerPort };
    a.core.state.peers.push(peerB);
    b.core.state.peers.push(peerA);

    // Alice sends a message to Bob and Bob receives it
    const sent = {
      id: 'msg-sync-pin-1',
      direct: true,
      peerId: b.core.me.id,
      direction: 'out',
      text: 'Acordate de revisar el release',
      at: Date.now(),
      author: 'Alice',
    };
    a.core.state.messages.push(sent);
    b.core.chat.receive(peerA, a.core.chat.wire(sent));

    const bobMsg = b.core.state.messages.find(m => m.remoteId === sent.id);
    assert.ok(bobMsg, 'Bob should have received Alice message');
    assert.equal(bobMsg.pinned, undefined);

    // Alice pins the message -> propagates over HTTPS /peer/chat/pin to Bob
    const pinRes = a.core.chat.pinMessage(sent.id, { pinned: true });
    assert.equal(pinRes.pinned, true);

    // Wait briefly for async paired POST delivery
    for (let i = 0; i < 20 && !bobMsg.pinned; i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    assert.equal(bobMsg.pinned, true, 'Bob message should be pinned remotely');
    assert.equal(typeof bobMsg.pinnedAt, 'number');

    // Foreign peer cannot unpin Bob's message belonging to Alice
    b.core.chat.applyRemotePin({ id: 'foreign-attacker-id' }, { id: sent.id, pinned: false });
    assert.equal(bobMsg.pinned, true, 'Foreign peer must not mutate Alice thread pins');

    // Alice unpins -> propagates to Bob
    a.core.chat.pinMessage(sent.id, { pinned: false });
    for (let i = 0; i < 20 && bobMsg.pinned; i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    assert.equal(bobMsg.pinned, undefined, 'Bob message should be unpinned remotely');
  } finally {
    await a.core.stop();
    await b.core.stop();
    await fs.rm(a.dir, { recursive: true, force: true });
    await fs.rm(b.dir, { recursive: true, force: true });
  }
});
