import { spawn } from 'node:child_process'; import readline from 'node:readline'; import crypto from 'node:crypto';
const R = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { createAccount, wrapAccountKey, unwrapAccountKey, deviceEntry, signDeviceMap, signClaim, signMigration, normalizePhrase } = await import(`${R}/core/account.js`);
const { verifyDeviceMap, verifySig, canonical, keyId, claimMessage } = await import(`${R}/core/account-map.js`);
const { claimAccount, legacyPublish, recoveryFor, totpCode, deviceSignedBy } = await import(`${R}/infra/relay/directory.js`);
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.Harness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
const TOTP = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const memStore = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); } }; };
const ed = () => crypto.generateKeyPairSync('ed25519');
const pem = (k) => k.export({ type: 'spki', format: 'pem' });
const pk8 = (k) => k.export({ type: 'pkcs8', format: 'der' }).toString('base64');
try {
  // ---- canonical JSON / phrase normalization
  const tricky = { z: 1, a: 'á "q" \\ </script>   \u0007 \t 😀', B: [true, null, 0, -5, 1733800000000, { y: 'x', b: [] }], 'ñ': {}, 'é': 'e' };
  ok('canonical(): Java == Node on unicode/escapes/numbers/order', (await J('canonical', { value: tricky })) === canonical(tricky));
  for (const p of ['  Mate con  Bizcochos ', 'ＭＡＴＥ　ｃｏｎ bizcochos', 'ﬁesta\tDE\nla  PLAYA', 'ΣΟΦΟΣ καλός']) ok(`normalizePhrase(${JSON.stringify(p)}) Java == Node`, (await J('normalize', { phrase: p })) === normalizePhrase(p));

  // ---- (a) device maps
  const jAcc = await J('account');
  ok('Java account: accountId = sha256(SPKI) as Node computes it', jAcc.accountId === await keyId(jAcc.account));
  ok('Java PKCS#8 imports in Node and matches the account key', crypto.createPublicKey(crypto.createPrivateKey({ key: Buffer.from(jAcc.privateKey, 'base64'), format: 'der', type: 'pkcs8' })).export({ type: 'spki', format: 'der' }).toString('base64') === jAcc.account);
  const androidDev = ed();
  const p256 = await crypto.webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const p256spki = Buffer.from(await crypto.webcrypto.subtle.exportKey('spki', p256.publicKey)).toString('base64');
  const jDevA = await J('device', { key: pem(androidDev.publicKey), alg: 'ed25519', name: '  Pixel 8 Pro “Ana” ', platform: 'android', protection: 'software', addedAt: 1733800000123 });
  const nDevA = await deviceEntry({ key: pem(androidDev.publicKey), alg: 'ed25519', name: '  Pixel 8 Pro “Ana” ', platform: 'android', protection: 'software', addedAt: 1733800000123 });
  ok('deviceEntry(): Java == Node', canonical(jDevA) === canonical(nDevA));
  const jDevB = await J('device', { key: p256spki, alg: 'p256', name: 'MacBook Pro ✨', platform: 'darwin', protection: 'hardware', addedAt: 1 });
  const jSigned = await J('signMap', { privateKey: jAcc.privateKey, account: jAcc.account, nick: 'ana', version: 3, devices: [jDevA, jDevB], issuedAt: 1733800000999 });
  let r = await verifyDeviceMap(jSigned, { nick: 'ana', account: jAcc.account });
  ok('map signed in Java verifies in Node verifyDeviceMap', r.ok && r.accountId === jAcc.accountId);
  const tamper = structuredClone(jSigned); tamper.map.devices[0].name = 'Otro';
  ok('tampered Java map rejected by Node', /Firma/.test((await verifyDeviceMap(tamper)).error || ''));
  const nAcc = await createAccount();
  const nSigned = await signDeviceMap({ privateKey: nAcc.privateKey, account: nAcc.account, nick: 'ana', version: 7, devices: [nDevA, await deviceEntry({ key: p256spki, alg: 'p256', name: 'Win “TPM” é', platform: 'win32', protection: 'hardware' })] });
  r = await J('verifyMap', { signed: nSigned, nick: 'ana', account: nAcc.account, minVersion: 7 });
  ok('map signed in Node verifies in Java', r.ok === true && r.accountId === nAcc.accountId);
  const nTamper = structuredClone(nSigned); nTamper.map.version = 8;
  ok('tampered Node map rejected by Java', /Firma/.test((await J('verifyMap', { signed: nTamper })).error || ''));
  ok('Java enforces nick / account / rollback / id checks like Node', /otro @apodo/.test((await J('verifyMap', { signed: nSigned, nick: 'otro' })).error)
    && /otra cuenta/.test((await J('verifyMap', { signed: nSigned, account: jAcc.account })).error)
    && /más viejo/.test((await J('verifyMap', { signed: nSigned, minVersion: 8 })).error)
    && /id de un equipo/.test((await J('verifyMap', { signed: (() => { const x = structuredClone(nSigned); x.map.devices[0].id = 'a'.repeat(64); return x; })() })).error));
  const sig = Buffer.from(await crypto.webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p256.privateKey, new TextEncoder().encode('hola'))).toString('base64');
  ok('P-256 P1363 signature from WebCrypto verifies in Java (and a wrong message does not)', (await J('verifySig', { key: p256spki, alg: 'p256', sig, message: 'hola' })) === true && (await J('verifySig', { key: p256spki, alg: 'p256', sig, message: 'chau' })) === false);

  // ---- (b) recovery wrap
  const nBlob = wrapAccountKey({ ...nAcc, phrase: 'Mate con  Bizcochos', totpSecret: TOTP });
  let t = Date.now(); const u = await J('unwrap', { blob: nBlob, phrase: 'mate con bizcochos' });
  const jUnwrapMs = Date.now() - t;
  ok(`Node blob (600000 iters) unwraps in Java to the same key + totp (${jUnwrapMs} ms)`, (await J('spki', { privateKey: u.privateKey })) === nAcc.account && u.totpSecret === TOTP);
  const bad = await call('unwrap', { blob: nBlob, phrase: 'otra frase distinta' });
  ok('Java: wrong phrase → 401 "La frase no coincide."', bad.status === 401 && /no coincide/.test(bad.error));
  t = Date.now(); const jBlob = await J('wrap', { privateKey: jAcc.privateKey, accountId: jAcc.accountId, phrase: 'ＭＡＴＥ con bizcochos', totp: 'jbsw y3dp ehpk 3pxp', iterations: 600000 });
  const jWrapMs = Date.now() - t;
  const back = unwrapAccountKey(jBlob, { phrase: 'mate con bizcochos' });
  ok(`Java blob (600000 iters, ${jWrapMs} ms) unwraps in Node to the same key + cleaned totp`, crypto.createPublicKey(back.privateKey).export({ type: 'spki', format: 'der' }).toString('base64') === jAcc.account && back.totpSecret === 'JBSWY3DPEHPK3PXP');
  ok('Java blob has Node shape', jBlob.v === 2 && jBlob.kdf === 'pbkdf2-sha256+hkdf' && jBlob.iterations === 600000 && jBlob.accountId === jAcc.accountId && Buffer.from(jBlob.salt, 'base64').length === 16 && Buffer.from(jBlob.nonce, 'base64').length === 12);
  let threw = false; try { unwrapAccountKey(jBlob, { phrase: 'no es la frase' }); } catch (e) { threw = e.status === 401; }
  ok('Node: wrong phrase on Java blob → 401', threw);
  ok('Java rejects short phrase like Node', /12 caracteres/.test((await call('wrap', { privateKey: jAcc.privateKey, accountId: jAcc.accountId, phrase: 'corta', totp: TOTP, iterations: 1000 })).error));

  // ---- (c) relay directory accepts Java claim + migration
  const store = memStore(); const now = Date.now();
  const legacyDev = ed(); // the Android device key that published @ana before accounts existed
  const legacySig = await J('sign', { privateKey: pk8(legacyDev.privateKey), message: `via-directory-v1\nana\n${now}` });
  r = await legacyPublish(store, { nick: 'ana', publicKey: pem(legacyDev.publicKey), ts: now, signature: legacySig, device: 'Pixel' }, now);
  ok('legacy v1 publish signed in Java accepted by directory.js', r.status === 200);
  const selfDev = await J('device', { key: pem(legacyDev.publicKey), alg: 'ed25519', name: 'Pixel 8', platform: 'android', protection: 'software', addedAt: now });
  const signedV1 = await J('signMap', { privateKey: jAcc.privateKey, account: jAcc.account, nick: 'ana', version: 1, devices: [selfDev], issuedAt: now });
  const claim = await J('claim', { privateKey: jAcc.privateKey, nick: 'ana', ts: now, version: 1 });
  const body = { nick: 'ana', person: 'Ana', address: 'android-uuid', signed: signedV1, ...claim };
  r = await claimAccount(store, { ...body, migration: { ts: now, sig: await J('sign', { privateKey: pk8(ed().privateKey), message: `via-account-migrate-v1\nana\n${jAcc.accountId}\n${now}` }) } }, now);
  ok('claim with migration signed by ANOTHER key → 409', r.status === 409);
  const migration = await J('migration', { devicePrivateKey: pk8(legacyDev.privateKey), nick: 'ana', accountId: jAcc.accountId, ts: now });
  r = await claimAccount(store, { ...body, migration }, now);
  ok('Java v2 claim + migration (legacy device key) accepted by claimAccount', r.status === 200 && r.body.accountId === jAcc.accountId);
  const badClaim = { ...body, migration, sig: (await J('claim', { privateKey: jAcc.privateKey, nick: 'ana', ts: now, version: 2 })).sig };
  ok('claim signature bound to version (wrong version → 403)', (await claimAccount(store, badClaim, now)).status === 403);
  // protect from Android: recovery blob + gate, then recover with a code and unwrap in Node and Java
  const jBlob2 = await J('wrap', { privateKey: jAcc.privateKey, accountId: jAcc.accountId, phrase: 'mate con bizcochos', totp: TOTP, iterations: 1000 });
  const signedV2 = await J('signMap', { privateKey: jAcc.privateKey, account: jAcc.account, nick: 'ana', version: 2, devices: [selfDev], issuedAt: now });
  const claim2 = await J('claim', { privateKey: jAcc.privateKey, nick: 'ana', ts: now, version: 2 });
  r = await claimAccount(store, { nick: 'ana', person: 'Ana', signed: signedV2, ...claim2, migration, recovery: jBlob2, recoveryGate: { totp: TOTP } }, now);
  ok('Java protect (recovery + recoveryGate) accepted', r.status === 200 && r.body.version === 2);
  const code = await totpCode(TOTP, Math.floor(now / 30000));
  const rec = await recoveryFor(store, 'ana', code, now);
  ok('recoveryFor releases the Java blob with a valid code', rec.status === 200 && rec.body.recovery?.ct === jBlob2.ct);
  const jv = await J('verifyMap', { signed: rec.body.signed, nick: 'ana', account: rec.body.account });
  const ju = await J('unwrap', { blob: rec.body.recovery, phrase: 'Mate con bizcochos' });
  ok('Java recover: relay map verifies and blob unwraps to the account key', jv.ok && (await J('spki', { privateKey: ju.privateKey })) === jAcc.account && ju.totpSecret === TOTP);
  ok('Node recover of the Java-protected blob', unwrapAccountKey(rec.body.recovery, { phrase: 'mate con bizcochos' }).totpSecret === TOTP);
  // A Mac-protected account recovers on Android: Node claim → relay → Java unwrap
  const macDev = ed(); const store2 = memStore();
  const macSigned = await signDeviceMap({ privateKey: nAcc.privateKey, account: nAcc.account, nick: 'mac.user', version: 1, devices: [await deviceEntry({ key: pem(macDev.publicKey), name: 'MacBook', platform: 'darwin' })] });
  r = await claimAccount(store2, { nick: 'mac.user', signed: macSigned, ...signClaim({ privateKey: nAcc.privateKey, nick: 'mac.user', ts: now, version: 1 }), migration: signMigration({ devicePrivateKey: macDev.privateKey.export({ type: 'pkcs8', format: 'pem' }), nick: 'mac.user', accountId: nAcc.accountId, ts: now }), recovery: wrapAccountKey({ ...nAcc, phrase: 'tres palabras bastan', totpSecret: TOTP, iterations: 2000 }), recoveryGate: { totp: TOTP } }, now);
  const rec2 = await recoveryFor(store2, 'mac.user', code, now);
  const u2 = await J('unwrap', { blob: rec2.body.recovery, phrase: 'Tres  PALABRAS bastan' });
  ok('Mac-protected account recovers in Java', r.status === 200 && rec2.status === 200 && (await J('spki', { privateKey: u2.privateKey })) === nAcc.account);
  // Java (recovered) signs v2 adding the Android device; relay accepts and device auth works for it
  const andr = ed();
  const devs = [...rec2.body.signed.map.devices, await J('device', { key: pem(andr.publicKey), alg: 'ed25519', name: 'Pixel', platform: 'android', protection: 'software', addedAt: now })];
  const s2 = await J('signMap', { privateKey: u2.privateKey, account: rec2.body.account, nick: 'mac.user', version: 2, devices: devs, issuedAt: now });
  r = await claimAccount(store2, { nick: 'mac.user', signed: s2, ...(await J('claim', { privateKey: u2.privateKey, nick: 'mac.user', ts: now, version: 2 })), migration: await J('migration', { devicePrivateKey: pk8(andr.privateKey), nick: 'mac.user', accountId: nAcc.accountId, ts: now }) }, now);
  const entry = await store2.get('dir:mac.user');
  const proofMsg = `via-account-peers-v1\nmac.user\n${now}`;
  ok('recovered Android signs map v2 (relay accepts) and its device key proves membership (deviceSignedBy)', r.status === 200 && entry.version === 2 && await deviceSignedBy(entry, { publicKey: pem(andr.publicKey), ts: now, sig: await J('sign', { privateKey: pk8(andr.privateKey), message: proofMsg }) }, proofMsg, now));
  ok('Node claimMessage == Java-signed claim message (verifySig)', await verifySig(jAcc.account, 'ed25519', claim.sig, claimMessage('ana', now, 1)));
} catch (e) { ok('exception ' + e.stack, false); }
console.log(`\n${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
java.stdin.end();
