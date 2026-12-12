import crypto from 'node:crypto';
import { signature, verifySignature } from './identity.js';

// Encrypted relay mailbox (docs/mailbox.md). A device that is offline cannot answer a session handshake, so a
// sender seals the message to the device's long-term mailbox key instead: X25519 + ML-KEM-768 (hybrid, like the
// live sessions), signed by the sender's device key. The relay keeps only the opaque envelope, for 7 days at most.
export const MAILBOX_TTL_MS = 7 * 86400000;
export const MAILBOX_MAX_ENVELOPE = 56000; // the relay frame limit is 61440 bytes, envelope included
export const MAILBOX_OPS = new Set(['chat.message', 'chat.delete', 'chat.react', 'chat.pin', 'chat.receipts', 'chat.delivered', 'account.sync', 'group.state', 'group.fetch', 'group.key', 'group.message']);

const MLKEM768_SPKI_PREFIX = Buffer.from('308204b2300b0609608648016503040402038204a100', 'hex');
const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');
const b64u = (b) => Buffer.from(b).toString('base64url');
const unb64u = (s) => Buffer.from(String(s || ''), 'base64url');
const sha = (b) => crypto.createHash('sha256').update(b).digest('base64url');

export const keyText = (k) => `via-mailbox-key-v1\n${k.addr}\n${k.x}\n${sha(unb64u(k.ek))}\n${k.at}`;
export const envContext = (e) => `via-mailbox-v1\n${e.from}\n${e.to}\n${e.id}\n${e.at}\n${e.epk}\n${sha(unb64u(e.ct))}`;
export const envText = (e) => `via-mailbox-env-v1\n${envContext(e)}\n${e.iv}\n${sha(unb64u(e.data))}`;

const xPublic = (raw) => crypto.createPublicKey({ key: Buffer.concat([X25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
const rawX = (keyObj) => keyObj.export({ type: 'spki', format: 'der' }).subarray(X25519_SPKI_PREFIX.length);
const rawEk = (keyObj) => keyObj.export({ type: 'spki', format: 'der' }).subarray(MLKEM768_SPKI_PREFIX.length);
const ekKey = (raw) => crypto.createPublicKey({ key: Buffer.concat([MLKEM768_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });

function deriveKey(shared, kemSecret, context) {
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.concat([shared, kemSecret]), Buffer.alloc(32), Buffer.from(context), 32));
}

// The device's long-term mailbox keys, kept with its private identity (persisted by the caller as PKCS#8 b64).
export function createMailboxKeys() {
  const x = crypto.generateKeyPairSync('x25519'), k = crypto.generateKeyPairSync('ml-kem-768');
  return {
    x: x.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    kem: k.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  };
}
function loadKeys(stored) {
  const x = crypto.createPrivateKey({ key: Buffer.from(stored.x, 'base64'), format: 'der', type: 'pkcs8' });
  const kem = crypto.createPrivateKey({ key: Buffer.from(stored.kem, 'base64'), format: 'der', type: 'pkcs8' });
  return { x, kem, xPub: rawX(crypto.createPublicKey(x)), ek: rawEk(crypto.createPublicKey(kem)) };
}

// What the device publishes on the relay: anyone who already knows its device key can check the signature.
export function publicMailboxKey(stored, { addr, signingKey, at = Date.now() }) {
  const k = loadKeys(stored);
  const rec = { v: 1, addr, x: b64u(k.xPub), ek: b64u(k.ek), at };
  return { ...rec, sig: signature(signingKey, keyText(rec)) };
}

export function verifyMailboxKey(rec, { addr, publicKey }) {
  if (!rec || rec.v !== 1 || rec.addr !== addr || typeof rec.x !== 'string' || typeof rec.ek !== 'string') return false;
  if (unb64u(rec.x).length !== 32 || unb64u(rec.ek).length !== 1184 || !Number.isFinite(rec.at)) return false;
  return verifySignature(publicKey, keyText(rec), rec.sig);
}

export function sealMailbox({ from, to, fromPublicKey, signingKey, key, op, body, id = crypto.randomUUID(), at = Date.now() }) {
  if (!MAILBOX_OPS.has(op)) throw Error('Esa operación no puede esperar en el buzón.');
  const eph = crypto.generateKeyPairSync('x25519');
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: xPublic(unb64u(key.x)) });
  const { sharedKey, ciphertext } = crypto.encapsulate(ekKey(unb64u(key.ek)));
  const env = { v: 1, id, from, to, at, pk: crypto.createPublicKey(fromPublicKey).export({ type: 'spki', format: 'der' }).toString('base64url'), epk: b64u(rawX(eph.publicKey)), ct: b64u(ciphertext) };
  const context = envContext(env), iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(shared, sharedKey, context), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(JSON.stringify({ op, body })), cipher.final(), cipher.getAuthTag()]);
  Object.assign(env, { iv: b64u(iv), data: b64u(data) });
  env.sig = signature(signingKey, envText(env));
  if (Buffer.byteLength(JSON.stringify(env)) > MAILBOX_MAX_ENVELOPE) throw Error('Demasiado grande para el buzón.');
  return env;
}

// Returns { op, body, from, pk (PEM) } or throws. `me` is this device's relay address.
export function openMailbox(env, { me, stored, maxAgeMs = MAILBOX_TTL_MS + 86400000 }) {
  if (!env || env.v !== 1 || env.to !== me || typeof env.id !== 'string' || env.id.length > 64) throw Error('Sobre inválido.');
  if (!Number.isFinite(env.at) || Math.abs(Date.now() - env.at) > maxAgeMs) throw Error('Sobre vencido.');
  const der = unb64u(env.pk);
  if (crypto.createHash('sha256').update(der).digest('hex') !== env.from) throw Error('Remitente inválido.');
  const pk = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' }).export({ type: 'spki', format: 'pem' }).toString();
  if (!verifySignature(pk, envText(env), env.sig)) throw Error('Firma inválida.');
  const k = loadKeys(stored);
  const shared = crypto.diffieHellman({ privateKey: k.x, publicKey: xPublic(unb64u(env.epk)) });
  const kemSecret = crypto.decapsulate(k.kem, unb64u(env.ct));
  const context = envContext(env), data = unb64u(env.data);
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(shared, kemSecret, context), unb64u(env.iv));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(data.subarray(data.length - 16));
  const plain = JSON.parse(Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]).toString());
  if (!MAILBOX_OPS.has(plain?.op)) throw Error('Operación no permitida en el buzón.');
  return { op: plain.op, body: plain.body || {}, from: env.from, pk };
}
