import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createTotp, totp } from '../core/identity.js';

test('protected action without 2FA triggers setup modal handler and automatically retries to completion', async () => {
  const coreApiSrc = await fs.readFile(path.resolve('renderer/v2/modules/core-api.js'), 'utf8');

  // Simulated local core backend enforcing core/service.js:363 step-up requirement
  let configuredTotp = null;
  let pendingTotp = null;
  let validApproval = null;
  const actionLog = [];

  const mockFetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    const headers = init.headers || {};
    const approval = headers['x-via-approval'] || '';

    if (url === '/api/system-auth/status') {
      return { ok: true, status: 200, json: async () => ({ available: false, enabled: false }) };
    }
    if (url === '/api/action') {
      actionLog.push({ action: body.action, hasApproval: Boolean(approval) });
      if (body.action === 'security.setup') {
        pendingTotp = createTotp();
        return {
          ok: true,
          status: 200,
          json: async () => ({ secret: pendingTotp, qr: 'data:image/png;base64,iVBORw0KGgo=' }),
        };
      }
      if (body.action === 'security.confirm') {
        const expected = totp(pendingTotp, 'TestPC').generate();
        if (String(body.payload?.code || '') !== expected) {
          return { ok: false, status: 400, json: async () => ({ error: 'Código inválido.' }) };
        }
        configuredTotp = pendingTotp;
        pendingTotp = null;
        validApproval = 'appr_totp_verified_123';
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, approval: validApproval, stepupUntil: Date.now() + 300000 }),
        };
      }
      if (body.action === 'pair.start') {
        if (!configuredTotp) {
          return {
            ok: false,
            status: 403,
            json: async () => ({ error: 'Activá el segundo factor en Seguridad para esta operación.' }),
          };
        }
        if (approval !== validApproval) {
          return {
            ok: false,
            status: 403,
            json: async () => ({ error: 'Confirmá esta operación con tu autenticador o biometría.' }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, pairingId: 'pair_ok_1', url: body.payload?.url || '' }),
        };
      }
    }
    return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) };
  };

  const sandbox = {
    window: {},
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    location: { hash: '', pathname: '/v2/', search: '', hostname: '127.0.0.1', origin: 'http://127.0.0.1:4580' },
    sessionStorage: { getItem: () => 'owner_tok_test', setItem: () => {}, removeItem: () => {} },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    history: { replaceState: () => {} },
    fetch: mockFetch,
    URL,
    Date,
    Number,
    Boolean,
    Array,
    Map,
    Set,
    Object,
    String,
    JSON,
    Error,
  };
  vm.createContext(sandbox);
  vm.runInContext(coreApiSrc, sandbox);

  const api = sandbox.window.ViaCoreApi;
  api.setOwnerToken('owner_tok_test');

  let stepUpCalls = 0;
  api.setStepUpHandler(async ({ action, needsSetup }) => {
    stepUpCalls += 1;
    assert.equal(action, 'pair.start');
    assert.equal(needsSetup, true);
    // Simulate user clicking "Activar ahora" -> QR/secret setup -> verifying 6-digit code
    const setup = await api.callCoreAction('security.setup', {}, { noRetry: true });
    assert.ok(setup.secret && setup.qr);
    const code = totp(setup.secret, 'TestPC').generate();
    const confirmed = await api.callCoreAction('security.confirm', { code }, { noRetry: true });
    assert.equal(confirmed.approval, 'appr_totp_verified_123');
    return confirmed;
  });

  // Caller invokes protected action ONCE without 2FA configured
  const result = await api.callCoreAction('pair.start', { url: 'via://pair?code=123456' });

  // Original action completes automatically without caller touching it again
  assert.equal(stepUpCalls, 1);
  assert.deepEqual(result, { ok: true, pairingId: 'pair_ok_1', url: 'via://pair?code=123456' });
  assert.deepEqual(
    actionLog.map(e => e.action),
    ['pair.start', 'security.setup', 'security.confirm', 'pair.start']
  );
  assert.equal(actionLog[0].hasApproval, false);
  assert.equal(actionLog[3].hasApproval, true);
});

test('v2 Desktop and Android both expose 2FA setup UI, Windows Hello/Touch ID support, and auto-retry step-up modal', async () => {
  // Android ships these same files: its build copies renderer/v2 into the APK (android/app/build.gradle).
  const gradle = await fs.readFile(path.resolve('android/app/build.gradle'), 'utf8');
  assert.match(gradle, /dir\('\.\.\/\.\.\/renderer\/v2'\)/, 'android/app/build.gradle must ship renderer/v2');
  for (const base of ['renderer/v2']) {
    const html = await fs.readFile(path.resolve(base, 'index.html'), 'utf8');
    const v2Js = await fs.readFile(path.resolve(base, 'v2.js'), 'utf8');
    const apiJs = await fs.readFile(path.resolve(base, 'modules/core-api.js'), 'utf8');

    assert.match(html, /id="v2-2fa-dialog"/, `${base}/index.html missing v2-2fa-dialog`);
    assert.match(v2Js, /data-v2-action="setup-2fa"/, `${base}/v2.js missing setup-2fa button`);
    assert.match(v2Js, /data-v2-action="toggle-native-auth"/, `${base}/v2.js missing nativeAuth toggle`);
    assert.match(v2Js, /function openSecondFactorModal\(/, `${base}/v2.js missing openSecondFactorModal`);
    assert.match(v2Js, /Activar ahora/, `${base}/v2.js missing Activar ahora button`);
    assert.match(v2Js, /security\.setup/, `${base}/v2.js missing security.setup call`);
    assert.match(v2Js, /security\.confirm/, `${base}/v2.js missing security.confirm call`);
    assert.match(apiJs, /setStepUpHandler/, `${base}/modules/core-api.js missing setStepUpHandler`);
    assert.match(apiJs, /Windows Hello/, `${base}/modules/core-api.js missing Windows Hello label`);
  }
});
