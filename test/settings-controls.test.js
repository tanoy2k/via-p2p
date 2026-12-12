import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MediaCache } from '../core/media-cache.js';
import { ViaCore } from '../core/service.js';

const v2 = () => fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');

test('settings has no controls that only show a toast or flip a flag nothing reads', async () => {
  const src = await v2();
  const html = await fs.readFile(path.resolve('renderer/v2/index.html'), 'utf8');
  // Removed: presence switch, phone number "linking", the discovery modes, contact "forget", dead handlers.
  assert.doesNotMatch(src, /toggle-presence|showPresence|linkedPhone|open-phone-link|maskPhoneNumber|discoveryMode|data-v2-discovery-mode|forget-peer|toggle-upload|data-v2-density|notifsSnoozed/);
  assert.doesNotMatch(html, /v2-phone-link-dialog/);
  // The old toasts that pretended something happened.
  assert.doesNotMatch(src, /Notificación estilo Vía · Remitente \+ Favicon lista|showToast\('Caché de previews limpiada'\)|Solicitando sincronización cifrada de historial|Acción protegida · Requiere confirmación/);
  // Real wiring.
  assert.match(src, /callCoreAction\(anon \? 'preferences\.anonymous' : 'preferences\.notif-preview'/);
  assert.match(src, /callCoreAction\('notifications\.test'/);
  assert.match(src, /ViaCoreApi\.clearPreviewCache\(\)/);
  assert.match(src, /callCoreAction\('chat\.backfill'/);
  // Honest copy: links and the directory go through the relay; only the content is end-to-end encrypted.
  assert.doesNotMatch(src, /sin servidores|Enlace mágico|Cifrado directo/);
});

test('the old phone and discovery values are wiped from storage on load', async () => {
  const src = await v2();
  assert.match(src, /k\.startsWith\('via_v2_linked_phone_'\) \|\| k === 'via_v2_discovery_mode'\) localStorage\.removeItem\(k\)/);
});

test('MediaCache.clearAll drops saved previews, thumbnails and cached videos', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-cache-clear-'));
  const cache = new MediaCache(dir);
  t.after(async () => { cache.close(); await fs.rm(dir, { recursive: true, force: true }); });
  cache.previews.set('https://example.com/a', { title: 'A', updatedAt: Date.now() });
  await fs.writeFile(path.join(cache.thumbsDir, 'a.jpg'), 'x');
  await fs.writeFile(path.join(cache.mediaDir, 'b.mp4'), 'y');
  assert.deepEqual(cache.clearAll(), { removed: 2 });
  assert.equal(cache.previews.size, 0);
  assert.deepEqual(await fs.readdir(cache.thumbsDir), []);
  assert.deepEqual(await fs.readdir(cache.mediaDir), []);
  assert.deepEqual(JSON.parse(await fs.readFile(cache.indexFile, 'utf8')), {});
});

test('core actions behind the settings: cache.clear, notifications.test and preferences.anonymous', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-settings-'));
  const core = await new ViaCore({ directory, protect: v => Buffer.from(v), unprotect: v => v.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  await fs.writeFile(path.join(core.mediaCache.thumbsDir, 't.jpg'), 'x');
  assert.equal((await core.action('cache.clear', {})).removed, 1);

  const seen = [];
  core.on('incoming', (e) => seen.push(e));
  assert.deepEqual(await core.action('notifications.test', {}), { ok: true, shown: true });
  assert.equal(seen[0].kind, 'test');

  await core.action('preferences.anonymous', { enabled: false });
  assert.equal((await core.snapshot()).preferences.allowAnonymousMessages, false);
  await core.action('preferences.anonymous', { enabled: true });
  assert.equal((await core.snapshot()).preferences.allowAnonymousMessages, true);
});

test('calls from anyone ring by default; contacts-only is an opt-in the person turns on', async () => {
  const src = await v2();
  assert.match(src, /callsFromTrustedOnly: false,/);
  assert.match(src, /appState\.callsFromTrustedOnly = savedTrustedCalls === '1';/);
  assert.match(src, /if \(unscheduled && appState\.callsFromTrustedOnly === true\)/);
});
