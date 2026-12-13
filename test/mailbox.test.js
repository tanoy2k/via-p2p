import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createMailboxKeys, publicMailboxKey, verifyMailboxKey, sealMailbox, openMailbox } from '../core/mailbox-crypto.js';
import { ViaCore } from '../core/service.js';
import { addressOf } from '../core/remote-crypto.js';

const dev = () => { const k = crypto.generateKeyPairSync('ed25519'); const pem = k.publicKey.export({ type: 'spki', format: 'pem' }); return { pem, signingKey: k.privateKey, addr: addressOf(pem) }; };

test('Buzón: sólo el destinatario abre el sobre, y sabe quién lo mandó', () => {
  const a = dev(), b = dev(), c = dev(), keys = createMailboxKeys();
  const key = publicMailboxKey(keys, { addr: b.addr, signingKey: b.signingKey });
  assert.ok(verifyMailboxKey(key, { addr: b.addr, publicKey: b.pem }));
  assert.equal(verifyMailboxKey(key, { addr: b.addr, publicKey: c.pem }), false, 'clave de buzón firmada por otro equipo');
  assert.equal(verifyMailboxKey({ ...key, x: publicMailboxKey(createMailboxKeys(), { addr: b.addr, signingKey: b.signingKey }).x }, { addr: b.addr, publicKey: b.pem }), false, 'el relay no puede cambiar la clave');
  const env = sealMailbox({ from: a.addr, to: b.addr, fromPublicKey: a.pem, signingKey: a.signingKey, key, op: 'chat.message', body: { id: 'm1', text: 'hola' } });
  assert.equal(JSON.stringify(env).includes('hola'), false, 'el relay no ve el texto');
  const o = openMailbox(env, { me: b.addr, stored: keys });
  assert.deepEqual([o.op, o.body.text, o.from], ['chat.message', 'hola', a.addr]);
  assert.throws(() => openMailbox(env, { me: c.addr, stored: keys }), /inválido/);
  assert.throws(() => openMailbox({ ...env, data: env.data.slice(0, -4) + 'AAAA' }, { me: b.addr, stored: keys }), /Firma/);
  // A forger re-signing with its own key cannot pass as A.
  assert.throws(() => openMailbox({ ...env, pk: crypto.createPublicKey(c.pem).export({ type: 'spki', format: 'der' }).toString('base64url') }, { me: b.addr, stored: keys }), /Remitente/);
  assert.throws(() => sealMailbox({ from: a.addr, to: b.addr, fromPublicKey: a.pem, signingKey: a.signingKey, key, op: 'file.chunk', body: {} }), /buzón/);
});

test('Buzón: un mensaje que no se pudo entregar en vivo queda en el buzón una sola vez y se marca entregado con el acuse', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-mb-'));
  const c = new ViaCore({ directory: dir, protect: b => b, unprotect: b => b, discovery: false, peerPort: 0, localPort: 0 });
  await c.start();
  try {
    const bob = dev();
    c.state.peers.push({ id: bob.addr, name: 'Bob', publicKey: bob.pem, via: { nick: 'bob' } });
    c.remoteChat.status = 'online';
    c.remoteChat.paired = async () => { throw Error('El destinatario está desconectado.'); };
    const deposits = [];
    c.mailbox.deposit = async (peer, op, body) => { deposits.push({ peer: peer.id, op, id: body.id }); return true; };
    const m = c.chat.send('@bob', 'para cuando vuelvas');
    for (let i = 0; i < 20 && !deposits.length; i++) await new Promise(r => setTimeout(r, 20));
    const peer = c.state.peers.find(p => p.id === bob.addr);
    assert.deepEqual(deposits, [{ peer: bob.addr, op: 'chat.message', id: m.id }]);
    assert.equal(c.chat.needs(m, peer), false, 'no se reintenta ni se vuelve a depositar');
    assert.equal(m.status, 'pending');
    await c.remoteChat.dispatch(peer, 'chat.delivered', { ids: [m.id] });
    assert.equal(m.status, 'delivered');
  } finally { await c.stop(); await fs.rm(dir, { recursive: true, force: true }); }
});
