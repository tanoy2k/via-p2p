// Vía v2 — Live Core API Bridge (auth via #session= Bearer, snapshot mapper, 2-tier approval retry)
(() => {
  const TOKEN_KEY = 'via_v2_owner_token';
  const PREVIEW_CACHE_KEY = 'via_v2_preview_cache_v5';
  try { localStorage.removeItem('via_v2_preview_cache_v1'); localStorage.removeItem('via_v2_preview_cache_v2'); localStorage.removeItem('via_v2_preview_cache_v3'); localStorage.removeItem('via_v2_preview_cache_v4'); } catch {}
  const PREVIEW_CACHE_MAX = 36;
  const PREVIEW_META_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const PREVIEW_VIDEO_TTL_MS = 12 * 60 * 1000;
  let ownerToken = '';
  let cachedApproval = '';
  let cachedStepupUntil = 0;
  let cachedTrustedUntil = 0;
  let previewCacheMem = null;
  let previewFlushTimer = null;

  function scheduleFlushPreviewCache() {
    if (typeof setTimeout !== 'function') {
      flushPreviewCache();
      return;
    }
    if (previewFlushTimer) return;
    const run = () => {
      previewFlushTimer = null;
      flushPreviewCache();
    };
    if (typeof requestIdleCallback === 'function') {
      previewFlushTimer = setTimeout(() => {
        requestIdleCallback(run, { timeout: 2000 });
      }, 1200);
    } else {
      previewFlushTimer = setTimeout(run, 1500);
    }
  }

  function normalizePreviewCacheKey(rawUrl) {
    try {
      const u = new URL(String(rawUrl || '').trim());
      if (!['http:', 'https:'].includes(u.protocol)) return '';
      const h = u.hostname.toLowerCase();
      for (const k of [...u.searchParams.keys()]) {
        const lk = k.toLowerCase();
        if (
          lk.startsWith('utm_') || lk.startsWith('pf_rd_') || lk.startsWith('pd_rd_')
          || ['ref', 'ref_', 'ref_src', 'ref_url', 'referrer', 'referral', 'fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid', 'msclkid', 'twclid', 'yclid', 'mc_cid', 'mc_eid', '_ga', '_gl', 'si', 'pp', 'feature', 'tracking_id'].includes(lk)
          || (h.includes('instagram.com') && ['igsh', 'igshid', 'dmpr'].includes(lk))
          || ((h.includes('x.com') || h.includes('twitter.com')) && ['s', 't'].includes(lk))
        ) {
          u.searchParams.delete(k);
        }
      }
      let href = u.href;
      if (href.endsWith('?')) href = href.slice(0, -1);
      return href;
    } catch {
      return '';
    }
  }

  function isGenericPlaceholderPreview(meta) {
    if (!meta || typeof meta !== 'object') return true;
    const title = String(meta.title || '').trim();
    const desc = String(meta.description || meta.desc || '').trim();
    const site = String(meta.site || '').trim();
    const url = String(meta.url || '').trim();
    if (meta.image || meta.videoUrl || (Array.isArray(meta.slides) && meta.slides.length) || (Array.isArray(meta.related) && meta.related.length) || (Array.isArray(meta.episodes) && meta.episodes.length)) {
      return false;
    }
    const genericTitles = new Set([
      'Publicación en X',
      'Reel de Instagram',
      'Publicación de Instagram',
      'Instagram',
      'X',
      'X (Twitter)',
      'Video de YouTube',
      'YouTube Short',
      'Video de TikTok',
      'Enlace compartido',
      'Enlace',
    ]);
    if (!title || title === url || title === site || genericTitles.has(title)) return true;
    if (!desc && title.length < 6) return true;
    return false;
  }

  function isRichPreviewPayload(meta) {
    return !isGenericPlaceholderPreview(meta);
  }

  function ensurePreviewCacheLoaded() {
    if (previewCacheMem) return previewCacheMem;
    previewCacheMem = new Map();
    try {
      if (typeof localStorage === 'undefined') return previewCacheMem;
      const raw = localStorage.getItem(PREVIEW_CACHE_KEY);
      if (!raw) return previewCacheMem;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return previewCacheMem;
      const now = Date.now();
      for (const [k, v] of Object.entries(parsed)) {
        if (!v || typeof v !== 'object') continue;
        if (now - Number(v._cachedAt || 0) > PREVIEW_META_TTL_MS) continue;
        previewCacheMem.set(k, v);
        if (previewCacheMem.size >= PREVIEW_CACHE_MAX) break;
      }
    } catch {}
    return previewCacheMem;
  }

  function flushPreviewCache() {
    try {
      if (typeof localStorage === 'undefined' || !previewCacheMem) return;
      const entries = [...previewCacheMem.entries()].sort((a, b) => Number(b[1]._cachedAt || 0) - Number(a[1]._cachedAt || 0));
      const trimmed = entries.slice(0, PREVIEW_CACHE_MAX);
      previewCacheMem = new Map(trimmed);
      const obj = Object.fromEntries(trimmed);
      try {
        localStorage.setItem(PREVIEW_CACHE_KEY, JSON.stringify(obj));
      } catch {
        // QuotaExceededError: drop oldest 35% and retry once
        const smaller = trimmed.slice(0, Math.max(20, Math.floor(trimmed.length * 0.65)));
        previewCacheMem = new Map(smaller);
        localStorage.setItem(PREVIEW_CACHE_KEY, JSON.stringify(Object.fromEntries(smaller)));
      }
    } catch {}
  }

  function compactImgUrl(val) {
    const s = String(val || '');
    if (!s) return '';
    if (s.startsWith('data:') && s.length > 8192) return '';
    return s;
  }

  function getCachedLinkPreview(rawUrl) {
    const key = normalizePreviewCacheKey(rawUrl);
    if (!key) return null;
    const map = ensurePreviewCacheLoaded();
    const hit = map.get(key);
    if (!hit) return null;
    const now = Date.now();
    if (now - Number(hit._cachedAt || 0) > PREVIEW_META_TTL_MS) {
      map.delete(key);
      return null;
    }
    map.delete(key);
    map.set(key, hit);
    const videoFresh = Boolean(hit.videoUrl) && (now - Number(hit._videoCachedAt || 0) < PREVIEW_VIDEO_TTL_MS);
    return {
      ...hit,
      videoUrl: videoFresh ? hit.videoUrl : '',
      qualities: videoFresh ? (hit.qualities || []) : [],
      _videoStale: Boolean(hit.hasVideo || hit.videoUrl) && !videoFresh,
      _fromCache: true,
    };
  }

  function setCachedLinkPreview(rawUrl, meta, isDetail = false, opts = {}) {
    const key = normalizePreviewCacheKey(rawUrl || meta?.url);
    if (!key || !isRichPreviewPayload(meta)) return null;
    const map = ensurePreviewCacheLoaded();
    const prev = map.get(key) || null;
    const now = Date.now();
    if (opts.silent && prev && !isDetail) {
      const sameTitle = (meta.title || '') === (prev.title || '');
      const sameImg = compactImgUrl(meta.image) === (prev.image || '');
      const sameVid = (meta.videoUrl || '') === (prev.videoUrl || '');
      const sameSlides = (Array.isArray(meta.slides) ? meta.slides.length : 0) === (Array.isArray(prev.slides) ? prev.slides.length : 0);
      const sameRel = (Array.isArray(meta.related) ? meta.related.length : 0) === (Array.isArray(prev.related) ? prev.related.length : 0);
      if (sameTitle && sameImg && sameVid && sameSlides && sameRel && (now - Number(prev._cachedAt || 0) < 10 * 60 * 1000)) {
        return prev;
      }
    }
    const base = prev || {};
    const rawSlideList = Array.isArray(meta.slides) && meta.slides.length
      ? meta.slides
      : (Array.isArray(meta.media) && meta.media.length ? meta.media : []);
    const incomingSlides = rawSlideList.length
      ? rawSlideList.slice(0, 12).map(s => ({
          kind: s.kind === 'player' ? 'embed' : (s.kind || 'image'),
          src: compactImgUrl(s.src || s.url || s.poster),
          poster: compactImgUrl(s.poster),
          alt: s.alt || '',
        })).filter(s => s.src || s.poster)
      : [];
    const baseSlides = Array.isArray(base.slides) ? base.slides : [];
    const incomingAddsVideo = incomingSlides.some(s => s.kind === 'video') && !baseSlides.some(s => s.kind === 'video');
    const cleanSlides = (incomingSlides.length && (incomingSlides.length >= baseSlides.length || incomingAddsVideo))
      ? incomingSlides
      : (baseSlides.length ? baseSlides : incomingSlides);
    const nextVideo = meta.videoUrl || '';
    const merged = {
      url: key,
      site: meta.site || base.site || '',
      author: meta.author || base.author || '',
      title: meta.title || base.title || '',
      desc: meta.description || meta.desc || base.desc || '',
      description: meta.description || meta.desc || base.description || base.desc || '',
      image: compactImgUrl(meta.image) || base.image || '',
      avatar: compactImgUrl(meta.avatar || meta.favicon) || base.avatar || '',
      hasVideo: Boolean(meta.hasVideo || nextVideo || base.hasVideo),
      duration: Number(meta.duration || base.duration || 0) || 0,
      videoUrl: nextVideo || base.videoUrl || '',
      embedUrl: meta.embedUrl || base.embedUrl || '',
      qualities: Array.isArray(meta.qualities) && meta.qualities.length ? meta.qualities.slice(0, 6) : (base.qualities || []),
      subtitles: Array.isArray(meta.subtitles) && meta.subtitles.length ? meta.subtitles.slice(0, 6) : (base.subtitles || []),
      slides: cleanSlides,
      related: Array.isArray(meta.related) && meta.related.length ? meta.related.slice(0, 12) : (base.related || []),
      comments: Array.isArray(meta.comments) && meta.comments.length ? meta.comments.slice(0, 12) : (base.comments || []),
      episodes: Array.isArray(meta.episodes) && meta.episodes.length ? meta.episodes.slice(0, 12) : (base.episodes || []),
      clean: true,
      _hydrated: true,
      _detailLoaded: Boolean(isDetail || meta._detailLoaded || base._detailLoaded),
      _cachedAt: now,
      _videoCachedAt: nextVideo ? now : Number(base._videoCachedAt || 0),
    };
    map.delete(key);
    map.set(key, merged);
    while (map.size > PREVIEW_CACHE_MAX) map.delete(map.keys().next().value);
    scheduleFlushPreviewCache();
    return merged;
  }

  function captureOwnerToken() {
    try {
      const hash = String(location.hash || '');
      const m = /(?:^|[#&])session=([A-Za-z0-9._-]{16,})/.exec(hash);
      if (m && m[1]) {
        ownerToken = m[1];
        sessionStorage.setItem(TOKEN_KEY, ownerToken);
        localStorage.setItem(TOKEN_KEY, ownerToken);
        localStorage.setItem('via-session', ownerToken);
        const cleaned = hash.replace(/([#&])?session=[A-Za-z0-9._-]+/, '').replace(/^#&/, '#').replace(/^#$/, '');
        history.replaceState(null, '', location.pathname + location.search + cleaned);
      } else {
        ownerToken = sessionStorage.getItem(TOKEN_KEY)
          || localStorage.getItem(TOKEN_KEY)
          || sessionStorage.getItem('via-session')
          || localStorage.getItem('via-session')
          || '';
      }
    } catch {}
    return ownerToken;
  }

  captureOwnerToken();

  function getOwnerToken() {
    return ownerToken || captureOwnerToken();
  }

  function setOwnerToken(tok) {
    ownerToken = String(tok || '').trim();
    try {
      if (ownerToken) {
        sessionStorage.setItem(TOKEN_KEY, ownerToken);
        localStorage.setItem(TOKEN_KEY, ownerToken);
        localStorage.setItem('via-session', ownerToken);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('via-session');
      }
    } catch {}
    return ownerToken;
  }

  function u8ToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToU8(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function u8ToB64Url(bytes) {
    return u8ToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  // After a QR approval: become a device of that account if the approver signed this browser in (docs/sync.md §5).
  async function adoptLinkedAccount(pd) {
    const nick = String(pd?.identity?.handle || '').replace(/^@+/, '');
    if (!pd?.linked || !nick || !window.viaBrowserCore?.link) return false;
    return window.viaBrowserCore.link(nick).catch(() => false);
  }
  async function getWebQrChallengeParams() {
    if (window.viaAndroidCore) return null;
    try {
      let stored = null;
      try {
        const raw = localStorage.getItem('via_web_keypair') || localStorage.getItem('via_web_keypair_v1');
        if (raw) stored = JSON.parse(raw);
      } catch {}
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const deviceName = /Mac|Macintosh/i.test(ua) ? 'Vía Web (Mac)' : (/Win/i.test(ua) ? 'Vía Web (Windows)' : (/Android/i.test(ua) ? 'Vía Web (Android)' : 'Vía Web'));
      // A browser that can be a real device shows its own device key: the approving device signs it into the account.
      if (window.viaBrowserCore?.eligible?.() && window.ViaWebKey) {
        const k = await window.ViaWebKey.get();
        if (k?.sessions) return { wid: k.address, wpub: u8ToB64Url(new Uint8Array(k.spki)), wname: deviceName };
      }
      if (stored?.id && stored?.spkiB64) {
        const spki = b64ToU8(stored.spkiB64);
        return { wid: stored.id, wpub: stored.spkiB64Url || u8ToB64Url(spki), wname: deviceName };
      }
      if (crypto?.subtle) {
        const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
        const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
        const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
        const wid = crypto.randomUUID();
        const wpub = u8ToB64Url(spki);
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', spki));
        const address = Array.from(digest.slice(0, 16)).map(b => b.toString(16).padStart(2, '0')).join('');
        const pemBody = u8ToB64(spki).replace(/(.{64})/g, '$1\n').trim();
        const record = {
          id: wid,
          pkcs8B64: u8ToB64(pkcs8),
          spkiB64: u8ToB64(spki),
          publicKeyPem: `-----BEGIN PUBLIC KEY-----\n${pemBody}\n-----END PUBLIC KEY-----`,
          spkiB64Url: wpub,
          address,
        };
        try { localStorage.setItem('via_web_keypair', JSON.stringify(record)); } catch {}
        return { wid, wpub, wname: deviceName };
      }
    } catch {}
    return null;
  }

  let webAutoRegPromise = null;
  async function ensureWebAutostartSession() {
    if (getOwnerToken() || window.viaAndroidCore) return getOwnerToken();
    const qs = new URLSearchParams(location.search || '');
    const rawNick = String(qs.get('nick') || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
    if (!rawNick || qs.get('autostart') !== '1') return '';
    if (webAutoRegPromise) return webAutoRegPromise;
    webAutoRegPromise = (async () => {
      try {
        const { address } = await window.ViaWebKey.get();
        const tryReg = async (handle) => {
          const proof = await window.ViaWebKey.registerProof(handle);
          const r = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ person: handle, handle, device: 'Vía Web', ...proof }),
          });
          const d = await r.json().catch(() => ({}));
          return { ok: r.ok, status: r.status, data: d };
        };
        let res = await tryReg(rawNick);
        if (!res.ok && res.status === 409) {
          const suffixed = `${rawNick.slice(0, 19)}-${String(address).slice(0, 4)}`;
          res = await tryReg(suffixed);
        }
        if (res.ok && res.data?.token) {
          setOwnerToken(res.data.token);
          const finalNick = res.data.nick || rawNick;
          try {
            localStorage.setItem('via_last_nick', finalNick);
            localStorage.setItem('via_local_identity', JSON.stringify({ person: finalNick, handle: finalNick, device: 'Vía Web' }));
          } catch {}
          qs.delete('nick');
          qs.delete('autostart');
          const nextSearch = qs.toString() ? `?${qs.toString()}` : '';
          history.replaceState(null, '', location.pathname + nextSearch + location.hash);
          return res.data.token;
        }
      } catch {}
      return '';
    })().finally(() => { webAutoRegPromise = null; });
    return webAutoRegPromise;
  }

  function authHeaders(extra = {}) {
    const tok = getOwnerToken();
    return {
      accept: 'application/json',
      ...(tok ? { authorization: `Bearer ${tok}` } : {}),
      ...extra,
    };
  }

  // In a browser, Vía Web is its own device (modules/browser-core.js): state lives here, not on the relay.
  async function browserCore() {
    const bc = window.viaBrowserCore;
    if (!bc?.eligible?.()) return null;
    await bc.start().catch(() => false);
    return bc.active ? bc : null;
  }

  async function fetchCoreState() {
    const bc = await browserCore();
    if (bc) return bc.getState();
    if (window.viaAndroidCore?.getStateJson) {
      try {
        const raw = window.viaAndroidCore.getStateJson();
        if (raw) return JSON.parse(raw);
      } catch {}
    }
    let tok = getOwnerToken();
    if (!tok) tok = await ensureWebAutostartSession();
    if (!tok) return null;
    try {
      const res = await fetch('/api/state', { headers: authHeaders() });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  let stepUpHandler = null;
  let cachedNativeAuth = { available: false, enabled: false, checked: false, label: 'Biometría del sistema' };

  function detectNativeAuthLabel() {
    const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
    if (/Windows/i.test(ua)) return 'Windows Hello';
    if (/Mac|Darwin/i.test(ua)) return 'Touch ID';
    return 'Biometría del sistema';
  }

  function setStepUpHandler(fn) {
    stepUpHandler = typeof fn === 'function' ? fn : null;
  }

  function setCachedApproval(approval, stepupUntilMs = 0, trustedUntilMs = 0) {
    cachedApproval = String(approval || '');
    cachedStepupUntil = Number(stepupUntilMs || (cachedApproval ? Date.now() + 5 * 60000 : 0));
    cachedTrustedUntil = Number(trustedUntilMs || cachedStepupUntil);
  }

  async function getNativeAuthStatus(force = false) {
    if (cachedNativeAuth.checked && !force) return cachedNativeAuth;
    const label = detectNativeAuthLabel();
    const statusFn = window.viaDesktop?.systemAuthStatus;
    try {
      const st = statusFn
        ? await statusFn()
        : (getOwnerToken() ? await (await fetch('/api/system-auth/status', { headers: authHeaders() })).json().catch(() => null) : null);
      if (st && typeof st === 'object') {
        cachedNativeAuth = {
          available: Boolean(st.available),
          enabled: Boolean(st.enabled),
          checked: true,
          label: st.label || label,
        };
        return cachedNativeAuth;
      }
    } catch {}
    cachedNativeAuth = { available: false, enabled: false, checked: true, label };
    return cachedNativeAuth;
  }

  async function configureNativeAuth(enabled) {
    const cfgFn = window.viaDesktop?.systemAuthConfigure;
    if (!cfgFn) throw new Error('La autenticación nativa del sistema no está disponible en este entorno.');
    const res = await cfgFn({ enabled: Boolean(enabled) });
    if (res?.approval) {
      setCachedApproval(res.approval, res.stepupUntil || (Date.now() + 5 * 60000), res.trustedUntil);
    }
    cachedNativeAuth = {
      ...cachedNativeAuth,
      available: true,
      enabled: Boolean(enabled),
      checked: true,
      label: cachedNativeAuth.label || detectNativeAuthLabel(),
    };
    return res;
  }

  function isSecondFactorError(err) {
    if (!err) return false;
    const msg = String(err.message || '');
    const code = String(err.code || '');
    return code === 'FRESH_VERIFICATION'
      || /Activ[aá]\s+el\s+segundo\s+factor/i.test(msg)
      || /Confirm[aá]\s+esta\s+operaci[oó]n\s+con\s+tu\s+autenticador/i.test(msg)
      || /verificaci[oó]n\s+reciente/i.test(msg)
      || /segundo\s+factor/i.test(msg);
  }

  async function unlockBiometricIfAvailable() {
    const unlockFn = window.viaDesktop?.systemAuthUnlock;
    try {
      const st = await getNativeAuthStatus();
      if (!st.available || !st.enabled) return null;
      const issued = unlockFn
        ? await unlockFn()
        : await (await fetch('/api/system-auth/unlock', { method: 'POST', headers: authHeaders() })).json().catch(() => null);
      if (issued?.approval) {
        setCachedApproval(issued.approval, issued.stepupUntil, issued.trustedUntil);
        return issued;
      }
    } catch {}
    return null;
  }

  // window.viaAndroidCore.callActionAsync(id, action, payload) answers through window.__viaAndroidDone(id, json).
  const androidPending = new Map();
  window.__viaAndroidDone = (id, json) => { const done = androidPending.get(id); if (done) { androidPending.delete(id); done(json); } };
  function androidAsync(action, payloadJson) {
    const id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      androidPending.set(id, resolve);
      try { window.viaAndroidCore.callActionAsync(id, action, payloadJson); }
      catch (err) { androidPending.delete(id); resolve(JSON.stringify({ error: err?.message || 'No se pudo completar la acción.' })); }
    });
  }

  async function callCoreAction(action, payload = {}, opts = {}) {
    const invokeOnce = async (approval) => {
      const bc = await browserCore();
      if (bc) return bc.action(String(action), payload || {});
      if (window.viaAndroidCore?.callActionJson) {
        const sendPayload = approval ? { ...(payload || {}), _approval: approval } : (payload || {});
        // The async bridge keeps the WebView alive while the action waits on the network (group changes can take
        // several seconds); older builds only have the blocking call.
        const raw = window.viaAndroidCore.callActionAsync
          ? await androidAsync(String(action), JSON.stringify(sendPayload))
          : window.viaAndroidCore.callActionJson(String(action), JSON.stringify(sendPayload));
        const data = JSON.parse(raw || '{}');
        if (data.error) {
          const err = new Error(data.error);
          err.status = Number(data.status || (isSecondFactorError({ message: data.error }) ? 403 : 400));
          err.code = data.code || '';
          if (data.details && typeof data.details === 'object') err.details = data.details;
          throw err;
        }
        return data;
      }
      const tok = getOwnerToken();
      if (!tok) throw new Error('Sesión local no conectada (modo vista previa).');
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: authHeaders({
          'content-type': 'application/json',
          ...(approval ? { 'x-via-approval': approval } : {}),
        }),
        body: JSON.stringify({ action, payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Error ${res.status}`);
        err.status = res.status;
        err.code = data.code || '';
        if (data.details && typeof data.details === 'object') err.details = data.details;
        throw err;
      }
      return data;
    };

    const currentApproval = opts.approval || (cachedTrustedUntil > Date.now() ? cachedApproval : '');
    try {
      return await invokeOnce(currentApproval);
    } catch (err) {
      if (err.status === 403 && !opts.noRetry && isSecondFactorError(err)) {
        const needsSetup = /Activ[aá]\s+el\s+segundo\s+factor/i.test(String(err.message || ''));
        if (!needsSetup) {
          const issued = await unlockBiometricIfAvailable();
          if (issued?.approval) return await invokeOnce(issued.approval);
        }
        if (stepUpHandler) {
          const resolved = await stepUpHandler({ action, payload, error: err, needsSetup });
          if (resolved?.approval) {
            setCachedApproval(resolved.approval, resolved.stepupUntil, resolved.trustedUntil);
            return await invokeOnce(resolved.approval);
          }
          if (resolved?.cancelled) {
            const cancelErr = new Error('Operación cancelada.');
            cancelErr.status = 403;
            cancelErr.cancelled = true;
            cancelErr.handledByStepUp = true;
            throw cancelErr;
          }
        }
      }
      throw err;
    }
  }

  // Without a second factor, linking a device needs only the on-screen confirmation: Vía Messenger suggests 2FA
  // again every 14 days (as a new, unread message) until it is on.
  const SECOND_FACTOR_HINT_EVERY = 14 * 86400000;
  function secondFactorHint(appState) {
    const sec = appState?.security || {};
    if (!appState?.coreConnected || sec.enabled || sec.totpEnabled || sec.systemApprovalEnabled) return null;
    let at = 0;
    try { at = Number(localStorage.getItem('via_2fa_hint_at')) || 0; } catch {}
    let fresh = false;
    if (!at || Date.now() - at > SECOND_FACTOR_HINT_EVERY) {
      at = Date.now(); fresh = true;
      try { localStorage.setItem('via_2fa_hint_at', String(at)); } catch {}
    }
    const time = new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    return {
      fresh, time,
      message: {
        id: `via_msg_2fa_${at}`,
        dir: 'in',
        author: 'Vía Messenger',
        time,
        systemWelcome: true,
        text: '**Protegé tu cuenta con un segundo factor**\nHoy, para sumar un equipo a tu cuenta alcanza con confirmar el aviso en pantalla. Con un **autenticador** (Google Authenticator, 1Password, Aegis…) Vía además te pide un código de 6 dígitos: aunque alguien tenga tu teléfono desbloqueado un momento, no puede sumar un equipo ni ver tu historial desde otro lado.\nTarda un minuto y lo hacés una sola vez.',
        actions: [{ label: 'Activar segundo factor', action: 'open-security', primary: true }],
      },
    };
  }

  function buildViaMessengerFeed() {
    return [
      {
        id: 'via_msg_welcome_1',
        dir: 'in',
        author: 'Vía Messenger',
        time: 'Novedades',
        systemWelcome: true,
        text: '**Bienvenido a Vía Messenger**\nTu canal oficial de novedades, lanzamientos y trucos de **Vía**.\n\nVía conecta tus propios dispositivos y contactos directo punto a punto (**E2EE**, híbrido post-cuántico `P-256 + ML-KEM-768` cuando pasa por el servidor) entre **macOS, Windows, Linux, Android y Web** — **sin dar tu número de teléfono** y bajo licencia **MIT**.\n\nVía `0.15` es una **beta pública**: puede tener errores y cambiar entre versiones. Si algo falla, contanos en GitHub.\n\n**Novedades de la versión `0.15`:**\n- **Login Web y emparejamiento por QR (`via://web-login`):** escaneá directo desde **Escanear QR** o desde la cámara nativa de Android.\n- **Llamadas P2P y `CallStyle` en Android:** notifican en pantalla de bloqueo y suman respuestas rápidas en 1 toque.\n- **QuickLook + Post relacionados:** vista previa inmersiva con carruseles, video sin rastreadores y relacionados en móvil.',
        actions: [
          { label: 'Wiki técnica completa ↗', href: 'https://github.com/tanoy2k/via-p2p/blob/main/docs/README.md', primary: false },
        ],
      },
      {
        id: 'via_msg_onboarding_2',
        dir: 'in',
        author: 'Vía Messenger',
        time: 'Guía rápida',
        systemWelcome: true,
        text: '**Primeros pasos · Onboarding y sumar amigos**\n1. **Tu `@apodo` soberano:** elegí tu apodo visible, avatar circular y activá **Biometría / 2FA local** en Ajustes → Seguridad.\n2. **Vinculá tus equipos (Mac, PC, Android o Web):** tocá **Vincular equipo / QR** o conectate desde la sección *En tu Wi-Fi*.\n3. **Agregá amigos sin agenda en la nube:** compartí tu **Pasaporte QR** o usá **Invitar amigos** para generar un enlace directo `via-p2p.pages.dev`.',
        actions: [
          { label: 'Completar onboarding / @apodo', action: 'open-onboarding', primary: true },
          { label: 'Vincular equipo / QR', action: 'open-invite', primary: false },
          { label: 'Invitar amigos', action: 'invite-friends', primary: false },
        ],
      },
      {
        id: 'via_msg_features_3',
        dir: 'in',
        author: 'Vía Messenger',
        time: 'Atajos Pro',
        systemWelcome: true,
        text: '**Qué podés hacer todos los días en un chat**\n- **Composer híbrido:** tocá el micrófono para alternar entre audio y video corto; deslizá `↑` para grabar manos libres o elegí **Solo 1 vista (`①`)**.\n- **Archivos pesados bit a bit:** enviá fotos, videos 4K o ZIPs sin compresión por LAN o WebRTC directo (también desde el menú **Compartir → Vía** de Android).\n- **Canales e IA con gobernanza (`MCP + HITL`):** conectá agentes como `@asistente` en canales E2EE aislados con firmas `Ed25519` y aprobación humana en el **Book**.',
        actions: [
          { label: 'Seguridad y 2FA', action: 'open-security', primary: false },
          { label: 'Agentes IA (MCP)', tab: 'agents', primary: false },
        ],
      },
    ];
  }

  function applySnapshotToV2(data, appState) {
    if (!data || typeof data !== 'object') return false;
    const identity = data.chat?.identity || data.identity || {};
    const device = data.device || {};
    appState.coreConnected = true;
    appState.security = {
      enabled: Boolean(data.security?.enabled),
      totpEnabled: Boolean(data.security?.totpEnabled),
      systemApprovalEnabled: Boolean(data.security?.systemApprovalEnabled),
      secured: Boolean(data.security?.enabled),
      unlocked: Boolean(data.security?.unlocked),
      trusted: Boolean(data.security?.trusted),
      trustMinutes: Number(data.security?.trustMinutes) || 15,
    };
    appState.mcp = data.mcp || null;
    appState.agents = Array.isArray(data.agents) ? data.agents : [];
    appState.approvals = Array.isArray(data.approvals) ? data.approvals : [];
    appState.remoteApprovals = Array.isArray(data.remoteApprovals) ? data.remoteApprovals : [];
    appState.liveNearby = Array.isArray(data.nearby) ? data.nearby : [];
    appState.pairings = Array.isArray(data.pairings) ? data.pairings : [];
    appState.outgoingPairs = Array.isArray(data.outgoingPairs) ? data.outgoingPairs : [];
    appState.addresses = Array.isArray(data.addresses) ? data.addresses : [];

    if (identity.person || identity.handle || device.name) {
      const cleanHandle = String(identity.handle || '').trim().replace(/^@+/, '');
      appState.user = {
        name: identity.person || device.name || appState.user.name || 'Este equipo',
        handle: cleanHandle,
        device: device.name || appState.user.device || 'Este equipo',
      };
    }

    appState.igRelated = data.preferences?.igRelated === true;
    appState.nearbyArea = data.preferences?.nearbyArea === true;
    if (typeof data.preferences?.allowAnonymousMessages === 'boolean') appState.allowAnonymous = data.preferences.allowAnonymousMessages;
    if (typeof data.preferences?.notifPreview === 'boolean') appState.notifPreview = data.preferences.notifPreview;
    if (typeof data.discovery?.enabled === 'boolean') appState.nearbyDiscovery = data.discovery.enabled;
    const rawPeers = Array.isArray(data.devices) ? data.devices : (Array.isArray(data.peers) ? data.peers : []);
    const rawChannels = Array.isArray(data.channels) ? data.channels : [];
    appState.demoMode = false;
    const seenNearbyKeys = new Set();
    appState.nearby = appState.liveNearby.filter(d => {
      if (!d) return false;
      const key = `${String(d.publicKey || d.host || d.id || '').trim().toLowerCase()}|${String(d.name || d.person || '').trim().toLowerCase()}`;
      if (seenNearbyKeys.has(key)) return false;
      seenNearbyKeys.add(key);
      return true;
    }).map(d => ({
      id: d.id,
      name: d.name || d.person || 'Equipo cercano',
      handle: d.handle ? `@${String(d.handle).replace(/^@+/, '')}` : '',
      platform: d.proximity === 'area' ? 'A menos de 70 km' : (d.platform || (d.source === 'network' ? 'Red Vía' : 'Wi-Fi local')),
      proximity: d.proximity || '',
      host: d.host || '',
      port: d.port || 0,
      publicKey: d.publicKey || '',
      source: d.source || (d.host ? 'lan' : 'network'),
      relay: d.relay || null,
      secured: d.secured === true,
      connected: rawPeers.some(p => p.id === d.id || (d.publicKey && p.publicKey === d.publicKey) || (d.host && p.host === d.host && d.port && p.port === d.port)),
    }));
    if (true) {
      const ownerHandle = String(appState.user?.handle || '').replace(/^@+/, '');
      const mappedPeers = rawPeers.map(p => {
        const rawH = String(p.chatIdentity?.handle || p.handle || '').trim().replace(/^@+/, '');
        const peerHandle = rawH ? `@${rawH}` : (p.viaHandle ? `@${String(p.viaHandle).replace(/^@+/, '')}` : '');
        return {
          id: p.id,
          name: p.alias || p.name || p.handle || 'Equipo vinculado',
          handle: peerHandle,
          // My own devices read as such; people show their @nick; raw platform ids never reach the screen.
          subtitle: p.ownDevice
            ? `Tu equipo · ${({ darwin: 'Mac', macos: 'Mac', win32: 'Windows', windows: 'Windows', linux: 'Linux', android: 'Android', web: 'Web' })[String(p.platform || '').toLowerCase()] || 'Vía'}`
            : (peerHandle || ({ darwin: 'Mac', win32: 'Windows', linux: 'Linux', android: 'Android', web: 'Web' })[String(p.platform || '').toLowerCase()] || 'Equipo vinculado'),
          ownDevice: Boolean(p.ownDevice),
          devices: Array.isArray(p.devices) ? p.devices : [],
          kind: 'person',
          circle: p.circle || 'contact',
          transport: p.transport || (p.online ? 'lan' : 'offline'),
          publicKey: p.publicKey || '',
          relay: p.relay || null,
          secured: p.secured === true,
          addresses: Array.isArray(p.addresses) ? p.addresses : [],
          online: Boolean(p.online),
          canApproveRemote: Boolean(p.canApproveRemote),
          unread: 0,
          sharePct: 100,
          lastTime: '',
          preview: '',
          pinnedIds: [],
        };
      });
      const mappedChannels = rawChannels
        .filter(c => c.id !== 'personal')
        .map(c => {
          const rawName = String(c.name || 'Canal').trim();
          const isAgentCh = /^@[a-z0-9._-]+#[a-z0-9._-]+$/i.test(rawName);
          const isOfficialMessenger = !isAgentCh && (
            Boolean(c.systemGeneral)
            || c.id === 'general'
            || (!c.remote && /^(?:general|espacio general|v[ií]a messenger)$/i.test(rawName))
          );
          const agentShortName = isAgentCh
            ? (rawName.slice(1, rawName.indexOf('#')).replace(/^./, ch => ch.toUpperCase()) || rawName)
            : (isOfficialMessenger ? 'Vía Messenger' : rawName);
          const slug = agentShortName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'canal';
          return {
            id: c.id,
            name: agentShortName,
            handle: isOfficialMessenger ? '#via-messenger' : (isAgentCh ? rawName : `#${slug}`),
            isAgent: isAgentCh,
            rooms: Array.isArray(c.rooms) ? c.rooms : (Array.isArray(c.catalog?.rooms) ? c.catalog.rooms : []),
            isOfficial: isOfficialMessenger,
            systemGeneral: Boolean(c.systemGeneral || isOfficialMessenger),
            description: isOfficialMessenger ? 'Canal oficial de novedades, guía rápida de funciones y primeros pasos.' : (c.description || ''),
            subtitle: isOfficialMessenger ? 'Canal oficial · Novedades y guía' : (c.description || (isAgentCh ? `Agente verificado de @${ownerHandle} · E2EE` : (c.visibility === 'public' ? 'Canal público' : 'Canal privado E2EE'))),
            kind: 'space',
            visibility: c.visibility === 'public' ? 'public' : 'private',
          isPublic: c.visibility === 'public',
          publicToken: c.publicToken || '',
          remote: Boolean(c.remote),
          // Hosted by another device of my account (not someone else's channel): approval cards answer here too.
          mirror: Boolean(c.remote?.mirror),
          broadcastMode: c.broadcastMode !== false,
          reactions: c.reactions && typeof c.reactions === 'object'
            ? c.reactions
            : { enabled: true, allowCustom: true, emojis: ['❤️', '🔥', '👏', '⚡', '🎉', '🙏'] },
          welcomeMessage: c.welcomeMessage || '',
          discussionGroupId: c.discussionGroupId || null,
          hooks: Array.isArray(c.hooks) ? c.hooks : [],
          recentActions: Array.isArray(c.recentActions) ? c.recentActions : [],
          defaultPermissions: c.remote ? (c.catalog?.defaultPermissions || null) : (c.defaultPermissions || null),
          myPermissions: c.remote
            ? (c.catalog?.permissions || null)
            : { canRead: true, canPostMessages: true, canPublishFiles: true, canDownloadFiles: true, canDeleteOwn: true, canInviteMembers: true, canRemoveMembers: true, canManageChannel: true, canManagePermissions: true, canAddAdmins: true },
          myPeerId: data.device?.id || data.me?.id || '',
          members: (() => {
            const selfId = data.device?.id || data.me?.id || '';
            if (c.remote && Array.isArray(c.catalog?.members) && c.catalog.members.length) {
              return c.catalog.members.map(m => {
                const mid = m.peerId || m.id || '';
                const isSelf = Boolean(selfId && mid === selfId);
                return {
                  id: mid,
                  peerId: mid,
                  isSelf,
                  name: isSelf ? (appState.user.name || m.name || 'Vos') : (m.name || rawPeers.find(rp => rp.id === mid)?.name || 'Suscriptor'),
                  handle: m.role === 'owner' ? 'Propietario' : (isSelf ? 'Vos' : (m.status === 'pending' ? 'Invitación pendiente' : 'Suscriptor')),
                  role: m.role || 'reader',
                  hasException: Boolean(m.hasException || m.role === 'custom'),
                  permissions: m.permissions && typeof m.permissions === 'object' ? { ...m.permissions } : null,
                };
              });
            }
            return Array.isArray(c.members) && c.members.length
              ? [
                  { id: 'me', isSelf: true, name: appState.user.name || 'Vos', handle: 'Propietario', role: 'owner' },
                  ...c.members.map(m => ({
                    id: m.peerId || m.id,
                    peerId: m.peerId || m.id,
                    isSelf: false,
                    name: m.name || rawPeers.find(rp => rp.id === (m.peerId || m.id))?.name || 'Suscriptor',
                    handle: m.status === 'pending' ? 'Invitación pendiente' : 'Suscriptor',
                    role: m.role || 'reader',
                    hasException: Boolean(m.hasException || m.role === 'custom'),
                    permissions: m.permissions && typeof m.permissions === 'object' ? { ...m.permissions } : null,
                  })),
                ]
              : [{ id: 'me', isSelf: true, name: appState.user.name || 'Vos', handle: 'Propietario', role: 'owner' }];
          })(),
          online: true,
          unread: 0,
          sharePct: 100,
          lastTime: '',
          preview: '',
          pinnedIds: [],
        };
        });
      // MCP agents MUST only appear when explicitly provisioned via MCP with scoped permissions — never auto-seeded on install.
      // Groups (docs/groups.md): people-based; an invitation shows up as a group waiting for my answer.
      const mappedGroups = (Array.isArray(data.groups) ? data.groups : []).map(g => ({
        id: g.id,
        groupId: g.groupId,
        name: g.name || 'Grupo',
        handle: '',
        kind: 'group',
        status: g.status,
        owner: g.owner || '',
        invitedBy: g.invitedBy || '',
        members: Array.isArray(g.members) ? g.members : [],
        subtitle: g.status === 'invited'
          ? `Invitación de @${g.invitedBy || g.owner}`
          : g.status === 'removed' ? 'Ya no estás en este grupo'
            : `Grupo · ${(g.members || []).filter(m => m.status === 'joined').length} personas`,
        online: false,
        // The open group counts as read (and tells the core so).
        // A pending invitation counts as one unread item until it is answered.
        unread: appState.activePeerId === g.id ? (g.unread ? (void callCoreAction('chat.read', { peerId: g.id }).catch(() => {}), 0) : 0) : Math.max(g.status === 'invited' ? 1 : 0, g.unread || 0),
        lastTime: '',
        preview: '',
        pinnedIds: [],
      }));
      appState.peers = [...mappedPeers, ...mappedGroups, ...mappedChannels];
      const isNarrowMobile = Boolean(window.viaAndroidCore || window.innerWidth <= 820);
      // A chat that was asked to open (invite link) opens as soon as it shows up, even if an older snapshot lands first.
      if (appState.openPeerWhenReady && appState.peers.some(p => p.id === appState.openPeerWhenReady)) {
        appState.activePeerId = appState.openPeerWhenReady;
        appState.openPeerWhenReady = '';
      } else if (appState.activePeerId && appState.activePeerId === appState.openPeerWhenReady) {
        // keep it while it is on its way
      } else if (appState.activePeerId && !appState.peers.some(p => p.id === appState.activePeerId)) {
        appState.activePeerId = isNarrowMobile ? '' : (appState.peers[0]?.id || '');
      } else if (!appState.activePeerId && !isNarrowMobile) {
        appState.activePeerId = appState.peers[0]?.id || '';
      }
      if (Array.isArray(data.messages)) {
        const myId = data.device?.id || data.me?.id || '';
        const prevById = new Map();
        const pendingByPeer = {};
        const nowTs = Date.now();
        for (const [pid, list] of Object.entries(appState.messages || {})) {
          if (!Array.isArray(list)) continue;
          for (const item of list) {
            if (item?.id) prevById.set(item.id, item);
            if (item?._pending && (nowTs - Number(item._pendingAt || 0) < 15000)) {
              (pendingByPeer[pid] ||= []).push(item);
            } else if (item?._localOnly) {
              (pendingByPeer[pid] ||= []).push(item);
            }
          }
        }
        const combinedMessages = [...data.messages];
        const seenMsgIds = new Set(combinedMessages.map(m => m?.id).filter(Boolean));
        for (const c of rawChannels) {
          if (!c?.remote || !Array.isArray(c.catalog?.messages)) continue;
          for (const cm of c.catalog.messages) {
            if (!cm || (cm.id && seenMsgIds.has(cm.id))) continue;
            if (cm.id) seenMsgIds.add(cm.id);
            combinedMessages.push({ ...cm, channelId: c.id, direct: false });
          }
        }
        const byPeer = {};
        for (const m of combinedMessages) {
          const targetId = m.groupId ? `group:${m.groupId}` : (m.direct ? m.peerId : (m.channelId || 'personal'));
          if (!targetId) continue;
          if (!byPeer[targetId]) byPeer[targetId] = [];
          const prev = prevById.get(m.id);
          const d = new Date(Number(m.at) || Date.now());
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          const urlMatch = String(m.text || '').match(/https?:\/\/[^\s<>"']+/i);
          const rawLinkUrl = urlMatch ? urlMatch[0].replace(/[),.;!?]+$/, '') : '';
          const p = m.preview && typeof m.preview === 'object' ? m.preview : null;
          const rawPreviewSlides = Array.isArray(p?.slides) && p.slides.length
            ? p.slides
            : (Array.isArray(p?.media) && p.media.length
              ? p.media.map(item => ({
                  kind: item?.kind === 'player' ? 'embed' : (item?.kind || 'image'),
                  src: item?.src || item?.url || item?.poster || '',
                  poster: item?.poster || '',
                  alt: item?.alt || '',
                  ...(item?.href ? { href: item.href } : {}),
                  ...(Array.isArray(item?.qualities) && item.qualities.length ? { qualities: item.qualities } : {}),
                  ...(Array.isArray(item?.subtitles) && item.subtitles.length ? { subtitles: item.subtitles } : {}),
                })).filter(s => s.src || s.poster)
              // Loose page images only form a gallery on non-video pages; video sites keep cover + video preview.
              : (Array.isArray(p?.images) && p.images.length > 1 && !p?.hasVideo && !p?.videoUrl
                ? [...new Set(p.images.filter(u => typeof u === 'string' && /^(?:data:image\/|https?:\/\/|\/)/i.test(u)))]
                    .slice(0, 12)
                    .map(src => ({ kind: 'image', src }))
                : []));
          const freshLink = (p || rawLinkUrl) ? {
            url: p?.url || rawLinkUrl,
            site: p?.site || (() => { try { return new URL(p?.url || rawLinkUrl).hostname.replace(/^www\./, ''); } catch { return 'Enlace'; } })(),
            author: p?.author || p?.reader?.author || '',
            handle: p?.handle || p?.reader?.handle || '',
            title: p?.title || p?.site || rawLinkUrl,
            desc: p?.description || p?.desc || '',
            image: p?.image || '',
            avatar: p?.avatar || p?.favicon || '',
            hasVideo: Boolean(p?.hasVideo || p?.videoUrl || rawPreviewSlides.some(s => s.kind === 'video')),
            ...(p?.duration ? { duration: Number(p.duration) } : {}),
            ...(p?.videoUrl ? { videoUrl: p.videoUrl } : {}),
            ...(p?.embedUrl ? { embedUrl: p.embedUrl } : {}),
            ...(p?.resourceUrl || p?.reader?.resourceUrl ? { resourceUrl: p.resourceUrl || p.reader?.resourceUrl } : {}),
            ...(rawPreviewSlides.length ? { slides: rawPreviewSlides } : {}),
            ...(Array.isArray(p?.qualities) && p.qualities.length ? { qualities: p.qualities } : {}),
            ...(Array.isArray(p?.subtitles) && p.subtitles.length ? { subtitles: p.subtitles } : {}),
            ...(Array.isArray(p?.heatmap) && p.heatmap.length >= 6 ? { heatmap: p.heatmap } : {}),
            ...(Array.isArray(p?.episodes) && p.episodes.length ? { episodes: p.episodes } : {}),
            ...(Array.isArray(p?.reader?.related) && p.reader.related.length ? { related: p.reader.related } : {}),
            ...(Array.isArray(p?.reader?.comments) && p.reader.comments.length ? { comments: p.reader.comments } : {}),
            ...(p?._fromDiskCache && (p?.image || p?.slides?.length) ? { _hydrated: true, _fromDiskCache: true } : {}),
            clean: true,
          } : null;
          const keepPrevLink = Boolean(
            prev?.link
            && freshLink
            && prev.link.url === freshLink.url
            && (prev.link._detailLoaded || prev.link._hydrated || prev.link.videoUrl || prev.link.slides?.length || (prev.link.image && !freshLink.image))
          );
          if (freshLink && isRichPreviewPayload(freshLink)) {
            setCachedLinkPreview(freshLink.url, freshLink, false, { silent: true });
          }
          const cachedLink = (!keepPrevLink && freshLink)
            ? getCachedLinkPreview(freshLink.url)
            : null;
          let mappedLink = keepPrevLink ? prev.link : freshLink;
          if (!keepPrevLink && freshLink && cachedLink) {
            if (!isRichPreviewPayload(freshLink)) {
              mappedLink = { ...freshLink, ...cachedLink, url: freshLink.url, _hydrated: true };
            } else {
              const freshSlides = Array.isArray(freshLink.slides) ? freshLink.slides : [];
              const cachedSlides = Array.isArray(cachedLink.slides) ? cachedLink.slides : [];
              if (cachedSlides.length > freshSlides.length) {
                mappedLink = {
                  ...freshLink,
                  slides: cachedSlides,
                  ...(!freshLink.videoUrl && cachedLink.videoUrl ? { videoUrl: cachedLink.videoUrl, hasVideo: true } : {}),
                  ...(!freshLink.qualities?.length && cachedLink.qualities?.length ? { qualities: cachedLink.qualities } : {}),
                  ...(!freshLink.subtitles?.length && cachedLink.subtitles?.length ? { subtitles: cachedLink.subtitles } : {}),
                  _hydrated: true,
                };
              }
            }
          }
          const isOut = m.direction === 'out' || (!m.direct && myId && m.authorId === myId);
          byPeer[targetId].push({
            id: m.id,
            dir: isOut ? 'out' : 'in',
            text: (mappedLink && (m.text || '').trim() === rawLinkUrl) ? '' : (m.text || ''),
            time: `${hh}:${mm}`,
            author: m.author || '',
            ...(m.authorId ? { authorId: String(m.authorId).slice(0, 100) } : {}),
            ...(m.agent || m.bot ? { agent: true } : {}),
            ...(m.room ? { room: String(m.room) } : {}),
            ...(m.persona && typeof m.persona === 'object' ? { persona: m.persona } : {}),
            ...(m.card && typeof m.card === 'object' ? { card: m.card } : {}),
            ...(m.image ? { gif: { src: m.image, title: m.imageName || 'Imagen', isVideo: false } } : {}),
            ...(m.kind ? { kind: m.kind } : {}),
            ...(m.decision ? { decision: m.decision } : {}),
            ...(prev?.reactions ? { reactions: prev.reactions } : {}),
            ...(prev?.reactionUsers ? { reactionUsers: prev.reactionUsers } : {}),
            ...(prev?._slideIdx ? { _slideIdx: prev._slideIdx } : {}),
            ...(mappedLink ? { link: mappedLink } : {}),
            _at: Number(m.at || 0),
          });
        }
        // Also surface P2P files received from peers directly inside their chat thread
        const ownerTokForFiles = getOwnerToken();
        if (Array.isArray(data.files) && ownerTokForFiles) {
          for (const f of data.files) {
            const fromPid = f?.receivedFromId || '';
            if (!fromPid || !f?.id) continue;
            if (!byPeer[fromPid]) byPeer[fromPid] = [];
            const fMsgId = `file_${f.id}`;
            if (byPeer[fromPid].some(x => x.id === fMsgId)) continue;
            const fAt = Number(f.receivedAt || f.createdAt || 0);
            const dt = new Date(fAt || Date.now());
            const hh = String(dt.getHours()).padStart(2, '0');
            const mm = String(dt.getMinutes()).padStart(2, '0');
            const fname = String(f.name || 'archivo');
            const isImgFile = /\.(png|jpe?g|webp|gif|avif)$/i.test(fname) || (fname === 'archivo' && Number(f.size || 0) > 0 && Number(f.size || 0) <= 15 * 1024 * 1024);
            const fileUrl = `/api/file/${encodeURIComponent(f.id)}?inline=1&token=${encodeURIComponent(ownerTokForFiles)}`;
            const sizeMb = `${Math.max(0.1, Number(f.size || 0) / (1024 * 1024)).toFixed(1)} MB`;
            byPeer[fromPid].push({
              id: fMsgId,
              dir: 'in',
              text: '',
              time: `${hh}:${mm}`,
              author: f.receivedFrom || f.author || '',
              _at: fAt,
              ...(isImgFile
                ? { gif: { src: fileUrl, title: fname === 'archivo' ? 'Imagen recibida' : fname, isVideo: false } }
                : { file: { name: fname, size: sizeMb, speed: '⚡ P2P recibido', url: fileUrl } }),
            });
          }
          for (const pid of Object.keys(byPeer)) {
            byPeer[pid].sort((a, b) => Number(a._at || 0) - Number(b._at || 0));
          }
        }
        for (const [pid, pendings] of Object.entries(pendingByPeer)) {
          const list = byPeer[pid] || (byPeer[pid] = []);
          for (const pm of pendings) {
            if (!list.some(x => x.id === pm.id)) list.push(pm);
          }
        }
        // Demo contacts only in explicit demo mode (?demo=1 or the demo toggle).
        if (window.__viaForceDemo && mappedPeers.length === 0) {
          if (!appState.peers.some(p => p.id === 'demo_contact_sofia')) {
            appState.peers.unshift({
              id: 'demo_contact_sofia',
              name: 'Sofía Méndez',
              handle: '@sofia',
              subtitle: '@sofia · Contacto directo (demo web)',
              kind: 'person',
              isDemoSandbox: true,
              online: true,
              unread: 1,
              sharePct: 92,
              lastTime: 'Ahora',
              preview: '¿Probamos una llamada o foto del canal?',
              pinnedIds: [],
            });
            if (!byPeer.demo_contact_sofia || byPeer.demo_contact_sofia.length === 0) {
              byPeer.demo_contact_sofia = [
                {
                  id: 'd_sofia_1',
                  dir: 'in',
                  text: '¡Hola! Soy un contacto de prueba en **Vía Web** para que puedas testear llamadas, notas de voz, cámara `SD/HD` y opciones del chat.',
                  time: 'Ahora',
                  reactions: { '👋': 1 },
                },
                {
                  id: 'd_sofia_2',
                  dir: 'in',
                  text: '',
                  time: 'Ahora',
                  link: {
                    site: 'via-p2p.pages.dev',
                    author: 'Sofía Méndez',
                    handle: '@sofia',
                    title: 'Presentación de diseño Vía v2',
                    desc: 'Tarjeta interactiva de prueba para QuickLook, galería y reacciones.',
                    url: 'https://via-p2p.pages.dev/landing/',
                    image: '',
                    slides: [],
                    clean: true,
                  },
                },
              ];
            }
          }
          if (!appState.peers.some(p => p.id === 'demo_channel')) {
            appState.peers.splice(1, 0, {
              id: 'demo_channel',
              name: 'Canal Teléfono ↔ Mac',
              handle: '#canal-telefono',
              subtitle: '2 integrantes · Canal simulado con tu teléfono',
              description: 'Canal compartido de prueba para testear Foto del grupo, Editar canal, Comentarios y Hooks.',
              kind: 'space',
              visibility: 'private',
              broadcastMode: false,
              isDemoSandbox: true,
              discussionGroupId: 'demo_contact_sofia',
              hooks: [
                { id: 'hk_demo_1', kind: 'stream_alert', label: 'Alerta de captura rápida', triggerEmoji: '📸', amountHint: '', enabled: true },
              ],
              recentActions: [
                { id: 'ra_demo_1', actor: 'Sistema', action: 'Canal simulado con tu teléfono listo', detail: 'Teléfono sumado como Admin', at: Date.now() },
              ],
              members: [
                { id: 'me', name: appState.user?.name || 'Vos', handle: appState.user?.handle ? `@${appState.user.handle}` : '', role: 'owner' },
                { id: 'demo_phone', name: 'Teléfono', handle: 'Suscriptor', role: 'admin' },
              ],
              online: true,
              unread: 1,
              sharePct: 86,
              lastTime: 'Ahora',
              preview: 'Canal simulado con tu teléfono, listo para probar',
              pinnedIds: [],
            });
            if (!byPeer.demo_channel || byPeer.demo_channel.length === 0) {
              byPeer.demo_channel = [
                {
                  id: 'd_cm_1',
                  dir: 'in',
                  author: 'Teléfono',
                  time: 'Ahora',
                  text: 'Canal simulado con tu **teléfono** activo. Tocá el título arriba o **⋮** para probar **Foto del grupo / canal**, **Editar canal**, **Hooks** y **Contenido compartido**.',
                  reactions: { '⚡': 1 },
                },
              ];
            }
          }
        }
        appState.messages = byPeer;
        for (const peer of appState.peers) {
          const list = byPeer[peer.id] || (byPeer[peer.id] = []);
          if ((peer.isOfficial || peer.id === 'general') && list.length === 0) {
            list.push(...buildViaMessengerFeed());
            peer.preview = 'Bienvenido a Vía Messenger · Guía rápida y novedades';
            peer.lastTime = 'Ahora';
            const hint = secondFactorHint(appState);
            if (hint) {
              list.push(hint.message);
              peer.preview = 'Activá el segundo factor para proteger tu cuenta';
              peer.lastTime = hint.time;
              if (hint.fresh) peer.unread = Math.max(1, Number(peer.unread) || 0);
            }
            continue;
          }
          // Roster cards are state for the assistant panel, not conversation: skip them for the preview.
          const last = [...list].reverse().find(m => m.card?.type !== 'roster');
          if (last) {
            peer.preview = String(last.decision?.title || last.card?.title || last.text || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
            peer.lastTime = last.time || '';
          }
        }
      }
    }
    return true;
  }

  let activeEventSource = null;
  let eventStreamConnected = false;

  function isEventStreamConnected() {
    return eventStreamConnected;
  }

  function subscribeCoreEvents(onChange) {
    if (window.viaBrowserCore?.active) {
      eventStreamConnected = true;
      return window.viaBrowserCore.subscribe(() => { try { onChange?.(); } catch {} });
    }
    if (window.viaAndroidCore || typeof EventSource === 'undefined') return () => {};
    const host = String(location.hostname || '').toLowerCase();
    const isLocalCore = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    if (!isLocalCore) return () => {};
    const tok = getOwnerToken();
    if (!tok) return () => {};
    if (activeEventSource) {
      try { activeEventSource.close(); } catch {}
      activeEventSource = null;
      eventStreamConnected = false;
    }
    const es = new EventSource(`/api/events?token=${encodeURIComponent(tok)}`);
    activeEventSource = es;
    const onOpen = () => { eventStreamConnected = true; };
    const onErr = () => { eventStreamConnected = false; };
    const onEvt = () => {
      eventStreamConnected = true;
      try { onChange?.(); } catch {}
    };
    es.addEventListener('open', onOpen);
    es.addEventListener('ready', onOpen);
    es.addEventListener('change', onEvt);
    es.addEventListener('error', onErr);
    const cleanup = () => {
      eventStreamConnected = false;
      if (activeEventSource === es) activeEventSource = null;
      try { es.close(); } catch {}
    };
    window.addEventListener('pagehide', cleanup, { once: true });
    return cleanup;
  }

  async function registerWebNick(rawNick) {
    const clean = String(rawNick || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
    if (!clean || clean.length < 2) throw new Error('Ingresá un @nick válido (mínimo 2 caracteres).');
    // Identity v2: a real account (key + signed device map) when the browser supports it.
    let data;
    if (window.ViaWebAccount?.supported()) {
      data = await window.ViaWebAccount.create({ nick: clean, person: clean });
    } else {
      const proof = await window.ViaWebKey.registerProof(clean);
      const r = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ person: clean, handle: clean, device: 'Vía Web', ...proof }),
      });
      data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error || 'No se pudo conectar ese @nick.');
    }
    if (!data?.token) {
      throw new Error(data?.error || 'No se pudo conectar ese @nick.');
    }
    setOwnerToken(data.token);
    const finalNick = data.nick || clean;
    try {
      localStorage.setItem('via_last_nick', finalNick);
      localStorage.setItem('via_local_identity', JSON.stringify({ person: finalNick, handle: finalNick, device: 'Vía Web' }));
    } catch {}
    return { token: data.token, nick: finalNick };
  }

  // Settings → "Limpiar caché de vistas previas": the link previews this screen keeps, and the core's (desktop:
  // previews, thumbnails and cached videos; Android: previews and thumbnails). Resolves to the files removed.
  async function clearPreviewCache() {
    previewCacheMem = new Map();
    if (previewFlushTimer) { clearTimeout(previewFlushTimer); previewFlushTimer = null; }
    try { localStorage.removeItem(PREVIEW_CACHE_KEY); } catch {}
    if (window.viaBrowserCore?.active || (!window.viaAndroidCore && !getOwnerToken())) return { removed: 0 };
    const out = await callCoreAction('cache.clear', {});
    return { removed: Number(out?.removed) || 0 };
  }

  window.ViaCoreApi = {
    clearPreviewCache,
    getOwnerToken,
    setOwnerToken,
    registerWebNick,
    recoverWebAccount: async ({ nick, phrase, code }) => {
      const data = await window.ViaWebAccount.recover({ nick, phrase, code });
      setOwnerToken(data.token);
      const n = String(data.nick || nick).replace(/^@+/, '').toLowerCase();
      try {
        localStorage.setItem('via_last_nick', n);
        localStorage.setItem('via_local_identity', JSON.stringify({ person: data.identity?.person || n, handle: n, device: 'Vía Web' }));
      } catch {}
      return { token: data.token, nick: n };
    },
    getWebQrChallengeParams,
    adoptLinkedAccount,
    buildViaMessengerFeed,
    getCachedLinkPreview,
    setCachedLinkPreview,
    isRichPreviewPayload,
    fetchCoreState,
    callCoreAction,
    setStepUpHandler,
    setCachedApproval,
    getNativeAuthStatus,
    configureNativeAuth,
    isSecondFactorError,
    applySnapshotToV2,
    subscribeCoreEvents,
    isEventStreamConnected,
  };
})();
