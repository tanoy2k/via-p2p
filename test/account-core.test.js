import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { unwrapAccountKey } from '../core/account.js';
import { verifyDeviceMap } from '../core/account-map.js';
import { claimAccount, deviceSignedBy, recoveryFor } from '../infra/relay/directory.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-account-'));
  const core = await new ViaCore({ directory, protect: (text) => Buffer.from(text), unprotect: (data) => data.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  core.remoteChat.settings = () => ({ endpoint: 'https://relay.test', accessKey: 'k' });
  return core;
}

function fakeRelay(t) {
  const m = new Map();
  const store = { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    if (u.pathname === '/v1/web/account') { const r = await claimAccount(store, JSON.parse(opts.body)); return new Response(JSON.stringify(r.body), { status: r.status }); }
    if (u.pathname === '/v1/web/account-recovery') { const b = JSON.parse(opts.body); const r = await recoveryFor(store, b.nick, b.code); return new Response(JSON.stringify(r.body), { status: r.status }); }
    if (u.pathname === '/v1/web/account-peers') {
      const nick = u.searchParams.get('nick');
      const okSig = await deviceSignedBy(m.get(`dir:${nick}`), { publicKey: u.searchParams.get('key'), ts: Number(u.searchParams.get('ts')), sig: u.searchParams.get('sig') }, `via-account-peers-v1\n${nick}\n${u.searchParams.get('ts')}`);
      return new Response(JSON.stringify(okSig ? { peers: [] } : { error: 'no' }), { status: okSig ? 200 : 403 });
    }
    return new Response('{}', { status: 404 });
  };
  t.after(() => { globalThis.fetch = real; });
  return { m, store };
}

test('núcleo: crea la cuenta, se autoriza en el mapa, migra su @apodo viejo y firma la lectura de sus equipos', async (t) => {
  const relay = fakeRelay(t);
  const core = await fixture(t);
  core.state.chatIdentity = { ...(core.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  // The nick had been published by this same device before accounts existed.
  relay.m.set('dir:ana', { nick: 'ana', publicKey: core.me.publicKey, updatedAt: Date.now() });
  await core.publishDirectory(true);
  assert.equal(core.directoryStatus.ok, true, core.directoryStatus.error);
  const entry = relay.m.get('dir:ana');
  assert.equal(entry.accountId, core.accountSummary().accountId);
  assert.equal((await verifyDeviceMap(entry.signed, { nick: 'ana' })).ok, true);
  assert.equal(entry.signed.map.devices.length, 1);
  // Publishing again does not bump the version (this device is already in the map).
  await core.publishDirectory(true);
  assert.equal(relay.m.get('dir:ana').version, 1);
  // Own devices come only from the signed map, never from the relay's legacy peer list (review C1).
  assert.equal(core.syncRelayAccountPeers, undefined);
});

test('núcleo: proteger en un equipo y recuperar en otro con @apodo + frase + código: misma cuenta, mismo 2FA, 2 equipos', async (t) => {
  const relay = fakeRelay(t);
  const mac = await fixture(t);
  mac.state.chatIdentity = { ...(mac.state.chatIdentity || {}), handle: 'ana', person: 'Ana' };
  await assert.rejects(mac.protectAccount('una frase larga'), /autenticador/);
  const setup = await mac.action('security.setup', {});
  await mac.action('security.confirm', { code: totp(setup.secret).generate() });
  assert.equal((await mac.protectAccount('mate con bizcochos')).protected, true);
  const entry = relay.m.get('dir:ana');
  assert.ok(entry.recovery && entry.recoveryGate);
  assert.match(unwrapAccountKey(entry.recovery, { phrase: 'Mate con bizcochos' }).privateKey, /BEGIN PRIVATE KEY/);

  const phone = await fixture(t);
  await assert.rejects(phone.recoverAccount({ nick: 'ana', phrase: 'mate con bizcochos', code: '000000' }), /incorrecto/);
  await assert.rejects(phone.recoverAccount({ nick: 'ana', phrase: 'otra frase cualquiera', code: totp(setup.secret).generate() }), /no coincide/);
  const res = await phone.recoverAccount({ nick: '@ana', phrase: 'mate con bizcochos', code: totp(setup.secret).generate() });
  assert.equal(res.accountId, mac.accountSummary().accountId);
  assert.equal(phone.identity.private.totp, setup.secret);
  const after = relay.m.get('dir:ana');
  assert.equal(after.version, 2);
  assert.equal(after.signed.map.devices.length, 2);
  assert.equal(phone.state.chatIdentity.handle, 'ana');
});
