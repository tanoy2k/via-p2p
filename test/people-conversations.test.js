import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { ViaCore } from '../core/service.js';
import { signOwnDevices } from './helpers/own-devices.js';

const pem = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-people-'));
  const core = new ViaCore({ directory: dir, protect: b => b, unprotect: b => b, discovery: false, peerPort: 0, localPort: 0 });
  await core.start();
  core.state.chatIdentity = { ...(core.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  const myPhone = pem();
  await signOwnDevices(core, 'ana', [myPhone]);
  core.state.peers.push(
    { id: 'bob-mac', name: 'MacBook de Bob', chatAlias: 'Bob@MacBook', platform: 'darwin', publicKey: pem(), via: { nick: 'bob' } },
    { id: 'bob-phone', name: 'Pixel de Bob', chatAlias: 'Bob@Pixel', platform: 'android', publicKey: pem(), via: { nick: 'bob' } },
    { id: 'my-phone', name: 'Mi Android', platform: 'android', publicKey: myPhone },
    // Says it is mine (and claims my nick), but my signed map does not list it: security review C1/C2.
    { id: 'impostor', name: 'Mi otro equipo', platform: 'web', publicKey: pem(), via: { nick: 'ana' }, ownDevice: true },
    { id: 'old-friend', name: 'Equipo viejo', platform: 'win32', publicKey: pem() },
  );
  const sent = [];
  core.remoteChat.paired = async (peer, route, opts) => {
    sent.push({ to: peer.id, route, body: opts.body });
    if (core.failFor?.has(peer.id)) throw Error('offline');
    return { ok: true };
  };
  return { core, dir, sent, done: async () => { await core.stop(); await fs.rm(dir, { recursive: true, force: true }); } };
}

test('Personas: un contacto con @apodo es un solo chat; mis equipos y los contactos sin apodo van por separado', async () => {
  const { core, done } = await setup();
  try {
    const devices = core.snapshot().devices;
    const bob = devices.find(d => d.id === '@bob');
    assert.ok(bob, 'Bob aparece como persona');
    assert.deepEqual(bob.devices.map(d => d.id).sort(), ['bob-mac', 'bob-phone']);
    assert.equal(bob.name, 'Bob');
    assert.ok(devices.find(d => d.id === 'my-phone')?.ownDevice, 'un equipo de mi mapa firmado es mío, no una persona');
    assert.equal(core.chat.isOwn(core.state.peers.find(p => p.id === 'impostor')), false, 'decir "soy tuyo" no alcanza');
    assert.ok(!devices.find(d => d.id === '@ana'), 'nadie se vuelve "yo" por usar mi @apodo');
    assert.ok(devices.find(d => d.id === 'old-friend'), 'contacto sin @apodo sigue por equipo');
    assert.equal(devices.some(d => d.id === 'bob-mac' || d.id === 'bob-phone'), false);
  } finally { await done(); }
});

test('Personas: enviar a @bob va a todos sus equipos con el mismo id, y alcanza con que uno lo acepte', async () => {
  const { core, sent, done } = await setup();
  try {
    core.failFor = new Set(['bob-phone']);
    const m = core.chat.send('@bob', 'hola Bob');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(m.peerId, '@bob');
    const toBob = sent.filter(s => s.route === '/peer/message');
    assert.deepEqual(toBob.map(s => s.to).sort(), ['bob-mac', 'bob-phone']);
    assert.equal(new Set(toBob.map(s => s.body.id)).size, 1, 'mismo id en los dos equipos');
    assert.equal(m.status, 'delivered');
    assert.ok(m.fan['bob-mac'] && !m.fan['bob-phone']);
    // The phone comes back: the retry reaches it, and the message shows once.
    core.failFor.clear();
    core.chat.attempts.set(`${m.id}:bob-phone`, 0);
    core.chat.tick();
    await new Promise(r => setTimeout(r, 20));
    assert.ok(m.fan === undefined || m.fan['bob-phone'], 'el teléfono también lo recibió');
    // Sending to a device id of a person lands in the person chat.
    const m2 = core.chat.send('bob-mac', 'otro');
    assert.equal(m2.peerId, '@bob');
  } finally { await done(); }
});

test('Personas: lo que entra por cualquiera de sus equipos queda una vez en el chat de @bob; el historial viejo se muda', async () => {
  const { core, done } = await setup();
  try {
    const mac = core.state.peers.find(p => p.id === 'bob-mac'), phone = core.state.peers.find(p => p.id === 'bob-phone');
    const wireId = crypto.randomUUID();
    core.chat.receive(phone, { id: wireId, text: 'desde el teléfono' });
    core.chat.receive(mac, { id: wireId, text: 'desde el teléfono' }); // fan-out copy through the other device
    const inBob = core.state.messages.filter(m => m.peerId === '@bob' && m.direction === 'in');
    assert.equal(inBob.length, 1);
    assert.equal(inBob[0].via, 'bob-phone');
    // Old per-device history moves into the person chat.
    core.state.messages.push({ id: 'legacy-1', peerId: 'bob-mac', direct: true, direction: 'in', text: 'viejo', at: 1 });
    core.chat.convSig = '';
    core.chat.normalizeConvs();
    const legacy = core.state.messages.find(m => m.id === 'legacy-1');
    assert.equal(legacy.peerId, '@bob');
    assert.equal(legacy.via, 'bob-mac');
    // Reading the person chat marks everything read.
    core.chat.readPeer('@bob');
    assert.ok(core.state.messages.filter(m => m.peerId === '@bob' && m.direction === 'in').every(m => m.readAt));
  } finally { await done(); }
});
