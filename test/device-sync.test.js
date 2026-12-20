import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { ViaCore } from '../core/service.js';
import { addressOf } from '../core/remote-crypto.js';
import { signOwnDevices } from './helpers/own-devices.js';

const pem = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });

async function core(name) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `via-sync-${name}-`));
  const c = new ViaCore({ directory: dir, protect: b => b, unprotect: b => b, discovery: false, peerPort: 0, localPort: 0 });
  await c.start();
  c.state.chatIdentity = { ...(c.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  c.remoteChat.paired = async () => ({ ok: true });
  return { c, dir };
}

// Two devices of the same account, wired to each other's account.sync without a relay.
async function pair() {
  const A = await core('a'), B = await core('b');
  // B is linked into A's account: both hold the same signed map, which is what makes them "own" devices.
  const signed = await signOwnDevices(A.c, 'ana', [B.c.me.publicKey]);
  B.c.state.account = { ...(B.c.state.account || {}), signed };
  const asPeer = (x) => ({ id: addressOf(x.c.me.publicKey), name: x === A ? 'Mac' : 'Web', platform: 'web', publicKey: x.c.me.publicKey });
  const aOnB = asPeer(A), bOnA = asPeer(B);
  A.c.state.peers.push(bOnA); B.c.state.peers.push(aOnB);
  A.c.remoteChat.request = async (peer, op, body) => B.c.deviceSync.serve(B.c.state.peers.find(p => p.id === aOnB.id), structuredClone(body));
  B.c.remoteChat.request = async (peer, op, body) => A.c.deviceSync.serve(A.c.state.peers.find(p => p.id === bOnA.id), structuredClone(body));
  const round = async (from) => { const x = from === 'A' ? A : B; x.c.deviceSync.scan(); await x.c.deviceSync.roundWith(x.c.state.peers.find(p => x.c.chat.isOwn(p))); };
  return { A, B, round, done: async () => { for (const x of [A, B]) { await x.c.stop(); await fs.rm(x.dir, { recursive: true, force: true }); } } };
}

test('Sync: el historial y los contactos de un equipo aparecen en el otro equipo de la cuenta', async () => {
  const { A, B, round, done } = await pair();
  try {
    A.c.state.peers.push({ id: 'bob-mac', name: 'Mac de Bob', chatAlias: 'Bob@Mac', publicKey: pem(), via: { nick: 'bob' } });
    const sent = A.c.chat.send('@bob', 'hola Bob');
    A.c.chat.receive(A.c.state.peers.find(p => p.id === 'bob-mac'), { id: crypto.randomUUID(), text: 'hola Ana' });
    for (let i = 0; i < 450; i++) A.c.state.messages.push({ id: `old-${i}`, peerId: '@bob', direct: true, direction: 'out', text: `viejo ${i}`, at: i + 1, status: 'delivered' });
    await round('B');
    const onB = B.c.state.messages.filter(m => m.peerId === '@bob');
    assert.equal(onB.length, 452, 'llega todo, paginado');
    assert.ok(onB.some(m => m.id === sent.id && m.direction === 'out' && m.text === 'hola Bob'));
    assert.ok(onB.some(m => m.direction === 'in' && m.text === 'hola Ana'));
    assert.equal(B.c.state.sync.contacts['@bob'], '@bob', 'B conoce al contacto @bob');
    // No echo: more rounds both ways do not grow the logs.
    const sizes = () => [A.c.state.sync.log.length, B.c.state.sync.log.length].join('/');
    await round('A'); await round('B');
    const before = sizes();
    await round('A'); await round('B'); await round('A');
    assert.equal(sizes(), before, 'sin eco');
  } finally { await done(); }
});

test('Sync: reacciones, leídos y borrados viajan en los dos sentidos', async () => {
  const { A, B, round, done } = await pair();
  try {
    A.c.state.peers.push({ id: 'bob-mac', name: 'Mac de Bob', chatAlias: 'Bob@Mac', publicKey: pem(), via: { nick: 'bob' } });
    const wire = crypto.randomUUID();
    A.c.chat.receive(A.c.state.peers.find(p => p.id === 'bob-mac'), { id: wire, text: 'te leo?' });
    const out = A.c.chat.send('@bob', 'borrame');
    await round('A');
    const inOnB = B.c.state.messages.find(m => m.remoteId === wire);
    assert.ok(inOnB);
    // B reads and reacts; A sees it.
    inOnB.readAt = Date.now(); inOnB.reactions = { self: '🔥' };
    await round('B');
    const inOnA = A.c.state.messages.find(m => m.remoteId === wire);
    assert.ok(inOnA.readAt, 'leído en A');
    assert.deepEqual(inOnA.reactions, { self: '🔥' });
    // A deletes its message; B loses it.
    A.c.state.messages = A.c.state.messages.filter(m => m.id !== out.id);
    await round('A');
    assert.equal(B.c.state.messages.some(m => m.id === out.id), false);
  } finally { await done(); }
});

test('Sync: un contacto que el otro equipo todavía no pudo resolver no se borra en el origen', async () => {
  const { A, B, round, done } = await pair();
  try {
    B.c.addPersonFromDirectory = async () => []; // relay down on B: @carol does not resolve
    A.c.state.peers.push({ id: 'carol-mac', name: 'Mac de Carol', chatAlias: 'Carol@Mac', publicKey: pem(), via: { nick: 'carol' } });
    await round('A');
    assert.equal(B.c.state.sync.contacts['@carol'], '@carol');
    await round('B'); await round('A'); await round('B'); await round('A');
    assert.ok(A.c.state.peers.some(p => p.id === 'carol-mac'), 'A conserva a Carol');
    assert.equal(B.c.state.sync.log.some(e => e.op === 'contact.del'), false, 'B no registra un borrado');
    // A real removal on A does reach B.
    A.c.state.peers = A.c.state.peers.filter(p => p.id !== 'carol-mac');
    await round('A');
    assert.equal(B.c.state.sync.contacts['@carol'], undefined);
  } finally { await done(); }
});

test('Sync: un equipo que no es de mi cuenta no puede pedir ni empujar el registro', async () => {
  const { A, done } = await pair();
  try {
    const stranger = { id: 'x', name: 'Otro', publicKey: pem(), via: { nick: 'mallory' } };
    // Review C1/C2: claiming my nick or "ownDevice" is not enough; only my signed map makes a device mine.
    const impostor = { id: 'y', name: 'Mi web', publicKey: pem(), via: { nick: 'ana' }, ownDevice: true };
    A.c.state.peers.push(stranger, impostor);
    assert.throws(() => A.c.deviceSync.serve(stranger, { have: {} }), /no permitida/);
    assert.throws(() => A.c.deviceSync.serve(impostor, { have: {} }), /no permitida/);
  } finally { await done(); }
});

import { SyncLog, emptySync } from '../core/account-sync.js';
import { rolePresetPermissions } from '../core/channels.js';

const hex = (c) => c.repeat(64);
const ownPeer = (x, y) => x.c.state.peers.find(p => p.publicKey === y.c.me.publicKey);
// B asks A's channels over the relay path (channel.rpc), as a device away from the Mac would.
const viaRelay = (from, to) => { from.c.remoteChat.paired = (peer, route, opts = {}) => to.c.remoteChat.dispatch(ownPeer(to, from), 'channel.rpc', { route, method: opts.method || 'GET', body: opts.body || {} }); };
const settle = () => new Promise(r => setTimeout(r, 30));

test('Sync: tras recortar el registro, un equipo recién vinculado salta al más viejo que queda y recibe de nuevo sus contactos y canales', async () => {
  // The log itself: an asker behind the oldest entry kept gets a floor for that author and may start there.
  const a = emptySync(), la = new SyncLog(a, hex('a'));
  for (let i = 0; i < 10; i++) la.append('contact.put', { conv: `c${i}` });
  a.log = a.log.filter(e => e.seq > 4); // as if trimmed at SYNC_MAX_LOG
  const out = la.since({});
  assert.deepEqual(out.floor, { [hex('a')]: 5 });
  assert.equal(la.since({ [hex('a')]: 4 }).floor, undefined, 'nothing missing: no floor');
  const b = emptySync(), lb = new SyncLog(b, hex('b'));
  assert.equal(lb.ingest(out.entries).length, 0, 'without the floor it would wait for seq 1 forever');
  assert.equal(lb.ingest(out.entries, { [hex('a')]: 3 }).length, 0, 'a floor that is not the first entry sent moves nothing');
  assert.equal(lb.ingest(out.entries, { [hex('c')]: 5 }).length, 0, 'nor one given for another author');
  assert.equal(lb.ingest(out.entries, out.floor).length, 6);
  assert.equal(b.seen[hex('a')], 10);

  // Two devices: what A logged before the trim (its contacts, its channels) reaches B anyway, logged again by A.
  // Whoever starts the round: B pulling from A, or A pushing to B (B then asks A on its next round).
  for (const first of ['B', 'A']) {
    const { A, B, round, done } = await pair();
    try {
      A.c.state.peers.push({ id: 'bob-mac', name: 'Mac de Bob', chatAlias: 'Bob@Mac', publicKey: pem(), via: { nick: 'bob' } });
      A.c.chat.send('@bob', 'antes del recorte');
      const crew = A.c.channels.create({ name: 'Crew' });
      A.c.deviceSync.scan();
      const cut = A.c.state.sync.seq;
      A.c.state.sync.log = A.c.state.sync.log.filter(e => e.seq > cut); // everything A logged so far was trimmed
      A.c.chat.send('@bob', 'después del recorte');
      await round(first);
      assert.equal(B.c.state.sync.seen[addressOf(A.c.me.publicKey)], A.c.state.sync.seq, `B is not stuck on A (${first} first)`);
      assert.ok(B.c.state.messages.some(m => m.text === 'después del recorte'));
      await round('B');
      assert.equal(B.c.state.sync.contacts['@bob'], '@bob', `A logged its contacts again for B (${first} first)`);
      assert.ok(B.c.state.channels.some(c => c.remote?.channelId === crew.id), 'and its channels');
      assert.equal(B.c.state.messages.some(m => m.text === 'antes del recorte'), false, 'older history does not come back (docs/sync.md)');
      const sizes = () => [A.c.state.sync.log.length, B.c.state.sync.log.length].join('/');
      await round('A'); await round('B');
      const before = sizes();
      await round('A'); await round('B'); await round('A');
      assert.equal(sizes(), before, 'logged again once, not on every round');
    } finally { await done(); }
  }
});

test('Sync: un canal (crew) del Mac aparece en el otro equipo con sus salas, sin secretos, sin eco y sólo si lo anuncia el anfitrión', async () => {
  const { A, B, round, done } = await pair();
  try {
    viaRelay(B, A);
    const crew = A.c.channels.create({ name: 'Equipo IA', description: 'Asistentes', color: 'teal', visibility: 'public', hooks: [{ kind: 'donation', webhookUrl: 'https://hooks.example/secreto-del-hook' }] });
    await A.c.channels.update({ id: crew.id, rooms: [{ id: 'dev', name: 'Dev', topic: 'código' }, { name: 'Diseño' }] });
    A.c.state.messages.push({ id: 'agent-1', channelId: crew.id, text: 'Listo', author: 'Crew', room: 'dev', card: { type: 'roster', crew: [{ id: 'dev', name: 'Dev' }] }, at: Date.now() });
    await round('A');
    await settle();
    const stub = B.c.state.channels.find(c => c.remote?.channelId === crew.id);
    assert.ok(stub, 'the crew shows on B without an invitation');
    assert.equal(stub.remote.ownerId, ownPeer(B, A).id);
    assert.deepEqual(stub.rooms.map(r => r.id), ['dev', 'diseno']);
    assert.equal(stub.catalog.messages.find(m => m.id === 'agent-1')?.card?.type, 'roster', 'the host serves its catalog to my own device');
    assert.deepEqual(stub.catalog.permissions, rolePresetPermissions('owner'));
    assert.equal(B.c.state.channelInvites.length, 0, 'nothing to accept');
    const put = B.c.state.sync.log.find(e => e.op === 'channel.put' && e.data.channelId === crew.id);
    for (const k of ['publicToken', 'hooks', 'members', 'recentActions', 'defaultPermissions']) assert.equal(put.data[k], undefined, k);
    assert.equal(JSON.stringify(B.c.state.sync).includes(crew.publicToken), false);

    // No echo: B never logs A's channel.
    const sizes = () => [A.c.state.sync.log.length, B.c.state.sync.log.length].join('/');
    await round('B'); await round('A');
    const before = sizes();
    await round('A'); await round('B'); await round('A');
    assert.equal(sizes(), before, 'sin eco');
    assert.equal(B.c.state.sync.log.some(e => e.op.startsWith('channel.') && e.dev !== addressOf(A.c.me.publicKey)), false);

    // Only the host speaks for its channel.
    const X = hex('c'), Y = hex('d');
    B.c.deviceSync.ingest([{ dev: X, seq: 1, at: Date.now(), op: 'channel.put', data: { host: Y, channelId: 'falso', name: 'Colado' } }]);
    assert.equal(B.c.state.channels.some(c => c.name === 'Colado'), false, 'channel.put with dev !== host is ignored');
    B.c.deviceSync.ingest([{ dev: X, seq: 2, at: Date.now(), op: 'channel.del', data: { host: addressOf(A.c.me.publicKey), channelId: crew.id } }]);
    assert.ok(B.c.state.channels.some(c => c.remote?.channelId === crew.id), 'nor can another device delete it');
    const bobKey = pem(), bobDev = addressOf(bobKey);
    B.c.state.peers.push({ id: bobDev, name: 'Mac de Bob', publicKey: bobKey, via: { nick: 'bob' } });
    B.c.deviceSync.ingest([{ dev: bobDev, seq: 1, at: Date.now(), op: 'channel.put', data: { host: bobDev, channelId: 'de-bob', name: 'De Bob' } }]);
    assert.equal(B.c.state.channels.some(c => c.name === 'De Bob'), false, 'a host that is a contact, not my device, gets no stub');

    // A rename on the host reaches B; deleting it on the host removes the stub.
    await A.c.channels.update({ id: crew.id, name: 'Equipo IA 2' });
    await round('A');
    assert.equal(B.c.state.channels.find(c => c.remote?.channelId === crew.id).name, 'Equipo IA 2');
    await A.c.channels.remove({ id: crew.id, forceDelete: true });
    await round('A');
    assert.equal(B.c.state.channels.some(c => c.remote?.channelId === crew.id), false);
  } finally { await done(); }
});

test('Canales: mi otro equipo entra como dueño sin fila de integrante; un equipo fuera del mapa firmado recibe 403', async () => {
  const { A, B, done } = await pair();
  try {
    const crew = A.c.channels.create({ name: 'Crew' });
    const bOnA = ownPeer(A, B);
    const rpc = (peer, route, method = 'GET', body = {}) => A.c.remoteChat.dispatch(peer, 'channel.rpc', { route, method, body });
    const cat = await rpc(bOnA, `/peer/channels/catalog/${crew.id}`);
    assert.deepEqual(cat.permissions, rolePresetPermissions('owner'));
    assert.equal(cat.members.some(m => m.id === bOnA.id), false, 'no member row');
    assert.equal(A.c.state.channels.find(c => c.id === crew.id).members.length, 0);
    const note = await rpc(bOnA, '/peer/channels/note', 'POST', { channelId: crew.id, text: 'desde el teléfono' });
    assert.equal(note.text, 'desde el teléfono');
    // My other device writes as my account: agents on the host (an assistant waiting for /aprobar) see the owner.
    assert.equal(note.authorId, A.c.me.id);
    assert.equal(note.direction, 'out');
    assert.equal(note.viaDevice, bOnA.id);
    await assert.rejects(rpc(bOnA, '/peer/channels/catalog/personal'), /acceso/, 'Privado stays on its device');

    // Claiming my @nick and ownDevice is not enough: only my signed map counts.
    const impostor = { id: 'imp', name: 'Mi otro Mac', publicKey: pem(), via: { nick: 'ana' }, ownDevice: true };
    A.c.state.peers.push(impostor);
    await assert.rejects(rpc(impostor, `/peer/channels/catalog/${crew.id}`), (e) => e.status === 403);
    await assert.rejects(rpc(impostor, '/peer/channels/note', 'POST', { channelId: crew.id, text: 'colado' }), (e) => e.status === 403);

    // Taking B out of the map takes its access away on the next request (nothing cached).
    await signOwnDevices(A.c, 'ana', [], 2);
    await assert.rejects(rpc(bOnA, `/peer/channels/catalog/${crew.id}`), (e) => e.status === 403);
  } finally { await done(); }
});

test('Sync: el registro nunca lleva claves de grupo, cadena firmada, enlace público, webhooks ni tokens', async () => {
  const { A, B, round, done } = await pair();
  try {
    const crew = A.c.channels.create({ name: 'Crew', visibility: 'public', hooks: [{ kind: 'donation', webhookUrl: 'https://hooks.example/hook-secreto' }] });
    A.c.state.agents.push({ id: 'ag1', name: 'Bot', channelIds: [crew.id], tokenHash: 'f'.repeat(64), createdAt: Date.now() });
    A.c.state.bridges = [{ id: 'br1', channelId: crew.id, secret: 'puente-secreto', enabled: true }];
    const gid = hex('9');
    A.c.state.groups = [{ id: gid, chain: [{ state: { group: gid, version: 1 }, by: { key: 'k' }, sig: 'firma-de-la-cadena' }], head: { group: gid, version: 2, epoch: 2, name: 'G', members: [] }, hash: 'h', secrets: { 2: 'secreto-del-grupo' }, pendingSecrets: { 3: ['secreto-pendiente'] }, status: 'joined', ownSent: {}, seen: {}, replacedAt: {} }];
    await round('A');
    for (const x of [A, B]) {
      const dump = JSON.stringify(x.c.state.sync);
      assert.ok(x.c.state.sync.log.some(e => e.op === 'group.ref' && e.data.gid === gid) && x.c.state.sync.log.some(e => e.op === 'channel.put'));
      for (const secret of [crew.publicToken, 'hook-secreto', 'f'.repeat(64), 'puente-secreto', 'firma-de-la-cadena', 'secreto-del-grupo', 'secreto-pendiente']) assert.equal(dump.includes(secret), false, secret);
    }
  } finally { await done(); }
});
