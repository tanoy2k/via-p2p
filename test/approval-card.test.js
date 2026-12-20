import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const read = (f) => fs.readFile(new URL(`../${f}`, import.meta.url), 'utf8');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('approval card: Aprobar checks identity first and sends nothing when cancelled; Rechazar sends /rechazar', async () => {
  const v2 = await read('renderer/v2/v2.js');
  const handler = v2.slice(v2.indexOf("const apprBtn = t.closest('[data-v2-appr-approve]"), v2.indexOf("// Answering an agent's question"));
  const check = handler.indexOf('confirmOwnerIdentity(');
  const send = handler.indexOf('sendCrewCommand(');
  assert.ok(check > 0 && send > check, 'identity check before sending');
  assert.match(handler, /if \(approve && !\(await confirmOwnerIdentity\([^)]*\)\)\) \{[\s\S]*?return;/);
  assert.match(handler, /`\/\$\{approve \? 'aprobar' : 'rechazar'\} \$\{code\} #\$\{hash\}`/, 'the answer carries the hash of the card shown');
  assert.match(handler, /const hash = await window\.ViaRoomsUi\.approvalHash\(card\)/);
  assert.match(handler, /apprBtn\.disabled\) return;/, 'a disabled Aprobar (text not read yet) does nothing');

  // confirmOwnerIdentity: Android sheet, then Touch ID, then a plain confirmation (browser).
  const fn = v2.slice(v2.indexOf('const identityWaits = new Map();'), v2.indexOf('// Approval cards: Aprobar waits'));
  const run = async (window) => {
    const ctx = { window, Map, String, Promise, Math, Date, Boolean };
    vm.runInNewContext(`${fn}\nwindow.__test = confirmOwnerIdentity;`, ctx);
    return window.__test('aprobar: Crear @infra\u202e');
  };
  const prompts = [];
  assert.equal(await run({ viaDesktop: { systemAuthConfirm: async (r) => { prompts.push(r); return { available: true, confirmed: true }; } } }), true);
  assert.deepEqual(prompts, ['aprobar: Crear @infra'], 'control and bidi characters dropped');
  assert.equal(await run({ viaDesktop: { systemAuthConfirm: async () => ({ available: true, confirmed: false }) }, confirm: () => true }), false, 'cancelled Touch ID is not a yes, and no fallback');
  assert.equal(await run({ viaDesktop: { systemAuthConfirm: async () => { throw new Error('busy'); } }, confirm: () => true }), false);
  assert.equal(await run({ viaDesktop: { systemAuthConfirm: async () => ({ available: false }) }, confirm: () => true }), true, 'no Touch ID: plain confirmation');
  assert.equal(await run({ confirm: () => false }), false, 'browser: the confirmation dialog decides');
  const w = {};
  w.ViaAndroidApp = { canConfirmIdentity: () => true, confirmIdentity: (id, reason) => { prompts.push(reason); setTimeout(() => w.__viaIdentityConfirmed(id, true), 0); } };
  assert.equal(await run(w), true, 'Android: the system fingerprint/PIN sheet');
  const w2 = { confirm: () => true };
  w2.ViaAndroidApp = { canConfirmIdentity: () => true, confirmIdentity: (id) => setTimeout(() => { w2.__viaIdentityConfirmed('other', true); w2.__viaIdentityConfirmed(id, false); }, 0) };
  assert.equal(await run(w2), false, 'Android cancel is a no, and another request id answers nothing');
});

test('Android: approval biometric bridge uses the framework BiometricPrompt behind the bridge token', async () => {
  const web = code(await read('android/app/src/main/java/app/via/android/WebAppActivity.java'));
  const prompt = code(await read('android/app/src/main/java/app/via/android/ApprovalPrompt.java'));
  const gradle = await read('android/app/build.gradle');
  assert.doesNotMatch(gradle, /androidx\.biometric/, 'no new dependency');
  assert.match(prompt, /import android\.hardware\.biometrics\.BiometricPrompt;/);
  assert.match(prompt, /BIOMETRIC_STRONG\s*\|\s*BiometricManager\.Authenticators\.DEVICE_CREDENTIAL/);
  assert.match(prompt, /setDeviceCredentialAllowed\(true\)/, 'API 29: PIN fallback');
  assert.match(prompt, /isDeviceSecure\(\)/);
  for (const m of ['canConfirmIdentity', 'confirmIdentity']) {
    assert.match(web, new RegExp(`public \\w+ ${m}\\(String bt[^)]*\\) \\{\\s*if \\(!bridgeOk\\(bt, "${m}"\\)\\)`), `${m} checks the bridge token`);
  }
  const confirm = web.slice(web.indexOf('public void confirmIdentity('));
  assert.match(confirm.slice(0, 900), /mainFrameIsApp\) webView\.evaluateJavascript/, 'the answer only reaches the app\'s own page');
  assert.match(confirm.slice(0, 900), /org\.json\.JSONObject\.quote\(id\)/);
});
