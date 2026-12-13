import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Chat } from '../core/chat.js';
import { buildGiphyGifUrl } from '../core/public-gifs.js';

test('Meme GIF search supports global, regional and trending scopes', () => {
  const regional = buildGiphyGifUrl('', 20, { scope: 'regional', country: 'AR' });
  assert.match(regional.url, /q=memes%20argentina/);
  assert.match(regional.url, /country_code=AR/);
  assert.equal(regional.region, 'AR');
  assert.match(buildGiphyGifUrl('', 20, { scope: 'global' }).url, /q=meme&lang=en/);
  assert.match(buildGiphyGifUrl('', 20, { scope: 'trending' }).url, /\/trending\?/);
});

function makeMockCore(selfName = 'Ana@Mac') {
  const peer = { id: 'peer-1', name: 'Moto Edge', publicKey: 'pk' };
  const sentCalls = [];
  const core = {
    identity: { public: { name: selfName } },
    state: {
      peers: [peer],
      messages: [],
      chatPreferences: {},
      chatIdentity: { person: 'Ana', device: 'Mac', handle: 'ana' },
      chatEvents: [],
      pendingDeletes: [],
      agents: [],
    },
    save() {},
    emit() {},
    remoteChat: {
      async paired(_peer, route, opts) {
        sentCalls.push({ route, body: opts?.body });
        return { ok: true };
      },
    },
  };
  return { core, peer, sentCalls };
}

test('Chat supports E2EE quoted replies (replyTo), instant clipboard kind, and bidirectional reactions', async () => {
  const { core, peer, sentCalls } = makeMockCore();
  const chat = new Chat(core);

  // 1. Incoming clipboard message + quoted reply
  const incomingRes = chat.receive(peer, {
    id: 'remote-clip-1',
    text: '123456',
    kind: 'clipboard',
    alias: 'Ana@Android',
    at: Date.now(),
  });
  assert.equal(incomingRes.ok, true);
  const inMsg = core.state.messages[0];
  assert.equal(inMsg.kind, 'clipboard');
  assert.equal(inMsg.text, '123456');

  // 2. Outgoing quoted reply
  const replyMsg = chat.send('peer-1', '¡Recibido el código!', 'chat', undefined, {
    replyTo: { id: inMsg.id, author: inMsg.author, text: inMsg.text },
  });
  assert.equal(replyMsg.replyTo.id, inMsg.id);
  assert.equal(replyMsg.replyTo.author, 'Ana@Android');
  assert.equal(chat.wire(replyMsg).replyTo.text, '123456');

  // 3. React to incoming message (propagates remoteId over /peer/chat/react)
  chat.reactMessage(inMsg.id, '🔥');
  assert.equal(inMsg.reactions?.self, '🔥');
  await new Promise(r => setTimeout(r, 15));
  const reactCall = sentCalls.find(c => c.route === '/peer/chat/react');
  assert.ok(reactCall);
  assert.equal(reactCall.body.id, 'remote-clip-1');
  assert.equal(reactCall.body.emoji, '🔥');

  // 4. Peer reacts to our outgoing reply, and toggling same emoji removes our reaction
  chat.applyRemoteReaction(peer, { id: replyMsg.id, emoji: '❤️' });
  assert.equal(replyMsg.reactions?.peer, '❤️');

  chat.reactMessage(inMsg.id, '🔥');
  assert.equal(inMsg.reactions, undefined);
});

test('Landing download note and notarization hook are wired cleanly', async () => {
  const [landingSrc, notarizeSrc] = await Promise.all([
    fs.readFile(path.resolve('renderer/landing/index.html'), 'utf8'),
    fs.readFile(path.resolve('scripts/notarize-mac.mjs'), 'utf8'),
  ]);

  assert.match(landingSrc, /desarrollador no verificado/);
  assert.match(notarizeSrc, /notarytool/);
});

test('/api/gifs endpoints exist on the desktop core and on Pages', async () => {
  const [localHttpSrc, pagesBuildSrc] = await Promise.all([
    fs.readFile(path.resolve('core/local-http.js'), 'utf8'),
    fs.readFile(path.resolve('scripts/build-pages.mjs'), 'utf8'),
  ]);
  assert.match(localHttpSrc, /\/api\/gifs/);
  assert.match(pagesBuildSrc, /\/api\/gifs/);
});

