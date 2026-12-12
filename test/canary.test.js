// The canary network (docs/test-network.md): a profile belongs to one network for life and never uses the other's relay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadVault } from '../core/identity.js';
import { relayAllowed, STAGING_RELAY, DEFAULT_RELAY_ENDPOINT } from '../core/remote.js';
import { ViaCore } from '../core/service.js';

const plain = { protect: (text) => Buffer.from(text), unprotect: (data) => data.toString() };
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'via-canary-'));

test('a vault is stamped with its network and refused as the other one', async (t) => {
  const dir = await tmp();
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const v = await loadVault(dir, plain.protect, plain.unprotect, 'mac', 'canary');
  assert.equal(v.value.private.network, 'canary');
  await assert.rejects(loadVault(dir, plain.protect, plain.unprotect, 'mac'), { code: 'NETWORK_MISMATCH' });
  await assert.rejects(loadVault(dir, plain.protect, plain.unprotect, 'mac', 'production'), { code: 'NETWORK_MISMATCH' });
  assert.equal((await loadVault(dir, plain.protect, plain.unprotect, 'mac', 'canary')).value.private.network, 'canary');
  await assert.rejects(loadVault(dir, plain.protect, plain.unprotect, 'mac', 'staging'));
});

test('a vault from before the stamp is production', async (t) => {
  const dir = await tmp();
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const v = await loadVault(dir, plain.protect, plain.unprotect, 'mac');
  delete v.value.private.network;
  await v.save();
  await assert.rejects(loadVault(dir, plain.protect, plain.unprotect, 'mac', 'canary'), { code: 'NETWORK_MISMATCH' });
  assert.equal((await loadVault(dir, plain.protect, plain.unprotect, 'mac')).value.private.network, 'production');
});

test('each network only takes its own relay, extra relays included', () => {
  assert.equal(relayAllowed('production', { endpoint: DEFAULT_RELAY_ENDPOINT }), true);
  assert.equal(relayAllowed('production', { endpoint: STAGING_RELAY }), false);
  assert.equal(relayAllowed('production', { endpoint: DEFAULT_RELAY_ENDPOINT, relays: [DEFAULT_RELAY_ENDPOINT, STAGING_RELAY] }), false);
  assert.equal(relayAllowed('production', {}), true);
  assert.equal(relayAllowed('canary', { endpoint: STAGING_RELAY, relays: [STAGING_RELAY] }), true);
  assert.equal(relayAllowed('canary', { endpoint: STAGING_RELAY, relays: [STAGING_RELAY, DEFAULT_RELAY_ENDPOINT] }), false);
  assert.equal(relayAllowed('canary', { endpoint: 'https://relay.example' }), false);
  assert.equal(relayAllowed('canary', {}), false);
});

test('the core enforces the network: switch gone, wrong relay refused and dropped at start', async (t) => {
  const dir = await tmp();
  // A production vault the old switch had pointed at the staging relay.
  const v = await loadVault(dir, plain.protect, plain.unprotect, 'mac');
  v.value.private.remoteChat = { endpoint: STAGING_RELAY, relays: [STAGING_RELAY], accessKey: 'a'.repeat(43) };
  await v.save(); await v.flush();
  const core = await new ViaCore({ directory: dir, ...plain, discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(dir, { recursive: true, force: true }); });
  assert.equal(core.network, 'production');
  assert.equal(core.remoteChat.settings().endpoint, undefined, 'the staging relay is dropped');
  await assert.rejects(core.remoteChat.configure({ endpoint: STAGING_RELAY, accessKey: 'a'.repeat(43) }), { code: 'NETWORK_MISMATCH' });
  await assert.rejects(core.remoteChat.configure({ endpoint: DEFAULT_RELAY_ENDPOINT, accessKey: 'a'.repeat(43), relays: [STAGING_RELAY] }), { code: 'NETWORK_MISMATCH' });
  assert.deepEqual(core.remoteChat.environment().env, 'production');
  assert.equal(core.remoteChat.defaultsNow().endpoint, DEFAULT_RELAY_ENDPOINT);
});

test('a canary core refuses the production relay', async (t) => {
  const dir = await tmp();
  const core = await new ViaCore({ directory: dir, ...plain, discovery: false, peerPort: 0, network: 'canary' }).start();
  t.after(async () => { await core.stop(); await fs.rm(dir, { recursive: true, force: true }); });
  assert.equal(core.identity.private.network, 'canary');
  assert.equal(core.remoteChat.environment().env, 'canary');
  assert.equal(core.remoteChat.defaultsNow().endpoint, STAGING_RELAY);
  await assert.rejects(core.remoteChat.configure({ endpoint: DEFAULT_RELAY_ENDPOINT, accessKey: 'a'.repeat(43) }), { code: 'NETWORK_MISMATCH' });
});

test('a real device and a test-network device do not pair, either way', async (t) => {
  const [d1, d2] = [await tmp(), await tmp()];
  const real = await new ViaCore({ directory: d1, ...plain, discovery: false, peerPort: 0 }).start();
  const canary = await new ViaCore({ directory: d2, ...plain, discovery: false, peerPort: 0, network: 'canary' }).start();
  t.after(async () => { await real.stop(); await canary.stop(); await fs.rm(d1, { recursive: true, force: true }); await fs.rm(d2, { recursive: true, force: true }); });
  assert.equal(real.me.network, undefined, 'a real device says nothing (older apps stay compatible)');
  assert.equal(canary.me.network, 'canary');
  assert.equal(real.sameNetwork(canary.me), false);
  assert.equal(canary.sameNetwork(real.me), false);
  assert.equal(real.sameNetwork({}), true);
  await assert.rejects(real.action('pair.start', { host: '127.0.0.1', port: canary.peerPort }), { status: 403 });
  await assert.rejects(canary.action('pair.start', { host: '127.0.0.1', port: real.peerPort }), { status: 403 });
  assert.equal(real.incomingPair.size + canary.incomingPair.size, 0, 'no pairing request was left on either side');
});

test('staging directory: an entry not published again within the TTL counts as gone; production never expires', async () => {
  const { directoryView } = await import('../infra/relay/directory.js');
  const data = new Map([['dir:viejo', { nick: 'viejo', updatedAt: 0 }], ['dir:nuevo', { nick: 'nuevo', updatedAt: 9 * 86400000 }], ['new-ip:x', { n: 1, updatedAt: 0 }]]);
  const storage = { get: async (k) => data.get(k), put: async (k, v) => { data.set(k, v); } };
  const now = () => 10 * 86400000;
  assert.equal(directoryView(storage, {}), storage, 'no TTL (production): the storage itself');
  const view = directoryView(storage, { VIA_ACCOUNT_TTL_DAYS: '7' }, now);
  assert.equal(await view.get('dir:viejo'), undefined);
  assert.equal((await view.get('dir:nuevo')).nick, 'nuevo');
  assert.equal((await view.get('new-ip:x')).n, 1, 'only directory entries expire');
  await view.put('dir:viejo', { nick: 'viejo', updatedAt: now() });
  assert.equal((await view.get('dir:viejo')).nick, 'viejo', 'publishing again brings it back');
});

test('call signalling goes through the profile network relay (a test profile never rings through the real one)', async (t) => {
  const saved = process.env.VIA_RELAY_TOKEN;
  process.env.VIA_RELAY_TOKEN = 's'.repeat(43);
  const dirs = [await tmp(), await tmp()];
  const canary = await new ViaCore({ directory: dirs[0], ...plain, discovery: false, peerPort: 0, network: 'canary' }).start();
  const real = await new ViaCore({ directory: dirs[1], ...plain, discovery: false, peerPort: 0 }).start();
  t.after(async () => {
    if (saved === undefined) delete process.env.VIA_RELAY_TOKEN; else process.env.VIA_RELAY_TOKEN = saved;
    await canary.stop(); await real.stop();
    for (const d of dirs) await fs.rm(d, { recursive: true, force: true });
  });
  const c = await canary.remoteChat.signalling();
  assert.equal(c.ws, `${STAGING_RELAY.replace('https:', 'wss:')}/v1/webrtc/`);
  assert.equal(c.accessKey, 's'.repeat(43));
  const r = await real.remoteChat.signalling();
  assert.equal(r.ws, `${DEFAULT_RELAY_ENDPOINT.replace('https:', 'wss:')}/v1/webrtc/`);
  assert.notEqual(r.ws, c.ws);
});
