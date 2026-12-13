// docs/groups.md end to end without network: real Groups (core/groups.js), real keys and signed maps, an in-memory
// mailbox (delivered asynchronously, like the relay) and an in-memory relay slot store with the worker's rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { keyId, spkiB64, verifySig } from '../core/account-map.js';
import { createAccount, deviceEntry, signDeviceMap } from '../core/account.js';
import { Groups } from '../core/groups.js';
import { putMessage } from '../core/group-state.js';
import { DeviceSync } from '../core/device-sync.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(10); } return false; }

// The relay's group slots (infra/relay/worker.js): compare-and-swap on the head, one write key per slot.
function makeRelay() {
  const slots = new Map();
  let line = Promise.resolve();
  return {
    slots,
    // A Durable Object handles one request at a time: so does this one.
    call(f) { const run = line.then(() => this.handle(f)); line = run.catch(() => {}); return run; },
    async handle(f) {
      await sleep(1);
      const s = slots.get(f.slot);
      if (f.type === 'group.get') return { type: 'group.chain', slot: f.slot, head: s?.head || 0, items: (s?.items || []).filter((i) => i.version > (f.from || 0)) };
      const reply = (ok, reason, head) => ({ type: 'group.stored', slot: f.slot, version: f.version, ok, ...(reason ? { reason } : {}), ...(head !== undefined ? { head } : {}) });
      if (s && f.writeKey !== s.writeKey) return reply(false, 'auth', s.head);
      if (s && f.version !== s.head + 1) return reply(false, 'conflict', s.head);
      if (!(await verifySig(f.writeKey, 'ed25519', f.sig, await putMessage(f.slot, f.version, f.blob, f.writeKey)))) return reply(false, 'auth');
      const slot = s || { writeKey: f.writeKey, head: 0, items: [] };
      slot.head = f.version; slot.items.push({ version: f.version, blob: f.blob }); slots.set(f.slot, slot);
      return reply(true, '', f.version);
    },
  };
}

// One person; with devices > 1 the extra cores share the account map and stay without a mailbox until online(core).
async function makePerson(nick, net, devices = 1) {
  const acc = await createAccount();
  const keys = Array.from({ length: devices }, () => crypto.generateKeyPairSync('ed25519'));
  const pems = keys.map((k) => k.publicKey.export({ type: 'spki', format: 'pem' }));
  const map = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick, version: 1, devices: await Promise.all(pems.map((pem, i) => deviceEntry({ key: spkiB64(pem), alg: 'ed25519', name: `${nick} ${i}`, platform: 'darwin', protection: 'software' }))) });
  const cores = keys.map((dev, i) => makeCore(nick, net, acc, map, dev, pems[i]));
  net.people.set(nick, cores[0]);
  net.cores.push(cores[0]);
  return devices === 1 ? cores[0] : cores;
}

function makeCore(nick, net, acc, map, dev, pem) {
  const core = {
    nick, accountId: acc.accountId,
    state: { groups: [], messages: [], peers: [], chatIdentity: { handle: nick }, account: { signed: map } },
    me: { publicKey: pem }, identity: { private: { signingKey: dev.privateKey } },
    save() {}, emit() {}, accountMap: async () => map,
    chat: { alias: () => nick, isOwn: () => false },
    remoteChat: { status: 'online', relayCaps: ['groups1'], groupCall: (f) => net.relay.call(f) },
    mailbox: { deposit: (peer, op, body) => net.deliver(core, peer, op, body) },
  };
  core.groups = new Groups(core);
  core.groups.mapOf = async (n) => { const p = net.people.get(n); if (!p) return null; core.groups.noteMap(p.accountId, p.state.account.signed.map); return { accountId: p.accountId, map: p.state.account.signed.map }; };
  return core;
}

function makeNet() {
  const net = { people: new Map(), cores: [], relay: makeRelay() };
  net.online = (core) => net.cores.push(core);
  net.deliver = async (from, peer, op, body) => {
    const to = net.cores.find((c) => spkiB64(c.me.publicKey) === spkiB64(peer.publicKey));
    if (!to) throw Error('El destinatario todavía no tiene buzón.');
    if (net.hold?.(to, op, body)) { (net.held ||= []).push(() => net.deliver(from, peer, op, body)); return true; }
    const known = to.state.peers.find((p) => spkiB64(p.publicKey) === spkiB64(from.me.publicKey)) || null;
    setTimeout(() => void to.groups.receive({ peer: known, pk: from.me.publicKey, from: crypto.createHash('sha256').update(Buffer.from(spkiB64(from.me.publicKey), 'base64')).digest('hex') }, op, structuredClone(body)), Math.floor(Math.random() * 8));
    return true;
  };
  return net;
}
const befriend = (a, b) => { a.state.peers.push({ id: `p-${b.nick}`, publicKey: b.me.publicKey, via: { nick: b.nick } }); };
const g = (c, id) => c.groups.find(id);
const texts = (c, id) => c.state.messages.filter((m) => m.groupId === id).map((m) => m.text);

test('a group lives on its members: invite, accept at once, messages, roles, removal and leave change the key', async () => {
  const net = makeNet();
  const [alice, bob, carol, mallory] = await Promise.all(['alice', 'bob', 'carol', 'mallory'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);

  const made = await alice.groups.create({ name: 'Equipo', members: ['bob', { nick: 'carol', role: 'reader' }] });
  const id = made.groupId;
  assert.ok(await until(() => [bob, carol].every((c) => g(c, id)?.status === 'invited' && g(c, id).secrets[1])), 'both get the invitation and the key');
  assert.equal(net.relay.slots.size, 1, 'the first version is on the relay');

  // Both accept at the same time: one wins on the relay, the other rebuilds on top.
  await Promise.all([bob.groups.accept({ id }), carol.groups.accept({ id })]);
  assert.ok(await until(() => [alice, bob, carol].every((c) => g(c, id).head.version === 3 && g(c, id).head.members.every((m) => m.status === 'joined'))), 'everybody sees both joins');

  await alice.groups.send({ id, text: 'hola' });
  await bob.groups.send({ id, text: 'hola de bob' });
  assert.ok(await until(() => texts(carol, id).includes('hola') && texts(carol, id).includes('hola de bob') && texts(alice, id).includes('hola de bob')));
  await assert.rejects(carol.groups.send({ id, text: 'no' }), /sólo podés leer/);

  // A message forged by the reader straight into the mailbox is dropped by everyone.
  const gc = g(carol, id);
  await carol.groups.deposit(await carol.groups.targetsFor(gc.head.members), 'group.message', { group: id, version: gc.head.version, hash: gc.hash, account: carol.accountId, id: crypto.randomUUID(), ctr: 1, text: 'colado', ts: Date.now() });
  await sleep(100);
  assert.ok(![alice, bob].some((c) => texts(c, id).includes('colado')));

  await alice.groups.edit(id, { remove: ['carol'] });
  assert.equal(g(alice, id).head.epoch, 2);
  assert.ok(await until(() => g(bob, id).secrets[2] && g(carol, id).status === 'removed'), 'bob gets the new key; carol learns she was removed');
  assert.equal(g(carol, id).secrets[2], undefined, 'carol never gets the new key');
  await alice.groups.send({ id, text: 'sin carol' });
  assert.ok(await until(() => texts(bob, id).includes('sin carol')));
  await sleep(50);
  assert.ok(!texts(carol, id).includes('sin carol'));

  await bob.groups.leave({ id });
  assert.ok(await until(() => g(alice, id).head.epoch === 3 && !g(alice, id).head.rekey), 'the owner moves to a new key by itself after a leave');
  assert.equal(net.relay.slots.size, 3, 'one relay slot per key');

  // Someone who is not a contact cannot drop a group on me.
  const spam = await mallory.groups.create({ name: 'Spam', members: ['bob'] });
  await sleep(100);
  assert.equal(g(bob, spam.groupId), null);
});

test('my other device, linked after the group was made, gets the group, the key, what follows and the history once', async () => {
  const net = makeNet();
  const [[alice, alice2], bob] = await Promise.all([makePerson('alice', net, 2), makePerson('bob', net)]);
  befriend(bob, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Dos equipos', members: ['bob'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1]));
  await bob.groups.accept({ id });
  assert.ok(await until(() => g(alice, id).head.members.every((m) => m.status === 'joined')));
  await alice.groups.send({ id, text: 'antes del segundo equipo' });
  assert.ok(await until(() => texts(bob, id).length === 1));
  assert.equal(await alice.groups.syncOwn(), 0, 'the second device has no mailbox yet: nothing marked as sent');

  net.online(alice2);
  assert.equal(await alice.groups.syncOwn(), 1);
  assert.ok(await until(() => g(alice2, id)?.status === 'joined' && g(alice2, id).secrets[1] && g(alice2, id).head.version === g(alice, id).head.version));
  assert.equal(await alice.groups.syncOwn(), 0, 'only once per device');

  await bob.groups.send({ id, text: 'hola a los dos' });
  assert.ok(await until(() => texts(alice2, id).includes('hola a los dos') && texts(alice, id).includes('hola a los dos')));
  await alice2.groups.send({ id, text: 'desde el segundo' });
  assert.ok(await until(() => texts(bob, id).includes('desde el segundo') && texts(alice, id).includes('desde el segundo')));
  assert.equal(alice.state.messages.find((m) => m.text === 'desde el segundo').direction, 'out', 'my own message from my other device is mine');

  // The history mirrors through the account sync, keyed by the id every copy shares: no duplicates.
  const own = (c) => Object.assign(c, { chat: { ...c.chat, isOwn: (p) => p.id === 'own', convOf: () => '', devicesOf: () => [] } }) && new DeviceSync(c);
  const s1 = own(alice), s2 = own(alice2);
  s1.scan(); s2.scan();
  s2.ingest(s1.log.since({}).entries); s1.ingest(s2.log.since({}).entries);
  for (const c of [alice, alice2]) {
    const t = texts(c, id).sort();
    assert.deepEqual(t, ['antes del segundo equipo', 'desde el segundo', 'hola a los dos'], c === alice ? 'first device' : 'second device');
    assert.ok(c.state.messages.filter((m) => m.groupId === id).every((m) => !m.direct && m.peerId === `group:${id}`));
  }
});

import * as G from '../core/group-state.js';
const same = (cores, id) => cores.every((c) => g(c, id).hash === g(cores[0], id).hash);

test('a change counts only when the relay stored it: accepting before the key arrives waits, nobody forks', async () => {
  const net = makeNet();
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);
  net.hold = (to, op) => to === bob && op === 'group.key';
  const { groupId: id } = await alice.groups.create({ name: 'Sin clave', members: ['bob', 'carol'] });
  assert.ok(await until(() => g(bob, id) && g(carol, id)?.secrets[1]));
  await assert.rejects(bob.groups.accept({ id }), /Todavía no llegó la clave/);
  assert.equal(g(bob, id).head.version, 1, 'nothing committed without the relay');
  await carol.groups.accept({ id });
  net.hold = null; for (const f of net.held.splice(0)) await f();
  assert.ok(await until(() => g(bob, id).secrets[1]));
  await bob.groups.accept({ id });
  assert.ok(await until(() => same([alice, bob, carol], id) && g(alice, id).head.version === 3), 'one chain for everyone');
});

test('a version that lands while my change is being built makes it rebuild on top, never fail out of order', async () => {
  const net = makeNet();
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Carrera', members: ['bob', 'carol'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1] && g(carol, id)?.secrets[1]));
  net.hold = (to, op) => to === bob && op === 'group.state';   // carol's join reaches bob only when released
  await carol.groups.accept({ id });
  assert.equal(g(bob, id).head.version, 1);
  // Bob's change is built on version 1; carol's version 2 is applied by bob while the build is still running.
  const gb = g(bob, id), me = await bob.groups.me();
  let builds = 0;
  const build = async (h) => {
    if (builds++ === 0) {
      net.hold = null; for (const f of net.held.splice(0)) await f();
      assert.ok(await until(() => gb.head.version === 2), 'carol\'s version arrived mid-build');
    }
    return G.nextState(h, { members: h.members.map((m) => (m.account === me.account ? { ...m, status: 'joined' } : m)) });
  };
  await bob.groups.commit(gb, build, me);
  assert.equal(builds, 2, 'rebuilt once on top of version 2');
  assert.ok(await until(() => same([alice, bob, carol], id) && g(alice, id).head.version === 3), 'one chain for everyone');
});

test('two admins moving to a new key at once: the old slot orders them, one chain', async () => {
  const net = makeNet();
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Dos admins', members: [{ nick: 'bob', role: 'admin' }, 'carol'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1] && g(carol, id)?.secrets[1]));
  await bob.groups.accept({ id }); await carol.groups.accept({ id }).catch(async () => { await sleep(50); await carol.groups.accept({ id }); });
  assert.ok(await until(() => same([alice, bob, carol], id) && g(alice, id).head.version === 3));
  net.hold = (to, op) => op === 'group.state' || op === 'group.key'; // neither sees the other's change in time
  const rs = await Promise.allSettled([alice.groups.edit(id, {}, { rekey: true }), bob.groups.edit(id, {}, { rekey: true })]);
  net.hold = null; for (const f of net.held.splice(0)) await f();
  assert.ok(rs.some((x) => x.status === 'fulfilled'));
  assert.ok(await until(() => same([alice, bob, carol], id) && [alice, bob, carol].every((c) => g(c, id).secrets[g(c, id).head.epoch])), 'same head and its key everywhere');
  await carol.groups.send({ id, text: 'clave nueva' });
  assert.ok(await until(() => texts(alice, id).includes('clave nueva') && texts(bob, id).includes('clave nueva')));
});

test('junk written to the relay by someone holding the key does not jam the group: an admin moves past it', async () => {
  const net = makeNet();
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Trabado', members: ['bob', { nick: 'carol', role: 'reader' }] });
  assert.ok(await until(() => g(carol, id)?.secrets[1]));
  // Carol (reader) writes junk as version 2 with the write key every member can derive.
  const k = await G.epochKeys(g(carol, id).secrets[1], id, 1);
  const blob = await G.sealBlob({ junk: true }, k.stateKey, k.slot, 2);
  const put = await net.relay.call({ type: 'group.put', slot: k.slot, version: 2, blob, writeKey: k.writeKey, sig: await G.signWithSeed(k.writeSeed, await putMessage(k.slot, 2, blob, k.writeKey)) });
  assert.equal(put.ok, true);
  await assert.rejects(bob.groups.accept({ id }), /trabado/);
  await alice.groups.edit(id, { name: 'Destrabado' });
  assert.equal(g(alice, id).head.name, 'Destrabado');
  assert.equal(g(alice, id).head.epoch, 2, 'moved to a new key past the junk');
  assert.ok(await until(() => g(bob, id).head.version === g(alice, id).head.version && g(bob, id).secrets[2]));
  await bob.groups.accept({ id });
  assert.ok(await until(() => same([alice, bob, carol], id)));
});

test('a signed version mailed to me but never put on the relay, landing during my put, does not fork me from the relay', async () => {
  const net = makeNet();
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map((n) => makePerson(n, net)));
  befriend(bob, alice); befriend(carol, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Bifurcada', members: ['bob', { nick: 'carol', role: 'admin' }] });
  assert.ok(await until(() => g(bob, id)?.secrets[1] && g(carol, id)?.secrets[1]));
  await bob.groups.accept({ id }); await carol.groups.accept({ id }).catch(async () => { await sleep(50); await carol.groups.accept({ id }); });
  assert.ok(await until(() => same([alice, bob, carol], id) && g(alice, id).head.version === 3));
  const ga = g(alice, id), gc = g(carol, id), carolMe = await carol.groups.me();
  // Carol (admin) signs a valid next version, mailed only to alice, never put on the relay; it lands on alice right
  // before the relay takes alice's own put of the same number.
  const forkOnce = (foreign) => {
    const real = alice.remoteChat.groupCall;
    alice.remoteChat.groupCall = async (f) => {
      if (f.type === 'group.put' && f.version === 4) {
        alice.remoteChat.groupCall = real;
        assert.equal(await alice.groups.applyChain(ga, [structuredClone(foreign.signed)], null), 1, 'the foreign version is applied first');
        if (foreign.secret) assert.equal(await alice.groups.takeSecret(ga, foreign.signed.state.epoch, foreign.secret), true);
        assert.equal(ga.head.version, 4);
      }
      return real(f);
    };
  };
  // 1) The fork moves to a new key; mine is a rename on the old one.
  const secret = G.newSecret(), k2 = await G.epochKeys(secret, id, 2);
  forkOnce({ signed: carol.groups.sign(await G.nextState(gc.head, { name: 'De carol', epoch: 2, writeKey: k2.writeKey, rekey: false }), carolMe), secret });
  await alice.groups.edit(id, { name: 'De alice' });
  assert.equal(ga.head.name, 'De alice', 'my device holds the version the relay stored');
  assert.equal(ga.head.epoch, 1);
  assert.equal(ga.hash, await G.stateHash(ga.head));
  assert.deepEqual(ga.chain.map((s) => s.state.version), [1, 2, 3, 4], 'the foreign step is gone, no duplicate number');
  assert.equal(ga.chain[3].state.name, 'De alice');
  assert.equal(ga.secrets[2], undefined, 'the fork\'s key is dropped');
  assert.ok(await until(() => same([alice, bob], id) && g(bob, id).head.name === 'De alice'));
  // 2) The fork is a rename on the old key; mine moves to a new key: the key kept is mine and it opens my version.
  assert.ok(await until(() => g(carol, id).head.version === 4));
  forkOnce({ signed: carol.groups.sign(await G.nextState(g(carol, id).head, { name: 'Otra de carol' }), carolMe) });
  await alice.groups.edit(id, {}, { rekey: true });
  assert.equal(ga.head.version, 5);
  assert.equal(ga.head.name, 'De alice');
  assert.equal(ga.head.epoch, 2);
  assert.equal((await G.epochKeys(ga.secrets[2], id, 2)).writeKey, ga.head.writeKey, 'the key held is the one of the applied version');
  assert.ok(await until(() => same([alice, bob, carol], id) && g(bob, id).secrets[2] === ga.secrets[2]));
});

test('the app dies between the two puts of a new key: after a restart the key is still there and everyone gets it', async () => {
  const net = makeNet();
  const [alice, bob] = await Promise.all(['alice', 'bob'].map((n) => makePerson(n, net)));
  befriend(bob, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Corte', members: ['bob'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1]));
  await bob.groups.accept({ id });
  assert.ok(await until(() => g(alice, id).head.version === 2));
  const put = alice.groups.putRelay.bind(alice.groups);
  alice.groups.putRelay = (gg, signed, secret, epoch) => (signed.state.epoch === 2 && epoch === 2 ? new Promise(() => {}) : put(gg, signed, secret, epoch)); // dies here
  void alice.groups.edit(id, {}, { rekey: true });
  assert.ok(await until(() => [...net.relay.slots.values()].some((sl) => sl.head === 3)), 'the old slot took version 3');
  // Restart: a new Groups on the saved state.
  const mapOf = alice.groups.mapOf;
  alice.groups = new Groups(alice); alice.groups.mapOf = mapOf;
  await alice.groups.pullRelay(g(alice, id));
  assert.equal(g(alice, id).head.epoch, 2);
  assert.ok(g(alice, id).secrets[2], 'the new key survived the restart');
  bob.groups.nextRelaySync = 0; bob.groups.tick();
  assert.ok(await until(() => g(bob, id).head.epoch === 2), 'bob reads version 3 from the old slot');
  bob.groups.nextRelaySync = 0; bob.groups.tick(); // the next relay round notices the missing key
  assert.ok(await until(() => g(bob, id).secrets[2]), 'bob asks and gets the key');
  await bob.groups.send({ id, text: 'sigo acá' });
  assert.ok(await until(() => texts(alice, id).includes('sigo acá')));
});

test('a lost group key is asked for again: the member is not stuck', async () => {
  const net = makeNet();
  const [alice, bob] = await Promise.all(['alice', 'bob'].map((n) => makePerson(n, net)));
  befriend(bob, alice);
  net.hold = (to, op) => to === bob && op === 'group.key';
  const { groupId: id } = await alice.groups.create({ name: 'Clave perdida', members: ['bob'] });
  assert.ok(await until(() => g(bob, id)?.status === 'invited'));
  net.hold = null; net.held = []; // the key is lost for good
  await assert.rejects(bob.groups.accept({ id }), /Todavía no llegó la clave/);
  assert.ok(await until(() => g(bob, id).secrets[1]), 'asking the members brought the key');
  await bob.groups.accept({ id });
  assert.ok(await until(() => g(alice, id).head.members.every((m) => m.status === 'joined')));
});

test('the relay stored the new key\'s version but its answer was lost: the key is kept and the group goes on', async () => {
  const net = makeNet();
  const [alice, bob] = await Promise.all(['alice', 'bob'].map((n) => makePerson(n, net)));
  befriend(bob, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Sin respuesta', members: ['bob'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1]));
  await bob.groups.accept({ id });
  assert.ok(await until(() => g(alice, id).head.version === 2));
  let drop = true;
  alice.remoteChat.groupCall = async (f) => { const r = await net.relay.call(f); if (f.type === 'group.put' && drop) { drop = false; throw Error('El relay no respondió.'); } return r; };
  await assert.rejects(alice.groups.edit(id, {}, { rekey: true }));
  assert.equal(g(alice, id).head.version, 2, 'not committed locally');
  await alice.groups.pullRelay(g(alice, id));
  assert.equal(g(alice, id).head.epoch, 2, 'the stored version comes back from the relay');
  assert.ok(g(alice, id).secrets[2], 'with its key');
  bob.groups.nextRelaySync = 0; bob.groups.tick();
  assert.ok(await until(() => g(bob, id).head.epoch === 2));
  bob.groups.nextRelaySync = 0; bob.groups.tick();
  assert.ok(await until(() => g(bob, id).secrets[2]), 'bob gets the key from alice');
});

// Two devices of one account wired to each other's account sync (core/device-sync.js), without a relay.
function linkSync(a, b) {
  const pa = { id: 'own', name: 'otro', publicKey: b.me.publicKey }, pb = { id: 'own', name: 'otro', publicKey: a.me.publicKey };
  a.state.peers.push(pa); b.state.peers.push(pb);
  for (const c of [a, b]) Object.assign(c.chat, { isOwn: (p) => p.id === 'own', convOf: () => '', devicesOf: () => [] });
  const sa = (a.deviceSync = new DeviceSync(a)), sb = (b.deviceSync = new DeviceSync(b));
  a.remoteChat.request = async (_peer, _op, body) => sb.serve(pb, structuredClone(body));
  b.remoteChat.request = async (_peer, _op, body) => sa.serve(pa, structuredClone(body));
  return { sa, sb, round: async (x) => { const s = x === a ? sa : sb; s.scan(); await s.roundWith(x === a ? pa : pb); } };
}
const devId = (c) => crypto.createHash('sha256').update(Buffer.from(spkiB64(c.me.publicKey), 'base64')).digest('hex');

test('a group whose first copy to my new device was lost still reaches it: the account sync names it and the device asks again', async () => {
  const net = makeNet();
  const [[alice, alice2], bob] = await Promise.all([makePerson('alice', net, 2), makePerson('bob', net)]);
  befriend(bob, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Perdido', members: ['bob'] });
  assert.ok(await until(() => g(bob, id)?.secrets[1]));
  net.online(alice2);
  net.hold = (to, op) => to === alice2 && ['group.state', 'group.key'].includes(op);
  assert.equal(await alice.groups.syncOwn(), 1, 'the mailbox took it: marked as sent');
  net.hold = null; net.held = []; // the envelopes expired in the relay
  await sleep(50);
  assert.equal(g(alice2, id), null);
  assert.equal(await alice.groups.syncOwn(), 0, 'syncOwn alone never sends it again');

  const { sb, round } = linkSync(alice, alice2);
  await round(alice2);
  const ref = alice2.state.sync.log.find((e) => e.op === 'group.ref' && e.data.gid === id);
  assert.ok(ref && ref.dev === devId(alice), 'the group arrives by reference');
  assert.deepEqual(Object.keys(ref.data).sort(), ['blocked', 'gid', 'status', 'version'], 'only a reference: no chain, no key');
  assert.deepEqual(alice2.state.sync.groupWant[id].devs, [devId(alice)]);
  // The device asks at once, but the first copy went out a moment ago: nothing is sent twice in a row.
  await round(alice2);
  assert.ok(g(alice, id).ownSent[devId(alice2)]);
  g(alice, id).ownSent[devId(alice2)] -= 11 * 60000; // ...the first copy went out a while ago
  await round(alice2);
  assert.equal(g(alice, id).ownSent[devId(alice2)], undefined, 'asked again: alice forgets she sent it');
  assert.equal(alice.groups.nextOwnSync, 0, 'and sends it on the next tick');
  assert.equal(await alice.groups.syncOwn(), 1);
  assert.ok(await until(() => g(alice2, id)?.secrets[1] && g(alice2, id).status === 'joined'), 'chain and key arrive sealed, like the first time');
  sb.scan();
  assert.equal(alice2.state.sync.groupWant[id], undefined, 'nothing left to ask');
  // No echo: the device that received the group does not log it back, and more rounds do not grow the logs.
  assert.equal(alice2.state.sync.log.some((e) => e.op.startsWith('group.') && e.dev === devId(alice2)), false);
  const sizes = () => `${alice.state.sync.log.length}/${alice2.state.sync.log.length}`;
  await round(alice); await round(alice2);
  const before = sizes();
  await round(alice); await round(alice2); await round(alice);
  assert.equal(sizes(), before, 'sin eco');
});

test('a group.del from an older version does not remove the group I hold at a newer one; a current one does, for good', async () => {
  const net = makeNet();
  const [alice, [bob, bob2]] = await Promise.all([makePerson('alice', net), makePerson('bob', net, 2)]);
  net.online(bob2);
  befriend(bob, alice); befriend(bob2, alice);
  const { groupId: id } = await alice.groups.create({ name: 'Vuelve', members: ['bob'] });
  assert.ok(await until(() => [bob, bob2].every((c) => g(c, id)?.secrets[1])));
  await bob.groups.accept({ id });
  await alice.groups.edit(id, { remove: ['bob'] });
  assert.ok(await until(() => [bob, bob2].every((c) => g(c, id).status === 'removed')));
  const { sb, round } = linkSync(bob, bob2);
  bob.deviceSync.scan(); sb.scan(); // both hold it: either may log its deletion later
  await bob.groups.leave({ id }); // bob deletes it at version 3...
  bob.deviceSync.scan();
  assert.ok(bob.state.sync.log.some((e) => e.op === 'group.del' && e.data.gid === id && e.data.version === 3));
  // ...while alice adds him again (version 4), which bob2 gets before bob's deletion.
  await alice.groups.invite({ id, members: ['bob'] });
  assert.ok(await until(() => g(bob2, id)?.head.version === 4 && g(bob2, id).status === 'invited'));
  await round(bob2);
  assert.equal(g(bob2, id)?.head.version, 4, 'the stale deletion loses to the newer version');
  // A deletion at the version held does remove it, and the tombstone keeps a replayed invitation out.
  sb.ingest([{ dev: 'e'.repeat(64), seq: 1, at: Date.now(), op: 'group.del', data: { gid: id, version: 4 } }]);
  assert.equal(g(bob2, id), null);
  assert.ok(bob2.state.groupGone.some((x) => x.id === id && x.version === 4));
  await bob2.groups.receive({ peer: null, pk: alice.me.publicKey, from: devId(alice) }, 'group.state', { group: id, chain: g(alice, id).chain, more: false });
  assert.equal(g(bob2, id), null, 'the same versions do not bring it back');
});
