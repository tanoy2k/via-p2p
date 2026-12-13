import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

// The call lifecycle (Phase 0): a phone ended a live call by itself ~50 s after it was answered from the notification.
// A call answered here is never rung again by a late pulse, every native hangup names its call, a late reject never
// ends an answered call, and every end is logged with its reason. The pure rules live in CallLifecycle.java, run in the
// interop harness (test/java-interop/call-interop.mjs); these are the source contracts around them.
const A = 'android/app/src/main/java/app/via/android';
const read = (f) => fs.readFile(path.resolve(A, f), 'utf8');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const v2src = () => fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
const body = (src, signature) => {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, signature);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`unbalanced ${signature}`);
};
const REASONS = ['watchdog', 'ice-lost', 'native-ring-timeout', 'remote-hangup', 'remote-cancel', 'remote-reject', 'local-hangup', 'local-decline', 'other'];

test('CallLifecycle is pure Java, run by the interop harness', async () => {
  const life = await read('CallLifecycle.java');
  assert.doesNotMatch(life, /^import android/m);
  const sh = await fs.readFile(path.resolve('scripts/java-interop.sh'), 'utf8');
  assert.match(sh, /\$A\/CallLifecycle\.java/);
  assert.match(sh, /for m in [^;]*\bcall-interop\b/);
  const harness = await fs.readFile(path.resolve('test/java-interop/src/app/via/android/Harness.java'), 'utf8');
  for (const cmd of ['ringPulse', 'signalEffect', 'ringTimeout', 'endLine', 'answeredId']) assert.match(harness, new RegExp(`case "${cmd}":`), cmd);
});

test('1. a local answer cancels the native ring timeout and marks the call answered (every accept path)', async () => {
  const svc = code(await read('CallService.java'));
  const mark = body(svc, 'public static void markAnswered(Context ctx, String callId)');
  assert.match(mark, /answeredPendingCallId = id; answeredPendingAt = System\.currentTimeMillis\(\);/);
  assert.match(mark, /svc\.mainHandler\.removeCallbacks\(svc\.ringTimeout\);/);
  assert.match(mark, /stopNativeRingtone\(ctx\);/);
  // A pulse of the answered call returns before the tone, the 50 s timer and the notification.
  const ws = body(svc, 'private void connectWs()');
  const answered = ws.indexOf('if (CallLifecycle.RING_ANSWERED.equals(pulse)) {');
  assert.ok(answered > 0, 'answered pulse branch');
  const branch = ws.slice(answered, ws.indexOf('}', answered) + 1);
  assert.match(branch, /return;\s*\}$/);
  assert.doesNotMatch(branch, /startNativeRingtone|postDelayed\(ringTimeout|showIncomingCallNotificationStatic/);
  for (const later of ['startNativeRingtone(CallService.this, callId);', 'mainHandler.postDelayed(ringTimeout, RING_IN_MS);']) {
    assert.ok(ws.indexOf(later) > answered, later);
  }
  // The timeout itself never fires on an answered call, and the mark is cleared when the call ends.
  const timeout = svc.slice(svc.indexOf('private final Runnable ringTimeout'), svc.indexOf('private long reconnectDelayMs'));
  assert.match(timeout, /CallLifecycle\.ringTimeoutStops\(id, activeCallId, answered\)/);
  assert.match(timeout, /CallLifecycle\.ringTimeoutTellsScreen\(id, activeCallId, answered, call\.active\)/);
  assert.match(body(svc, 'private static void resetCall()'), /if \(call\.active\) \{[^}]*answeredPendingCallId = ""; answeredPendingAt = 0L; \}/);

  const web = code(await read('WebAppActivity.java'));
  // Notification "Contestar" with the app open, and on a cold start.
  const intent = body(web, 'protected void onNewIntent(Intent intent)');
  const accept = intent.slice(intent.indexOf('getBooleanExtra("action_accept_call", false)'));
  assert.match(accept, /String id = intent\.getStringExtra\("incoming_call_id"\);\s*CallService\.markAnswered\(this, id\);/);
  assert.match(body(web, 'private void captureIncomingIntent(Intent intent)'), /pendingAcceptCallId = pendingIncomingCallId;\s*CallService\.markAnswered\(this, pendingIncomingCallId\);/);
  // The screen's own answer: a token-checked bridge call.
  const bridge = body(web, 'public void answeringCall(String bt, String callId)');
  assert.match(bridge, /if \(!bridgeOk\(bt, "answeringCall"\)\) return;/);
  assert.match(bridge, /CallService\.markAnswered\(WebAppActivity\.this, callId\)/);
  assert.match(web, /@JavascriptInterface\s*public void answeringCall\(/);

  const v2 = await v2src();
  const acc = v2.slice(v2.indexOf("if (callCmd === 'accept-incoming') {"), v2.indexOf("} else if (callCmd === 'quick-reply-toggle')"));
  assert.ok(acc.indexOf('window.ViaAndroidApp?.answeringCall?.(inc.callId)') > 0 && acc.indexOf('window.ViaAndroidApp?.answeringCall?.(inc.callId)') < acc.indexOf('hideIncomingCallAlert();'), 'screen accept tells Android first');
  const hook = v2.slice(v2.indexOf('window.__viaAcceptWhenReady = (callId) => {'), v2.indexOf('// msg: the ring as it arrived'));
  assert.match(hook, /if \(id\) \{ try \{ window\.ViaAndroidApp\?\.answeringCall\?\.\(id\); \} catch \{\} \}/);
});

test('2. every native hangup names its call; another call id never ends the live call', async () => {
  const web = code(await read('WebAppActivity.java'));
  const svc = code(await read('CallService.java'));
  assert.match(web, /public static void deliverHangupFromService\(String callId, String reason\)/);
  assert.match(body(web, 'static String nativeHangupJs(String callId, String reason)'), /window\.__viaNativeHangup\("\s*\+ org\.json\.JSONObject\.quote\(callId == null \? "" : callId\) \+ ","\s*\+ org\.json\.JSONObject\.quote\(CallLifecycle\.reason\(reason\)\) \+ "\);"/);
  // No id-less, reason-less native hangup is left anywhere.
  for (const src of [web, svc]) assert.doesNotMatch(src, /__viaNativeHangup\(\)/);
  // Only this person's own controls send an empty id, as a local hang-up.
  assert.match(web, /window\.__viaNativeHangup\('','local-hangup'\)/);
  assert.match(body(web, 'protected void onNewIntent(Intent intent)'), /nativeHangupJs\("", "local-hangup"\)/);
  // Every service hangup goes with its id and reason.
  const calls = [...svc.matchAll(/WebAppActivity\.deliverHangupFromService\(([^;]*)\);/g)].map((m) => m[1]);
  assert.deepEqual(calls, ['id, "native-ring-timeout"', 'callId, fx.reason', 'callId, fx.reason']);
  // The signal path decides with CallLifecycle.signal: an empty activeCallId no longer "stops the ring" for everything.
  const ws = body(svc, 'private void connectWs()');
  assert.match(ws, /fx = CallLifecycle\.signal\(type, callId, activeCallId, call\.active, liveCallIdLocked\(\),/);
  assert.doesNotMatch(svc, /activeCallId\.isEmpty\(\) \|\| callId\.equals\(activeCallId\)/);
  assert.doesNotMatch(svc, /anyId \|\| liveId\.isEmpty\(\) \|\| callId\.equals\(liveId\)/);
});

// Runs v2.js's __viaNativeHangup and handleCallSignalMessage against a stub call state.
async function v2Sandbox(state) {
  const v2 = await v2src();
  const reasons = v2.slice(v2.indexOf('const CALL_END_REASONS'), v2.indexOf('function logCallEnd('));
  const hangup = v2.slice(v2.indexOf('window.__viaNativeHangup = (callId, reason) => {'), v2.indexOf('window.__viaNativeRestore'));
  const handle = body(v2, 'function handleCallSignalMessage(msg)');
  const log = [], sent = [];
  const ctx = {
    window: {}, callState: { active: true, callId: 'call_A', phase: 'connected', isCaller: false, incoming: null, ...state },
    log, sent, verifyingRings: new Set(),
  };
  ctx.logCallEnd = (why, id) => log.push(`${why} ${id}`);
  ctx.stopCallSession = () => { ctx.callState.active = false; ctx.callState.callId = ''; };
  ctx.closeDialog = () => {}; ctx.showToast = () => {}; ctx.sendCallSignal = (m) => sent.push(m);
  ctx.enterConnectedCallState = () => {}; ctx.startRtcOffer = () => {}; ctx.hideIncomingCallAlert = () => {}; ctx.endIncomingCall = () => {};
  ctx.showIncomingCallAlert = async () => {}; ctx.handleRtcOffer = () => {}; ctx.handleRtcAnswer = () => {}; ctx.handleRtcIce = () => {};
  vm.createContext(ctx);
  vm.runInContext(`${reasons}\n${hangup}\n${handle}\nthis.handle = handleCallSignalMessage;`, ctx);
  return ctx;
}

test('2. v2.js: a native hangup ends only the call it names', async () => {
  let s = await v2Sandbox();
  s.window.__viaNativeHangup('call_B', 'remote-hangup');
  assert.equal(s.callState.active, true, 'another call id is ignored');
  s.window.__viaNativeHangup('', 'remote-cancel');
  assert.equal(s.callState.active, true, 'no id while live is ignored');
  s.window.__viaNativeHangup();
  assert.equal(s.callState.active, true, 'an older app\'s id-less hangup is ignored while live');
  s.window.__viaNativeHangup('call_A', 'native-ring-timeout');
  assert.equal(s.callState.active, true, 'a ring timeout never ends a started call');
  s.window.__viaNativeHangup('call_A', 'remote-hangup');
  assert.equal(s.callState.active, false);
  assert.deepEqual(s.log, ['remote-hangup call_A']);
  assert.deepEqual(JSON.parse(JSON.stringify(s.sent)), [{ type: 'hangup', callId: 'call_A' }]);
  // A connecting call is matched by its id too.
  s = await v2Sandbox({ phase: 'connecting' });
  s.window.__viaNativeHangup('call_A', 'remote-cancel');
  assert.equal(s.callState.active, false);
  assert.deepEqual(JSON.parse(JSON.stringify(s.sent)), [{ type: 'cancel', callId: 'call_A' }]);
  // This person's own hang-up from the notification needs no id.
  s = await v2Sandbox();
  s.window.__viaNativeHangup('', 'local-hangup');
  assert.equal(s.callState.active, false);
  assert.deepEqual(s.log, ['local-hangup call_A']);
});

test('3. v2.js: a late reject never ends an answered call; it ends only my own call still ringing at the other side', async () => {
  for (const phase of ['connecting', 'connected']) {
    const s = await v2Sandbox({ phase, isCaller: false });
    s.handle({ type: 'reject', callId: 'call_A' });
    assert.equal(s.callState.active, true, `answered, ${phase}`);
  }
  let s = await v2Sandbox({ phase: 'ringing', isCaller: true });
  s.handle({ type: 'reject', callId: 'call_B' });
  assert.equal(s.callState.active, true, 'another call id');
  s.handle({ type: 'reject' });
  assert.equal(s.callState.active, true, 'no call id');
  s.handle({ type: 'reject', callId: 'call_A' });
  assert.equal(s.callState.active, false);
  assert.deepEqual(s.log, ['remote-reject call_A']);
  s = await v2Sandbox({ phase: 'connected', isCaller: true });
  s.handle({ type: 'reject', callId: 'call_A' });
  assert.equal(s.callState.active, true, 'connected');
  // Natively: CallLifecycle.signal ignores a reject of an answered call (interop harness), and the screen too.
  const life = await read('CallLifecycle.java');
  assert.match(life, /if \("reject"\.equals\(t\) && isAnswered\) return e;/);
  assert.match(life, /e\.endsLive = sameCall && \(!"reject"\.equals\(t\) \|\| \(outgoing && !connected\)\);/);
});

test('4. every call end logs one content-free line with its reason, natively and in the screen', async () => {
  const life = await read('CallLifecycle.java');
  const javaReasons = life.match(/END_REASONS = \{([^}]*)\}/)[1].match(/"([^"]+)"/g).map((x) => x.slice(1, -1));
  assert.deepEqual(javaReasons, REASONS);
  const svc = code(await read('CallService.java'));
  assert.match(body(svc, 'static void logCallEnd(String reason, String callId)'), /Log\.i\(TAG, CallLifecycle\.endLine\(reason, callId\)\);/);
  const ws = body(svc, 'private void connectWs()');
  assert.match(ws, /logCallEnd\(fx\.reason, callId\);\s*setActiveCallNotification/);
  assert.match(ws, /logCallEnd\(fx\.reason, callId\);\s*WebAppActivity\.deliverHangupFromService\(callId, fx\.reason\);/);
  assert.match(svc, /logCallEnd\("native-ring-timeout", id\);\s*WebAppActivity\.deliverHangupFromService\(id, "native-ring-timeout"\);/);
  assert.match(body(svc, 'public int onStartCommand('), /logCallEnd\("local-hangup", liveCallId\(\)\);\s*WebAppActivity\.runCallControl\("hangup"\);/);
  const web = code(await read('WebAppActivity.java'));
  assert.match(web, /CallService\.logCallEnd\("local-hangup", CallService\.liveCallId\(\)\);/);

  const v2 = await v2src();
  const jsReasons = [...v2.match(/const CALL_END_REASONS = new Set\(\[([^\]]*)\]\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(jsReasons, REASONS);
  const logFn = body(v2, 'function logCallEnd(reason, callId)');
  assert.match(logFn, /console\.info\(`Call end: \$\{why\} \$\{id\}`\)/);
  assert.match(logFn, /replace\(\/\[\^A-Za-z0-9_-\]\/g, ''\)\.slice\(0, 64\)/);
  assert.match(logFn, /viaDiag\?\.track\?\.\('call', 'call_end', \{ code: why \}\)/);
  // Each ending in the screen logs its reason just before it tears the call down.
  const before = (marker, reason) => {
    const at = v2.indexOf(marker);
    assert.ok(at > 0, marker);
    const slice = v2.slice(Math.max(0, at - 400), at);
    assert.ok(slice.includes(`logCallEnd('${reason}'`) || slice.includes('logCallEnd(why'), `${reason} before ${marker}`);
  };
  const watch = body(v2, 'async function viaCallWatch()');
  assert.match(watch, /logCallEnd\('watchdog', id\);\s*stopCallSession\(\);/);
  const ice = v2.slice(v2.indexOf('callState.lostTimer = setTimeout(() => {'), v2.indexOf('}, 12000);'));
  assert.match(ice, /logCallEnd\('ice-lost', id\);\s*stopCallSession\(\);/);
  const handle = body(v2, 'function handleCallSignalMessage(msg)');
  assert.match(handle, /logCallEnd\(msg\.type === 'hangup' \? 'remote-hangup' : 'remote-cancel', callState\.callId\);\s*stopCallSession\(\);/);
  assert.match(handle, /logCallEnd\('remote-reject', callState\.callId\);\s*stopCallSession\(\);/);
  assert.match(v2, /if \(callState\.active\) logCallEnd\('local-hangup', prevId\);\s*stopCallSession\(\);/);
  assert.match(v2, /logCallEnd\(why, prevId\);\s*stopCallSession\(\);/);
  before("showToast('No contestó');", 'other');
  // Content-free: the logged values are the reason and the call id, never a name or SDP.
  assert.doesNotMatch(logFn, /peerName|callerName|sdp|label/i);
});

test('a ring without a call id never rings natively, and every log line sanitizes the remote id', async () => {
  const src = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallService.java'), 'utf8');
  assert.match(src, /if \("ring"\.equals\(type\)\) \{[\s\S]{0,300}if \(callId\.isEmpty\(\)\) \{ Log\.i\(TAG, "Ring without a call id: ignored"\); return; \}/);
  assert.doesNotMatch(src, /"(Ring|Incoming call) " \+ (callId|id) \+/, 'no raw remote id in a log line');
  const web = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/WebAppActivity.java'), 'utf8');
  assert.match(web, /logCallEnd\("local-decline"/);
});
