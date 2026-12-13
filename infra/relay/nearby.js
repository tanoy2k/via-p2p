// Nearby discovery on the relay (docs/identity.md#discovery). Plain functions, so the tests run them without a Worker.
//
// Same network (the default): devices whose requests reach the relay from the same public IP address (a keyed hash
// of it names the room) see each other's names, public key and LAN address and port, which they need to connect.
//
// Area (opt-in, per device): a device that sends `area: true` is also listed in its area, about 70 km around, with its
// display name, @nick and public key only. Its area comes from Cloudflare's geolocation of the request (request.cf),
// never from anything the client sends. Only devices that opted in are listed there, only devices that opted in can
// read it, and one answer carries at most AREA_PAGE of them.

export const NEARBY_TTL_MS = 65000;
export const AREA_RADIUS_KM = 70;
export const AREA_PAGE = 20;
export const NETWORK_KEEP = 50;
export const AREA_KEEP = 200;
const KM_PER_DEG = 111.32;
// Cells are twice the radius wide, so the circle around any point touches at most two bands and two cells per band.
const CELL_KM = 2 * AREA_RADIUS_KM;
const LAT_STEP = CELL_KM / KM_PER_DEG;
const ED25519_SPKI_PREFIX = '302a300506032b6570032100';
const enc = new TextEncoder();
const hex = (a) => [...new Uint8Array(a)].map((v) => v.toString(16).padStart(2, '0')).join('');
const rad = (d) => (d * Math.PI) / 180;
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
const cleanNick = (v) => String(v || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 32);
const normKey = (s) => String(s || '').replace(/\s+/g, '');

export function normalizeNetworkKey(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return 'unknown';
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return ip;
  if (ip.includes(':')) {
    const zoneStripped = ip.split('%')[0];
    const parts = zoneStripped.split('::');
    if (parts.length <= 2) {
      const left = parts[0] ? parts[0].split(':').filter(Boolean) : [];
      const right = parts.length === 2 && parts[1] ? parts[1].split(':').filter(Boolean) : [];
      const fill = parts.length === 2 ? Math.max(0, 8 - (left.length + right.length)) : 0;
      const full = [...left, ...Array(fill).fill('0'), ...right].map((h) => h.padStart(4, '0'));
      if (full.length >= 4) return `v6:${full.slice(0, 4).join(':')}`;
    }
    return `v6:${ip.split(':').slice(0, 4).join(':')}`;
  }
  return ip.slice(0, 64);
}

export async function networkRoom(rawIp, secret) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${normalizeNetworkKey(rawIp)}:via-nearby-v1:${secret || ''}`));
  return `nearby:${hex(digest).slice(0, 24)}`;
}

// The request's position as Cloudflare geolocates its IP address, rounded to 0.1° (about 11 km): the relay keeps
// nothing finer. Null when Cloudflare has no position.
export function areaPoint(cf) {
  const lat = Number(cf?.latitude);
  const lon = Number(cf?.longitude);
  if (cf?.latitude == null || cf?.longitude == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
  return { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 };
}

const bandOf = (lat) => Math.min(Math.floor(180 / LAT_STEP), Math.floor((lat + 90) / LAT_STEP));
const bandEdges = (band) => [band * LAT_STEP - 90, Math.min(90, (band + 1) * LAT_STEP - 90)];
// Columns in a band: each at least CELL_KM wide along the band's edge nearest the pole.
function columns(band) {
  const [lo, hi] = bandEdges(band);
  const edge = Math.min(89.9, Math.max(Math.abs(lo), Math.abs(hi)));
  return Math.max(1, Math.floor((360 * KM_PER_DEG * Math.cos(rad(edge))) / CELL_KM));
}
const column = (lon, n) => ((Math.floor(((lon + 180) / 360) * n) % n) + n) % n;

export function homeCell(point) {
  const band = bandOf(point.lat);
  return `${band}:${column(point.lon, columns(band))}`;
}

// Every cell the AREA_RADIUS_KM circle around the point touches (at most four).
export function cellsAround(point) {
  const dLat = AREA_RADIUS_KM / KM_PER_DEG;
  const lo = Math.max(-90, point.lat - dLat);
  const hi = Math.min(90, point.lat + dLat);
  const cells = new Set();
  for (let band = bandOf(lo); band <= bandOf(hi); band++) {
    const n = columns(band);
    const [bLo, bHi] = bandEdges(band);
    const edge = Math.min(89.9, Math.max(Math.abs(Math.max(lo, bLo)), Math.abs(Math.min(hi, bHi))));
    const dLon = Math.min(180, AREA_RADIUS_KM / (KM_PER_DEG * Math.cos(rad(edge))));
    const width = 360 / n;
    const first = Math.floor((point.lon - dLon + 180) / width);
    const last = Math.floor((point.lon + dLon + 180) / width);
    for (let c = first; c <= last && c - first < n; c++) cells.add(`${band}:${((c % n) + n) % n}`);
  }
  return [...cells];
}

export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

// The relay address of an Ed25519 public key (SHA-256 of its SPKI, as core/remote-crypto.js addressOf): all a stranger
// needs to open a relay chat, so area entries carry it instead of the device id. Empty for anything else.
export async function relayAddress(publicKey) {
  if (typeof publicKey !== 'string' || publicKey.length > 1024) return '';
  let der;
  try { der = Uint8Array.from(atob(publicKey.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0)); } catch { return ''; }
  if (der.length !== 44 || hex(der.slice(0, 12)) !== ED25519_SPKI_PREFIX) return '';
  return hex(await crypto.subtle.digest('SHA-256', der));
}

// What a device on the same network sees: everything it needs to reach this one on the LAN.
export function networkEntry(body, now) {
  const nick = cleanNick(body.nick || body.handle);
  const person = line(body.person, 60);
  const name = line(body.name || body.device || person || (nick ? `@${nick}` : 'Usuario Vía'), 60);
  const port = Number(body.port);
  return {
    id: line(body.id, 80),
    nick,
    handle: nick,
    person,
    name,
    device: line(body.device || name, 60),
    platform: line(body.platform || 'web', 20),
    publicKey: typeof body.publicKey === 'string' && body.publicKey.length <= 1024 ? body.publicKey.trim() : '',
    address: line(body.address, 80),
    host: line(body.host, 64),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 0,
    secured: Boolean(body.secured),
    seenAt: now,
  };
}

// What the area keeps: display name, @nick and public key, keyed by the relay address, plus the rounded position.
export function areaEntry(body, address, point, now) {
  const nick = cleanNick(body.nick || body.handle);
  return {
    id: address,
    name: line(body.person || body.name, 60) || (nick ? `@${nick}` : 'Usuario Vía'),
    nick,
    publicKey: body.publicKey.trim(),
    lat: point.lat,
    lon: point.lon,
    seenAt: now,
  };
}

const publicArea = (e) => ({ id: e.id, name: e.name, person: e.name, nick: e.nick, handle: e.nick, publicKey: e.publicKey, source: 'network', proximity: 'area' });

// One room (a network or an area cell), inside its Durable Object: drops expired entries, applies a join or a leave,
// keeps the newest `keep`. Returns the live entries.
export async function nearbyRoom(storage, { join, leave, keep = NETWORK_KEEP } = {}, now = Date.now()) {
  const peers = { ...((await storage.get('nearbyPeers')) || {}) };
  let dirty = false;
  for (const [key, entry] of Object.entries(peers)) {
    if (!entry?.id || now - (entry.seenAt || 0) > NEARBY_TTL_MS) { delete peers[key]; dirty = true; }
  }
  if (leave && peers[leave]) { delete peers[leave]; dirty = true; }
  if (join?.id) { peers[join.id] = join; dirty = true; }
  let entries = Object.values(peers).sort((a, b) => (b.seenAt || 0) - (a.seenAt || 0));
  if (entries.length > keep) { entries = entries.slice(0, keep); dirty = true; }
  if (dirty) {
    if (entries.length) await storage.put('nearbyPeers', Object.fromEntries(entries.map((x) => [x.id, x])));
    else await storage.delete('nearbyPeers');
  }
  return { entries };
}

// The /v1/web/nearby route. `room(name, op)` runs nearbyRoom in the Durable Object named `name`.
export async function handleNearby({ method, body = {}, exclude = '', ip = '', cf = null, secret = '', relay = null }, room, now = Date.now()) {
  const post = method === 'POST';
  const id = line(body.id, 80);
  const network = await networkRoom(ip, secret);
  const point = post && (body.area === true || body.leaveArea === true || body.discoverable === false) ? areaPoint(cf) : null;
  const address = point ? await relayAddress(body.publicKey) : '';
  const homeArea = point && address ? `nearby-area:${homeCell(point)}` : '';
  if (post && body.discoverable === false) {
    await Promise.all([
      room(network, { leave: id }),
      homeArea ? room(homeArea, { leave: address, keep: AREA_KEEP }) : null,
    ]);
    return { ok: true, enabled: false, area: false, nearby: [] };
  }
  const inArea = Boolean(post && id && body.area === true && homeArea);
  const [net, ...cells] = await Promise.all([
    room(network, post && id ? { join: networkEntry(body, now) } : {}),
    ...(inArea
      ? cellsAround(point).map((cell) => `nearby-area:${cell}`).map((name) => room(name, name === homeArea ? { join: areaEntry(body, address, point, now), keep: AREA_KEEP } : { keep: AREA_KEEP }))
      : homeArea && body.leaveArea === true ? [room(homeArea, { leave: address, keep: AREA_KEEP }).then(() => ({ entries: [] }))] : []),
  ]);
  const ownKey = normKey(body.publicKey);
  const seenIds = new Set([id, exclude].filter(Boolean));
  const seenKeys = new Set(ownKey ? [ownKey] : []);
  const nearby = [];
  const fresh = (e) => {
    const key = normKey(e?.publicKey);
    if (!e?.id || seenIds.has(e.id) || (key && seenKeys.has(key))) return false;
    seenIds.add(e.id);
    if (key) seenKeys.add(key);
    return true;
  };
  for (const e of net?.entries || []) {
    if (fresh(e)) nearby.push({ ...e, source: 'network', proximity: 'same_network', ...(relay ? { relay } : {}) });
  }
  if (inArea) {
    const candidates = cells.flatMap((c) => c?.entries || [])
      .filter((e) => e?.id !== address && Number.isFinite(e?.lat) && distanceKm(point, e) <= AREA_RADIUS_KM)
      .sort((a, b) => (b.seenAt || 0) - (a.seenAt || 0));
    let listed = 0;
    for (const e of candidates) {
      if (listed >= AREA_PAGE) break;
      if (fresh(e)) { nearby.push(publicArea(e)); listed++; }
    }
  }
  return { ok: true, enabled: true, area: inArea, nearby };
}
