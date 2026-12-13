import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  ENVELOPE_SUITE,
  ENVELOPE_VERSION,
  EphemeralSecretVault,
  generateX25519Keypair,
  openEphemeralSecret,
  sealEphemeralSecret,
} from '../core/ephemeral-secrets.js';

function createPeerIdentity(id) {
  const signing = crypto.generateKeyPairSync('ed25519');
  const encryption = generateX25519Keypair();
  return {
    id,
    signingPublicKey: signing.publicKey.export({ type: 'spki', format: 'pem' }),
    signingPrivateKey: signing.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    encryptionPublicKey: encryption.publicKey,
    encryptionPrivateKey: encryption.privateKey,
  };
}

function flipBase64UrlByte(str) {
  const buf = Buffer.from(str, 'base64url');
  buf[0] ^= 0xff;
  return buf.toString('base64url');
}

test('generateX25519Keypair returns valid X25519 PEM keys', () => {
  const kp = generateX25519Keypair();
  assert.match(kp.publicKey, /BEGIN PUBLIC KEY/);
  assert.match(kp.privateKey, /BEGIN PRIVATE KEY/);
  assert.equal(crypto.createPublicKey(kp.publicKey).asymmetricKeyType, 'x25519');
  assert.equal(crypto.createPrivateKey(kp.privateKey).asymmetricKeyType, 'x25519');
});

test('sealEphemeralSecret and openEphemeralSecret reject key-type confusion (Ed25519 vs X25519)', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');

  // Passing Ed25519 public key where X25519 encryption key is required must fail
  assert.throws(() => {
    sealEphemeralSecret({
      senderId: alice.id,
      recipientId: bob.id,
      key: 'API_KEY',
      value: 'sk-test-123',
      ttlSeconds: 300,
      senderSigningPrivateKey: alice.signingPrivateKey,
      recipientEncryptionPublicKey: bob.signingPublicKey,
    });
  }, /Expected X25519 public key/);

  // Passing X25519 private key where Ed25519 signing key is required must fail
  assert.throws(() => {
    sealEphemeralSecret({
      senderId: alice.id,
      recipientId: bob.id,
      key: 'API_KEY',
      value: 'sk-test-123',
      ttlSeconds: 300,
      senderSigningPrivateKey: alice.encryptionPrivateKey,
      recipientEncryptionPublicKey: bob.encryptionPublicKey,
    });
  }, /Expected Ed25519 private key/);
});

test('X25519 + HKDF-SHA256 + AES-256-GCM + Ed25519 seal/open roundtrip succeeds with ephemeral forward secrecy', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const now = 1_700_000_000_000;

  const env1 = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'OPENAI_API_KEY',
    value: 'test-not-a-real-key',
    ttlSeconds: 600,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  const env2 = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'OPENAI_API_KEY',
    value: 'test-not-a-real-key',
    ttlSeconds: 600,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  assert.equal(env1.v, ENVELOPE_VERSION);
  assert.equal(env1.suite, ENVELOPE_SUITE);
  assert.notEqual(env1.epk, env2.epk, 'Each seal must use a fresh ephemeral X25519 keypair');
  assert.notEqual(env1.nonce, env2.nonce, 'Each seal must use a fresh 96-bit nonce');
  assert.notEqual(env1.ciphertext, env2.ciphertext);
  assert.ok(!JSON.stringify(env1).includes('test-not-a-real-key'), 'Plaintext must never appear in envelope');

  const opened = openEphemeralSecret({
    envelope: env1,
    expectedRecipientId: bob.id,
    expectedSenderId: alice.id,
    senderSigningPublicKey: alice.signingPublicKey,
    recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
    now: now + 5_000,
  });

  assert.deepEqual(opened, {
    key: 'OPENAI_API_KEY',
    value: 'test-not-a-real-key',
    senderId: alice.id,
    recipientId: bob.id,
    ttlSeconds: 600,
    at: now,
    expiresAt: now + 600_000,
  });
});

test('openEphemeralSecret rejects tampered ciphertext', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const now = 1_700_000_000_000;

  const env = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'DB_PASS',
    value: 'correct-horse-battery-staple',
    ttlSeconds: 300,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  // 1. Tampered ciphertext fails Ed25519 signature check
  const tampered = { ...env, ciphertext: flipBase64UrlByte(env.ciphertext) };
  assert.throws(() => {
    openEphemeralSecret({
      envelope: tampered,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /Invalid envelope signature/);

  // 2. Even if an attacker could re-sign tampered ciphertext with sender's key, AES-GCM tag rejects it
  const aad = [
    'via-ephemeral-secret-v1',
    env.suite,
    tampered.senderId,
    tampered.recipientId,
    tampered.key,
    String(tampered.ttlSeconds),
    String(tampered.at),
    tampered.nonce,
    tampered.epk,
  ].join('\n');
  const reSigned = {
    ...tampered,
    signature: crypto.sign(null, Buffer.from(`${aad}\n${tampered.ciphertext}`), alice.signingPrivateKey).toString('base64url'),
  };
  assert.throws(() => {
    openEphemeralSecret({
      envelope: reSigned,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /authentication failed/);
});

test('openEphemeralSecret rejects tampered AAD/key (both signature and AES-GCM AAD)', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const now = 1_700_000_000_000;

  const env = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'STAGING_TOKEN',
    value: 'tok_staging_123',
    ttlSeconds: 300,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  // Mutate key without re-signing -> signature fails
  assert.throws(() => {
    openEphemeralSecret({
      envelope: { ...env, key: 'PROD_TOKEN' },
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /Invalid envelope signature/);

  // Mutate key AND re-sign with sender's signing key -> HKDF info + AES-GCM AAD mismatch fails decryption
  const mutated = { ...env, key: 'PROD_TOKEN' };
  const mutatedAad = [
    'via-ephemeral-secret-v1',
    mutated.suite,
    mutated.senderId,
    mutated.recipientId,
    mutated.key,
    String(mutated.ttlSeconds),
    String(mutated.at),
    mutated.nonce,
    mutated.epk,
  ].join('\n');
  mutated.signature = crypto
    .sign(null, Buffer.from(`${mutatedAad}\n${mutated.ciphertext}`), alice.signingPrivateKey)
    .toString('base64url');

  assert.throws(() => {
    openEphemeralSecret({
      envelope: mutated,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /authentication failed/);
});

test('openEphemeralSecret rejects wrong recipient', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const charlie = createPeerIdentity('peer-charlie');
  const now = 1_700_000_000_000;

  const env = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'SECRET_FOR_BOB',
    value: 'only-bob-should-read-this',
    ttlSeconds: 300,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  // Wrong expectedRecipientId
  assert.throws(() => {
    openEphemeralSecret({
      envelope: env,
      expectedRecipientId: charlie.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: charlie.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /recipient mismatch/);

  // Even without expectedRecipientId check, Charlie's X25519 private key cannot decrypt Bob's ciphertext
  assert.throws(() => {
    openEphemeralSecret({
      envelope: env,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: charlie.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /authentication failed/);
});

test('openEphemeralSecret rejects forged Ed25519 signature', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const mallory = createPeerIdentity('peer-mallory');
  const now = 1_700_000_000_000;

  // Mallory signs an envelope claiming senderId = alice.id
  const forged = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'FORGED_KEY',
    value: 'malicious-value',
    ttlSeconds: 300,
    senderSigningPrivateKey: mallory.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  assert.throws(() => {
    openEphemeralSecret({
      envelope: forged,
      expectedRecipientId: bob.id,
      expectedSenderId: alice.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 1000,
    });
  }, /Invalid envelope signature/);
});

test('openEphemeralSecret rejects expired and far-future envelopes', () => {
  const alice = createPeerIdentity('peer-alice');
  const bob = createPeerIdentity('peer-bob');
  const now = 1_700_000_000_000;

  const env = sealEphemeralSecret({
    senderId: alice.id,
    recipientId: bob.id,
    key: 'SHORT_LIVED',
    value: 'ephemeral-token',
    ttlSeconds: 60,
    senderSigningPrivateKey: alice.signingPrivateKey,
    recipientEncryptionPublicKey: bob.encryptionPublicKey,
    now,
  });

  // Exactly at expiration
  assert.throws(() => {
    openEphemeralSecret({
      envelope: env,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 60_000,
    });
  }, /Envelope expired/);

  // Past expiration
  assert.throws(() => {
    openEphemeralSecret({
      envelope: env,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now + 120_000,
    });
  }, /Envelope expired/);

  // Too far in the future
  assert.throws(() => {
    openEphemeralSecret({
      envelope: env,
      expectedRecipientId: bob.id,
      senderSigningPublicKey: alice.signingPublicKey,
      recipientEncryptionPrivateKey: bob.encryptionPrivateKey,
      now: now - 120_000,
    });
  }, /in the future/);
});

test('EphemeralSecretVault enforces TTL expiration, metadata-only list(), and single-read consume()', () => {
  let currentTime = 1_700_000_000_000;
  const vault = new EphemeralSecretVault({ now: () => currentTime });

  const meta = vault.set('STRIPE_KEY', 'sk_test_999', {
    fromPeerId: 'peer-alice',
    fromName: 'Alice Mac',
    ttlSeconds: 30,
  });
  assert.equal(meta.key, 'STRIPE_KEY');
  assert.equal(meta.fromPeerId, 'peer-alice');
  assert.equal(meta.fromName, 'Alice Mac');
  assert.equal('value' in meta, false, 'set() must not echo secret value in metadata');

  vault.set('ONE_TIME_TOKEN', 'otp-123456', {
    fromPeerId: 'peer-bob',
    fromName: 'Bob Linux',
    ttlSeconds: 120,
  });

  // list() must NEVER expose values
  const listed = vault.list();
  assert.equal(listed.length, 2);
  for (const item of listed) {
    assert.equal('value' in item, false, 'list() must never expose secret values');
    assert.ok(typeof item.remainingSeconds === 'number' && item.remainingSeconds > 0);
  }
  assert.ok(!JSON.stringify(listed).includes('sk_test_999'));
  assert.ok(!JSON.stringify(listed).includes('otp-123456'));

  // get() returns value while valid
  const fetched = vault.get('STRIPE_KEY');
  assert.equal(fetched?.value, 'sk_test_999');

  // consume() has single-read semantics
  const consumed = vault.consume('ONE_TIME_TOKEN');
  assert.equal(consumed?.value, 'otp-123456');
  assert.equal(vault.consume('ONE_TIME_TOKEN'), null, 'Second consume() must return null');
  assert.equal(vault.get('ONE_TIME_TOKEN'), null, 'get() after consume() must return null');

  // Advance clock past STRIPE_KEY TTL (30s)
  currentTime += 30_000;
  assert.equal(vault.get('STRIPE_KEY'), null, 'Expired secret must not be returned by get()');
  assert.equal(vault.list().length, 0, 'Expired secret must be purged from list()');
  assert.equal(vault.size, 0);

  // Explicit purgeExpired() returns count of purged entries
  vault.set('TEMP_A', 'val-a', { ttlSeconds: 10 });
  vault.set('TEMP_B', 'val-b', { ttlSeconds: 60 });
  currentTime += 15_000;
  assert.equal(vault.purgeExpired(), 1);
  assert.equal(vault.size, 1);
  assert.equal(vault.get('TEMP_B')?.value, 'val-b');
});
