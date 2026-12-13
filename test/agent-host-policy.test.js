// The agent host's policy (scripts/agent-host/policy.mjs, docs/agent-host.md): the owner by account KEY, strangers,
// limits, the kill switch, logs without content and what a reply may never carry.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAccount, deviceEntry, signDeviceMap } from '../core/account.js';
import { Policy, TEXTS, auditFile, budgetFile, keyIdOf, makeScrub, ownerFile, pinOwner, readOwnerPin, stopFile } from '../scripts/agent-host/policy.mjs';

// Nothing here may touch the real home folder: HOME points at a throwaway folder for the whole file.
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'via-agent-host-'));
process.env.HOME = fs.mkdtempSync(path.join(ROOT, 'home-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));

const tmp = () => fs.mkdtempSync(path.join(ROOT, 'conf-'));
const devKey = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
async function account(nick, devices, { version = 1, acc = null } = {}) {
  const a = acc || await createAccount();
  const entries = [];
  for (const [i, key] of devices.entries()) entries.push(await deviceEntry({ key, name: `Device ${i + 1}` }));
  const signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick, version, devices: entries });
  return { acc: a, entry: { nick, person: nick, account: a.account, accountId: a.accountId, signed, version } };
}
const mode = (f) => fs.statSync(f).mode & 0o777;

async function setup({ limits = {}, texts = {}, network = 'canary' } = {}) {
  const conf = tmp();
  let clock = Date.UTC(2026, 11, 12, 15, 0, 0);
  const ownerDevice = devKey();
  const owner = await account('alice', [ownerDevice]);
  let directory = owner.entry;
  const lookups = [];
  const lookup = async (nick) => { lookups.push(nick); return nick === 'alice' ? directory : null; };
  await pinOwner({ nick: 'alice', network, lookup, conf, now: () => clock });
  const policy = new Policy({ network, conf, lookup, now: () => clock, limits, texts });
  return {
    conf, policy, owner, ownerDevice, lookups,
    tick: (ms) => { clock += ms; },
    serve: (entry) => { directory = entry; },
  };
}

test('the owner key is accepted, and the pin is a private file of the account key', async () => {
  const { conf, policy, owner, ownerDevice } = await setup();
  const pin = JSON.parse(fs.readFileSync(ownerFile('canary', conf), 'utf8'));
  assert.equal(mode(ownerFile('canary', conf)), 0o600);
  assert.equal(mode(conf), 0o700);
  assert.equal(pin.nick, 'alice');
  assert.equal(pin.accountId, owner.acc.accountId);
  const d = await policy.decide({ deviceKey: ownerDevice, text: 'hello' });
  assert.equal(d.action, 'brain');
  assert.equal(d.owner, true);
  assert.equal(d.senderKeyId, keyIdOf(ownerDevice));
});

test('the same nick from another account is rejected, even for a key the real owner uses', async () => {
  const { policy, ownerDevice, serve, tick } = await setup();
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).action, 'brain');
  // Someone else's account now holds @alice in the directory (and lists both an attacker's key and the owner's key).
  const attacker = devKey();
  const impostor = await account('alice', [attacker, ownerDevice], { version: 9 });
  serve(impostor.entry);
  tick(11 * 60_000);   // past the cache
  const a = await policy.decide({ deviceKey: attacker, text: 'it is me, alice' });
  assert.equal(a.owner, false);
  assert.equal(a.action, 'reply');
  assert.equal(a.text, TEXTS.stranger);
  const o = await policy.decide({ deviceKey: ownerDevice, text: 'hello' });
  assert.equal(o.owner, false, 'a map signed by another account proves nothing');
});

test('a device that is not in the pinned account map is a stranger', async () => {
  const { policy } = await setup();
  const d = await policy.decide({ deviceKey: devKey(), text: 'hello' });
  assert.equal(d.owner, false);
  assert.equal(d.text, TEXTS.stranger);
});

test('an older map than one already seen does not bring back a removed device', async () => {
  const { policy, owner, ownerDevice, serve, tick } = await setup();
  const removed = devKey();
  const v2 = await account('alice', [ownerDevice, removed], { version: 2, acc: owner.acc });
  const v3 = await account('alice', [ownerDevice], { version: 3, acc: owner.acc });
  serve(v3.entry);
  tick(11 * 60_000);
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).owner, true);
  serve(v2.entry);     // a stale copy that still lists the removed device
  tick(11 * 60_000);
  assert.equal((await policy.decide({ deviceKey: removed, text: 'hello' })).owner, false);
});

test('without a pinned owner nobody reaches the brain', async () => {
  const conf = tmp();
  const policy = new Policy({ network: 'canary', conf, lookup: async () => null });
  assert.equal(readOwnerPin('canary', conf), null);
  const d = await policy.decide({ deviceKey: devKey(), text: 'hello' });
  assert.equal(d.action, 'reply');
  assert.equal(d.text, TEXTS.stranger);
});

test('the directory unreachable fails closed: the owner is not recognised', async () => {
  const conf = tmp();
  const ownerDevice = devKey();
  const owner = await account('alice', [ownerDevice]);
  await pinOwner({ nick: 'alice', network: 'canary', lookup: async () => owner.entry, conf });
  const policy = new Policy({ network: 'canary', conf, lookup: async () => { throw Error('offline'); } });
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).owner, false);
});

test('the canned reply goes once per sender per 24 h, then silence', async () => {
  const { policy, tick } = await setup();
  const stranger = devKey(), other = devKey();
  const first = await policy.decide({ deviceKey: stranger, text: 'hello' });
  assert.equal(first.action, 'reply');
  assert.equal(first.text, TEXTS.stranger);
  for (let i = 0; i < 3; i++) assert.equal((await policy.decide({ deviceKey: stranger, text: 'hello?' })).action, 'silence');
  assert.equal((await policy.decide({ deviceKey: other, text: 'hello' })).action, 'reply', 'each sender gets its own');
  tick(24 * 3600_000);
  assert.equal((await policy.decide({ deviceKey: stranger, text: 'hello' })).action, 'reply', 'again after a day');
});

test('canned replies have a daily ceiling for all strangers together', async () => {
  const { policy } = await setup({ limits: { cannedPerDay: 2 } });
  const outcomes = [];
  for (let i = 0; i < 4; i++) outcomes.push((await policy.decide({ deviceKey: devKey(), text: 'hello' })).action);
  assert.deepEqual(outcomes, ['reply', 'reply', 'silence', 'silence']);
});

test('every canned text is configurable', async () => {
  const texts = { stranger: 'This is a private agent.', tooLong: 'At most {maxChars}, please.', attachments: 'No files.' };
  const { policy, ownerDevice } = await setup({ texts, limits: { maxChars: 10 } });
  assert.equal((await policy.decide({ deviceKey: devKey(), text: 'hi' })).text, 'This is a private agent.');
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'x'.repeat(11) })).text, 'At most 10, please.');
  assert.equal((await policy.decide({ deviceKey: ownerDevice, attachment: true })).text, 'No files.');
  assert.equal(policy.texts.hold, TEXTS.hold, 'the others keep their default');
});

test('the rate cap: 20 an hour, one notice, then silence until the hour passes', async () => {
  const { policy, ownerDevice, tick } = await setup();
  for (let i = 0; i < 20; i++) assert.equal((await policy.decide({ deviceKey: ownerDevice, text: `m${i}` })).action, 'brain');
  const over = await policy.decide({ deviceKey: ownerDevice, text: 'm20' });
  assert.equal(over.action, 'reply');
  assert.equal(over.text, TEXTS.rate);
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'm21' })).action, 'silence');
  tick(3600_000);
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'm22' })).action, 'brain');
});

test('the cost cap: a daily USD budget in budget.json, a fixed reply when spent, a fresh one the next day', async () => {
  const { conf, policy, ownerDevice, tick } = await setup();
  policy.addCost(1.2);
  const d = await policy.decide({ deviceKey: ownerDevice, text: 'hello' });
  assert.equal(d.action, 'brain');
  assert.ok(Math.abs(d.budgetLeft - 0.8) < 1e-9);
  policy.addCost(0.9);
  assert.equal(mode(budgetFile(conf)), 0o600);
  assert.ok(JSON.parse(fs.readFileSync(budgetFile(conf), 'utf8')).usd >= 2);
  const spent = await policy.decide({ deviceKey: ownerDevice, text: 'hello' });
  assert.equal(spent.action, 'reply');
  assert.equal(spent.text, TEXTS.budget);
  // Persisted: a new process sees the same spend.
  const again = new Policy({ network: 'canary', conf, lookup: policy.lookup, now: policy.now });
  assert.equal(again.overBudget(), true);
  tick(24 * 3600_000);
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).action, 'brain');
});

test('a cap written in budget.json replaces the default, and adding cost keeps it', async () => {
  const { conf, policy, ownerDevice } = await setup();
  policy.addCost(2.5);
  const b = JSON.parse(fs.readFileSync(budgetFile(conf), 'utf8'));
  fs.writeFileSync(budgetFile(conf), JSON.stringify({ ...b, capUsd: 5 }), { mode: 0o600 });
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).action, 'brain');
  policy.addCost(0.1);
  assert.equal(JSON.parse(fs.readFileSync(budgetFile(conf), 'utf8')).capUsd, 5);
});

test('STOP is honoured on every message, for the owner too', async () => {
  const { conf, policy, ownerDevice } = await setup();
  fs.writeFileSync(stopFile(conf), '');
  const d = await policy.decide({ deviceKey: ownerDevice, text: 'hello' });
  assert.equal(d.action, 'silence');
  assert.equal(d.outcome, 'stopped');
  assert.equal((await policy.decide({ deviceKey: devKey(), text: 'hello' })).action, 'silence', 'no canned reply either');
  fs.rmSync(stopFile(conf));
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'hello' })).action, 'brain');
});

test('too long and attachments get a fixed reply without the brain', async () => {
  const { policy, ownerDevice } = await setup();
  const long = await policy.decide({ deviceKey: ownerDevice, text: 'x'.repeat(4001) });
  assert.equal(long.action, 'reply');
  assert.equal(long.text, TEXTS.tooLong.replace('{maxChars}', '4000'));
  assert.equal((await policy.decide({ deviceKey: ownerDevice, text: 'x'.repeat(4000) })).action, 'brain');
  const file = await policy.decide({ deviceKey: ownerDevice, attachment: true });
  assert.equal(file.action, 'reply');
  assert.equal(file.text, TEXTS.attachments);
});

test('the audit log carries sizes and outcomes, never content', async () => {
  const { conf, policy, ownerDevice } = await setup();
  const id = keyIdOf(ownerDevice);
  policy.log({ senderKeyId: id, inChars: 12, outChars: 30, costUsd: 0.0123456789, outcome: 'answer', ms: 1500, text: 'secret content', outcome2: 'x' });
  policy.log({ senderKeyId: 'not-a-key', outcome: 'Hello Alice, this is text' });
  const file = auditFile(Date.UTC(2026, 11, 12, 15), conf);
  assert.equal(mode(file), 0o600);
  const raw = fs.readFileSync(file, 'utf8');
  assert.doesNotMatch(raw, /secret|Hello Alice/);
  const [a, b] = raw.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(Object.keys(a).sort(), ['cost', 'in', 'ms', 'out', 'outcome', 'sender', 'ts']);
  assert.equal(a.sender, id.slice(0, 16));
  assert.equal(a.cost, 0.012346);
  assert.equal(b.outcome, 'other');
  assert.equal(b.sender, '');
});

test('a host may name its networks its own way in file names', async () => {
  const { conf } = await setup({ network: 'staging' });
  assert.ok(fs.existsSync(path.join(conf, 'owner-staging.json')));
  assert.throws(() => new Policy({ network: '../x', conf }), /not a valid network/);
});

test('outgoing text never carries a private key, an API key or the agent folder', () => {
  const conf = path.join(os.homedir(), '.config', 'via-agents', 'helper');
  const scrub = makeScrub({ dirs: [conf] });
  const pem = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
  const out = scrub(`look: ${pem} and ~/.config/via-agents/helper/account-canary.json and $HOME/.config/via-agents/helper/STOP `
    + `and ${conf}/budget.json and /home/user/.config/via-agents/helper/x and sk-ant-abcdefghijklmnopqrstuvwx`);
  assert.doesNotMatch(out, /PRIVATE KEY|via-agents|sk-ant-/);
  assert.equal((out.match(/\[path removed\]/g) || []).length, 4);
  assert.equal(scrub('hello, all good'), 'hello, all good');
  assert.equal(scrub('see ~/.config/other-app/settings'), 'see ~/.config/other-app/settings', 'only the agent folders');
  const es = makeScrub({ dirs: [conf], texts: { ...TEXTS, pathRemoved: '[ruta]' } });
  assert.equal(es(`${conf}/x`), '[ruta]');
});

test('pinning a new owner is not locked out by the map version the old owner reached', async () => {
  const { conf, policy, owner, ownerDevice, serve, tick } = await setup();
  const v7 = await account('alice', [ownerDevice], { version: 7, acc: owner.acc });
  serve(v7.entry);
  tick(11 * 60_000);
  assert.equal(await policy.isOwner(ownerDevice), true);
  assert.equal(policy.state().minVersion, 7);
  // A new owner, @bob, another account whose map is at version 1.
  const bobDevice = devKey();
  const bob = await account('bob', [bobDevice]);
  await pinOwner({ nick: 'bob', network: 'canary', lookup: async () => bob.entry, conf });
  const next = new Policy({ network: 'canary', conf, lookup: async (nick) => (nick === 'bob' ? bob.entry : null) });
  assert.equal(await next.isOwner(bobDevice), true, 'the floor of another account does not apply');
  assert.equal(next.state().minVersion, 1);
  assert.equal(next.state().minAccount, bob.acc.accountId);
  // The floor still holds for the account it was seen for: an older map of @bob does not come back.
  const bob2 = await account('bob', [bobDevice, devKey()], { version: 2, acc: bob.acc });
  const removed = devKey();
  const bobOld = await account('bob', [bobDevice, removed], { version: 1, acc: bob.acc });
  let served = bob2.entry;
  const third = new Policy({ network: 'canary', conf, lookup: async () => served });
  assert.equal(await third.isOwner(bobDevice), true);
  served = bobOld.entry;
  third.cache = null;
  assert.equal(await third.isOwner(removed), false);
});

test('many strangers at once share one directory lookup', async () => {
  const conf = tmp();
  const ownerDevice = devKey();
  const owner = await account('alice', [ownerDevice]);
  await pinOwner({ nick: 'alice', network: 'canary', lookup: async () => owner.entry, conf });
  let calls = 0;
  const lookup = async () => { calls++; await new Promise((r) => setTimeout(r, 30)); return owner.entry; };
  const policy = new Policy({ network: 'canary', conf, lookup });
  const results = await Promise.all(Array.from({ length: 25 }, () => policy.ownerStatus(devKey())));
  assert.equal(calls, 1, 'one lookup in flight, shared');
  assert.deepEqual([...new Set(results)], ['stranger']);
  assert.equal(await policy.ownerStatus(ownerDevice), 'owner');
  assert.equal(calls, 1, 'then the cache');
});

test('owner status: owner, stranger, or unknown when the directory proves nothing', async () => {
  const { policy, ownerDevice, serve, tick, conf } = await setup();
  assert.equal(await policy.ownerStatus(ownerDevice), 'owner');
  assert.equal(await policy.ownerStatus(devKey()), 'stranger');
  const impostor = await account('alice', [devKey()], { version: 9 });
  serve(impostor.entry);
  tick(11 * 60_000);
  assert.equal(await policy.ownerStatus(devKey()), 'unknown', 'a map of another account proves nothing either way');
  const offline = new Policy({ network: 'canary', conf, lookup: async () => { throw Error('offline'); } });
  assert.equal(await offline.ownerStatus(ownerDevice), 'unknown');
  const d = await offline.decide({ deviceKey: devKey(), text: 'hi' });
  assert.equal(d.owner, false);
  assert.equal(d.status, 'unknown');
  const nobody = new Policy({ network: 'canary', conf: tmp() });
  assert.equal(await nobody.ownerStatus(devKey()), 'stranger', 'no owner pinned: everyone is a stranger');
});

test('lines anyone can cause are rate-limited: a few an hour, one suppressed line, then nothing', async () => {
  const { conf, policy, tick } = await setup({ limits: { noisyLogsPerHour: 3 } });
  for (let i = 0; i < 10; i++) policy.log({ outcome: 'stranger-silent' });
  for (let i = 0; i < 10; i++) policy.log({ outcome: 'queue-full' });
  policy.log({ outcome: 'answer' });
  const outcomes = () => fs.readFileSync(auditFile(policy.now(), conf), 'utf8').trim().split('\n').map((l) => JSON.parse(l).outcome);
  assert.deepEqual(outcomes(), [
    'stranger-silent', 'stranger-silent', 'stranger-silent', 'stranger-silent-suppressed',
    'queue-full', 'queue-full', 'queue-full', 'queue-full-suppressed', 'answer',
  ]);
  tick(3600_000);
  policy.log({ outcome: 'stranger-silent' });
  assert.equal(outcomes().at(-1), 'stranger-silent', 'a new hour, a new allowance');
});

test('audit logs older than 90 days are deleted, like the memory', async () => {
  const { conf, policy } = await setup();
  const dir = path.join(conf, 'logs');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const line = (ts) => `${JSON.stringify({ ts: new Date(ts).toISOString(), sender: '', in: 0, out: 0, cost: 0, outcome: 'answer', ms: 0 })}\n`;
  const now = policy.now();   // 2026-12-12
  fs.writeFileSync(path.join(dir, 'audit-2026-01.jsonl'), line(Date.UTC(2026, 0, 5)), { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'audit-2026-09.jsonl'), line(Date.UTC(2026, 8, 2)) + line(Date.UTC(2026, 8, 29)), { mode: 0o600 });
  policy.log({ outcome: 'answer' });
  policy.pruneLogs();
  assert.ok(!fs.existsSync(path.join(dir, 'audit-2026-01.jsonl')), 'a whole old month goes');
  const edge = fs.readFileSync(path.join(dir, 'audit-2026-09.jsonl'), 'utf8').trim().split('\n');
  assert.equal(edge.length, 1, 'the month on the edge keeps its recent lines');
  assert.ok(Date.parse(JSON.parse(edge[0]).ts) >= now - 90 * 86400_000);
  assert.ok(fs.existsSync(auditFile(now, conf)), 'this month stays');
});
