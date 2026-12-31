// Easy device linking (core/account-link.js): real cores over a fake relay hub (real RemoteChat connect/stop/reconnect
// against fake sockets that apply the relay worker's delivery rules) and an in-memory directory.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { addressOf } from '../core/remote-crypto.js';
import { createAccount, deviceEntry, signDeviceMap } from '../core/account.js';
import { deviceIn, spkiB64 } from '../core/account-map.js';
import { claimAccount, recoveryFor } from '../infra/relay/directory.js';
import { requestTranscript, offerProof, pinProof, acceptMessage, joinAcceptMessage, parseOffer, cleanDeviceName, keyFingerprint, MAX_PIN_TRIES } from '../core/account-link.js';

// ---- fake relay (infra/relay/worker.js rules) --------------------------------------------------------------------
// A frame reaches `to` only if `to` allows `from` or accepts anonymous; a sender with allowAnonymous=false that writes
// to an address it did not announce gets its socket closed.
const hub = { sockets: new Map(), log: [], auths: [], hold: false, held: [], closedForUnannounced: 0 };
class FakeSocket {
  constructor(url) {
    this.addr = String(url).split('/v1/connect/')[1];
    this.readyState = 1;
    this.listeners = { message: [], close: [], error: [] };
    this.auth = null;
    hub.sockets.get(this.addr)?.close(1000, 'Reconnected');
    hub.sockets.set(this.addr, this);
    setImmediate(() => this.emit('message', { data: JSON.stringify({ type: 'challenge', nonce: 'n' + Math.random() }) }));
  }
  addEventListener(type, fn) { this.listeners[type]?.push(fn); }
  emit(type, ev) { for (const fn of this.listeners[type] || []) fn(ev); }
  close(code = 1000, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    if (hub.sockets.get(this.addr) === this) hub.sockets.delete(this.addr);
    setImmediate(() => this.emit('close', { code, reason }));
  }
  send(text) {
    if (this.readyState !== 1 || text === 'ping') return;
    const f = JSON.parse(text);
    if (f.type === 'auth') { this.auth = f; hub.auths.push({ addr: this.addr, allowed: f.allowed, allowAnonymous: f.allowAnonymous }); setImmediate(() => this.emit('message', { data: JSON.stringify({ type: 'ready', caps: [] }) })); return; }
    if (f.type !== 'relay' || !this.auth) return;
    if (this.auth.allowAnonymous === false && !this.auth.allowed.includes(f.to)) { hub.closedForUnannounced++; this.close(4003, 'not allowed'); return; }
    const entry = { from: this.addr, to: f.to, payload: f.payload };
    hub.log.push(entry);
    if (hub.hold) { hub.held.push(entry); return; }
    route(entry);
  }
}
function route({ from, to, payload }) {
  const dst = hub.sockets.get(to);
  if (!dst?.auth || !(dst.auth.allowed.includes(from) || dst.auth.allowAnonymous !== false)) return false;
  setImmediate(() => dst.emit('message', { data: JSON.stringify({ type: 'relay', from, payload }) }));
  return true;
}
globalThis.WebSocket = FakeSocket;

function fakeDirectory(t) {
  const m = new Map();
  const store = { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    if (fakeDirectory.down) return new Response('{}', { status: 503 });
    if (u.pathname === '/v1/web/account') { const r = await claimAccount(store, JSON.parse(opts.body)); return new Response(JSON.stringify(r.body), { status: r.status }); }
    if (u.pathname === '/v1/web/account-recovery') { const b = JSON.parse(opts.body); const r = await recoveryFor(store, b.nick, b.code); return new Response(JSON.stringify(r.body), { status: r.status }); }
    if (u.pathname === '/v1/web/directory') { const e = m.get(`dir:${u.searchParams.get('nick')}`); return new Response(JSON.stringify(e ? { user: e } : {}), { status: e ? 200 : 404 }); }
    return new Response('{}', { status: 404 });
  };
  t.after(() => { globalThis.fetch = real; fakeDirectory.down = false; hub.hold = false; hub.held = []; });
  return m;
}

const until = async (cond, ms = 4000) => { const end = Date.now() + ms; while (!(await cond())) { if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 20)); } return true; };
const settle = () => new Promise((r) => setTimeout(r, 80));

async function core(t, name = 'Equipo', directory) {
  directory ||= await fsp.mkdtemp(path.join(os.tmpdir(), 'via-link-'));
  const c = await new ViaCore({ directory, protect: (x) => Buffer.from(x), unprotect: (d) => d.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await c.stop(); await fsp.rm(directory, { recursive: true, force: true }).catch(() => {}); });
  c.identity.public.name = name;
  c.identity.private.remoteChat = { endpoint: 'https://relay.test', accessKey: 'k' };
  c.remoteChat.next = 0;
  c.remoteChat.tick();
  assert.ok(await until(() => c.remoteChat.status === 'online'), 'relay online');
  return c;
}
const from = (c) => addressOf(c.me.publicKey);
// A forged or replayed frame, handed to the core as if the relay delivered it from `src`.
const deliver = async (src, dst, frame) => { await dst.remoteChat.receive({ type: 'relay', from: typeof src === 'string' ? src : from(src), payload: frame.payload }); await settle(); };
const lastSent = (c, type) => { const e = [...hub.log].reverse().find((f) => f.from === from(c) && f.payload?.type === type); return e && { to: e.to, payload: e.payload }; };
const grantFor = (holder, kind, id, key) => holder.accountLink.issueGrant(kind, id, key);

async function holder(t) {
  const dir = fakeDirectory(t);
  const mac = await core(t, 'MacBook');
  mac.state.chatIdentity = { ...(mac.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  await mac.publishDirectory(true);
  assert.equal(mac.directoryStatus.ok, true, mac.directoryStatus?.error);
  return { dir, mac };
}

async function startA(mac, phone) {
  const offer = await mac.action('account.link.offer', {});
  const ask = await phone.action('account.link.join', { url: offer.url });
  assert.deepEqual(ask, { needsConfirm: true, nick: 'ana' });
  assert.equal(lastSent(phone, 'link.request'), undefined, 'nothing is sent before the explicit confirm');
  const join = await phone.action('account.link.join', { url: offer.url, confirm: true });
  assert.match(join.pin, /^\d{6}$/);
  const frame = lastSent(phone, 'link.request');
  assert.equal(frame.to, from(mac));
  assert.ok(!JSON.stringify(frame).includes(join.pin), 'the PIN never travels');
  assert.ok(await until(() => mac.accountLink.requests().requests.length === 1), 'the computer got the request');
  return { offer, join, frame };
}
const approveA = (mac, phone, { join, frame }) => mac.accountLink.approve({ id: frame.payload.id, pin: join.pin, grant: grantFor(mac, 'offer', frame.payload.id, phone.me.publicKey) });

test('fresh install: no account key until the person creates an account (nick)', async (t) => {
  fakeDirectory(t);
  const c = await core(t);
  assert.equal(c.identity.private.account, undefined);
  assert.equal(c.accountLink.freshProblem(), '');
});

test('A: the phone scans the computer QR, the owner types its PIN with a native grant, the phone adopts the same account', async (t) => {
  const { dir, mac } = await holder(t);
  const phone = await core(t, 'motorola edge 40 pro');
  const a = await startA(mac, phone);
  const reqs = mac.accountLink.requests().requests;
  assert.equal(reqs[0].name, 'motorola edge 40 pro');
  assert.equal(reqs[0].pin, undefined, 'the account device never shows a code to compare');
  await approveA(mac, phone, a);
  assert.equal(dir.get('dir:ana').signed.map.devices.length, 2);
  assert.ok(await until(() => phone.joinedAccount), 'the phone adopted');
  assert.equal(phone.identity.private.joined, true);
  assert.equal(phone.identity.private.account.accountId, mac.identity.private.account.accountId);
  assert.equal(phone.identity.private.account.privateKey, undefined, 'the account private key never leaves the computer');
  assert.equal(phone.state.chatIdentity.handle, 'ana');
  await assert.rejects(phone.ensureAccount(), (e) => e.status === 409);
  const posts = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { posts.push(String(url)); return real(url, o); };
  await phone.publishDirectory(true);
  globalThis.fetch = real;
  assert.equal(posts.filter((u) => u.includes('/v1/web/account')).length, 0, 'a joined device never publishes');
  assert.equal(mac.accountLink.liveOffer(), null, 'the offer is single-use');
  const sum = (await mac.action('account.status', {})).account;
  assert.deepEqual(sum.devices.map((d) => d.self).sort(), [false, true], 'Mis equipos marks this device');
  assert.match(sum.devices[0].fingerprint, /^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
});

test('BL1 A: an offer that names a @nick of another account is refused before "¿Es TU cuenta?"', async (t) => {
  await holder(t); // @ana belongs to the MacBook's account
  const evil = await core(t, 'Evil');
  evil.state.chatIdentity = { handle: 'mallory' };
  await evil.publishDirectory(true);
  assert.equal(evil.directoryStatus.ok, true);
  const offer = await evil.action('account.link.offer', {});
  const phone = await core(t, 'Phone');
  const forged = offer.url.replace('nick=mallory', 'nick=ana');
  await assert.rejects(phone.action('account.link.join', { url: forged }), (e) => e.code === 'NICK_MISMATCH' && /no es de la cuenta @ana/.test(e.message));
  // A @nick nobody registered is refused too, and so is a directory that cannot be read.
  await assert.rejects(phone.action('account.link.join', { url: offer.url.replace('nick=mallory', 'nick=nadie') }), (e) => e.code === 'NICK_MISMATCH');
  fakeDirectory.down = true;
  await assert.rejects(phone.action('account.link.join', { url: offer.url }), (e) => e.code === 'NICK_MISMATCH');
  fakeDirectory.down = false;
  assert.deepEqual(await phone.action('account.link.join', { url: offer.url }), { needsConfirm: true, nick: 'mallory' });
  assert.equal(lastSent(phone, 'link.request'), undefined);
});

test('A: joined survives a restart; a join cut short before the state was saved is repaired at boot', async (t) => {
  const { mac } = await holder(t);
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'via-link-restart-'));
  const phone = await core(t, 'Phone', directory);
  await approveA(mac, phone, await startA(mac, phone));
  assert.ok(await until(() => phone.joinedAccount));
  // Simulate a crash after the vault save: the state file lost the account part.
  phone.state.account = {};
  phone.state.chatIdentity = { ...phone.state.chatIdentity, handle: '' };
  phone.save();
  await phone.stop();
  const again = await new ViaCore({ directory, protect: (x) => Buffer.from(x), unprotect: (d) => d.toString(), discovery: false, peerPort: 0 }).start();
  t.after(() => again.stop());
  assert.equal(again.joinedAccount, true);
  assert.ok(again.state.account.signed, 'state repaired from the vault copy');
  assert.equal(again.state.chatIdentity.handle, 'ana');
  await assert.rejects(again.ensureAccount(), (e) => e.status === 409);
});

test('A: approving needs the native one-shot grant bound to that request and key; it is not an HTTP/MCP action', async (t) => {
  const { mac } = await holder(t);
  const phone = await core(t, 'Phone');
  const { join, frame } = await startA(mac, phone);
  const id = frame.payload.id;
  await assert.rejects(mac.accountLink.approve({ id, pin: join.pin }), (e) => e.code === 'NATIVE_APPROVAL');
  const stranger = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  await assert.rejects(mac.accountLink.approve({ id, pin: join.pin, grant: grantFor(mac, 'offer', id, stranger) }), (e) => e.code === 'NATIVE_APPROVAL');
  await assert.rejects(mac.accountLink.approve({ id, pin: join.pin, grant: grantFor(mac, 'join', id, phone.me.publicKey) }), (e) => e.code === 'NATIVE_APPROVAL');
  await assert.rejects(mac.accountLink.approve({ id, pin: join.pin, grant: mac.issueApproval().approval }), (e) => e.code === 'NATIVE_APPROVAL', 'a generic step-up token is not a grant');
  for (const action of ['account.link.approve', 'account.link.approve-join', 'account.link.grant']) {
    await assert.rejects(mac.action(action, { id, pin: join.pin }), (e) => e.status === 404, `${action} is not reachable over the owner API`);
  }
  const agentActions = JSON.parse(fs.readFileSync(new URL('../core/agent-actions.json', import.meta.url)));
  assert.ok(!Object.keys(agentActions).some((k) => k.startsWith('account.')), 'no account action for agents');
  const g = grantFor(mac, 'offer', id, phone.me.publicKey);
  await mac.accountLink.approve({ id, pin: join.pin, grant: g });
  assert.equal(mac.accountLink.takeGrant(g, 'offer', id, phone.me.publicKey), false, 'a grant is single use');
});

test('A: an attacker with the link races the real phone; the PIN picks the right one and 3 wrong PINs burn the offer', async (t) => {
  const { dir, mac } = await holder(t);
  const phone = await core(t, 'Phone');
  const evil = await core(t, 'Phone');
  const offer = await mac.action('account.link.offer', {});
  await evil.action('account.link.join', { url: offer.url, confirm: true });
  const p = await phone.action('account.link.join', { url: offer.url, confirm: true });
  assert.ok(await until(() => mac.accountLink.requests().requests.length === 2), 'the attacker cannot take the only slot');
  const evilId = lastSent(evil, 'link.request').payload.id;
  const g = () => grantFor(mac, 'offer', evilId, evil.me.publicKey);
  await assert.rejects(mac.accountLink.approve({ id: evilId, pin: p.pin, grant: g() }), (x) => x.code === 'BAD_PIN');
  await assert.rejects(mac.accountLink.approve({ id: evilId, pin: '000000', grant: g() }), (x) => x.code === 'BAD_PIN');
  await assert.rejects(mac.accountLink.approve({ id: evilId, pin: '111111', grant: g() }), (x) => x.code === 'OFFER_BURNED');
  assert.equal(MAX_PIN_TRIES, 3);
  assert.equal(mac.accountLink.liveOffer(), null);
  assert.equal(dir.get('dir:ana').signed.map.devices.length, 1, 'nothing was linked');
});

test('A: bad requests are dropped silently; a re-scan from the same phone replaces its earlier request', async (t) => {
  const { mac } = await holder(t);
  const phone = await core(t, 'Phone');
  let incoming = 0;
  mac.on('incoming', (ev) => { if (ev.kind === 'account-link') incoming++; });
  const offer = await mac.action('account.link.offer', {});
  hub.hold = true;
  await phone.action('account.link.join', { url: offer.url, confirm: true });
  const good = lastSent(phone, 'link.request');
  const tamper = (patch) => ({ payload: { ...good.payload, ...patch } });
  await deliver(phone, mac, tamper({ proof: 'x'.repeat(43) }));
  await deliver(phone, mac, tamper({ sig: Buffer.alloc(64).toString('base64url') }));
  await deliver(phone, mac, tamper({ net: 'canary' }));
  await deliver(phone, mac, tamper({ exp: good.payload.exp + 1 }));
  await deliver('f'.repeat(64), mac, good); // valid frame, wrong relay address
  assert.equal(incoming, 0);
  assert.equal(mac.accountLink.requests().requests.length, 0);
  await deliver(phone, mac, good);
  await deliver(phone, mac, good); // replay
  assert.equal(incoming, 1);
  // The person scans again (new id, new PIN): the new request replaces the old one, it is not dropped.
  const again = await phone.action('account.link.join', { url: offer.url, confirm: true });
  await deliver(phone, mac, lastSent(phone, 'link.request'));
  const reqs = mac.accountLink.requests().requests;
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].id, again.id);
  mac.accountLink.cancelOffer();
  assert.equal(mac.accountLink.onRequest({ from: from(phone), payload: good.payload }), false);
});

test('A: the phone accepts link.accept only from the offer device, signed with the offer key, with a map that lists both', async (t) => {
  const { mac } = await holder(t);
  const phone = await core(t, 'Phone');
  const a = await startA(mac, phone);
  hub.hold = true;
  await approveA(mac, phone, a);
  const accept = lastSent(mac, 'link.accept');
  const other = await core(t, 'Other');
  await deliver(other, phone, accept); // wrong address
  assert.equal(phone.joinedAccount, false);
  const forged = { payload: { ...accept.payload, sig: crypto.sign(null, Buffer.from(acceptMessage({ id: accept.payload.id, requesterAddr: from(phone), signed: accept.payload.signed })), other.identity.private.signingKey).toString('base64url') } };
  await deliver(mac, phone, forged);
  assert.equal(phone.joinedAccount, false);
  const acc = await createAccount();
  const devs = [await deviceEntry({ key: phone.me.publicKey, name: 'P' }), await deviceEntry({ key: mac.me.publicKey, name: 'M' })];
  const alien = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 9, devices: devs });
  const alienSig = crypto.sign(null, Buffer.from(acceptMessage({ id: accept.payload.id, requesterAddr: from(phone), signed: alien })), mac.identity.private.signingKey).toString('base64url');
  await deliver(mac, phone, { payload: { type: 'link.accept', id: accept.payload.id, signed: alien, sig: alienSig } });
  assert.equal(phone.joinedAccount, false);
  await deliver(mac, phone, { payload: { ...accept.payload, id: 'otro-id-123' } });
  assert.equal(phone.joinedAccount, false);
  await deliver(mac, phone, accept);
  assert.equal(phone.joinedAccount, true);
  await deliver(mac, phone, accept);
  assert.equal(phone.joinedAccount, true);
});

test('join is refused on a profile in use; a minted key is retired, never deleted; "no es mía → salir" brings it back', async (t) => {
  const { mac } = await holder(t);
  const used = await core(t, 'Used');
  used.state.chatIdentity = { handle: 'beto' };
  const offer = await mac.action('account.link.offer', {});
  await assert.rejects(used.action('account.link.join', { url: offer.url, confirm: true }), (e) => e.code === 'NOT_FRESH');
  used.state.chatIdentity = {};
  used.state.messages.push({ id: 'm1' });
  await assert.rejects(used.action('account.link.join', { url: offer.url, confirm: true }), (e) => e.code === 'NOT_FRESH');
  const phone = await core(t, 'Phone');
  phone.identity.private.account = await createAccount();
  const minted = phone.identity.private.account.accountId;
  const join = await phone.action('account.link.join', { url: offer.url, confirm: true });
  assert.ok(await until(() => mac.accountLink.requests().requests.length === 1));
  await approveA(mac, phone, { join, frame: lastSent(phone, 'link.request') });
  assert.ok(await until(() => phone.joinedAccount));
  assert.equal(phone.identity.private.retiredAccounts[0].accountId, minted);
  assert.match(phone.identity.private.retiredAccounts[0].privateKey, /BEGIN PRIVATE KEY/);
  await assert.rejects(phone.action('account.link.leave', {}), /Confirmá/);
  await phone.action('account.link.leave', { confirm: true });
  assert.equal(phone.joinedAccount, false);
  assert.equal(phone.identity.private.joined, undefined);
  assert.equal(phone.identity.private.account.accountId, minted);
  assert.equal(phone.state.chatIdentity.handle, '');
  assert.equal(phone.state.peers.some((p) => p.ownDevice), false);
});

test('network mismatch, expired offers, a full map and a device without the key are refused before anything is shown or sent', async (t) => {
  const { mac } = await holder(t);
  const phone = await core(t, 'Phone');
  const offer = await mac.action('account.link.offer', {});
  await assert.rejects(phone.action('account.link.join', { url: offer.url.replace('net=production', 'net=canary'), confirm: true }), /red de pruebas/);
  await assert.rejects(phone.action('account.link.join', { url: offer.url.replace(/exp=\d+/, `exp=${Date.now() - 1000}`), confirm: true }), (e) => e.status === 410);
  assert.equal(lastSent(phone, 'link.request'), undefined);
  await assert.rejects(phone.action('account.link.offer', {}), (e) => e.code === 'NOT_KEY_HOLDER');
  const a = mac.identity.private.account;
  const extra = [];
  for (let i = 0; i < 4; i++) extra.push(await deviceEntry({ key: crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }), name: `D${i}` }));
  const cur = mac.state.account.signed;
  mac.state.account.signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick: 'ana', version: cur.map.version + 1, devices: [...cur.map.devices, ...extra] });
  await assert.rejects(mac.action('account.link.offer', {}), (e) => e.code === 'MAP_FULL');
});

test('BL2 relay A: with "solo mis contactos" the offer really reopens delivery before the QR, and closes it after', async (t) => {
  const { mac } = await holder(t);
  mac.state.preferences = { ...(mac.state.preferences || {}), allowAnonymousMessages: false };
  await mac.accountLink.refreshRelay({ wait: true });
  const lastAuth = () => [...hub.auths].reverse().find((x) => x.addr === from(mac));
  assert.equal(lastAuth().allowAnonymous, false);
  const phone = await core(t, 'Phone');
  const a = await startA(mac, phone); // waits until the computer really got the request through the relay
  assert.equal(lastAuth().allowAnonymous, true, 'the relay was told before the QR was shown');
  await approveA(mac, phone, a);
  assert.ok(await until(() => phone.joinedAccount), 'the answer reached the phone');
  assert.ok(await until(() => lastAuth().allowAnonymous === false && mac.remoteChat.status === 'online'), 'the window closed after the single use');
  assert.equal(hub.closedForUnannounced, 0);
});

test('B: the new computer shows its key; the holder approves with a native grant; the computer confirms "es mi cuenta" and adopts', async (t) => {
  const { dir, mac: holderDev } = await holder(t);
  const laptop = await core(t, 'Notebook de Ana');
  const qr = await laptop.action('account.link.join-qr', {});
  assert.match(qr.url, /^via:\/\/account-join\?/);
  assert.equal(qr.fingerprint, keyFingerprint(laptop.me.publicKey));
  const seen = await holderDev.action('account.link.inspect', { url: qr.url });
  assert.equal(seen.name, 'Notebook de Ana');
  assert.equal(seen.fingerprint, qr.fingerprint, 'both screens show the same fingerprint');
  await assert.rejects(holderDev.accountLink.approveJoin({ url: qr.url }), (e) => e.code === 'NATIVE_APPROVAL');
  await holderDev.accountLink.approveJoin({ url: qr.url, grant: grantFor(holderDev, 'join', seen.n, seen.pub) });
  assert.equal(dir.get('dir:ana').signed.map.devices.length, 2);
  assert.ok(await until(() => laptop.accountLink.status().confirm), 'the computer got the signed map');
  assert.equal(laptop.joinedAccount, false, 'nothing is adopted before "¿Es TU cuenta?"');
  assert.deepEqual(laptop.accountLink.status().confirm, { nick: 'ana', holderName: 'MacBook' });
  assert.equal((await laptop.action('account.link.confirm', { confirm: true })).joined, true);
  assert.equal(laptop.joinedAccount, true);
  assert.ok(deviceIn(laptop.state.account.signed.map, laptop.me.publicKey));
});

test('BL2 relay B: with "solo mis contactos" the holder announces the computer before signing, and its socket survives', async (t) => {
  const { dir, mac: holderDev } = await holder(t);
  holderDev.state.preferences = { ...(holderDev.state.preferences || {}), allowAnonymousMessages: false };
  await holderDev.accountLink.refreshRelay({ wait: true });
  const laptop = await core(t, 'Laptop');
  const qr = await laptop.action('account.link.join-qr', {});
  const seen = await holderDev.action('account.link.inspect', { url: qr.url });
  const announced = [];
  const realLink = holderDev.linkDevice.bind(holderDev);
  holderDev.linkDevice = async (x) => { announced.push([...hub.auths].reverse().find((a) => a.addr === from(holderDev)).allowed.includes(from(laptop))); return realLink(x); };
  await holderDev.accountLink.approveJoin({ url: qr.url, grant: grantFor(holderDev, 'join', seen.n, seen.pub) });
  assert.deepEqual(announced, [true], 'the relay knew the computer before linkDevice signed');
  assert.equal(hub.closedForUnannounced, 0);
  assert.ok(await until(() => laptop.accountLink.status().confirm));
  // Relay unreachable: refused before anything is signed.
  const laptop2 = await core(t, 'Laptop 2');
  const qr2 = await laptop2.action('account.link.join-qr', {});
  const seen2 = await holderDev.action('account.link.inspect', { url: qr2.url });
  holderDev.remoteChat.connect = () => {};
  const before = dir.get('dir:ana').signed.map.version;
  await assert.rejects(holderDev.accountLink.approveJoin({ url: qr2.url, grant: grantFor(holderDev, 'join', seen2.n, seen2.pub) }), (e) => e.status === 503);
  assert.equal(dir.get('dir:ana').signed.map.version, before, 'nothing was signed');
});

test('B: a forged or other-account join.accept is ignored; saying "no es mía" adopts nothing', async (t) => {
  const { mac } = await holder(t);
  const laptop = await core(t, 'Laptop');
  const qr = await laptop.action('account.link.join-qr', {});
  const seen = await mac.action('account.link.inspect', { url: qr.url });
  hub.hold = true;
  await mac.accountLink.approveJoin({ url: qr.url, grant: grantFor(mac, 'join', seen.n, seen.pub) });
  const accept = lastSent(mac, 'join.accept');
  await deliver('f'.repeat(64), laptop, accept);
  assert.equal(laptop.accountLink.status().confirm, null);
  await deliver(mac, laptop, { payload: { ...accept.payload, n: 'x'.repeat(16) } });
  await deliver(mac, laptop, { payload: { ...accept.payload, sig: Buffer.alloc(64).toString('base64url') } });
  assert.equal(laptop.accountLink.status().confirm, null);
  await deliver(mac, laptop, accept);
  assert.ok(laptop.accountLink.status().confirm);
  assert.deepEqual(await laptop.action('account.link.confirm', { confirm: false }), { joined: false });
  assert.equal(laptop.joinedAccount, false);
  assert.equal(laptop.identity.private.joined, undefined);
});

test('BL1 B: a self-signed map that names a registered @nick of another account is refused', async (t) => {
  await holder(t); // @ana belongs to the MacBook's account
  const evil = await core(t, 'Evil');
  const laptop = await core(t, 'Laptop');
  const qr = await laptop.action('account.link.join-qr', {});
  const n = new URL(qr.url).searchParams.get('n');
  const acc = await createAccount();
  const devices = [await deviceEntry({ key: evil.me.publicKey, name: 'Evil' }), await deviceEntry({ key: laptop.me.publicKey, name: 'Laptop' })];
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 1, devices });
  const sig = crypto.sign(null, Buffer.from(joinAcceptMessage({ n, joinerAddr: from(laptop), signed })), evil.identity.private.signingKey).toString('base64url');
  await deliver(evil, laptop, { payload: { type: 'join.accept', n, net: 'production', nick: 'ana', from: evil.me.publicKey, signed, sig } });
  assert.equal(laptop.accountLink.status().confirm, null, 'never asks "¿Es TU cuenta @ana?" for a map the directory does not back');
});

test('the key holder can take a device out of the account; it cannot remove itself; a failed publish is reported', async (t) => {
  const { dir, mac } = await holder(t);
  const phone = await core(t, 'Phone');
  await approveA(mac, phone, await startA(mac, phone));
  const devices = dir.get('dir:ana').signed.map.devices;
  const phoneId = devices.find((d) => d.key === spkiB64(phone.me.publicKey)).id;
  const macId = devices.find((d) => d.key === spkiB64(mac.me.publicKey)).id;
  await assert.rejects(mac.action('account.device.remove', { id: macId }), /mismo equipo/);
  fakeDirectory.down = true;
  await assert.rejects(mac.action('account.device.remove', { id: phoneId }), (e) => e.status === 502 && /no se pudo publicar/.test(e.message));
  fakeDirectory.down = false;
  await mac.publishDirectory(true);
  assert.equal(dir.get('dir:ana').signed.map.devices.length, 1, 'the removal is published once the relay answers');
  assert.ok(await until(() => phone.joinedAccount));
  await assert.rejects(phone.action('account.device.remove', { id: macId }), (e) => e.status === 409);
});

test('with an authenticator set up, approving also needs a fresh code', async (t) => {
  const { mac } = await holder(t);
  const setup = await mac.action('security.setup', {});
  await mac.action('security.confirm', { code: totp(setup.secret).generate() });
  const phone = await core(t, 'Phone');
  const { join, frame } = await startA(mac, phone);
  const id = frame.payload.id;
  await assert.rejects(mac.accountLink.approve({ id, pin: join.pin, grant: grantFor(mac, 'offer', id, phone.me.publicKey) }), (e) => e.code === 'TOTP_REQUIRED');
  mac.identity.private.lastTotpStep = -1;
  await mac.accountLink.approve({ id, pin: join.pin, grant: grantFor(mac, 'offer', id, phone.me.publicKey), totpCode: totp(setup.secret).generate() });
});

test('a joined device cannot rename the account @nick; recovering the account key there clears "joined"', async (t) => {
  const { mac } = await holder(t);
  const setup = await mac.action('security.setup', {});
  await mac.action('security.confirm', { code: totp(setup.secret).generate() });
  await mac.protectAccount('mate con bizcochos');
  const phone = await core(t, 'Phone');
  const a = await startA(mac, phone);
  mac.identity.private.lastTotpStep = -1;
  await mac.accountLink.approve({ id: a.frame.payload.id, pin: a.join.pin, grant: grantFor(mac, 'offer', a.frame.payload.id, phone.me.publicKey), totpCode: totp(setup.secret).generate() });
  assert.ok(await until(() => phone.joinedAccount));
  await assert.rejects(phone.action('chat.identity', { handle: 'otra' }), (e) => e.status === 409);
  await phone.action('chat.identity', { handle: 'ana', person: 'Ana' });
  await phone.recoverAccount({ nick: 'ana', phrase: 'mate con bizcochos', code: totp(setup.secret).generate() });
  assert.equal(phone.joinedAccount, false);
  assert.equal(phone.identity.private.joined, undefined);
  assert.match(phone.identity.private.account.privateKey, /BEGIN PRIVATE KEY/);
});

test('wire vectors: transcript, offer proof, PIN proof and accept message are stable (shared with Android)', async () => {
  const vec = JSON.parse(fs.readFileSync(new URL('./account-link.vectors.json', import.meta.url)));
  const t = requestTranscript(vec.request);
  assert.equal(t, vec.transcript);
  assert.equal(offerProof(vec.request.sid, t), vec.offerProof);
  assert.equal(pinProof(vec.request.sid, vec.pin, t), vec.pinProof);
  assert.equal(acceptMessage({ id: vec.request.id, requesterAddr: vec.requesterAddr, signed: vec.signed }), vec.acceptMessage);
  assert.equal(joinAcceptMessage({ n: vec.n, joinerAddr: vec.requesterAddr, signed: vec.signed }), vec.joinAcceptMessage);
  assert.equal(cleanDeviceName('Mi\u202eteléfono\n  nuevo'), 'Mi teléfono nuevo');
  assert.throws(() => parseOffer('via://account-link?v=1&nick=ana'), /incompleto/);
});
