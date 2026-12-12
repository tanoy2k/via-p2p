import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const read = (f) => fs.readFile(path.resolve(f), 'utf8');

test('no owner action runs a peer-supplied installer or writes UI files the local server would serve', async () => {
  const actions = await read('core/owner-actions.js');
  const http = await read('core/local-http.js');
  const service = await read('core/service.js');
  const peer = await read('core/peer-routes.js');
  assert.doesNotMatch(actions, /'update\.install\.windows'|'bundle\.sync'|cmd\.exe|spawn\(tempPath/);
  assert.doesNotMatch(http, /'runtime', 'renderer'/, 'the local server serves only the bundled renderer');
  assert.doesNotMatch(service, /availableUpdate|downloadPeerUpdate/);
  assert.doesNotMatch(peer, /\/peer\/updates\/windows/);
});

test('the HITL ledger has no HTTP writer: /api/hitl/record and /api/hitl/verify are gone', async () => {
  const http = await read('core/local-http.js');
  assert.doesNotMatch(http, /\/api\/hitl\/record|\/api\/hitl\/verify/);
  assert.match(http, /\/api\/hitl\/ledger/);
});

test('the public-channel record route is gone from the relay and the Pages worker (no client used it)', async () => {
  const { loadRelay } = await import('./helpers/relay-worker.js');
  const { call } = await loadRelay();
  for (const [method, body] of [['GET', undefined], ['POST', { id: 'general', ownerPublicKey: 'x', remove: true }]]) {
    assert.equal((await call('/v1/web/public-channel?id=general', { method, body })).status, 404, method);
  }
  const pages = await read('scripts/build-pages.mjs');
  assert.doesNotMatch(pages, /\/api\/public-channel/);
});

test('no code is loaded from a CDN into the app origin: background blur (MediaPipe) is gone and the CSP says so', async () => {
  const v2 = await read('renderer/v2/v2.js');
  const html = await read('renderer/v2/index.html');
  const http = await read('core/local-http.js');
  assert.doesNotMatch(v2, /cdn\.jsdelivr\.net|mediapipe|storage\.googleapis\.com|Segmenter|blurOn/i);
  assert.doesNotMatch(html, /blur-toggle|toggle-blur|fx-canvas/);
  const csp = http.slice(http.indexOf("script-src 'self'"), http.indexOf("frame-ancestors 'none'\");"));
  assert.doesNotMatch(csp, /jsdelivr|googleapis|wasm-unsafe-eval/);
});

test('new agents start as readers, and npm run web -- --live opens the Vía profile', async () => {
  const agents = await read('renderer/v2/modules/agents-ui.js');
  assert.match(agents, /<option value="reader" selected>/);
  assert.doesNotMatch(agents, /<option value="operator" selected>/);
  assert.match(await read('renderer/v2/v2.js'), /fd\.get\('role'\) \|\| 'reader'/);
  const web = await read('scripts/start-web.mjs');
  assert.doesNotMatch(web, /ViaLab/);
  assert.match(web, /path\.join\(appData, 'Via', 'data'\)/);
});

test('the app and the landing no longer advertise background blur', async () => {
  const files = ['renderer/landing/index.html', 'renderer/landing/landing.js', 'renderer/v2/modules/core-api.js'];
  for (const f of files) {
    const text = await read(f);
    assert.doesNotMatch(text, /blur ia|ai blur|background blur|difuminad|desenfoque de fondo|segmentaci[oó]n de fondo/i, f);
  }
});
