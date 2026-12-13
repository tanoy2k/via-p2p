import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { ViaCore } from '../core/service.js';
import { emptySync, forgetGroupConvs, isGroupConv } from '../core/account-sync.js';

const GROUP = crypto.randomBytes(32).toString('hex');

test('Web mirror: group conversations still mirror between native devices, but the web app skips them and drops old orphan copies without deleting them elsewhere', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-web-groups-'));
  const c = new ViaCore({ directory: dir, protect: (b) => b, unprotect: (b) => b, discovery: false, peerPort: 0, localPort: 0 });
  await c.start();
  try {
    const at = Date.now();
    c.state.messages.push(
      { id: crypto.randomUUID(), remoteId: 'g-1', groupId: GROUP, peerId: `group:${GROUP}`, channelId: 'personal', direct: false, direction: 'in', text: 'hola grupo', author: 'Bob', at },
      { id: 'd-1', peerId: 'bob-mac', channelId: 'personal', direct: true, direction: 'out', text: 'hola Bob', author: 'Ana', at: at + 1 },
    );
    c.deviceSync.scan();
    const puts = c.state.sync.log.filter((e) => e.op === 'msg.put').map((e) => e.data.conv);
    // Desktop and Android have groups: the desktop keeps logging them for its other native devices (docs/groups.md §8).
    assert.ok(puts.includes(`group:${GROUP}`));
    assert.ok(puts.includes('bob-mac'));
  } finally {
    await c.stop();
    await fs.rm(dir, { recursive: true, force: true });
  }

  assert.equal(isGroupConv(`group:${GROUP}`), true);
  assert.equal(isGroupConv('@bob'), false);
  assert.equal(isGroupConv('bob-mac'), false);

  // A browser that already stored a group message as a direct chat (the orphan chat this fixes).
  const state = {
    messages: [
      { id: 'x', remoteId: 'g-1', peerId: `group:${GROUP}`, direct: true, direction: 'in', text: 'hola grupo', at: 1 },
      { id: 'd-1', peerId: 'bob-mac', direct: true, direction: 'out', text: 'hola Bob', at: 2 },
    ],
    sync: { ...emptySync(), known: { [`group:${GROUP}|g-1`]: { r: '{}', read: 0 }, 'bob-mac|d-1': { r: '{}', read: 0 } } },
  };
  assert.equal(forgetGroupConvs(state), 2);
  assert.deepEqual(state.messages.map((m) => m.peerId), ['bob-mac']);
  // Forgotten, not deleted: no known key is left over, so the browser's scan logs no msg.del for the group message.
  assert.deepEqual(Object.keys(state.sync.known), ['bob-mac|d-1']);
  assert.equal(forgetGroupConvs(state), 0);

  // The browser core uses both: it skips group entries and clears old copies before it scans.
  const src = await fs.readFile(new URL('../renderer/v2/modules/browser-core.js', import.meta.url), 'utf8');
  assert.match(src, /if \(!conv \|\| syncLib\.isGroupConv\(conv\)\) return;/);
  assert.match(src, /syncLib\.forgetGroupConvs\(state\)/);
});
