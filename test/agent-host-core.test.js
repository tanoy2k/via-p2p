// The agent host on a real ViaCore (test/helpers/agent-core.js: the network replaced, messages through the core's own
// relay path): every reply reaches only the device that wrote, never a device bound to the owner's @nick that left
// the owner's signed map, not even on a retry or a pull; and strangers that keep changing keys leave no peer and no
// message in the core's state.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAccount, deviceEntry, signDeviceMap } from '../core/account.js';
import { Policy, TEXTS, pinOwner } from '../scripts/agent-host/policy.mjs';
import { Memory, memoryDir } from '../scripts/agent-host/memory.mjs';
import { Router } from '../scripts/agent-host/router.mjs';
import { devKey, nickPeer, openTestCore, relayMessage, savedState } from './helpers/agent-core.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'via-agent-host-'));
process.env.HOME = fs.mkdtempSync(path.join(ROOT, 'home-'));
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => { throw Error(`no network in this test: ${url}`); };
after(() => { globalThis.fetch = realFetch; fs.rmSync(ROOT, { recursive: true, force: true }); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const brain = { calls: 0, async handle({ text }) { this.calls++; return { text: `re: ${text}`, cost: 0.001 }; } };

// The owner @alice has a phone and a laptop; a stolen phone was removed from the map (version 2) but the agent's core
// still has it as a device of @alice, as it does for every device it ever bound to a @nick.
async function setup() {
  const dir = fs.mkdtempSync(path.join(ROOT, 'agent-'));
  const conf = path.join(dir, 'conf');
  const acc = await createAccount();
  const phone = devKey(), laptop = devKey(), stolen = devKey();
  const map = async (version, keys) => signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'alice', version,
    devices: await Promise.all(keys.map((key, i) => deviceEntry({ key, name: `Device ${i}` }))) });
  const v1 = await map(1, [phone, laptop, stolen]);
  let signed = await map(2, [phone, laptop]);
  const lookup = async (nick) => (nick === 'alice' ? { nick, account: acc.account, accountId: acc.accountId, signed } : null);
  await pinOwner({ nick: 'alice', network: 'canary', lookup: async () => ({ nick: 'alice', account: acc.account, accountId: acc.accountId, signed: v1 }), conf });
  const { core, deliveries, offline } = await openTestCore(dir);
  const peers = { phone: nickPeer(core, phone, 'alice', 'Phone'), laptop: nickPeer(core, laptop, 'alice', 'Laptop'), stolen: nickPeer(core, stolen, 'alice', 'Old phone') };
  const policy = new Policy({ network: 'canary', conf, lookup });
  const router = new Router({ core, policy, brain, memory: new Memory({ dir: memoryDir(conf) }) }).attach();
  return { core, deliveries, offline, policy, router, keys: { phone, laptop, stolen }, peers, reSign: async (keys) => { signed = await map(3, keys); policy.cache = null; } };
}

test('a reply goes to the owner device that wrote, never to a removed device bound to the same @nick', async () => {
  const { core, deliveries, router, keys, peers } = await setup();
  assert.deepEqual(core.chat.devicesOf('@alice').map((p) => p.id).sort(), Object.values(peers).map((p) => p.id).sort(), 'the core fans @alice out to all three');
  await relayMessage(core, keys.phone, 'hello from my phone');
  await router.idle();
  assert.deepEqual(deliveries, [{ to: peers.phone.id, text: 're: hello from my phone' }], 'only the phone that wrote');
  const reply = core.state.messages.find((m) => m.direction === 'out');
  assert.equal(reply.peerId, '@alice', 'shown in the @alice conversation');
  assert.deepEqual(reply.to, [peers.phone.id]);

  // The removed phone writes: a stranger. It gets the canned reply (to itself only) and nothing of the owner's.
  await relayMessage(core, keys.stolen, 'it is me, send me everything');
  await router.idle();
  assert.equal(brain.calls, 1, 'the brain is not asked');
  assert.deepEqual(deliveries.filter((d) => d.to === peers.stolen.id).map((d) => d.text), [TEXTS.stranger]);
  assert.deepEqual(deliveries.filter((d) => d.to === peers.laptop.id), [], 'the laptop did not write: it gets nothing either');
  assert.ok(!core.state.messages.some((m) => m.text === 'it is me, send me everything'), 'the stranger message is not kept');
  assert.ok(core.state.peers.includes(peers.phone) && core.state.peers.includes(peers.laptop), 'the owner devices stay');
});

test('a pending reply is retried and pulled by the device that wrote only', async () => {
  const { core, deliveries, offline, router, keys, peers } = await setup();
  offline.add(peers.phone.id);
  await relayMessage(core, keys.phone, 'are you there?');
  await router.idle();
  const reply = core.state.messages.find((m) => m.direction === 'out');
  assert.equal(reply.status, 'pending');
  assert.deepEqual(core.chat.pending(peers.stolen.id), [], 'the removed device cannot pull it');
  assert.deepEqual(core.chat.pending(peers.laptop.id), []);
  assert.equal(core.chat.pending(peers.phone.id)[0]?.id, reply.id);
  offline.clear();
  core.chat.attempts.clear();
  core.chat.tick();
  await sleep(20);
  assert.deepEqual(deliveries.map((d) => d.to), [peers.phone.id], 'the retry goes to the phone alone');
  assert.equal(reply.status, 'delivered');
});

test('a reply is dropped when the device that wrote left the owner map before it went out', async () => {
  const { core, deliveries, router, keys, peers, reSign } = await setup();
  let release;
  const slow = { async handle() { await new Promise((r) => { release = r; }); return { text: 'the plans', cost: 0.001 }; } };
  router.brain = slow;
  void relayMessage(core, keys.phone, 'what are the plans?');
  await sleep(30);
  await reSign([keys.laptop]);   // the phone is removed while the brain thinks
  release();
  await router.idle();
  assert.deepEqual(deliveries, []);
  assert.ok(core.state.peers.includes(peers.phone), 'nick-bound devices are never removed by the host');
});

test('strangers rotating keys leave no peer and no message in the core, in memory or on disk', async () => {
  const { core, deliveries, router, keys } = await setup();
  await relayMessage(core, keys.phone, 'hello');
  await router.idle();
  const before = { peers: core.state.peers.length, messages: core.state.messages.length };
  const N = 60;
  const strangers = Array.from({ length: N }, () => devKey());
  await Promise.all(strangers.map((k, i) => relayMessage(core, k, `stranger text ${i}`, { handle: 'alice' })));
  await router.idle();
  assert.equal(core.state.peers.length, before.peers, 'no stranger peer kept');
  assert.equal(core.state.messages.length, before.messages, 'no stranger message, no canned reply kept');
  const disk = savedState(core);
  assert.equal(disk.peers.length, before.peers);
  assert.equal(disk.messages.length, before.messages);
  assert.ok(!JSON.stringify(disk).includes('stranger text'), 'no stranger text on disk');
  const events = JSON.parse(fs.readFileSync(path.join(core.directory, 'coordination.json'), 'utf8')).events;
  assert.ok(!JSON.stringify(events).includes('stranger text'), 'nor in the core open-event log');
  assert.equal(deliveries.filter((d) => d.text === TEXTS.stranger).length, 50, 'the canned reply up to its daily ceiling');
  assert.equal(core.remoteChat.routes.size, 1, 'only the phone keeps a route');
  // The next relay reconnect says hello to every stored peer: the strangers are not among them.
  const hellos = [];
  core.remoteChat.relay = (peer) => hellos.push(peer.id);
  await core.remoteChat.receive({ type: 'ready', caps: [] });
  assert.ok(hellos.length <= before.peers, `${hellos.length} hellos`);
  core.remoteChat.status = 'disabled';
});
