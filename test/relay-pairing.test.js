import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { addressOf } from '../core/remote-crypto.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-relay-pair-'));
  const core = await new ViaCore({ directory, protect: text => Buffer.from(text), unprotect: data => data.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  // Simulate an online relay socket: capture outgoing frames instead of sending them.
  core.remoteChat.status = 'online';
  core.remoteChat.crypto ||= {};
  core.remoteChat.sent = [];
  core.remoteChat.send = frame => core.remoteChat.sent.push(frame);
  core.remoteChat.tick = () => {};
  return core;
}
async function unlock(core) {
  const setup = await core.action('security.setup', {});
  return (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
}
const deliver = (from, to, frame) => to.remoteChat.receive({ ...frame, from: addressOf(from.me.publicKey) });

test('Vinculación por Relay: oferta firmada, aprobación con código y confirmación de vuelta', async t => {
  const [a, b] = await Promise.all([fixture(t), fixture(t)]);
  const [authA, authB] = await Promise.all([unlock(a), unlock(b)]);
  const request = await a.action('pair.start', { publicKey: b.me.publicKey, name: 'Equipo B' }, authA);
  assert.equal(request.via, 'relay');
  const offer = a.remoteChat.sent.find(f => f.payload?.type === 'pair.offer');
  assert.equal(offer.to, addressOf(b.me.publicKey));

  await deliver(a, b, offer);
  const incoming = b.incomingPair.get(request.id);
  assert.equal(incoming.code, request.code, 'ambos equipos muestran el mismo código');

  await assert.rejects(b.action('pair.accept', { id: request.id, code: '000000' }, authB), /código/);
  await b.action('pair.accept', { id: request.id, code: request.code }, authB);
  assert.ok(b.state.peers.some(p => p.id === a.me.id));
  const accept = b.remoteChat.sent.find(f => f.payload?.type === 'pair.accept');
  assert.equal(accept.to, addressOf(a.me.publicKey));

  // A forged accept from a different relay address is ignored.
  const c = await fixture(t);
  await deliver(c, a, accept);
  assert.ok(!a.state.peers.some(p => p.id === b.me.id));

  await deliver(b, a, accept);
  assert.ok(a.state.peers.some(p => p.id === b.me.id));
  assert.equal(a.outgoingPair.get(request.id).status, 'accepted');
});

test('Sin 2FA se puede vincular (queda sin verificar); con 2FA activo se exige confirmación', async t => {
  const [a, b] = await Promise.all([fixture(t), fixture(t)]);
  assert.equal(a.me.secured, false);
  const request = await a.action('pair.start', { publicKey: b.me.publicKey });
  await deliver(a, b, a.remoteChat.sent.find(f => f.payload?.type === 'pair.offer'));
  await b.action('pair.accept', { id: request.id, code: request.code });
  await deliver(b, a, b.remoteChat.sent.find(f => f.payload?.type === 'pair.accept'));
  assert.equal(a.state.peers.find(p => p.id === b.me.id)?.secured, false);

  await unlock(b);
  assert.equal(b.me.secured, true);
  await assert.rejects(b.action('pair.start', { publicKey: a.me.publicKey }), /autenticador|biometría/);
});
