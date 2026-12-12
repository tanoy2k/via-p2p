import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AndroidUpdates, ANDROID_APPLICATION_ID } from '../core/updates.js';

test('scripts contain no hardcoded MCP agent tokens', async () => {
  const dir = path.resolve('scripts');
  const entries = await fs.readdir(dir);
  for (const name of entries) {
    if (!/\.(?:m?js|cjs|sh)$/.test(name)) continue;
    const text = await fs.readFile(path.join(dir, name), 'utf8');
    // Agent tokens are 32 random bytes in base64url (43 chars); scripts must read them from the environment.
    assert.doesNotMatch(
      text,
      /(?:MCP|AGENT)_TOKEN["'`]?\s*[:=]\s*["'`][A-Za-z0-9_-]{32,}["'`]/i,
      `Hardcoded MCP agent token found in scripts/${name}`
    );
  }
});

test('Cloudflare Pages worker enforces origin allowlist, SSRF guard, and rate limiting', async () => {
  const src = await fs.readFile(path.resolve('scripts/build-pages.mjs'), 'utf8');
  assert.doesNotMatch(src, /'access-control-allow-origin'\s*:\s*'\*'/);
  assert.match(src, /function corsOriginFor\(request\)/);
  assert.match(src, /function isPublicWebTarget\(u\)/);
  assert.match(src, /function allowPreviewRate\(ip\)/);
  assert.match(src, /status:\s*429/);
});

test('web client does not call the local Telegram GIF bridge and does not seed demo chats', async () => {
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  const api = await fs.readFile(path.resolve('renderer/v2/modules/core-api.js'), 'utf8');
  const bridge = v2.slice(v2.indexOf('async function importFromLocalTelegramBridge'));
  const guard = bridge.slice(0, bridge.indexOf('127.0.0.1:47891'));
  assert.match(guard, /isNativeDesktop/);
  assert.match(guard, /if \(!isNativeDesktop\) return false/);
  assert.match(v2, /v2-command-dialog/);
  assert.match(v2, /addContactByHandle/);
  assert.doesNotMatch(api, /isPublicWebOrigin && mappedPeers\.length === 0/);
  assert.match(api, /__viaForceDemo && mappedPeers\.length === 0/);
});

test('landing comparison does not claim cloud apps lack post-quantum crypto', async () => {
  const copy = await fs.readFile(path.resolve('renderer/landing/landing.js'), 'utf8');
  const es = copy.slice(copy.indexOf('es: {'), copy.indexOf('en: {'));
  assert.match(es, /Sin dar tu número de teléfono ni tu correo/);
  assert.doesNotMatch(es, /Seguridad post-cuántica desde el Día Cero/);
  assert.match(copy, /return 'es'/);
});

test('landing crypto copy matches what ships (SECURITY.md): no ChaCha20, 0-RTT, padding or desktop-only hybrid', async () => {
  for (const file of ['renderer/landing/index.html', 'renderer/landing/landing.js']) {
    const text = await fs.readFile(path.resolve(file), 'utf8');
    assert.doesNotMatch(text, /ChaCha20|128 bits|128-bit sliding|anti-CRIME|CRIME-safe|PFS Ratchet|CipherSuite 0x03|cada 64 MiB|every 64 MiB/, file);
    assert.doesNotMatch(text, /entre apps de escritorio|between desktop apps|Android y (la )?web (todavía|en camino|: en camino)|Android and (the )?web (still|on the way)/, file);
    assert.doesNotMatch(text, /relay de la web sí guarda|web relay does store/, file);
    assert.match(text, /X25519 \+ ML-KEM-768/, file);
  }
});

test('the contact badge never claims a self-reported 2FA account is verified', async () => {
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  const badge = v2.split('\n').find((l) => l.includes('p.secured ?'));
  assert.ok(badge);
  assert.doesNotMatch(badge, /verificad/i);
  assert.match(badge, /lo informa su equipo/);
});

test('protocol schemes are migrated from fyu:// to via:// across Desktop and Android', async () => {
  const pkg = JSON.parse(await fs.readFile(path.resolve('package.json'), 'utf8'));
  const schemes = (pkg.build?.protocols || []).flatMap(p => p.schemes || []);
  assert.deepEqual(schemes, ['via']);

  const manifest = await fs.readFile(path.resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.doesNotMatch(manifest, /android:scheme="fyu"/);
  assert.match(manifest, /android:scheme="via"/);
});

test('shared design tokens provide the light theme and no accent palette', async () => {
  const tokens = await fs.readFile(path.resolve('renderer/tokens.css'), 'utf8');
  assert.match(tokens, /:root\[data-theme="light"\]/);
  assert.doesNotMatch(tokens, /:root\[data-accent="/);
});

test('desktop-hosted Android updates use the package the APK is built with', async () => {
  const gradle = await fs.readFile(path.resolve('android/app/build.gradle'), 'utf8');
  assert.equal(/applicationId '([^']+)'/.exec(gradle)[1], ANDROID_APPLICATION_ID);
  const updates = new AndroidUpdates(path.resolve('.nonexistent-updates'));
  const manifest = { schema: 1, platform: 'android', applicationId: ANDROID_APPLICATION_ID, versionCode: 102, versionName: '1.0.2', sha256: 'a'.repeat(64), size: 1024 };
  updates.validate(manifest);
  assert.throws(() => updates.validate({ ...manifest, applicationId: 'app.fyu.android' }), /no es válido/);
});
