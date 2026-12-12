import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const A = 'android/app/src/main/java/app/via/android';
const read = (f) => fs.readFile(path.resolve(A, f), 'utf8');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('MainActivity (exported) forwards only the share payload and checked navigation extras', async () => {
  const src = code(await read('MainActivity.java'));
  assert.doesNotMatch(src, /getExtras\(\)/, 'MainActivity must not copy the caller\'s extras wholesale');
  assert.doesNotMatch(src, /putExtras\(/);
  assert.doesNotMatch(src, /action_accept_call|action_decline_call|action_hangup_call|restore_active_call|incoming_caller|incoming_call_id/);
  for (const k of ['Intent.EXTRA_TEXT', 'Intent.EXTRA_SUBJECT', 'Intent.EXTRA_STREAM', '"screen"', '"chatPeerId"']) assert.ok(src.includes(k), k);
  assert.match(src, /SCREENS\.contains\(screen\)/);
  assert.match(src, /PEER_ID\.matcher\(peer\)\.matches\(\)/);
});

test('WebAppActivity acts on call extras only from CallService\'s own intents', async () => {
  const web = code(await read('WebAppActivity.java'));
  const calls = code(await read('CallService.java'));
  assert.match(calls, /static Intent callIntent\(Context ctx\)/);
  assert.match(calls, /SecureRandom/);
  assert.match(calls, /MessageDigest\.isEqual/);
  // Every activity intent that carries call extras is built by callIntent().
  assert.doesNotMatch(calls, /new Intent\(ctx, WebAppActivity\.class\)\s*;/);
  for (const name of ['fullIntent', 'answerIntent', 'declineIntent']) assert.match(calls, new RegExp(`Intent ${name} = callIntent\\(ctx\\)`));
  assert.match(calls, /Intent open = callIntent\(ctx\);\s*open\.addFlags\([^)]*\);\s*open\.putExtra\("restore_active_call", true\)/);
  // onNewIntent: each call action is gated on the nonce.
  const onNew = web.slice(web.indexOf('protected void onNewIntent'), web.indexOf('private static final String[] CALL_EXTRAS'));
  assert.match(onNew, /boolean ownCall = CallService\.isOwnCallIntent\(intent\)/);
  for (const k of ['action_decline_call', 'action_accept_call', 'action_hangup_call', 'restore_active_call']) {
    assert.match(onNew, new RegExp(`if \\(ownCall && intent\\.getBooleanExtra\\("${k}"`), k);
  }
  // captureIncomingIntent: the incoming-call screen too.
  const cap = web.slice(web.indexOf('private void captureIncomingIntent'));
  const gate = cap.indexOf('CallService.isOwnCallIntent(intent)');
  assert.ok(gate > 0 && gate < cap.indexOf('getStringExtra("incoming_caller")'));
});

test('notification taps open their screen: WebAppActivity hands screen and chat to v2', async () => {
  const web = code(await read('WebAppActivity.java'));
  const v2 = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  assert.match(web, /getStringExtra\("screen"\)/);
  assert.match(web, /window\.__viaOpenScreen && window\.__viaOpenScreen\(/);
  assert.match(v2, /window\.__viaOpenScreen = async \(screen, peerId\) =>/);
  // Every screen the app's notifications name is one MainActivity lets through.
  const main = await read('MainActivity.java');
  const screens = new Set([...main.match(/SCREENS = Set\.of\(([^)]*)\)/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  for (const f of ['ViaService.java', 'Updates.java', 'AgentControl.java', 'Channels.java', 'Product.java', 'RemoteSetup.java', 'ChatReplyReceiver.java']) {
    const src = await read(f);
    for (const m of src.matchAll(/(?:putExtra\("screen",\s*|notifyIncoming\([^;]*?,\s*|notifyPriority\([^;]*?,\s*)"([A-Z][a-z]+)"\)/g)) {
      assert.ok(screens.has(m[1]), `${f}: screen "${m[1]}" is not in MainActivity.SCREENS`);
    }
  }
});
