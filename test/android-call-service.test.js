import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

// Incoming calls ring with the app closed (Android 12+ background starts, Android 15+ dataSync limits): static checks
// of the manifest and the Java sources, since no emulator runs here.
const A = 'android/app/src/main/java/app/via/android';
const read = (f) => fs.readFile(path.resolve(A, f), 'utf8');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const manifest = () => fs.readFile(path.resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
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

test('manifest: CallService is a specialUse service with its subtype, and the permissions it needs', async () => {
  const m = await manifest();
  for (const p of ['FOREGROUND_SERVICE_SPECIAL_USE', 'FOREGROUND_SERVICE_DATA_SYNC', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'RECEIVE_BOOT_COMPLETED']) {
    assert.match(m, new RegExp(`<uses-permission android:name="android\\.permission\\.${p}"/>`), p);
  }
  const svc = m.match(/<service android:name="\.CallService"[^>]*>([\s\S]*?)<\/service>/);
  assert.ok(svc, 'CallService declares a property, so it has a body');
  assert.match(svc[0], /android:foregroundServiceType="specialUse\|dataSync\|microphone\|camera"/);
  assert.match(svc[1], /<property android:name="android\.app\.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="[^"]+"\/>/);
});

test('manifest: CallKickJob is a job service', async () => {
  const m = await manifest();
  assert.match(m, /<service android:name="\.CallKickJob" android:permission="android\.permission\.BIND_JOB_SERVICE"/);
});

test('CallService: guarded foreground start, specialUse on Android 14+, and time limits handled', async () => {
  const src = code(await read('CallService.java'));
  const idle = body(src, 'static int idleType()');
  assert.match(idle, /if \(Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.UPSIDE_DOWN_CAKE\)\s*\{\s*return android\.content\.pm\.ServiceInfo\.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;/);
  // Every idle start goes through idleType(): DATA_SYNC is named nowhere else.
  assert.equal(src.split('FOREGROUND_SERVICE_TYPE_DATA_SYNC').length - 1, 1);
  const idleStarts = [...src.matchAll(/startForeground\(this, NOTIF_BG_ID, buildBgNotification\(\), ([^)]*\))\)/g)];
  assert.ok(idleStarts.length >= 2, 'onCreate and backToIdleForeground');
  for (const m of idleStarts) assert.equal(m[1], 'idleType()');

  const onCreate = body(src, 'public void onCreate()');
  const tryAt = onCreate.indexOf('try {');
  const startAt = onCreate.indexOf('startForeground(this, NOTIF_BG_ID');
  const catchAt = onCreate.indexOf('catch (Throwable');
  assert.ok(tryAt >= 0 && tryAt < startAt && startAt < catchAt, 'startForeground in onCreate is inside a try');
  const handler = onCreate.slice(catchAt, onCreate.indexOf('}', catchAt));
  assert.match(handler, /stopSelf\(\);\s*return;/);
  // A refused start opens no socket and builds no client; the instance is published only once foreground.
  for (const after of ['activeServiceInstance = this', 'new OkHttpClient.Builder()', 'connectWs()']) {
    assert.ok(onCreate.indexOf(after) > catchAt, after);
  }
  assert.match(body(src, 'private void connectWs()'), /if \(destroyed \|\| httpClient == null\) return;/);
  assert.match(body(src, 'public int onStartCommand('), /return START_STICKY;/);

  for (const [sig, sdk] of [['public void onTimeout(int startId)', 'UPSIDE_DOWN_CAKE'], ['public void onTimeout(int startId, int fgsType)', 'VANILLA_ICE_CREAM']]) {
    const t = body(src, sig);
    assert.match(src, new RegExp(`@Override\\s*${sig.replace(/[()]/g, '\\$&')}`), sig);
    assert.match(t, new RegExp(`Build\\.VERSION\\.SDK_INT < Build\\.VERSION_CODES\\.${sdk}`), sig);
    assert.match(t, /stopForeground\(STOP_FOREGROUND_REMOVE\);\s*stopSelf\(\);/, sig);
  }
  // The live call keeps its microphone/camera types.
  assert.match(body(src, 'void enterCallForeground()'), /callForegroundTypes\(c\)/);
});

test('CallKickJob and CallStartReceiver start the listener only when a call room is saved', async () => {
  const job = code(await read('CallKickJob.java'));
  assert.match(job, /class CallKickJob extends JobService/);
  assert.match(job, /\.setPeriodic\(INTERVAL\)\.setRequiredNetworkType\(JobInfo\.NETWORK_TYPE_ANY\)\.setPersisted\(true\)/);
  assert.match(job, /INTERVAL = 15L \* 60 \* 1000/);
  const run = body(job, 'public boolean onStartJob(');
  assert.match(run, /CallService\.running\(\)/);
  assert.match(run, /CallService\.loadPersistedRoom\(this\)\.isEmpty\(\)/);
  assert.match(run, /try \{\s*ContextCompat\.startForegroundService\(this, new Intent\(this, CallService\.class\)\);[\s\S]*\} catch \(Throwable/);
  assert.doesNotMatch(job, /AlarmManager|setExact|WorkManager|FirebaseMessaging|TelecomManager/);

  const rcv = code(await read('CallStartReceiver.java'));
  assert.match(rcv, /CallKickJob\.schedule\(ctx\)/);
  const roomAt = rcv.indexOf('CallService.loadPersistedRoom(ctx).isEmpty()');
  assert.ok(roomAt > 0 && roomAt < rcv.indexOf('startForegroundService'), 'room checked before the start');
  assert.match(rcv, /catch \(Throwable t\)/);
});

test('WebAppActivity heals the listener on every start and asks for the battery exemption until it is given', async () => {
  const web = code(await read('WebAppActivity.java'));
  const start = body(web, 'protected void onStart()');
  assert.match(start, /mainHandler\.postDelayed\(startCallListener, \d+L\)/);
  const listener = body(web, 'private final Runnable startCallListener');
  assert.match(listener, /startForegroundService\(this, new Intent\(this, CallService\.class\)\)/);
  assert.match(listener, /CallKickJob\.schedule\(this\)/);

  const ask = body(web, 'private void maybeAskBatteryExemption()');
  assert.match(ask, /batteryUnrestricted\(\)/);
  assert.match(ask, /CallService\.loadPersistedRoom\(this\)\.isEmpty\(\)/);
  assert.match(ask, /BATTERY_PROMPT_COOLDOWN_MS/);
  assert.match(ask, /requestBatteryExemption\(\)/);
  assert.match(body(web, 'boolean batteryUnrestricted()'), /isIgnoringBatteryOptimizations\(getPackageName\(\)\)/);
  const req = body(web, 'void requestBatteryExemption()');
  assert.match(req, /ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri\.parse\("package:" \+ getPackageName\(\)\)/);
  assert.match(req, /catch \(Throwable t\) \{\s*try \{\s*startActivity\(new Intent\(android\.provider\.Settings\.ACTION_APPLICATION_DETAILS_SETTINGS, Uri\.parse/);
  // Asked on every start (after the splash), never from onCreate alone.
  assert.match(start, /mainHandler\.postDelayed\(askBatteryExemption, \d+L\)/);

  assert.match(web, /"battery\.status"\.equals\(action\)/);
  assert.match(web, /"battery\.request"\.equals\(action\)/);
  assert.match(web, /put\("unrestricted", unrestricted\)/);

  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  const line = body(v2, 'function batteryLine()');
  assert.match(line, /if \(!window\.viaAndroidCore\) return '';/);
  assert.match(line, /callCoreAction\?\.\('battery\.status'/);
  for (const t of ['Llamadas con la app cerrada', 'Permitido · Vía puede sonar aunque esté cerrada', 'Restringido por Android · tocá para permitir', 'data-v2-action="battery-request">Permitir<']) assert.ok(line.includes(t), t);
  assert.match(v2, /act === 'battery-request'[\s\S]{0,300}callCoreAction\?\.\('battery\.request'/);
});

test('until Vía may run unrestricted, Android prompts on every foregrounding and the screen keeps a banner', async () => {
  const act = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/WebAppActivity.java'), 'utf8');
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  assert.doesNotMatch(act, /PREF_BATTERY_ASKED|"Ahora no"/, 'no one-time dialog that can be skipped for good');
  assert.match(act, /protected void onStart\(\)[\s\S]{0,600}askBatteryExemption/);
  assert.match(act, /BATTERY_PROMPT_COOLDOWN_MS/);
  assert.match(v2, /function syncBatteryBanner\(\)/);
  assert.doesNotMatch(v2, /v2-battery-banner[^\n]*(close|dismiss)/i);
});

// Calls carry the caller's signed @nick (docs/identity.md): the native ring only forwards it; the WebView verifies.
test('CallService forwards the ring\'s auth, knows its own rings by key (not by name) and honours contacts-only', async () => {
  const src = code(await read('CallService.java'));
  const ws = body(src, 'private void connectWs()');
  assert.match(ws, /JSONObject auth = obj\.optJSONObject\("auth"\);/);
  assert.match(ws, /WebAppActivity\.deliverIncomingFromService\(caller, withVideo, callId, ringAuth\);/);
  // The name-based self-check is gone: a ring of this phone is one signed with this device's key.
  assert.doesNotMatch(src, /ownDeviceName|caller\.equals\(own/);
  assert.match(ws, /if \(ownRing\(authKey\)\) return;/);
  assert.match(body(src, 'private static boolean ownRing('), /PeerTrust\.sameKey\(authKey, mine\)/);
  // Before the screen: "@nick" only for a ring verified offline, the device label otherwise, never a verified mark.
  assert.match(ws, /String label = ownAccount \? caller : !verifiedNick\.isEmpty\(\) \? "@" \+ verifiedNick : unverifiedLabel\(caller\);/);
  assert.match(ws, /showIncomingCallNotificationStatic\(CallService\.this, label, withVideo, callId, caller, ringAuth\);/);
  assert.doesNotMatch(src, /verificad/);
  // The notification hands the raw ring (name + auth) back to the screen when tapped or answered.
  const notif = body(src, 'public static void showIncomingCallNotificationStatic(Context ctx, String title,');
  assert.match(notif, /fullIntent\.putExtra\("incoming_auth", ringAuth\);/);
  assert.match(notif, /answerIntent\.putExtra\("incoming_auth", ringAuth\);/);
  assert.match(notif, /fullIntent\.putExtra\("incoming_caller", ringName\);/);
  // "Solo contactos" mirrored from the screen: only a verified contact (or another device of the account) rings natively.
  assert.match(ws, /if \(contactsOnly\(CallService\.this\) && !ownAccount && !knownContactNick\(verifiedNick\)\) \{/);
  assert.match(body(src, 'private static boolean knownContactNick('), /People\.devicesOf\(svc\.identity\.state, "@" \+ verifiedNick\)/);
  assert.match(body(src, 'static void setContactsOnly('), /putBoolean\(PREF_CONTACTS_ONLY, on\)/);

  const web = code(await read('WebAppActivity.java'));
  assert.match(web, /public static void deliverIncomingFromService\(String caller, boolean withVideo, String callId, String auth\)/);
  const dispatch = body(web, 'private void dispatchIncomingToWebView(');
  assert.match(dispatch, /window\.__viaNativeIncoming\("/);
  assert.match(dispatch, /org\.json\.JSONObject\.quote\(auth == null \? "" : auth\)/);
  assert.match(web, /"incoming_call", "incoming_caller", "incoming_video", "incoming_call_id", "incoming_auth",/);
  assert.match(web, /pendingIncomingAuth = intent\.getStringExtra\("incoming_auth"\);/);
  assert.match(web, /if \("preferences\.calls-contacts-only"\.equals\(action\)\) \{[\s\S]*?CallService\.setContactsOnly\(WebAppActivity\.this, p\.optBoolean\("enabled"\)\);/);
});

// Review of signed rings: the native ring never trusts the raw auth.nick. A ring names someone (label, contacts-only, the live
// call's peer) only when its signature checks offline, against this account's own @nick (Account.verifyRingLocal).
test('Account.verifyRingLocal: the offline half of verifyRing, own @nick by key in the signed map, no network', async () => {
  const acc = code(await read('Account.java'));
  const local = body(acc, 'String verifyRingLocal(JSONObject auth, String callId, boolean withVideo)');
  // No network on the socket thread: no directory read, no HTTP.
  assert.doesNotMatch(local, /directoryUser|ringEntry|ringEntries|call\(|Request|http|relay\(/);
  // The callee is this account's own @nick, never a value from the ring.
  assert.match(local, /String me = AccountCrypto\.cleanNick\(nick\(\)\)/);
  assert.match(local, /AccountCrypto\.verifyRing\(auth, callId, me, withVideo, entry, System\.currentTimeMillis\(\)\)\.optBoolean\("ok"\) \? n : ""/);
  // This account's own @nick: only a key of its verified signed map (by key), never a stored peer that names itself so.
  const own = local.slice(local.indexOf('if (n.equals(me)) {'), local.indexOf('} else {'));
  assert.match(own, /optJSONObject\("accountKey"\)/);
  assert.match(own, /entry = new JSONObject\(\)\.put\("signed", new JSONObject\(signed\.toString\(\)\)\)\.put\("account", account\);/);
  assert.doesNotMatch(own, /peers|nickOf/);
  // Anyone else: a stored contact of that @nick with the signing key.
  assert.match(local, /n\.equals\(People\.nickOf\(p\)\) && PeerTrust\.sameKey\(p\.optString\("publicKey"\), auth\.optString\("key", ""\)\)/);
  // call.ring.verify tries it first, then the directory.
  const verify = body(acc, 'JSONObject verifyRing(JSONObject auth, String callId, boolean withVideo)');
  assert.match(verify, /boolean ok = !verifyRingLocal\(auth, callId, withVideo\)\.isEmpty\(\);/);
  // Directory entries for rings are capped like the desktop core's.
  assert.match(body(acc, 'private JSONObject ringEntry(String n)'), /if \(ringEntries\.size\(\) > 200\)/);
});

test('CallService: a forged auth.nick with contacts-only on does not ring', async () => {
  const src = code(await read('CallService.java'));
  const ws = body(src, 'private void connectWs()');
  // The raw nick is never read: only verifyRingLocal names the caller.
  assert.doesNotMatch(ws, /auth\.optString\("nick"/);
  assert.doesNotMatch(src, /lastRingNick|String nick = auth/);
  assert.match(ws, /String verifiedNick = verifiedRingNick\(auth, callId, withVideo\);/);
  assert.match(body(src, 'private static String verifiedRingNick('), /return account\.verifyRingLocal\(auth, callId, withVideo\);/);
  // Own account: a verified own @nick (by key, in verifyRingLocal), never the nick string itself.
  assert.match(ws, /boolean ownAccount = !verifiedNick\.isEmpty\(\) && verifiedNick\.equals\(ownNick\(\)\);/);
  // knownContactNick no longer accepts this account's own @nick (People.devicesOf never lists '@me').
  const known = body(src, 'private static boolean knownContactNick(');
  assert.doesNotMatch(known, /myNick|ownNick/);
  // The contacts-only gate runs before anything rings, and returns.
  const gate = ws.indexOf('if (contactsOnly(CallService.this) && !ownAccount && !knownContactNick(verifiedNick)) {');
  assert.ok(gate > 0 && gate < ws.indexOf('startNativeRingtone(') && gate < ws.indexOf('showIncomingCallNotificationStatic('), 'gate first');
  assert.match(ws.slice(gate, ws.indexOf('}', gate) + 1), /deliverIncomingFromService\(caller, withVideo, callId, ringAuth\)\);\s*return;/);
});

test('CallService: an unverified ring gets no "@" label', async () => {
  const src = code(await read('CallService.java'));
  const ws = body(src, 'private void connectWs()');
  // "@" is put only on a verified @nick: the label, and the live-call peer key.
  const ats = [...ws.matchAll(/"@" \+ (\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(ats)], ['verifiedNick']);
  assert.match(ws, /String label = ownAccount \? caller : !verifiedNick\.isEmpty\(\) \? "@" \+ verifiedNick : unverifiedLabel\(caller\);/);
  assert.match(ws, /showIncomingCallNotificationStatic\(CallService\.this, label, withVideo, callId, caller, ringAuth\);/);
});

test('CallService: only a ring verified as the live call\'s peer may end it', async () => {
  const src = code(await read('CallService.java'));
  const ws = body(src, 'private void connectWs()');
  // The peer is the verified identity: "@nick", or this account's device by its key; "" when unverified.
  assert.match(ws, /String ringPeer = verifiedNick\.isEmpty\(\) \? "" : ownAccount \? "key:" \+ AccountCrypto\.spkiB64\(authKey\) : "@" \+ verifiedNick;/);
  assert.match(ws, /boolean samePeer = !ringPeer\.isEmpty\(\) && ringPeer\.equals\(livePeer\);/);
  // No name match: callerName is a label anyone can type.
  assert.doesNotMatch(ws, /caller\.equals\(call\.peer\)/);
  // While a call is live, anything but a new call id from that verified peer returns before the hangup.
  const live = ws.indexOf('if (call.active && (!samePeer || callId.isEmpty() || callId.equals(lastRingCallId) || seenRingIds.containsKey(callId))) {');
  const hangup = ws.indexOf('WebAppActivity.runCallControl("hangup");');
  assert.ok(live > 0 && live < hangup, 'checked before the hangup');
  assert.match(ws.slice(live, hangup), /ignored: a call is live"\);\s*return;/);
  assert.match(ws, /lastRingPeer = ringPeer;/);
});

test('WebAppActivity: answering from the notification waits for the verified ring (no fixed delay)', async () => {
  const web = code(await read('WebAppActivity.java'));
  const intent = body(web, 'protected void onNewIntent(Intent intent)');
  assert.doesNotMatch(intent, /postDelayed\([^;]*accept-incoming/);
  assert.match(intent, /dispatchIncomingToWebView\(c, v, id, auth\);\s*acceptWhenReady\(id\);/);
  assert.match(web, /window\.__viaAcceptWhenReady && window\.__viaAcceptWhenReady\("\s*\+ org\.json\.JSONObject\.quote\(id == null \? "" : id\)/);
});

test('an unverified native ring never shows an @-name and says "sin verificar" first; replayed call ids cannot end a live call', async () => {
  const src = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallService.java'), 'utf8');
  const labels = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallLabels.java'), 'utf8');
  assert.match(src, /String label = ownAccount \? caller : !verifiedNick\.isEmpty\(\) \? "@" \+ verifiedNick : unverifiedLabel\(caller\);/);
  assert.match(src, /return CallLabels\.unverified\(callerName\);/);
  assert.match(labels, /UNVERIFIED_PREFIX = "Sin verificar · "/);
  assert.doesNotMatch(labels, /^import android/m, 'pure Java, tested in the interop harness (test/java-interop/ring-interop.mjs)');
  assert.match(src, /seenRingIds\.containsKey\(callId\)/);
  assert.match(src, /if \(!callId\.isEmpty\(\) && !ringPeer\.isEmpty\(\)\) seenRingIds\.put\(callId, Boolean\.TRUE\);/);
});

test('a re-ring pulse of the call already ringing never restarts the tone or the notification (no isPlaying check)', async () => {
  const src = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallService.java'), 'utf8');
  assert.doesNotMatch(src, /activeRingtone\.isPlaying\(\)/, 'isPlaying() reports false while ringing on some phones');
  assert.match(src, /callId\.equals\(activeCallId\) && \(activeRingtone != null \|\| activeVibrator != null\)\) \{\s*return false;/);
  assert.match(src, /pulse = CallLifecycle\.ringPulse\(callId, ringingCallId, activeCallId,\s*mainHandler\.hasCallbacks\(ringTimeout\), answeredIdLocked\(\)\);/);
  const life = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallLifecycle.java'), 'utf8');
  assert.match(life, /if \(!id\.isEmpty\(\) && id\.equals\(s\(ringingCallId\)\) && id\.equals\(s\(activeCallId\)\) && timerArmed\) return RING_REPEAT;/);
  const pulse = src.indexOf('if (CallLifecycle.RING_REPEAT.equals(pulse)) {'), start = src.indexOf('startNativeRingtone(CallService.this, callId);');
  assert.ok(pulse > 0 && pulse < start, 'a repeat returns before the tone and the notification are started again');
});

test('the screen ring never re-posts a raw name over the native ring, and an unchecked name is marked', async () => {
  const web = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/WebAppActivity.java'), 'utf8');
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  const svc = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallService.java'), 'utf8');
  assert.match(svc, /public static synchronized boolean startNativeRingtone/);
  assert.match(web, /boolean started = CallService\.startNativeRingtone\(WebAppActivity\.this, callId\);\s*if \(started && !CallService\.activityInForeground\)/);
  assert.match(web, /verified \? label : CallLabels\.unverified\(label\)/);
  assert.match(v2, /ringIncoming\?\.\(label, withVideo, resolvedId, Boolean\(own \|\| contact \|\| caller\.verified\)\)/);
  assert.match(svc, /CallLifecycle\.ringPulse\(callId, ringingCallId, activeCallId,\s*mainHandler\.hasCallbacks\(ringTimeout\)/);
});

test('the call notification survives the screen taking over the ring, and comes back if it went missing', async () => {
  const svc = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/CallService.java'), 'utf8');
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  assert.match(svc, /if \(!activityInForeground && !callNotificationShown\(CallService\.this\)\) \{\s*showIncomingCallNotificationStatic\(CallService\.this, label, withVideo, callId, caller, ringAuth\);/);
  assert.match(v2, /if \(kind === 'incoming' && window\.ViaAndroidApp\?\.startRingtone\) \{ clearInterval\(ringAudioTimer\); ringAudioTimer = null; \}\s*else stopCallRingtone\(\);/);
});

test('"Contestar" on the notification answers even when the page was not ready yet, and only the call it was tapped for', async () => {
  const web = await fs.readFile(path.resolve('android/app/src/main/java/app/via/android/WebAppActivity.java'), 'utf8');
  assert.doesNotMatch(web, /pendingIncomingAccept/, 'no bare flag that another ring could take');
  assert.match(web, /intent\.removeExtra\("action_accept_call"\);\s*if \(pendingIncomingCallId != null && !pendingIncomingCallId\.isEmpty\(\)\) pendingAcceptCallId = pendingIncomingCallId;/);
  assert.match(web, /\} else if \(c != null && id != null && !id\.isEmpty\(\)\) \{[\s\S]{0,400}pendingAcceptCallId = id;/);
  assert.match(web, /dispatchIncomingToWebView\(c, v, id, auth\);\s*if \(acceptId != null && acceptId\.equals\(id\)\) acceptWhenReady\(id\);/);
  assert.match(web, /if \(webView == null \|\| !pageLoaded\) \{[\s\S]{0,200}if \(pendingAcceptCallId != null && !pendingAcceptCallId\.equals\(callId\)\) return;/, 'a second ring during the load never replaces the answered one');
  assert.match(web, /if \(id\.isEmpty\(\) \|\| id\.equals\(act\.pendingIncomingCallId\)\) act\.pendingIncomingCaller = null;\s*if \(id\.isEmpty\(\) \|\| id\.equals\(act\.pendingAcceptCallId\)\) act\.pendingAcceptCallId = null;/, 'a hangup of that call clears the pending answer');
  assert.match(web, /removeExtra\("action_decline_call"\);\s*pendingAcceptCallId = null;/);
});
