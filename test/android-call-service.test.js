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
