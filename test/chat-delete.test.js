import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Chat } from '../core/chat.js';

function makeMockCore(remoteCalls = []) {
  const peer = { id: 'peer-1', name: 'Motorola' };
  const state = {
    peers: [peer],
    messages: [],
    chatPreferences: {},
    chatIdentity: { person: 'Ana', device: 'Mac' },
    chatEvents: [],
    pendingDeletes: [],
  };
  return {
    state,
    identity: { public: { name: 'Mac' } },
    transfers: new Map(),
    save() {},
    emit() {},
    remoteChat: {
      async paired(p, route, opts) {
        remoteCalls.push({ peerId: p.id, route, body: opts.body });
        return { ok: true, deleted: true };
      },
    },
  };
}

test('Chat.deleteMessage supports delete for me and delete for everyone with remote propagation', async () => {
  const remoteCalls = [];
  const core = makeMockCore(remoteCalls);
  const chat = new Chat(core);

  const m1 = { id: 'msg-local-1', peerId: 'peer-1', direct: true, direction: 'out', text: 'Solo para mí', at: Date.now(), status: 'delivered' };
  const m2 = { id: 'msg-all-2', peerId: 'peer-1', direct: true, direction: 'out', text: 'Para todos', at: Date.now(), status: 'delivered' };
  const m3 = { id: 'msg-in-3', remoteId: 'remote-origin-99', peerId: 'peer-1', direct: true, direction: 'in', text: 'Recibido', at: Date.now() };
  core.state.messages.push(m1, m2, m3);

  const r1 = chat.deleteMessage('msg-local-1', { forEveryone: false });
  assert.equal(r1.deleted, true);
  assert.equal(r1.forEveryone, false);
  assert.equal(remoteCalls.length, 0);
  assert.equal(core.state.messages.some(m => m.id === 'msg-local-1'), false);

  const r2 = chat.deleteMessage('msg-all-2', { forEveryone: true });
  assert.equal(r2.deleted, true);
  assert.equal(r2.forEveryone, true);
  assert.equal(core.state.messages.some(m => m.id === 'msg-all-2'), false);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(remoteCalls.length, 1);
  assert.equal(remoteCalls[0].route, '/peer/chat/delete');
  assert.equal(remoteCalls[0].body.id, 'msg-all-2');
  assert.equal(core.state.pendingDeletes.length, 0);

  const r3 = chat.applyRemoteDelete(core.state.peers[0], { id: 'remote-origin-99' });
  assert.equal(r3.deleted, true);
  assert.equal(core.state.messages.length, 0);
});

test('the relay keeps no account copy to delete messages from: the legacy web action route is gone', async () => {
  const workerSrc = await fs.readFile(path.resolve('infra/relay/worker.js'), 'utf8');
  assert.doesNotMatch(workerSrc, /actionName === 'chat\.delete'/);
  assert.match(workerSrc, /LEGACY_ACCOUNT_ROUTES = new Set\(\[[^\]]*'\/v1\/web\/action'/);
});

test('Chat.deleteMessage deletes private channel messages cleanly', () => {
  const core = makeMockCore();
  const chat = new Chat(core);
  core.state.messages.push({ id: 'priv-1', channelId: 'personal', direct: false, text: 'Nota privada', at: Date.now() });
  const res = chat.deleteMessage('priv-1', { forEveryone: false });
  assert.equal(res.deleted, true);
  assert.equal(core.state.messages.length, 0);
});
