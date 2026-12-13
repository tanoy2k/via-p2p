import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { id, digest, equal, createTotp, verifyTotp } from './identity.js';
import { fail, json, readJson, cleanText } from './http-utils.js';
import { assertLive, AGENT_DEFAULT_RPM } from './agent-policy.js';
import { normalizeNick } from './via-uri.js';
import { fetchPublicGifs } from './public-gifs.js';
import { listLocalTelegramGifs, resolveLocalTelegramGifPath } from './telegram-gifs.js';
import { createZipBuffer } from './zip-store.js';
import { publicAddress } from './link-preview.js';
import dns from 'node:dns/promises';

// The cache-busting tag of the bundled UI when the core does not name its version.
const APP_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { return '0.15.0'; } })();

export async function handleLocalRequest(core, req, res, { rendererDir }) {
  const url = new URL(req.url, core.origin);
  const allowedHosts = [`127.0.0.1:${core.localPort}`, `localhost:${core.localPort}`];
  if (!allowedHosts.includes(req.headers.host)) fail('Host inválido.', 403);
  const allowedOrigins = [`http://127.0.0.1:${core.localPort}`, `http://localhost:${core.localPort}`];
  if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) fail('Origen no autorizado.', 403);
  res.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://fonts.gstatic.com https://*.giphy.com https://*.wikimedia.org https://media.tenor.com https://i.imgur.com; connect-src 'self' blob:; media-src 'self' blob: https:; frame-src 'self' blob: https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('referrer-policy', 'no-referrer');
  if (/^\/api\/preview\/[A-Za-z0-9_-]{43}$/.test(url.pathname)) return core.filePreviews.serve(req, res, url.pathname.split('/').pop());

  if (req.method === 'GET' && url.pathname === '/api/export-feed') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    const channelId = (url.searchParams.get('channelId') || '').trim();
    const peerId = (url.searchParams.get('peerId') || '').trim();
    if (!channelId && !peerId) fail('Falta channelId o peerId.', 400);

    const MAX_TOTAL_MEDIA = 250 * 1024 * 1024;
    let totalMediaBytes = 0;
    const zipEntries = [];
    const safeSlug = (s) => String(s || 'feed').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'feed';
    const safeFileName = (s, fallback = 'archivo.bin') => String(s || fallback).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80) || fallback;

    let feedName = channelId || peerId;
    let isOwner = true;
    let messages = [];
    let files = [];

    if (channelId) {
      const ch = (core.state.channels || []).find(c => c && c.id === channelId);
      feedName = ch?.name || (channelId === 'personal' ? 'Espacio privado' : channelId);
      isOwner = Boolean(!ch?.remote);
      messages = ch?.remote
        ? [...(ch.catalog?.messages || [])]
        : (core.state.messages || []).filter(m => m && !m.direct && m.channelId === channelId);
      files = ch?.remote
        ? [...(ch.catalog?.files || [])]
        : (core.state.files || []).filter(f => f && f.channelId === channelId);
    } else {
      const peer = (core.state.peers || []).find(p => p && p.id === peerId);
      feedName = peer?.name || peerId;
      messages = (core.state.messages || []).filter(m => m && m.direct && m.peerId === peerId);
      const fileIds = new Set();
      for (const ev of (core.state.chatEvents || [])) if (ev?.peerId === peerId && ev.fileId) fileIds.add(ev.fileId);
      for (const tr of (core.transfers?.values?.() || [])) if (tr?.peerId === peerId && tr.fileId) fileIds.add(tr.fileId);
      files = (core.state.files || []).filter(f => f && fileIds.has(f.id));
    }

    const exportedFiles = [];
    for (const file of files) {
      let mediaPath = null;
      try {
        const stored = core.storedPath?.(file);
        if (stored && fs.existsSync(stored)) {
          const st = await fsp.stat(stored);
          if (st.isFile() && totalMediaBytes + st.size <= MAX_TOTAL_MEDIA) {
            const buf = await fsp.readFile(stored);
            totalMediaBytes += buf.length;
            mediaPath = `media/${safeFileName(file.id.slice(0, 8) + '-' + file.name, file.id + '.bin')}`;
            zipEntries.push({ name: mediaPath, data: buf });
          }
        }
      } catch {}
      exportedFiles.push({
        id: file.id,
        name: file.name,
        size: file.size || 0,
        mime: file.mime || '',
        createdAt: file.createdAt || 0,
        mediaPath,
      });
    }

    const addedCacheFiles = new Set();
    const exportedMessages = [];
    for (const m of messages) {
      const urlMatch = typeof m.text === 'string' ? m.text.match(/https?:\/\/[^\s<>"')]+/i) : null;
      let linkMeta = m.linkPreview || null;
      const cachedMedia = [];
      if (urlMatch && core.mediaCache) {
        const cached = core.mediaCache.getPreview(urlMatch[0]);
        if (cached) {
          linkMeta = { ...cached };
          if (cached.localThumb && !addedCacheFiles.has(cached.localThumb)) {
            const tPath = core.mediaCache.getThumbPath(path.basename(cached.localThumb));
            if (tPath && fs.existsSync(tPath)) {
              try {
                const buf = await fsp.readFile(tPath);
                if (totalMediaBytes + buf.length <= MAX_TOTAL_MEDIA) {
                  totalMediaBytes += buf.length;
                  const entryPath = `media/thumbs/${path.basename(tPath)}`;
                  zipEntries.push({ name: entryPath, data: buf });
                  addedCacheFiles.add(cached.localThumb);
                  cachedMedia.push(entryPath);
                }
              } catch {}
            }
          }
          const vUrl = cached.videoUrl || cached.video || '';
          if (vUrl && !addedCacheFiles.has(vUrl)) {
            const vPath = core.mediaCache.getMediaPath?.(vUrl);
            if (vPath && fs.existsSync(vPath)) {
              try {
                const st = await fsp.stat(vPath);
                if (st.isFile() && totalMediaBytes + st.size <= MAX_TOTAL_MEDIA) {
                  const buf = await fsp.readFile(vPath);
                  totalMediaBytes += buf.length;
                  const entryPath = `media/videos/${path.basename(vPath)}`;
                  zipEntries.push({ name: entryPath, data: buf });
                  addedCacheFiles.add(vUrl);
                  cachedMedia.push(entryPath);
                }
              } catch {}
            }
          }
        }
      }
      exportedMessages.push({
        id: m.id,
        at: m.at || 0,
        author: m.author || '',
        direction: m.direction || '',
        text: m.text || '',
        pinned: Boolean(m.pinned),
        reactions: m.reactions || null,
        replyTo: m.replyTo || null,
        link: linkMeta,
        cachedMedia,
      });
    }

    const payload = {
      schema: 'via.feed.export/1',
      exportedAt: new Date().toISOString(),
      kind: channelId ? 'channel' : 'direct',
      id: channelId || peerId,
      name: feedName,
      isOwner,
      counts: { messages: exportedMessages.length, files: exportedFiles.length, packagedMedia: zipEntries.length },
      messages: exportedMessages,
      files: exportedFiles,
    };

    const allEntries = [
      { name: 'feed.json', data: Buffer.from(JSON.stringify(payload, null, 2), 'utf8') },
      ...zipEntries,
    ];
    const zipBuf = createZipBuffer(allEntries);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const fileName = `via-${safeSlug(feedName)}-${stamp}.zip`;
    res.writeHead(200, {
      'content-type': 'application/zip',
      'content-length': zipBuf.length,
      'content-disposition': `attachment; filename="${fileName}"`,
      'cache-control': 'no-store',
    });
    res.end(zipBuf);
    return;
  }

  // HITL RBAC + 2FA cryptographic ledger & Vía network certificate receipt routes
  if (url.pathname === '/api/hitl/ledger' && req.method === 'GET') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    return json(res, 200, core.hitlLedger?.getSummary() || { schema: 'via.hitl.ledger/1', chainValid: true, total: 0, entries: [] });
  }
  // Opt-in privacy-safe diagnostics & error trace endpoints
  if (url.pathname === '/api/diagnostics/report' && req.method === 'GET') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    const report = core.diagnostics?.getReport({ optIn: Boolean(core.state.diagnosticsOptIn) }) || { schema: 'via.diagnostics/1', events: [] };
    return json(res, 200, report);
  }
  if (url.pathname === '/api/diagnostics/event' && req.method === 'POST') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    const body = await readJson(req, 16_384).catch(() => ({}));
    const saved = core.diagnostics?.record({
      level: body?.level || 'info',
      category: body?.category || 'ui',
      event: body?.event || 'event',
      host: body?.host || body?.url || '',
      code: body?.code ?? '',
      detail: body?.detail || '',
      durationMs: body?.durationMs ?? null,
      source: 'renderer',
    });
    return json(res, 200, { ok: true, entry: saved });
  }
  if (url.pathname === '/api/diagnostics/clear' && req.method === 'POST') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    core.diagnostics?.clear();
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/diagnostics/optin' && req.method === 'POST') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    const body = await readJson(req, 4096).catch(() => ({}));
    core.state.diagnosticsOptIn = Boolean(body?.optIn);
    core.save();
    return json(res, 200, { ok: true, optIn: core.state.diagnosticsOptIn });
  }

  // Same-origin media proxy for public HTTPS media CDNs (client-IP direct first, proxy fallback if blocked; SSRF-safe)
  if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/api/media-proxy') {
    const rawTarget = (url.searchParams.get('url') || '').trim();
    let target;
    try { target = new URL(rawTarget); } catch { fail('URL inválida.', 400); }
    const h = target.hostname.toLowerCase();
    if (target.protocol !== 'https:' || target.username || target.password || !h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) {
      fail('Origen multimedia no permitido.', 403);
    }
    try {
      const addrs = await dns.lookup(h, { all: true });
      if (!addrs.length || !addrs.every(a => publicAddress(a.address))) fail('Origen multimedia privado bloqueado.', 403);
    } catch (e) {
      if (e?.status === 403) throw e;
      fail('No se pudo resolver el origen multimedia.', 502);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const isImgTarget = /\.(?:jpe?g|png|webp|avif|gif)(?:\?|$)/i.test(target.pathname);
      const headers = {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        accept: isImgTarget ? 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' : '*/*',
        'accept-language': 'es-AR,es;q=0.9,en;q=0.8',
      };
      const rawRef = (url.searchParams.get('ref') || '').trim();
      if (rawRef) {
        try {
          const refUrl = new URL(rawRef);
          if (refUrl.protocol === 'https:' && !refUrl.username && !refUrl.password) {
            headers.referer = refUrl.href;
            // Only send Origin for non-image requests; strict image CDNs reject unexpected Origin on GET
            if (!/\.(?:jpe?g|png|webp|avif|gif)(?:\?|$)/i.test(target.pathname)) {
              headers.origin = refUrl.origin;
            }
          }
        } catch {}
      }
      if (req.headers.range) headers.range = req.headers.range;
      const upstream = await fetch(target.href, { method: req.method, headers, redirect: 'follow', signal: controller.signal });
      clearTimeout(timer);
      if (!upstream.ok && upstream.status !== 206) {
        core.diagnostics?.record?.({ level: 'warn', category: 'media-proxy', event: 'upstream_error', host: h, code: upstream.status });
        res.writeHead(upstream.status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        res.end(`Upstream ${upstream.status}`);
        return;
      }
      const isVttPath = /\.vtt$/i.test(target.pathname);
      const outHeaders = {
        'content-type': isVttPath ? 'text/vtt; charset=utf-8' : (upstream.headers.get('content-type') || 'application/octet-stream'),
        'cache-control': 'public, max-age=1800',
        'cross-origin-resource-policy': 'same-origin',
      };
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const ar = upstream.headers.get('accept-ranges');
      if (cl) outHeaders['content-length'] = cl;
      if (cr) outHeaders['content-range'] = cr;
      if (ar) outHeaders['accept-ranges'] = ar;
      res.writeHead(upstream.status, outHeaders);
      if (req.method === 'HEAD' || !upstream.body) { res.end(); return; }
      const { Readable } = await import('node:stream');
      Readable.fromWeb(upstream.body).pipe(res);
    } catch (err) {
      clearTimeout(timer);
      core.diagnostics?.record?.({ level: 'error', category: 'media-proxy', event: 'fetch_failed', host: h, detail: err?.message || 'error' });
      if (!res.headersSent) { res.writeHead(502); res.end('Proxy error'); }
    }
    return;
  }

  // Persistent local thumbnail cache (never purged by the 3-day heavy media sweep)
  if (req.method === 'GET' && url.pathname.startsWith('/api/cache/thumb/')) {
    const fileName = url.pathname.slice('/api/cache/thumb/'.length);
    const thumbPath = core.mediaCache?.getThumbPath(fileName);
    if (!thumbPath) fail('Miniatura no encontrada.', 404);
    const ext = path.extname(fileName).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : ext === '.avif' ? 'image/avif' : 'image/jpeg';
    const buf = await fsp.readFile(thumbPath);
    res.writeHead(200, { 'content-type': mime, 'content-length': buf.length, 'cache-control': 'public, max-age=31536000, immutable' });
    res.end(buf);
    return;
  }

  // Same-origin streaming proxy + 3-day disk cache for public social CDN videos (Instagram/X)
  if (url.pathname === '/api/link-video' && (req.method === 'GET' || req.method === 'HEAD')) {
    const rawTarget = url.searchParams.get('url') || '';
    let target;
    try { target = new URL(rawTarget); } catch { fail('URL de video inválida.', 400); }
    const h = target.hostname.toLowerCase();
    const allowedCdn = target.protocol === 'https:' && !target.port && !target.username && !target.password
      && (h === 'video.twimg.com' || h.endsWith('.cdninstagram.com') || h.endsWith('.fbcdn.net'));
    if (!allowedCdn) fail('Origen de video no permitido.', 403);

    // 1. Serve instantly from local 3-day media cache with full HTTP Range support if present
    const cachedMedia = core.mediaCache?.getMediaEntry(target.href);
    if (cachedMedia) {
      const total = cachedMedia.size;
      const rangeHeader = String(req.headers.range || '');
      const rm = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
      if (rm) {
        const start = rm[1] ? Math.min(Number(rm[1]), total - 1) : Math.max(0, total - Number(rm[2] || 0));
        const end = rm[2] ? Math.min(Number(rm[2]), total - 1) : total - 1;
        const chunkLen = Math.max(0, end - start + 1);
        res.writeHead(206, {
          'content-type': cachedMedia.contentType,
          'accept-ranges': 'bytes',
          'content-range': `bytes ${start}-${end}/${total}`,
          'content-length': chunkLen,
          'cache-control': 'private, max-age=3600',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(cachedMedia.filePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        'content-type': cachedMedia.contentType,
        'accept-ranges': 'bytes',
        'content-length': total,
        'cache-control': 'private, max-age=3600',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(cachedMedia.filePath).pipe(res);
      return;
    }

    const upHeaders = {
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      'accept': '*/*',
    };
    if (req.headers.range) upHeaders.range = String(req.headers.range);
    const ac = new AbortController();
    const connectTimer = setTimeout(() => ac.abort(), 15000);
    res.on('close', () => { if (!res.writableEnded) { clearTimeout(connectTimer); ac.abort(); } });
    let upstream;
    try {
      upstream = await fetch(target.href, { method: req.method, headers: upHeaders, redirect: 'follow', signal: ac.signal });
    } finally {
      clearTimeout(connectTimer);
    }
    if (!upstream.ok && upstream.status !== 206) { res.writeHead(upstream.status); res.end(); return; }
    // Warm the 3-day disk cache in background for videos <= 120 MiB
    const clHeader = Number(upstream.headers.get('content-length') || 0);
    const crHeader = upstream.headers.get('content-range') || '';
    const totalFromRange = Number((crHeader.match(/\/(\d+)$/) || [])[1] || 0);
    const estTotal = totalFromRange || clHeader;
    if (req.method === 'GET' && estTotal > 0 && estTotal <= 120 * 1024 * 1024) {
      core.mediaCache?.warmMedia(target.href);
    }
    const outHeaders = {
      'content-type': upstream.headers.get('content-type') || 'video/mp4',
      'accept-ranges': upstream.headers.get('accept-ranges') || 'bytes',
      'cache-control': 'private, max-age=300',
    };
    if (upstream.headers.get('content-length')) outHeaders['content-length'] = upstream.headers.get('content-length');
    if (upstream.headers.get('content-range')) outHeaders['content-range'] = upstream.headers.get('content-range');
    res.writeHead(upstream.status, outHeaders);
    if (req.method === 'HEAD' || !upstream.body) { res.end(); return; }
    const reader = upstream.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || res.destroyed) break;
        if (!res.write(value)) await new Promise(r => res.once('drain', r));
      }
    } catch {} finally { try { reader.cancel(); } catch {} if (!res.writableEnded) res.end(); }
    return;
  }

  // Public authentication routes for Vía Web (QR challenge and 2FA TOTP)
  if (url.pathname === '/api/auth/challenge' && req.method === 'GET') {
    const challengeId = id();
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const challenge = {
      id: challengeId,
      code,
      createdAt: Date.now(),
      expiresAt: Date.now() + 120000,
      status: 'pending',
      sessionToken: null
    };
    core.webLoginChallenges.set(challengeId, challenge);
    core.webLoginChallenges.set(challengeId.toLowerCase(), challenge);
    core.webLoginChallenges.set(challengeId.toUpperCase(), challenge);
    core.webLoginChallenges.set(code, challenge);
    core.webLoginChallenges.set(code.toLowerCase(), challenge);
    const hostName = (core.identity?.public?.name || os.hostname() || '').replace(/\.local$/, '');
    const qrData = `via://web-login?id=${challengeId}&code=${code}&host=${encodeURIComponent(hostName)}`;
    const qr = await QRCode.toDataURL(qrData, { margin: 2, width: 280, color: { dark: '#0c0f0c', light: '#ffffff' } });
    return json(res, 200, {
      id: challengeId,
      code,
      qr,
      expiresAt: challenge.expiresAt,
      hasTotp: Boolean(core.identity?.private?.totp)
    });
  }

  if (url.pathname === '/api/auth/poll' && req.method === 'GET') {
    const challengeId = url.searchParams.get('id');
    const challenge = core.webLoginChallenges.get(challengeId);
    if (!challenge || challenge.expiresAt < Date.now()) {
      return json(res, 200, { status: 'expired' });
    }
    if (challenge.status === 'approved' && challenge.sessionToken) {
      core.webLoginChallenges.delete(challenge.id);
      core.webLoginChallenges.delete(challenge.code);
      return json(res, 200, { status: 'approved', token: challenge.sessionToken });
    }
    return json(res, 200, { status: 'pending' });
  }

  if (url.pathname === '/api/auth/approve' && req.method === 'POST') {
    const p = await readJson(req);
    const rawId = String(p.id || p.challengeId || '').trim();
    const rawCode = String(p.code || '').trim().toUpperCase();
    const challenge = (rawId ? (core.webLoginChallenges.get(rawId) || core.webLoginChallenges.get(rawId.toLowerCase()) || core.webLoginChallenges.get(rawId.toUpperCase())) : null)
      || (rawCode ? (core.webLoginChallenges.get(rawCode) || core.webLoginChallenges.get(rawCode.toLowerCase())) : null)
      || core.webLoginChallenges.get(String(p.query || '').trim().toUpperCase());
    if (!challenge || challenge.expiresAt < Date.now()) fail('El código web expiró o no existe.', 404);
    challenge.status = 'approved';
    challenge.sessionToken = core.ownerToken;
    core.audit('Sesión web autorizada desde teléfono / app', `Código ${challenge.code}`);
    return json(res, 200, { ok: true, code: challenge.code, token: challenge.sessionToken });
  }

  if (url.pathname === '/api/auth/totp-login' && req.method === 'POST') {
    core.rate('totp-login', 6);
    const input = await readJson(req);
    const rawNick = cleanText(input.nick || input.handle || '', 32).replace(/^@+/, '').trim();
    const code = String(input.code || '').replace(/\s+/g, '');
    if (rawNick.length < 2 || !/^\d{6}$/.test(code)) {
      fail('Ingresá tu @usuario junto con el código de 6 dígitos del autenticador.', 400);
    }
    if (!core.identity?.private?.totp) {
      fail('No tenés un autenticador 2FA configurado en este equipo. Escaneá el código QR desde tu app Vía.', 400);
    }
    const providedClean = rawNick.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+|[._-]+$/g, '').slice(0, 32);
    const expectedRaw = core.state.chatIdentity?.handle || core.state.chatIdentity?.person || core.me?.name || '';
    const expectedNick = expectedRaw ? normalizeNick(expectedRaw) : '';
    if (providedClean.length < 2 || !expectedNick || providedClean !== expectedNick) {
      fail('El @usuario o el código 2FA son incorrectos.', 401);
    }
    const step = verifyTotp(core.identity.private.totp, code, core.identity.private.lastTotpStep);
    if (step === null) {
      fail('El @usuario o el código 2FA son incorrectos.', 401);
    }
    core.identity.private.lastTotpStep = step;
    await core.vault.save();
    core.audit('Inicio de sesión web con 2FA', `Navegador web autorizado (@${expectedNick})`);
    return json(res, 200, { ok: true, token: core.ownerToken });
  }

  if (url.pathname === '/api/auth/register' && req.method === 'POST') {
    core.rate('auth-register', 10);
    const input = await readJson(req);
    const person = cleanText(input.person || input.name || '', 60);
    const handle = cleanText(input.handle || input.nick || '', 32);
    const device = cleanText(input.device || '', 60);

    if (person || handle || device) {
      core.chat.profile({ person, handle, device });
    }
    // The phrase no longer derives a new device identity (identity v2): protecting the account is a separate step.
    core.audit('Cuenta inicializada vía Onboarding Web', handle ? `@${handle}` : (person || 'Usuario'));
    return json(res, 200, { ok: true, token: core.ownerToken });
  }

  if (url.pathname === '/api/gifs' && req.method === 'GET') {
    core.rate?.('public-gifs', 60);
    const q = url.searchParams.get('q') || '';
    const limit = Number(url.searchParams.get('limit') || 20);
    const scope = url.searchParams.get('scope') || 'trending';
    const country = url.searchParams.get('country') || '';
    const result = await fetchPublicGifs(q, limit, { scope, country });
    return json(res, 200, result);
  }

  if (url.pathname === '/api/link-preview' && req.method === 'GET') {
    core.rate?.('link-preview', 60);
    const target = url.searchParams.get('url') || '';
    const cover = url.searchParams.get('cover') !== '0';
    const detail = url.searchParams.get('detail') === '1';
    if (!target) fail('Falta el parámetro url.', 400);
    const preview = await core.linkPreviews.get(target, detail, cover, false);
    return json(res, 200, preview || { error: 'Sin vista previa' });
  }

  if (req.method === 'GET' && url.pathname === '/api/events') {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-store, must-revalidate',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.write(`event: ready\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
    let debounceTimer = null;
    let closed = false;
    const onChange = () => {
      if (closed || debounceTimer) return;
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (closed || res.writableEnded) return;
        try { res.write(`event: change\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`); } catch {}
      }, 120);
    };
    const keepalive = setInterval(() => {
      if (closed || res.writableEnded) return;
      try { res.write(': keepalive\n\n'); } catch {}
    }, 25000);
    keepalive.unref?.();
    core.on('change', onChange);
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(debounceTimer);
      clearInterval(keepalive);
      core.off('change', onChange);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/telegram-gifs/')) {
    const qTok = url.searchParams.get('token') || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!equal(qTok, core.ownerToken)) fail('Sin autorización.', 401);
    const fileName = decodeURIComponent(url.pathname.slice('/api/telegram-gifs/'.length));
    const filePath = await resolveLocalTelegramGifPath(fileName);
    if (!filePath) fail('GIF no encontrado.', 404);
    const buf = await fsp.readFile(filePath);
    res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': buf.length, 'cache-control': 'private, max-age=3600' });
    res.end(buf);
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    const bearer = (req.headers.authorization || '').replace(/^Bearer /, '')
      || (req.method === 'GET' && url.pathname.startsWith('/api/file/') ? (url.searchParams.get('token') || '') : '');
    if (equal(bearer, core.ownerToken)) {
      if (req.method === 'GET' && url.pathname.startsWith('/api/share-progress/')) {
        const progress = core.sharePreparations.get(url.pathname.split('/').pop());
        if (!progress) fail('Preparación no encontrada.', 404);
        return json(res, 200, progress);
      }
      if (req.method === 'GET' && url.pathname === '/api/telegram-gifs') {
        const limit = Number(url.searchParams.get('limit') || 255);
        const items = await listLocalTelegramGifs(limit);
        return json(res, 200, {
          ok: true,
          count: items.length,
          items: items.map(it => ({
            id: it.id,
            title: it.title,
            previewUrl: `/api/telegram-gifs/${encodeURIComponent(it.id)}?token=${encodeURIComponent(core.ownerToken)}`,
            gifUrl: `/api/telegram-gifs/${encodeURIComponent(it.id)}?token=${encodeURIComponent(core.ownerToken)}`,
            isVideo: true,
          })),
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, core.snapshot());
      if (req.method === 'GET' && url.pathname === '/api/directory/lookup') {
        const nick = String(url.searchParams.get('nick') || '').trim().toLowerCase().replace(/^@+/, '');
        if (!nick) fail('Falta @nick.', 400);
        const cfg = core.remoteChat?.settings?.();
        const endpoint = (cfg?.endpoint || core.remoteChat.defaultsNow().endpoint).replace(/\/+$/, '');
        const accessKey = cfg?.accessKey || core.remoteChat.defaultsNow().accessKey;
        const r = await fetch(`${endpoint}/v1/web/directory?nick=${encodeURIComponent(nick)}`, {
          headers: { authorization: `Bearer ${accessKey}` },
          signal: AbortSignal.timeout(6000)
        }).catch(() => null);
        if (!r) return json(res, 502, { ok: false, found: false });
        const data = await r.json().catch(() => ({ ok: false, found: false }));
        return json(res, r.status, data);
      }
      if (req.method === 'POST' && url.pathname === '/api/action') {
        const input = await readJson(req, 6 * 1024 * 1024);
        const approvalHdr = req.headers['x-via-approval'];
        return json(res, 200, await core.action(input.action, input.payload || {}, approvalHdr));
      }
      if (url.pathname === '/api/channels') {
        if (req.method === 'GET') return json(res, 200, core.state.channels);
        if (req.method === 'POST') {
          const input = await readJson(req, 6 * 1024 * 1024);
          const approvalHdr = req.headers['x-via-approval'];
          return json(res, 201, await core.action('channel.create', input, approvalHdr));
        }
      }
      const chanRoute = /^\/api\/channels\/([A-Za-z0-9_-]{1,100})(?:\/(members)(?:\/([A-Za-z0-9_-]{1,100}))?)?$/.exec(url.pathname);
      if (chanRoute) {
        const [, cid, membersPart, mid] = chanRoute;
        const authHdr = req.headers['x-via-approval'];
        if (!membersPart) {
          if (req.method === 'GET') return json(res, 200, core.channel(cid));
          if (req.method === 'PATCH' || req.method === 'PUT') {
            const input = await readJson(req, 6 * 1024 * 1024);
            return json(res, 200, await core.action('channel.update', { ...input, id: cid }, authHdr));
          }
          if (req.method === 'DELETE') {
            return json(res, 200, await core.action('channel.delete', { id: cid }, authHdr));
          }
        } else if (!mid) {
          if (req.method === 'GET') return json(res, 200, core.channels.summary(core.channel(cid)).members);
          if (req.method === 'POST') {
            const input = await readJson(req, 6 * 1024 * 1024);
            return json(res, 200, await core.action('channel.invite', { ...input, id: cid }, authHdr));
          }
          if (req.method === 'PUT' || req.method === 'PATCH') {
            const input = await readJson(req, 6 * 1024 * 1024);
            return json(res, 200, await core.action('channel.configure', { ...input, id: cid }, authHdr));
          }
        } else {
          if (req.method === 'PATCH' || req.method === 'PUT') {
            const input = await readJson(req, 6 * 1024 * 1024);
            return json(res, 200, await core.action('channel.member.update', { ...input, id: cid, peerId: mid }, authHdr));
          }
          if (req.method === 'DELETE') {
            return json(res, 200, await core.action('channel.member.remove', { id: cid, peerId: mid }, authHdr));
          }
        }
      }
      if (req.method === 'POST' && url.pathname === '/api/upload') {
        core.channel(url.searchParams.get('channel'));
        const result = await core.ingest(req, { channelId: url.searchParams.get('channel'), name: decodeURIComponent(req.headers['x-filename'] || 'archivo'), size: Number(req.headers['content-length']) });
        return json(res, 200, result);
      }
      if (req.method === 'GET' && url.pathname.startsWith('/api/file/')) {
        const resFile = core.resource(url.pathname.split('/').pop());
        if (url.searchParams.get('inline') === '1') {
          const diskPath = core.storedPath(resFile);
          const buf = await fsp.readFile(diskPath);
          const lower = String(resFile.name || '').toLowerCase();
          let ct = 'application/octet-stream';
          if (lower.endsWith('.png') || (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) ct = 'image/png';
          else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) ct = 'image/jpeg';
          else if (lower.endsWith('.webp') || (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP')) ct = 'image/webp';
          else if (lower.endsWith('.gif') || (buf.length > 4 && buf.slice(0, 3).toString() === 'GIF')) ct = 'image/gif';
          res.writeHead(200, { 'content-type': ct, 'content-length': buf.length, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' });
          res.end(buf);
          return;
        }
        return core.serveFile(req, res, resFile);
      }
    } else if (url.pathname.startsWith('/api/bot/v1/')) {
      const bot = core.state.agents.find(agent => agent.bot && !agent.revokedAt && equal(agent.tokenHash, digest(bearer)));
      if (!bot) fail('Bot no autorizado.', 401);
      assertLive(bot);
      core.rate(`bot:${bot.id}`, 120);
      if (url.pathname === '/api/bot/v1/me' && req.method === 'GET') {
        return json(res, 200, { id: bot.id, name: bot.name, channelIds: bot.channelIds, role: bot.allowMessages ? 'editor' : 'reader' });
      }
      const route = /^\/api\/bot\/v1\/channels\/([A-Za-z0-9_-]{1,100})\/(messages|files)$/.exec(url.pathname);
      if (!route || !bot.channelIds.includes(route[1])) fail('Canal fuera del permiso de este bot.', 403);
      if (req.method === 'GET') {
        const values = await core.agentAction(bot, route[2] === 'messages' ? 'list_messages' : 'list_files', { channelId: route[1] });
        const after = Number(url.searchParams.get('after') || 0);
        if (!Number.isFinite(after) || after < 0) fail('Cursor inválido.');
        const afterId = url.searchParams.get('afterId') || '';
        if (afterId && !/^[A-Za-z0-9_-]{1,100}$/.test(afterId)) fail('Cursor inválido.');
        const at = value => value.at || value.createdAt || 0;
        const page = values.filter(value => at(value) > after || at(value) === after && value.id > afterId)
          .sort((a, b) => at(a) - at(b) || a.id.localeCompare(b.id)).slice(0, 200);
        return json(res, 200, page);
      }
      if (req.method === 'POST' && route[2] === 'messages') {
        const input = await readJson(req, 6 * 1024 * 1024);
        if (typeof input.text !== 'string' || input.text.length > 4000) fail('Usá texto de hasta 4000 caracteres.');
        return json(res, 201, await core.agentAction(bot, 'send_message', { channelId: route[1], text: input.text }));
      }
      fail('Método no permitido.', 405);
    } else if (url.pathname === '/api/mcp' && req.method === 'POST') {
      if (core.state.mcpEnabled === false) fail('El servidor MCP local está pausado.', 503);
      const grant = core.state.agents.find(a => !a.revokedAt && equal(a.tokenHash, digest(bearer)));
      if (!grant) fail('Integración no autorizada.', 401);
      assertLive(grant);
      core.rate(`agent:${grant.id}`, grant.requestsPerMinute || AGENT_DEFAULT_RPM);
      const input = await readJson(req, 6 * 1024 * 1024);
      const controller = new AbortController(), disconnect = () => controller.abort(); res.once('close', disconnect);
      try { return json(res, 200, await core.agentAction(grant, input.action, input.payload || {}, { signal: controller.signal })); } finally { res.off('close', disconnect); }
    } else fail('Sesión no autorizada.', 401);
    fail('Ruta no encontrada.', 404);
  }
  if (req.method !== 'GET') fail('Método no permitido.', 405);
  // The app is the v2 screen: the root (and the old /index.html) sends there, keeping the query; browsers carry the
  // #session fragment across the redirect.
  if (url.pathname === '/' || url.pathname === '/index.html') {
    res.writeHead(302, { location: `/v2/${url.search}`, 'cache-control': 'no-store' });
    return res.end();
  }
  const name = (url.pathname === '/v2' || url.pathname === '/v2/') ? 'v2/index.html'
    : (url.pathname === '/landing' || url.pathname === '/landing/') ? 'landing/index.html'
    : url.pathname.slice(1);
  const isStaticAsset = ['web-relay.js', 'webrtc-p2p.js', 'web-mailbox.js', 'vendor/ml-kem.js', 'web-share.js', 'tokens.css', 'manifest.webmanifest', 'brand/wordmark.svg', 'brand/symbol.svg', 'brand/icon-192.png', 'brand/icon-512.png'].includes(name)
    || /^v2\/(?:modules\/)?[A-Za-z0-9._-]+\.(html|css|js|svg)$/.test(name)
    || /^landing\/[A-Za-z0-9._-]+\.(html|css|js|svg|mp4|webm|png)$/.test(name)
    || /^assets\/[A-Za-z0-9._-]+\.(js|css|svg|woff2|png)$/.test(name);
  if (!isStaticAsset) fail('No encontrado.', 404);
  res.setHeader('content-type', name.endsWith('.woff2') ? 'font/woff2' : name.endsWith('.svg') ? 'image/svg+xml' : name.endsWith('.png') ? 'image/png' : name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.webm') ? 'video/webm' : name.endsWith('.css') ? 'text/css' : name.endsWith('.webmanifest') ? 'application/manifest+json; charset=utf-8' : name.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('referrer-policy', 'no-referrer');
  const relayHost = core.network === 'canary' ? 'via-relay-staging.fitaliano.workers.dev' : 'via-relay.fitaliano.workers.dev';
  res.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; frame-src 'self' blob: https:; font-src 'self'; connect-src 'self' blob: https://" + relayHost + " wss://" + relayHost + " https://api.giphy.com; object-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('cache-control', 'no-store');
  const bundledPath = path.join(rendererDir, name);
  const injectAssetVer = (buf) => {
    if (name !== 'v2/index.html') return buf;
    const ver = encodeURIComponent(`${core.version || APP_VERSION}-${Math.floor((core.startedAt || Date.now()) / 1000)}`);
    const html = buf.toString('utf8')
      .replace('href="/tokens.css"', `href="/tokens.css?v=${ver}"`)
      .replace('href="/v2/v2.css"', `href="/v2/v2.css?v=${ver}"`)
      .replace('src="/v2/stickers.js"', `src="/v2/stickers.js?v=${ver}"`)
      .replace('src="/v2/modules/core-api.js"', `src="/v2/modules/core-api.js?v=${ver}"`)
      .replace('src="/v2/modules/agents-ui.js"', `src="/v2/modules/agents-ui.js?v=${ver}"`)
      .replace('src="/v2/modules/rooms-ui.js"', `src="/v2/modules/rooms-ui.js?v=${ver}"`)
      .replace('src="/v2/v2.js"', `src="/v2/v2.js?v=${ver}"`);
    return Buffer.from(html, 'utf8');
  };
  res.end(injectAssetVer(await fsp.readFile(bundledPath)));
}
