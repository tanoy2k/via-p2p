import test from 'node:test';
import assert from 'node:assert/strict';
import { createZipBuffer, crc32 } from '../core/zip-store.js';
import { Chat } from '../core/chat.js';

test('createZipBuffer creates a valid Store-mode PKZIP archive with feed.json and media', () => {
  const jsonBuf = Buffer.from(JSON.stringify({ schema: 'via.feed.export/1', messages: [{ id: 'm1', text: 'Hola' }] }), 'utf8');
  const imgBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const zip = createZipBuffer([
    { name: 'feed.json', data: jsonBuf },
    { name: 'media/sample.png', data: imgBuf },
  ]);

  // Local file header signature PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // End of central directory signature PK\x05\x06 at tail
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2); // 2 entries
  assert.ok(zip.includes(Buffer.from('feed.json')));
  assert.ok(zip.includes(Buffer.from('media/sample.png')));
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('Chat.clearFeed clears owner channel files+messages, non-owner remote channel self-only, and direct chat', async () => {
  const remoteCalls = [];
  const state = {
    peers: [{ id: 'peer-1', name: 'Motorola' }],
    channels: [
      { id: 'personal', name: 'Espacio privado' },
      { id: 'remote-1', name: 'Canal ajeno', remote: { ownerId: 'peer-1' }, catalog: { messages: [{ id: 'rm1' }], files: [{ id: 'rf1' }] } },
    ],
    messages: [
      { id: 'm-priv', channelId: 'personal', direct: false, text: 'Nota' },
      { id: 'm-dm-out', peerId: 'peer-1', direct: true, direction: 'out', text: 'Enviado' },
      { id: 'm-dm-in', peerId: 'peer-1', direct: true, direction: 'in', text: 'Recibido' },
    ],
    files: [
      { id: 'f-priv', channelId: 'personal', name: 'foto.jpg' },
    ],
    chatEvents: [{ id: 'ev-1', peerId: 'peer-1' }],
    chatPreferences: {},
    pendingDeletes: [],
  };
  const core = {
    state,
    identity: { public: { name: 'Mac' } },
    transfers: new Map(),
    save() {},
    emit() {},
    remoteChat: {
      async paired(p, route, opts) {
        remoteCalls.push({ peerId: p.id, route, body: opts.body });
        return { ok: true };
      },
    },
  };
  const chat = new Chat(core);

  // 1. Owner channel clears messages & files
  const rOwner = await chat.clearFeed({ channelId: 'personal', forEveryone: true });
  assert.equal(rOwner.scope, 'owner');
  assert.equal(rOwner.deletedMessages, 1);
  assert.equal(rOwner.deletedFiles, 1);
  assert.equal(state.files.length, 0);

  // 2. Remote (non-owner) channel clears only local catalog (scope: 'self')
  const rRemote = await chat.clearFeed({ channelId: 'remote-1', forEveryone: true });
  assert.equal(rRemote.scope, 'self');
  assert.equal(state.channels[1].catalog.messages.length, 0);
  assert.equal(state.channels[1].catalog.files.length, 0);

  // 3. Direct chat with forEveryone propagates delete for outgoing messages
  const rDm = await chat.clearFeed({ peerId: 'peer-1', forEveryone: true });
  assert.equal(rDm.scope, 'everyone');
  assert.equal(rDm.deletedMessages, 2);
  assert.equal(state.messages.length, 0);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(remoteCalls.length, 1);
  assert.equal(remoteCalls[0].body.id, 'm-dm-out');
});
