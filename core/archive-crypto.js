import crypto from 'node:crypto';
import { digest } from './identity.js';

export function archiveKeys() {
  const encryption = crypto.generateKeyPairSync('x25519');
  return {
    publicKey: encryption.publicKey.export({ type: 'spki', format: 'pem' }),
    privateKey: encryption.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}
function context(envelope) {
  return Buffer.from(JSON.stringify([envelope.version, envelope.id, envelope.keyId, envelope.ephemeral, envelope.salt, envelope.iv]));
}
export function sealArchive(publicKey, data, id) {
  const recipient = crypto.createPublicKey(publicKey);
  if (recipient.asymmetricKeyType !== 'x25519') throw Error('Llave de archivo inválida.');
  const ephemeral = crypto.generateKeyPairSync('x25519');
  const salt = crypto.randomBytes(32);
  const shared = crypto.diffieHellman({ privateKey: ephemeral.privateKey, publicKey: recipient });
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, salt, Buffer.from('via-archive-v1'), 32));
  const envelope = { version: 1, id, keyId: digest(publicKey),
    ephemeral: ephemeral.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url'),
    salt: salt.toString('base64url'), iv: crypto.randomBytes(12).toString('base64url') };
  try {
    const cipher = crypto.createCipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64url'));
    cipher.setAAD(context(envelope));
    envelope.data = Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]).toString('base64url');
    return envelope;
  } finally { key.fill(0); shared.fill(0); }
}
export function openArchive(keys, envelope, expectedId) {
  if (envelope?.version !== 1 || envelope.id !== expectedId || envelope.keyId !== digest(keys.publicKey) ||
      typeof envelope.data !== 'string' || envelope.data.length > 2 * 1024 * 1024) throw Error('Bloque de archivo inválido.');
  const ephemeral = crypto.createPublicKey({ key: Buffer.from(envelope.ephemeral, 'base64url'), format: 'der', type: 'spki' });
  if (ephemeral.asymmetricKeyType !== 'x25519' || Buffer.from(envelope.salt, 'base64url').length !== 32 ||
      Buffer.from(envelope.iv, 'base64url').length !== 12) throw Error('Llave o nonce de archivo inválido.');
  const shared = crypto.diffieHellman({ privateKey: crypto.createPrivateKey(keys.privateKey), publicKey: ephemeral });
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.from(envelope.salt, 'base64url'), Buffer.from('via-archive-v1'), 32));
  try {
    const data = Buffer.from(envelope.data, 'base64url');
    if (data.length < 16) throw Error('Bloque incompleto.');
    const cipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64url'));
    cipher.setAAD(context(envelope));
    cipher.setAuthTag(data.subarray(-16));
    return Buffer.concat([cipher.update(data.subarray(0, -16)), cipher.final()]);
  } finally { key.fill(0); shared.fill(0); }
}
