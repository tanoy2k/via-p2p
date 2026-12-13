import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createIdentity } from '../core/identity.js';
import {
  normalizeNick,
  publicKeyToRawBase64Url,
  rawBase64UrlToPublicKeyPem,
  formatViaUri,
  parseViaUri,
} from '../core/via-uri.js';

test('normalizeNick normalizes handles cleanly and rejects empty fallback safely', () => {
  assert.equal(normalizeNick('  @Sofía Méndez! '), 'sofia-mendez');
  assert.equal(normalizeNick('Mac_Pro-01'), 'mac_pro-01');
  assert.equal(normalizeNick('a', 'Legión'), 'legion');
  assert.equal(normalizeNick('!', ''), 'usuario');
});

test('Ed25519 SPKI PEM round-trips losslessly via 43-char base64url raw key', async () => {
  const identity = await createIdentity('MacBook');
  const rawB64 = publicKeyToRawBase64Url(identity.public.publicKey);
  assert.match(rawB64, /^[A-Za-z0-9_-]{43}$/);

  const reconstructedPem = rawBase64UrlToPublicKeyPem(rawB64);
  const origDer = crypto.createPublicKey(identity.public.publicKey).export({ type: 'spki', format: 'der' });
  const reconDer = crypto.createPublicKey(reconstructedPem).export({ type: 'spki', format: 'der' });
  assert.ok(origDer.equals(reconDer));
});

test('formatViaUri and parseViaUri round-trip compact and routed via://@nick#<pubkey> URIs', async () => {
  const identity = await createIdentity('Legion');
  const formatted = formatViaUri({
    nick: '@Ana',
    publicKey: identity.public.publicKey,
    id: identity.public.id,
    host: '192.0.2.15',
    port: 47437,
    stun: '203.0.113.2:54321',
  });

  assert.equal(formatted.nick, 'ana');
  assert.match(formatted.uri, /^via:\/\/@ana#[A-Za-z0-9_-]{43}$/);
  assert.match(formatted.shortHandle, /^@ana#[a-f0-9]{6}$/);
  assert.ok(formatted.connectUri.includes('h=192.0.2.15%3A47437'));

  const parsedCompact = parseViaUri(formatted.uri);
  assert.equal(parsedCompact.nick, 'ana');
  assert.equal(parsedCompact.pubkey, formatted.pubkey);
  assert.equal(parsedCompact.host, '');
  assert.equal(parsedCompact.port, null);

  const parsedConnect = parseViaUri(formatted.connectUri);
  assert.equal(parsedConnect.nick, 'ana');
  assert.equal(parsedConnect.id, identity.public.id);
  assert.equal(parsedConnect.host, '192.0.2.15');
  assert.equal(parsedConnect.port, 47437);
  assert.equal(parsedConnect.stun, '203.0.113.2:54321');
});

test('parseViaUri rejects malformed handles and invalid pubkey lengths', () => {
  assert.throws(() => parseViaUri('via://@ana#short'));
  assert.throws(() => parseViaUri('https://@ana#' + 'a'.repeat(43)));
  assert.throws(() => rawBase64UrlToPublicKeyPem('bad'));
});
