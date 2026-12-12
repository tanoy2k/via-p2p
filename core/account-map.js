// Account identity v2 (docs/identity.md): verification shared by Vía (Node/Electron, web) and the relay
// (Cloudflare Workers). WebCrypto only, no Buffer, so the same file runs everywhere.

export const MAX_DEVICES = 5;
export const ALGS = new Set(['ed25519', 'p256']);
export const PROTECTIONS = new Set(['hardware', 'software']);
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();

export function b64ToBytes(b64) {
  const clean = String(b64 || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64(bytes) {
  let bin = '';
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin);
}

// SPKI as bare base64 (accepts PEM too).
export const spkiB64 = (key) => bytesToB64(b64ToBytes(key));

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// id of a key = sha256(SPKI DER), hex. Used for accounts and devices.
export async function keyId(key) {
  return hex(await subtle().digest('SHA-256', b64ToBytes(key)));
}

// Deterministic JSON: sorted keys, no spaces. What gets signed.
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

const ALGO = {
  ed25519: { imp: { name: 'Ed25519' }, ver: { name: 'Ed25519' } },
  p256: { imp: { name: 'ECDSA', namedCurve: 'P-256' }, ver: { name: 'ECDSA', hash: 'SHA-256' } },
};

// P-256 signatures are IEEE P1363 (r||s, 64 bytes), as WebCrypto, CryptoKit and .NET produce them.
export async function verifySig(key, alg, sig, message) {
  const a = ALGO[alg];
  if (!a) return false;
  try {
    const k = await subtle().importKey('spki', b64ToBytes(key), a.imp, false, ['verify']);
    return await subtle().verify(a.ver, k, b64ToBytes(sig), typeof message === 'string' ? enc.encode(message) : message);
  } catch {
    return false;
  }
}

export const mapMessage = (map) => `via-devices-v1\n${canonical(map)}`;
export const claimMessage = (nick, ts, version) => `via-account-v1\n${nick}\n${ts}\n${version}`;
export const migrateMessage = (nick, accountId, ts) => `via-account-migrate-v1\n${nick}\n${accountId}\n${ts}`;

export function cleanNick(raw) {
  const n = String(raw || '').trim().toLowerCase().replace(/^@+/, '');
  return /^[a-z0-9](?:[a-z0-9._-]{0,30}[a-z0-9])?$/.test(n) && n.length >= 2 ? n : '';
}

// Checks a signed device map ({ map, sig }). Returns { ok, error?, map?, accountId? }.
export async function verifyDeviceMap(signed, { nick = '', account = '', minVersion = 0 } = {}) {
  const map = signed?.map;
  const fail = (error) => ({ ok: false, error });
  if (!map || typeof map !== 'object' || map.v !== 1) return fail('Mapa de equipos inválido.');
  if (!Number.isSafeInteger(map.version) || map.version < 1) return fail('Versión de mapa inválida.');
  if (map.version < minVersion) return fail('Ese mapa es más viejo que el último conocido.');
  if (nick && map.nick !== nick) return fail('El mapa es de otro @apodo.');
  if (account && spkiB64(map.account) !== spkiB64(account)) return fail('El mapa es de otra cuenta.');
  if (!Array.isArray(map.devices) || !map.devices.length) return fail('El mapa no tiene equipos.');
  if (map.devices.length > MAX_DEVICES) return fail(`Máximo ${MAX_DEVICES} equipos por cuenta.`);
  const seen = new Set();
  for (const d of map.devices) {
    if (!d || !ALGS.has(d.alg) || !PROTECTIONS.has(d.protection)) return fail('Equipo inválido en el mapa.');
    if (typeof d.name !== 'string' || !d.name.trim() || d.name.length > 60) return fail('Nombre de equipo inválido.');
    let id;
    try { id = await keyId(d.key); } catch { return fail('Clave de equipo inválida.'); }
    if (d.id !== id) return fail('El id de un equipo no coincide con su clave.');
    if (seen.has(id)) return fail('Equipo repetido en el mapa.');
    seen.add(id);
  }
  if (!(await verifySig(map.account, 'ed25519', signed.sig, mapMessage(map)))) return fail('Firma del mapa inválida.');
  return { ok: true, map, accountId: await keyId(map.account) };
}

export function deviceIn(map, key) {
  const k = spkiB64(key);
  return (map?.devices || []).find((d) => spkiB64(d.key) === k) || null;
}

// --- Device proofs -------------------------------------------------------------------------------------------
// A request or a call ring signed by one device of a @nick. The relay's directory (infra/relay/directory.js) and the
// callee of a call both check them here.
export const CLOCK_SKEW_MS = 5 * 60_000;
const fresh = (ts, now, skew = CLOCK_SKEW_MS) => Number.isFinite(Number(ts)) && Math.abs(now - Number(ts)) <= skew;
const sameKey = (a, b) => { try { return Boolean(a && b) && spkiB64(a) === spkiB64(b); } catch { return false; } };

export async function verifyAny(key, sig, message) {
  return (await verifySig(key, 'ed25519', sig, message)) || (await verifySig(key, 'p256', sig, message));
}

// Proof that a request comes from a device of that nick: its key is the legacy one or is in the account map.
// `entry` is taken as given: the relay's own record, or a map the caller has already verified.
export async function deviceSignedBy(entry, { publicKey, ts, sig } = {}, message, now = Date.now(), skewMs = CLOCK_SKEW_MS) {
  if (!entry || !publicKey || !sig || !fresh(ts, now, skewMs)) return false;
  let key;
  try { key = spkiB64(publicKey); } catch { return false; }
  if (entry.accountId) {
    const d = deviceIn(entry.signed?.map, key);
    return Boolean(d) && verifySig(d.key, d.alg, sig, message);
  }
  if (!entry.publicKey || spkiB64(entry.publicKey) !== key) return false;
  return verifyAny(key, sig, message);
}

// --- Call rings ------------------------------------------------------------------------------------------------
// The caller's DEVICE key (never the account key) signs who calls whom, for which call and whether with video. The
// ring carries it as auth: { v: 1, nick, account?, key, alg, ts, sig } next to the fields older clients read.
export const RING_SKEW_MS = 120_000;
export const ringMessage = ({ callId, calleeNick, callerNick, ts, withVideo }) =>
  `via-call-ring-v1\n${canonical({ callId: String(callId ?? ''), calleeNick: String(calleeNick ?? ''), callerNick: String(callerNick ?? ''), ts: Number(ts), withVideo: Boolean(withVideo) })}`;

// Checks a ring's auth against what this device trusts about the caller's @nick: `entry` is its directory entry
// ({ signed, account } or a legacy { publicKey }) or { nick, publicKey } of a stored contact. calleeNick is this
// device's own @nick, never a value from the ring. Returns { ok: true, nick } or { ok: false, reason };
// reason 'unknown-key' means the key is not in that entry (a fresher directory copy may list it).
export async function verifyRing(auth, { callId, calleeNick, withVideo, entry, now = Date.now() } = {}) {
  const no = (reason) => ({ ok: false, reason });
  if (!auth || typeof auth !== 'object' || auth.v !== 1) return no('no-auth');
  const nick = cleanNick(typeof auth.nick === 'string' ? auth.nick : ''), callee = cleanNick(calleeNick), ts = auth.ts;
  if (!nick || !callee || typeof callId !== 'string' || !callId || typeof auth.key !== 'string' || typeof auth.sig !== 'string') return no('invalid');
  if (!Number.isSafeInteger(ts) || Math.abs(now - ts) > RING_SKEW_MS) return no('stale');
  try { spkiB64(auth.key); } catch { return no('invalid'); }
  if (!entry || typeof entry !== 'object') return no('no-entry');
  const claimed = typeof auth.account === 'string' ? auth.account : '';
  let trusted;
  if (entry.signed) {
    let check;
    try { check = await verifyDeviceMap(entry.signed, { nick, account: entry.account || claimed }); } catch { return no('bad-map'); }
    if (!check.ok) return no('bad-map');
    if (claimed && !sameKey(claimed, check.map.account)) return no('other-account');
    if (!deviceIn(check.map, auth.key)) return no('unknown-key');
    trusted = { accountId: check.accountId, signed: entry.signed };
  } else {
    if (entry.nick && cleanNick(entry.nick) !== nick) return no('other-nick');
    if (!sameKey(entry.publicKey, auth.key)) return no('unknown-key');
    trusted = { publicKey: entry.publicKey };
  }
  const message = ringMessage({ callId, calleeNick: callee, callerNick: nick, ts, withVideo });
  return (await deviceSignedBy(trusted, { publicKey: auth.key, ts, sig: auth.sig }, message, now, RING_SKEW_MS)) ? { ok: true, nick } : no('bad-signature');
}
