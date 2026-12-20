import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createSystemAuth } from '../core/system-auth.js';
const source = await fs.readFile(new URL('../app/main.js', import.meta.url), 'utf8');
const handlersSource = source.slice(source.indexOf('    const systemAuth ='), source.indexOf("    powerMonitor.on('lock-screen'"));
function fixture({ cancel = false, trusted = true, touchId = true } = {}) {
  const handlers = new Map(), events = [], reasons = [];
  const core = { identity: { private: { totp: 'configured', systemApprovalEnabled: false } }, vault: { save: async () => events.push('saved') }, stepups: new Map(), clearApprovals: () => core.stepups.clear(), audit: () => {}, requireStepup: () => { throw Error('OTP must not be requested to enable Touch ID'); }, issueSystemApproval: () => { events.push('issued'); return { approval: 'native-session' }; } };
  vm.runInNewContext(handlersSource, { createSystemAuth, process: { platform: 'darwin' }, systemPreferences: { canPromptTouchID: () => touchId, promptTouchID: async (reason) => { events.push('prompt'); reasons.push(reason); if (cancel) throw Error('Cancelled'); } }, ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, trustedRenderer: () => { if (!trusted) throw Error('Untrusted'); }, core, systemAuthSuggestionDismissed: false });
  return { core, events, reasons, configure: value => handlers.get('via:system-auth:configure')({}, value), confirm: async reason => JSON.parse(JSON.stringify(await handlers.get('via:system-auth:confirm')({}, reason))) };
}
test('Touch ID activation requires successful native authentication and returns a local session without OTP', async () => {
  const f = fixture(); const result = await f.configure({ enabled: true });
  assert.deepEqual(f.events, ['prompt', 'saved', 'issued']);
  assert.equal(f.core.identity.private.systemApprovalEnabled, true); assert.equal(result.approval, 'native-session');
});
test('Cancellation or an untrusted renderer cannot activate Touch ID or issue approval', async () => {
  for (const options of [{ cancel: true }, { trusted: false }]) {
    const f = fixture(options); await assert.rejects(f.configure({ enabled: true }));
    assert.equal(f.core.identity.private.systemApprovalEnabled, false); assert.ok(!f.events.includes('issued')); assert.ok(!f.events.includes('saved'));
  }
});
test('Disabling biometric approval still requires an authenticated local session', async () => {
  const f = fixture(); await assert.rejects(f.configure({ enabled: false }), /OTP must not/); assert.deepEqual(f.events, []);
});

test('Approval card: Touch ID confirms with the given reason, unlocks nothing; cancel and no Touch ID are not a yes', async () => {
  const f = fixture();
  assert.deepEqual(await f.confirm('aprobar: Crear @infra\u202e\n'), { available: true, confirmed: true });
  assert.deepEqual(f.reasons, ['aprobar: Crear @infra']); // control and bidi characters never reach the system prompt
  assert.deepEqual(f.events, ['prompt']); // no approval session issued, nothing saved
  assert.deepEqual(await fixture({ cancel: true }).confirm('aprobar: x'), { available: true, confirmed: false });
  const none = fixture({ touchId: false });
  assert.deepEqual(await none.confirm('aprobar: x'), { available: false, confirmed: false });
  assert.deepEqual(none.events, []);
  await assert.rejects(fixture({ trusted: false }).confirm('aprobar: x'), /Untrusted/);
});
