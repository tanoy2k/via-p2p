// Account identity v2 (docs/identity.md): the account root key, its recovery wrap and the signed device map.
import crypto from 'node:crypto';
import { MAX_DEVICES, canonical, keyId, mapMessage, claimMessage, migrateMessage, spkiB64, verifyDeviceMap } from './account-map.js';

export const PBKDF2_ITERATIONS = 600_000;
const WRAP_INFO = 'via-account-wrap-v1';

const pemToB64 = (pem) => spkiB64(pem);
const sign = (privatePem, message) => crypto.sign(null, Buffer.from(message), crypto.createPrivateKey(privatePem)).toString('base64');

// A random Ed25519 account key: exists from the first minute, before any 2FA.
export async function createAccount() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const account = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  return { account, accountId: await keyId(account), privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

export function normalizePhrase(phrase) {
  return String(phrase || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function phraseProblem(phrase) {
  const p = normalizePhrase(phrase);
  if (p.length >= 12 || p.split(' ').filter(Boolean).length >= 3) return '';
  return 'La frase necesita al menos 12 caracteres o 3 palabras.';
}

function cleanTotp(secret) {
  const s = String(secret || '').replace(/[\s=]+/g, '').toUpperCase();
  if (!/^[A-Z2-7]{16,}$/.test(s)) throw Object.assign(new Error('El secreto del autenticador es inválido.'), { status: 400 });
  return s;
}

function wrapKey(phrase, salt, accountId, iterations) {
  const k1 = crypto.pbkdf2Sync(normalizePhrase(phrase), salt, iterations, 32, 'sha256');
  return Buffer.from(crypto.hkdfSync('sha256', k1, Buffer.from(accountId, 'hex'), WRAP_INFO, 32));
}

// Recovery blob: { account key, authenticator secret } encrypted with the phrase. The relay hands it out only
// after a valid authenticator code (recoveryGate), so recovering needs @nick + phrase + a 6-digit code.
export function wrapAccountKey({ privateKey, accountId, phrase, totpSecret, iterations = PBKDF2_ITERATIONS }) {
  const problem = phraseProblem(phrase);
  if (problem) throw Object.assign(new Error(problem), { status: 400 });
  const salt = crypto.randomBytes(16), nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', wrapKey(phrase, salt, accountId, iterations), nonce);
  cipher.setAAD(Buffer.from(accountId, 'hex'));
  const der = crypto.createPrivateKey(privateKey).export({ type: 'pkcs8', format: 'der' });
  const payload = Buffer.from(JSON.stringify({ k: der.toString('base64'), totp: cleanTotp(totpSecret) }));
  const ct = Buffer.concat([cipher.update(payload), cipher.final(), cipher.getAuthTag()]);
  return { v: 2, kdf: 'pbkdf2-sha256+hkdf', iterations, accountId, salt: salt.toString('base64'), nonce: nonce.toString('base64'), ct: ct.toString('base64') };
}

export function unwrapAccountKey(blob, { phrase }) {
  if (blob?.v !== 2 || !/^[a-f0-9]{64}$/.test(blob.accountId || '')) throw Object.assign(new Error('Copia de recuperación inválida.'), { status: 400 });
  const ct = Buffer.from(blob.ct, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', wrapKey(phrase, Buffer.from(blob.salt, 'base64'), blob.accountId, blob.iterations), Buffer.from(blob.nonce, 'base64'));
  decipher.setAAD(Buffer.from(blob.accountId, 'hex'));
  decipher.setAuthTag(ct.subarray(ct.length - 16));
  let plain;
  try { plain = Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]); } catch {
    throw Object.assign(new Error('La frase no coincide.'), { status: 401 });
  }
  const { k, totp } = JSON.parse(plain.toString());
  const key = crypto.createPrivateKey({ key: Buffer.from(k, 'base64'), format: 'der', type: 'pkcs8' });
  return { privateKey: key.export({ type: 'pkcs8', format: 'pem' }), totpSecret: totp };
}

export async function deviceEntry({ key, alg = 'ed25519', name, platform = '', protection = 'software', addedAt = Date.now() }) {
  const k = pemToB64(key);
  return { id: await keyId(k), key: k, alg, name: String(name || 'Equipo').trim().slice(0, 60), platform: String(platform).slice(0, 20), protection, addedAt };
}

// Signs the next version of the map. `devices` replaces the list (add/remove happen before calling).
export async function signDeviceMap({ privateKey, account, nick, version, devices, issuedAt = Date.now() }) {
  if (devices.length > MAX_DEVICES) throw Object.assign(new Error(`Máximo ${MAX_DEVICES} equipos por cuenta. Quitá uno antes de sumar otro.`), { status: 409 });
  const map = { v: 1, account: pemToB64(account), nick, version, issuedAt, devices };
  const signed = { map, sig: sign(privateKey, mapMessage(map)) };
  const check = await verifyDeviceMap(signed);
  if (!check.ok) throw Object.assign(new Error(check.error), { status: 400 });
  return signed;
}

export function signClaim({ privateKey, nick, ts = Date.now(), version }) {
  return { ts, sig: sign(privateKey, claimMessage(nick, ts, version)) };
}

// Legacy entries (a nick published with a device key) move to the account when that device key signs it.
export function signMigration({ devicePrivateKey, nick, accountId, ts = Date.now() }) {
  return { ts, sig: sign(devicePrivateKey, migrateMessage(nick, accountId, ts)) };
}

export { canonical };
