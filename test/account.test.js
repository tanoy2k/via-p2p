import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createAccount, wrapAccountKey, unwrapAccountKey, deviceEntry, signDeviceMap, signClaim, signMigration, phraseProblem } from '../core/account.js';
import { verifyDeviceMap, verifySig, MAX_DEVICES, keyId } from '../core/account-map.js';
import { claimAccount, legacyPublish, registerWeb, publicView, recoveryFor, LEGACY_ABANDON_MS } from '../infra/relay/directory.js';

const TOTP = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const memStore = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, m }; };
const edDevice = () => crypto.generateKeyPairSync('ed25519');
const pem = (k) => k.export({ type: 'spki', format: 'pem' });
const privPem = (k) => k.export({ type: 'pkcs8', format: 'pem' });

async function account(nick = 'ana', n = 1) {
  const acc = await createAccount();
  const devices = [];
  for (let i = 0; i < n; i++) devices.push(await deviceEntry({ key: pem(edDevice().publicKey), name: `Equipo ${i + 1}`, platform: 'darwin' }));
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick, version: 1, devices });
  return { acc, signed, devices };
}

test('cuenta: llave al azar, mapa firmado y verificable; el id de cada equipo es el hash de su clave', async () => {
  const { acc, signed } = await account();
  const r = await verifyDeviceMap(signed, { nick: 'ana' });
  assert.equal(r.ok, true);
  assert.equal(r.accountId, acc.accountId);
  assert.equal(signed.map.devices[0].id, await keyId(signed.map.devices[0].key));
});

test('mapa: rechaza manipulación, otro apodo, rollback, ids falsos y más de 5 equipos', async () => {
  const { acc, signed } = await account();
  const tampered = structuredClone(signed); tampered.map.devices[0].name = 'Otro';
  assert.match((await verifyDeviceMap(tampered)).error, /Firma/);
  assert.match((await verifyDeviceMap(signed, { nick: 'otro' })).error, /otro @apodo/);
  assert.match((await verifyDeviceMap(signed, { minVersion: 2 })).error, /más viejo/);
  const fakeId = structuredClone(signed); fakeId.map.devices[0].id = 'a'.repeat(64);
  assert.match((await verifyDeviceMap(fakeId)).error, /id de un equipo/);
  const six = [];
  for (let i = 0; i < MAX_DEVICES + 1; i++) six.push(await deviceEntry({ key: pem(edDevice().publicKey), name: `E${i}` }));
  await assert.rejects(signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 2, devices: six }), /Máximo 5/);
});

test('equipos con clave en chip (P-256, firma IEEE P1363) conviven con Ed25519', async () => {
  const kp = await crypto.webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const spki = Buffer.from(await crypto.webcrypto.subtle.exportKey('spki', kp.publicKey)).toString('base64');
  const acc = await createAccount();
  const devices = [await deviceEntry({ key: spki, alg: 'p256', name: 'MacBook Pro', protection: 'hardware' }), await deviceEntry({ key: pem(edDevice().publicKey), name: 'Linux casa' })];
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 1, devices });
  assert.equal((await verifyDeviceMap(signed)).ok, true);
  const sig = Buffer.from(await crypto.webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode('hola'))).toString('base64');
  assert.equal(await verifySig(spki, 'p256', sig, 'hola'), true);
  assert.equal(await verifySig(spki, 'p256', sig, 'chau'), false);
});

test('recuperación: la frase abre la MISMA llave y trae el autenticador; otra frase falla; re-envolver no cambia la identidad', async () => {
  const acc = await createAccount();
  assert.match(phraseProblem('corta'), /12 caracteres/);
  assert.equal(phraseProblem('mate con bizcochos'), '');
  const blob = wrapAccountKey({ ...acc, phrase: 'Mate con  Bizcochos', totpSecret: TOTP, iterations: 1000 });
  const back = unwrapAccountKey(blob, { phrase: 'mate con bizcochos' });
  const pubOf = (p) => crypto.createPublicKey(p).export({ type: 'spki', format: 'der' }).toString('base64');
  assert.equal(pubOf(back.privateKey), acc.account);
  assert.equal(back.totpSecret, TOTP);
  assert.throws(() => unwrapAccountKey(blob, { phrase: 'mate con bizcocho' }), /no coincide/);
  const blob2 = wrapAccountKey({ privateKey: back.privateKey, accountId: acc.accountId, phrase: 'otra frase nueva', totpSecret: TOTP, iterations: 1000 });
  assert.equal(pubOf(unwrapAccountKey(blob2, { phrase: 'otra frase nueva' }).privateKey), acc.account);
});

test('directorio: el primero con firma se queda el apodo; otra cuenta no lo puede pisar; sólo avanza la versión', async () => {
  const store = memStore();
  const a = await account();
  const claimA = { nick: 'ana', signed: a.signed, ...signClaim({ privateKey: a.acc.privateKey, nick: 'ana', version: 1 }) };
  assert.equal((await claimAccount(store, claimA)).status, 200);
  const b = await account();
  const claimB = { nick: 'ana', signed: b.signed, ...signClaim({ privateKey: b.acc.privateKey, nick: 'ana', version: 1 }) };
  assert.equal((await claimAccount(store, claimB)).status, 409);
  // A claim signed by someone else's key for A's map fails.
  const forged = { ...claimA, ...signClaim({ privateKey: b.acc.privateKey, nick: 'ana', version: 1 }) };
  assert.equal((await claimAccount(store, forged)).status, 403);
  // A's next version is accepted; a replay of v1 is not.
  const v2 = await signDeviceMap({ privateKey: a.acc.privateKey, account: a.acc.account, nick: 'ana', version: 2, devices: a.devices });
  assert.equal((await claimAccount(store, { nick: 'ana', signed: v2, ...signClaim({ privateKey: a.acc.privateKey, nick: 'ana', version: 2 }) })).status, 200);
  assert.equal((await claimAccount(store, { ...claimA, ...signClaim({ privateKey: a.acc.privateKey, nick: 'ana', version: 1 }) })).status, 409);
  const view = publicView(store.m.get('dir:ana'));
  assert.equal(view.verified, true);
  assert.equal(view.version, 2);
});

test('directorio: el viejo flag secured ya no reserva nada; los equipos viejos no pisan una cuenta', async () => {
  const store = memStore();
  const dev = edDevice();
  const ts = Date.now();
  const sig = crypto.sign(null, Buffer.from(`via-directory-v1\nana\n${ts}`), dev.privateKey).toString('base64');
  assert.equal((await legacyPublish(store, { nick: 'ana', publicKey: pem(dev.publicKey), ts, signature: sig, secured: true })).status, 200);
  assert.equal(store.m.get('dir:ana').secured, undefined);
  // Another device (even claiming secured) cannot take it.
  const other = edDevice();
  const sig2 = crypto.sign(null, Buffer.from(`via-directory-v1\nana\n${ts}`), other.privateKey).toString('base64');
  assert.equal((await legacyPublish(store, { nick: 'ana', publicKey: pem(other.publicKey), ts, signature: sig2, secured: true })).status, 409);
  // Web register without a signature is refused.
  assert.equal((await registerWeb(store, { handle: 'nuevo', publicKey: '' })).status, 400);
  // An account must be handed the legacy nick by that device key.
  const a = await account();
  const claim = { nick: 'ana', signed: a.signed, ...signClaim({ privateKey: a.acc.privateKey, nick: 'ana', version: 1 }) };
  assert.equal((await claimAccount(store, claim)).status, 409);
  const migration = signMigration({ devicePrivateKey: privPem(dev.privateKey), nick: 'ana', accountId: a.acc.accountId });
  assert.equal((await claimAccount(store, { ...claim, migration })).status, 200);
  // From now on the old device publishing alone gets 409 (update Vía).
  const ts3 = Date.now();
  const sig3 = crypto.sign(null, Buffer.from(`via-directory-v1\nana\n${ts3}`), dev.privateKey).toString('base64');
  assert.equal((await legacyPublish(store, { nick: 'ana', publicKey: pem(dev.publicKey), ts: ts3, signature: sig3 })).status, 409);
});

test('directorio: un apodo viejo abandonado (180 días) se puede reclamar; la recuperación se sirve por apodo', async () => {
  const store = memStore();
  await store.put('dir:viejo', { nick: 'viejo', publicKey: pem(edDevice().publicKey), updatedAt: Date.now() - LEGACY_ABANDON_MS - 1 });
  const a = await account('viejo');
  const recovery = wrapAccountKey({ ...a.acc, phrase: 'una frase larga', totpSecret: TOTP, iterations: 1000 });
  const base = { nick: 'viejo', signed: a.signed, recovery, ...signClaim({ privateKey: a.acc.privateKey, nick: 'viejo', version: 1 }) };
  assert.equal((await claimAccount(store, base)).status, 400, 'sin autenticador no se publica la copia');
  assert.equal((await claimAccount(store, { ...base, recoveryGate: { totp: TOTP } })).status, 200);
  assert.equal(publicView(store.m.get('dir:viejo')).recoveryGate, undefined);
  const { totpCode } = await import('../infra/relay/directory.js');
  const now = Date.now();
  const good = await totpCode(TOTP, Math.floor(now / 30000));
  const rec = await recoveryFor(store, '@viejo', good, now);
  assert.equal(rec.status, 200);
  assert.equal(rec.body.recovery.accountId, a.acc.accountId);
  assert.equal((await recoveryFor(store, 'nadie', good, now)).status, 404);
  // Per minute: 3 attempts; the 4th waits even with a good code.
  const t0 = now + 60_000;
  for (let i = 0; i < 3; i++) assert.equal((await recoveryFor(store, 'viejo', '000000', t0)).status, 401);
  assert.match((await recoveryFor(store, 'viejo', good, t0)).body.error, /Esperá/);
  // Consecutive failures (5) lock 15 min, then the next streak locks 1 h.
  const t1 = t0 + 61_000;
  for (let i = 0; i < 2; i++) assert.equal((await recoveryFor(store, 'viejo', '000000', t1)).status, 401);
  const locked = await recoveryFor(store, 'viejo', good, t1 + 1000);
  assert.equal(locked.status, 429);
  assert.match(locked.body.error, /15 min/);
  const t2 = t1 + 16 * 60_000;
  assert.equal((await recoveryFor(store, 'viejo', await totpCode(TOTP, Math.floor(t2 / 30000)), t2)).status, 200, 'tras el cooldown, el código bueno funciona');
});

test('límites: cooldown escalonado (15 min → 1 h), tope diario y spam de cuentas nuevas por conexión', async () => {
  const { attempt, LIMITS, LOCK_STEPS_MS } = await import('../infra/relay/directory.js');
  const store = memStore();
  let t = Date.now();
  const failStreak = async () => { for (let i = 0; i < LIMITS.recovery.failsToLock; i++) { const a = await attempt(store, 'rec:x', LIMITS.recovery, t); assert.equal(a.ok, true); await a.fail(); t += 61_000; } };
  await failStreak();
  assert.match((await attempt(store, 'rec:x', LIMITS.recovery, t)).error, /1[45] min/);
  t += LOCK_STEPS_MS[0];
  await failStreak();
  assert.match((await attempt(store, 'rec:x', LIMITS.recovery, t)).error, /59 min|1 h/);
  // Daily cap.
  const s2 = memStore(); let d = Date.now();
  for (let i = 0; i < LIMITS.recovery.perDay; i++) { const a = await attempt(s2, 'rec:y', LIMITS.recovery, d); await a.success(); d += 61_000; }
  assert.match((await attempt(s2, 'rec:y', LIMITS.recovery, d)).error, /máximo de intentos de hoy/);
  // New accounts from the same connection.
  const s3 = memStore();
  const ts = Date.now();
  for (let i = 0; i < 2; i++) {
    const a = await account(`nuevo${i}`);
    assert.equal((await claimAccount(s3, { nick: `nuevo${i}`, signed: a.signed, ...signClaim({ privateKey: a.acc.privateKey, nick: `nuevo${i}`, version: 1, ts }) }, ts, '1.2.3.4')).status, 200);
  }
  const third = await account('nuevo2');
  assert.equal((await claimAccount(s3, { nick: 'nuevo2', signed: third.signed, ...signClaim({ privateKey: third.acc.privateKey, nick: 'nuevo2', version: 1, ts }) }, ts, '1.2.3.4')).status, 429);
  assert.equal((await claimAccount(s3, { nick: 'nuevo2', signed: third.signed, ...signClaim({ privateKey: third.acc.privateKey, nick: 'nuevo2', version: 1, ts }) }, ts, '5.6.7.8')).status, 200);
});

test('TOTP del relay coincide con el de Vía (RFC 6238)', async () => {
  const { totpCode } = await import('../infra/relay/directory.js');
  const { totp } = await import('../core/identity.js');
  const now = Date.now();
  assert.equal(await totpCode(TOTP, Math.floor(now / 30000)), totp(TOTP).generate({ timestamp: now }));
});

test('relay: sólo un equipo del apodo (legado o en el mapa) puede leer sus equipos vinculados', async () => {
  const { deviceSignedBy } = await import('../infra/relay/directory.js');
  const dev = edDevice();
  const ts = Date.now();
  const msg = `via-account-peers-v1\nana\n${ts}`;
  const sigOf = (k) => crypto.sign(null, Buffer.from(msg), k).toString('base64');
  const legacy = { nick: 'ana', publicKey: pem(dev.publicKey) };
  assert.equal(await deviceSignedBy(legacy, { publicKey: pem(dev.publicKey), ts, sig: sigOf(dev.privateKey) }, msg), true);
  const intruder = edDevice();
  assert.equal(await deviceSignedBy(legacy, { publicKey: pem(intruder.publicKey), ts, sig: sigOf(intruder.privateKey) }, msg), false);
  assert.equal(await deviceSignedBy(legacy, { publicKey: pem(dev.publicKey), ts: ts - 600_000, sig: sigOf(dev.privateKey) }, msg), false);
  const acc = await createAccount();
  const signed = await signDeviceMap({ privateKey: acc.privateKey, account: acc.account, nick: 'ana', version: 1, devices: [await deviceEntry({ key: pem(dev.publicKey), name: 'Mac' })] });
  const entry = { nick: 'ana', accountId: acc.accountId, signed };
  assert.equal(await deviceSignedBy(entry, { publicKey: pem(dev.publicKey), ts, sig: sigOf(dev.privateKey) }, msg), true);
  assert.equal(await deviceSignedBy(entry, { publicKey: pem(intruder.publicKey), ts, sig: sigOf(intruder.privateKey) }, msg), false);
});
