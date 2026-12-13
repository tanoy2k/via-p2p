// Group state (docs/groups.md): a hash chain of signed versions. WebCrypto only, no Buffer, so the same file runs in
// Vía (Node/Electron), the browser and the relay. Nothing here talks to the network.
import { b64ToBytes, bytesToB64, canonical, cleanNick, deviceIn, keyId, spkiB64, verifyDeviceMap, verifySig } from './account-map.js';

export const MAX_MEMBERS = 25;
export const ROLES = new Set(['owner', 'admin', 'writer', 'reader']);
export const STATUSES = new Set(['invited', 'joined']);
export const WRITERS = new Set(['owner', 'admin', 'writer']);
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const HEX64 = /^[a-f0-9]{64}$/;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const b64url = (bytes) => bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const sha256hex = async (text) => hex(await subtle().digest('SHA-256', typeof text === 'string' ? enc.encode(text) : text));
export const sha256b64url = async (text) => b64url(await subtle().digest('SHA-256', typeof text === 'string' ? enc.encode(text) : text));

export const groupIdOf = (owner, nonce) => sha256hex(`via-group-id-v1\n${owner}\n${nonce}`);
// The relay slot changes every epoch and comes from the secret: whoever left cannot find or squat the next one, and
// the relay cannot link two epochs of the same group [F-3].
export const slotFromSeed = (slotSeed) => sha256hex(`via-group-slot-v2\n${b64url(slotSeed)}`);
export const stateMessage = (state) => `via-group-state-v1\n${canonical(state)}`;
export const stateHash = (state) => sha256hex(stateMessage(state));
export const blobAad = (slot, version) => `via-group-blob-v1\n${slot}\n${version}`;
export const putMessage = async (slot, version, blob, writeKey) =>
  `via-group-put-v2\n${slot}\n${version}\n${await sha256b64url(canonical(blob))}\n${writeKey}`;

// ---- epoch keys -------------------------------------------------------------------------------------------------
const ED25519_PKCS8 = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
const ED25519_SPKI = [0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];

async function hkdf(ikm, info, len = 32) {
  const k = await subtle().importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, k, len * 8));
}

async function seedKey(seed) {
  const priv = await subtle().importKey('pkcs8', new Uint8Array([...ED25519_PKCS8, ...seed]), { name: 'Ed25519' }, true, ['sign']);
  const { x } = await subtle().exportKey('jwk', priv);
  return { priv, spki: bytesToB64(new Uint8Array([...ED25519_SPKI, ...b64ToBytes(x)])) };
}

// secret: b64url(32 B). Returns the AES key for the relay blob, the write seed, the write key (SPKI b64) and the slot.
export async function epochKeys(secret, group, epoch) {
  const ikm = b64ToBytes(secret);
  if (ikm.length !== 32) throw new Error('Clave del grupo inválida.');
  const stateKey = await hkdf(ikm, `via-group-state-key-v1\n${group}\n${epoch}`);
  const writeSeed = await hkdf(ikm, `via-group-write-v1\n${group}\n${epoch}`);
  const slot = await slotFromSeed(await hkdf(ikm, `via-group-slot-v1\n${group}\n${epoch}`));
  const { spki } = await seedKey(writeSeed);
  return { stateKey, writeSeed, writeKey: spki, slot };
}

// An Ed25519 public key as SPKI base64: exactly 44 bytes with the Ed25519 prefix [F-7].
export function isEd25519Spki(key) {
  try {
    const b = b64ToBytes(key);
    return typeof key === 'string' && b.length === 44 && ED25519_SPKI.every((x, i) => b[i] === x) && bytesToB64(b) === key;
  } catch { return false; }
}

export const newSecret = () => b64url(globalThis.crypto.getRandomValues(new Uint8Array(32)));

export async function signWithSeed(seed, message) {
  const { priv } = await seedKey(seed);
  return bytesToB64(new Uint8Array(await subtle().sign({ name: 'Ed25519' }, priv, enc.encode(message))));
}

// ---- relay blob -------------------------------------------------------------------------------------------------
export async function sealBlob(signed, stateKey, slot, version, iv = globalThis.crypto.getRandomValues(new Uint8Array(12))) {
  const k = await subtle().importKey('raw', stateKey, 'AES-GCM', false, ['encrypt']);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(blobAad(slot, version)) }, k, enc.encode(canonical(signed)));
  return { iv: b64url(iv), ct: b64url(new Uint8Array(ct)) };
}

export async function openBlob(blob, stateKey, slot, version) {
  const k = await subtle().importKey('raw', stateKey, 'AES-GCM', false, ['decrypt']);
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: b64ToBytes(blob.iv), additionalData: enc.encode(blobAad(slot, version)) }, k, b64ToBytes(blob.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

// ---- shape -------------------------------------------------------------------------------------------------------
const KEYS = ['epoch', 'group', 'members', 'name', 'nonce', 'owner', 'prev', 'rekey', 'ts', 'v', 'version', 'writeKey'];

function shapeError(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'Estado de grupo inválido.';
  if (Object.keys(s).sort().join() !== KEYS.join()) return 'Estado de grupo con campos inválidos.';
  if (s.v !== 1) return 'Versión de formato desconocida.';
  if (!HEX64.test(s.group) || !HEX64.test(s.owner)) return 'Id de grupo o de dueño inválido.';
  if (typeof s.nonce !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(s.nonce)) return 'Nonce inválido.';
  if (!Number.isSafeInteger(s.version) || s.version < 1) return 'Versión inválida.';
  if (!Number.isSafeInteger(s.epoch) || s.epoch < 1) return 'Número de clave del grupo inválido.';
  if (!Number.isSafeInteger(s.ts) || s.ts < 0) return 'Hora inválida.';
  if (s.version === 1 ? s.prev !== '' : !HEX64.test(s.prev)) return 'Enlace a la versión anterior inválido.';
  if (typeof s.name !== 'string' || !s.name.trim() || s.name !== s.name.trim() || s.name.length > 60) return 'Nombre de grupo inválido.';
  if (!isEd25519Spki(s.writeKey)) return 'Clave de escritura inválida.';
  if (typeof s.rekey !== 'boolean') return 'Marca de cambio de clave inválida.';
  if (!Array.isArray(s.members) || !s.members.length) return 'El grupo no tiene integrantes.';
  if (s.members.length > MAX_MEMBERS) return `Máximo ${MAX_MEMBERS} personas por grupo.`;
  let last = '';
  for (const m of s.members) {
    if (!m || Object.keys(m).sort().join() !== 'account,nick,role,status') return 'Integrante inválido.';
    if (!HEX64.test(m.account) || m.account <= last) return 'Integrantes desordenados o repetidos.';
    if (cleanNick(m.nick) !== m.nick) return 'Apodo de integrante inválido.';
    if (!ROLES.has(m.role) || !STATUSES.has(m.status)) return 'Rol o estado de integrante inválido.';
    last = m.account;
  }
  const owners = s.members.filter((m) => m.role === 'owner');
  if (owners.length !== 1 || owners[0].account !== s.owner || owners[0].status !== 'joined') return 'El dueño debe estar y ser único.';
  return '';
}

// ---- signature ---------------------------------------------------------------------------------------------------
// signed = { state, by: { key, map }, sig }. Returns { ok, signer, nick, revoked } or { ok: false, error }.
// latestMapOf(accountId) → the newest verified map (the inner `map`) I know for that account, or null. An older
// by.map is fine while by.key is still in the newest one; if the device was removed since, the step is `revoked`
// and only stands when a later step by an admin builds on it (verifyChain) [F-1].
export async function verifySigned(signed, { latestMapOf } = {}) {
  const fail = (error) => ({ ok: false, error });
  if (!signed || typeof signed !== 'object' || !signed.by || typeof signed.sig !== 'string') return fail('Versión de grupo sin firma.');
  const err = shapeError(signed.state);
  if (err) return fail(err);
  const account = signed.by.map?.map?.account;
  let signer;
  try { signer = await keyId(account); } catch { return fail('Mapa del firmante inválido.'); }
  const mapRes = await verifyDeviceMap(signed.by.map);
  if (!mapRes.ok) return fail(`Mapa del firmante: ${mapRes.error}`);
  const dev = deviceIn(signed.by.map.map, signed.by.key);
  if (!dev || dev.alg !== 'ed25519') return fail('El equipo que firma no está en su cuenta.');
  if (!(await verifySig(spkiB64(signed.by.key), 'ed25519', signed.sig, stateMessage(signed.state)))) return fail('Firma del grupo inválida.');
  const latest = latestMapOf?.(signer);
  const revoked = Boolean(latest && latest.version > signed.by.map.map.version && !deviceIn(latest, signed.by.key));
  return { ok: true, signer, nick: signed.by.map.map.nick, revoked };
}

// ---- transitions -------------------------------------------------------------------------------------------------
const byAccount = (members) => new Map(members.map((m) => [m.account, m]));
const same = (a, b) => canonical(a) === canonical(b);

// prev: the verified previous state (null for version 1). Returns { ok, state, hash, signer, kind } or { ok:false, error }.
export async function verifyStep(prev, signed, opts = {}) {
  const fail = (error) => ({ ok: false, error });
  const sig = await verifySigned(signed, opts);
  if (!sig.ok) return sig;
  const s = signed.state, { signer, revoked } = sig;
  const N = byAccount(s.members);
  const done = async (kind) => ({ ok: true, kind, state: s, signer, revoked, hash: await stateHash(s) });

  if (!prev) {
    if (s.version !== 1 || s.epoch !== 1) return fail('La creación debe ser la versión 1, con la primera clave del grupo.');
    if (s.group !== (await groupIdOf(s.owner, s.nonce))) return fail('El id del grupo no corresponde a su dueño.');
    if (signer !== s.owner) return fail('Sólo el dueño crea el grupo.');
    if (N.get(signer).nick !== sig.nick) return fail('El apodo del dueño no coincide con su cuenta.');
    if (s.rekey) return fail('Marca de cambio de clave inválida.');
    if (s.members.some((m) => m.account !== s.owner && m.status !== 'invited')) return fail('Al crear, los demás quedan invitados.');
    return done('create');
  }

  if (s.group !== prev.group || s.nonce !== prev.nonce || s.owner !== prev.owner) return fail('Esa versión es de otro grupo.');
  if (s.version !== prev.version + 1) return fail('Versión fuera de orden.');
  if (s.prev !== (await stateHash(prev))) return fail('La versión no sigue a la anterior.');
  if (s.epoch === prev.epoch ? s.writeKey !== prev.writeKey : s.epoch !== prev.epoch + 1 || s.writeKey === prev.writeKey) {
    return fail('Cambio de clave del grupo inválido.');
  }
  const P = byAccount(prev.members), me = P.get(signer);
  if (!me) return fail('Quien firma no es integrante.');
  const removed = [...P.keys()].filter((a) => !N.has(a));
  const added = [...N.keys()].filter((a) => !P.has(a));
  const rekeyed = s.epoch !== prev.epoch;
  // A leave leaves `rekey: true` until an admin bumps the epoch [F-4].
  if (rekeyed && s.rekey) return fail('Marca de cambio de clave inválida.');

  // 1. leave (or decline an invitation). The epoch stays: whoever leaves must not know the next secret, so an admin
  //    rekeys in the following version.
  if (removed.length === 1 && removed[0] === signer && !added.length && s.name === prev.name
    && same(s.members, prev.members.filter((m) => m.account !== signer))) {
    if (signer === prev.owner) return fail('El dueño no puede salir del grupo.');
    if (rekeyed) return fail('Quien sale no puede cambiar la clave del grupo.');
    if (!s.rekey) return fail('Después de una salida hay que cambiar la clave del grupo.');
    return done('leave');
  }
  // Only my own nick changes, and it becomes the nick of my map [F-5].
  if (!added.length && !removed.length && !rekeyed && s.name === prev.name && s.rekey === prev.rekey && N.get(signer)?.nick !== me.nick
    && same(s.members, prev.members.map((m) => (m.account === signer ? { ...m, nick: N.get(signer).nick } : m)))) {
    if (N.get(signer).nick !== sig.nick) return fail('El apodo nuevo no es el de tu cuenta.');
    return done('nick');
  }
  // 2. accept
  if (me.status === 'invited') {
    const want = prev.members.map((m) => (m.account === signer ? { ...m, status: 'joined' } : m));
    if (rekeyed || s.name !== prev.name || s.rekey !== prev.rekey || !same(s.members, want)) return fail('Al aceptar sólo cambia tu estado.');
    return done('accept');
  }
  // 3. edit
  if (me.role !== 'owner' && me.role !== 'admin') return fail('Sólo un admin cambia el grupo.');
  if (removed.length && !rekeyed) return fail('Si quitás a alguien, hay que cambiar la clave del grupo.');
  if (!rekeyed && (prev.rekey || s.rekey)) return fail('Después de una salida hay que cambiar la clave del grupo.');
  const isOwner = signer === prev.owner;
  for (const a of removed) {
    if (a === prev.owner) return fail('Nadie puede quitar al dueño.');
    if (P.get(a).role === 'admin' && !isOwner) return fail('Sólo el dueño quita admins.');
  }
  for (const a of added) {
    const m = N.get(a);
    if (m.status !== 'invited') return fail('Quien entra queda invitado hasta aceptar.');
    if (m.role === 'owner' || (m.role === 'admin' && !isOwner)) return fail('Sólo el dueño nombra admins.');
  }
  for (const [a, m] of N) {
    const o = P.get(a);
    if (!o) continue;
    if (a === prev.owner && !same(m, o)) return fail('Nadie puede cambiar al dueño.');
    if (m.status !== o.status || m.nick !== o.nick) return fail('Un admin no cambia el estado de otro integrante.');
    if (m.role !== o.role && (m.role === 'owner' || ((m.role === 'admin' || o.role === 'admin') && !isOwner))) return fail('Sólo el dueño nombra o quita admins.');
  }
  return done('edit');
}

// Verifies chain[i] step by step on top of `from` (a verified state, or null to start at version 1).
// A step signed by a device that its account removed since stands only if a later step, signed by an owner or admin
// that was not removed, builds on it; it is never accepted as the head [F-1].
export async function verifyChain(chain, { from = null, ...opts } = {}) {
  // The confirmer must already be a joined owner or admin in the state before the first unconfirmed step: someone
  // that step itself (or a later unconfirmed one) made admin cannot vouch for it.
  let cur = from, steps = [], pending = null, before = null;
  for (const signed of chain || []) {
    const r = await verifyStep(cur, signed, opts);
    if (!r.ok) return { ok: false, error: `v${signed?.state?.version ?? '?'}: ${r.error}`, head: from, steps: [] };
    if (r.revoked) { if (!pending) { pending = r.state.version; before = cur; } }
    else if (pending && before && before.members.some((m) => m.account === r.signer && m.status === 'joined' && (m.role === 'owner' || m.role === 'admin'))) { pending = null; before = null; }
    steps.push(r); cur = r.state;
  }
  if (pending) return { ok: false, error: `v${pending}: Firmado por un equipo dado de baja y nadie lo confirmó después.`, head: from, steps: [] };
  return { ok: true, head: cur, steps };
}

// A group message counts if its sender could write at the version it cites AND at my current head: the grace only
// covers versions in flight, never someone removed or demoted since [F-2].
export const canPost = (cited, head, account) => canWrite(cited, account) && canWrite(head, account);

// May `account` write in `state`?
export function canWrite(state, account) {
  const m = (state?.members || []).find((x) => x.account === account);
  return Boolean(m && m.status === 'joined' && WRITERS.has(m.role));
}

// Builds the next state: copies prev, applies patch, sorts members, bumps version and links prev.
export async function nextState(prev, patch = {}) {
  const members = (patch.members || prev.members).map(({ account, nick, role, status }) => ({ account, nick, role, status }))
    .sort((a, b) => (a.account < b.account ? -1 : a.account > b.account ? 1 : 0));
  return { ...prev, ...patch, members, version: prev.version + 1, prev: await stateHash(prev), ts: patch.ts ?? Date.now() };
}

export async function genesis({ owner, nick, name, members = [], secret, nonce, ts = Date.now() }) {
  nonce = nonce || b64url(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  const group = await groupIdOf(owner, nonce);
  const { writeKey } = await epochKeys(secret, group, 1);
  const all = [{ account: owner, nick, role: 'owner', status: 'joined' }, ...members.map((m) => ({ account: m.account, nick: m.nick, role: m.role || 'writer', status: 'invited' }))]
    .sort((a, b) => (a.account < b.account ? -1 : 1));
  return { v: 1, group, nonce, version: 1, prev: '', name: String(name || '').trim().slice(0, 60), owner, epoch: 1, writeKey, rekey: false, members: all, ts };
}
