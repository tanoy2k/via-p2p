import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import {
  rawPubKeyB64UrlFromKeypair,
  publicKeyPemFromParam,
  parseMagicInviteInput,
} from '../renderer/web-relay.js';

function b64Url(buf) {
  return Buffer.from(buf).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function listRendererSourceFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listRendererSourceFiles(full));
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.html')) {
      files.push(full);
    }
  }
  return files;
}

test('Ed25519 keypair helpers round-trip 43-char raw, 59-char SPKI, and PEM cleanly and reject invalid inputs', () => {
  const { publicKey } = crypto.generateKeyPairSync('ed25519');
  const spkiPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const spkiB64Url = b64Url(spkiDer);
  const rawB64FromPem = rawPubKeyB64UrlFromKeypair({ publicKeyPem: spkiPem });
  const rawB64FromSpki = rawPubKeyB64UrlFromKeypair({ spkiB64Url });

  assert.match(rawB64FromPem, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(rawB64FromPem, rawB64FromSpki);
  assert.match(spkiB64Url, /^[A-Za-z0-9_-]{59}$/);

  const normalizePem = pem => pem.replace(/\r?\n/g, '\n').trim();
  const fromRaw = publicKeyPemFromParam(rawB64FromPem);
  const fromSpki = publicKeyPemFromParam(spkiB64Url);
  const fromPem = publicKeyPemFromParam(spkiPem);

  assert.equal(normalizePem(fromRaw), normalizePem(spkiPem));
  assert.equal(normalizePem(fromSpki), normalizePem(spkiPem));
  assert.equal(normalizePem(fromPem), normalizePem(spkiPem));

  const reconDer = crypto.createPublicKey(fromRaw).export({ type: 'spki', format: 'der' });
  assert.ok(Buffer.from(spkiDer).equals(reconDer));

  assert.equal(publicKeyPemFromParam(''), '');
  assert.equal(publicKeyPemFromParam('bad'), '');
  assert.equal(publicKeyPemFromParam('a'.repeat(12)), '');
});

test('parseMagicInviteInput supports hash fragments, full web invite URLs, legacy tags, and via:// links', () => {
  const { publicKey } = crypto.generateKeyPairSync('ed25519');
  const spkiPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const rawPk = rawPubKeyB64UrlFromKeypair({ publicKeyPem: spkiPem });

  const hashInvite = parseMagicInviteInput(`#invite=@ana&pk=${rawPk}&n=Ana`);
  assert.equal(hashInvite.nick, 'ana');
  assert.equal(hashInvite.pk, rawPk);
  assert.equal(hashInvite.name, 'Ana');
  assert.equal(hashInvite.tag, rawPk.slice(0, 6));
  assert.equal(publicKeyPemFromParam(hashInvite.pk).trim(), spkiPem.trim());

  const fullUrlInvite = parseMagicInviteInput(`https://via-p2p.pages.dev/#invite=@ana&pk=${rawPk}&n=Ana%20Martinez`);
  assert.equal(fullUrlInvite.nick, 'ana');
  assert.equal(fullUrlInvite.pk, rawPk);
  assert.equal(fullUrlInvite.name, 'Ana Martinez');
  assert.equal(fullUrlInvite.fullHandle, `@ana#${rawPk.slice(0, 6)}`);

  const legacyInvite = parseMagicInviteInput('#invite=@ana#7a8b');
  assert.equal(legacyInvite.nick, 'ana');
  assert.equal(legacyInvite.tag, '7a8b');
  assert.equal(legacyInvite.pk, '');
  assert.equal(legacyInvite.fullHandle, '@ana#7a8b');

  const viaUriInvite = parseMagicInviteInput(`via://@ana#${rawPk}?h=192.0.2.15:47437`);
  assert.equal(viaUriInvite.nick, 'ana');
  assert.equal(viaUriInvite.pk, rawPk);
  assert.equal(viaUriInvite.tag, rawPk.slice(0, 6));
  assert.equal(publicKeyPemFromParam(viaUriInvite.pk).trim(), spkiPem.trim());

  assert.equal(parseMagicInviteInput(''), null);
  assert.equal(parseMagicInviteInput('@a'), null);
});

test('renderer sources never leak URLs or secrets to third-party api.qrserver.com (CSP & privacy)', async () => {
  const rendererRoot = path.resolve('renderer');
  const files = await listRendererSourceFiles(rendererRoot);
  assert.ok(files.length > 5, 'Expected renderer JS/HTML files to inspect');
  for (const file of files) {
    const content = await fs.readFile(file, 'utf8');
    assert.equal(
      content.includes('api.qrserver.com'),
      false,
      `Found prohibited external QR endpoint api.qrserver.com in ${path.relative(process.cwd(), file)}`
    );
  }
});

test('/api/auth/totp-login requires matching @nick + valid 6-digit TOTP code (never TOTP code alone)', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-totp-test-'));
  const core = await new ViaCore({
    directory,
    protect: text => Buffer.from(text),
    unprotect: data => data.toString(),
    discovery: false,
    peerPort: 0,
  }).start();
  t.after(async () => {
    await core.stop();
    await fs.rm(directory, { recursive: true, force: true });
  });

  await core.action('chat.identity', { person: 'Ana', handle: 'ana', device: 'Mac' });
  const setup = await core.action('security.setup', {});
  const setupCode = totp(setup.secret).generate();
  await core.action('security.confirm', { code: setupCode });

  const postTotp = payload => fetch(`${core.origin}/api/auth/totp-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });

  // Ensure we have a fresh TOTP code if close to step boundary, though nick failures don't consume lastTotpStep
  const validCode = totp(setup.secret).generate();

  // 1. Valid TOTP code WITHOUT nick -> rejected (HTTP 400), no token
  const noNickRes = await postTotp({ code: validCode });
  const noNickBody = await noNickRes.json();
  assert.equal(noNickRes.status, 400);
  assert.equal(noNickBody.token, undefined);

  // 2. Valid TOTP code + WRONG nick -> rejected (HTTP 401), no token
  const wrongNickRes = await postTotp({ nick: 'otro', code: validCode });
  const wrongNickBody = await wrongNickRes.json();
  assert.equal(wrongNickRes.status, 401);
  assert.equal(wrongNickBody.token, undefined);

  // 3. Correct nick + INVALID TOTP code -> rejected (HTTP 401), no token
  const badCodeRes = await postTotp({ nick: 'ana', code: '000000' });
  const badCodeBody = await badCodeRes.json();
  assert.equal(badCodeRes.status, 401);
  assert.equal(badCodeBody.token, undefined);

  // 4. Correct nick (even with @ prefix or next valid code) + valid TOTP -> succeeds if step isn't reused;
  // notice security.confirm consumed setupCode's step! Wait for next TOTP code only if validCode === setupCode.
  let loginCode = totp(setup.secret).generate();
  if (loginCode === setupCode) {
    // Advance lastTotpStep in test to previous step so we don't wait 30s unnecessarily while testing the full verifyTotp path
    core.identity.private.lastTotpStep = core.identity.private.lastTotpStep - 1;
    loginCode = totp(setup.secret).generate();
  }
  const okRes = await postTotp({ nick: '@ana', code: loginCode });
  const okBody = await okRes.json();
  assert.equal(okRes.status, 200);
  assert.equal(okBody.ok, true);
  assert.equal(okBody.token, core.ownerToken);
});

test('Cloudflare Pages worker /api/auth/totp-login never mints bypass tokens without nick+code verification', async () => {
  const scriptSrc = await fs.readFile(path.resolve('scripts/build-pages.mjs'), 'utf8');
  const marker = "url.pathname === '/api/auth/totp-login'";
  const idx = scriptSrc.indexOf(marker);
  assert.ok(idx !== -1, 'Expected /api/auth/totp-login route in scripts/build-pages.mjs');
  const routeBlock = scriptSrc.slice(idx, idx + 1200);
  assert.equal(routeBlock.includes('via_web_'), false, 'Pages worker must NEVER issue synthetic via_web_ tokens');
  assert.ok(routeBlock.includes('rawNick') && routeBlock.includes('code'), 'Pages worker must validate nick and code');
});
