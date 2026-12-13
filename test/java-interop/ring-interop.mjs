// Call rings (docs/identity.md "Who is calling"): a ring signed by the Node core (desktop, web, agent host) verifies on
// Android (AccountCrypto.verifyRing) and the reverse, with the same message bytes and the same refusals.
import { spawn } from 'node:child_process'; import readline from 'node:readline'; import crypto from 'node:crypto';
const R = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { createAccount, deviceEntry, signDeviceMap } = await import(`${R}/core/account.js`);
const { ringMessage, verifyRing, spkiB64 } = await import(`${R}/core/account-map.js`);
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.Harness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
// Fixed seeds: Ed25519 is deterministic, so Java and Node must produce the very same signature.
const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const seedKey = (label) => crypto.createPrivateKey({ key: Buffer.concat([PKCS8, crypto.createHash('sha256').update(`via-vector-${label}`).digest()]), format: 'der', type: 'pkcs8' });
const spkiOf = (priv) => crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64');
const pk8 = (priv) => priv.export({ type: 'pkcs8', format: 'der' }).toString('base64');
try {
  const now = Date.now();
  const dev = seedKey('ring-carla-device'), devSpki = spkiOf(dev);
  const acc = await createAccount();
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'carla', version: 1, devices: [await deviceEntry({ key: devSpki, name: 'Pixel “Carla”', platform: 'android' })] });
  const entry = { nick: 'carla', person: 'Carla', account: acc.account, accountId: acc.accountId, signed, version: 1, verified: true };
  const callId = `call_${now}`;
  const fields = { callId, calleeNick: 'ana', callerNick: 'carla', ts: now, withVideo: true };
  ok('ringMessage(): Java == Node', (await J('ringMessage', fields)) === ringMessage(fields));
  ok('ringMessage(): Java == Node without video', (await J('ringMessage', { ...fields, withVideo: false })) === ringMessage({ ...fields, withVideo: false }));

  // JS signs (core/service.js signRing), Java verifies.
  const nodeAuth = { v: 1, nick: 'carla', account: spkiB64(acc.account), key: devSpki, alg: 'ed25519', ts: now, sig: crypto.sign(null, Buffer.from(ringMessage(fields)), dev).toString('base64') };
  const jv = (x = {}) => J('verifyRing', { auth: nodeAuth, callId, calleeNick: 'ana', withVideo: true, entry, now, ...x });
  let r = await jv();
  ok('ring signed in JS verifies in Java', r.ok === true && r.nick === 'carla');
  ok('Java: the same ring at another callee does not verify', (await jv({ calleeNick: 'beto' })).reason === 'bad-signature');
  ok('Java: a tampered withVideo does not verify', (await jv({ withVideo: false })).reason === 'bad-signature');
  ok('Java: a stale timestamp does not verify', (await jv({ now: now + 121_000 })).reason === 'stale');
  const other = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'carla', version: 2, devices: [await deviceEntry({ key: spkiOf(seedKey('ring-other')), name: 'Otro' })] });
  ok('Java: a key not in the map does not verify', (await jv({ entry: { ...entry, signed: other } })).reason === 'unknown-key');
  ok('Java: no auth does not verify', (await call('verifyRing', { callId, calleeNick: 'ana', withVideo: true, entry, now })).v?.ok === false);
  const legacy = { nick: 'carla', publicKey: `-----BEGIN PUBLIC KEY-----\n${devSpki}\n-----END PUBLIC KEY-----\n` };
  ok('Java: a legacy single-key entry verifies with that key', (await jv({ auth: { ...nodeAuth, account: undefined }, entry: legacy })).ok === true);

  // Java signs (Android signRing), JS verifies.
  const jAuth = await J('signRing', { privateKey: pk8(dev), account: acc.account, nick: 'carla', callId, calleeNick: 'ana', withVideo: true, ts: now });
  ok('Java auth has the JS shape', jAuth.v === 1 && jAuth.nick === 'carla' && jAuth.account === nodeAuth.account && jAuth.key === devSpki && jAuth.alg === 'ed25519' && jAuth.ts === now);
  ok('Ed25519 is deterministic: Java and JS sign the same bytes the same way', jAuth.sig === nodeAuth.sig);
  r = await verifyRing(jAuth, { callId, calleeNick: 'ana', withVideo: true, entry, now });
  ok('ring signed in Java verifies in JS', r.ok === true && r.nick === 'carla');
  ok('JS: the Java ring at another callee does not verify', (await verifyRing(jAuth, { callId, calleeNick: 'beto', withVideo: true, entry, now })).ok === false);
  ok('JS: the Java ring with withVideo tampered does not verify', (await verifyRing(jAuth, { callId, calleeNick: 'ana', withVideo: false, entry, now })).ok === false);

  // Same verdict on both sides for the ways a ring can be wrong.
  const cases = [
    ['wrong version', { auth: { ...nodeAuth, v: 2 } }],
    ['ts as text', { auth: { ...nodeAuth, ts: String(now) } }],
    ['bad key', { auth: { ...nodeAuth, key: '%%%' } }],
    ['another account claimed', { auth: { ...nodeAuth, account: spkiOf(seedKey('ring-intruder')) } }],
    ['forged map', { entry: { ...entry, signed: { ...signed, map: { ...signed.map, version: 9 } } } }],
    ['map of another @nick', { entry: { ...entry, nick: 'beto' }, auth: { ...nodeAuth, nick: 'beto' } }],
    ['no entry', { entry: null }],
  ];
  // The native label of an unverified ring: marker first, no at-sign of any form, invisible characters gone, short.
  const tricky = ['@alice', '\u00A0@alice', '\u200B@alice', '\uFF20alice', '\uFE6Balice', ' @alice' + ' '.repeat(80) + 'x', '', 'a\u202Eb@c\u0000d', 'x'.repeat(100),
    '\u2066@alice\u2069', '\u2067alice\u2069', '\u2068\u2069', 'al\u2028ice\u2029', '\uFEFF@alice\uFEFF', '\uFEFF',
    'Z' + '\u0301\u0302\u0303\u0304\u0305\u0306\u0307\u0308'.repeat(6) + 'alice', '\u0301\u0301\u0301alice', 'e\u0301\u0302ve\u0301\u200D\u0302\u0303'];
  for (const name of tricky) {
    const label = await J('unverifiedLabel', { name });
    const rest = label.slice('Sin verificar · '.length);
    ok(`unverified label ${JSON.stringify(name).slice(0, 30)} -> ${JSON.stringify(label)}`, label.startsWith('Sin verificar · ') && !/[@\uFF20\uFE6B]/.test(label)
      && !/[\u0000-\u001F\u00A0\u200B-\u200F\u202A-\u202E\u2028\u2029\u2066-\u2069\uFEFF]/.test(label) && !/\p{M}{3}/u.test(label)
      && !/^\p{M}/u.test(rest) && [...rest].length <= 24 && rest.length > 0);
  }
  for (const [name, x] of cases) {
    const a = { auth: nodeAuth, callId, calleeNick: 'ana', withVideo: true, entry, now, ...x };
    const js = await verifyRing(a.auth, a);
    const jr = (await call('verifyRing', a)).v || {};
    ok(`same verdict: ${name} (js=${js.reason || js.ok} java=${jr.reason || jr.ok})`, js.ok === false && jr.ok === false && js.reason === jr.reason);
  }
} catch (e) { ok('exception ' + e.stack, false); }
console.log(`\n${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
java.stdin.end();
