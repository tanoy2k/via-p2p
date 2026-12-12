import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { RemoteCrypto, mlKemSupported } from '../core/remote-crypto.js';

function identity() {
  const k = crypto.generateKeyPairSync('ed25519');
  return { public: { id: crypto.randomUUID(), publicKey: k.publicKey.export({ type: 'spki', format: 'pem' }) }, private: { signingKey: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) } };
}
const asPeer = (idn) => ({ id: idn.public.id, publicKey: idn.public.publicKey });

// Delivers hellos back and forth like remote.js does (reply when accept() reports a change).
function handshake(a, b, ia, ib, rounds = 10) {
  const pa = asPeer(ia), pb = asPeer(ib);
  let queue = [['b', a.hello(pb)]];
  for (let i = 0; i < rounds && queue.length; i++) {
    const next = [];
    for (const [to, h] of queue) {
      if (to === 'b') { if (b.accept(pa, h)) next.push(['a', b.hello(pa)]); }
      else if (a.accept(pb, h)) next.push(['b', a.hello(pb)]);
    }
    queue = next;
  }
  return { pa, pb };
}

test('PQ: Electron/Node trae ML-KEM-768', () => assert.equal(mlKemSupported(), true));

test('PQ: dos equipos nuevos terminan con sesión híbrida P-256 + ML-KEM-768 y se entienden', () => {
  const ia = identity(), ib = identity();
  const a = new RemoteCrypto(ia), b = new RemoteCrypto(ib);
  const { pa, pb } = handshake(a, b, ia, ib);
  assert.equal(a.isPostQuantum(ib.public.id), true);
  assert.equal(b.isPostQuantum(ia.public.id), true);
  const p1 = a.seal(pb, { hola: 'desde A' });
  assert.equal(p1.pq, 1);
  assert.deepEqual(b.open(pa, p1), { hola: 'desde A' });
  const p2 = b.seal(pa, { hola: 'desde B' });
  assert.equal(p2.pq, 1);
  assert.deepEqual(a.open(pb, p2), { hola: 'desde B' });
  // The hybrid key differs from the classical one.
  assert.notDeepEqual(a.sessions.get(ib.public.id).pqKey, a.sessions.get(ib.public.id).key);
});

test('PQ: con una Vía vieja (sin ML-KEM) sigue funcionando en clásico', () => {
  const ia = identity(), ib = identity();
  const a = new RemoteCrypto(ia), old = new RemoteCrypto(ib, { pq: false });
  const { pa, pb } = handshake(a, old, ia, ib);
  assert.equal(a.isPostQuantum(ib.public.id), false);
  const p = a.seal(pb, { x: 1 });
  assert.equal(p.pq, undefined);
  assert.deepEqual(old.open(pa, p), { x: 1 });
  assert.deepEqual(a.open(pb, old.seal(pa, { y: 2 })), { y: 2 });
  // The old side never received a v2 (pq) hello it could not verify.
  assert.equal(old.hello(pa).pq, undefined);
});

test('PQ: no se puede forzar el clásico (bloque pq quitado o par ya fijado) ni alterar el bloque firmado', () => {
  const ia = identity(), ib = identity();
  const pins = new Set();
  const a = new RemoteCrypto(ia, { pinned: pins }), b = new RemoteCrypto(ib);
  const { pa, pb } = handshake(a, b, ia, ib);
  assert.ok(pins.has(ib.public.id), 'A fijó a B como post-cuántico');
  // Stripping the signed pq block breaks the signature.
  const h = b.hello(pa); delete h.pq; delete h.caps;
  assert.throws(() => a.accept(pb, h), /inválida/);
  // Tampering the ML-KEM key breaks it too.
  const h2 = b.hello(pa); h2.pq.ek = h2.pq.ek.slice(0, -2) + 'AA';
  assert.throws(() => a.accept(pb, h2), /inválida/);
  // After a restart, a genuine-looking classical hello from the pinned peer (an old build, or a downgrade) is refused.
  const a2 = new RemoteCrypto(ia, { pinned: pins });
  const classical = new RemoteCrypto(ib, { pq: false });
  assert.throws(() => a2.accept(pb, classical.hello(pa)), /post-cuántico/);
  // Classical packets after both sides confirmed PQ are refused.
  b.open(pa, a.seal(pb, { ok: 1 }));
  const s = b.sessions.get(ia.public.id);
  const forged = { ...a.seal(pb, { z: 1 }) }; delete forged.pq;
  assert.throws(() => b.open(pa, forged));
  assert.equal(s.pqConfirmed, true);
});

test('PQ: Mac (Node) ↔ navegador (WebCrypto + ML-KEM vendorizado) terminan híbridos, se entienden y no aceptan volver a clásico', async () => {
  const { WebRemoteCrypto, ensureWebKeypair, addressFromPem } = await import('../renderer/web-relay.js');
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  for (const startFromMac of [true, false]) {
    const mac = identity();
    const web = await ensureWebKeypair(mem());
    const macView = { id: await addressFromPem(web.publicKeyPem), publicKey: web.publicKeyPem };
    const webView = { id: mac.public.id, publicKey: mac.public.publicKey };
    const webPins = new Set();
    const d = new RemoteCrypto(mac), w = new WebRemoteCrypto(web, { pinned: webPins });
    let q = startFromMac ? [['w', d.hello(macView)]] : [['d', await w.hello(webView)]];
    for (let i = 0; i < 12 && q.length; i++) {
      const nx = [];
      for (const [to, h] of q) {
        if (to === 'w') { if (await w.accept(webView, h)) nx.push(['d', await w.hello(webView)]); }
        else if (d.accept(macView, h)) nx.push(['w', d.hello(macView)]);
      }
      q = nx;
    }
    assert.equal(q.length, 0, 'el intercambio converge');
    assert.equal(d.isPostQuantum(macView.id), true);
    assert.equal(w.isPostQuantum(webView.id), true);
    const fromWeb = await w.seal(webView, { t: 'web→mac' });
    assert.equal(fromWeb.pq, 1);
    assert.equal(d.open(macView, fromWeb).t, 'web→mac');
    const fromMac = d.seal(macView, { t: 'mac→web' });
    assert.equal(fromMac.pq, 1);
    assert.equal((await w.open(webView, fromMac)).t, 'mac→web');
    assert.ok(webPins.has(webView.id));
    await assert.rejects(w.accept(webView, new RemoteCrypto(mac, { pq: false }).hello(macView)), /post-cuántico/);
  }
});
