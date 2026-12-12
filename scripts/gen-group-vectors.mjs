// Writes test/vectors/group-state.json (docs/groups.md §10): fixed keys, a valid chain and chains that must fail.
// Ed25519 signatures are deterministic, so running it again gives the same file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { canonical, keyId } from '../core/account-map.js';
import { deviceEntry, signDeviceMap } from '../core/account.js';
import { epochKeys, genesis, nextState, sealBlob, signWithSeed, putMessage, stateMessage, verifyChain, verifyStep } from '../core/group-state.js';

const T0 = 1796000000000;
const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const key = (label) => {
  const seed = crypto.createHash('sha256').update(`via-vector-${label}`).digest();
  const priv = crypto.createPrivateKey({ key: Buffer.concat([PKCS8, seed]), format: 'der', type: 'pkcs8' });
  return { priv, pem: priv.export({ type: 'pkcs8', format: 'pem' }), spki: crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64') };
};
const secret = (label) => crypto.createHash('sha256').update(`via-vector-secret-${label}`).digest().toString('base64url');

const entry = (k, name, platform, protection = 'software') => deviceEntry({ key: k.spki, alg: 'ed25519', name, platform, protection, addedAt: T0 });
async function person(nick) {
  const acc = key(`${nick}-account`), dev = key(`${nick}-device`), dev2 = key(`${nick}-device2`), dev3 = key(`${nick}-device3`);
  const e1 = await entry(dev, `${nick} mac`, 'darwin'), e2 = await entry(dev2, `${nick} phone`, 'android', 'hardware'), e3 = await entry(dev3, `${nick} tablet`, 'android');
  const signMap = (version, devices, n = nick) => signDeviceMap({ privateKey: acc.pem, account: acc.spki, nick: n, version, devices, issuedAt: T0 });
  const map = await signMap(3, [e1, e2]);
  // Later maps: v4 adds a tablet (the phone stays), v5 removes the phone.
  return { nick, acc, account: await keyId(acc.spki), dev, dev2, dev3, map, mapV4: await signMap(4, [e1, e2, e3]), mapV5: await signMap(5, [e1, e3]), signMap, e1 };
}
const sign = (state, p, dev = p.dev, map = p.map) => ({ state, by: { key: dev.spki, map }, sig: crypto.sign(null, Buffer.from(stateMessage(state)), dev.priv).toString('base64') });

const alice = await person('alice'), bob = await person('bob'), carol = await person('carol'), dave = await person('dave'), erin = await person('erin');
const mallory = key('mallory-device');
const S = [secret(1), secret(2), secret(3)];
let ts = T0;
const tick = () => (ts += 1000);
const at = (p, role, status) => ({ account: p.account, nick: p.nick, role, status });

// ---- the valid chain
const v1 = await genesis({ owner: alice.account, nick: 'alice', name: 'Equipo Vía', secret: S[0], nonce: 'AAECAwQFBgcICQoLDA0ODw', ts: tick(),
  members: [{ account: bob.account, nick: 'bob', role: 'writer' }, { account: carol.account, nick: 'carol', role: 'reader' }] });
const chain = [sign(v1, alice)];
const step = async (patch, p, dev) => { const st = await nextState(chain.at(-1).state, { ...patch, ts: tick() }); chain.push(sign(st, p, dev)); return st; };
const v2 = await step({ members: v1.members.map((m) => (m.account === bob.account ? { ...m, status: 'joined' } : m)) }, bob, bob.dev2); // accept from bob's phone
const v3 = await step({ name: 'Equipo Vía (dev)', members: [...v2.members, at(dave, 'writer', 'invited')] }, alice);
const v4 = await step({ rekey: true, members: v3.members.filter((m) => m.account !== carol.account) }, carol); // carol declines
const k2 = await epochKeys(S[1], v1.group, 2);
const v5 = await step({ epoch: 2, writeKey: k2.writeKey, rekey: false }, alice); // rekey after the leave
const v6 = await step({ members: v5.members.map((m) => (m.account === bob.account ? { ...m, role: 'admin' } : m)) }, alice);
const k3 = await epochKeys(S[2], v1.group, 3);
await step({ epoch: 3, writeKey: k3.writeKey, members: v6.members.filter((m) => m.account !== dave.account) }, bob); // admin removes dave

// ---- chains that must fail: { name, from (index of the last valid version), signed }
const states = chain.map((c) => c.state);
const bad = [];
const tryBad = async (name, fromIdx, patch, p, { dev, map, raw } = {}) => {
  const base = fromIdx < 0 ? null : states[fromIdx];
  const st = raw ? await raw(base) : await nextState(base, { ...patch, ts: base.ts + 500 });
  bad.push({ name, from: fromIdx, signed: sign(st, p, dev || p.dev, map || p.map) });
};
await tryBad('writer adds someone', 1, { members: [...states[1].members, at(erin, 'writer', 'invited')] }, bob);
await tryBad('admin removes the owner', 5, { epoch: 3, writeKey: k3.writeKey, members: states[5].members.filter((m) => m.account !== alice.account) }, bob);
await tryBad('admin names an admin', 5, { members: [...states[5].members, at(erin, 'admin', 'invited')] }, bob);
await tryBad('removal without rekey', 5, { members: states[5].members.filter((m) => m.account !== dave.account) }, bob);
await tryBad('leave changes the epoch', 2, { epoch: 2, writeKey: k2.writeKey, members: states[2].members.filter((m) => m.account !== carol.account) }, carol);
await tryBad('leave without the rekey mark', 2, { members: states[2].members.filter((m) => m.account !== carol.account) }, carol);
await tryBad('edit in the old epoch after a leave', 3, { name: 'Sigo igual' }, alice);
await tryBad('admin demotes an admin (himself)', 5, { members: states[5].members.map((m) => (m.account === bob.account ? { ...m, role: 'writer' } : m)) }, bob);
await tryBad('admin removes himself with a rekey', 5, { epoch: 3, writeKey: k3.writeKey, members: states[5].members.filter((m) => m.account !== bob.account) }, bob);
await tryBad('accept by a joined member', 1, { members: states[1].members.map((m) => (m.account === bob.account ? { ...m, status: 'joined' } : m)), name: states[1].name }, bob);
await tryBad('leave combined with a rename', 2, { rekey: true, name: 'Me voy', members: states[2].members.filter((m) => m.account !== carol.account) }, carol);
await tryBad('signer is not a member', 2, { name: 'Intruso' }, erin);
await tryBad('nick change to a nick that is not the signer map', 1, { members: states[1].members.map((m) => (m.account === bob.account ? { ...m, nick: 'robert' } : m)) }, bob);
await tryBad('admin renames someone else', 2, { members: states[2].members.map((m) => (m.account === bob.account ? { ...m, nick: 'robert' } : m)) }, alice);
{ // a P-256 device in alice's map signs
  const pe = await deviceEntry({ key: key('alice-device').spki, alg: 'ed25519', name: 'alice mac', platform: 'darwin', protection: 'software', addedAt: T0 });
  const webSpki = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEawnzNBkvyQlmDMMtsH3yRRMNfZiWhiGyWkzHHvaN4yqi1ifhrGGBVaVGAv1CXTlxvqFmS7ojaFWIixuofr3hWw==';
  const we = await deviceEntry({ key: webSpki, alg: 'p256', name: 'alice web', platform: 'web', protection: 'software', addedAt: T0 });
  const mapP = await alice.signMap(4, [pe, we]);
  const st = await nextState(states[2], { name: 'Desde la web', ts: states[2].ts + 500 });
  bad.push({ name: 'P-256 device as signer', from: 2, signed: { state: st, by: { key: webSpki, map: mapP }, sig: sign(st, alice).sig } });
}
await tryBad('owner nick differs from the owner map at creation', -1, null, alice, { raw: async () => ({ ...v1, members: v1.members.map((m) => (m.account === alice.account ? { ...m, nick: 'alicia' } : m)) }) });
await tryBad('accept also changes the role', 0, { members: states[0].members.map((m) => (m.account === bob.account ? { ...m, status: 'joined', role: 'admin' } : m)) }, bob);
await tryBad('admin adds someone as joined', 2, { members: [...states[2].members, at(erin, 'writer', 'joined')] }, alice);
await tryBad('owner leaves', 2, { members: states[2].members.filter((m) => m.account !== alice.account) }, alice);
await tryBad('epoch up with the same write key', 2, { epoch: 2 }, alice);
await tryBad('version skipped', 2, {}, alice, { raw: async (b) => ({ ...(await nextState(b, { name: 'x', ts: b.ts + 1 })), version: b.version + 2 }) });
await tryBad('wrong previous hash', 2, {}, alice, { raw: async (b) => ({ ...(await nextState(b, { name: 'x', ts: b.ts + 1 })), prev: '0'.repeat(64) }) });
await tryBad('device not in the signer map', 2, { name: 'Tomado' }, alice, { dev: mallory });
await tryBad('26 members', 2, { members: [...states[2].members, ...Array.from({ length: 23 }, (_, i) => ({ account: crypto.createHash('sha256').update(`m${i}`).digest('hex'), nick: `m${i}x`, role: 'reader', status: 'invited' }))] }, alice);
bad.push({ name: 'state changed after signing', from: 2, signed: (() => { const c = structuredClone(chain[3]); c.state.name = 'Cambiado'; return c; })() });
bad.push({ name: 'creation with a foreign group id', from: -1, signed: sign({ ...v1, group: 'f'.repeat(64) }, alice) });

// ---- valid extra steps: a nick update, odd names (emoji, control char, U+2028, lone surrogate)
const extra = [];
{
  const st = await nextState(states[1], { ts: states[1].ts + 300, members: states[1].members.map((m) => (m.account === bob.account ? { ...m, nick: 'bobby' } : m)) });
  extra.push({ name: 'member updates own nick to the nick of a newer map', from: 1, signed: sign(st, bob, bob.dev, await bob.signMap(4, [bob.e1], 'bobby')), kind: 'nick' });
  for (const [label, name] of [['emoji', 'Equipo 🚀 Vía'], ['control char', 'a\u0001b'], ['U+2028', 'línea\u2028dos'], ['lone surrogate', 'x\ud800y']]) {
    const s2 = await nextState(states[2], { name, ts: states[2].ts + 300 });
    extra.push({ name: `name with ${label}`, from: 2, signed: sign(s2, alice), kind: 'edit' });
  }
}

// ---- device maps: older map still fine, removed device only stands if an admin builds on it [F-1]
const latest = {
  keepsPhone: { [bob.account]: bob.mapV4.map },
  phoneRemoved: { [bob.account]: bob.mapV5.map },
  alicePhoneRemoved: { [alice.account]: alice.mapV5.map },
};
// A fork after v2: alice's phone (removed later) adds erin as an invited admin. Erin's own accept must not count as
// the confirmation (she was not an admin before that step); alice's mac building on it does [F-1].
const forkStep = async (prev, patch, p, dev) => sign(await nextState(prev, { ...patch, ts: prev.ts + 500 }), p, dev);
const f3 = await forkStep(v2, { members: [...v2.members, at(erin, 'admin', 'invited')] }, alice, alice.dev2);
const f4self = await forkStep(f3.state, { members: f3.state.members.map((m) => (m.account === erin.account ? { ...m, status: 'joined' } : m)) }, erin);
const f4owner = await forkStep(f3.state, { name: 'Equipo Vía (confirmado)' }, alice);

// ---- raw JSON text: numbers written as 3.0 / 3e0 verify like 3; above 2^53 is rejected
const rawText = [];
{
  const text = JSON.stringify(chain[2]);
  for (const [label, from, to] of [['3.0', '"version":3,', '"version":3.0,'], ['3e0', '"version":3,', '"version":3e0,'], ['ts above 2^53', `"ts":${chain[2].state.ts}`, '"ts":9007199254740993']]) {
    if (!text.includes(from)) throw new Error(`raw: ${label}`);
    rawText.push({ name: `number ${label}`, from: 1, text: text.replace(from, to) });
  }
}

// ---- derived values
const k1 = await epochKeys(S[0], v1.group, 1);
const slot = k1.slot;
const keys = [];
for (const [i, s] of S.entries()) {
  const k = await epochKeys(s, v1.group, i + 1);
  keys.push({ epoch: i + 1, secret: s, stateKey: Buffer.from(k.stateKey).toString('hex'), writeSeed: Buffer.from(k.writeSeed).toString('hex'), writeKey: k.writeKey, slot: k.slot });
}
const blob = await sealBlob(chain[0], k1.stateKey, slot, 1, new Uint8Array(12).fill(7));
const put = await putMessage(slot, 1, blob, k1.writeKey);
const putSig = await signWithSeed(k1.writeSeed, put);

// Self-check before writing.
const all = await verifyChain(chain);
if (!all.ok) throw new Error(`valid chain fails: ${all.error}`);
for (const b of bad) {
  const r = await verifyStep(b.from < 0 ? null : states[b.from], b.signed);
  if (r.ok) throw new Error(`bad case passes: ${b.name}`);
  b.error = r.error;
}
for (const e of extra) {
  const r = await verifyStep(states[e.from], e.signed);
  if (!r.ok || r.kind !== e.kind) throw new Error(`extra fails: ${e.name} ${r.error || r.kind}`);
  e.hash = r.hash;
}
const mapCases = [];
for (const [name, lm, upTo, expect, fork] of [['older map, device still listed', 'keepsPhone', 7, true], ['phone removed, alice built on its step', 'phoneRemoved', 7, true], ['head signed by a removed device', 'phoneRemoved', 2, false],
  ['admin added by a removed device confirms itself', 'alicePhoneRemoved', 0, false, [f3, f4self]], ['owner confirms a step of her removed device', 'alicePhoneRemoved', 0, true, [f3, f4owner]]]) {
  const r = await verifyChain(fork ? [...chain.slice(0, 2), ...fork] : chain.slice(0, upTo), { latestMapOf: (a) => latest[lm][a] || null });
  if (r.ok !== expect) throw new Error(`map case: ${name} ${r.error}`);
  mapCases.push({ name, latest: lm, upTo, ...(fork ? { chain: [...chain.slice(0, 2), ...fork] } : {}), ok: r.ok, error: r.error || '' });
}
for (const rt of rawText) {
  const r = await verifyStep(states[rt.from], JSON.parse(rt.text));
  rt.ok = r.ok; rt.error = r.error || ''; rt.hash = r.hash || '';
}

const out = {
  note: 'docs/groups.md §10. Generated by scripts/gen-group-vectors.mjs; do not edit by hand.',
  accounts: Object.fromEntries([alice, bob, carol, dave, erin].map((p) => [p.nick, p.account])),
  chain: chain.map((c, i) => ({ signed: c, hash: all.steps[i].hash, kind: all.steps[i].kind, signer: all.steps[i].signer })),
  bad: bad.map(({ name, from, signed, error }) => ({ name, from, signed, error })),
  extra: extra.map(({ name, from, signed, kind, hash }) => ({ name, from, signed, kind, hash })),
  latestMaps: latest, mapCases, rawText,
  derived: { group: v1.group, slot, keys, blob: { version: 1, iv: '070707070707070707070707', value: blob, plain: canonical(chain[0]) }, put: { message: put, sig: putSig } },
};
fs.mkdirSync(new URL('../test/vectors/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../test/vectors/group-state.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(`ok: ${chain.length} valid versions, ${bad.length} bad cases, hash v1 ${all.steps[0].hash.slice(0, 12)}`);
console.log(bad.map((b) => `  ${b.name} → ${b.error}`).join('\n'));
