import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { handleLocalRequest } from '../core/local-http.js';

test('renderer/v2 files enforce CSP hygiene, modern dialog/popover accessibility, and oklab mixing', async () => {
  const v2Dir = path.resolve('renderer', 'v2');
  const [html, css, js] = await Promise.all([
    fs.readFile(path.join(v2Dir, 'index.html'), 'utf8'),
    fs.readFile(path.join(v2Dir, 'v2.css'), 'utf8'),
    fs.readFile(path.join(v2Dir, 'v2.js'), 'utf8'),
  ]);

  assert.doesNotMatch(html, /https?:\/\//i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /<style\b/i);
  assert.doesNotMatch(html, /role=["']dialog["']|aria-modal=/i);
  assert.doesNotMatch(html, /aria-haspopup=|role=["']menu["']/i);
  assert.match(html, /popover="auto"/);
  assert.match(html, /<dialog\b[^>]*aria-labelledby=/);

  assert.doesNotMatch(css, /color-mix\(\s*in\s+oklch\b/i);
  assert.match(css, /dialog:modal\s*\{[\s\S]*overscroll-behavior:\s*contain/i);
  assert.match(css, /::backdrop\s*\{[\s\S]*overflow:\s*hidden[\s\S]*overscroll-behavior:\s*contain/i);
  assert.match(css, /\[popover\][^:{]*:is\(:popover-open,\s*\.\\:popover-open\)/i);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/i);

  assert.match(js, /closedBy['"]\s*in\s+HTMLDialogElement\.prototype/);
  assert.match(js, /returnValue\s*=\s*''/);
});

test('handleLocalRequest serves /v2, /v2/, /v2/v2.css, and /v2/v2.js under strict CSP and sends / to /v2/', async () => {
  const rendererDir = path.resolve('renderer');
  let port = 0;
  const fakeCore = {
    directory: path.resolve('.nonexistent-test-dir'),
    get origin() { return `http://127.0.0.1:${port}`; },
    get localPort() { return port; },
    ownerToken: 'test-token-123',
    state: { agents: [] },
    sharePreparations: new Map(),
    webLoginChallenges: new Map(),
  };

  const server = http.createServer((req, res) => {
    void handleLocalRequest(fakeCore, req, res, { rendererDir }).catch(err => {
      res.writeHead(err?.status || 500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: err?.message || 'Error' }));
    });
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
  try {
    for (const [route, expectedType] of [
      ['/v2', 'text/html'],
      ['/v2/', 'text/html'],
      ['/v2/v2.css', 'text/css'],
      ['/v2/v2.js', 'text/javascript'],
      ['/v2/modules/core-api.js', 'text/javascript'],
      ['/v2/modules/agents-ui.js', 'text/javascript'],
    ]) {
      const res = await fetch(`http://127.0.0.1:${port}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      assert.ok((res.headers.get('content-type') || '').includes(expectedType), `Content-type for ${route}`);
      assert.match(res.headers.get('content-security-policy') || '', /script-src 'self'/);
      const body = await res.text();
      assert.ok(body.length > 50);
    }
    for (const [route, location] of [['/', '/v2/'], ['/?x=1', '/v2/?x=1'], ['/index.html', '/v2/']]) {
      const res = await fetch(`http://127.0.0.1:${port}${route}`, { redirect: 'manual' });
      assert.equal(res.status, 302, `Expected a redirect for ${route}`);
      assert.equal(res.headers.get('location'), location);
    }
    const rtc = await fetch(`http://127.0.0.1:${port}/webrtc-p2p.js`);
    assert.equal(rtc.status, 200);
    assert.ok((rtc.headers.get('content-type') || '').includes('text/javascript'));
    for (const gone of ['/app.js', '/style.css', '/modules/webrtc-p2p.js', '/fonts/dm-sans-latin-wght-normal.woff2']) {
      const res = await fetch(`http://127.0.0.1:${port}${gone}`);
      assert.equal(res.status, 404, `Expected 404 for ${gone}`);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
