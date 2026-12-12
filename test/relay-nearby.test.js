// Nearby discovery on the relay (infra/relay/nearby.js through infra/relay/worker.js): same network by default, the
// ~70 km area only for devices that opt in, with names, @nick and public key only, and an area that comes from
// Cloudflare's geolocation alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { loadRelay, memoryStorage } from './helpers/relay-worker.js';
import { addressOf } from '../core/remote-crypto.js';
import { handleNearby, nearbyRoom, cellsAround, homeCell, distanceKm, areaPoint, AREA_PAGE, AREA_RADIUS_KM, NEARBY_TTL_MS } from '../infra/relay/nearby.js';

const pem = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
// Montevideo, Canelones (~30 km), Colonia (~150 km), Buenos Aires (~200 km).
const MVD = { latitude: '-34.9011', longitude: '-56.1645' };
const CANELONES = { latitude: '-34.6500', longitude: '-56.0000' };
const COLONIA = { latitude: '-34.4626', longitude: '-57.8398' };
const device = (name, extra = {}) => ({
  id: `dev-${name}`, nick: name, handle: name, person: `Persona ${name}`, name: `Equipo de ${name}`, device: `Equipo de ${name}`,
  platform: 'darwin', publicKey: pem(), host: '10.0.0.5', port: 47437, address: `dev-${name}`, secured: true, discoverable: true, ...extra,
});
const post = (call, body, ip, cf, headers) => call('/v1/web/nearby', { method: 'POST', body, ip, cf, headers }).then((r) => r.json());

test('same network by default: devices behind one public IP see each other with their LAN address, others do not', async () => {
  const { call } = await loadRelay();
  const a = device('ana'), b = device('beto'), c = device('caro');
  await post(call, a, '198.51.100.10', MVD);
  await post(call, c, '198.51.100.99', MVD);
  const seen = await post(call, b, '198.51.100.10', MVD);
  assert.equal(seen.area, false);
  assert.deepEqual(seen.nearby.map((x) => x.id), ['dev-ana']);
  const [ana] = seen.nearby;
  assert.equal(ana.proximity, 'same_network');
  assert.equal(ana.host, '10.0.0.5');
  assert.equal(ana.port, 47437);
  assert.equal(ana.publicKey, a.publicKey.trim());
  // Same city, other network, no opt-in: nothing.
  assert.deepEqual((await post(call, { ...c }, '198.51.100.99', MVD)).nearby, []);
});

test('area mode lists only opted-in devices, with display name, @nick and public key only', async () => {
  const { call } = await loadRelay();
  const a = device('ana', { area: true }), b = device('beto', { area: true }), quiet = device('quieto'), far = device('lejos', { area: true });
  await post(call, a, '198.51.100.1', MVD);
  await post(call, quiet, '198.51.100.2', MVD);
  await post(call, far, '198.51.100.3', COLONIA);
  const seen = await post(call, b, '198.51.100.4', CANELONES);
  assert.equal(seen.area, true);
  assert.equal(seen.nearby.length, 1, 'quieto did not opt in and lejos is ~150 km away');
  const [ana] = seen.nearby;
  assert.deepEqual(Object.keys(ana).sort(), ['handle', 'id', 'name', 'nick', 'person', 'proximity', 'publicKey', 'source']);
  assert.equal(ana.proximity, 'area');
  assert.equal(ana.name, 'Persona ana');
  assert.equal(ana.nick, 'ana');
  assert.equal(ana.publicKey, a.publicKey.trim());
  assert.equal(ana.id, addressOf(a.publicKey), 'the id is the relay address, never the device id');
  for (const leak of ['host', 'port', 'address', 'device', 'platform', 'secured', 'lat', 'lon', 'seenAt', 'relay']) assert.equal(ana[leak], undefined, leak);
  // A device that did not opt in sees no one from the area, even with the same key material in its request.
  assert.deepEqual((await post(call, quiet, '198.51.100.2', MVD)).nearby, []);
  // Without an Ed25519 key there is no area entry.
  const nokey = await post(call, device('sinclave', { area: true, publicKey: 'not a key' }), '198.51.100.5', MVD);
  assert.equal(nokey.area, false);
});

test('the area comes from request.cf only: client geo headers and body fields are ignored', async () => {
  const { call } = await loadRelay();
  const a = device('ana', { area: true });
  await post(call, a, '198.51.100.1', MVD);
  // A client in Colonia claims to be in Montevideo every way it can.
  const claims = { latitude: MVD.latitude, longitude: MVD.longitude, lat: MVD.latitude, lon: MVD.longitude, geo: MVD, cf: MVD, zone: 'UY:MVD' };
  const spoof = await post(call, device('mentira', { area: true, ...claims }), '198.51.100.9', COLONIA,
    { 'x-via-client-geo': JSON.stringify({ lat: -34.9, lon: -56.16, country: 'UY', colo: 'MVD' }), 'x-via-client-ip': '198.51.100.1' });
  assert.equal(spoof.area, true);
  assert.deepEqual(spoof.nearby, [], 'Colonia is outside the 70 km area and the claimed IP is not used either');
  // Without a Cloudflare position there is no area at all, whatever the client sends.
  const lost = await post(call, device('perdido', { area: true }), '198.51.100.8', {}, { 'x-via-client-geo': JSON.stringify({ lat: -34.9, lon: -56.16 }) });
  assert.equal(lost.area, false);
  assert.deepEqual(lost.nearby, []);
  const src = await fs.readFile(new URL('../infra/relay/worker.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /x-via-client-geo|geo-catalog/);
});

test('area answers are a small capped page and leaving removes the entry at once', async () => {
  const { call } = await loadRelay();
  for (let i = 0; i < AREA_PAGE + 10; i++) await post(call, device(`p${i}`, { area: true }), `198.51.100.${i + 1}`, MVD);
  const me = device('yo', { area: true });
  const seen = await post(call, me, '203.0.113.50', CANELONES);
  assert.equal(seen.nearby.length, AREA_PAGE);
  const target = device('sale', { area: true });
  await post(call, target, '203.0.113.60', MVD);
  assert.ok((await post(call, me, '203.0.113.50', CANELONES)).nearby.some((x) => x.id === addressOf(target.publicKey)));
  // Turning area mode off: one post with leaveArea, no area flag.
  const { area, ...off } = target;
  const left = await post(call, { ...off, leaveArea: true }, '203.0.113.60', MVD);
  assert.equal(left.area, false);
  const after = await post(call, { ...me, id: 'dev-yo-2', publicKey: pem() }, '203.0.113.51', MVD);
  assert.ok(!after.nearby.some((x) => x.id === addressOf(target.publicKey)));
  // Turning discovery off removes both entries.
  const both = device('ambos', { area: true });
  const friend = device('amigo', { area: true });
  await post(call, both, '203.0.113.70', MVD);
  assert.ok((await post(call, friend, '203.0.113.70', MVD)).nearby.some((x) => x.id === 'dev-ambos'));
  await post(call, { id: both.id, publicKey: both.publicKey, discoverable: false }, '203.0.113.70', MVD);
  const nobody = await post(call, friend, '203.0.113.70', MVD);
  assert.ok(!nobody.nearby.some((x) => x.id === 'dev-ambos' || x.id === addressOf(both.publicKey)));
});

test('entries expire after 65 seconds and an empty room deletes itself', async () => {
  const rooms = new Map();
  const room = (name, op) => { if (!rooms.has(name)) rooms.set(name, memoryStorage()); return nearbyRoom(rooms.get(name), op, now); };
  let now = 1_000_000;
  const cf = MVD;
  await handleNearby({ method: 'POST', body: device('ana', { area: true }), ip: '1.2.3.4', cf, secret: 's' }, room, now);
  now += NEARBY_TTL_MS - 1000;
  let seen = await handleNearby({ method: 'POST', body: device('beto', { area: true }), ip: '1.2.3.4', cf, secret: 's' }, room, now);
  assert.equal(seen.nearby.filter((x) => x.proximity === 'same_network').length, 1);
  assert.equal(seen.nearby.filter((x) => x.proximity === 'area').length, 0, 'same person listed once, as same network');
  now += 2000;
  seen = await handleNearby({ method: 'GET', ip: '1.2.3.4', cf, secret: 's' }, room, now);
  assert.deepEqual(seen.nearby.map((x) => x.id), ['dev-beto']);
  now += NEARBY_TTL_MS + 1;
  await handleNearby({ method: 'GET', ip: '1.2.3.4', cf, secret: 's' }, room, now);
  for (const storage of rooms.values()) await nearbyRoom(storage, {}, now);
  assert.ok([...rooms.values()].every((s) => !s.data.has('nearbyPeers')));
});

test('the area grid covers the whole 70 km circle with at most four cells', () => {
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 4000; i++) {
    const p = areaPoint({ latitude: rnd(-84, 84), longitude: rnd(-180, 180) });
    const cells = cellsAround(p);
    assert.ok(cells.length <= 4, `${cells.length} cells at ${p.lat},${p.lon}`);
    assert.ok(cells.includes(homeCell(p)));
    // A point just inside the radius in any direction lands in one of the cells.
    const bearing = rnd(0, 2 * Math.PI);
    const km = rnd(0, AREA_RADIUS_KM - 1);
    const q = { lat: p.lat + (km * Math.cos(bearing)) / 111.32, lon: p.lon + (km * Math.sin(bearing)) / (111.32 * Math.cos((p.lat * Math.PI) / 180)) };
    if (Math.abs(q.lat) >= 90) continue;
    q.lon = ((q.lon + 540) % 360) - 180;
    if (distanceKm(p, q) > AREA_RADIUS_KM) continue;
    assert.ok(cells.includes(homeCell(q)), `${q.lat},${q.lon} near ${p.lat},${p.lon}`);
  }
  assert.equal(areaPoint({}), null);
  assert.equal(areaPoint({ latitude: '0', longitude: '0' }), null);
  assert.deepEqual(areaPoint({ latitude: '-34.9011', longitude: '-56.1645' }), { lat: -34.9, lon: -56.2 });
});

test('the relay no longer serves the geo catalog', async () => {
  const { call } = await loadRelay();
  const r = await call('/v1/web/geo-catalog', { method: 'POST', body: { lat: -34.9, lon: -56.1, id: 'x', optIn: true } });
  assert.equal(r.status, 404);
});

test('desktop sends the area flag only while the person has turned it on, and leaves at once when turned off', async (t) => {
  const { ViaCore } = await import('../core/service.js');
  const osMod = await import('node:os');
  const path = await import('node:path');
  const directory = await fs.mkdtemp(path.join(osMod.tmpdir(), 'via-nearby-area-'));
  const core = new ViaCore({ directory, protect: (text) => Buffer.from(text), unprotect: (data) => data.toString(), peerPort: 0 });
  await core.ready;
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  core.remoteChat.settings = () => ({ endpoint: 'https://relay.test', accessKey: 'T'.repeat(43) });
  const { call } = await loadRelay();
  const sent = [];
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    if (u.pathname !== '/v1/web/nearby') return new Response('{}', { status: 404 });
    const body = JSON.parse(opts.body);
    sent.push(body);
    return call(u.pathname, { method: 'POST', body, ip: '198.51.100.200', cf: CANELONES });
  };
  const friend = device('amiga', { area: true });
  await post(call, friend, '198.51.100.201', MVD);

  assert.equal(core.snapshot().preferences.nearbyArea, false, 'off by default');
  await core.syncRelayNearby(true);
  assert.equal(sent.at(-1).area, undefined);
  assert.equal(sent.at(-1).leaveArea, undefined);
  assert.equal(core.collectNearbyPeers().length, 0);

  await assert.rejects(core.action('discovery.area', { enabled: 'sí' }), /Preferencia inválida/);
  await core.action('discovery.area', { enabled: true });
  assert.equal(core.snapshot().preferences.nearbyArea, true);
  assert.equal(sent.at(-1).area, true);
  const [amiga] = core.collectNearbyPeers();
  assert.equal(amiga.id, addressOf(friend.publicKey));
  assert.equal(amiga.proximity, 'area');
  assert.equal(amiga.host, '');
  assert.equal(amiga.port, 0);

  await core.action('discovery.area', { enabled: false });
  assert.equal(sent.at(-1).area, undefined);
  assert.equal(sent.at(-1).leaveArea, true);
  await core.syncRelayNearby(true);
  assert.equal(sent.at(-1).leaveArea, undefined, 'the leave is sent once');
  assert.equal(core.collectNearbyPeers().length, 0);
  // The friend no longer sees this device either.
  assert.deepEqual((await post(call, friend, '198.51.100.201', MVD)).nearby, []);
});
