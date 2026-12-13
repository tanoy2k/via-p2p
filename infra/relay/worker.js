import { TelegramVault } from './telegram.js';
import { claimAccount, legacyPublish, registerWeb, publicView, recoveryFor, directoryView } from './directory.js';
import { handleNearby, nearbyRoom, NEARBY_TTL_MS } from './nearby.js';
export { TelegramVault };
import { DurableObject } from 'cloudflare:workers';
const enc = new TextEncoder();
const validAddress = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const decode = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const hex = a => [...new Uint8Array(a)].map(v => v.toString(16).padStart(2, '0')).join('');
const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, x-filename'
};
const OFFLINE_PREFIX = 'q:';
// Mailbox envelopes: opaque, sealed to the recipient's mailbox key, deleted on ack or after 7 days.
const MB_PREFIX = 'mb:';
const MB_TTL_MS = 7 * 86400000;
const MB_MAX_ITEMS = 1000;
const MB_MAX_BYTES = 16 * 1024 * 1024;
const MB_MAX_ENVELOPE = 56000;
// Group traffic has its own share of every mailbox and of every sender's day (docs/groups.md §9): a busy group can
// never push out 1:1 messages or account.sync.
const MBG_MAX_ITEMS = 500;
const MBG_PER_SENDER = 100; // group items one sender may hold in one mailbox (a fifth of the share)
const MBG_MAX_BYTES = 8 * 1024 * 1024;
const GQ_MAX_MESSAGES = 6000;
const GQ_MAX_BYTES = 16 * 1024 * 1024;
const OFFLINE_MAX_PACKETS = 200;
const OFFLINE_MAX_BYTES = 2 * 1024 * 1024;
const OFFLINE_TTL_MS = 7 * 86400000;
const jsonCors = (data, status = 200) => Response.json(data, { status, headers: corsHeaders });
// Groups (docs/groups.md §5): one slot per epoch, the last 32 encrypted versions, compare-and-swap on the head.
const GV_PREFIX = 'gv:';
const GROUP_KEEP = 32;
const GROUP_MAX_BLOB = 48 * 1024;
const GROUP_TTL_MS = 90 * 86400000;
const GROUP_SLOTS_PER_DAY = 20;
const ED25519_SPKI_PREFIX = '302a300506032b6570032100';
const b64urlOf = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const isEd25519Spki = (k) => { try { if (typeof k !== 'string' || !/^[A-Za-z0-9+/]{59}=$/.test(k)) return false; const b = decode(k); return b.length === 44 && hex(b.slice(0, 12)) === ED25519_SPKI_PREFIX; } catch { return false; } };
const validBlob = (b) => b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).sort().join() === 'ct,iv'
  && typeof b.iv === 'string' && /^[A-Za-z0-9_-]{16}$/.test(b.iv) && typeof b.ct === 'string' && /^[A-Za-z0-9_-]{24,}$/.test(b.ct) && b.ct.length <= GROUP_MAX_BLOB;
async function groupPutValid({ slot, version, blob, writeKey, sig }) {
  try {
    const h = b64urlOf(await crypto.subtle.digest('SHA-256', enc.encode(`{"ct":${JSON.stringify(blob.ct)},"iv":${JSON.stringify(blob.iv)}}`)));
    const key = await crypto.subtle.importKey('spki', decode(writeKey), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, decode(sig), enc.encode(`via-group-put-v2\n${slot}\n${version}\n${h}\n${writeKey}`));
  } catch { return false; }
}

// Per-connection limits key on the client IP as Cloudflare saw it. Never a client-sent header: anyone could put a
// different IP in every request and walk around the limits. A staging relay can exempt test machines with the
// VIA_LIMIT_EXEMPT_IPS secret (comma list); production never sets it.
function clientIpOf(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const exempt = String(env?.VIA_LIMIT_EXEMPT_IPS || '').split(',').map(x => x.trim()).filter(Boolean);
  return ip && exempt.includes(ip) ? '' : ip;
}

// Legacy account copies (review C1). Older versions kept, per @nick, an `acct:<nick>` object with the account's identity,
// linked peers, channels and message text (key 'account') and a phrase-encrypted seed vault (key 'recoveryVault'). No
// route reads or writes them any more; they are erased when a request names the account and, a few accounts per run,
// by the scheduled sweep below (wrangler.jsonc triggers.crons).
const LEGACY_ACCOUNT_ROUTES = new Set(['/v1/web/account-peers', '/v1/web/recover', '/v1/web/recover-session', '/v1/web/state', '/v1/web/action', '/v1/web/recovery-vault']);
const LEGACY_NICKS_PER_RUN = 25;
const LEGACY_PAGES_PER_RUN = 10; // storage.list pages of 100 keys
// Set once the hub reports the sweep done: later cron runs in this isolate do not wake the hub at all.
let legacySweepDone = false;
const legacyNick = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 200 ? v : '');
async function legacyNickOf(request, url, hub) {
  if (url.pathname === '/v1/web/account-peers') return legacyNick(String(url.searchParams.get('nick') || '').trim().toLowerCase().replace(/^@+/, ''));
  if (url.pathname === '/v1/web/recover' || url.pathname === '/v1/web/recover-session') {
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    return legacyNick(String(body?.nick || body?.handle || '').trim().toLowerCase().replace(/^@+/, ''));
  }
  const tok = request.headers.get('x-via-session') || '';
  if (!tok) return '';
  const r = await hub.fetch(new Request(`https://internal/web/session?token=${encodeURIComponent(tok)}`));
  return r.ok ? legacyNick((await r.json().catch(() => ({})))?.nick) : '';
}
const purgeLegacyAccount = (env, nick) => env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName(`acct:${nick}`))
  .fetch(new Request('https://internal/legacy/purge', { method: 'POST' }))
  .then(r => r.json()).catch(() => ({ deleted: 0 }));

export default {
  async scheduled(controller, env, ctx) {
    if (legacySweepDone) return;
    ctx.waitUntil(env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName('web-auth-hub')).fetch(new Request('https://internal/legacy/sweep', { method: 'POST' }))
      .then(r => r.json()).then(state => { if (state?.done) legacySweepDone = true; }).catch(() => {}));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (request.method === 'GET' && url.pathname === '/health') return jsonCors({ service: 'via-relay', version: 4, offlineStorage: false, retention: 'none', maxFileBytes: 5242880, webrtcSignaling: true, webSync: true, nearbyDiscovery: true, androidOta: true });
    if (request.method === 'GET' && (url.pathname === '/v1/ota/android' || url.pathname === '/v1/ota/android/apk')) {
      if (!env.VIA_RELAY_TOKEN || request.headers.get('authorization') !== `Bearer ${env.VIA_RELAY_TOKEN}`) {
        return jsonCors({ error: 'Acceso no autorizado.' }, 403);
      }
      const repo = env.GITHUB_OTA_REPO || 'tanoy2k/via-p2p';
      const ghHeaders = {
        'user-agent': 'via-relay-ota/1.0',
        'accept': 'application/vnd.github+json'
      };
      const tag = String(url.searchParams.get('tag') || '').trim();
      const relUrl = tag && /^[A-Za-z0-9._-]{1,64}$/.test(tag)
        ? `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`
        : `https://api.github.com/repos/${repo}/releases/latest`;
      const relRes = await fetch(relUrl, { headers: ghHeaders, cf: { cacheTtl: 120 } });
      if (!relRes.ok) {
        if (relRes.status === 404) return jsonCors({ ok: true, release: null });
        return jsonCors({ error: 'No se pudo consultar el último release en GitHub.' }, 502);
      }
      const rel = await relRes.json().catch(() => null);
      const assets = Array.isArray(rel?.assets) ? rel.assets : [];
      const apkAsset = assets.find(a => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url);
      if (url.pathname === '/v1/ota/android/apk') {
        if (!apkAsset) return jsonCors({ error: 'El release no contiene un APK.' }, 404);
        const dlRes = await fetch(apkAsset.browser_download_url, {
          headers: { 'user-agent': 'via-relay-ota/1.0' },
          redirect: 'follow'
        });
        if (!dlRes.ok || !dlRes.body) return jsonCors({ error: 'No se pudo descargar el APK desde GitHub.' }, 502);
        const headers = new Headers(corsHeaders);
        headers.set('content-type', 'application/vnd.android.package-archive');
        headers.set('cache-control', 'no-store');
        const len = dlRes.headers.get('content-length') || (apkAsset.size ? String(apkAsset.size) : '');
        if (len) headers.set('content-length', len);
        headers.set('content-disposition', `attachment; filename="${apkAsset.name}"`);
        return new Response(dlRes.body, { status: 200, headers });
      }
      const manifestAsset = assets.find(a => typeof a?.name === 'string' && ['update.json', 'android-update.json'].includes(a.name.toLowerCase()) && a.browser_download_url);
      if (!apkAsset || !manifestAsset) return jsonCors({ ok: true, release: null });
      const manRes = await fetch(manifestAsset.browser_download_url, {
        headers: { 'user-agent': 'via-relay-ota/1.0' },
        redirect: 'follow',
        cf: { cacheTtl: 120 }
      });
      if (!manRes.ok) return jsonCors({ error: 'No se pudo leer update.json del release.' }, 502);
      const manifest = await manRes.json().catch(() => null);
      if (!manifest || manifest.schema !== 1 || manifest.platform !== 'android' || !/^[a-f0-9]{64}$/.test(String(manifest.sha256 || '')) || !Number.isFinite(manifest.size) || !Number.isFinite(manifest.versionCode)) {
        return jsonCors({ ok: true, release: null });
      }
      return jsonCors({
        ok: true,
        release: {
          ...manifest,
          tag: rel.tag_name || '',
          publishedAt: rel.published_at || '',
          source: 'relay',
          downloadPath: `/v1/ota/android/apk?tag=${encodeURIComponent(rel.tag_name || '')}`
        }
      });
    }
    if (url.pathname.startsWith('/v1/web/')) {
      if (!env.VIA_RELAY_TOKEN || request.headers.get('authorization') !== `Bearer ${env.VIA_RELAY_TOKEN}`) {
        return jsonCors({ error: 'Acceso no autorizado.' }, 403);
      }
      if (url.pathname === '/v1/web/nearby') {
        // Nearby discovery (infra/relay/nearby.js): the network is the IP address Cloudflare saw and the area is
        // Cloudflare's geolocation of it (request.cf). Nothing the client says about either is read.
        const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
        const room = (name, op) => env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName(name))
          .fetch(new Request('https://internal/nearby/room', { method: 'POST', body: JSON.stringify(op) }))
          .then(r => r.json()).catch(() => ({ entries: [] }));
        return jsonCors(await handleNearby({
          method: request.method,
          body: body && typeof body === 'object' ? body : {},
          exclude: url.searchParams.get('exclude') || '',
          ip: clientIpOf(request, env),
          cf: request.cf || null,
          secret: env.VIA_RELAY_TOKEN,
          relay: { endpoint: 'https://via-relay.fitaliano.workers.dev', accessKey: env.VIA_RELAY_TOKEN }
        }, room));
      }
      const hub = env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName('web-auth-hub'));
      // The relay no longer keeps a server-side copy of anyone's account (peers, channels, identity, phrase-encrypted seed
      // vaults): the browser is a real device and gets everything over the encrypted device sync. These legacy routes
      // handed that copy to any session or to anyone with the token (security review C1), so they are closed, and a
      // request that names an account erases what older versions left in its `acct:<nick>` object (see scheduled()).
      if (LEGACY_ACCOUNT_ROUTES.has(url.pathname)) {
        const nick = await legacyNickOf(request, url, hub);
        if (nick) await purgeLegacyAccount(env, nick);
        return jsonCors({ error: 'Vía Web ya no guarda tu cuenta en el servidor. Vinculá este navegador con el QR desde tu app.', gone: true }, 410);
      }
      if (url.pathname === '/v1/web/approve' && request.method === 'POST') {
        const bodyText = await request.text();
        const res = await hub.fetch(new Request('https://internal/web/approve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: bodyText
        }));
        const data = await res.json().catch(() => ({}));
        // Approving a challenge no longer writes any account copy on the relay (review C1).
        return jsonCors(data, res.status);
      }
      if (['/v1/web/issue-session', '/v1/web/sync-approve', '/v1/web/directory-raw'].includes(url.pathname)) return jsonCors({ error: 'No encontrado.' }, 404);
      const subPath = url.pathname.replace(/^\/v1/, '') + url.search;
      return hub.fetch(new Request(`https://internal${subPath}`, {
        method: request.method,
        headers: { 'content-type': 'application/json', 'x-via-client-ip': clientIpOf(request, env) },
        body: request.method === 'POST' ? await request.text() : undefined
      }));
    }
    if (url.pathname.startsWith('/v1/webrtc/')) {
      const m = /^\/v1\/webrtc\/([A-Za-z0-9_-]{8,64})$/.exec(url.pathname);
      if (!m) return jsonCors({ error: 'Sala inválida.' }, 400);
      const protocols = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map(s => s.trim());
      if (!env.VIA_RELAY_TOKEN || !protocols.includes('via.v1') || !protocols.includes(`token.${env.VIA_RELAY_TOKEN}`)) {
        return jsonCors({ error: 'No autorizado.' }, 403);
      }
      return env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName(`rtc:${m[1]}`)).fetch(request);
    }
    if (url.pathname.startsWith('/v1/telegram/')) {
      const route = /^\/v1\/telegram\/([a-f0-9]{64})\/(configure|records\/[a-f0-9-]{36}|snapshots)$/.exec(url.pathname);
      if (!route || request.headers.get('authorization') !== `Bearer ${env.VIA_RELAY_TOKEN}` || !env.VIA_RELAY_TOKEN) {
        return Response.json({ error: 'Acceso no autorizado.' }, { status: 403 });
      }
      const length = Number(request.headers.get('content-length'));
      if (!Number.isInteger(length) || length < 0 || length > 1500000) return Response.json({ error: 'Tamaño inválido.' }, { status: 413 });
      return env.TELEGRAM_VAULT.get(env.TELEGRAM_VAULT.idFromName(route[1])).fetch(request);
    }
    // Encrypted mailbox (docs/mailbox.md): anyone with the deployment key can read a device's published mailbox key;
    // it is signed by that device, and senders check it against the device key they already know.
    const mbKey = /^\/v1\/mailbox\/key\/([a-f0-9]{64})$/.exec(url.pathname);
    if (mbKey) {
      if (!env.VIA_RELAY_TOKEN || request.headers.get('authorization') !== `Bearer ${env.VIA_RELAY_TOKEN}`) return jsonCors({ error: 'Acceso no autorizado.' }, 403);
      return env.MAILBOX.get(env.MAILBOX.idFromName(mbKey[1])).fetch('https://internal/mailbox/key');
    }
    const match = /^\/v1\/connect\/([a-f0-9]{64})$/.exec(url.pathname);
    // The deployment key prevents uninvited clients from consuming the free quota.
    // Never place it in URLs or logs. It is NOT the end-to-end encryption key.
    const protocols = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map(s => s.trim());
    if (!env.VIA_RELAY_TOKEN || !/^[A-Za-z0-9_-]{43}$/.test(env.VIA_RELAY_TOKEN)) return new Response('Relay not configured', { status: 503 });
    if (!match || request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || !protocols.includes('via.v1') || !protocols.includes(`token.${env.VIA_RELAY_TOKEN}`)) return new Response('Not available', { status: 403 });
    return env.MAILBOX.get(env.MAILBOX.idFromName(match[1])).fetch(request);
  }
};
export class Mailbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.quotaCache = null;
    this.quotaPendingMsgs = 0;
    this.quotaPendingBytes = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async consumeQuota(bytes, group = false) {
    const day = Math.floor(Date.now() / 86400000);
    if (!this.quotaCache || this.quotaCache.day !== day) {
      const stored = await this.ctx.storage.get('quota');
      this.quotaCache = stored && stored.day === day ? { gBytes: 0, gMessages: 0, ...stored } : { day, bytes: 0, messages: 0, gBytes: 0, gMessages: 0 };
      this.quotaPendingMsgs = 0;
      this.quotaPendingBytes = 0;
    }
    const [bk, mk, maxB, maxM] = group ? ['gBytes', 'gMessages', GQ_MAX_BYTES, GQ_MAX_MESSAGES] : ['bytes', 'messages', 32 * 1024 * 1024, 12000];
    if (this.quotaCache[bk] + bytes > maxB || this.quotaCache[mk] >= maxM) {
      await this.flushQuota(true);
      return false;
    }
    this.quotaCache[bk] += bytes;
    this.quotaCache[mk] += 1;
    this.quotaPendingMsgs += 1;
    this.quotaPendingBytes += bytes;
    if (this.quotaPendingMsgs >= 20 || this.quotaPendingBytes >= 512 * 1024) {
      await this.flushQuota(true);
    }
    return true;
  }
  async flushQuota(force = false) {
    if (!this.quotaCache || (!force && this.quotaPendingMsgs === 0)) return;
    if (this.quotaPendingMsgs === 0 && this.quotaPendingBytes === 0) return;
    const snapshot = { ...this.quotaCache };
    this.quotaPendingMsgs = 0;
    this.quotaPendingBytes = 0;
    await this.ctx.storage.put('quota', snapshot);
  }
  async drainQueue(ws, attachment) {
    const now = Date.now();
    const entries = await this.ctx.storage.list({ prefix: OFFLINE_PREFIX });
    if (!entries.size) return;
    const toDelete = [];
    for (const [key, item] of entries) {
      if (!item || !item.expiresAt || item.expiresAt <= now) {
        toDelete.push(key);
        continue;
      }
      const permitted = attachment.allowed.includes(item.from) || attachment.allowAnonymous !== false;
      if (!permitted) continue;
      try {
        ws.send(item.raw);
        toDelete.push(key);
      } catch {
        break;
      }
    }
    for (let i = 0; i < toDelete.length; i += 128) {
      await this.ctx.storage.delete(toDelete.slice(i, i + 128));
    }
  }
  async fetch(request) {
    const url = new URL(request.url);
    // Only reachable via an internal DO binding; the public Worker never routes here.
    if (url.pathname === '/mailbox/key') {
      const key = await this.ctx.storage.get('mbkey');
      return key ? jsonCors({ key }) : jsonCors({ error: 'Sin buzón.' }, 404);
    }
    if (url.pathname === '/mailbox/put' && request.method === 'POST') {
      const { from, to, env, group } = await request.json().catch(() => ({}));
      const raw = JSON.stringify(env || null);
      if (!validAddress(from) || !validAddress(to) || !env || env.v !== 1 || env.from !== from || env.to !== to || typeof env.id !== 'string' || env.id.length > 64 || raw.length > MB_MAX_ENVELOPE) return Response.json({ stored: false, reason: 'invalid' }, { status: 400 });
      if (!(await this.ctx.storage.get('mbkey'))) return Response.json({ stored: false, reason: 'no_mailbox' });
      const statKey = group ? 'mbgstat' : 'mbstat';
      const stat = (await this.ctx.storage.get(statKey)) || { count: 0, bytes: 0 };
      if (stat.count >= (group ? MBG_MAX_ITEMS : MB_MAX_ITEMS) || stat.bytes + raw.length > (group ? MBG_MAX_BYTES : MB_MAX_BYTES)) return Response.json({ stored: false, reason: 'full' });
      // Group senders need not be contacts: one sender may hold only a slice of the group share, so a throwaway
      // identity cannot fill it and block everyone else's keys and states.
      const senders = group ? ((await this.ctx.storage.get('mbgfrom')) || {}) : null;
      if (group && (senders[from] || 0) >= MBG_PER_SENDER) return Response.json({ stored: false, reason: 'full' });
      const now = Date.now();
      const key = `${MB_PREFIX}${now.toString(36).padStart(10, '0')}:${env.id}`;
      await this.ctx.storage.put({ [key]: { env, size: raw.length, expiresAt: now + MB_TTL_MS, ...(group ? { g: 1 } : {}) }, [statKey]: { count: stat.count + 1, bytes: stat.bytes + raw.length }, ...(group ? { mbgfrom: { ...senders, [from]: (senders[from] || 0) + 1 } } : {}) });
      const alarm = await this.ctx.storage.getAlarm();
      if (!alarm || alarm > now + MB_TTL_MS) await this.ctx.storage.setAlarm(now + MB_TTL_MS);
      for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.authorized) { try { ws.send(JSON.stringify({ type: 'mailbox.new' })); } catch {} }
      return Response.json({ stored: true });
    }
    if (url.pathname === '/group/get' && request.method === 'POST') {
      const { from = 0 } = await request.json().catch(() => ({}));
      const head = await this.ctx.storage.get('gh');
      if (!head) return Response.json({ head: 0, items: [] });
      const list = await this.ctx.storage.list({ prefix: GV_PREFIX, start: `${GV_PREFIX}${String(from + 1).padStart(12, '0')}`, limit: GROUP_KEEP });
      return Response.json({ head: head.version, items: [...list.values()].map(({ version, blob }) => ({ version, blob })) });
    }
    if (url.pathname === '/group/put' && request.method === 'POST') {
      const p = await request.json().catch(() => ({}));
      if (!validAddress(p.slot) || !Number.isSafeInteger(p.version) || p.version < 1 || !validBlob(p.blob) || !isEd25519Spki(p.writeKey)) return Response.json({ ok: false, reason: 'size' });
      // Check and write as one step: the signature check awaits outside storage, so without this two puts of the
      // same version could both see the old head and both be stored.
      return await this.ctx.blockConcurrencyWhile(async () => {
      const head = await this.ctx.storage.get('gh');
      if (!head && !p.mayCreate) return Response.json({ ok: false, reason: 'rate' });
      if (head && p.writeKey !== head.writeKey) return Response.json({ ok: false, reason: 'auth', head: head.version });
      if (head && p.version !== head.version + 1) return Response.json({ ok: false, reason: 'conflict', head: head.version });
      if (!(await groupPutValid(p))) return Response.json({ ok: false, reason: 'auth', ...(head ? { head: head.version } : {}) });
      const now = Date.now();
      await this.ctx.storage.put({ [`${GV_PREFIX}${String(p.version).padStart(12, '0')}`]: { version: p.version, blob: p.blob }, gh: { version: p.version, writeKey: p.writeKey, lastPut: now } });
      if (p.version > GROUP_KEEP) await this.ctx.storage.delete(`${GV_PREFIX}${String(p.version - GROUP_KEEP).padStart(12, '0')}`);
      await this.ctx.storage.setAlarm(now + GROUP_TTL_MS);
      return Response.json({ ok: true, head: p.version, created: !head });
      });
    }
    if (url.pathname === '/forward' && request.method === 'POST') {
      const data = await request.json();
      if (!data || typeof data !== 'object' || !validAddress(data.from)) {
        return Response.json({ delivered: false, queued: false, reason: 'invalid_sender' }, { status: 400 });
      }
      const serialized = JSON.stringify(data);
      let delivered = false;
      for (const ws of this.ctx.getWebSockets()) {
        const a = ws.deserializeAttachment();
        if (a?.authorized && (a.allowed.includes(data.from) || a.allowAnonymous !== false)) { try { ws.send(serialized); delivered = true; } catch {} }
      }
      // Zero retention: packets for offline recipients are dropped, never stored.
      // Senders keep the message pending and retry when the recipient reconnects.
      if (delivered) return Response.json({ delivered: true, queued: false });
      return Response.json({ delivered: false, queued: false, reason: 'offline' });
    }
    const address = url.pathname.split('/').pop();
    if (!validAddress(address) || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Not found', { status: 404 });
    if (this.ctx.getWebSockets().length >= 3) return new Response('Too many connections', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const nonce = crypto.randomUUID();
    server.serializeAttachment({ address, nonce, created: Date.now(), authorized: false });
    server.send(JSON.stringify({ type: 'challenge', nonce }));
    await this.ctx.storage.setAlarm(Date.now() + 15000);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'via.v1' } });
  }
  async alarm() {
    const now = Date.now();
    const gh = await this.ctx.storage.get('gh');
    if (gh) {
      // A group slot nobody wrote to for 90 days goes away entirely.
      if (gh.lastPut + GROUP_TTL_MS <= now) await this.ctx.storage.deleteAll();
      else await this.ctx.storage.setAlarm(gh.lastPut + GROUP_TTL_MS);
      return;
    }
    let hasPendingAuth = false;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a?.authorized) {
        if (a?.created && now - a.created < 15000) {
          hasPendingAuth = true;
        } else {
          ws.close(1008, 'Authentication timeout');
        }
      }
    }
    const entries = await this.ctx.storage.list({ prefix: OFFLINE_PREFIX });
    const expiredKeys = [];
    let nextExpiry = Infinity;
    for (const [key, item] of entries) {
      if (!item || !item.expiresAt || item.expiresAt <= now) {
        expiredKeys.push(key);
      } else if (item.expiresAt < nextExpiry) {
        nextExpiry = item.expiresAt;
      }
    }
    const boxed = await this.ctx.storage.list({ prefix: MB_PREFIX });
    if (boxed.size) {
      const freed = [];
      for (const [key, item] of boxed) {
        if (!item?.expiresAt || item.expiresAt <= now) { expiredKeys.push(key); freed.push(item); }
        else if (item.expiresAt < nextExpiry) nextExpiry = item.expiresAt;
      }
      if (freed.length) await this.releaseBoxed(freed);
    }
    for (let i = 0; i < expiredKeys.length; i += 128) {
      await this.ctx.storage.delete(expiredKeys.slice(i, i + 128));
    }
    if (hasPendingAuth) {
      await this.ctx.storage.setAlarm(now + 15000);
    } else if (Number.isFinite(nextExpiry)) {
      await this.ctx.storage.setAlarm(nextExpiry);
    }
  }
  async webSocketMessage(ws, raw) {
    try {
      if (typeof raw !== 'string' || enc.encode(raw).length > 61440) throw Error('Size');
      const data = JSON.parse(raw), a = ws.deserializeAttachment();
      if (!a.authorized) {
        if (data.type !== 'auth' || typeof data.publicKey !== 'string' || data.publicKey.length > 256 || typeof data.signature !== 'string' || data.signature.length > 128 || !Array.isArray(data.allowed) || data.allowed.length > 100 || !data.allowed.every(validAddress)) throw Error('Authentication');
        const der = decode(data.publicKey);
        if (hex(await crypto.subtle.digest('SHA-256', der)) !== a.address) throw Error('Identity');
        const key = await crypto.subtle.importKey('spki', der, { name: 'Ed25519' }, false, ['verify']);
        if (!await crypto.subtle.verify('Ed25519', key, decode(data.signature), enc.encode(`via-relay-auth-v1\n${a.address}\n${a.nonce}`))) throw Error('Signature');
        // Replace an older connection only after possession of the identity key is proven.
        for (const old of this.ctx.getWebSockets()) if (old !== ws && old.deserializeAttachment()?.authorized) old.close(1000, 'Reconnected');
        const attachment = { ...a, nonce: undefined, authorized: true, allowed: data.allowed, allowAnonymous: data.allowAnonymous !== false };
        ws.serializeAttachment(attachment);
        // caps: what this relay understands beyond plain relaying; clients only use the mailbox when it is listed.
        ws.send(JSON.stringify({ type: 'ready', caps: ['mailbox1', 'groups1'] }));
        await this.drainQueue(ws, attachment);
        return;
      }
      if (typeof data.type === 'string' && data.type.startsWith('mailbox.')) return await this.mailboxMessage(ws, a, data, raw);
      if (data.type === 'group.put' || data.type === 'group.get') return await this.groupMessage(ws, data, raw);
      if (data.type !== 'relay' || !validAddress(data.to) || (!a.allowed.includes(data.to) && a.allowAnonymous === false) || !data.payload || typeof data.payload !== 'object') throw Error('Destination');
      // Persistent per-device daily budget (batched in memory to minimize SQLite writes); opaque offline packets are bounded and expire automatically.
      const bytes = enc.encode(raw).length;
      const permitted = await this.consumeQuota(bytes);
      if (!permitted) { ws.send(JSON.stringify({ type: 'limited' })); ws.close(1008, 'Daily quota'); return; }
      await this.env.MAILBOX.get(this.env.MAILBOX.idFromName(data.to)).fetch('https://internal/forward', { method: 'POST', body: JSON.stringify({ type: 'relay', from: a.address, payload: data.payload }) });
    } catch { ws.close(1008, 'Invalid relay message'); }
  }
  // The connected device publishes its mailbox key, deposits envelopes for others, and pulls/acks its own.
  async mailboxMessage(ws, a, data, raw) {
    if (data.type === 'mailbox.key') {
      const k = data.key;
      if (!k || k.v !== 1 || k.addr !== a.address || JSON.stringify(k).length > 2600) throw Error('Mailbox key');
      await this.ctx.storage.put('mbkey', k);
      return;
    }
    if (data.type === 'mailbox.put') {
      if (!validAddress(data.to) || !data.env || typeof data.env.id !== 'string') throw Error('Mailbox put');
      const reply = (ok, reason = '') => ws.send(JSON.stringify({ type: 'mailbox.stored', id: data.env.id, to: data.to, ok, ...(reason ? { reason } : {}) }));
      const group = data.kind === 'group';
      if (!(await this.consumeQuota(enc.encode(raw).length, group))) { reply(false, 'quota'); return; }
      const r = await this.env.MAILBOX.get(this.env.MAILBOX.idFromName(data.to)).fetch('https://internal/mailbox/put', { method: 'POST', body: JSON.stringify({ from: a.address, to: data.to, env: data.env, group }) });
      const body = await r.json().catch(() => ({}));
      reply(Boolean(body.stored), body.reason || '');
      return;
    }
    if (data.type === 'mailbox.pull') {
      const now = Date.now();
      const items = await this.ctx.storage.list({ prefix: MB_PREFIX, limit: 100 });
      let sent = 0;
      for (const [key, item] of items) {
        if (!item?.env || item.expiresAt <= now) continue;
        ws.send(JSON.stringify({ type: 'mailbox.item', key, env: item.env }));
        sent++;
      }
      ws.send(JSON.stringify({ type: 'mailbox.end', count: sent, more: items.size >= 100 }));
      return;
    }
    if (data.type === 'mailbox.ack') {
      const keys = Array.isArray(data.keys) ? data.keys.filter(k => typeof k === 'string' && k.startsWith(MB_PREFIX) && k.length < 120).slice(0, 100) : [];
      if (!keys.length) return;
      const found = await this.ctx.storage.get(keys);
      if (!found.size) return;
      await this.ctx.storage.delete([...found.keys()]);
      await this.releaseBoxed([...found.values()]);
      return;
    }
    throw Error('Mailbox');
  }
  // Group slots live in their own object ('group:' + slot). The relay orders and stores; members authorize.
  async groupMessage(ws, data, raw) {
    if (!validAddress(data.slot)) throw Error('Group slot');
    const slotObj = this.env.MAILBOX.get(this.env.MAILBOX.idFromName(`group:${data.slot}`));
    if (data.type === 'group.get') {
      const from = Number.isSafeInteger(data.from) && data.from >= 0 ? data.from : 0;
      const r = await slotObj.fetch('https://internal/group/get', { method: 'POST', body: JSON.stringify({ from }) });
      ws.send(JSON.stringify({ type: 'group.chain', slot: data.slot, ...(await r.json().catch(() => ({ head: 0, items: [] }))) }));
      return;
    }
    const reply = (ok, reason = '', head) => ws.send(JSON.stringify({ type: 'group.stored', slot: data.slot, version: data.version, ok, ...(reason ? { reason } : {}), ...(head !== undefined ? { head } : {}) }));
    if (!Number.isSafeInteger(data.version) || data.version < 1 || !validBlob(data.blob) || !isEd25519Spki(data.writeKey) || typeof data.sig !== 'string' || data.sig.length > 120) { reply(false, 'size'); return; }
    if (!(await this.consumeQuota(enc.encode(raw).length))) { reply(false, 'quota'); return; }
    const day = Math.floor(Date.now() / 86400000);
    const made = (await this.ctx.storage.get('gslots')) || { day, count: 0 };
    const today = made.day === day ? made.count : 0;
    const r = await slotObj.fetch('https://internal/group/put', { method: 'POST', body: JSON.stringify({ slot: data.slot, version: data.version, blob: data.blob, writeKey: data.writeKey, sig: data.sig, mayCreate: today < GROUP_SLOTS_PER_DAY }) });
    const body = await r.json().catch(() => ({}));
    if (body.created) await this.ctx.storage.put('gslots', { day, count: today + 1 });
    reply(Boolean(body.ok), body.reason || '', body.head);
  }
  // Gives back the room that acked or expired envelopes took, in the share (1:1 or group) they used.
  async releaseBoxed(items) {
    const sum = { mbstat: { count: 0, bytes: 0 }, mbgstat: { count: 0, bytes: 0 } };
    const fromGroup = {};
    for (const item of items) {
      const s = sum[item?.g ? 'mbgstat' : 'mbstat']; s.count++; s.bytes += item?.size || 0;
      if (item?.g && item.env?.from) fromGroup[item.env.from] = (fromGroup[item.env.from] || 0) + 1;
    }
    if (Object.keys(fromGroup).length) {
      const senders = (await this.ctx.storage.get('mbgfrom')) || {};
      for (const [f, n] of Object.entries(fromGroup)) { const left = (senders[f] || 0) - n; if (left > 0) senders[f] = left; else delete senders[f]; }
      await this.ctx.storage.put('mbgfrom', senders);
    }
    for (const k of ['mbstat', 'mbgstat']) {
      if (!sum[k].count) continue;
      const stat = (await this.ctx.storage.get(k)) || { count: 0, bytes: 0 };
      await this.ctx.storage.put(k, { count: Math.max(0, stat.count - sum[k].count), bytes: Math.max(0, stat.bytes - sum[k].bytes) });
    }
  }
  async webSocketClose(ws, code, reason) {
    try { await this.flushQuota(true); } catch {}
    try { ws.close(code === 1006 ? 1001 : code, reason); } catch {}
  }
  async webSocketError(ws) {
    try { await this.flushQuota(true); } catch {}
    try { ws.close(1011, 'Connection closed'); } catch {}
  }
}

export class ShareRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/web/')) {
      return this.handleWebSync(url, request);
    }
    // Legacy maintenance (see LEGACY_ACCOUNT_ROUTES). Only the Worker reaches these paths: outside requests map to /web/.
    if (url.pathname === '/legacy/purge' && request.method === 'POST') {
      // Sent only to `acct:<nick>` objects, which held nothing but the legacy account copy and seed vault.
      const keys = await this.ctx.storage.list();
      if (keys.size) await this.ctx.storage.deleteAll();
      return Response.json({ ok: true, deleted: keys.size });
    }
    if (url.pathname === '/legacy/sweep' && request.method === 'POST') {
      return Response.json(await this.sweepLegacy());
    }
    // A nearby room (infra/relay/nearby.js). Only the Worker reaches this path: outside requests map to /web/ only.
    if (url.pathname === '/nearby/room' && request.method === 'POST') {
      const op = await request.json().catch(() => ({}));
      const keep = Math.min(200, Math.max(1, Number(op.keep) || 50));
      const result = await nearbyRoom(this.ctx.storage, { join: op.join, leave: op.leave, keep });
      // The room empties itself once its entries expire, so nothing is kept for a network or an area no one uses.
      if (result.entries.length && !(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + NEARBY_TTL_MS + 1000);
      return Response.json(result);
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return jsonCors({ error: 'WebSocket requerido.' }, 426);
    }
    const existing = this.ctx.getWebSockets();
    if (existing.length >= 24) {
      try { existing[0].close(1000, 'evicted'); } catch {}
    }
    const role = url.searchParams.get('role') === 'receiver' ? 'receiver' : 'sender';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role });
    if (this._pendingRing && Date.now() < this._pendingRing.expiresAt) {
      try { server.send(this._pendingRing.raw); } catch {}
    }
    if (role === 'receiver') {
      for (const ws of this.ctx.getWebSockets()) {
        if (ws !== server && ws.deserializeAttachment()?.role === 'sender') {
          try { ws.send(JSON.stringify({ type: 'peer-joined' })); } catch {}
        }
      }
    }
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'via.v1' } });
  }
  async alarm() {
    if (await this.ctx.storage.get('nearbyPeers')) {
      const { entries } = await nearbyRoom(this.ctx.storage, { keep: 200 });
      if (entries.length) await this.ctx.storage.setAlarm(Date.now() + NEARBY_TTL_MS + 1000);
      return;
    }
    // An empty nearby room, or a share manifest left by the removed /v1/share service (its alarm was set to its expiry).
    await this.ctx.storage.deleteAll();
  }
  async webSocketMessage(ws, raw) {
    try {
      if (typeof raw !== 'string' || raw.length > 65536) return;
      if (raw === 'ping') {
        try { ws.send('pong'); } catch {}
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.type === 'ring') {
          this._pendingRing = { raw, callId: parsed.callId || '', expiresAt: Date.now() + 35000 };
        } else if (parsed?.type === 'cancel' || parsed?.type === 'reject' || parsed?.type === 'answer' || parsed?.type === 'hangup') {
          if (!parsed.callId || !this._pendingRing || this._pendingRing.callId === parsed.callId) {
            this._pendingRing = null;
          }
        }
      } catch {}
      for (const peer of this.ctx.getWebSockets()) {
        if (peer !== ws) {
          try { peer.send(raw); } catch {}
        }
      }
    } catch {}
  }
  webSocketClose(ws, code, reason) { try { ws.close(code === 1006 ? 1001 : code, reason); } catch {} }
  webSocketError(ws) { try { ws.close(1011, 'Connection closed'); } catch {} }
  // In the sign-in hub only (scheduled() in the Worker): walks every @nick the hub has seen (sessions, approved sign-in
  // challenges, directory entries), at most LEGACY_NICKS_PER_RUN accounts and LEGACY_PAGES_PER_RUN pages per run, and
  // erases each one's `acct:<nick>` object. The cursor lives in 'legacyPurge' and is saved after every page, only past
  // the keys whose accounts were erased, so a run cut short loses nothing. Once the walk is done the hub drops its own
  // legacy keys, the old Telegram ID helper's object is emptied, and later runs do nothing.
  async sweepLegacy() {
    const storage = this.ctx.storage;
    const state = (await storage.get('legacyPurge')) || { step: 0, after: '', accounts: 0, erased: 0, keys: 0 };
    if (state.done) return state;
    const prefixes = ['sess:', 'ch:', 'dir:'];
    const seen = new Set();
    let budget = LEGACY_NICKS_PER_RUN;
    for (let pages = 0; pages < LEGACY_PAGES_PER_RUN && state.step < prefixes.length && budget > 0; pages++) {
      const page = await storage.list({ prefix: prefixes[state.step], ...(state.after ? { startAfter: state.after } : {}), limit: 100 });
      const nicks = [];
      let after = state.after;
      let full = false;
      for (const [key, value] of page) {
        const nick = legacyNick(prefixes[state.step] === 'dir:' ? key.slice(4) : value?.nick);
        if (nick && !seen.has(nick)) {
          if (nicks.length >= budget) { full = true; break; }
          seen.add(nick);
          nicks.push(nick);
        }
        after = key;
      }
      const results = await Promise.all(nicks.map(nick => purgeLegacyAccount(this.env, nick)));
      budget -= nicks.length;
      state.accounts += nicks.length;
      state.erased += results.filter(r => r?.deleted > 0).length;
      state.keys += results.reduce((n, r) => n + (Number(r?.deleted) || 0), 0);
      state.after = after;
      if (!full && page.size < 100) { state.step += 1; state.after = ''; }
      await storage.put('legacyPurge', state);
    }
    if (state.step >= prefixes.length) {
      // Older hubs could also hold an account copy of their own (the old /web/sync-approve wrote to whichever object
      // received it).
      state.keys += await storage.delete(['account', 'recoveryVault']);
      // The removed Telegram ID helper kept a reply counter under each chat id it answered; retried until it succeeds.
      const helper = await this.env.TELEGRAM_VAULT.get(this.env.TELEGRAM_VAULT.idFromName('telegram-helper'))
        .fetch(new Request('https://internal/legacy/purge', { method: 'POST' })).then(r => r.json()).catch(() => null);
      if (helper?.ok) {
        state.helperKeys = Number(helper.deleted) || 0;
        state.done = true;
        state.finishedAt = Date.now();
      }
      await storage.put('legacyPurge', state);
    }
    return state;
  }
  async handleWebSync(url, request) {
    const p = url.pathname;
    if (p === '/web/challenge') {
      const id = crypto.randomUUID();
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
      const expiresAt = Date.now() + 120000;
      const wid = url.searchParams.get('wid') || '';
      const wpub = url.searchParams.get('wpub') || '';
      const wname = url.searchParams.get('wname') || 'Vía Web';
      let qrUri = `via://web-login?id=${id}&code=${code}&host=via-p2p.pages.dev`;
      if (wid && wpub) qrUri += `&wid=${encodeURIComponent(wid)}&wpub=${encodeURIComponent(wpub)}&wname=${encodeURIComponent(wname)}`;
      const ch = { id, code, expiresAt, status: 'pending', wid, wpub, wname };
      await this.ctx.storage.put(`ch:${id}`, ch);
      await this.ctx.storage.put(`code:${code}`, id);
      return jsonCors({ id, code, expiresAt, qrUri });
    }
    if (p === '/web/approve' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const rawId = String(body.id || '').trim();
      const rawCode = String(body.code || body.query || '').trim().toUpperCase();
      let ch = rawId ? await this.ctx.storage.get(`ch:${rawId}`) : null;
      if (!ch && rawCode) {
        const mappedId = await this.ctx.storage.get(`code:${rawCode}`);
        if (mappedId) ch = await this.ctx.storage.get(`ch:${mappedId}`);
      }
      if (!ch || ch.expiresAt < Date.now()) return jsonCors({ ok: false, error: 'Desafío vencido o no encontrado.' }, 404);
      const nick = String(body.nick || body.handle || 'usuario').trim().toLowerCase().replace(/^@+/, '');
      const identity = body.identity || {
        person: body.person || body.name || nick || 'Vos',
        handle: nick || 'usuario',
        device: body.device || 'Android'
      };
      const token = 'via_web_' + crypto.randomUUID();
      const peerId = String(body.peerId || (`peer_${nick || 'phone'}`)).trim();
      const phonePeer = {
        id: peerId,
        name: identity.device || 'Android',
        chatAlias: (identity.person && identity.device && identity.person !== identity.device) ? `${identity.person}@${identity.device}` : (identity.person || identity.device || 'Android'),
        platform: 'android',
        online: false,
        publicKey: String(body.publicKey || ''),
        fingerprint: String(body.fingerprint || ''),
        relay: body.relayEndpoint ? { endpoint: String(body.relayEndpoint), accessKey: String(body.relayAccessKey || '') } : null,
        via: { nick, shortHandle: `@${nick}` },
        createdAt: Date.now()
      };
      // Contacts and channels never travel through here any more: a linked device gets them over the encrypted
      // device sync (docs/sync.md). Older approvers may still send them; they are dropped, not stored.
      const syncedPeers = [];
      const syncedChannels = [];
      const allPeers = [phonePeer, ...syncedPeers];
      let webPeerObj = null;
      if (ch.wid && ch.wpub) {
        const rawB64 = ch.wpub.replaceAll('-', '+').replaceAll('_', '/');
        const pad = rawB64.length % 4 === 0 ? '' : '='.repeat(4 - (rawB64.length % 4));
        const pem = `-----BEGIN PUBLIC KEY-----\n${(rawB64 + pad).match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----`;
        webPeerObj = {
          id: ch.wid,
          name: ch.wname || 'Vía Web',
          chatAlias: ch.wname || 'Vía Web',
          platform: 'web',
          online: false,
          publicKey: pem,
          via: { nick, shortHandle: `@${nick}` },
          createdAt: Date.now()
        };
      }
      ch.status = 'approved';
      ch.token = token;
      ch.nick = nick;
      ch.identity = identity;
      ch.peer = phonePeer;
      ch.peers = allPeers;
      ch.channels = syncedChannels;
      ch.linked = body.linked === true;
      await this.ctx.storage.put(`ch:${ch.id}`, ch);
      await this.ctx.storage.put(`sess:${token}`, { token, nick, identity, createdAt: Date.now() });
      // The directory is written only by signed publishes (directory.js), never as a side effect of approving a session.
      return jsonCors({ ok: true, token, nick, identity, peer: phonePeer, peers: allPeers, channels: syncedChannels, webPeer: webPeerObj });
    }
    if (p === '/web/poll') {
      const id = url.searchParams.get('id') || '';
      const ch = id ? await this.ctx.storage.get(`ch:${id}`) : null;
      if (ch && ch.status === 'approved') {
        return jsonCors({ status: 'approved', token: ch.token, identity: ch.identity, linked: Boolean(ch.linked), peer: ch.peer || null, peers: ch.peers || [], channels: ch.channels || [] });
      }
      return jsonCors({ status: (!ch || ch.expiresAt < Date.now()) ? 'expired' : 'pending' });
    }
    if (p === '/web/register' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const r = await registerWeb(directoryView(this.ctx.storage, this.env), body, Date.now(), request.headers.get('x-via-client-ip') || '');
      if (r.status !== 200) return jsonCors(r.body, r.status);
      const nick = r.body.nick;
      const person = String(body.person || body.name || nick).trim().slice(0, 48);
      const device = String(body.device || 'Vía Web').trim().slice(0, 64);
      const token = 'via_web_' + crypto.randomUUID();
      const identity = { person, handle: nick, device };
      await this.ctx.storage.put(`sess:${token}`, { token, nick, identity, createdAt: Date.now() });
      return jsonCors({ ok: true, token, nick, identity: { public: { name: person, id: String(body.address || '').trim() || `web-${nick}` } } });
    }
    if (p === '/web/directory' && request.method === 'POST') {
      // Older Vía: a device publishes its nick signed with its own key.
      const r = await legacyPublish(directoryView(this.ctx.storage, this.env), await request.json().catch(() => ({})));
      return jsonCors(r.body, r.status);
    }
    if (p === '/web/account' && request.method === 'POST') {
      // Identity v2: account-signed claim with the device map (docs/identity.md).
      const body = await request.json().catch(() => ({}));
      const r = await claimAccount(directoryView(this.ctx.storage, this.env), body, Date.now(), request.headers.get('x-via-client-ip') || '');
      if (r.status === 200 && body.session === true) {
        // A browser that signed this map with the account key gets a web session for that @nick.
        const token = 'via_web_' + crypto.randomUUID();
        const identity = { person: String(body.person || r.body.nick).slice(0, 48), handle: r.body.nick, device: String(body.device || 'Vía Web').slice(0, 64) };
        await this.ctx.storage.put(`sess:${token}`, { token, nick: r.body.nick, identity, createdAt: Date.now() });
        return jsonCors({ ...r.body, token, identity });
      }
      return jsonCors(r.body, r.status);
    }
    if (p === '/web/account-recovery') {
      if (request.method !== 'POST') return jsonCors({ error: 'Usá POST.' }, 405);
      const body = await request.json().catch(() => ({}));
      const r = await recoveryFor(directoryView(this.ctx.storage, this.env), body.nick, body.code, Date.now(), request.headers.get('x-via-client-ip') || '');
      return jsonCors(r.body, r.status);
    }
    if (p === '/web/directory') {
      const nick = String(url.searchParams.get('nick') || '').trim().toLowerCase().replace(/^@+/, '');
      if (!nick) return jsonCors({ error: 'Falta @nick.' }, 400);
      const entry = await directoryView(this.ctx.storage, this.env).get(`dir:${nick}`);
      if (!entry) return jsonCors({ ok: false, found: false }, 404);
      return jsonCors({
        ok: true,
        found: true,
        user: {
          ...publicView(entry),
          relay: { endpoint: 'https://via-relay.fitaliano.workers.dev', accessKey: this.env.VIA_RELAY_TOKEN }
        }
      });
    }
    if (p === '/web/session') {
      const tok = url.searchParams.get('token') || '';
      const sess = tok ? await this.ctx.storage.get(`sess:${tok}`) : null;
      if (!sess) return jsonCors({ error: 'Sesión inválida.' }, 401);
      return jsonCors({ ok: true, ...sess });
    }
    return jsonCors({ error: 'Ruta web desconocida.' }, 404);
  }
}
