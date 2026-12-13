// The agent host against an in-memory relay (the real directory logic from infra/relay/directory.js, no network):
// --register gives the agent its own account, --adopt adds a second host to it (map version + 1), the core keeps the
// account's PUBLIC key only, it is opened as a joined device that never mints an account, never republishes the
// directory and never auto-accepts a file, its rings verify, and a restart keeps the same device.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAgentHost, adoptDevice, adoption, directoryLookup, openCore, readConfigFile } from '../scripts/agent-host/host.mjs';
import { Policy } from '../scripts/agent-host/policy.mjs';
import { askHost, askHostRing, serveRing } from '../scripts/agent-host/ring.mjs';
import { ViaCore } from '../core/service.js';
import { claimAccount, publicView } from '../infra/relay/directory.js';
import { createAccount, deviceEntry, signClaim, signDeviceMap } from '../core/account.js';
import { deviceIn, spkiB64, verifyRing } from '../core/account-map.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'via-agent-host-'));
process.env.HOME = fs.mkdtempSync(path.join(ROOT, 'home-'));
const savedToken = process.env.VIA_RELAY_TOKEN;
process.env.VIA_RELAY_TOKEN = 'a'.repeat(43);   // the test network's relay key, so nothing is fetched to learn it

// Every request goes to the relay's directory routes over a Map; anything else fails the test.
const store = new Map();
const kv = { get: async (k) => structuredClone(store.get(k) ?? null), put: async (k, v) => { store.set(k, structuredClone(v)); } };
const requests = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  requests.push(`${init.method || 'GET'} ${u.pathname}`);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.pathname === '/v1/web/account' && init.method === 'POST') { const r = await claimAccount(kv, JSON.parse(init.body), Date.now()); return json(r.body, r.status); }
  if (u.pathname === '/v1/web/directory') { const e = await kv.get(`dir:${u.searchParams.get('nick')}`); return e ? json({ ok: true, user: publicView(e) }) : json({ ok: false }, 404); }
  throw Error(`unexpected request: ${u.pathname}`);
};
after(() => {
  globalThis.fetch = realFetch;
  if (savedToken === undefined) delete process.env.VIA_RELAY_TOKEN; else process.env.VIA_RELAY_TOKEN = savedToken;
  fs.rmSync(ROOT, { recursive: true, force: true });
});

const relay = { endpoint: 'https://relay.invalid', accessKey: 'a'.repeat(43) };
const mode = (f) => fs.statSync(f).mode & 0o777;
const dir = (name) => path.join(ROOT, name);
const host = (name, extra = {}) => createAgentHost({ name: 'helper', network: 'canary', conf: dir(`${name}-conf`), profile: dir(`${name}-profile`), ...extra });

// A person's own account (the owner), published as the apps do.
async function person(nick) {
  const acc = await createAccount();
  const key = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick, version: 1, devices: [await deviceEntry({ key, name: 'Phone' })] });
  await claimAccount(kv, { nick, person: nick, signed, ...signClaim({ privateKey: acc.privateKey, nick, version: 1 }) }, Date.now());
  return { acc, key };
}

let first;   // the host that registered @helper.bot

test('--register: a new account for the agent, this host its only device, the key in a private file', async () => {
  first = host('first');
  const r = await first.register('helper.bot');
  assert.equal(r.nick, 'helper.bot');
  assert.equal(r.version, 1);
  const entry = await directoryLookup(relay, 'helper.bot');
  assert.equal(entry.version, 1);
  assert.equal(entry.accountId, r.accountId);
  assert.equal(entry.signed.map.devices.length, 1);
  assert.equal(entry.signed.map.devices[0].name, 'AI agent');

  const acct = JSON.parse(fs.readFileSync(first.files.account, 'utf8'));
  assert.equal(path.dirname(first.files.account), first.conf);
  assert.equal(mode(first.files.account), 0o600);
  assert.equal(mode(first.conf), 0o700);
  assert.equal(mode(first.files.vaultKeys), 0o600, 'the vault key is a private file, not the keychain');
  assert.ok(acct.accountKey.includes('PRIVATE KEY') && acct.registeredAt > 0);

  const core = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  const a = adoption(core);
  assert.equal(a.ok, true);
  assert.equal(a.nick, 'helper.bot');
  assert.equal(core.identity.private.account.privateKey, undefined);
  const vault = fs.readFileSync(path.join(first.profile, 'vault'));
  assert.ok(!vault.includes(acct.accountKey.split('\n')[1]), 'no account private key in the vault');
  assert.ok(deviceIn(entry.signed.map, core.identity.public.publicKey));

  await assert.rejects(first.register('helper.bot'), (e) => e.code === 'account-exists');
  const other = host('other', { accountFile: first.files.account });
  await assert.rejects(other.register('helper.two'), (e) => e.code === 'account-exists');
  assert.ok(!fs.existsSync(other.profile), 'refused before any profile is made');
  const status = await first.status();
  assert.equal(status.adoption.ok, true);
  assert.equal(status.pin, null);
});

test('--adopt: a second host joins the same account (version + 1), idempotent, the account file follows', async () => {
  const second = host('second', { accountFile: first.files.account });
  const r = await second.adopt();
  assert.equal(r.changed, true);
  assert.equal(r.version, 2);
  assert.equal(r.devices, 2);
  const entry = await directoryLookup(relay, 'helper.bot');
  assert.equal(entry.version, 2);
  assert.equal(JSON.parse(fs.readFileSync(first.files.account, 'utf8')).signed.map.version, 2, 'the account file keeps the new map');
  const again = await second.adopt();
  assert.equal(again.changed, false);
  const fresh = host('second', { accountFile: path.join(dir('second-conf'), 'none.json') });
  await assert.rejects(fresh.register('helper.two'), (e) => e.code === 'already-joined', 'a joined profile never takes a second account');
  assert.equal((await directoryLookup(relay, 'helper.bot')).version, 2);
  // The first host is still in the map it published.
  const firstCore = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  assert.ok(deviceIn(entry.signed.map, firstCore.identity.public.publicKey));
});

test('--adopt refuses a published map that another account signed, and an agent without an account file', async () => {
  const acct = JSON.parse(fs.readFileSync(first.files.account, 'utf8'));
  const other = await createAccount();
  const key = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  const signed = await signDeviceMap({ privateKey: other.privateKey, account: other.account, nick: 'helper.bot', version: 7, devices: [await deviceEntry({ key, name: 'Other' })] });
  const saved = store.get('dir:helper.bot');
  store.set('dir:helper.bot', { nick: 'helper.bot', person: 'x', account: spkiB64(other.account), accountId: other.accountId, signed, version: 7, updatedAt: Date.now() });
  try {
    const core = await openCore({ profile: dir('third-profile'), network: 'canary', vaultKeysFile: path.join(dir('third-conf'), 'host-vault-keys.json') });
    await assert.rejects(adoptDevice({ core, acct, relay }), (e) => e.code === 'map-other-account');
    assert.equal(adoption(core).ok, false);
    assert.equal(adoption(core).code, 'not-joined');
    assert.equal(core.identity.private.account, undefined, 'nothing adopted');
  } finally { store.set('dir:helper.bot', saved); }
  await assert.rejects(host('fourth').adopt(), (e) => e.code === 'no-account');
});

test('--owner pins the account key once; the owner is then recognised by key', async () => {
  const alice = await person('alice');
  const pin = await first.owner('alice');
  assert.equal(pin.nick, 'alice');
  assert.equal(pin.accountId, alice.acc.accountId);
  assert.equal(mode(path.join(first.conf, 'owner-canary.json')), 0o600);
  const policy = new Policy({ network: 'canary', conf: first.conf, lookup: (n) => directoryLookup(relay, n) });
  assert.equal((await policy.decide({ deviceKey: alice.key, text: 'hi' })).owner, true);
  await assert.rejects(first.owner('nobody'), (e) => e.code === 'owner-not-found');
  assert.equal((await first.status()).pin.nick, 'alice');
});

test('the host core is a joined device: no account of its own, no directory publishing, no automatic files', async () => {
  const core = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  assert.equal(core.joinedAccount, true);
  assert.equal(core.autoAcceptFiles, false);
  await assert.rejects(core.ensureAccount(), (e) => e.status === 409);
  core.remoteChat.settings = () => relay;
  const n = requests.length;
  await core.publishDirectory(true);
  assert.equal(requests.length, n, 'publishDirectory sends nothing');
  assert.equal(core.chat.receivesAutomatically('anyone'), false);
  // An ordinary core keeps its defaults.
  const plain = new ViaCore({ directory: dir('plain-profile'), protect: (t) => Buffer.from(t), unprotect: (d) => d.toString(), discovery: false, peerPort: 0, network: 'canary' });
  await plain.ready;
  assert.equal(plain.joinedAccount, false);
  assert.equal(plain.autoAcceptFiles, true);
});

test('a restart keeps the same device and the same account: the host never starts clean', async () => {
  const before = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  const key = before.identity.public.publicKey;
  const again = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  assert.equal(again.identity.public.publicKey, key);
  assert.equal(adoption(again).ok, true);
  assert.equal(again.identity.public.name, 'AI agent', 'hellos do not carry the machine name');
});

test('the ring socket: the host signs rings that a callee verifies; other networks, bad ids and no host fall back', async () => {
  const core = await openCore({ profile: first.profile, network: 'canary', vaultKeysFile: first.files.vaultKeys });
  const entry = await directoryLookup(relay, 'helper.bot');
  const sock = path.join(first.conf, 'host.sock');
  const served = await serveRing({ network: 'canary', sock, sign: (p) => core.signRing(p) });
  assert.ok(served);
  assert.equal(mode(sock), 0o600);
  const callId = `call_${Date.now()}_abc`;
  const auth = await askHostRing({ network: 'canary', callId, calleeNick: '@Alice', sock });
  assert.equal(auth.nick, 'helper.bot');
  assert.deepEqual(await verifyRing(auth, { callId, calleeNick: 'alice', withVideo: false, entry }), { ok: true, nick: 'helper.bot' });
  assert.equal((await verifyRing(auth, { callId, calleeNick: 'bob', withVideo: false, entry })).ok, false, 'bound to the callee');
  assert.equal(await askHostRing({ network: 'production', callId: 'call_2', calleeNick: 'alice', sock }), null, 'other network');
  assert.equal(await askHostRing({ network: 'canary', callId: 'bad id with spaces', calleeNick: 'alice', sock }), null);
  assert.equal(await serveRing({ network: 'canary', sock, sign: () => ({}) }), null, 'a live host keeps its socket');
  await served.close();
  assert.ok(!fs.existsSync(sock));
  assert.equal(await askHostRing({ network: 'canary', callId: 'call_3', calleeNick: 'alice', sock }), null, 'no host');
  fs.writeFileSync(sock, '');   // left by a host that died: replaced
  const replaced = await serveRing({ network: 'canary', sock, sign: () => ({ v: 1, nick: 'n', sig: 's' }) });
  assert.equal((await askHostRing({ network: 'canary', callId: 'call_4', calleeNick: 'alice', sock }))?.sig, 's');
  await replaced.close();
});

test('the ring socket takes extra operations a host adds: same network check, errors by code, unknown ops refused', async () => {
  const sock = path.join(first.conf, 'ops.sock');
  const seen = [];
  const served = await serveRing({ network: 'canary', sock, sign: () => ({}), ops: {
    'echo.size': async (req) => { seen.push(req.op); return { size: String(req.text).length, ok: false }; },
    'always.fails': async () => { throw Object.assign(Error('no'), { code: 'nope' }); },
  } });
  try {
    assert.deepEqual(await askHost({ sock, request: { op: 'echo.size', network: 'canary', text: 'hola' } }), { size: 4, ok: true });
    assert.deepEqual(await askHost({ sock, request: { op: 'echo.size', network: 'production', text: 'hola' } }), { ok: false, error: 'other-network' });
    assert.deepEqual(await askHost({ sock, request: { op: 'always.fails', network: 'canary' } }), { ok: false, error: 'nope' });
    assert.deepEqual(await askHost({ sock, request: { op: 'toString', network: 'canary' } }), { ok: false, error: 'unknown-op' });
    assert.deepEqual(seen, ['echo.size']);
  } finally { await served.close(); }
  assert.equal(await askHost({ sock, request: { op: 'echo.size', network: 'canary' } }), null, 'no host');
});

test('an operation runs once per connection, and operations never use up the ring budget', async () => {
  const sock = path.join(first.conf, 'once.sock');
  let runs = 0, release;
  const gate = new Promise((r) => { release = r; });
  const served = await serveRing({ network: 'canary', sock, maxPerMinute: 2, sign: () => ({ s: 1 }), ops: {
    slow: async () => { runs++; await gate; return {}; },
    quick: async () => ({}),
  } });
  try {
    const net = await import('node:net');
    const c = net.connect(sock);
    c.resume();   // read the answer, so the connection can close
    await new Promise((r) => c.on('connect', r));
    c.write(JSON.stringify({ op: 'slow', network: 'canary' }) + '\n');
    for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 10)); c.write('x'); }
    release();
    await new Promise((r) => c.on('close', r));
    assert.equal(runs, 1, 'bytes after the request never run it again');
    assert.deepEqual(await askHost({ sock, request: { op: 'quick', network: 'canary' } }), { ok: true });
    assert.deepEqual(await askHost({ sock, request: { op: 'quick', network: 'canary' } }), { ok: false, error: 'rate' });
    const ring = await askHost({ sock, request: { op: 'call.ring.sign', network: 'canary', callId: 'call_1', calleeNick: 'ana' } });
    assert.deepEqual(ring, { ok: true, auth: { s: 1 } }, 'rings keep their own budget');
  } finally { await served.close(); }
});

test('defaults: ~/.config/via-agents/<name>/ and a per-network profile; config.json is private and checked', () => {
  const h = createAgentHost({ name: 'pip' });
  assert.equal(h.conf, path.join(os.homedir(), '.config', 'via-agents', 'pip'));
  assert.ok(h.profile.endsWith(path.join('pip', 'canary')));
  if (process.platform === 'darwin') assert.equal(h.profile, path.join(os.homedir(), 'Library', 'Application Support', 'ViaAgents', 'pip', 'canary'));
  assert.equal(h.files.account, path.join(h.conf, 'account-canary.json'));
  assert.equal(h.files.token, path.join(h.conf, 'claude-oauth-token'));
  assert.equal(h.files.ring, null, 'no ring socket unless asked for');
  assert.throws(() => createAgentHost({ name: '../x' }), (e) => e.code === 'bad-name');
  assert.throws(() => createAgentHost({ name: 'pip', network: 'mainnet' }), (e) => e.code === 'bad-network');
  const file = path.join(dir('cfg'), 'config.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ texts: { stranger: 'Private agent.', bogus: 'x' }, limits: { perHour: 5, dailyUsd: -1 }, model: 'sonnet', brain: 'x' }), { mode: 0o644 });
  fs.chmodSync(file, 0o644);
  assert.throws(() => readConfigFile(file), (e) => e.code === 'file-mode');
  fs.chmodSync(file, 0o600);
  assert.deepEqual(readConfigFile(file), { texts: { stranger: 'Private agent.' }, limits: { perHour: 5 }, model: 'sonnet' });
  const custom = createAgentHost({ name: 'pip', texts: { stranger: 'Private agent.' }, limits: { perHour: 5 } });
  assert.equal(custom.texts.stranger, 'Private agent.');
  assert.equal(custom.limits.perHour, 5);
});

test('opening the core makes a profile folder that already existed private (mode 700)', async () => {
  const profile = dir('loose-profile');
  fs.mkdirSync(profile, { recursive: true });
  fs.chmodSync(profile, 0o755);
  await openCore({ profile, network: 'canary', vaultKeysFile: path.join(dir('loose-conf'), 'host-vault-keys.json') });
  assert.equal(mode(profile), 0o700);
});
