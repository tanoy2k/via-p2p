import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createAccount, deviceEntry, signDeviceMap } from '../core/account.js';
import { ringMessage, verifyRing, deviceSignedBy, spkiB64, RING_SKEW_MS } from '../core/account-map.js';
import * as directory from '../infra/relay/directory.js';
import { ViaCore } from '../core/service.js';

// Calls carry the caller's signed @nick (docs/identity.md "Who is calling"): the DEVICE key signs who calls whom, the
// callee checks it against its own @nick and the caller's signed device map (or a stored contact).
const ed = () => crypto.generateKeyPairSync('ed25519');
const spki = (k) => k.export({ type: 'spki', format: 'der' }).toString('base64');
const pem = (k) => k.export({ type: 'spki', format: 'pem' });

async function caller(nick = 'carla') {
  const acc = await createAccount();
  const dev = ed();
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick, version: 1, devices: [await deviceEntry({ key: spki(dev.publicKey), name: 'Pixel' })] });
  // What GET /v1/web/directory?nick= answers for an account (publicView).
  const entry = { nick, person: 'Carla', account: acc.account, accountId: acc.accountId, signed, version: 1, verified: true };
  return { nick, acc, dev, entry };
}
function sign({ nick, acc, dev }, { callId = 'call_1', calleeNick = 'ana', withVideo = false, ts = Date.now(), account = true } = {}) {
  const sig = crypto.sign(null, Buffer.from(ringMessage({ callId, calleeNick, callerNick: nick, ts, withVideo })), dev.privateKey).toString('base64');
  return { v: 1, nick, ...(account && acc ? { account: acc.account } : {}), key: spki(dev.publicKey), alg: 'ed25519', ts, sig };
}

test('ring: the message is canonical and names callee, caller, call, time and video', () => {
  assert.equal(ringMessage({ callId: 'c1', calleeNick: 'ana', callerNick: 'carla', ts: 1733800000000, withVideo: true }),
    'via-call-ring-v1\n{"callId":"c1","calleeNick":"ana","callerNick":"carla","ts":1733800000000,"withVideo":true}');
});

test('ring: round trip verifies with the directory map and names the caller', async () => {
  const c = await caller();
  const auth = sign(c, { withVideo: true });
  assert.deepEqual(await verifyRing(auth, { callId: 'call_1', calleeNick: 'ana', withVideo: true, entry: c.entry }), { ok: true, nick: 'carla' });
  // @nick and the callee are compared clean, as they come from the directory and this account.
  assert.equal((await verifyRing(auth, { callId: 'call_1', calleeNick: '@Ana', withVideo: true, entry: c.entry })).ok, true);
});

test('ring: aimed at another callee, or another call, does not verify', async () => {
  const c = await caller();
  const auth = sign(c, { calleeNick: 'ana' });
  assert.equal((await verifyRing(auth, { callId: 'call_1', calleeNick: 'beto', withVideo: false, entry: c.entry })).reason, 'bad-signature');
  assert.equal((await verifyRing(auth, { callId: 'call_2', calleeNick: 'ana', withVideo: false, entry: c.entry })).ok, false);
});

test('ring: a stale or future timestamp does not verify', async () => {
  const c = await caller();
  const now = Date.now();
  const old = sign(c, { ts: now - RING_SKEW_MS - 1000 });
  assert.equal((await verifyRing(old, { callId: 'call_1', calleeNick: 'ana', entry: c.entry, now })).reason, 'stale');
  const future = sign(c, { ts: now + RING_SKEW_MS + 1000 });
  assert.equal((await verifyRing(future, { callId: 'call_1', calleeNick: 'ana', entry: c.entry, now })).reason, 'stale');
  const asText = { ...sign(c, { ts: now }), ts: String(now) };
  assert.equal((await verifyRing(asText, { callId: 'call_1', calleeNick: 'ana', entry: c.entry, now })).ok, false);
});

test('ring: a tampered withVideo does not verify', async () => {
  const c = await caller();
  const auth = sign(c, { withVideo: false });
  assert.equal((await verifyRing(auth, { callId: 'call_1', calleeNick: 'ana', withVideo: true, entry: c.entry })).reason, 'bad-signature');
});

test('ring: a key that is not in the caller\'s map does not verify (and says so, for one fresh lookup)', async () => {
  const c = await caller();
  const intruder = { ...c, dev: ed() };
  const auth = sign(intruder);
  assert.equal((await verifyRing(auth, { callId: 'call_1', calleeNick: 'ana', entry: c.entry })).reason, 'unknown-key');
  // Claiming the @nick with a map of another account: the claimed account must be the map's.
  const other = await caller('carla');
  assert.equal((await verifyRing(sign(c), { callId: 'call_1', calleeNick: 'ana', entry: other.entry })).ok, false);
  // A forged map (not signed by its account) is refused before any key is looked at.
  const forged = structuredClone(c.entry); forged.signed.map.devices[0].name = 'Otro';
  assert.equal((await verifyRing(sign(c), { callId: 'call_1', calleeNick: 'ana', entry: forged })).reason, 'bad-map');
  // Another @nick's map does not vouch for this one.
  const beto = await caller('beto');
  assert.equal((await verifyRing(sign({ ...beto, nick: 'carla' }), { callId: 'call_1', calleeNick: 'ana', entry: beto.entry })).ok, false);
});

test('ring: a legacy single-key entry (no account) verifies with that key only', async () => {
  const dev = ed();
  const legacy = { nick: 'web.vieja', publicKey: pem(dev.publicKey), device: 'Vía Web', verified: false };
  const c = { nick: 'web.vieja', acc: null, dev };
  assert.deepEqual(await verifyRing(sign(c, { account: false }), { callId: 'call_1', calleeNick: 'ana', entry: legacy }), { ok: true, nick: 'web.vieja' });
  assert.equal((await verifyRing(sign({ ...c, dev: ed() }, { account: false }), { callId: 'call_1', calleeNick: 'ana', entry: legacy })).reason, 'unknown-key');
  // A P-256 browser key (older web sessions) works the same way.
  const p256 = await crypto.webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const key = Buffer.from(await crypto.webcrypto.subtle.exportKey('spki', p256.publicKey)).toString('base64');
  const ts = Date.now();
  const sig = Buffer.from(await crypto.webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p256.privateKey,
    new TextEncoder().encode(ringMessage({ callId: 'call_1', calleeNick: 'ana', callerNick: 'web.p256', ts, withVideo: false })))).toString('base64');
  assert.equal((await verifyRing({ v: 1, nick: 'web.p256', key, alg: 'p256', ts, sig }, { callId: 'call_1', calleeNick: 'ana', entry: { nick: 'web.p256', publicKey: key } })).ok, true);
});

test('ring: no auth, a wrong version, or no entry never verifies', async () => {
  const c = await caller();
  for (const auth of [undefined, null, {}, 'x', { ...sign(c), v: 2 }]) {
    assert.equal((await verifyRing(auth, { callId: 'call_1', calleeNick: 'ana', entry: c.entry })).ok, false);
  }
  assert.equal((await verifyRing(sign(c), { callId: 'call_1', calleeNick: 'ana', entry: null })).reason, 'no-entry');
  assert.equal((await verifyRing({ ...sign(c), key: '%%%' }, { callId: 'call_1', calleeNick: 'ana', entry: c.entry })).reason, 'invalid');
  assert.equal((await verifyRing(sign(c), { callId: 'call_1', calleeNick: '', entry: c.entry })).reason, 'invalid');
});

test('relay: deviceSignedBy lives in account-map.js and directory.js re-exports the same function', () => {
  assert.equal(directory.deviceSignedBy, deviceSignedBy);
  const src = fs.readFileSync('infra/relay/directory.js', 'utf8');
  assert.doesNotMatch(src, /async function deviceSignedBy/);
  assert.doesNotMatch(src, /async function verifyAny/);
});

// The desktop core's actions (core/owner-actions.js call.ring.sign / call.ring.verify) over a stand-in core: the
// directory is a stubbed fetch, so the 10-minute cache and the one fresh lookup are visible.
function fakeCore({ nick, peers = [], devKey = ed(), account = null }) {
  const core = Object.create(ViaCore.prototype);
  core.state = { chatIdentity: { handle: nick }, peers };
  Object.defineProperty(core, 'me', { value: { publicKey: pem(devKey.publicKey) } }); // the real one is a getter
  core.identity = { private: { signingKey: devKey.privateKey.export({ type: 'pkcs8', format: 'pem' }), ...(account ? { account } : {}) } };
  core.remoteChat = { settings: () => ({ endpoint: 'https://relay.invalid', accessKey: 'k' }) };
  core.chat = { devicesOf: (conv) => peers.filter((p) => `@${p.via?.nick}` === conv) };
  return core;
}

test('core: call.ring.sign signs with the device key and the callee core verifies it (cache, one refetch)', async () => {
  const carlaDev = ed();
  const acc = await createAccount();
  let published = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'carla', version: 1, devices: [await deviceEntry({ key: spki(ed().publicKey), name: 'Otro' })] });
  const carla = fakeCore({ nick: 'carla', devKey: carlaDev, account: { account: acc.account, accountId: acc.accountId } });
  const ana = fakeCore({ nick: 'ana' });
  const realFetch = globalThis.fetch;
  let lookups = 0;
  globalThis.fetch = async (url) => {
    lookups++;
    assert.match(String(url), /\/v1\/web\/directory\?nick=carla$/);
    return new Response(JSON.stringify({ user: { nick: 'carla', account: acc.account, accountId: acc.accountId, signed: published } }), { status: 200 });
  };
  try {
    const auth = carla.signRing({ callId: 'call_9', calleeNick: 'ana', withVideo: false });
    assert.equal(auth.v, 1);
    assert.equal(auth.nick, 'carla');
    assert.equal(auth.key, spki(carlaDev.publicKey));
    assert.equal(auth.account, spkiB64(acc.account));
    assert.equal(crypto.verify(null, Buffer.from(ringMessage({ callId: 'call_9', calleeNick: 'ana', callerNick: 'carla', ts: auth.ts, withVideo: false })), carlaDev.publicKey, Buffer.from(auth.sig, 'base64')), true);
    // The map ana reads first does not list carla's new phone yet: not verified, one lookup.
    assert.deepEqual(await ana.verifyRing({ auth, callId: 'call_9', withVideo: false }), { verified: false });
    assert.equal(lookups, 1);
    // Carla's map now lists it: the cached copy misses the key, so ana reads the directory once more and verifies.
    published = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'carla', version: 2, devices: [...published.map.devices, await deviceEntry({ key: spki(carlaDev.publicKey), name: 'Pixel' })] });
    assert.deepEqual(await ana.verifyRing({ auth, callId: 'call_9', withVideo: false }), { verified: true, nick: 'carla' });
    assert.equal(lookups, 2);
    // Within 10 minutes the cached map answers.
    assert.equal((await ana.verifyRing({ auth, callId: 'call_9', withVideo: false })).verified, true);
    assert.equal(lookups, 2);
    // The callee is always ana's own @nick: the same ring checked by beto does not verify.
    assert.equal((await fakeCore({ nick: 'beto' }).verifyRing({ auth, callId: 'call_9', withVideo: false })).verified, false);
    // No auth: nothing to check, no lookup.
    assert.deepEqual(await ana.verifyRing({ callId: 'call_9', withVideo: false }), { verified: false });
    assert.equal(lookups, 3); // beto's lookup only
    assert.throws(() => fakeCore({ nick: '' }).signRing({ callId: 'call_9', calleeNick: 'ana' }), /apodo/);
  } finally { globalThis.fetch = realFetch; }
});

test('core: a stored contact of that @nick verifies offline and names the conversation', async () => {
  const carlaDev = ed();
  const contact = { id: 'dev1', publicKey: pem(carlaDev.publicKey), via: { nick: 'carla', shortHandle: '@carla' } };
  const ana = fakeCore({ nick: 'ana', peers: [contact] });
  const carla = fakeCore({ nick: 'carla', devKey: carlaDev });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const auth = carla.signRing({ callId: 'call_3', calleeNick: 'ana', withVideo: true });
    assert.deepEqual(await ana.verifyRing({ auth, callId: 'call_3', withVideo: true }), { verified: true, nick: 'carla', peerId: '@carla' });
    // Offline, a ring with another key under that @nick stays unverified.
    const other = fakeCore({ nick: 'carla' }).signRing({ callId: 'call_3', calleeNick: 'ana', withVideo: true });
    assert.deepEqual(await ana.verifyRing({ auth: other, callId: 'call_3', withVideo: true }), { verified: false });
  } finally { globalThis.fetch = realFetch; }
});

test('owner actions and the web core expose call.ring.sign / call.ring.verify', () => {
  const actions = fs.readFileSync('core/owner-actions.js', 'utf8');
  assert.match(actions, /case 'call\.ring\.sign': return core\.signRing\(p\);/);
  assert.match(actions, /case 'call\.ring\.verify': return core\.verifyRing\(p\);/);
  const web = fs.readFileSync('renderer/v2/modules/browser-core.js', 'utf8');
  assert.match(web, /'call\.ring\.sign': \(p\) => signRing\(p\)/);
  assert.match(web, /'call\.ring\.verify': \(p\) => verifyRing\(p\)/);
  assert.match(web, /lib\.verifyRing\(/);
  const android = fs.readFileSync('android/app/src/main/java/app/via/android/WebAppActivity.java', 'utf8');
  assert.match(android, /"call\.ring\.sign"\.equals\(action\)/);
  assert.match(android, /svc\.account\.verifyRing\(p\.optJSONObject\("auth"\)/);
});

// Static checks of the screen (renderer/v2/v2.js): no emulator or browser here.
const fnBody = (src, signature) => {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, signature);
  let depth = 0;
  for (let i = src.indexOf(') {', start) + 2; i < src.length; i++) { // the body, past any `= {}` default
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`unbalanced ${signature}`);
};

test('v2: callers are known only by a verified @nick, and the name allow-list is gone', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  // What earlier builds stored is deleted once; nothing reads or writes it any more.
  assert.equal(v2.split('via_v2_call_allow').length - 1, 1);
  assert.match(v2, /localStorage\.removeItem\('via_v2_call_allow'\);/);
  assert.doesNotMatch(v2, /allowedCallerNames|remove-allowed-caller/);
  const known = fnBody(v2, 'function isKnownContact(');
  assert.match(known, /if \(!caller\?\.verified \|\| !caller\.nick\) return false;/);
  assert.doesNotMatch(known, /\.name\b|toLowerCase\(\) ===/);
  // A contact is its '@nick' conversation (the verified via.nick), never a name.
  assert.match(fnBody(v2, 'function callerContact('), /ids\.has\(p\.id\)/);
  // A quick reply goes only to the verified caller's chat, never to whatever chat is open.
  const quick = fnBody(v2, 'function sendIncomingCallQuickReply(');
  assert.match(quick, /const targetPeer = callerContact\(inc\?\.caller\);/);
  assert.doesNotMatch(quick, /callerName|activePeerId\) \|\|/);
});

test('v2: Agendar adds a real contact (person.add), and only for a verified caller', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  assert.match(fnBody(v2, 'function showSaveContactPrompt('), /if \(!caller\?\.verified \|\| !caller\.nick \|\| isKnownContact\(caller\)\) return;/);
  const save = fnBody(v2, 'async function saveUnscheduledContact(');
  assert.match(save, /callCoreAction\('person\.add', \{ nick: clean \}\)/);
  assert.match(save, /await tryLoadLiveState\(\);/);
  assert.match(save, /if \(r\?\.unsupported\) \{\s*sendContactInvite\(clean/);
  assert.doesNotMatch(save, /localStorage/);
  // After a call, the prompt is offered only for a verified caller that is not a contact yet.
  assert.match(fnBody(v2, 'function stopCallSession('), /callState\.caller\?\.verified &&\s*!isKnownContact\(callState\.caller\)/);
});

test('v2: rings are signed when sent and verified (capped at 1.5 s) before they ring', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  assert.match(v2, /if \(msg\.type === 'ring' && !callState\.active\) \{\s*void showIncomingCallAlert\(msg\);/);
  assert.match(v2, /const RING_VERIFY_MS = 1500;/);
  const verify = fnBody(v2, 'async function verifyIncomingCaller(');
  assert.match(verify, /callCoreAction\('call\.ring\.verify', \{ auth: msg\.auth, callId: String\(msg\.callId \|\| ''\), withVideo: Boolean\(msg\.withVideo\) \}/);
  assert.match(verify, /Promise\.race\(\[check, new Promise\(\(resolve\) => setTimeout\(\(\) => resolve\(null\), RING_VERIFY_MS\)\)\]\)/);
  const alert = fnBody(v2, 'async function showIncomingCallAlert(');
  assert.match(alert, /caller = await verifyIncomingCaller\(msg\)/);
  assert.match(alert, /callState\.incoming = \{ callerName, label, caller, withVideo, unscheduled, callId: resolvedId \};/);
  // Contacts-only: a verified stranger leaves an invitation keyed by the verified @nick; an unverified ring none.
  assert.match(alert, /if \(caller\.verified && !\(appState\.contactInvitesIn \|\| \[\]\)\.some\(x => x\.status === 'pending' && x\.handle === caller\.nick\)\)/);
  assert.match(alert, /handle: caller\.nick,/);
  assert.match(alert, /caller\.verified \? 'verificado' : 'sin verificar'/);
  // Android hands over the raw auth.
  assert.match(v2, /window\.__viaNativeIncoming = \(callerName, withVideo, callId, auth\) => \{/);
  // The sender adds auth when signing works and rings unsigned otherwise.
  const start = fnBody(v2, 'async function startPeerCall(');
  assert.match(start, /const auth = await signCallRing\(callId, withVideo\);\s*if \(auth\) ringPayload\.auth = auth;/);
  assert.match(fnBody(v2, 'async function signCallRing('), /callCoreAction\('call\.ring\.sign', \{ callId, calleeNick, withVideo: Boolean\(withVideo\) \}/);
  // An ended call never rings again for 5 minutes, across reloads.
  assert.match(v2, /const ENDED_CALL_MS = 5 \* 60000;/);
  assert.match(fnBody(v2, 'function endIncomingCall('), /localStorage\.setItem\('via_v2_ended_calls'/);
});

test('v2: "solo contactos" is mirrored to Android, where the native ring reads it before the screen is up', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  assert.match(fnBody(v2, 'function mirrorCallsContactsOnly('), /callCoreAction\('preferences\.calls-contacts-only', \{ enabled: appState\.callsFromTrustedOnly === true \}/);
  assert.match(v2, /appState\.callsFromTrustedOnly = savedTrustedCalls === '1';\s*mirrorCallsContactsOnly\(\);/);
  assert.match(v2, /localStorage\.setItem\('via_v2_calls_trusted_only', appState\.callsFromTrustedOnly \? '1' : '0'\); \} catch \{\}\s*mirrorCallsContactsOnly\(\);/);
});

test('v2: with "solo contactos", a ring not verified in time is neither declined nor blocked; a re-ring retries', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  const verify = fnBody(v2, 'async function verifyIncomingCaller(');
  // No answer within RING_VERIFY_MS (or a core error) is pending, not a failure.
  assert.match(verify, /if \(!r\) return \{ \.\.\.unverified, pending: true \};/);
  const alert = fnBody(v2, 'async function showIncomingCallAlert(');
  const gate = alert.slice(alert.indexOf("if (unscheduled && appState.callsFromTrustedOnly === true) {"));
  const pending = gate.indexOf('if (caller.pending) return;');
  assert.ok(pending > 0 && pending < gate.indexOf('endIncomingCall(resolvedId);') && pending < gate.indexOf("sendCallSignal({ type: 'decline'"), 'pending returns before the decline');
});

test('v2: an answer from Android\'s notification waits for the verified ring\'s bar, with a timeout', () => {
  const v2 = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  assert.match(v2, /const ACCEPT_WHEN_READY_MS = 15000;/);
  const hook = v2.slice(v2.indexOf('window.__viaAcceptWhenReady = (callId) => {'), v2.indexOf('// msg: the ring as it arrived'));
  // The bar already up for that call: answered now; otherwise remembered for ACCEPT_WHEN_READY_MS.
  assert.match(hook, /if \(callState\.incoming && !callState\.active && \(!id \|\| callState\.incoming\.callId === id\)\) \{ acceptWhenReady = null; callCommand\('accept'\); return; \}/);
  assert.match(hook, /acceptWhenReady = id \? \{ callId: id, until: Date\.now\(\) \+ ACCEPT_WHEN_READY_MS \} : null;/);
  assert.match(fnBody(v2, 'function takeAcceptWhenReady('), /acceptWhenReady\.callId === callId && Date\.now\(\) < acceptWhenReady\.until/);
  // Honoured as soon as the verified ring's bar is filled in, before it rings again.
  const alert = fnBody(v2, 'async function showIncomingCallAlert(');
  const take = alert.indexOf("if (takeAcceptWhenReady(resolvedId)) { bar.hidden = false; callCommand('accept'); return; }");
  assert.ok(take > alert.indexOf('callState.incoming = {') && take < alert.indexOf('ringIncoming'), 'after the bar is set, before ringing');
});

test('web core: directory entries for rings are capped at 200, like the desktop core', () => {
  const web = fs.readFileSync('renderer/v2/modules/browser-core.js', 'utf8');
  assert.match(web, /if \(entry\) \{ ringEntries\.set\(nick, \{ entry, at: Date\.now\(\) \}\); if \(ringEntries\.size > 200\) ringEntries\.delete\(ringEntries\.keys\(\)\.next\(\)\.value\); \}/);
});
