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
