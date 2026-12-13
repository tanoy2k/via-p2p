import { spawn } from 'node:child_process'; import readline from 'node:readline'; import crypto from 'node:crypto';
import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs/promises';
const R = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { ViaCore } = await import(`${R}/core/service.js`);
const { addressOf } = await import(`${R}/core/remote-crypto.js`);
const { verifyDeviceMap, deviceIn, spkiB64, canonical } = await import(`${R}/core/account-map.js`);
const { cleanRooms } = await import(`${R}/core/rooms.js`);
const { digest } = await import(`${R}/core/identity.js`);
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.SyncHarness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
let onReq = null;
rl.on('line', (l) => {
  const msg = JSON.parse(l);
  if (msg.type === 'req') {
    let v, error;
    try { v = onReq(structuredClone(msg.body)); } catch (e) { error = e.message; }
    java.stdin.write(JSON.stringify(error ? { type: 'res', error } : { type: 'res', v }) + '\n');
  } else waiting.shift()(msg);
});
java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
const pem = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
const dirs = [];
async function nodeCore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-andsync-')); dirs.push(dir);
  const c = new ViaCore({ directory: dir, protect: b => b, unprotect: b => b, discovery: false, peerPort: 0, localPort: 0 });
  await c.start();
  c.state.chatIdentity = { ...(c.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  c.remoteChat.paired = async () => ({ ok: true });
  return c;
}
let A;
try {
  // ---------------- People / fan-out (Java People.java, same fixtures as test/people-conversations.test.js)
  const fixtures = [
    { id: 'bob-mac', name: 'MacBook de Bob', chatAlias: 'Bob@MacBook', platform: 'darwin', publicKey: pem(), via: { nick: 'bob' } },
    { id: 'bob-phone', name: 'Pixel de Bob', chatAlias: 'Bob@Pixel', platform: 'android', publicKey: pem(), via: { nick: 'bob' } },
    { id: 'my-phone', name: 'Mi Android', platform: 'android', publicKey: pem(), via: { nick: 'ana' } },
    { id: 'old-friend', name: 'Equipo viejo', platform: 'win32', publicKey: pem() },
  ];
  await J('init', { nick: 'ana', peers: fixtures });
  // Own devices come only from my signed device map (review C1/C2): my-phone is in it, on both sides.
  const ownMap = (keys) => ({ signed: { map: { version: 1, devices: keys.map((k, i) => ({ id: 'd' + i, key: spkiB64(k), alg: 'ed25519' })) } } });
  await J('ownMap', { keys: [fixtures[2].publicKey] });
  const devs = fixtures.map(p => ({ id: p.id, name: p.name, platform: p.platform, online: p.id === 'bob-phone', transport: p.id === 'bob-phone' ? 'relay' : 'offline' }));
  const jp = await J('people', { devices: devs });
  const N = await nodeCore(); N.state.peers.push(...structuredClone(fixtures)); N.state.account = { ...(N.state.account || {}), ...ownMap([fixtures[2].publicKey]) };
  const np = N.chat.people(devs);
  const shape = (list) => JSON.stringify(list.map(d => ({ id: d.id, name: d.name, person: Boolean(d.person), own: Boolean(d.ownDevice), online: Boolean(d.online), devices: (d.devices || []).map(x => x.id) })));
  ok('people(): one entry per person, own devices and nick-less contacts apart (Java == Node)', shape(jp) === shape(np) && jp.find(d => d.id === '@bob')?.devices.length === 2 && jp.find(d => d.id === 'my-phone')?.ownDevice === true);
  await N.stop();
  let r = await J('send', { peerId: '@bob', text: 'hola Bob', fail: ['bob-phone'] });
  ok('send @bob: goes to both devices with the same wire id', r.wire.length === 2 && new Set(r.wire.map(w => w.id)).size === 1 && r.m.peerId === '@bob');
  ok('delivered when one accepted; fan marks who lacks it', r.m.status === 'delivered' && r.m.fan['bob-mac'] > 0 && r.m.fan['bob-phone'] === 0);
  r = await J('retry', { id: r.m.id });
  ok('retry reaches only the missing device and settles the fan', JSON.stringify(r.wire) === '["bob-phone"]' && r.m.fan === undefined);
  r = await J('send', { peerId: 'bob-mac', text: 'otro' });
  ok('sending to a device id of a person lands in the person chat', r.m.peerId === '@bob');
  const wire = crypto.randomUUID();
  await J('receive', { from: 'bob-phone', id: wire, text: 'desde el teléfono' });
  const dup = await J('receive', { from: 'bob-mac', id: wire, text: 'desde el teléfono' });
  const inBob = (await J('messages', { conv: '@bob' })).filter(m => m.direction === 'in');
  ok('incoming through any device lands once in @bob with via', dup === false && inBob.length === 1 && inBob[0].via === 'bob-phone');
  ok('deliveryPeer(m) = the device it came through', (await J('deliveryPeer', { gid: wire })) === 'bob-phone');
  await J('push', { messages: [{ id: 'legacy-1', peerId: 'bob-mac', direct: true, direction: 'in', text: 'viejo', at: 1 }, { id: 'mine-1', peerId: 'my-phone', direct: true, direction: 'in', text: 'nota', at: 2 }] });
  await J('normalize');
  const all = await J('messages');
  const legacy = all.find(m => m.id === 'legacy-1'), mine = all.find(m => m.id === 'mine-1');
  ok('old per-device history moves to @bob (via kept); own device chat stays per device', legacy.peerId === '@bob' && legacy.via === 'bob-mac' && mine.peerId === 'my-phone');

  // ---------------- Device sync: Node ViaCore (A, Mac) <-> Java DeviceSync (B, Android)
  A = await nodeCore();
  const B = await J('init', { nick: 'ana', peers: [] });
  const aId = addressOf(A.me.publicKey);
  ok('Android dev id = sha256(SPKI) like addressOf()', B.me === addressOf(B.publicKey));
  const bOnA = { id: B.me, name: 'Android', platform: 'android', publicKey: B.publicKey, via: { nick: 'ana' }, ownDevice: true };
  A.state.peers.push(bOnA); A.state.account = { ...(A.state.account || {}), ...ownMap([B.publicKey]) };
  await J('addPeer', { peer: { id: aId, name: 'Mac', platform: 'darwin', publicKey: A.me.publicKey, via: { nick: 'ana' }, ownDevice: true } });
  await J('ownMap', { keys: [A.me.publicKey] });
  onReq = (body) => A.deviceSync.serve(A.state.peers.find(p => p.id === B.me), body);
  A.remoteChat.request = async (peer, op, body) => { if (op !== 'account.sync') throw Error(op); return J('serve', { peerId: aId, body: structuredClone(body) }); };
  const roundA = async () => { A.deviceSync.scan(); await A.deviceSync.roundWith(A.state.peers.find(p => p.id === B.me)); };
  const roundB = () => J('round', { peerId: aId });

  A.state.peers.push({ id: 'bob-mac', name: 'Mac de Bob', chatAlias: 'Bob@Mac', publicKey: pem(), via: { nick: 'bob' } });
  const sent = A.chat.send('@bob', 'hola Bob');
  A.chat.receive(A.state.peers.find(p => p.id === 'bob-mac'), { id: crypto.randomUUID(), text: 'hola Ana' });
  for (let i = 0; i < 450; i++) A.state.messages.push({ id: `old-${i}`, peerId: '@bob', direct: true, direction: 'out', text: `viejo ${i} ñ “x”`, at: i + 1, status: 'delivered' });
  await roundB();
  let onB = await J('messages', { conv: '@bob' });
  ok(`Mac → Android history paged: ${onB.length}/452 messages`, onB.length === 452);
  ok('sent and received messages arrive with direction/text', onB.some(m => m.id === sent.id && m.direction === 'out' && m.text === 'hola Bob') && onB.some(m => m.direction === 'in' && m.text === 'hola Ana'));
  ok('Android knows contact @bob from contact.put', (await J('sizes')).contacts['@bob'] === '@bob');

  // Android → Mac: Android-only history (also > 1 page)
  await J('addPeer', { peer: { id: 'carol-phone', name: 'Pixel de Carol', chatAlias: 'Carol@Pixel', publicKey: pem(), via: { nick: 'carol' } } });
  const carolWire = crypto.randomUUID();
  await J('receive', { from: 'carol-phone', id: carolWire, text: 'hola desde Carol' });
  await J('push', { messages: Array.from({ length: 460 }, (_, i) => ({ id: `and-${i}`, peerId: '@carol', direct: true, direction: 'out', text: `android ${i} 😀`, at: 1000 + i, status: 'delivered' })) });
  await roundA();
  const onA = A.state.messages.filter(m => m.peerId === '@carol');
  ok(`Android → Mac history paged: ${onA.length}/461 messages`, onA.length === 461 && onA.some(m => m.remoteId === carolWire && m.direction === 'in'));
  ok('Mac knows contact @carol', A.state.sync.contacts['@carol'] === '@carol');
  ok('Mac has every Android entry (seen[android] = Android seq)', A.state.sync.seen[B.me] === (await J('sizes')).seq);

  // No echo
  const sizes = async () => `${A.state.sync.log.length}/${(await J('sizes')).log}`;
  await roundA(); await roundB();
  const before = await sizes();
  await roundA(); await roundB(); await roundA(); await roundB();
  ok(`no echo after repeated rounds (${before})`, (await sizes()) === before);

  // Reactions / read / delete, Mac → Android → Mac
  const w2 = crypto.randomUUID();
  A.chat.receive(A.state.peers.find(p => p.id === 'bob-mac'), { id: w2, text: 'te leo?' });
  const del = A.chat.send('@bob', 'borrame');
  await roundA();
  ok('new Mac messages reach Android', (await J('messages', { conv: '@bob' })).some(m => m.remoteId === w2) && (await J('messages')).some(m => m.id === del.id));
  await J('mutate', { gid: w2, readAt: Date.now(), reactions: { self: '🔥' } });
  await roundB();
  const inA = A.state.messages.find(m => m.remoteId === w2);
  ok('Android read + reaction → Mac', Boolean(inA.readAt) && JSON.stringify(inA.reactions) === JSON.stringify({ self: '🔥' }));
  A.state.messages = A.state.messages.filter(m => m.id !== del.id);
  await roundA();
  ok('Mac delete → Android', !(await J('messages')).some(m => m.id === del.id));
  // Android → Mac direction
  const cm = A.state.messages.find(m => m.remoteId === carolWire);
  cm.readAt = Date.now(); cm.reactions = { peer: '👍', self: '❤️' };
  await roundA();
  const cj = (await J('messages', { conv: '@carol' })).find(m => m.remoteId === carolWire);
  ok('Mac read + reaction → Android', Boolean(cj.readAt) && cj.receiptSent === true && cj.reactions?.self === '❤️' && cj.reactions?.peer === '👍');
  await J('mutate', { gid: 'and-5', delete: true });
  await roundB();
  ok('Android delete → Mac', !A.state.messages.some(m => m.id === 'and-5'));
  // Reaction removal round trip
  await J('mutate', { gid: carolWire, reactions: {} });
  await roundB();
  ok('Android clears reaction → Mac', A.state.messages.find(m => m.remoteId === carolWire).reactions === undefined);
  const b2 = await sizes(); await roundA(); await roundB(); await roundA();
  ok(`still no echo after edits (${b2})`, (await sizes()) === b2);

  // ---------------- Contact guard: a contact the other device cannot resolve is not a deletion (no faked lookup)
  A.state.peers.push({ id: 'erin-mac', name: 'Mac de Erin', chatAlias: 'Erin@Mac', publicKey: pem(), via: { nick: 'erin' } });
  await roundA();
  ok('Mac → Android: contact.put @erin reaches Android (unresolved there)', (await J('sizes')).contacts['@erin'] === '@erin' && !(await J('peers')).some(p => p.via?.nick === 'erin'));
  await roundB(); await roundA(); await roundB(); await roundA();
  ok('Android logs no contact.del for the unresolved @erin', !(await J('log')).some(e => e.op === 'contact.del' && e.data.conv === '@erin'));
  ok('Mac keeps Erin', A.state.peers.some(p => p.id === 'erin-mac'));
  ok('Android retried the lookup instead (addPersonFromDirectory)', (await J('lookups')).includes('erin'));
  A.state.peers = A.state.peers.filter(p => p.id !== 'erin-mac');
  await roundA();
  ok('a real removal on the Mac still reaches Android', (await J('sizes')).contacts['@erin'] === undefined);
  await J('addPeer', { peer: { id: 'dave-phone', name: 'Pixel de Dave', chatAlias: 'Dave@Pixel', publicKey: pem(), via: { nick: 'dave' } } });
  await roundB();
  ok('Android → Mac: contact.put @dave reaches the Mac (unresolved: no relay)', A.state.sync.contacts['@dave'] === '@dave' && !A.state.peers.some(p => p.via?.nick === 'dave'));
  await roundA(); await roundB(); await roundA(); await roundB();
  ok('Mac logs no contact.del for @dave and Android keeps Dave', !A.state.sync.log.some(e => e.op === 'contact.del' && e.data.conv === '@dave') && (await J('peers')).some(p => p.id === 'dave-phone'));
  await J('dropPeer', { id: 'dave-phone' });
  await roundB();
  ok('a real removal on Android still reaches the Mac', A.state.sync.contacts['@dave'] === undefined);
  const b3 = await sizes(); await roundA(); await roundB(); await roundA();
  ok(`no echo after contact changes (${b3})`, (await sizes()) === b3);

  // ---------------- Reactions {self, peer} and pins with a Mac of another person (Bob)
  ok('legacy {emoji: count} reactions migrate to {self}', JSON.stringify((await J('migrate', { reactions: { '👍': 1, '🔥': 0 } })).reactions) === '{"self":"👍"}' && (await J('migrate', { reactions: { '😂': 0 } })).reactions === undefined);
  ok('reaction emoji validation like isValidReactionEmoji', (await J('valid', { emoji: '👍🏽' })) && (await J('valid', { emoji: '👨‍👩‍👧' })) && (await J('valid', { emoji: '❤️' })) && !(await J('valid', { emoji: 'a' })) && !(await J('valid', { emoji: '👍x' })));
  await J('addPeer', { peer: { id: 'bob-mac2', name: 'Mac de Bob', chatAlias: 'Bob@Mac', publicKey: pem(), via: { nick: 'bob' } } });
  const out = (await J('send', { peerId: '@bob', text: 'reaccioná' })).m;
  const Bob = await nodeCore(); Bob.state.chatIdentity = { handle: 'bob', person: 'Bob' };
  const fab = { id: 'fab-android', name: 'Android de Ana', publicKey: B.publicKey, via: { nick: 'ana' } }; Bob.state.peers.push(fab);
  const captured = []; Bob.remoteChat.paired = async (peer, route, opts) => { captured.push({ route, body: opts.body }); return { ok: true }; };
  Bob.chat.receive(Bob.state.peers[Bob.state.peers.length - 1], { id: out.id, text: 'reaccioná' });
  const nm = Bob.state.messages.find(m => m.remoteId === out.id);
  Bob.chat.reactMessage(nm.id, '🔥');
  await J('remoteReact', { from: 'bob-mac2', body: captured.find(c => c.route === '/peer/chat/react').body });
  let jm = (await J('messages', { conv: '@bob' })).find(m => m.id === out.id);
  ok('Mac reaction (chat.react body) → Android stores reactions.peer', jm.reactions?.peer === '🔥' && !jm.reactions.self);
  let rr = await J('react', { gid: out.id, emoji: '👍' });
  Bob.chat.applyRemoteReaction(Bob.state.peers.find(p => p.id === 'fab-android'), rr.wire);
  ok('Android reaction (wire {id, emoji}) → Mac stores reactions.peer; Android keeps {self, peer}', nm.reactions?.peer === '👍' && nm.reactions?.self === '🔥' && rr.m.reactions.self === '👍' && rr.m.reactions.peer === '🔥');
  rr = await J('react', { gid: out.id, emoji: '👍' });
  Bob.chat.applyRemoteReaction(Bob.state.peers.find(p => p.id === 'fab-android'), rr.wire);
  ok('same emoji again clears it on both sides', rr.wire.emoji === '' && rr.m.reactions?.self === undefined && nm.reactions?.peer === undefined);
  Bob.chat.pinMessage(nm.id, { pinned: true });
  const pinBody = captured.find(c => c.route === '/peer/chat/pin').body;
  await J('remotePin', { from: 'bob-mac2', body: pinBody });
  jm = (await J('messages', { conv: '@bob' })).find(m => m.id === out.id);
  ok('Mac pin (chat.pin body) → Android pins the message in the person chat', jm.pinned === true && jm.pinnedAt === pinBody.pinnedAt && jm.pinnedBy === 'Bob@Mac');
  await Bob.stop();

  // ---------------- QR linking: Java extends the account map with the browser key
  const acc = await J('account');
  const self = await J('device', { key: B.publicKey, name: 'Pixel 8', platform: 'android', addedAt: 1 });
  const v1 = await J('signMap', { privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 1, devices: [self], issuedAt: 1 });
  const webPem = pem();
  const webEntry = await J('device', { key: webPem, name: 'Vía Web', platform: 'web', addedAt: 2 });
  const v2 = await J('addDevice', { signed: v1, privateKey: acc.privateKey, account: acc.account, nick: 'ana', entry: webEntry, issuedAt: 2 });
  const chk = await verifyDeviceMap(v2, { nick: 'ana', account: acc.account, minVersion: 2 });
  ok('map extended in Java verifies in Node (version 2, 2 devices)', chk.ok && chk.map.version === 2 && chk.map.devices.length === 2);
  ok('deviceIn(map, browser key) holds and its id = addressOf(browser key)', Boolean(deviceIn(v2.map, webPem)) && deviceIn(v2.map, webPem).id === addressOf(webPem) && Boolean(deviceIn(v2.map, B.publicKey)));
  const again = await J('addDevice', { signed: v2, privateKey: acc.privateKey, account: acc.account, nick: 'ana', entry: webEntry, issuedAt: 3 });
  ok('linking the same browser again keeps the map (idempotent)', again.map.version === 2);
  let full = v2;
  for (let i = 0; i < 3; i++) full = await J('addDevice', { signed: full, privateKey: acc.privateKey, account: acc.account, nick: 'ana', entry: await J('device', { key: pem(), name: `E${i}`, platform: 'web', addedAt: 3 }), issuedAt: 3 });
  const sixth = await call('addDevice', { signed: full, privateKey: acc.privateKey, account: acc.account, nick: 'ana', entry: await J('device', { key: pem(), name: 'E6', platform: 'web', addedAt: 4 }), issuedAt: 4 });
  ok('a 6th device is refused (max 5)', full.map.devices.length === 5 && /Máximo 5/.test(sixth.error || ''));

  // ---------------- Mailbox hooks: boxed copies are not retried; an offline own device gets account.sync boxed
  const nowMs = Date.now();
  ok('needs(): a copy left in the mailbox is not retried for 7 days', (await J('needs', { m: { id: 'x', status: 'pending', at: nowMs, boxed: { 'bob-mac2': nowMs } }, peerId: 'bob-mac2' })) === false
    && (await J('needs', { m: { id: 'x', status: 'pending', at: nowMs, boxed: { 'bob-mac2': nowMs - 8 * 86400000 } }, peerId: 'bob-mac2' })) === true
    && (await J('needs', { m: { id: 'x', status: 'pending', at: nowMs, boxed: { 'other': nowMs } }, peerId: 'bob-mac2' })) === true);
  await J('push', { messages: [{ id: 'while-off', peerId: '@carol', direct: true, direction: 'out', text: 'mientras la Mac está apagada', at: Date.now(), status: 'delivered' }] });
  await J('scan');
  const nBox = await J('boxFor', { peerId: aId });
  const dep = (await J('deposits'))[nBox - 1];
  ok('boxFor(own device): one account.sync envelope with what it lacks', nBox === 1 && dep.op === 'account.sync' && dep.body.entries.some(e => e.data.gid === 'while-off'));
  ok('boxFor again deposits nothing new (boxedSeen)', (await J('boxFor', { peerId: aId })) === 1);
  A.deviceSync.serve(A.state.peers.find(p => p.id === B.me), structuredClone(dep.body));
  ok('the boxed account.sync, processed by the Mac, brings the message', A.state.messages.some(m => m.id === 'while-off'));

  // ---------------- Groups and channels mirror (docs/sync.md §4): group.ref/group.del, channel.put/channel.del
  const gid1 = 'a1'.repeat(32), gid2 = 'b2'.repeat(32), longAgo = Date.now() - 11 * 60000;
  A.state.groups = [{ id: gid1, chain: [{ state: { group: gid1, version: 1 }, sig: 'firma-de-la-cadena' }], head: { group: gid1, version: 3, epoch: 2, name: 'G', members: [] }, hash: 'h', secrets: { 2: 'secreto-del-grupo' }, status: 'joined', ownSent: { [B.me]: longAgo }, seen: {}, replacedAt: {} }];
  await roundB();
  let js = await J('syncState');
  ok('group.ref Mac → Android: a group Android lacks is wanted from the Mac', js.groupWant?.[gid1]?.devs?.includes(aId) && js.groupWant[gid1].v === 3);
  ok('the log never carries the chain or the key (Android copy)', !/secreto-del-grupo|firma-de-la-cadena/.test(JSON.stringify(js)));
  await roundB();
  ok('Android asks again: the Mac forgets it sent the group (ownSent) and resends on the next tick', A.state.groups[0].ownSent[B.me] === undefined && A.groups.nextOwnSync === 0);
  await J('set', { key: 'groups', value: [{ id: gid2, chain: [], head: { group: gid2, version: 2, epoch: 1, members: [] }, secrets: { 1: 'otro-secreto' }, status: 'invited', ownSent: { [aId]: longAgo } }] });
  await roundA(); await roundA();
  ok('group.ref Android → Mac: the Mac wants it and asks; Java clears ownSent and calls groupsResend', A.state.sync.groupWant?.[gid2]?.devs.includes(B.me) && (await J('resends')) === 1 && (await J('get', { key: 'groups' }))[0].ownSent[aId] === undefined);
  ok('Android logged group.ref without secrets', (await J('log')).some(e => e.op === 'group.ref' && e.data.gid === gid2 && e.data.version === 2 && e.data.status === 'invited') && !JSON.stringify(await J('log')).includes('otro-secreto'));
  const gs = await sizes(); await roundA(); await roundB(); await roundA(); await roundB();
  ok(`no echo after group.ref both ways (${gs})`, (await sizes()) === gs);
  const fake = 'e'.repeat(64);
  await J('ingest', { entries: [{ dev: fake, seq: 1, at: Date.now(), op: 'group.del', data: { gid: gid2, version: 1 } }] });
  ok('Android: a stale group.del (v1) loses to the v2 it holds', (await J('get', { key: 'groups' })).some(g => g.id === gid2));
  await J('ingest', { entries: [{ dev: fake, seq: 2, at: Date.now(), op: 'group.del', data: { gid: gid2, version: 2 } }] });
  ok('Android: a group.del at its version removes it and leaves a tombstone', !(await J('get', { key: 'groups' })).some(g => g.id === gid2) && (await J('get', { key: 'groupGone' })).some(x => x.id === gid2 && x.version === 2));

  const tricky = [{ name: 'Diseño' }, { id: 'Dev Ops!', name: 'Dev', topic: 'tema\u0001x' }, { id: 'dev', name: 'repetida' }, { name: '' }, { id: 'ÁRBOL', name: '  Árbol  ' }];
  ok('cleanRooms(): Java == Node', canonical(await J('cleanRooms', { rooms: tricky })) === canonical(cleanRooms(tricky)));
  const crew = A.channels.create({ name: 'Equipo IA', description: 'Asistentes', color: 'amber', visibility: 'public', hooks: [{ kind: 'donation', webhookUrl: 'https://hooks.example/hook-secreto' }] });
  await A.channels.update({ id: crew.id, rooms: tricky });
  await roundA();
  const localId = `remote_${digest(`${aId}\n${crew.id}`).slice(0, 32)}`;
  let stub = (await J('get', { key: 'channels' })).find(c => c.remote?.channelId === crew.id);
  ok('channel.put Mac → Android: a stub with the same local id as Node (remoteId)', stub?.id === localId && (await J('localId', { owner: aId, channelId: crew.id })) === localId && stub.remote.ownerId === aId && stub.remote.active === true);
  ok('the stub keeps name, color, visibility and the cleaned rooms', stub.name === 'Equipo IA' && stub.color === 'amber' && stub.visibility === 'public' && canonical(stub.rooms) === canonical(cleanRooms(tricky)));
  ok('no public token, hooks or members cross (Android state and log)', !JSON.stringify(await J('state')).includes(crew.publicToken) && !JSON.stringify(await J('syncState')).includes('hook-secreto') && stub.hooks === undefined && stub.publicToken === undefined);
  ok('Android fetches the catalog from the host (Host.channelSync)', (await J('channelSyncs')).includes(localId));
  await J('ingest', { entries: [{ dev: 'f'.repeat(64), seq: 1, at: Date.now(), op: 'channel.put', data: { host: aId, channelId: 'colado', name: 'Colado' } }] });
  ok('Android ignores channel.put from a device that is not the host', !(await J('get', { key: 'channels' })).some(c => c.name === 'Colado'));
  const bobKey = pem(), bobDev = addressOf(bobKey);
  await J('addPeer', { peer: { id: bobDev, name: 'Mac de Bob', publicKey: bobKey, via: { nick: 'bob' } } });
  await J('ingest', { entries: [{ dev: bobDev, seq: 1, at: Date.now(), op: 'channel.put', data: { host: bobDev, channelId: 'de-bob', name: 'De Bob' } }] });
  ok('Android ignores channel.put whose host is a contact, not one of my devices', !(await J('get', { key: 'channels' })).some(c => c.name === 'De Bob'));
  await J('set', { key: 'channels', value: [...(await J('get', { key: 'channels' })), { id: 'personal', name: 'Privado', members: [] }, { id: 'gen-and', name: 'Vía Messenger', systemGeneral: true, members: [] }, { id: 'and-ch', name: 'Del teléfono', members: [], ownerId: 'x', rooms: [{ id: 'a', name: 'A' }] }] });
  await roundA();
  const fromAndroid = A.state.channels.filter(c => c.remote?.ownerId === B.me);
  ok('channel.put Android → Mac: only the channel it hosts (not Privado, not Vía Messenger)', fromAndroid.length === 1 && fromAndroid[0].remote.channelId === 'and-ch' && fromAndroid[0].rooms[0]?.id === 'a');
  const cs = await sizes(); await roundA(); await roundB(); await roundA(); await roundB();
  ok(`no echo after channel.put both ways (${cs})`, (await sizes()) === cs);
  await A.channels.update({ id: crew.id, name: 'Equipo IA 2' });
  await roundA();
  ok('a rename on the host reaches the Android stub', (await J('get', { key: 'channels' })).find(c => c.id === localId)?.name === 'Equipo IA 2');
  await A.channels.remove({ id: crew.id, forceDelete: true });
  await roundA();
  ok('channel.del from the host removes the Android stub', !(await J('get', { key: 'channels' })).some(c => c.id === localId));
  await J('set', { key: 'channels', value: (await J('get', { key: 'channels' })).filter(c => c.id !== 'and-ch') });
  await roundA();
  ok('channel.del Android → Mac removes the Mac stub', !A.state.channels.some(c => c.remote?.ownerId === B.me && c.remote.channelId === 'and-ch'));

  // ---------------- Trimmed logs (SYNC_MAX_LOG): skip ahead to the floor, then the sender logs its state again
  A.state.sync.seen[B.me] = 0; A.state.sync.log = A.state.sync.log.filter(e => e.dev !== B.me); // the Mac forgets Android
  const bSeq = (await J('sizes')).seq;
  await J('trim', { upTo: bSeq });
  await J('push', { messages: [{ id: 'tras-recorte', peerId: '@carol', direct: true, direction: 'out', text: 'tras el recorte', at: Date.now(), status: 'delivered' }] });
  await roundA();
  ok('Java since() gives the floor and the Mac skips ahead to Android\'s oldest kept entry', A.state.sync.seen[B.me] === (await J('sizes')).seq && A.state.messages.some(m => m.id === 'tras-recorte'));
  delete A.state.sync.contacts['@carol']; A.state.peers = A.state.peers.filter(p => p.via?.nick !== 'carol');
  await roundA();
  ok('the Mac asks for it again (reemit) and Android logs its contacts again', A.state.sync.contacts['@carol'] === '@carol');

  // Stranger
  await J('addPeer', { peer: { id: 'x', name: 'Otro', publicKey: pem(), via: { nick: 'mallory' } } });
  const refused = await call('serve', { peerId: 'x', body: { have: {} } });
  ok('Android refuses account.sync from a stranger', /no permitida/.test(refused.error || ''));
  const stranger = { id: 'y', name: 'Otro', publicKey: pem(), via: { nick: 'mallory' } }; A.state.peers.push(stranger);
  let threw = false; try { A.deviceSync.serve(stranger, { have: {} }); } catch (e) { threw = /no permitida/.test(e.message); }
  ok('Mac refuses account.sync from a stranger', threw);
  await J('addPeer', { peer: { id: 'imp', name: 'Otro Mac', publicKey: pem(), via: { nick: 'ana' }, ownDevice: true } });
  const refusedImp = await call('serve', { peerId: 'imp', body: { have: {} } });
  ok('Android refuses account.sync from an impostor claiming ownDevice + my @nick (not in my signed map)', /no permitida/.test(refusedImp.error || ''));
  // Forged / gapped entries are ignored by Android
  const forged = await J('serve', { peerId: aId, body: { have: {}, entries: [{ dev: aId, seq: 99999, at: 1, op: 'msg.put', data: { conv: '@bob', gid: 'zz', dir: 'in', text: 'x' } }, { dev: 'nothex', seq: 1, at: 1, op: 'msg.put', data: {} }] } });
  ok('Android ignores gapped and invalid entries', !(await J('messages')).some(m => m.remoteId === 'zz') && Array.isArray(forged.entries));
} catch (e) { ok('exception ' + e.stack, false); }
console.log(`\n${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
java.stdin.end();
try { await A?.stop(); } catch {}
for (const d of dirs) await fs.rm(d, { recursive: true, force: true });
process.exit();
