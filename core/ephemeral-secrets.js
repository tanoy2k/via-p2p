import crypto from 'node:crypto';

export const ENVELOPE_VERSION = 1;
export const ENVELOPE_SUITE = 'x25519-hkdf-sha256-aes-256-gcm-ed25519';
export const DEFAULT_TTL_SECONDS = 3600;
export const MIN_TTL_SECONDS = 1;
export const MAX_TTL_SECONDS = 86400;
export const MAX_CLOCK_SKEW_MS = 60_000;
const MAX_KEY_LENGTH = 100;
const MAX_VALUE_LENGTH = 8192;
const MAX_ID_LENGTH = 128;

function toX25519PublicKey(key) {
  const obj = key instanceof crypto.KeyObject ? key : crypto.createPublicKey(key);
  if (obj.asymmetricKeyType !== 'x25519') {
    throw new Error(`Expected X25519 public key, received ${obj.asymmetricKeyType || 'unknown'}.`);
  }
  return obj;
}

function toX25519PrivateKey(key) {
  const obj = key instanceof crypto.KeyObject ? key : crypto.createPrivateKey(key);
  if (obj.asymmetricKeyType !== 'x25519') {
    throw new Error(`Expected X25519 private key, received ${obj.asymmetricKeyType || 'unknown'}.`);
  }
  return obj;
}

function toEd25519PublicKey(key) {
  const obj = key instanceof crypto.KeyObject ? key : crypto.createPublicKey(key);
  if (obj.asymmetricKeyType !== 'ed25519') {
    throw new Error(`Expected Ed25519 public key, received ${obj.asymmetricKeyType || 'unknown'}.`);
  }
  return obj;
}

function toEd25519PrivateKey(key) {
  const obj = key instanceof crypto.KeyObject ? key : crypto.createPrivateKey(key);
  if (obj.asymmetricKeyType !== 'ed25519') {
    throw new Error(`Expected Ed25519 private key, received ${obj.asymmetricKeyType || 'unknown'}.`);
  }
  return obj;
}

/**
 * Generates an explicit X25519 encryption keypair (separate from Ed25519 signing keys).
 * Exported as SPKI / PKCS8 PEM strings to match Vía's identity key conventions.
 */
export function generateX25519Keypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return {
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}

function validateNonEmptyString(val, name, maxLen) {
  if (typeof val !== 'string' || val.length === 0 || val.length > maxLen) {
    throw new Error(`Invalid ${name}: expected non-empty string (max ${maxLen} chars).`);
  }
}

function validateTtl(ttlSeconds) {
  if (typeof ttlSeconds !== 'number' || !Number.isFinite(ttlSeconds) || ttlSeconds < MIN_TTL_SECONDS || ttlSeconds > MAX_TTL_SECONDS) {
    throw new Error(`Invalid ttlSeconds: must be between ${MIN_TTL_SECONDS} and ${MAX_TTL_SECONDS}.`);
  }
}

function buildEnvelopeAad(env) {
  return [
    'via-ephemeral-secret-v1',
    ENVELOPE_SUITE,
    env.senderId,
    env.recipientId,
    env.key,
    String(env.ttlSeconds),
    String(env.at),
    env.nonce,
    env.epk,
  ].join('\n');
}

function buildSignatureInput(aad, ciphertext) {
  return Buffer.from(`${aad}\n${ciphertext}`, 'utf8');
}

/**
 * Seals an ephemeral secret using:
 *  - Ephemeral X25519 ECDH against the recipient's X25519 public key
 *  - HKDF-SHA256 key derivation bound to AAD and recipient public key
 *  - AES-256-GCM authenticated encryption with AAD binding metadata
 *  - Ed25519 signature over AAD + ciphertext using the sender's Ed25519 signing key
 */
export function sealEphemeralSecret({
  senderId,
  recipientId,
  key,
  value,
  ttlSeconds = DEFAULT_TTL_SECONDS,
  senderSigningPrivateKey,
  recipientEncryptionPublicKey,
  now = Date.now(),
}) {
  validateNonEmptyString(senderId, 'senderId', MAX_ID_LENGTH);
  validateNonEmptyString(recipientId, 'recipientId', MAX_ID_LENGTH);
  validateNonEmptyString(key, 'key', MAX_KEY_LENGTH);
  validateNonEmptyString(value, 'value', MAX_VALUE_LENGTH);
  validateTtl(ttlSeconds);
  if (!Number.isSafeInteger(now) || now <= 0) {
    throw new Error('Invalid timestamp.');
  }

  const senderSignKey = toEd25519PrivateKey(senderSigningPrivateKey);
  const recipientEncPub = toX25519PublicKey(recipientEncryptionPublicKey);
  const recipientPubDer = recipientEncPub.export({ type: 'spki', format: 'der' });

  const ephemeral = crypto.generateKeyPairSync('x25519');
  const epk = ephemeral.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url');
  const iv = crypto.randomBytes(12);
  const nonce = iv.toString('base64url');

  const header = {
    v: ENVELOPE_VERSION,
    suite: ENVELOPE_SUITE,
    senderId,
    recipientId,
    key,
    ttlSeconds,
    at: now,
    nonce,
    epk,
  };

  const aad = buildEnvelopeAad(header);
  const sharedSecret = crypto.diffieHellman({
    privateKey: ephemeral.privateKey,
    publicKey: recipientEncPub,
  });

  if (sharedSecret.every(b => b === 0)) {
    throw new Error('Invalid X25519 shared secret.');
  }

  const hkdfInfo = Buffer.concat([
    Buffer.from('via-ephemeral-secret-key-v1\n', 'utf8'),
    Buffer.from(aad, 'utf8'),
    Buffer.from('\n', 'utf8'),
    recipientPubDer,
  ]);
  const aesKey = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, iv, hkdfInfo, 32));
  sharedSecret.fill(0);

  let ciphertext;
  try {
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    ciphertext = Buffer.concat([encrypted, authTag]).toString('base64url');
  } finally {
    aesKey.fill(0);
  }

  const signature = crypto
    .sign(null, buildSignatureInput(aad, ciphertext), senderSignKey)
    .toString('base64url');

  return {
    ...header,
    ciphertext,
    signature,
  };
}

/**
 * Verifies the Ed25519 signature, checks TTL and recipient binding, derives the
 * ephemeral X25519 + HKDF-SHA256 key, and decrypts the AES-256-GCM payload.
 */
export function openEphemeralSecret({
  envelope,
  expectedRecipientId,
  expectedSenderId,
  senderSigningPublicKey,
  recipientEncryptionPrivateKey,
  now = Date.now(),
}) {
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('Invalid envelope.');
  }
  if (envelope.v !== ENVELOPE_VERSION || envelope.suite !== ENVELOPE_SUITE) {
    throw new Error('Unsupported envelope version or cipher suite.');
  }

  validateNonEmptyString(envelope.senderId, 'senderId', MAX_ID_LENGTH);
  validateNonEmptyString(envelope.recipientId, 'recipientId', MAX_ID_LENGTH);
  validateNonEmptyString(envelope.key, 'key', MAX_KEY_LENGTH);
  validateTtl(envelope.ttlSeconds);
  if (!Number.isSafeInteger(envelope.at) || envelope.at <= 0) {
    throw new Error('Invalid envelope timestamp.');
  }
  if (typeof envelope.nonce !== 'string' || typeof envelope.epk !== 'string' || typeof envelope.ciphertext !== 'string' || typeof envelope.signature !== 'string') {
    throw new Error('Malformed envelope fields.');
  }
  if (expectedRecipientId && envelope.recipientId !== expectedRecipientId) {
    throw new Error('Envelope recipient mismatch.');
  }
  if (expectedSenderId && envelope.senderId !== expectedSenderId) {
    throw new Error('Envelope sender mismatch.');
  }

  const expiresAt = envelope.at + envelope.ttlSeconds * 1000;
  if (now >= expiresAt) {
    throw new Error('Envelope expired.');
  }
  if (envelope.at - now > MAX_CLOCK_SKEW_MS) {
    throw new Error('Envelope timestamp is in the future.');
  }

  const senderSignPub = toEd25519PublicKey(senderSigningPublicKey);
  const aad = buildEnvelopeAad(envelope);
  const sigBuf = Buffer.from(envelope.signature, 'base64url');
  const sigValid = crypto.verify(null, buildSignatureInput(aad, envelope.ciphertext), senderSignPub, sigBuf);
  if (!sigValid) {
    throw new Error('Invalid envelope signature.');
  }

  const iv = Buffer.from(envelope.nonce, 'base64url');
  if (iv.length !== 12) {
    throw new Error('Invalid envelope nonce.');
  }

  const recipientEncPriv = toX25519PrivateKey(recipientEncryptionPrivateKey);
  const recipientPubDer = crypto.createPublicKey(recipientEncPriv).export({ type: 'spki', format: 'der' });
  const epkPub = toX25519PublicKey({
    key: Buffer.from(envelope.epk, 'base64url'),
    format: 'der',
    type: 'spki',
  });

  const sharedSecret = crypto.diffieHellman({
    privateKey: recipientEncPriv,
    publicKey: epkPub,
  });
  if (sharedSecret.every(b => b === 0)) {
    throw new Error('Invalid X25519 shared secret.');
  }

  const hkdfInfo = Buffer.concat([
    Buffer.from('via-ephemeral-secret-key-v1\n', 'utf8'),
    Buffer.from(aad, 'utf8'),
    Buffer.from('\n', 'utf8'),
    recipientPubDer,
  ]);
  const aesKey = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, iv, hkdfInfo, 32));
  sharedSecret.fill(0);

  const rawCipher = Buffer.from(envelope.ciphertext, 'base64url');
  if (rawCipher.length < 16) {
    aesKey.fill(0);
    throw new Error('Invalid envelope ciphertext.');
  }

  const encData = rawCipher.subarray(0, rawCipher.length - 16);
  const authTag = rawCipher.subarray(rawCipher.length - 16);

  let value;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(authTag);
    value = Buffer.concat([decipher.update(encData), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Failed to decrypt envelope: authentication failed.');
  } finally {
    aesKey.fill(0);
  }

  return {
    key: envelope.key,
    value,
    senderId: envelope.senderId,
    recipientId: envelope.recipientId,
    ttlSeconds: envelope.ttlSeconds,
    at: envelope.at,
    expiresAt,
  };
}

/**
 * In-memory ephemeral secret vault with automatic TTL expiration.
 * Never writes secret values to disk.
 */
export class EphemeralSecretVault {
  constructor({ now = () => Date.now(), maxEntries = 256 } = {}) {
    this._now = now;
    this._maxEntries = maxEntries;
    this._entries = new Map();
  }

  set(key, value, { fromPeerId = '', fromName = '', ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
    validateNonEmptyString(key, 'key', MAX_KEY_LENGTH);
    validateNonEmptyString(value, 'value', MAX_VALUE_LENGTH);
    validateTtl(ttlSeconds);

    this.purgeExpired();

    if (!this._entries.has(key) && this._entries.size >= this._maxEntries) {
      const oldestKey = this._entries.keys().next().value;
      if (oldestKey !== undefined) this._entries.delete(oldestKey);
    }

    const createdAt = this._now();
    const expiresAt = createdAt + ttlSeconds * 1000;
    const entry = {
      key,
      value,
      fromPeerId: String(fromPeerId || ''),
      fromName: String(fromName || ''),
      ttlSeconds,
      createdAt,
      expiresAt,
    };
    this._entries.set(key, entry);

    return {
      key: entry.key,
      fromPeerId: entry.fromPeerId,
      fromName: entry.fromName,
      ttlSeconds: entry.ttlSeconds,
      createdAt: entry.createdAt,
      expiresAt: entry.expiresAt,
    };
  }

  get(key) {
    if (typeof key !== 'string' || !this._entries.has(key)) return null;
    const entry = this._entries.get(key);
    if (this._now() >= entry.expiresAt) {
      this._entries.delete(key);
      return null;
    }
    return { ...entry };
  }

  consume(key) {
    const entry = this.get(key);
    if (!entry) return null;
    this._entries.delete(key);
    return entry;
  }

  list() {
    this.purgeExpired();
    const current = this._now();
    const result = [];
    for (const entry of this._entries.values()) {
      result.push({
        key: entry.key,
        fromPeerId: entry.fromPeerId,
        fromName: entry.fromName,
        ttlSeconds: entry.ttlSeconds,
        createdAt: entry.createdAt,
        expiresAt: entry.expiresAt,
        remainingSeconds: Math.max(0, Math.ceil((entry.expiresAt - current) / 1000)),
      });
    }
    return result;
  }

  delete(key) {
    return this._entries.delete(key);
  }

  purgeExpired() {
    const current = this._now();
    let purged = 0;
    for (const [key, entry] of this._entries) {
      if (current >= entry.expiresAt) {
        this._entries.delete(key);
        purged++;
      }
    }
    return purged;
  }

  clear() {
    this._entries.clear();
  }

  get size() {
    this.purgeExpired();
    return this._entries.size;
  }
}
