import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { WebRelayClient } from '../renderer/web-relay.js';
import { claimAccount, recoveryFor } from '../infra/relay/directory.js';

async function createCore(t, opts = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-recover-test-'));
  const core = await new ViaCore({
    directory,
    protect: text => Buffer.from(text),
    unprotect: data => data.toString(),
    discovery: false,
    peerPort: 0,
    ...opts,
  }).start();
  t.after(async () => {
    await core.stop();
    await fs.rm(directory, { recursive: true, force: true });
  });
  return core;
}

async function waitFor(predicate, timeoutMs = 6000) {
  const end = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > end) throw new Error('Tiempo de espera agotado.');
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}

async function pairPeers(a, b) {
  const unlock = async core => {
    const setup = await core.action('security.setup', {});
    return (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  };
  const [authA, authB] = await Promise.all([unlock(a), unlock(b)]);
  const req = await a.action('pair.start', { host: '127.0.0.1', port: b.peerPort }, authA);
  await b.action('pair.accept', { id: req.id, code: req.code }, authB);
  await waitFor(() => a.state.peers.length === 1 && b.state.peers.length === 1);
}

// In-memory relay directory (account claim + gated recovery) behind fetch.
function fakeRelay(t) {
  const m = new Map();
  const store = { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    if (u.pathname === '/v1/web/account') { const r = await claimAccount(store, JSON.parse(opts.body)); return new Response(JSON.stringify(r.body), { status: r.status }); }
    if (u.pathname === '/v1/web/account-recovery') { const b = JSON.parse(opts.body); const r = await recoveryFor(store, b.nick, b.code); return new Response(JSON.stringify(r.body), { status: r.status }); }
    return new Response('{}', { status: 404 });
  };
  t.after(() => { globalThis.fetch = real; });
}
const withRelay = core => { core.remoteChat.settings = () => ({ endpoint: 'https://relay.test', accessKey: 'k' }); return core; };

test('BackupVault v2 snapshot and restore work cleanly after the account is recovered on a fresh instance', async t => {
  fakeRelay(t);
  const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-vault-dir-'));
  t.after(async () => { await fs.rm(backupDir, { recursive: true, force: true }); });

  const original = withRelay(await createCore(t));
  await original.action('chat.identity', { handle: 'sofia', person: 'Sofía Test', device: 'Mac Original' });
  await original.action('channel.create', { name: 'Proyecto X', description: 'Docs compartidos', color: 'teal' });
  await original.ingest(Readable.from(Buffer.from('Contrato firmado v1')), {
    channelId: 'personal',
    name: 'contrato.txt',
    size: Buffer.byteLength('Contrato firmado v1'),
  });

  const friendKey = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  await original.action('peer.add.nearby', {
    id: 'peer-amigo-1',
    handle: 'tomas',
    person: 'Tomás',
    platform: 'web',
    publicKey: friendKey,
  });

  original.state.messages.push({
    id: 'msg-hist-1',
    peerId: 'peer-amigo-1',
    channelId: 'personal',
    direct: true,
    direction: 'out',
    text: 'Hola Tomás, ¿recibiste el contrato?',
    kind: 'chat',
    author: 'Sofía Test',
    at: Date.now() - 5000,
    status: 'delivered',
  });
  original.save();

  const phrase = 'mate en la rambla 2026';
  const setup = await original.action('security.setup', {});
  const approval = (await original.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  await original.action('identity.setupRecovery', { phrase }, approval);
  assert.ok(original.state.account?.recovery, 'the account copy must be published after protecting');

  await original.action('backup.configure', {
    enabled: true,
    provider: 'custom',
    customPath: backupDir,
    scope: 'all',
  });
  const backupRes = await original.action('backup.run', {});
  assert.ok(backupRes?.destination?.endsWith('.viavault'));

  const list = await original.action('backup.list', { customDir: backupDir });
  assert.equal(list.files.length, 1);
  assert.match(list.files[0].name, /\.viavault$/);

  // Recover identity on a brand new empty machine/instance
  const recovered = withRelay(await createCore(t));
  await recovered.action('account.recover', { nick: 'sofia', phrase, code: totp(setup.secret).generate({ timestamp: Date.now() + 30000 }) });
  // Same account (and the same 2FA), but this device keeps its own key: it joined the account's device map.
  assert.equal(recovered.accountSummary().accountId, original.accountSummary().accountId);
  assert.notEqual(recovered.identity.public.publicKey, original.identity.public.publicKey);
  assert.equal(recovered.identity.private.totp, setup.secret);

  await recovered.action('backup.configure', {
    enabled: true,
    provider: 'custom',
    customPath: backupDir,
    scope: 'all',
  });
  const restored = await recovered.action('backup.restore', { filePath: list.files[0].path });
  assert.equal(restored.restoredPeers, 1);
  assert.equal(restored.restoredChannels, 1);
  assert.equal(restored.restoredMessages, 1);
  assert.equal(recovered.state.chatIdentity?.handle, 'sofia');
  // A self-declared handle stays a hint until the directory's signed map confirms it (review C2).
  assert.equal(recovered.state.peers[0].chatIdentity?.handle, 'tomas');
  assert.ok(recovered.state.messages.some(m => m.text === 'Hola Tomás, ¿recibiste el contrato?'));
});

test('P2P chat.backfill reconstructs direct conversation history idempotently', async t => {
  const a = await createCore(t);
  const b = await createCore(t);
  await pairPeers(a, b);

  await a.action('chat.send', { peerId: b.me.id, text: 'Primer mensaje P2P' });
  await waitFor(() => b.state.messages.some(m => m.direct && m.text === 'Primer mensaje P2P'));
  await b.action('chat.send', { peerId: a.me.id, text: 'Respuesta P2P desde B' });
  await waitFor(() => a.state.messages.some(m => m.direct && m.text === 'Respuesta P2P desde B'));

  // Wipe B's local messages (simulating a wiped/replaced device keeping peer link)
  b.state.messages = [];
  b.save();

  const first = await b.action('chat.backfill', { peerId: a.me.id });
  assert.equal(first.imported, 2);
  assert.ok(b.state.messages.some(m => m.text === 'Primer mensaje P2P' && m.direction === 'in'));
  assert.ok(b.state.messages.some(m => m.text === 'Respuesta P2P desde B' && m.direction === 'out'));

  // Second run must be idempotent (0 duplicates imported)
  const second = await b.action('chat.backfill', { peerId: a.me.id });
  assert.equal(second.imported, 0);
  assert.equal(b.state.messages.filter(m => m.direct).length, 2);
});

test('RemoteChat pause, resume, reconnectNow and security.lock/resume work consistently', async t => {
  const core = await createCore(t);

  const locked = await core.action('security.lock', {});
  assert.equal(locked.locked, true);
  assert.equal(core.remoteChat.paused, true);
  assert.equal(core.remoteChat.status, 'paused');

  const resumed = await core.action('security.resume', {});
  assert.equal(resumed.resumed, true);
  assert.equal(core.remoteChat.paused, false);
  assert.equal(core.remoteChat.status, 'disabled');

  core.remoteChat.retry = 4;
  core.remoteChat.next = Date.now() + 60000;
  const reconnected = await core.action('remote.reconnect', {});
  assert.equal(core.remoteChat.retry, 0);
  assert.equal(reconnected.status, 'disabled');
});

test('WebRelayClient supports chat.backfill dispatch and safe reconnectNow', async t => {
  let receivedSince = -1;
  const client = new WebRelayClient({
    identity: { publicKeyPem: '', signingKey: null, name: 'Test Web' },
    endpoint: '',
    accessKey: '',
    getPeers: () => [],
    onBackfillRequest: async (_peer, body) => {
      receivedSince = body.since;
      return { ok: true, alias: 'Web Test', messages: [{ id: 'm1', from: 'sender', text: 'Hola', at: Date.now() }] };
    },
  });
  t.after(() => client.close());

  const res = await client.dispatch({ id: 'p1' }, 'chat.backfill', { since: 12345, limit: 20 });
  assert.equal(receivedSince, 12345);
  assert.equal(res.messages.length, 1);
  assert.equal(res.messages[0].text, 'Hola');

  client.retry = 5;
  client.next = Date.now() + 30000;
  client.reconnectNow();
  assert.equal(client.retry, 0);
  assert.equal(client.next, 0);
});

test('Nearby discovery is enabled by default and can be toggled or used to add discovered users', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-nearby-default-'));
  t.after(async () => { await fs.rm(directory, { recursive: true, force: true }); });

  // Omitting `discovery` uses default (enabled)
  const defaultCore = new ViaCore({
    directory,
    protect: text => Buffer.from(text),
    unprotect: data => data.toString(),
    peerPort: 0,
  });
  await defaultCore.ready;
  t.after(async () => { await defaultCore.stop(); });

  assert.equal(defaultCore.discoveryAllowed, true);
  assert.equal(defaultCore.isDiscoveryActive(), true);
  const snap = defaultCore.snapshot();
  assert.equal(snap.preferences.nearbyDiscovery, true);
  assert.equal(snap.discovery.enabled, true);

  // Unit tests passing discovery:false stay isolated
  const isolated = await createCore(t);
  assert.equal(isolated.discoveryAllowed, false);
  assert.equal(isolated.snapshot().discovery.enabled, false);

  // Inject a nearby peer and verify discovery.set toggles & clears nearby list
  const otherKey = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  defaultCore.relayNearby.set('nearby-user-1', {
    id: 'nearby-user-1',
    handle: 'lucas',
    person: 'Lucas',
    name: 'Lucas Web',
    platform: 'web',
    publicKey: otherKey,
    source: 'network',
    seenAt: Date.now(),
  });
  assert.equal(defaultCore.snapshot().nearby.length, 1);

  const disabledRes = await defaultCore.action('discovery.set', { enabled: false });
  assert.equal(disabledRes.enabled, false);
  assert.equal(defaultCore.snapshot().preferences.nearbyDiscovery, false);
  assert.equal(defaultCore.snapshot().nearby.length, 0);

  const enabledRes = await defaultCore.action('discovery.set', { enabled: true });
  assert.equal(defaultCore.state.preferences.nearbyDiscovery, true);
  assert.equal(enabledRes.enabled, true);

  // Valid peer.add.nearby succeeds and deduplicates; invalid / self rejected
  const added = await isolated.action('peer.add.nearby', {
    id: 'nearby-user-1',
    handle: 'lucas',
    person: 'Lucas',
    platform: 'web',
    publicKey: otherKey,
  });
  assert.equal(added.peer.via, undefined, 'el apodo que declara no lo convierte en @lucas sin el mapa firmado');
  assert.equal(added.peer.chatIdentity?.handle, 'lucas');
  assert.equal(isolated.state.peers.length, 1);

  const dup = await isolated.action('peer.add.nearby', {
    id: 'nearby-user-1',
    handle: 'lucas',
    publicKey: otherKey,
  });
  assert.equal(dup.existed, true);
  assert.equal(isolated.state.peers.length, 1);

  await assert.rejects(
    isolated.action('peer.add.nearby', { id: 'self', publicKey: isolated.me.publicKey }),
    /vos mismo/,
  );
  await assert.rejects(
    isolated.action('peer.add.nearby', { id: 'bad', publicKey: 'not-a-pem-key' }),
    /clave pública válida/,
  );

  // Client defaults verification across Pages, Worker and Android
  const [pagesSrc, workerSrc, androidIdSrc] = await Promise.all([
    fs.readFile(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../infra/relay/worker.js', import.meta.url), 'utf8'),
    fs.readFile(new URL('../android/app/src/main/java/app/via/android/Identity.java', import.meta.url), 'utf8'),
  ]);
  assert.doesNotMatch(pagesSrc, /url\.pathname === '\/api\/nearby'/);
  assert.match(pagesSrc, /discovery:\s*\{\s*enabled:\s*true/);
  assert.match(pagesSrc, /nearbyDiscovery:\s*true/);
  assert.match(workerSrc, /\/v1\/web\/nearby/);
  assert.match(workerSrc, /nearbyDiscovery:\s*true/);
  assert.match(androidIdSrc, /state\.optBoolean\("nearbyDiscovery",\s*true\)/);
});
