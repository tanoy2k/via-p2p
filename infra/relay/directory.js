// @nick directory (docs/identity.md). Pure logic over a { get, put } store so it is testable outside Workers.
// Rules: first come with a valid signature; afterwards only the same account (or, for legacy entries, the same
// key) can change it. Nothing the client merely *declares* (like the old `secured` flag) grants ownership.
import { cleanNick, claimMessage, deviceIn, keyId, migrateMessage, spkiB64, verifyDeviceMap, verifySig } from '../../core/account-map.js';

export const CLOCK_SKEW_MS = 5 * 60_000;
export const LEGACY_ABANDON_MS = 180 * 24 * 3600_000;
const MAX_RECOVERY_BYTES = 4096;

const err = (status, error) => ({ status, body: { error } });
const ok = (body) => ({ status: 200, body: { ok: true, ...body } });
const str = (v, n) => String(v || '').trim().slice(0, n);
const fresh = (ts, now) => Number.isFinite(Number(ts)) && Math.abs(now - Number(ts)) <= CLOCK_SKEW_MS;

async function verifyAny(key, sig, message) {
  return (await verifySig(key, 'ed25519', sig, message)) || (await verifySig(key, 'p256', sig, message));
}

function validRecovery(r, accountId) {
  if (!r) return null;
  if (r.v !== 2 || r.accountId !== accountId || JSON.stringify(r).length > MAX_RECOVERY_BYTES) return undefined;
  return { v: 2, kdf: str(r.kdf, 40), iterations: Number(r.iterations) || 0, accountId, salt: str(r.salt, 64), nonce: str(r.nonce, 64), ct: str(r.ct, 3000) };
}

// --- Attempt limits with escalating cooldown ------------------------------------------------------------
// Every attempt counts against a per-minute and a per-day budget; consecutive failures lock the key for
// 15 min, then 1 h, 4 h and 24 h. A success clears the failure streak; the lock level decays after a quiet day.
export const LIMITS = {
  recovery: { perMinute: 3, perDay: 10, failsToLock: 5 },
  recoveryIp: { perMinute: 6, perDay: 30, failsToLock: 10 },
  newAccountIp: { perMinute: 2, perDay: 5, failsToLock: Infinity },
};
export const LOCK_STEPS_MS = [15 * 60_000, 3600_000, 4 * 3600_000, 24 * 3600_000];
const DAY = 24 * 3600_000;

const waitText = (ms) => (ms >= 3600_000 ? `${Math.ceil(ms / 3600_000)} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`);

export async function attempt(store, key, rule, now = Date.now()) {
  const k = `rl:${key}`;
  const st = (await store.get(k)) || { minute: { at: now, n: 0 }, day: { at: now, n: 0 }, fails: 0, level: 0, lockUntil: 0, quietSince: now };
  if (now - st.quietSince > DAY) { st.level = 0; }
  if (st.lockUntil > now) return { ok: false, status: 429, error: `Demasiados intentos fallidos. Probá de nuevo en ${waitText(st.lockUntil - now)}.` };
  if (now - st.minute.at >= 60_000) st.minute = { at: now, n: 0 };
  if (now - st.day.at >= DAY) st.day = { at: now, n: 0 };
  if (st.minute.n >= rule.perMinute) return { ok: false, status: 429, error: `Esperá ${waitText(60_000 - (now - st.minute.at))} antes de reintentar.` };
  if (st.day.n >= rule.perDay) return { ok: false, status: 429, error: `Llegaste al máximo de intentos de hoy. Probá en ${waitText(DAY - (now - st.day.at))}.` };
  st.minute.n++; st.day.n++;
  await store.put(k, st);
  return {
    ok: true,
    async fail() {
      st.fails++;
      if (st.fails >= rule.failsToLock) { st.lockUntil = now + LOCK_STEPS_MS[Math.min(st.level, LOCK_STEPS_MS.length - 1)]; st.level++; st.fails = 0; st.quietSince = now; }
      await store.put(k, st);
    },
    async success() { st.fails = 0; await store.put(k, st); },
  };
}

// --- Authenticator (TOTP, RFC 6238) for the recovery gate, in WebCrypto -------------------------------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const cleanTotp = (s) => { const t = String(s || '').replace(/[\s=]+/g, '').toUpperCase(); return /^[A-Z2-7]{16,64}$/.test(t) ? t : ''; };
function b32(secret) {
  let bits = 0, value = 0; const out = [];
  for (const ch of secret) { value = (value << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; } }
  return new Uint8Array(out);
}
export async function totpCode(secret, step) {
  const key = await globalThis.crypto.subtle.importKey('raw', b32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new Uint8Array(8); let x = step;
  for (let i = 7; i >= 0; i--) { msg[i] = x & 0xff; x = Math.floor(x / 256); }
  const h = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, msg));
  const o = h[19] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
async function totpOk(secret, code, now) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 6) return false;
  const step = Math.floor(now / 30_000);
  for (const d of [-1, 0, 1]) if ((await totpCode(secret, step + d)) === c) return true;
  return false;
}

// v2: account-signed claim with the device map (and optionally the recovery blob).
export async function claimAccount(store, body, now = Date.now(), ip = '') {
  const nick = cleanNick(body?.nick);
  if (!nick) return err(400, 'Ingresá un @apodo válido.');
  if (!fresh(body.ts, now)) return err(400, 'Registro vencido: revisá la hora del equipo.');
  const check = await verifyDeviceMap(body.signed, { nick });
  if (!check.ok) return err(400, check.error);
  const { map, accountId } = check;
  if (!(await verifySig(map.account, 'ed25519', body.sig, claimMessage(nick, Number(body.ts), map.version)))) return err(403, 'Firma de la cuenta inválida.');
  const existing = await store.get(`dir:${nick}`);
  if (existing?.accountId && existing.accountId !== accountId) return err(409, `@${nick} ya pertenece a otra cuenta.`);
  if (existing?.accountId && map.version < existing.version) return err(409, 'Ese mapa de equipos es más viejo que el publicado.');
  if (!existing?.accountId && existing?.publicKey && now - (existing.updatedAt || 0) < LEGACY_ABANDON_MS) {
    // The nick was published by a device before accounts existed: that same key must hand it over.
    const m = body.migration;
    if (!m || !fresh(m.ts, now) || !(await verifyAny(existing.publicKey, m.sig, migrateMessage(nick, accountId, Number(m.ts))))) {
      return err(409, `@${nick} ya está en uso. Si es tuyo, migralo desde el equipo que lo registró.`);
    }
  }
  if (!existing?.accountId && ip) {
    const lim = await attempt(store, `new-ip:${ip}`, LIMITS.newAccountIp, now);
    if (!lim.ok) return err(lim.status, 'Demasiadas cuentas nuevas desde esta conexión. Probá más tarde.');
  }
  const recovery = validRecovery(body.recovery, accountId);
  if (recovery === undefined) return err(400, 'Copia de recuperación inválida.');
  const gate = body.recoveryGate ? cleanTotp(body.recoveryGate.totp) : '';
  if (recovery && !gate && !existing?.recoveryGate) return err(400, 'Falta el autenticador para proteger la copia.');
  const entry = {
    nick,
    person: str(body.person, 60) || existing?.person || nick,
    account: spkiB64(map.account),
    accountId,
    signed: body.signed,
    version: map.version,
    recovery: recovery || existing?.recovery || null,
    recoveryGate: gate || existing?.recoveryGate || '',
    address: str(body.address, 80) || existing?.address || '',
    updatedAt: now,
  };
  await store.put(`dir:${nick}`, entry);
  return ok({ nick, accountId, version: entry.version, verified: true });
}

// v1 (older Vía): a device publishes its nick signed with its own key. First come per key; never over an account.
export async function legacyPublish(store, body, now = Date.now()) {
  const nick = cleanNick(body?.nick);
  const publicKey = String(body?.publicKey || '').trim();
  if (!nick || !publicKey.includes('BEGIN PUBLIC KEY') || publicKey.length > 1024 || !fresh(body.ts, now)) return err(400, 'Registro inválido.');
  if (!(await verifyAny(publicKey, String(body.signature || ''), `via-directory-v1\n${nick}\n${Number(body.ts)}`))) return err(403, 'Firma inválida.');
  return legacyWrite(store, nick, publicKey, body, now);
}

// Web sessions: same rule, signed by the browser's own (kept) key.
export async function registerWeb(store, body, now = Date.now(), ip = '') {
  const nick = cleanNick(body?.handle || body?.nick);
  const publicKey = String(body?.publicKey || '').trim();
  if (!nick) return err(400, 'Ingresá un @apodo válido (mínimo 2 caracteres).');
  if (!publicKey || !fresh(body.ts, now)) return err(400, 'Actualizá la página: el registro necesita una clave firmada.');
  if (!(await verifyAny(publicKey, String(body.signature || ''), `via-web-register-v1\n${nick}\n${Number(body.ts)}`))) return err(403, 'Firma inválida.');
  const existing = await store.get(`dir:${nick}`);
  if (!existing && ip) {
    const lim = await attempt(store, `new-ip:${ip}`, LIMITS.newAccountIp, now);
    if (!lim.ok) return err(lim.status, 'Demasiadas cuentas nuevas desde esta conexión. Probá más tarde.');
  }
  return legacyWrite(store, nick, publicKey, body, now);
}

async function legacyWrite(store, nick, publicKey, body, now) {
  const existing = await store.get(`dir:${nick}`);
  if (existing?.accountId) return err(409, `@${nick} ya pertenece a una cuenta. Si es tuya, vinculá este equipo desde otro tuyo.`);
  const same = existing?.publicKey && spkiB64(existing.publicKey) === spkiB64(publicKey);
  if (existing?.publicKey && !same && now - (existing.updatedAt || 0) < LEGACY_ABANDON_MS) return err(409, `@${nick} ya está en uso. Elegí otro.`);
  const entry = {
    nick,
    person: str(body.person || body.name, 60) || nick,
    device: str(body.device, 64),
    platform: str(body.platform, 20),
    publicKey,
    address: str(body.address || body.fingerprint, 80),
    updatedAt: now,
  };
  await store.put(`dir:${nick}`, entry);
  return ok({ nick, verified: false });
}

// What anyone looking a nick up gets. `secured` stays for older clients and now means "proven by an account".
export function publicView(entry) {
  if (!entry) return null;
  const verified = Boolean(entry.accountId);
  return {
    nick: entry.nick,
    person: entry.person,
    ...(verified ? { account: entry.account, accountId: entry.accountId, signed: entry.signed, version: entry.version } : { device: entry.device, platform: entry.platform, publicKey: entry.publicKey }),
    address: entry.address || '',
    verified,
    secured: verified,
    hasRecovery: Boolean(entry.recovery),
    updatedAt: entry.updatedAt,
  };
}

// The encrypted copy is released only with a valid authenticator code, under per-@nick and per-IP limits.
export async function recoveryFor(store, rawNick, code, now = Date.now(), ip = '') {
  const nick = cleanNick(rawNick);
  const byIp = ip ? await attempt(store, `rec-ip:${ip}`, LIMITS.recoveryIp, now) : null;
  if (byIp && !byIp.ok) return err(byIp.status, byIp.error);
  const entry = nick ? await store.get(`dir:${nick}`) : null;
  if (!entry?.recovery || !entry.recoveryGate) { await byIp?.fail(); return err(404, 'Ese @apodo no tiene copia de recuperación.'); }
  const byNick = await attempt(store, `rec:${nick}`, LIMITS.recovery, now);
  if (!byNick.ok) return err(byNick.status, byNick.error);
  if (!(await totpOk(entry.recoveryGate, code, now))) {
    await byNick.fail(); await byIp?.fail();
    return err(401, 'Código del autenticador incorrecto.');
  }
  await byNick.success(); await byIp?.success();
  return ok({ nick, accountId: entry.accountId, account: entry.account, recovery: entry.recovery, signed: entry.signed });
}

// Proof that a request comes from a device of that nick: its key is the legacy one or is in the account map.
export async function deviceSignedBy(entry, { publicKey, ts, sig } = {}, message, now = Date.now()) {
  if (!entry || !publicKey || !sig || !fresh(ts, now)) return false;
  let key;
  try { key = spkiB64(publicKey); } catch { return false; }
  if (entry.accountId) {
    const d = deviceIn(entry.signed?.map, key);
    return Boolean(d) && verifySig(d.key, d.alg, sig, message);
  }
  if (!entry.publicKey || spkiB64(entry.publicKey) !== key) return false;
  return verifyAny(key, sig, message);
}

export { keyId };

// Test network only (docs/test-network.md): with VIA_ACCOUNT_TTL_DAYS set (the staging relay; production never sets it),
// a directory entry not published again for that many days counts as gone and its @nick is free. Devices publish
// again when they connect, so accounts in use never expire.
export function directoryView(storage, env, now = () => Date.now()) {
  const days = Number(env?.VIA_ACCOUNT_TTL_DAYS) || 0;
  if (!(days > 0)) return storage;
  const ttl = days * 86400000;
  return {
    get: async (key) => {
      const v = await storage.get(key);
      return String(key).startsWith('dir:') && v && now() - (v.updatedAt || 0) > ttl ? undefined : v;
    },
    put: (key, value) => storage.put(key, value),
  };
}
