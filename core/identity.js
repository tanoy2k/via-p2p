import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import 'reflect-metadata';
import * as x509 from '@peculiar/x509';
import * as OTPAuth from 'otpauth';

export const id = () => crypto.randomUUID();
export const token = () => crypto.randomBytes(32).toString('base64url');
export const digest = value => crypto.createHash('sha256').update(value).digest('hex');
export const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const hashFile = async file => {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
};

export async function createIdentity(name) {
  x509.cryptoProvider.set(crypto.webcrypto);
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const keys = await crypto.webcrypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const cert = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: `01${crypto.randomBytes(15).toString('hex')}`,
    name: 'CN=Via local',
    notBefore: new Date(Date.now() - 60000),
    notAfter: new Date(Date.now() + 365 * 24 * 3600000),
    signingAlgorithm: algorithm, keys,
    extensions: [
      new x509.BasicConstraintsExtension(true, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.keyCertSign, true),
      new x509.ExtendedKeyUsageExtension(['1.3.6.1.5.5.7.3.1']),
    ],
  });
  const tlsKey = x509.PemConverter.encode(await crypto.webcrypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY');
  const signing = crypto.generateKeyPairSync('ed25519');
  return {
    public: { id: id(), name, platform: process.platform, cert: cert.toString('pem'), publicKey: signing.publicKey.export({ type: 'spki', format: 'pem' }) },
    private: { tlsKey, signingKey: signing.privateKey.export({ type: 'pkcs8', format: 'pem' }), totp: null, lastTotpStep: -1 },
  };
}

export async function deriveIdentityFromPhraseAndTotp(phrase, totpSecret, name) {
  const cleanPhrase = String(phrase || '').trim().toLowerCase();
  const cleanSecret = String(totpSecret || '').replace(/\s+/g, '').toUpperCase();
  if (cleanPhrase.length < 4) throw new Error('La frase memorable debe tener al menos 4 caracteres.');
  if (cleanSecret.length < 16) throw new Error('El secreto del autenticador (TOTP) es inválido.');

  const salt = crypto.createHash('sha256').update(cleanSecret).digest();
  const masterKey = crypto.pbkdf2Sync(cleanPhrase, salt, 100_000, 64, 'sha256');
  const signingSeed = masterKey.subarray(0, 32);
  const tlsSeed = masterKey.subarray(32, 64);

  const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const signingPrivKey = crypto.createPrivateKey({ key: Buffer.concat([pkcs8Prefix, signingSeed]), format: 'der', type: 'pkcs8' });
  const signingPubKey = crypto.createPublicKey(signingPrivKey);

  x509.cryptoProvider.set(crypto.webcrypto);
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const keys = await crypto.webcrypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const cert = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: `01${tlsSeed.subarray(0, 15).toString('hex')}`,
    name: `CN=Via local ${name}`,
    notBefore: new Date(Date.now() - 60000),
    notAfter: new Date(Date.now() + 10 * 365 * 24 * 3600000),
    signingAlgorithm: algorithm, keys,
    extensions: [
      new x509.BasicConstraintsExtension(true, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.keyCertSign, true),
      new x509.ExtendedKeyUsageExtension(['1.3.6.1.5.5.7.3.1']),
    ],
  });
  const tlsKey = x509.PemConverter.encode(await crypto.webcrypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY');
  const deterministicId = crypto.createHash('sha256').update(signingPubKey.export({ type: 'spki', format: 'pem' })).digest('hex').slice(0, 32);

  return {
    public: {
      id: deterministicId,
      name,
      platform: process.platform,
      cert: cert.toString('pem'),
      publicKey: signingPubKey.export({ type: 'spki', format: 'pem' })
    },
    private: {
      tlsKey,
      signingKey: signingPrivKey.export({ type: 'pkcs8', format: 'pem' }),
      totp: cleanSecret,
      recoveryConfigured: true,
      recoveryPhraseHint: cleanPhrase.slice(0, 3) + '***' + cleanPhrase.slice(-2),
      lastTotpStep: -1
    }
  };
}

// A vault belongs to one network for life ('production' or 'canary', docs/test-network.md): it is stamped when created
// and refused when opened as the other one. Vaults from before the stamp are production.
export const NETWORKS = new Set(['production', 'canary']);
export async function loadVault(directory, protect, unprotect, name, network = 'production') {
  if (!NETWORKS.has(network)) throw Error('Red desconocida.');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'vault');
  let value;
  if (fs.existsSync(file)) {
    value = JSON.parse(await unprotect(fs.readFileSync(file)));
    const stamped = value.private?.network || 'production';
    if (stamped !== network) throw Object.assign(Error(stamped === 'canary'
      ? 'Esta carpeta es de la red de pruebas: no se puede abrir como tu cuenta real.'
      : 'Esta carpeta es de tu cuenta real: la red de pruebas usa otra carpeta.'), { code: 'NETWORK_MISMATCH' });
  } else value = await createIdentity(name);
  value.private.network = network;
  let pending = Promise.resolve();
  const save = () => {
    const contents = JSON.stringify(value);
    pending = pending.then(async () => {
      fs.writeFileSync(`${file}.tmp`, await protect(contents), { mode: 0o600 });
      fs.renameSync(`${file}.tmp`, file);
    });
    return pending;
  };
  await save();
  return { value, save, flush: () => pending };
}

export function totp(secret, label = 'Administración local') {
  return new OTPAuth.TOTP({ issuer: 'Vía', label, algorithm: 'SHA1', digits: 6, period: 30, secret });
}
export function createTotp() { return new OTPAuth.Secret({ size: 20 }).base32; }
export function verifyTotp(secret, code, lastStep = -1) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const offset = totp(secret).validate({ token: String(code), window: 1 });
  if (offset === null) return null;
  const step = Math.floor(Date.now() / 30000) + offset;
  return step > lastStep ? step : null;
}

export function fingerprint(peer) { return digest(`${peer.id}\n${peer.publicKey}\n${peer.cert}`).slice(0, 24).match(/.{1,4}/g).join(' '); }
export function pairCode(a, b, nonce) { return digest(`${[fingerprint(a), fingerprint(b)].sort().join('|')}|${nonce}`).slice(0, 12).match(/.{1,4}/g).join(' ').toUpperCase(); }
// Relay pairings start from a public key alone, so the code binds only both keys and the nonce.
export function keyPairCode(a, b, nonce) {
  const canonical = pem => crypto.createPublicKey(pem).export({ type: 'spki', format: 'der' }).toString('base64');
  return pairCode({ id: '', publicKey: canonical(a), cert: '' }, { id: '', publicKey: canonical(b), cert: '' }, nonce);
}
export function signature(privateKey, value) { return crypto.sign(null, Buffer.from(value), privateKey).toString('base64url'); }
export function verifySignature(publicKey, value, sig) {
  try { return crypto.verify(null, Buffer.from(value), publicKey, Buffer.from(sig, 'base64url')); } catch { return false; }
}
