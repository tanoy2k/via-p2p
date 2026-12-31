/* Vía v2 — High-Craft P2P Bento & Messaging Controller */

const ICONS = {
  search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>',
  attach: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m19.5 11.2-7.8 7.8a4.8 4.8 0 0 1-6.8-6.8l7.8-7.8a3.2 3.2 0 0 1 4.5 4.5l-7.5 7.5a1.6 1.6 0 0 1-2.3-2.3l6.8-6.8"/></svg>',
  smile: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.3s1.4 2 3.5 2 3.5-2 3.5-2"/><circle cx="9" cy="9.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.6" r="1.1" fill="currentColor" stroke="none"/></svg>',
  folder: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5h.01M12 12h.01M12 19h.01"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  upload: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  qr: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3m4 0v4h-4m-3 0h1"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM4 16H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3M10 10v7m4-7v7"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
  reply: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M6 18 18 6"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-4 3 3 4-5 6 7"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg>',
  chevLeft: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></svg>',
  chevRight: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>',
  camera: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8a2.5 2.5 0 0 1 2.5-2.5h2l1.2-1.7A1.5 1.5 0 0 1 10.4 3h3.2a1.5 1.5 0 0 1 1.2.8L16 5.5h2A2.5 2.5 0 0 1 20.5 8v9.5A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5Z"/><circle cx="12" cy="12.6" r="3.6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg>',
  videoNote: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5.8"/><circle cx="12" cy="12" r="4.1"/></svg>',
  expand: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  collapse: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>',
  gif: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/><path d="M9.5 9.5H7.2a1.2 1.2 0 0 0-1.2 1.2v2.6a1.2 1.2 0 0 0 1.2 1.2h1.6a1.2 1.2 0 0 0 1.2-1.2V12H8.4M12.5 9.5v5M15.2 14.5v-5h3M15.2 12h2.2"/></svg>',
  sticker: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h8.5L21 14.5V6a3 3 0 0 0-3-3h-2.5Z"/><path d="M14 21v-5.5a1.5 1.5 0 0 1 1.5-1.5H21"/><circle cx="9.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M9 13.8s1.3 1.4 3 1.4"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  videoCall: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="3"/></svg>',
  videoCallOff: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.66 6H13a3 3 0 0 1 3 3v1.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196"/><path d="M16 15a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h1"/><path d="m2 2 20 20"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9v2a3 3 0 0 0 5.12 2.12M15 9.34V6a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 11m14 0a7 7 0 0 1-.11 1.23M12 18v3M9 21h6M3 3l18 18"/></svg>',
  screenShare: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="13.5" rx="2.5"/><path d="M8.5 21h7M12 14V8.5m0 0-2.6 2.6M12 8.5l2.6 2.6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  pinOff: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/></svg>',
  voiceWave: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="3" width="5.5" height="10.5" rx="2.75"/><path d="M5 10.5a6.25 6.25 0 0 0 12.5 0M11.25 17v3.5M8.5 20.5h5.5"/><path d="M19 8.5a4.5 4.5 0 0 1 0 5"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 19h16"/></svg>',
  users: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  userPlus: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M16 11h6"/></svg>',
  userX: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5M22 8l-5 5"/></svg>',
  crown: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 2-9 5 4 2-6 2 6 5-4 2 9Z"/><path d="M4 20h16"/></svg>',
};

function formatVideoTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function buildHeatmapSvg(heatmap) {
  if (!Array.isArray(heatmap) || heatmap.length < 4) return '';
  const pts = heatmap.map((v, i) => {
    const x = (i / (heatmap.length - 1)) * 100;
    const norm = Math.max(0, Math.min(1, Number(v) || 0));
    const y = 24 - (norm * 20 + 2);
    return [x, y];
  });
  let d = `M 0 24 L ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = ((x0 + x1) / 2).toFixed(2);
    d += ` Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${cx} ${((y0 + y1) / 2).toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(2)} ${last[1].toFixed(2)} L 100 24 Z`;
  return `<svg class="v2-feed-heatmap" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

const VIDEO_SUBTITLE_LANG_MAP = {
  auto: 'Automático',
  es: 'Español',
  en: 'English',
  pt: 'Português',
  fr: 'Français',
};

function resolvePreferredVideoLang() {
  const pref = String(appState.videoLang || 'auto').trim().toLowerCase();
  if (pref && pref !== 'auto') return pref.split('-')[0];
  const sys = String(navigator.language || 'es').trim().toLowerCase().split('-')[0];
  return /^[a-z]{2}$/.test(sys) ? sys : 'es';
}

function extractClientYouTubeId(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  try {
    const u = new URL(rawUrl.trim());
    const h = u.hostname.replace(/^(?:www|m)\./i, '').toLowerCase();
    if (h === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
      const id = u.searchParams.get('v')
        || u.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/i)?.[1]
        || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }
  } catch {}
  return '';
}

const ytLiveStates = new Map();

function buildClientYouTubeEmbedUrl(videoId, { autoplay = true, mute = false, start = 0 } = {}) {
  const cleanId = String(videoId || '').trim();
  if (!/^[\w-]{11}$/.test(cleanId)) return '';
  const lang = resolvePreferredVideoLang();
  const params = new URLSearchParams({
    enablejsapi: '1',
    fs: '1',
    rel: '0',
    playsinline: '1',
    hl: lang,
    cc_lang_pref: lang,
  });
  if (autoplay) params.set('autoplay', '1');
  if (mute) params.set('mute', '1');
  if (Number(start) >= 1) params.set('start', String(Math.floor(Number(start))));
  if (appState.videoCcAuto) params.set('cc_load_policy', '1');
  return `https://www.youtube-nocookie.com/embed/${cleanId}?${params.toString()}`;
}

function getEffectiveYtTime(ytId, fallbackUrl = '') {
  const cleanId = String(ytId || extractClientYouTubeId(fallbackUrl) || '').trim();
  if (!cleanId) return 0;
  const st = ytLiveStates.get(cleanId);
  if (!st || !Number.isFinite(st.currentTime)) return 0;
  if (st.paused || !st.updatedAt) return st.currentTime;
  const elapsed = Math.max(0, Math.min(30, (Date.now() - st.updatedAt) / 1000));
  return st.currentTime + elapsed * (Number(st.rate) || 1);
}

function bindYtFrameMessaging(ifr, ytId) {
  if (!ifr || !ytId) return;
  ifr.dataset.v2YtId = ytId;
  const ping = () => {
    try {
      ifr.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: ytId }), '*');
      ifr.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }), '*');
    } catch {}
  };
  if (!ifr.dataset.v2YtListeningBound) {
    ifr.dataset.v2YtListeningBound = '1';
    ifr.addEventListener('load', () => {
      ping();
      setTimeout(ping, 350);
    });
  }
  ping();
}

if (typeof window !== 'undefined' && !window.__viaYtMsgBound) {
  window.__viaYtMsgBound = true;
  window.addEventListener('message', (ev) => {
    const orig = String(ev.origin || '');
    if (!/^https:\/\/(?:www\.)?(?:youtube-nocookie|youtube)\.com$/i.test(orig)) return;
    let payload = ev.data;
    if (typeof payload === 'string') {
      if (payload[0] !== '{') return;
      try { payload = JSON.parse(payload); } catch { return; }
    }
    if (!payload || typeof payload !== 'object') return;
    const info = payload.info;
    if (!info || typeof info !== 'object') return;
    let ytId = String(info.videoData?.video_id || payload.id || '').trim();
    if (!ytId) {
      for (const f of document.querySelectorAll('iframe[data-v2-yt-id]')) {
        if (f.contentWindow === ev.source) {
          ytId = f.dataset.v2YtId || '';
          break;
        }
      }
    }
    if (!ytId) return;
    const prev = ytLiveStates.get(ytId) || { currentTime: 0, muted: true, paused: false, rate: 1, updatedAt: Date.now() };
    const next = { ...prev, updatedAt: Date.now() };
    if (Number.isFinite(Number(info.currentTime))) next.currentTime = Number(info.currentTime);
    if (typeof info.muted === 'boolean') next.muted = info.muted;
    if (Number.isFinite(Number(info.playbackRate)) && info.playbackRate > 0) next.rate = Number(info.playbackRate);
    if (info.playerState !== undefined) next.paused = Number(info.playerState) === 2 || Number(info.playerState) === 0;
    ytLiveStates.set(ytId, next);
  });
}

function pickPreferredSubtitleIndex(tracks, preferredLang = resolvePreferredVideoLang()) {
  const list = Array.from(tracks || []);
  if (!list.length) return -1;
  const target = String(preferredLang || '').toLowerCase().split('-')[0];
  if (target) {
    const exact = list.findIndex(t => String(t?.srclang || t?.lang || '').toLowerCase().split('-')[0] === target);
    if (exact >= 0) return exact;
  }
  return 0;
}

function isUsableCueText(rawText) {
  const cleaned = String(rawText || '')
    .replace(/<[^>]{1,120}>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\[(?:music|m[úu]sica|applause|aplausos|laughter|risas|silencio|silence|sound|sonido|inaudible)[^\]]*\]/gi, ' ')
    .replace(/\((?:music|m[úu]sica|applause|aplausos|sound|sonido)[^)]*\)/gi, ' ')
    .replace(/[♪♫♬\u200B-\u200D\uFEFF]/g, ' ')
    .trim();
  return /[a-zA-Z0-9\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF]{2,}/.test(cleaned);
}

function attachVideoAccessibility(video, {
  ccBtn = null,
  ccWrapEl = null,
  ccPopEl = null,
  subListEl = null,
  subLblEl = null,
  subsSelect = null,
  onAfterSelect = null,
  syncUi = null,
} = {}) {
  if (!video) return null;
  video._viaA11y?.destroy?.();
  const ac = new AbortController();
  const { signal } = ac;
  let ccOn = Boolean(appState.videoCcAuto);
  let activeIdx = -1;

  const trackDomMap = () => {
    const m = new Map();
    for (const el of video.querySelectorAll('track')) {
      if (el.track) m.set(el.track, el);
    }
    return m;
  };
  const checkTrackUsable = (track, domMap = trackDomMap()) => {
    if (!track || track._viaUnusable) return false;
    const cues = Array.from(track.cues || []);
    if (cues.some(c => isUsableCueText(c?.text))) {
      track._viaVerified = true;
      return true;
    }
    const el = domMap.get(track);
    if (el) {
      if (el.readyState === 3 || el.readyState === 2) {
        track._viaUnusable = true;
        return false;
      }
      return track._viaVerified ? true : null;
    }
    return track._viaVerified ? true : (cues.length > 0 ? false : null);
  };
  const listRealTracks = () => {
    const domMap = trackDomMap();
    return Array.from(video.textTracks || []).filter(t => checkTrackUsable(t, domMap) === true);
  };

  const syncCcPop = () => {
    if (!ccPopEl) return;
    if (!listRealTracks().length) {
      ccPopEl.hidden = true;
      ccPopEl.innerHTML = '';
      return;
    }
    ccPopEl.innerHTML = `<button type="button" class="v2-cc-opt ${ccOn && activeIdx >= 0 ? 'is-selected' : ''}" data-v2-cc-act="cc"><span>Subtítulos (CC)</span><span class="v2-gear-check">✓</span></button>`;
  };

  const syncButtonsAndMenus = () => {
    const tracks = listRealTracks();
    const hasTracks = tracks.length > 0;
    if (ccBtn) {
      ccBtn.hidden = !hasTracks;
      const activeVisual = hasTracks && ccOn && activeIdx >= 0;
      ccBtn.classList.toggle('is-active', activeVisual);
      ccBtn.setAttribute('aria-pressed', activeVisual ? 'true' : 'false');
    }
    if (!hasTracks && ccPopEl) ccPopEl.hidden = true;
    syncCcPop();
    if (subsSelect && activeIdx >= -1) {
      subsSelect.value = ccOn && activeIdx >= 0 ? String(activeIdx) : '-1';
    }
    if (subLblEl) {
      if (!hasTracks || activeIdx < 0) subLblEl.textContent = 'Apagado';
      else {
        const t = tracks[activeIdx];
        const shortLang = String(t?.srclang || t?.language || 'CC').split('-')[0].toUpperCase();
        const cleanLabel = String(t?.label || shortLang).replace(/\s*\(auto(?:-generated)?\)/i, '').trim() || shortLang;
        subLblEl.textContent = ccOn ? cleanLabel : 'Ocultos';
      }
    }
    if (subListEl) {
      const trackRows = tracks.map((t, i) => {
        const sel = i === activeIdx && ccOn;
        const cleanName = String(t.label || `Pista ${i + 1}`).replace(/\s*\(auto(?:-generated)?\)/i, '').trim();
        const langTag = t.srclang ? ` (${String(t.srclang).toUpperCase()})` : '';
        return `<button type="button" class="v2-gear-opt ${sel ? 'is-selected' : ''}" data-v2-sub-idx="${i}"><span>${esc(cleanName + langTag)}</span><span class="v2-gear-check">✓</span></button>`;
      }).join('');
      subListEl.innerHTML = `<button type="button" class="v2-gear-opt ${!ccOn ? 'is-selected' : ''}" data-v2-sub-idx="-1"><span>Desactivados</span><span class="v2-gear-check">✓</span></button>${trackRows}`;
    }
    syncUi?.();
  };

  const applyTrackModes = () => {
    const domMap = trackDomMap();
    // Kick Chromium to download any unloaded <track> silently before revealing CC button
    for (const cand of Array.from(video.textTracks || [])) {
      const state = checkTrackUsable(cand, domMap);
      if (state === null && cand.mode === 'disabled') {
        try { cand.mode = 'hidden'; } catch {}
      } else if (state === false && cand.mode !== 'disabled') {
        try { cand.mode = 'disabled'; } catch {}
      }
    }
    const tracks = listRealTracks();
    if (!tracks.length) {
      activeIdx = -1;
      syncButtonsAndMenus();
      return;
    }
    if (activeIdx < 0 && ccOn) activeIdx = pickPreferredSubtitleIndex(tracks);
    if (activeIdx >= tracks.length) activeIdx = 0;
    tracks.forEach((t, i) => { t.mode = i === activeIdx && ccOn ? 'showing' : 'disabled'; });
    syncButtonsAndMenus();
  };

  const setTrack = (idx, { showCc = true, toast = false } = {}) => {
    const tracks = listRealTracks();
    if (!tracks.length) return;
    if (idx < 0) {
      ccOn = false;
      activeIdx = -1;
      applyTrackModes();
      if (toast) showToast('Subtítulos desactivados');
    } else {
      activeIdx = Math.max(0, Math.min(tracks.length - 1, idx));
      ccOn = showCc;
      applyTrackModes();
      const label = tracks[activeIdx]?.label || String(tracks[activeIdx]?.srclang || 'CC').toUpperCase();
      if (toast) showToast(`Subtítulos: ${label}`);
    }
    onAfterSelect?.();
  };

  const toggleCc = ({ toast = false } = {}) => {
    const tracks = listRealTracks();
    if (!tracks.length) return;
    if (ccOn && activeIdx >= 0) {
      ccOn = false;
      activeIdx = -1;
      applyTrackModes();
      if (toast) showToast('Subtítulos ocultos');
    } else {
      if (activeIdx < 0) activeIdx = pickPreferredSubtitleIndex(tracks);
      ccOn = true;
      applyTrackModes();
      if (toast) showToast('Subtítulos activados');
    }
  };

  subListEl?.addEventListener('click', (e) => {
    const idxRow = e.target?.closest?.('[data-v2-sub-idx]');
    if (idxRow) {
      e.stopPropagation();
      const idx = Number(idxRow.dataset.v2SubIdx);
      setTrack(idx, { showCc: idx >= 0, toast: true });
    }
  }, { signal });

  video.addEventListener('loadedmetadata', applyTrackModes, { signal });
  video.textTracks?.addEventListener?.('addtrack', applyTrackModes, { signal });
  for (const trEl of video.querySelectorAll('track')) {
    trEl.addEventListener('load', applyTrackModes, { signal });
    trEl.addEventListener('error', () => {
      if (trEl.track) trEl.track._viaUnusable = true;
      applyTrackModes();
    }, { signal });
  }

  ccPopEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const opt = e.target?.closest?.('[data-v2-cc-act]');
    if (!opt) return;
    if (opt.dataset.v2CcAct === 'cc') toggleCc({ toast: true });
    if (ccPopEl) ccPopEl.hidden = true;
    ccWrapEl?.closest?.('.v2-card-media, .v2-ql-video-wrap')?.classList?.remove('has-menu-open');
  }, { signal });

  applyTrackModes();

  const controller = {
    setTrack,
    toggleCc,
    toggleCcMenu: () => {
      if (!ccPopEl || !listRealTracks().length) return;
      const willOpen = ccPopEl.hidden;
      document.querySelectorAll('[data-v2-cc-pop]').forEach(p => { if (p !== ccPopEl) p.hidden = true; });
      if (willOpen) syncCcPop();
      ccPopEl.hidden = !willOpen;
      ccWrapEl?.closest?.('.v2-card-media, .v2-ql-video-wrap')?.classList?.toggle('has-menu-open', willOpen);
    },
    refresh: applyTrackModes,
    destroy: () => {
      if (ccPopEl) ccPopEl.hidden = true;
      ac.abort();
      if (video._viaA11y === controller) delete video._viaA11y;
    },
  };
  video._viaA11y = controller;
  return controller;
}

function bindCcHoldInteractions(wrapEl, getA11yForVideo) {
  if (!wrapEl) return;
  // Listeners bind once per wrapper, but autoplay recreates the <video>: always resolve the current one.
  wrapEl._viaGetA11y = getA11yForVideo;
  if (wrapEl.dataset.v2CcHoldBound === '1') return;
  wrapEl.dataset.v2CcHoldBound = '1';
  const getA11y = () => wrapEl._viaGetA11y?.();
  const btn = wrapEl.querySelector('[data-v2-hover-cc], [data-v2-ql-cc]');
  if (!btn) return;
  let holdTimer = null;
  let longTriggered = false;
  const clearHold = () => { clearTimeout(holdTimer); holdTimer = null; };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    longTriggered = false;
    clearHold();
    holdTimer = setTimeout(() => {
      longTriggered = true;
      getA11y()?.toggleCcMenu?.();
    }, 400);
  });
  btn.addEventListener('pointerup', clearHold);
  btn.addEventListener('pointercancel', clearHold);
  btn.addEventListener('pointerleave', clearHold);
  btn.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearHold();
    longTriggered = false;
    getA11y()?.toggleCcMenu?.();
  });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (longTriggered) {
      longTriggered = false;
      e.preventDefault();
      return;
    }
    const pop = wrapEl.querySelector('[data-v2-cc-pop]');
    if (pop && !pop.hidden) {
      pop.hidden = true;
      wrapEl.closest('.v2-card-media, .v2-ql-video-wrap')?.classList.remove('has-menu-open');
      return;
    }
    getA11y()?.toggleCc?.({ toast: true });
  });
}

function resolveMessageDownloadInfo(m) {
  if (!m) return null;
  if (m.link?.videoUrl) return { url: m.link.videoUrl, name: `${(m.link.title || 'via-video').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 40)}.mp4`, isExternal: /^https?:\/\//i.test(m.link.videoUrl) };
  if (m.link?.image) return { url: m.link.image, name: `${(m.link.title || 'via-imagen').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 40)}.jpg`, isExternal: /^https?:\/\//i.test(m.link.image) };
  if (m.file?.url) return { url: m.file.url, name: m.file.name || 'via-archivo', isExternal: /^https?:\/\//i.test(m.file.url) };
  if (m.gif?.src) return { url: m.gif.src, name: 'via-gif.mp4', isExternal: /^https?:\/\//i.test(m.gif.src) };
  if (m.audio?.url) return { url: m.audio.url, name: 'via-audio.webm', isExternal: /^https?:\/\//i.test(m.audio.url) };
  return null;
}

function viaHaptic(kind = 'light') {
  try {
    if (window.ViaAndroidApp?.haptic) {
      window.ViaAndroidApp.haptic(kind);
      return;
    }
    if (navigator.vibrate && (window.innerWidth <= 720 || window.matchMedia?.('(pointer: coarse)')?.matches)) {
      navigator.vibrate(kind === 'heavy' ? 22 : (kind === 'medium' ? 14 : 8));
    }
  } catch {}
}

let copiedImageMemory = null;
let copiedTextMemory = null;
let dismissedAndroidClipUri = '';
let dismissedAndroidClipText = '';
function syncAndroidOsClipboardImage() {
  if (window.ViaAndroidApp?.readClipboardImage) {
    try {
      const raw = window.ViaAndroidApp.readClipboardImage();
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.dataUrl && data.dataUrl.startsWith('data:image/')) {
          if ((!data.uri || data.uri !== dismissedAndroidClipUri) && (!copiedImageMemory?.uri || copiedImageMemory.uri !== data.uri)) {
            copiedImageMemory = {
              dataUrl: data.dataUrl,
              previewUrl: data.dataUrl,
              mime: data.mime || 'image/png',
              name: data.name || `Screenshot_${Date.now()}.png`,
              uri: data.uri || '',
              at: Date.now(),
            };
            copiedTextMemory = null;
            renderDraftSlot();
          }
          return;
        }
      }
    } catch {}
  }
  if (window.ViaAndroidApp?.readClipboardText) {
    try {
      const txt = String(window.ViaAndroidApp.readClipboardText() || '').trim();
      if (txt && txt !== dismissedAndroidClipText && copiedTextMemory?.text !== txt) {
        copiedTextMemory = { text: txt, at: Date.now() };
        renderDraftSlot();
      }
    } catch {}
  }
}

async function copyImageToClipboardUnified(src, domImg = null, preferredName = '') {
  let pngBlob = null;
  const rasterize = (el) => {
    const w = el.naturalWidth || el.width || 0;
    const h = el.naturalHeight || el.height || 0;
    if (!w || !h) return Promise.resolve(null);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(el, 0, 0);
    return new Promise(res => c.toBlob(res, 'image/png'));
  };
  if (domImg && domImg.complete && domImg.naturalWidth > 0) {
    try { pngBlob = await rasterize(domImg); } catch {}
  }
  if (!pngBlob && src) {
    const fetchUrl = (/^https:\/\//i.test(src) && !window.viaAndroidCore) ? `/api/media-proxy?url=${encodeURIComponent(src)}` : src;
    const resp = await fetch(fetchUrl);
    if (resp.ok) {
      const rawBlob = await resp.blob();
      if (rawBlob.type === 'image/png') {
        pngBlob = rawBlob;
      } else if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(rawBlob);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close?.();
        pngBlob = await new Promise(res => c.toBlob(res, 'image/png'));
      }
    }
  }
  if (!pngBlob) throw new Error('no-png');
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = reject;
    fr.readAsDataURL(pngBlob);
  });
  const cleanName = (preferredName && !/^blob$/i.test(preferredName.trim()))
    ? preferredName.trim()
    : `Screenshot_${Date.now()}.png`;
  copiedImageMemory = {
    blob: pngBlob,
    dataUrl,
    previewUrl: dataUrl,
    mime: 'image/png',
    name: cleanName.endsWith('.png') || /\.(jpe?g|webp|gif)$/i.test(cleanName) ? cleanName : `${cleanName}.png`,
    uri: '',
    at: Date.now(),
  };
  renderDraftSlot();
  let nativeCopied = false;
  if (window.ViaAndroidApp?.copyImageBase64) {
    try {
      nativeCopied = Boolean(window.ViaAndroidApp.copyImageBase64(dataUrl));
    } catch {}
  }
  if (!nativeCopied && window.ClipboardItem && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    } catch {}
  }
  viaHaptic('medium');
  showToast('Imagen copiada · Listo para pegar');
}

function isNativeRuntime() {
  return Boolean(
    window.viaDesktop
    || window.viaAndroidCore
    || /^https:\/\/via-labs\.local/i.test(location.origin)
  );
}

// Pages served by a local core (Electron, Android, or `npm run web`) own a real identity.
function hasLocalCore() {
  return isNativeRuntime() || /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(location.origin);
}

function downloadMediaAsset(url, filename = 'via-media') {
  if (!url) return;
  const isNative = /^https:\/\/via-labs\.local/i.test(location.origin) || Boolean(window.viaNative);
  const href = (!isNative && /^https:\/\//i.test(url))
    ? `/api/media-proxy?url=${encodeURIComponent(url)}`
    : url;
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  if (/^https?:\/\//i.test(href)) a.target = '_blank';
  document.body.append(a);
  a.click();
  a.remove();
  showToast('Descarga iniciada');
}

function xmlEsc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function svgPoster(title, sub, c1, c2, badge = '') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="960" height="540" fill="url(#g)"/><circle cx="780" cy="110" r="190" fill="rgba(255,255,255,0.08)"/><circle cx="160" cy="460" r="220" fill="rgba(0,0,0,0.18)"/>${badge ? `<rect x="44" y="42" width="168" height="36" rx="18" fill="rgba(0,0,0,0.35)"/><text x="128" y="65" text-anchor="middle" fill="#e8ff9c" font-family="system-ui,sans-serif" font-size="16" font-weight="700">${xmlEsc(badge)}</text>` : ''}<text x="48" y="395" fill="#ffffff" font-family="system-ui,sans-serif" font-size="42" font-weight="800">${xmlEsc(title)}</text><text x="48" y="445" fill="rgba(255,255,255,0.82)" font-family="system-ui,sans-serif" font-size="22" font-weight="500">${xmlEsc(sub)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function svgAvatar(initials, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#a)"/><text x="48" y="59" text-anchor="middle" fill="#0b1208" font-family="system-ui,sans-serif" font-size="36" font-weight="800">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Demo fixture: what the screen shows before (or without) a real account. Fictional people and devices only:
// Ana is the demo user, Sofía a contact, and Ana's own devices are just 'Teléfono' and 'Computadora'.
const DEMO_SEED = {
  user: { name: 'Ana', handle: 'ana', device: 'Notebook · En línea' },
  activityBars: [
    { day: 'Lun', pct: 34 },
    { day: 'Mar', pct: 52 },
    { day: 'Mié', pct: 46 },
    { day: 'Jue', pct: 74 },
    { day: 'Vie', pct: 62 },
    { day: 'Sáb', pct: 86 },
    { day: 'Hoy', pct: 92, today: true },
  ],
  peers: [
    {
      id: 'demo_phone',
      name: 'Teléfono',
      subtitle: 'Tu teléfono · En línea · 🔥 5d',
      kind: 'person',
      online: true,
      unread: 2,
      sharePct: 84,
      lastTime: '14:22',
      preview: 'Sony WH-1000XM5 · $ 899.999',
    },
    {
      id: 'demo_contact_sofia',
      name: 'Sofía Méndez',
      handle: '@sofia',
      subtitle: '@sofia · Amiga · En línea',
      kind: 'person',
      online: true,
      unread: 1,
      sharePct: 92,
      lastTime: '14:25',
      preview: '¿Probamos una llamada o audio rápido?',
    },
    {
      id: 'demo_computer',
      name: 'Computadora',
      subtitle: 'PC Windows · Red local',
      kind: 'person',
      online: true,
      unread: 0,
      sharePct: 62,
      lastTime: '12:05',
      preview: 'Archivo build-mac.zip listo',
    },
    {
      id: 'demo_channel',
      name: 'Canal Teléfono ↔ Mac',
      handle: '#canal-telefono',
      subtitle: '2 integrantes · Canal E2EE compartido con tu teléfono',
      description: 'Canal compartido en vivo con tu teléfono para probar fotos, videos, hooks y opciones.',
      kind: 'space',
      visibility: 'private',
      broadcastMode: false,
      discussionGroupId: 'demo_phone',
      hooks: [
        { id: 'hk_demo_1', kind: 'stream_alert', label: 'Alerta de captura rápida', triggerEmoji: '📸', amountHint: '', enabled: true },
        { id: 'hk_demo_2', kind: 'custom_reaction', label: 'Enviar señal de prueba', triggerEmoji: '⚡', amountHint: '', enabled: true },
      ],
      recentActions: [
        { id: 'ra_demo_1', actor: 'Ana', action: 'Canal compartido activado', detail: 'Teléfono sumado como Admin', at: Date.now() - 3600_000 },
      ],
      members: [
        { id: 'me', name: 'Ana', handle: '@ana', role: 'owner' },
        { id: 'demo_phone', name: 'Teléfono', handle: '@ana · Suscriptor', role: 'admin' },
      ],
      online: true,
      unread: 2,
      sharePct: 86,
      lastTime: 'Ahora',
      preview: 'Canal compartido con tu teléfono · Fotos, video y pruebas',
    },
    {
      id: 'general',
      name: 'Vía Messenger',
      handle: '#via-messenger',
      isOfficial: true,
      systemGeneral: true,
      subtitle: 'Canal oficial · Novedades y guía',
      kind: 'space',
      broadcastMode: true,
      online: true,
      unread: 1,
      sharePct: 100,
      lastTime: 'Ahora',
      preview: 'Bienvenido a Vía Messenger · Guía rápida y novedades',
    },
    {
      id: 'notas',
      name: 'Notas rápidas',
      subtitle: 'Solo tus dispositivos',
      kind: 'space',
      online: true,
      unread: 0,
      sharePct: 31,
      lastTime: '20 nov',
      preview: 'Ideas de interfaz y componentes',
    },
  ],
  messages: {
    demo_phone: [
      { id: 'm1', dir: 'in', text: 'Probá pasar el cursor sobre el video de X (opt-in en el cabezal), hacer doble clic en cualquier burbuja para ❤️, o abrir QuickLook y deslizar con 2 dedos sin saltos:', time: '14:18', reactions: { '🔥': 1 } },
      {
        id: 'm2',
        dir: 'in',
        text: '',
        time: '14:19',
        link: {
          site: 'x.com',
          author: 'Isaac Bratzel',
          handle: '@isaacbratzel',
          avatar: svgAvatar('IB', '#b4f239', '#60a5fa'),
          title: 'Character Gen 1 — Drop a photo. Get a hero.',
          desc: 'Tired: Image to 3D. Wired: Image to playable character. Today we announce GAMEABLE — instant rigged avatars straight from a single frame.',
          url: 'https://x.com/isaacbratzel/status/2125895485021450732',
          hasVideo: true,
          videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
          image: svgPoster('Character Gen 1', 'Drop a photo · Get a playable hero', '#12242c', '#264f5a', 'VIDEO · X'),
          slides: [
            { kind: 'video', src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', poster: svgPoster('Character Gen 1', 'Doble clic ±10s · Mantener 2×', '#12242c', '#264f5a', 'VIDEO · X') },
            { kind: 'image', src: svgPoster('Rigging Pipeline', 'Mesh + Skeleton en < 4 segundos', '#1a1f2e', '#3a2d5c', 'SLIDE 2 / 2') },
          ],
          comments: [
            { author: '@dev_mora', text: 'Increíble lo limpio que sale el rig automático sin tocar Blender.' },
            { author: '@sofia_3d', text: '¿Soporta exportación directa a GLB con animaciones Mixamo?' },
          ],
          clean: true,
        },
      },
      {
        id: 'm3',
        dir: 'in',
        text: '',
        time: '14:21',
        link: {
          site: 'instagram.com',
          author: 'alpinef1team',
          handle: '@alpinef1team',
          avatar: svgAvatar('AF', '#38bdf8', '#f472b6'),
          title: 'Never without his helmet 🫶🩵',
          desc: 'Detrás de escena en el paddock antes de salir a pista. Deslizá los 3 slides en la tarjeta o en QuickLook.',
          url: 'https://www.instagram.com/reel/DgNvHCixJZI/',
          image: svgPoster('Franco & his helmet', 'Paddock · Slide 1 de 3', '#0f2042', '#1d4ed8', 'IG · 1 / 3'),
          slides: [
            { kind: 'image', src: svgPoster('Franco & his helmet', 'Paddock · Slide 1 de 3', '#0f2042', '#1d4ed8', 'IG · 1 / 3') },
            { kind: 'image', src: svgPoster('En boxes · Alpine', 'Preparación de neumáticos · Slide 2 de 3', '#162447', '#e11d48', 'IG · 2 / 3') },
            { kind: 'image', src: svgPoster('Vuelta rápida', 'Telemetría en vivo · Slide 3 de 3', '#0c1f1a', '#16a34a', 'IG · 3 / 3') },
          ],
          comments: [
            { author: '@f1_latam', text: 'Ese diseño de casco celeste y blanco es una locura 🔥' },
            { author: '@bruno_arg', text: 'Vamos Franco este finde!!' },
          ],
          related: [
            { title: 'Vuelta onboard · Silverstone', thumb: svgPoster('Onboard', 'F1', '#1e293b', '#0f172a') },
            { title: 'Diseño especial casco 2026', thumb: svgPoster('Casco', '2026', '#1e3a8a', '#0284c7') },
          ],
          clean: true,
        },
      },
      {
        id: 'm4',
        dir: 'out',
        text: '',
        time: '14:22',
        link: {
          site: 'mercadolibre.com.ar',
          author: 'Mercado Libre',
          avatar: svgAvatar('ML', '#facc15', '#eab308'),
          isProduct: true,
          price: '$ 899.999',
          installments: '12 cuotas sin interés',
          shipping: 'Llega gratis mañana',
          rating: '★ 4.9 (1.420)',
          title: 'Auriculares Sony WH-1000XM5 Noise Cancelling Bluetooth',
          desc: 'Cancelación activa líder con 8 micrófonos, 30 hs de batería y multipunto Bluetooth.',
          url: 'https://www.mercadolibre.com.ar/',
          image: svgPoster('Sony WH-1000XM5', '$ 899.999 · 12 cuotas sin interés', '#1f1d18', '#423920', 'ENVÍO GRATIS'),
          slides: [
            { kind: 'image', src: svgPoster('Sony WH-1000XM5', 'Negro Mate · Vista frontal', '#1f1d18', '#423920', 'PRODUCTO') },
            { kind: 'image', src: svgPoster('Estuche rígido incluido', '30 hs de autonomía · Carga rápida USB-C', '#181e24', '#2d3b48', 'DETALLE') },
          ],
          comments: [
            { author: 'Martín G. · ★ 5', text: 'La cancelación en avión es otro planeta, súper livianos.' },
            { author: 'Lucía R. · ★ 5', text: 'Llegaron al día siguiente en caja sellada.' },
          ],
          related: [
            { title: 'Bose QuietComfort Ultra', thumb: svgPoster('Bose QC', '$ 949.000', '#27272a', '#3f3f46') },
            { title: 'AirPods Max USB-C', thumb: svgPoster('AirPods Max', '$ 1.299.000', '#1e293b', '#334155') },
          ],
          clean: true,
        },
      },
    ],
    demo_contact_sofia: [
      { id: 's1', dir: 'in', text: '¡Hola! Ya me sumé a **Vía** desde el enlace de invitación sin pasar número de teléfono 🙌', time: '14:24', reactions: { '❤️': 1 } },
      { id: 's2', dir: 'in', text: '¿Probamos una llamada P2P o mandamos fotos por acá?', time: '14:25' },
    ],
    demo_computer: [
      { id: 'l1', dir: 'in', text: 'Compilación terminada sin errores.', time: '12:03', file: { name: 'via-preview-assets.zip', size: '18.4 MB', speed: '⚡ 42 MB/s · P2P directo' } },
      { id: 'l2', dir: 'out', text: 'Recibido directo por red local.', time: '12:05' },
    ],
    demo_channel: [
      {
        id: 'cm1',
        dir: 'in',
        author: 'Teléfono',
        time: '14:15',
        text: 'Canal compartido activo entre **Web / Mac** y **tu teléfono**. Acá podés probar todas las opciones del menú **⋮** del canal: **Foto del grupo**, **Editar canal**, **Conversación**, **Hooks** y **Contenido compartido**.',
        reactions: { '🔥': 1 },
      },
      {
        id: 'cm2',
        dir: 'out',
        author: 'Ana (@ana)',
        time: '14:17',
        link: {
          site: 'x.com',
          author: 'Isaac Bratzel',
          handle: '@isaacbratzel',
          avatar: svgAvatar('IB', '#b4f239', '#60a5fa'),
          title: 'Demo multimedia en canal con tu teléfono',
          desc: 'Clip de prueba listo para QuickLook y galería compartida.',
          url: 'https://x.com/isaacbratzel/status/2125895485021450732',
          hasVideo: true,
          videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
          image: svgPoster('Canal Teléfono ↔ Mac', 'Clip de prueba · QuickLook + Galería', '#12242c', '#264f5a', 'VIDEO'),
          slides: [
            { kind: 'video', src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', poster: svgPoster('Canal Teléfono ↔ Mac', 'Clip de prueba', '#12242c', '#264f5a', 'VIDEO') },
          ],
          clean: true,
        },
      },
    ],
    general: (typeof window !== 'undefined' && window.ViaCoreApi?.buildViaMessengerFeed)
      ? window.ViaCoreApi.buildViaMessengerFeed()
      : [
          { id: 'via_msg_welcome_1', dir: 'in', author: 'Vía Messenger', time: 'Novedades', text: '**Bienvenido a Vía Messenger**\nCanal oficial de novedades y guía rápida de funciones.' },
        ],
    notas: [
      { id: 'n1', dir: 'out', text: 'Mantener la interfaz clara para cualquier persona, sin exponer llaves ni puertos.', time: '20 nov' },
    ],
  },
  nearby: [
    { id: 'nb1', name: 'Teléfono', kind: 'Teléfono Android', distance: 'En tu misma red Wi-Fi', connected: true },
    { id: 'nb2', name: 'Computadora', kind: 'Escritorio Windows', distance: 'A pocos metros', connected: true },
    { id: 'nb3', name: 'iPad Pro', kind: 'Tablet', distance: 'Disponible para enlazar', connected: false },
  ],
  transfers: [
    { name: 'via-preview-assets.zip', size: '18.4 MB', target: 'Computadora', status: 'Entregado' },
    { name: 'brief-producto.pdf', size: '4.2 MB', target: 'Teléfono', status: 'Entregado' },
  ],
};

const appState = {
  tab: 'messages',
  theme: 'auto',
  readable: false,
  palette: 'lime',
  feedAutoplay: true,
  videoRelated: true,
  mobileRelated: true,
  videoCcAuto: true,
  videoLang: 'auto',
  voiceInstantSend: false,
  diagnosticsOptIn: (() => { try { return localStorage.getItem('via_v2_diag_optin') === '1'; } catch { return false; } })(),
  speculativePreload: false,
  quicklookFullscreen: false,
  showContactSearch: false,
  showChatSearch: false,
  chatSearchQuery: '',
  emojiTrayOpen: false,
  settingsQuery: '',
  allowAnonymous: true,
  callsFromTrustedOnly: false,
  // Labs: unfinished features (group hooks), off unless the person turns them on in Ajustes.
  labs: false,
  invitesTab: 'received',
  contactInvitesIn: [],
  contactInvitesOut: [],
  notifPreview: true,
  nearbyDiscovery: true,
  draftPreview: null,
  draftUrl: '',
  draftAttachments: [],
  replyTo: null,
  demoMode: true,
  coreConnected: false,
  agents: [],
  approvals: [],
  mcp: null,
  security: { enabled: false, totpEnabled: false, systemApprovalEnabled: false, unlocked: false, trusted: false, trustMinutes: 15 },
  nativeAuth: { available: false, enabled: false, label: 'Biometría del sistema' },
  filter: 'all',
  // Active room per channel ('' = main room). See modules/rooms-ui.js.
  roomByPeer: {},
  // Approval codes already answered from an approval card: code -> label.
  crewDone: new Map(),
  newRoomFor: '',
  search: '',
  activePeerId: window.innerWidth > 720 ? 'demo_phone' : '',
  user: { ...DEMO_SEED.user },
  peers: (() => {
    const base = structuredClone(DEMO_SEED.peers);
    try {
      const saved = JSON.parse(localStorage.getItem('via_v2_saved_contacts') || '[]');
      if (Array.isArray(saved)) {
        for (const p of saved) {
          if (p && p.name && !base.some(x => x.name.toLowerCase() === String(p.name).toLowerCase())) {
            base.unshift(p);
          }
        }
      }
    } catch {}
    return base;
  })(),
  messages: structuredClone(DEMO_SEED.messages),
  nearby: structuredClone(DEMO_SEED.nearby),
  transfers: structuredClone(DEMO_SEED.transfers),
};

const TAB_TITLES = {
  overview: 'Resumen',
  messages: 'Chats y canales',
  send: 'Enviar',
  nearby: 'Contactos',
  agents: 'Agentes y MCP',
  notifications: 'Notificaciones',
  settings: 'Ajustes',
};

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(msg) {
  const el = document.querySelector('#v2-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  try {
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  } catch {}
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    try { if (el.matches(':popover-open')) el.hidePopover(); } catch {}
    el.hidden = true;
  }, 2600);
}

function setTheme(theme) {
  appState.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  try { localStorage.setItem('via_v2_theme', theme); } catch {}
  document.querySelectorAll('[data-v2-theme]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.v2Theme === theme);
  });
  try {
    const isLight = theme === 'light' || (theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    window.ViaAndroidApp?.setTheme?.(Boolean(isLight));
  } catch {}
}

// Developer mode: editor-style font and spacing for desktop work (local preference).
function setReadable(on) {
  appState.readable = Boolean(on);
  document.documentElement.toggleAttribute('data-v2-readable', appState.readable);
  try { localStorage.setItem('via_v2_readable', appState.readable ? '1' : '0'); } catch {}
  document.querySelectorAll('[data-v2-readable-set]').forEach(btn => {
    btn.classList.toggle('is-active', (btn.dataset.v2ReadableSet === 'on') === appState.readable);
  });
}

function setPalette(palette) {
  appState.palette = palette || 'lime';
  document.documentElement.setAttribute('data-palette', appState.palette);
  try { localStorage.setItem('via_v2_palette', appState.palette); } catch {}
  document.querySelectorAll('[data-v2-palette]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.v2Palette === appState.palette);
  });
}

const feedScrollAnchorByPeer = new Map();
const savedScrollTopByPeer = new Map();
let cachedChatShell = null;
let cachedChatPeerId = '';
let cachedChatMsgSig = '';

function getPeerMsgSig(peerId) {
  const list = peerId ? (appState.messages[peerId] || []) : [];
  return `${list.length}:${list[list.length - 1]?.id || ''}:${appState.pinnedFeedOpen ? 1 : 0}:${appState.chatSearchQuery || ''}`;
}

function scrollFeedToNewest(stream) {
  if (!stream || !stream.isConnected) return;
  window.__viaProgScrollUntil = performance.now() + 60;
  stream.scrollTop = Math.max(0, stream.scrollHeight);
}

function positionStreamSilently(stream, applyPosition) {
  if (!stream || !stream.isConnected) return;
  const prevVis = stream.style.visibility;
  stream.style.visibility = 'hidden';
  // Force synchronous layout before scroll positioning so Chromium paints frame 1 at target offset
  void stream.scrollHeight;
  if (typeof applyPosition === 'function') applyPosition();
  stream.style.visibility = prevVis;
}

function captureFeedScrollAnchor(peerId = appState.activePeerId) {
  const stream = document.querySelector('#v2-stream');
  if (!stream || !stream.isConnected || !peerId) return null;
  if (stream.clientHeight < 40 || stream.scrollHeight < 40) {
    return feedScrollAnchorByPeer.get(peerId) || { atBottom: true, msgId: '', offsetFromTop: 0 };
  }
  savedScrollTopByPeer.set(peerId, stream.scrollTop);
  const maxScroll = Math.max(0, stream.scrollHeight - stream.clientHeight);
  if (stream.dataset.newer !== 'true' && (maxScroll <= 4 || (stream.scrollHeight - stream.scrollTop - stream.clientHeight) < 80)) {
    const anchor = { atBottom: true, msgId: '', offsetFromTop: 0 };
    feedScrollAnchorByPeer.set(peerId, anchor);
    return anchor;
  }
  if (stream.dataset.newer !== 'true' && stream.scrollTop <= 24 && stream.dataset.v2UserScrolled !== '1') {
    const anchor = { atBottom: true, msgId: '', offsetFromTop: 0 };
    feedScrollAnchorByPeer.set(peerId, anchor);
    return anchor;
  }
  const sRect = stream.getBoundingClientRect();
  const rows = stream.querySelectorAll('.v2-msg-row[data-v2-msg-id]');
  let picked = null;
  let bestDist = Infinity;
  const targetY = sRect.top + sRect.height * 0.35;
  // Rows follow visual order. Skip the prefix above the viewport.
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].getBoundingClientRect().bottom < sRect.top) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < rows.length; i++) {
    const row = rows[i];
    const r = row.getBoundingClientRect();
    if (r.top > sRect.bottom) break;
    if (r.height <= 0 || r.bottom < sRect.top || r.top > sRect.bottom) continue;
    const dist = Math.abs((r.top + r.height / 2) - targetY);
    if (dist < bestDist) {
      bestDist = dist;
      picked = { row, offsetFromTop: r.top - sRect.top };
    }
  }
  if (picked) {
    const pickedId = picked.row.dataset.v2MsgId || '';
    const anchor = { atBottom: false, msgId: pickedId, offsetFromTop: picked.offsetFromTop };
    feedScrollAnchorByPeer.set(peerId, anchor);
    return anchor;
  }
  const anchor = { atBottom: true, msgId: '', offsetFromTop: 0 };
  feedScrollAnchorByPeer.set(peerId, anchor);
  return anchor;
}

function restoreFeedScrollAnchor(stream, anchor) {
  if (!stream || !stream.isConnected) return;
  if (!anchor || anchor.atBottom || !anchor.msgId) {
    scrollFeedToNewest(stream);
    return;
  }
  const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(anchor.msgId) : String(anchor.msgId).replace(/"/g, '\\"');
  const row = stream.querySelector(`.v2-msg-row[data-v2-msg-id="${safeId}"]`);
  if (!row) {
    scrollFeedToNewest(stream);
    return;
  }
  const sRect = stream.getBoundingClientRect();
  const rRect = row.getBoundingClientRect();
  if (sRect.height < 20 || rRect.height <= 0) {
    scrollFeedToNewest(stream);
    return;
  }
  const delta = (rRect.top - sRect.top) - Number(anchor.offsetFromTop || 0);
  if (!Number.isFinite(delta)) {
    scrollFeedToNewest(stream);
    return;
  }
  if (Math.abs(delta) > 1) {
    window.__viaProgScrollUntil = performance.now() + 60;
    stream.scrollTop = Math.max(0, stream.scrollTop + delta);
  }
}

let readerBorrowedMedia = null;
let activeHeroMorphShell = null;

function removeHeroMorphShell() {
  if (activeHeroMorphShell) {
    try { activeHeroMorphShell.remove(); } catch {}
    activeHeroMorphShell = null;
  }
}

function paintHeroCanvasSnapshot(canvas, width, height, sourceEl, posterSrc = '') {
  const ctx = canvas?.getContext?.('2d');
  if (!ctx || width <= 0 || height <= 0) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(2, Math.round(width * dpr));
  canvas.height = Math.max(2, Math.round(height * dpr));
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#070a09';
  ctx.fillRect(0, 0, width, height);

  const drawCover = (mediaEl, mw, mh) => {
    if (!mediaEl || mw <= 0 || mh <= 0) return false;
    const scale = Math.max(width / mw, height / mh);
    const dw = mw * scale;
    const dh = mh * scale;
    const dx = (width - dw) / 2;
    const dy = (height - dh) / 2;
    try {
      ctx.drawImage(mediaEl, dx, dy, dw, dh);
      return true;
    } catch {
      return false;
    }
  };

  let drew = false;
  if (sourceEl?.tagName === 'VIDEO' && sourceEl.readyState >= 2 && sourceEl.videoWidth > 0) {
    drew = drawCover(sourceEl, sourceEl.videoWidth, sourceEl.videoHeight);
  } else if (sourceEl?.tagName === 'IMG' && sourceEl.complete && sourceEl.naturalWidth > 0) {
    drew = drawCover(sourceEl, sourceEl.naturalWidth, sourceEl.naturalHeight);
  }
  if (!drew && posterSrc) {
    const fallbackImg = Array.from(document.querySelectorAll('img')).find(img => img.complete && img.naturalWidth > 0 && (img.currentSrc === posterSrc || img.src === posterSrc));
    if (fallbackImg) {
      drew = drawCover(fallbackImg, fallbackImg.naturalWidth, fallbackImg.naturalHeight);
    }
    if (!drew) {
      const tmp = new Image();
      tmp.referrerPolicy = 'no-referrer';
      tmp.onload = () => { if (canvas.isConnected) drawCover(tmp, tmp.naturalWidth, tmp.naturalHeight); };
      tmp.src = posterSrc;
    }
  }
  if (!drew) {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.42, 8, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    grad.addColorStop(0, 'rgba(32, 42, 36, 0.92)');
    grad.addColorStop(1, 'rgba(7, 10, 9, 0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

function animateElementFlip(el, fromRect, duration = 300) {
  if (!el?.isConnected || !fromRect || fromRect.width < 24 || fromRect.height < 24 || typeof el.animate !== 'function') return null;
  const toRect = el.getBoundingClientRect();
  if (!toRect || toRect.width < 24 || toRect.height < 24) return null;
  const dx = fromRect.left - toRect.left;
  const dy = fromRect.top - toRect.top;
  const sx = fromRect.width / Math.max(1, toRect.width);
  const sy = fromRect.height / Math.max(1, toRect.height);
  const prevOrigin = el.style.transformOrigin;
  el.style.transformOrigin = 'top left';
  const anim = el.animate([
    { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` },
    { transform: 'translate3d(0, 0, 0) scale(1, 1)' },
  ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  anim.onfinish = () => { if (el.isConnected) el.style.transformOrigin = prevOrigin; };
  anim.oncancel = () => { if (el.isConnected) el.style.transformOrigin = prevOrigin; };
  return anim;
}

function launchHeroMediaMorph({
  fromRect,
  sourceEl = null,
  posterSrc = '',
  getToRect,
  fromRadius = 14,
  toRadius = 12,
  duration = 320,
  onSettled = null,
} = {}) {
  removeHeroMorphShell();
  if (!fromRect || fromRect.width < 24 || fromRect.height < 24) {
    onSettled?.();
    return null;
  }
  const shell = document.createElement('div');
  shell.className = 'v2-hero-morph-shell';
  shell.style.left = `${fromRect.left}px`;
  shell.style.top = `${fromRect.top}px`;
  shell.style.width = `${fromRect.width}px`;
  shell.style.height = `${fromRect.height}px`;
  shell.style.borderRadius = `${fromRadius}px`;
  const canvas = document.createElement('canvas');
  canvas.className = 'v2-hero-morph-canvas';
  paintHeroCanvasSnapshot(canvas, fromRect.width, fromRect.height, sourceEl, posterSrc);
  shell.append(canvas);
  document.body.append(shell);
  activeHeroMorphShell = shell;

  requestAnimationFrame(() => {
    const toRect = typeof getToRect === 'function' ? getToRect() : null;
    if (!shell.isConnected || !toRect || toRect.width < 24 || toRect.height < 24) {
      removeHeroMorphShell();
      onSettled?.();
      return;
    }
    const dx = toRect.left - fromRect.left;
    const dy = toRect.top - fromRect.top;
    const sx = toRect.width / Math.max(1, fromRect.width);
    const sy = toRect.height / Math.max(1, fromRect.height);
    const done = () => {
      if (activeHeroMorphShell === shell) {
        onSettled?.();
        shell.style.transition = 'opacity 90ms ease';
        shell.style.opacity = '0';
        setTimeout(() => { if (activeHeroMorphShell === shell) removeHeroMorphShell(); }, 95);
      }
    };
    if (typeof shell.animate === 'function') {
      const anim = shell.animate([
        { transform: 'translate3d(0, 0, 0) scale(1, 1)', borderRadius: `${fromRadius}px` },
        { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${toRadius}px` },
      ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
      anim.onfinish = done;
      anim.oncancel = done;
    } else {
      setTimeout(done, 16);
    }
  });
  return shell;
}

function syncReaderFullscreenUi(isStageFs) {
  const ico = isStageFs ? ICONS.collapse : ICONS.expand;
  const lbl = isStageFs ? 'Salir de pantalla completa' : 'Pantalla completa';
  document.querySelectorAll('[data-v2-ql-tool="fullscreen"], [data-v2-ql-fs-vid], [data-v2-ql-fs-stage]').forEach(btn => {
    btn.innerHTML = ico;
    btn.title = lbl;
    btn.setAttribute('aria-label', lbl);
    btn.setAttribute('aria-pressed', isStageFs ? 'true' : 'false');
  });
}

let readerHudIdleTimer = null;
function pulseReaderFullscreenHud(dlg) {
  if (!dlg || !dlg.classList.contains('is-stage-fullscreen')) return;
  dlg.classList.add('is-hud-active');
  clearTimeout(readerHudIdleTimer);
  readerHudIdleTimer = setTimeout(() => {
    if (!dlg.isConnected || !dlg.classList.contains('is-stage-fullscreen')) return;
    if (dlg.classList.contains('has-details-drawer')) return;
    if (dlg.querySelector('.v2-ql-video-wrap.has-menu-open, .v2-ql-video-wrap.is-scrubbing, .v2-ql-video-wrap.is-paused')) return;
    dlg.classList.remove('is-hud-active');
  }, 2400);
}

function toggleReaderStageFullscreen(forceState = null) {
  const dlg = document.getElementById('v2-reader-dialog');
  if (!dlg) return false;
  const next = typeof forceState === 'boolean' ? forceState : !dlg.classList.contains('is-stage-fullscreen');
  if (!next && (appState.quicklookFullscreen || readerState.directFullscreen)) {
    closeReaderToFeedFocus();
    return false;
  }
  if (next) dlg.classList.add('v2-reader-wide', 'is-fullscreen');
  dlg.classList.toggle('is-stage-fullscreen', next);
  if (!next) {
    dlg.classList.remove('has-details-drawer', 'is-hud-active');
    clearTimeout(readerHudIdleTimer);
    document.querySelectorAll('[data-v2-ql-tool="details"]').forEach(b => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
  } else {
    pulseReaderFullscreenHud(dlg);
  }
  if (next) {
    if (!window.viaAndroidCore && !document.fullscreenElement && typeof document.documentElement?.requestFullscreen === 'function') {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  } else if (document.fullscreenElement) {
    void document.exitFullscreen?.().catch(() => {});
  }
  syncReaderFullscreenUi(next);
  return next;
}

function teardownReaderMedia(dlg) {
  if (!dlg) return;
  const wasStageFs = dlg.classList.contains('is-stage-fullscreen');
  dlg.classList.remove('is-stage-fullscreen', 'has-details-drawer', 'is-hud-active');
  clearTimeout(readerHudIdleTimer);
  document.querySelectorAll('[data-v2-ql-tool="details"]').forEach(b => {
    b.classList.remove('is-active');
    b.setAttribute('aria-pressed', 'false');
  });
  if (wasStageFs && document.fullscreenElement) {
    void document.exitFullscreen?.().catch(() => {});
  }
  syncReaderFullscreenUi(false);
  if (readerBorrowedMedia && dlg.contains(readerBorrowedMedia.node)) {
    readerBorrowedMedia = null;
  }
  dlg.querySelectorAll('.v2-ql-video').forEach(qlVid => {
    try { qlVid._viaA11y?.destroy?.(); } catch {}
    if (document.pictureInPictureElement !== qlVid) {
      try { qlVid.pause(); qlVid.removeAttribute('src'); qlVid.load(); } catch {}
    }
  });
  dlg.querySelectorAll('iframe').forEach(ifr => {
    try { ifr.src = 'about:blank'; } catch {}
    try { ifr.remove(); } catch {}
  });
  const stage = dlg.querySelector('#v2-ql-stage');
  if (stage) stage.innerHTML = '';
}

function openDialog(id) {
  captureFeedScrollAnchor();
  const dlg = document.getElementById(id);
  if (!dlg) return;
  const hasClosedBy = 'closedBy' in HTMLDialogElement.prototype;
  // Arm 'closerequest' first so the originating click event never triggers immediate light-dismiss
  if (hasClosedBy) dlg.closedBy = 'closerequest';
  dlg.returnValue = '';
  if (!dlg.open) dlg.showModal();
  if (hasClosedBy) {
    requestAnimationFrame(() => {
      if (dlg.open) dlg.closedBy = 'any';
    });
  }
}

function closeDialog(id) {
  const savedAnchor = appState.activePeerId ? feedScrollAnchorByPeer.get(appState.activePeerId) : null;
  const dlg = document.getElementById(id);
  if (id === 'v2-reader-dialog' && dlg) teardownReaderMedia(dlg);
  const finishClose = () => {
    if (dlg) dlg.classList.remove('is-zoom-closing');
    if (dlg?.open) dlg.close('');
    const stream = document.querySelector('#v2-stream');
    if (stream) {
      requestAnimationFrame(() => restoreFeedScrollAnchor(stream, savedAnchor));
    }
    if (id === 'v2-reader-dialog' && stream) {
      stream.classList.remove('v2-feed-returning');
      requestAnimationFrame(() => {
        stream.classList.add('v2-feed-returning');
        setTimeout(() => stream.classList.remove('v2-feed-returning'), 260);
      });
    }
    if (typeof feedVideoPlayer !== 'undefined') feedVideoPlayer?.scheduleFocusCheck?.(60);
  };
  if (id === 'v2-reader-dialog' && dlg?.open && !dlg.classList.contains('is-zoom-closing')) {
    dlg.classList.add('is-zoom-closing');
    setTimeout(finishClose, 185);
    return;
  }
  finishClose();
}

document.addEventListener('cancel', (ev) => {
  if (ev.target?.id === 'v2-reader-dialog') {
    ev.preventDefault();
    if (ev.target.classList.contains('is-stage-fullscreen') && !(appState.quicklookFullscreen || readerState.directFullscreen)) {
      toggleReaderStageFullscreen(false);
      return;
    }
    closeReaderToFeedFocus();
  }
}, true);

document.addEventListener('close', (ev) => {
  if (ev.target?.tagName !== 'DIALOG') return;
  if (ev.target.id === 'v2-reader-dialog') {
    teardownReaderMedia(ev.target);
  }
  const savedAnchor = appState.activePeerId ? feedScrollAnchorByPeer.get(appState.activePeerId) : null;
  const stream = document.querySelector('#v2-stream');
  if (stream) {
    requestAnimationFrame(() => restoreFeedScrollAnchor(stream, savedAnchor));
  }
  if (typeof feedVideoPlayer !== 'undefined') feedVideoPlayer?.scheduleFocusCheck?.(60);
}, true);

const VIA_USER_AVATAR_KEY = 'via.user.avatar.v1';
const VIA_PEER_AVATARS_KEY = 'via.peer.avatars.v1';

function getUserAvatarUrl() {
  if (appState.user?.avatar) return appState.user.avatar;
  try {
    const saved = localStorage.getItem(VIA_USER_AVATAR_KEY) || '';
    if (saved && appState.user) appState.user.avatar = saved;
    return saved;
  } catch {
    return '';
  }
}

function saveUserAvatarUrl(dataUrl) {
  const clean = String(dataUrl || '');
  if (appState.user) appState.user.avatar = clean;
  try {
    if (clean) localStorage.setItem(VIA_USER_AVATAR_KEY, clean);
    else localStorage.removeItem(VIA_USER_AVATAR_KEY);
  } catch {}
}

function loadPeerAvatarsMap() {
  try {
    const raw = localStorage.getItem(VIA_PEER_AVATARS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getPeerAvatarUrl(peer) {
  if (!peer) return '';
  if (peer.avatar) return peer.avatar;
  const map = loadPeerAvatarsMap();
  return String(map[peer.id] || '');
}

function getActivePeer() {
  return appState.peers.find(p => p.id === appState.activePeerId) || appState.peers[0] || null;
}

function savePeerAvatarUrl(peerId, dataUrl) {
  if (!peerId) return;
  const map = loadPeerAvatarsMap();
  const clean = String(dataUrl || '');
  if (clean) map[peerId] = clean;
  else delete map[peerId];
  try { localStorage.setItem(VIA_PEER_AVATARS_KEY, JSON.stringify(map)); } catch {}
  const peer = appState.peers.find(p => p.id === peerId);
  if (peer) peer.avatar = clean;
}

function avatarInnerHtml(name, avatarUrl, isAgent) {
  if (avatarUrl) {
    return `<img class="v2-avatar-img" src="${esc(avatarUrl)}" alt="${esc(name || '')}" draggable="false">`;
  }
  return isAgent ? '✦' : esc((name || 'V').charAt(0).toUpperCase());
}

function applyAvatarToEl(el, name, avatarUrl, isAgent) {
  if (!el) return;
  el.classList.toggle('has-photo', Boolean(avatarUrl));
  el.innerHTML = avatarInnerHtml(name, avatarUrl, isAgent);
}

function openAvatarCropperModal(file, opts = {}) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        let dlg = document.getElementById('v2-avatar-crop-dialog');
        if (!dlg) {
          dlg = document.createElement('dialog');
          dlg.id = 'v2-avatar-crop-dialog';
          dlg.className = 'v2-dialog v2-avatar-crop-dialog';
          document.body.appendChild(dlg);
        }
        const title = opts.title || 'Ajustar foto de perfil';
        dlg.innerHTML = `
          <div class="v2-crop-shell">
            <header class="v2-crop-head">
              <div>
                <strong>${esc(title)}</strong>
                <small>Mové el círculo o acercá la foto para encuadrar</small>
              </div>
              <button type="button" class="v2-icon-sm" data-crop-act="cancel" aria-label="Cerrar">${ICONS.close}</button>
            </header>
            <div class="v2-crop-stage-wrap">
              <canvas id="v2-crop-canvas" class="v2-crop-canvas" width="300" height="300"></canvas>
            </div>
            <div class="v2-crop-controls">
              <div class="v2-crop-zoom-row">
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-crop-act="zoom-out" aria-label="Alejar">−</button>
                <input type="range" id="v2-crop-zoom" class="v2-crop-slider" min="1" max="3.2" step="0.02" value="1">
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-crop-act="zoom-in" aria-label="Acercar">+</button>
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-crop-act="rotate" title="Girar 90°">↻ 90°</button>
              </div>
              <div class="v2-crop-actions">
                <button type="button" class="v2-btn v2-btn-glass" data-crop-act="cancel">Cancelar</button>
                <button type="button" class="v2-btn v2-btn-accent" data-crop-act="save">Guardar foto</button>
              </div>
            </div>
          </div>`;

        const canvas = dlg.querySelector('#v2-crop-canvas');
        const ctx = canvas.getContext('2d');
        const zoomInput = dlg.querySelector('#v2-crop-zoom');
        const STAGE = 300;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = STAGE * dpr;
        canvas.height = STAGE * dpr;
        canvas.style.width = `${STAGE}px`;
        canvas.style.height = `${STAGE}px`;

        let rotDeg = 0;
        let zoom = 1;
        // Circle center (cx, cy) and radius (r) in stage coordinates — movable like Telegram!
        let cx = STAGE / 2;
        let cy = STAGE / 2;
        const baseR = 112;
        let dragging = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let startCx = cx;
        let startCy = cy;
        let pinchDist0 = 0;
        let pinchZoom0 = 1;

        const getImgMetrics = () => {
          const swapped = (Math.abs(rotDeg) % 180) === 90;
          const natW = swapped ? img.naturalHeight : img.naturalWidth;
          const natH = swapped ? img.naturalWidth : img.naturalHeight;
          const fitScale = Math.min(STAGE / natW, STAGE / natH);
          const drawW = natW * fitScale;
          const drawH = natH * fitScale;
          const left = (STAGE - drawW) / 2;
          const top = (STAGE - drawH) / 2;
          return { natW, natH, fitScale, drawW, drawH, left, top };
        };

        const getRadius = () => {
          const m = getImgMetrics();
          const maxR = Math.min(baseR, m.drawW / 2, m.drawH / 2);
          return Math.max(36, maxR / zoom);
        };

        const clampCircle = () => {
          const m = getImgMetrics();
          const r = getRadius();
          cx = Math.max(m.left + r, Math.min(m.left + m.drawW - r, cx));
          cy = Math.max(m.top + r, Math.min(m.top + m.drawH - r, cy));
        };

        const draw = () => {
          clampCircle();
          const m = getImgMetrics();
          const r = getRadius();
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, STAGE, STAGE);
          ctx.fillStyle = '#0B0E0D';
          ctx.fillRect(0, 0, STAGE, STAGE);

          // Draw full image fitted inside stage
          ctx.save();
          ctx.translate(STAGE / 2, STAGE / 2);
          ctx.rotate((rotDeg * Math.PI) / 180);
          const sw = (Math.abs(rotDeg) % 180) === 90 ? m.drawH : m.drawW;
          const sh = (Math.abs(rotDeg) % 180) === 90 ? m.drawW : m.drawH;
          ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
          ctx.restore();

          // Darkened scrim outside the movable circle
          ctx.save();
          ctx.fillStyle = 'rgba(7, 10, 9, 0.64)';
          ctx.beginPath();
          ctx.rect(0, 0, STAGE, STAGE);
          ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
          ctx.fill('evenodd');
          ctx.restore();

          // Crisp Vía fluor-lime circular ring + subtle crosshair while dragging
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = '#D5FF5F';
          ctx.lineWidth = 2.25;
          ctx.stroke();
          if (dragging) {
            ctx.strokeStyle = 'rgba(213, 255, 95, 0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx - r * 0.45, cy);
            ctx.lineTo(cx + r * 0.45, cy);
            ctx.moveTo(cx, cy - r * 0.45);
            ctx.lineTo(cx, cy + r * 0.45);
            ctx.stroke();
          }
          ctx.restore();
          ctx.restore();
        };

        const exportCroppedDataUrl = () => {
          clampCircle();
          const m = getImgMetrics();
          const r = getRadius();
          const OUT = 256;
          // First render rotated image to an offscreen stage canvas at 2x resolution
          const stageOut = document.createElement('canvas');
          const hi = 2;
          stageOut.width = STAGE * hi;
          stageOut.height = STAGE * hi;
          const sctx = stageOut.getContext('2d');
          sctx.save();
          sctx.translate((STAGE * hi) / 2, (STAGE * hi) / 2);
          sctx.rotate((rotDeg * Math.PI) / 180);
          const sw = ((Math.abs(rotDeg) % 180) === 90 ? m.drawH : m.drawW) * hi;
          const sh = ((Math.abs(rotDeg) % 180) === 90 ? m.drawW : m.drawH) * hi;
          sctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
          sctx.restore();

          const out = document.createElement('canvas');
          out.width = OUT;
          out.height = OUT;
          const octx = out.getContext('2d');
          octx.save();
          octx.beginPath();
          octx.arc(OUT / 2, OUT / 2, OUT / 2, 0, Math.PI * 2);
          octx.closePath();
          octx.clip();
          const sx = (cx - r) * hi;
          const sy = (cy - r) * hi;
          const sSize = r * 2 * hi;
          octx.drawImage(stageOut, sx, sy, sSize, sSize, 0, 0, OUT, OUT);
          octx.restore();
          try {
            const webp = out.toDataURL('image/webp', 0.9);
            if (webp.startsWith('data:image/webp')) return webp;
          } catch {}
          return out.toDataURL('image/jpeg', 0.9);
        };

        const stagePoint = (clientX, clientY) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((clientX - rect.left) / rect.width) * STAGE,
            y: ((clientY - rect.top) / rect.height) * STAGE,
          };
        };

        canvas.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          dragging = true;
          canvas.setPointerCapture?.(e.pointerId);
          const pt = stagePoint(e.clientX, e.clientY);
          dragStartX = pt.x;
          dragStartY = pt.y;
          startCx = cx;
          startCy = cy;
          draw();
        });
        canvas.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          const pt = stagePoint(e.clientX, e.clientY);
          cx = startCx + (pt.x - dragStartX);
          cy = startCy + (pt.y - dragStartY);
          draw();
        });
        const stopDrag = () => {
          if (!dragging) return;
          dragging = false;
          draw();
        };
        canvas.addEventListener('pointerup', stopDrag);
        canvas.addEventListener('pointercancel', stopDrag);
        canvas.addEventListener('wheel', (e) => {
          e.preventDefault();
          zoom = Math.max(1, Math.min(3.2, zoom + (e.deltaY < 0 ? 0.12 : -0.12)));
          zoomInput.value = String(zoom.toFixed(2));
          draw();
        }, { passive: false });
        canvas.addEventListener('touchstart', (e) => {
          if (e.touches.length === 2) {
            dragging = false;
            pinchDist0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            pinchZoom0 = zoom;
          }
        }, { passive: true });
        canvas.addEventListener('touchmove', (e) => {
          if (e.touches.length === 2 && pinchDist0 > 10) {
            e.preventDefault();
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            zoom = Math.max(1, Math.min(3.2, pinchZoom0 * (d / pinchDist0)));
            zoomInput.value = String(zoom.toFixed(2));
            draw();
          }
        }, { passive: false });

        zoomInput.addEventListener('input', () => {
          zoom = Math.max(1, Math.min(3.2, Number(zoomInput.value) || 1));
          draw();
        });

        let finished = false;
        const finish = (val) => {
          if (finished) return;
          finished = true;
          try { dlg.close(); } catch {}
          resolve(val);
        };

        dlg.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-crop-act]');
          if (!btn) return;
          const act = btn.dataset.cropAct;
          if (act === 'cancel') finish(null);
          else if (act === 'rotate') {
            rotDeg = (rotDeg + 90) % 360;
            cx = STAGE / 2;
            cy = STAGE / 2;
            draw();
          } else if (act === 'zoom-in') {
            zoom = Math.min(3.2, zoom + 0.25);
            zoomInput.value = String(zoom.toFixed(2));
            draw();
          } else if (act === 'zoom-out') {
            zoom = Math.max(1, zoom - 0.25);
            zoomInput.value = String(zoom.toFixed(2));
            draw();
          } else if (act === 'save') {
            if (typeof triggerHaptic === 'function') triggerHaptic(14);
            finish(exportCroppedDataUrl());
          }
        });
        dlg.addEventListener('cancel', () => finish(null), { once: true });

        try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
        draw();
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function pickAndCropAvatar({ title = 'Foto de perfil', onSave }) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.opacity = '0';
  document.body.appendChild(input);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    input.remove();
  };
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    cleanup();
    if (!file) return;
    const dataUrl = await openAvatarCropperModal(file, { title });
    if (dataUrl && typeof onSave === 'function') onSave(dataUrl);
  }, { once: true });
  setTimeout(cleanup, 120000);
  input.click();
}

function totalUnread() {
  return appState.peers.reduce((sum, p) => sum + (p.unread || 0), 0);
}

function getInvitesStorageKey(dir) {
  const h = String(appState.user?.handle || 'local').trim().toLowerCase().replace(/^@+/, '') || 'local';
  return `via_v2_invites_${dir}_${h}`;
}
function loadContactInvitesFromStorage() {
  try {
    const rawIn = JSON.parse(localStorage.getItem(getInvitesStorageKey('in')) || '[]');
    const rawOut = JSON.parse(localStorage.getItem(getInvitesStorageKey('out')) || '[]');
    appState.contactInvitesIn = Array.isArray(rawIn) ? rawIn.filter(x => x && x.id && x.status === 'pending') : [];
    appState.contactInvitesOut = Array.isArray(rawOut) ? rawOut.filter(x => x && x.id && x.status === 'pending') : [];
  } catch {
    appState.contactInvitesIn = [];
    appState.contactInvitesOut = [];
  }
}
function saveContactInvitesToStorage() {
  try {
    localStorage.setItem(getInvitesStorageKey('in'), JSON.stringify((appState.contactInvitesIn || []).slice(0, 50)));
    localStorage.setItem(getInvitesStorageKey('out'), JSON.stringify((appState.contactInvitesOut || []).slice(0, 50)));
  } catch {}
}
function getIncomingInvitations() {
  const linkedPeerIds = new Set((appState.peers || []).filter(p => p.kind === 'person').map(p => p.id));
  const linkedPeerNames = new Set((appState.peers || []).filter(p => p.kind === 'person').map(p => String(p.name || '').trim().toLowerCase()).filter(Boolean));
  const dismissedPairs = appState._dismissedPairingIds || (appState._dismissedPairingIds = new Set());
  const pairItems = (appState.pairings || []).filter(pr => {
    if (!pr || (pr.status && pr.status !== 'pending')) return false;
    if (dismissedPairs.has(pr.id)) return false;
    if (pr.peer?.id && linkedPeerIds.has(pr.peer.id)) return false;
    const pn = String(pr.peer?.name || '').trim().toLowerCase();
    if (pn && linkedPeerNames.has(pn)) return false;
    return true;
  }).map(pr => ({
    kind: 'pair',
    id: pr.id,
    code: pr.code || '',
    name: pr.peer?.name || 'Nuevo equipo',
    handle: pr.peer?.handle ? `@${String(pr.peer.handle).replace(/^@+/, '')}` : '',
    subtitle: pr.code ? `Wi-Fi / QR · Código ${pr.code}` : 'Solicitud de vinculación P2P',
    at: pr.createdAt || Date.now(),
  }));
  const contactItems = (appState.contactInvitesIn || []).filter(inv => {
    if (!inv || inv.status !== 'pending') return false;
    if (dismissedPairs.has(inv.id)) return false;
    return true;
  }).map(inv => ({
    kind: 'contact',
    id: inv.id,
    name: inv.name || `@${inv.handle || 'contacto'}`,
    handle: inv.handle ? `@${String(inv.handle).replace(/^@+/, '')}` : '',
    subtitle: inv.note || 'Quiere conectar con vos en Vía',
    at: inv.at || Date.now(),
  }));
  return [...pairItems, ...contactItems];
}
function getOutgoingInvitations() {
  const linkedPeerIds = new Set((appState.peers || []).filter(p => p.kind === 'person').map(p => p.id));
  const pairOut = (appState.outgoingPairs || [])
    .filter(pr => pr && pr.status === 'pending' && !(pr.peer?.id && linkedPeerIds.has(pr.peer.id)))
    .map(pr => ({
      kind: 'pair',
      id: pr.id,
      name: pr.peer?.name || 'Equipo invitado',
      handle: pr.peer?.handle ? `@${String(pr.peer.handle).replace(/^@+/, '')}` : '',
      subtitle: pr.code ? `Esperando aprobación · Código ${pr.code}` : 'Esperando aprobación en el otro equipo',
      at: pr.createdAt || Date.now(),
    }));
  const contactOut = (appState.contactInvitesOut || [])
    .filter(inv => inv && inv.status === 'pending')
    .map(inv => ({
      kind: 'contact',
      id: inv.id,
      name: inv.name || `@${inv.handle || 'contacto'}`,
      handle: inv.handle ? `@${String(inv.handle).replace(/^@+/, '')}` : '',
      subtitle: inv.note || 'Invitación enviada · Pendiente de aceptación',
      at: inv.at || Date.now(),
    }));
  return [...pairOut, ...contactOut];
}
function sendContactInvite(rawHandle, note = '') {
  const clean = String(rawHandle || '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  if (!clean) return null;
  const exists = (appState.contactInvitesOut || []).find(x => x.status === 'pending' && String(x.handle || '').toLowerCase() === clean);
  if (exists) return exists;
  const item = {
    id: `cinv_out_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    handle: clean,
    name: `@${clean}`,
    note: note || 'Invitación enviada · Pendiente de aceptación',
    status: 'pending',
    at: Date.now(),
  };
  appState.contactInvitesOut = [item, ...(appState.contactInvitesOut || [])].slice(0, 50);
  saveContactInvitesToStorage();
  updateChrome();
  return item;
}
function acceptContactInvite(id) {
  const inv = (appState.contactInvitesIn || []).find(x => x.id === id);
  if (!inv) return;
  appState.contactInvitesIn = (appState.contactInvitesIn || []).filter(x => x.id !== id);
  saveContactInvitesToStorage();
  const cleanHandle = String(inv.handle || inv.name || 'contacto').replace(/^@+/, '');
  const existing = appState.peers.find(p => String(p.handle || '').replace(/^@+/, '').toLowerCase() === cleanHandle.toLowerCase());
  if (!existing) {
    const newPeer = {
      id: `peer_${cleanHandle}_${Date.now().toString(36)}`,
      name: inv.name && !inv.name.startsWith('@') ? inv.name : `@${cleanHandle}`,
      handle: `@${cleanHandle}`,
      subtitle: 'Contacto conectado · Cifrado E2EE',
      kind: 'person',
      online: true,
      unread: 0,
      sharePct: 100,
      lastTime: 'Ahora',
      preview: 'Invitación aceptada · Ya pueden chatear',
      pinnedIds: [],
    };
    appState.peers.unshift(newPeer);
    appState.activePeerId = newPeer.id;
  } else {
    appState.activePeerId = existing.id;
  }
  updateChrome();
  renderCurrentTab();
  showToast(`@${cleanHandle} agregado a tus contactos`);
}
function rejectContactInvite(id) {
  appState.contactInvitesIn = (appState.contactInvitesIn || []).filter(x => x.id !== id);
  (appState._dismissedPairingIds || (appState._dismissedPairingIds = new Set())).add(id);
  saveContactInvitesToStorage();
  updateChrome();
  renderCurrentTab();
  showToast('Invitación rechazada');
}
function cancelOutgoingInvite(id) {
  appState.contactInvitesOut = (appState.contactInvitesOut || []).filter(x => x.id !== id);
  appState.outgoingPairs = (appState.outgoingPairs || []).filter(x => x.id !== id);
  saveContactInvitesToStorage();
  updateChrome();
  renderCurrentTab();
  showToast('Invitación cancelada');
}

function updateChrome() {
  const crumb = document.querySelector('#v2-crumb-current');
  if (crumb) crumb.textContent = TAB_TITLES[appState.tab] || 'Resumen';

  document.querySelectorAll('[data-v2-tab]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.v2Tab === appState.tab);
  });

  const unread = totalUnread();
  const incomingInvites = getIncomingInvitations();
  const bellTotal = unread + incomingInvites.length;
  const dockBadge = document.querySelector('#v2-dock-unread');
  const bellBadge = document.querySelector('#v2-bell-count');
  const dockNotifBadge = document.querySelector('#v2-dock-notif');
  const dockInvitesBadge = document.querySelector('#v2-dock-invites');
  if (dockBadge) {
    dockBadge.textContent = String(unread);
    dockBadge.hidden = unread === 0;
  }
  if (bellBadge) {
    bellBadge.textContent = String(bellTotal);
    bellBadge.hidden = bellTotal === 0;
  }
  if (dockNotifBadge) {
    dockNotifBadge.textContent = String(bellTotal);
    dockNotifBadge.hidden = bellTotal === 0;
  }
  if (dockInvitesBadge) {
    dockInvitesBadge.textContent = String(incomingInvites.length);
    dockInvitesBadge.hidden = incomingInvites.length === 0;
  }

  const initial = (appState.user.name || 'F').charAt(0).toUpperCase();
  const userAvUrl = getUserAvatarUrl();
  const railAv = document.querySelector('#v2-rail-avatar');
  const popAv = document.querySelector('#v2-pop-avatar');
  const popName = document.querySelector('#v2-pop-name');
  const popHandle = document.querySelector('#v2-pop-handle');
  const tech = document.querySelector('#v2-tech-details');
  const demoLbl = document.querySelector('#v2-demo-label');
  applyAvatarToEl(railAv, appState.user.name || initial, userAvUrl, false);
  applyAvatarToEl(popAv, appState.user.name || initial, userAvUrl, false);
  if (popName) popName.textContent = appState.user.name;
  if (popHandle) popHandle.textContent = `@${appState.user.handle} · ${appState.demoMode ? 'Vista interactiva' : 'Conectado'}`;
  if (tech) tech.textContent = `Modo: ${appState.demoMode ? 'Vista previa interactiva' : 'Sesión en vivo'} · Contenido cifrado de extremo a extremo · Sin rastreadores.`;
  if (demoLbl) demoLbl.textContent = appState.demoMode ? 'Cambiar a sesión real' : 'Probar vista previa demo';

  renderNotifPopover();
}

function renderNotifPopover() {
  const stack = document.querySelector('#v2-notif-stack');
  if (!stack) return;
  const incomingInv = getIncomingInvitations();
  const outgoingInv = getOutgoingInvitations();
  const pendingPeers = appState.peers.filter(p => p.unread > 0);
  if (!incomingInv.length && !pendingPeers.length) {
    stack.innerHTML = `
      <p style="margin:6px 0;font-size:13px;color:var(--v2-ink-muted)">No tenés mensajes ni invitaciones pendientes.</p>
      ${outgoingInv.length ? `<button type="button" class="v2-link-btn" data-v2-open-invites-panel style="margin-top:4px;">Ver ${outgoingInv.length} invitación${outgoingInv.length > 1 ? 'es' : ''} enviada${outgoingInv.length > 1 ? 's' : ''} →</button>` : ''}`;
    return;
  }
  const invHtml = incomingInv.length ? `
    <div class="v2-notif-sec-lbl">Invitaciones recibidas (${incomingInv.length})</div>
    ${incomingInv.map(inv => `
      <div class="v2-notif-inv-row">
        <div class="v2-notif-inv-info">
          <strong>${esc(inv.name)}${inv.handle && inv.name !== inv.handle ? ` · ${esc(inv.handle)}` : ''}</strong>
          <small>${esc(inv.subtitle)}</small>
        </div>
        <div class="v2-notif-inv-btns">
          ${inv.kind === 'pair'
            ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-pair-accept="${esc(inv.id)}::${esc(inv.code || '')}">Aceptar</button>
               <button type="button" class="v2-icon-sm" data-v2-pair-reject="${esc(inv.id)}" title="Rechazar" aria-label="Rechazar">${ICONS.close}</button>`
            : `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-cinv-accept="${esc(inv.id)}">Aceptar</button>
               <button type="button" class="v2-icon-sm" data-v2-cinv-reject="${esc(inv.id)}" title="Rechazar" aria-label="Rechazar">${ICONS.close}</button>`}
        </div>
      </div>`).join('')}` : '';
  const msgHtml = pendingPeers.length ? `
    ${incomingInv.length ? `<div class="v2-notif-sec-lbl">Mensajes sin leer (${pendingPeers.length})</div>` : ''}
    ${pendingPeers.map(p => `
      <button type="button" class="v2-notif-item" data-v2-jump-peer="${esc(p.id)}">
        <strong>${esc(p.name)} · ${p.unread} nuevo${p.unread > 1 ? 's' : ''}</strong>
        <small>${esc(p.preview)}</small>
      </button>
    `).join('')}` : '';
  const footHtml = (incomingInv.length || outgoingInv.length)
    ? `<button type="button" class="v2-link-btn" data-v2-open-invites-panel style="margin-top:6px;">Abrir panel de invitaciones →</button>`
    : '';
  stack.innerHTML = `${invHtml}${msgHtml}${footHtml}`;
}

function renderOverview() {
  const main = document.querySelector('#v2-main');
  const allMsgs = Object.values(appState.messages).flat();
  const linkMsgs = allMsgs.filter(m => m.link);
  const unread = totalUnread();
  const onlineCount = appState.peers.filter(p => p.online).length;

  main.innerHTML = `
    <section class="v2-overview">
      <div class="v2-hero-row">
        <div>
          <h1 class="v2-hero-title">Hola, ${esc(appState.user.name)}</h1>
          <p class="v2-hero-sub">Red privada · ${onlineCount} equipos activos · ${unread} pendiente${unread === 1 ? '' : 's'} por revisar</p>
        </div>
        <div class="v2-hero-actions">
          <button type="button" class="v2-btn v2-btn-glass" data-v2-action="open-security">
            ${ICONS.shield}
            <span>Privacidad</span>
          </button>
          <button type="button" class="v2-btn v2-btn-accent" data-v2-tab-jump="send">
            ${ICONS.plus}
            <span>Enviar archivo</span>
          </button>
        </div>
      </div>

      <div class="v2-kpi-grid">
        <button type="button" class="v2-kpi-card v2-kpi-blue" data-v2-tab-jump="messages">
          <span class="v2-kpi-label">Mensajes y enlaces</span>
          <strong class="v2-kpi-value">${allMsgs.length}</strong>
          <div class="v2-kpi-bar"><span style="width: 78%"></span></div>
          <div class="v2-kpi-foot"><span class="v2-trend-up">+${unread || 1} hoy</span> · Sin rastreadores</div>
        </button>

        <button type="button" class="v2-kpi-card v2-kpi-olive" data-v2-tab-jump="nearby">
          <span class="v2-kpi-label">Equipos en tu red</span>
          <strong class="v2-kpi-value">${onlineCount} activos</strong>
          <div class="v2-kpi-foot">Conexión directa entre tus dispositivos</div>
        </button>

        <button type="button" class="v2-kpi-card v2-kpi-amber" data-v2-tab-jump="send">
          <span class="v2-kpi-label">Archivos compartidos</span>
          <strong class="v2-kpi-value">${appState.transfers.length} envíos</strong>
          <div class="v2-kpi-foot">Entrega directa sin límite de tamaño</div>
        </button>

        <button type="button" class="v2-kpi-card v2-kpi-smoke" data-v2-action="open-security">
          <span class="v2-kpi-label">Cifrado de extremo a extremo</span>
          <strong class="v2-kpi-value">100%</strong>
          <div class="v2-kpi-foot">Solo vos y tus contactos leen esto</div>
        </button>
      </div>

      <div class="v2-bento-row">
        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Actividad y enlaces compartidos</h2>
              <p>Últimos 7 días entre tus dispositivos</p>
            </div>
            <div class="v2-legend">
              <span><i class="v2-legend-dot"></i>Compartido</span>
            </div>
          </div>

          <div class="v2-chart-wrap" aria-label="Actividad semanal">
            <div class="v2-chart-target" aria-hidden="true"></div>
            ${DEMO_SEED.activityBars.map(bar => `
              <div class="v2-bar-col ${bar.today ? 'is-today' : ''}">
                <div class="v2-bar-track">
                  <div class="v2-bar-fill" style="height: ${bar.pct}%"></div>
                </div>
                <span class="v2-bar-label">${esc(bar.day)}</span>
              </div>
            `).join('')}
          </div>

          <div class="v2-recent-links">
            ${linkMsgs.slice(0, 2).map(m => `
              <button type="button" class="v2-mini-link" data-v2-read-link="${esc(m.id)}">
                <div class="v2-mini-link-top">
                  <span>${esc(m.link.site)}</span>
                  <span class="v2-badge-clean">Sin trackers</span>
                </div>
                <strong>${esc(m.link.title)}</strong>
              </button>
            `).join('')}
          </div>
        </article>

        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Tu red por espacio</h2>
              <p>Tocá para abrir la conversación</p>
            </div>
            <button type="button" class="v2-link-btn" data-v2-tab-jump="messages">Ver todos ›</button>
          </div>

          <div class="v2-stage-list">
            ${appState.peers.map(p => `
              <button type="button" class="v2-stage-row" data-v2-jump-peer="${esc(p.id)}">
                <div class="v2-stage-top">
                  <span class="v2-stage-name">${esc(p.name)}</span>
                  <span class="v2-stage-meta">${p.unread ? `${p.unread} nuevo(s)` : esc(p.lastTime)}</span>
                </div>
                <div class="v2-stage-bar"><span style="width: ${p.sharePct || 50}%"></span></div>
              </button>
            `).join('')}
          </div>
        </article>
      </div>
    </section>
  `;
}

function formatMessageMarkdown(raw) {
  const src = String(raw || '');
  if (!src) return '';
  // Everything that is already safe HTML (code, links) is set aside and restored at the end.
  const stash = [];
  const keep = (html) => `@@V2K${stash.push(html) - 1}@@`;
  let text = src.replace(/(`{3,})([a-z0-9_+-]*)[ \t]*\n?([\s\S]*?)\1/gi, (_, _fence, lang, code) =>
    keep(`<pre class="v2-md-pre"${lang ? ` data-lang="${esc(lang)}"` : ''}><code>${esc(code.replace(/\n$/, ''))}</code></pre>`));
  text = esc(text);
  text = text.replace(/`([^`\n]+)`/g, (_, code) => keep(`<code class="v2-md-code">${code}</code>`));

  const link = (url, label) => keep(`<a class="v2-inline-link" href="${url}" target="_blank" rel="noopener noreferrer" data-v2-ext-link>${label}</a>`);
  const inline = (s) => s
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_, label, url) => link(url, label))
    .replace(/(https?:\/\/(?:(?!&(?:gt|lt|quot|#39);)[^\s<>"')])+)/gi, (m) => link(m, m))
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  const UL = /^\s*[-*•+][ \t]+(.*)$/;
  const OL = /^\s*(\d+)[.)][ \t]+(.*)$/;
  const HEAD = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/;
  const HR = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
  const QUOTE = /^\s*&gt;[ \t]?(.*)$/;
  const CODE = /^@@V2K(\d+)@@$/;
  const isSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(l || '');
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const startsBlock = (l, next) => HEAD.test(l) || HR.test(l) || QUOTE.test(l) || UL.test(l) || OL.test(l)
    || (CODE.test(l.trim()) && stash[Number(l.trim().match(CODE)[1])]?.startsWith('<pre'))
    || (l.includes('|') && isSep(next));

  const lines = text.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    let m;
    if ((m = line.trim().match(CODE)) && stash[Number(m[1])]?.startsWith('<pre')) {
      out.push(stash[Number(m[1])]);
      i += 1;
    } else if ((m = line.match(HEAD))) {
      out.push(`<div class="v2-md-h v2-md-h${m[1].length}">${inline(m[2])}</div>`);
      i += 1;
    } else if (HR.test(line)) {
      out.push('<hr class="v2-md-hr">');
      i += 1;
    } else if (QUOTE.test(line)) {
      const q = [];
      while (i < lines.length && (m = lines[i].match(QUOTE))) { q.push(inline(m[1])); i += 1; }
      out.push(`<blockquote class="v2-md-quote">${q.join('<br>')}</blockquote>`);
    } else if (UL.test(line)) {
      const items = [];
      while (i < lines.length && (m = lines[i].match(UL))) { items.push(`<li>${inline(m[1])}</li>`); i += 1; }
      out.push(`<ul class="v2-md-list">${items.join('')}</ul>`);
    } else if (OL.test(line)) {
      const start = Number(line.match(OL)[1]);
      const items = [];
      while (i < lines.length && (m = lines[i].match(OL))) { items.push(`<li>${inline(m[2])}</li>`); i += 1; }
      out.push(`<ol class="v2-md-list" start="${start}">${items.join('')}</ol>`);
    } else if (line.includes('|') && isSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { rows.push(cells(lines[i])); i += 1; }
      out.push(`<div class="v2-md-table-wrap"><table class="v2-md-table"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) {
        para.push(inline(lines[i]));
        i += 1;
      }
      out.push(`<p class="v2-md-p">${para.join('<br>')}</p>`);
    }
  }

  let html = out.join('');
  for (let pass = 0; pass < 3 && /@@V2K\d+@@/.test(html); pass += 1) {
    html = html.replace(/@@V2K(\d+)@@/g, (whole, n) => stash[Number(n)] ?? whole);
  }
  return html;
}

const agentThinkingByPeer = new Map();

function plainPreview(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function roomsInfoFor(peer) {
  const inf = window.ViaRoomsUi?.info(peer, appState.messages[peer?.id] || []) || null;
  // A channel being given its first room shows the (still empty) tree so the form has a place.
  if (!inf && peer && appState.newRoomFor === peer.id) return { kind: 'channel', main: { id: '', name: 'General' }, rooms: [], roster: [], pending: [] };
  return inf;
}

// Active room of a channel: '' (main) or a room id; undefined when the channel has no rooms.
function activeRoomFor(peer, inf = roomsInfoFor(peer)) {
  if (!inf) return undefined;
  const r = appState.roomByPeer[peer.id] ?? '';
  return r === '' || inf.rooms.some(x => x.id === r) ? r : '';
}

// Room a new message from the composer belongs to ('' = main room).
function composeRoom(peer) {
  if (!peer || (peer.kind !== 'space' && peer.kind !== 'channel')) return '';
  return activeRoomFor(peer) || '';
}

document.addEventListener('submit', (e) => {
  const form = e.target?.closest?.('.v2-new-room-form');
  if (!form) return;
  e.preventDefault();
  createRoom(appState.peers.find(p => p.id === form.dataset.v2Peer), form.querySelector('input')?.value);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.target?.closest?.('.v2-new-room-form')) { appState.newRoomFor = ''; renderMessages(); }
});

// Sends a control command (e.g. "/aprobar ABC123") to an assistant channel's main room.
let approvalInFlight = false;
function sendCrewCommand(peerId, text, room = '') {
  const peer = appState.peers.find(p => p.id === peerId);
  if (!peer || !window.ViaCoreApi || !appState.coreConnected) { showToast('Vía no está conectada al núcleo local'); return Promise.resolve(); }
  const list = appState.messages[peer.id] || (appState.messages[peer.id] = []);
  list.push({ id: `u_${Date.now()}`, dir: 'out', text, time: 'Ahora', ...(room ? { room } : {}), _pending: true, _pendingAt: Date.now(), _at: Date.now() });
  if (peer.isAgent) agentThinkingByPeer.set(peer.id, { since: Date.now(), baselineCount: list.length });
  renderMessages();
  // -> true once Vía accepted the message (the screen refresh after it does not change that).
  return window.ViaCoreApi.callCoreAction('message.send', { channelId: peer.id, text, ...(room ? { room } : {}) })
    .then(() => true, err => { showToast(err?.message || 'No se pudo enviar el comando'); return false; })
    .then(ok => (ok ? tryLoadLiveState().then(() => renderMessages()).catch(() => {}).then(() => true) : false));
}

// Identity check before approving from an approval card: Touch ID on the desktop app, the phone's own lock
// (fingerprint, face or PIN) on Android, a plain confirmation in a browser (no biometrics there).
// -> true only when the person confirmed; cancelling or failing is false and nothing is sent.
const identityWaits = new Map();
window.addEventListener?.('pagehide', () => {
  for (const finish of identityWaits.values()) finish(false);
});
window.__viaIdentityConfirmed = (id, ok) => {
  const done = identityWaits.get(id);
  if (!done) return;
  done(ok === true);
};
async function confirmOwnerIdentity(reason) {
  const text = String(reason || '').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160) || 'aprobar una acción';
  const android = window.ViaAndroidApp;
  if (android?.confirmIdentity) {
    let can = false;
    try { can = Boolean(android.canConfirmIdentity?.()); } catch {}
    if (can) {
      return new Promise(resolve => {
        const id = `id${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
        const finish = ok => {
          if (!identityWaits.delete(id)) return;
          window.clearTimeout?.(timer);
          resolve(ok === true);
        };
        identityWaits.set(id, finish);
        const timer = window.setTimeout?.(() => {
          finish(false);
          if (typeof showToast === 'function') showToast('Venció la verificación. Tocá Aprobar para reintentar.');
        }, 60000);
        try { android.confirmIdentity(id, text); } catch { finish(false); }
      });
    }
  }
  if (window.viaDesktop?.systemAuthConfirm) {
    try {
      const r = await window.viaDesktop.systemAuthConfirm(text);
      if (r?.available !== false) return r?.confirmed === true;
    } catch { return false; }
  }
  return window.confirm(`¿Confirmás?\n\n${text}`);
}

// ---- Easy device linking (core/account-link.js, docs/account-link.md) -----------------------------------------------
// The phone camera always scans the computer screen. A new phone scans the computer's "Vincular un celular" QR; a new
// computer shows its own QR and the phone scans it from Ajustes → Mis equipos. Approving is native only (Touch ID /
// password on the Mac, fingerprint on Android): the screen never approves by itself.
const linkCall = (action, payload = {}) => window.ViaCoreApi.callCoreAction(action, payload);
const fmtPin = (pin) => String(pin || '').replace(/^(\d{3})(\d{3})$/, '$1 $2');
let accountLinkTimer = null;
const accountJoinWaits = new Map();
function stopAccountLinkPoll() { if (accountLinkTimer) { clearInterval(accountLinkTimer); accountLinkTimer = null; } }
function finishJoined(nick) {
  stopAccountLinkPoll();
  try { localStorage.setItem('via_v2_onboarded', '1'); if (nick) localStorage.setItem('via_last_nick', nick); } catch {}
  closeDialog('v2-onboarding-dialog');
  document.getElementById('v2-group-dialog')?.close?.();
  void tryLoadLiveState().then(() => renderCurrentTab());
  showToast(`¡Listo! Este equipo ya es parte de tu cuenta @${nick}. Tus chats van a ir apareciendo.`);
}
// A) New device: the scanned (or pasted) offer of the computer.
async function startAccountJoin(url) {
  try {
    const ask = await linkCall('account.link.join', { url });
    if (!ask?.needsConfirm) return;
    const ok = await groupConfirm('¿Es TU cuenta?', `Vas a sumar este equipo a la cuenta @${ask.nick}. Va a tener tus chats y tus contactos. Seguí solo si esa cuenta es tuya y vos abriste el código en tu computadora recién.`, `Sí, @${ask.nick} es mía`);
    if (!ok) return;
    const r = await linkCall('account.link.join', { url, confirm: true });
    const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>Escribí este código en la computadora</h2><p class="v2-dialog-sub">En la computadora vas a ver «${esc(appState.user?.name || 'este equipo')} quiere sumarse». Escribí el código y confirmá con tu huella o tu contraseña.</p></div></div>
      <div class="v2-dialog-body" style="display:flex;flex-direction:column;align-items:center;gap:12px;">
        <div class="v2-link-pin" aria-label="Código" style="font-family:var(--v2-font-mono);font-size:36px;font-weight:800;letter-spacing:0.12em;color:var(--v2-ink);">${esc(fmtPin(r.pin))}</div>
        <small class="v2-group-hint" id="v2-link-wait" role="status">Esperando la aprobación de la computadora…</small>
        <div class="v2-new-ch-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-link="cancel">Cancelar</button></div>
      </div>`, 'Código para la computadora');
    dlg.querySelector('[data-v2-link="cancel"]').addEventListener('click', () => { stopAccountLinkPoll(); dlg.close(); });
    dlg.addEventListener('close', stopAccountLinkPoll, { once: true });
    stopAccountLinkPoll();
    const started = Date.now();
    accountLinkTimer = setInterval(async () => {
      try {
        const st = await linkCall('account.link.status');
        if (st?.joined) return finishJoined(st.nick || r.nick);
        const w = dlg.querySelector('#v2-link-wait');
        if (Date.now() > r.exp + 60000) { stopAccountLinkPoll(); if (w) w.textContent = 'Venció. Pedí un código nuevo en la computadora y volvé a escanear.'; }
        else if (w && Date.now() - started > 25000 && !w.dataset.hint) { w.dataset.hint = '1'; w.textContent = 'Esperando la aprobación… Si la computadora no muestra ningún pedido, actualizá Vía en la computadora y volvé a intentar.'; }
      } catch {}
    }, 1500);
  } catch (e) { showToast(e?.message || 'No se pudo vincular este equipo.'); }
}
// B) New computer: shows its own key; the phone scans it. Then "¿Es TU cuenta?" before adopting.
async function startComputerJoinStage(stage) {
  stage.hidden = false;
  stage.innerHTML = '<small style="color:var(--v2-ink-muted);">Generando código…</small>';
  const draw = async () => {
    const q = await linkCall('account.link.join-qr');
    stage.innerHTML = `<img src="${esc(q.qr)}" alt="Código para tu celular" style="width:196px;height:196px;border-radius:14px;background:#fff;padding:8px;">
      <small style="font-size:12.5px;color:var(--v2-ink-muted);text-align:center;">En tu celular: <strong>Ajustes → Mis equipos → Vincular una computadora</strong>, y escaneá este código.</small>
      <small style="font-size:12px;color:var(--v2-ink-muted);">Huella de esta computadora: <span style="font-family:var(--v2-font-mono);">${esc(q.fingerprint)}</span></small>`;
    return q;
  };
  try {
    let q = await draw();
    let asked = false;
    stopAccountLinkPoll();
    accountLinkTimer = setInterval(async () => {
      try {
        const st = await linkCall('account.link.status');
        if (st?.joined) return finishJoined(st.nick);
        if (st?.confirm && !asked) {
          asked = true;
          const ok = await groupConfirm('¿Es TU cuenta?', `${st.confirm.holderName} quiere sumar esta computadora a la cuenta @${st.confirm.nick}. Va a tener tus chats y tus contactos. Seguí solo si esa cuenta es tuya.`, `Sí, @${st.confirm.nick} es mía`);
          const res = await linkCall('account.link.confirm', { confirm: ok });
          if (res?.joined) return finishJoined(res.nick);
          asked = false;
          showToast('No se sumó esta computadora.');
        }
        if (q.exp - Date.now() < 30000) q = await draw();
      } catch {}
    }, 1500);
  } catch (e) { stage.innerHTML = `<small style="color:var(--v2-ink-muted);">${esc(e?.message || 'No se pudo generar el código.')}</small>`; }
}
function askTotpCode(text) {
  return new Promise((resolve) => {
    const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>Código del autenticador</h2><p class="v2-dialog-sub">${esc(text)}</p></div></div>
      <form class="v2-dialog-body" data-v2-totp-form><input class="v2-input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Código del autenticador">
      <div class="v2-new-ch-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-totp="no">Cancelar</button><button type="submit" class="v2-btn v2-btn-accent">Seguir</button></div></form>`, 'Código del autenticador');
    let done = false;
    const finish = (v) => { if (done) return; done = true; dlg.close(); resolve(v); };
    const form = dlg.querySelector('[data-v2-totp-form]');
    form.addEventListener('submit', (e) => { e.preventDefault(); finish(form.code.value.replace(/\D/g, '')); });
    dlg.querySelector('[data-v2-totp="no"]').addEventListener('click', () => finish(''));
    dlg.addEventListener('close', () => finish(''), { once: true });
    form.code.focus();
  });
}
// Native calls on Android that answer later through window.__viaAccountJoinDone(id, json).
function androidNativeCall(start) {
  return new Promise((resolve) => {
    const id = `aj${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    accountJoinWaits.set(id, resolve);
    setTimeout(() => { if (accountJoinWaits.delete(id)) resolve({ error: 'Venció la verificación. Probá de nuevo.' }); }, 90000);
    try { start(id); } catch { accountJoinWaits.delete(id); resolve({ error: 'No se pudo pedir la huella.' }); }
  });
}
// A computer's code is taken only from Ajustes → Mis equipos (its scanner or its paste box), never from a random scan.
let accountJoinArmedUntil = 0;
// B) Account device (the phone): a scanned computer code. Name + fingerprint, then the native fingerprint prompt.
window.__viaAccountJoinDone = (id, json) => { const done = accountJoinWaits.get(id); if (done) { accountJoinWaits.delete(id); let v = null; try { v = JSON.parse(json); } catch {} done(v || { error: 'Respuesta inválida' }); } };
async function startApproveComputer(url) {
  try {
    const seen = await linkCall('account.link.inspect', { url });
    const ok = await groupConfirm(`¿Sumar «${seen.name}» a tu cuenta?`, `Huella: ${seen.fingerprint} — tiene que ser la misma que ves en la computadora. Seguí solo si vos abriste Vía en esa computadora recién. Va a tener tus chats y tus contactos.`, 'Aprobar con huella');
    if (!ok) return;
    let r;
    let totpCode = '';
    if (appState.security?.totpEnabled) {
      totpCode = await askTotpCode(`Tu cuenta tiene autenticador: escribí el código de 6 dígitos para sumar «${seen.name}».`);
      if (!totpCode) return;
    }
    if (window.ViaAndroidApp?.approveAccountJoin) {
      r = await androidNativeCall((id) => window.ViaAndroidApp.approveAccountJoin(id, url, totpCode));
      if (r?.error) throw new Error(r.error);
    } else if (window.viaDesktop?.accountLinkApproveJoin) {
      r = await window.viaDesktop.accountLinkApproveJoin({ url, totpCode });
    } else throw new Error('Aprobá desde la app de Vía en tu celular o tu computadora.');
    showToast(`Listo: «${seen.name}» se sumó a tu cuenta. Confirmalo en la computadora.`);
  } catch (e) { showToast(e?.message || 'No se pudo sumar ese equipo.'); }
}
async function leaveJoinedAccount(nick) {
  if (!(await groupConfirm(`¿Sacar este equipo de @${nick}?`, 'Deja de recibir los chats nuevos de esa cuenta. Los chats que ya están en este equipo se quedan acá. Para que deje de ser parte de la cuenta del todo, quitalo también desde el equipo que tiene la llave (Ajustes → Mis equipos → Quitar). Si este equipo tenía una cuenta propia antes, vuelve a esa.', 'Sí, salir'))) return;
  try {
    await linkCall('account.link.leave', { confirm: true });
    appState.accountLink = null;
    try { localStorage.removeItem('via_v2_onboarded'); } catch {}
    await tryLoadLiveState();
    renderCurrentTab();
    showToast('Listo: este equipo ya no es parte de esa cuenta.');
  } catch (e) { showToast(e?.message || 'No se pudo salir de la cuenta.'); }
}
function devicePlatformLabel(p) {
  const k = String(p || '').toLowerCase();
  if (/^(darwin|mac|macos|osx)/.test(k)) return 'Mac';
  if (/^android/.test(k)) return 'Android';
  if (/^(win32|windows|win)/.test(k)) return 'Windows';
  if (/^linux/.test(k)) return 'Linux';
  if (/^(ios|iphone|ipad)/.test(k)) return 'iPhone';
  if (/^(web|browser)/.test(k)) return 'Web';
  if (/^desktop/.test(k)) return 'Computadora';
  return k ? k.charAt(0).toUpperCase() + k.slice(1, 20) : '';
}
function deviceDateLabel(ms) {
  try {
    const d = new Date(Number(ms));
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString('es-AR', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  } catch { return ''; }
}
// Ajustes → Mis equipos.
async function openMyDevicesDialog() {
  let st = null, acc = null;
  try { [st, acc] = await Promise.all([linkCall('account.link.status'), linkCall('account.status')]); } catch (e) { showToast(e?.message || 'No se pudo abrir Mis equipos.'); return; }
  const android = Boolean(window.ViaAndroidApp?.openNativeQrScanner);
  const desktop = Boolean(window.viaDesktop?.accountLinkApprove);
  const devices = acc?.account?.devices || [];
  // Same names happen (two keys of one Mac from older builds): date added + a short fingerprint tell them apart.
  const list = devices.map((d) => {
    const meta = [devicePlatformLabel(d.platform), d.addedAt ? `agregado ${deviceDateLabel(d.addedAt)}` : '', d.fingerprint ? String(d.fingerprint).split(' ').slice(0, 2).join(' ') : ''].filter(Boolean).join(' · ');
    return `<div class="v2-setting-line"><div><strong>${esc(d.name || 'Equipo')}${d.self ? ' <span class="v2-pill" style="font-size:11px;margin-left:6px;">Este equipo</span>' : ''}</strong><small>${esc(meta)}</small></div>${st?.holdsKey && !d.self ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-dev-remove="${esc(d.id)}">Quitar</button>` : ''}</div>`;
  }).join('');
  const joinedBanner = st?.joined ? `<div class="v2-setting-line"><div><strong>Este equipo es parte de la cuenta @${esc(st.nick)}</strong><small>Si esa cuenta no es tuya, sacá este equipo ahora.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-link="leave">No es mía → salir</button></div>` : '';
  const actions = !st?.holdsKey
    ? `<p class="v2-dialog-sub">La llave de tu cuenta está en el equipo donde la creaste. Vinculá desde ahí, o usá tu llave de recuperación en el equipo nuevo.</p>`
    : `${desktop ? '<button type="button" class="v2-btn v2-btn-accent" data-v2-link="phone">Vincular un celular</button>' : ''}
       ${android ? '<button type="button" class="v2-btn v2-btn-accent" data-v2-link="computer">Vincular una computadora</button>' : ''}`;
  const pasteRow = st?.holdsKey ? `<form data-v2-link="paste" style="display:flex;flex-direction:column;gap:6px;width:100%;margin-top:12px;">
       <small class="v2-group-hint">¿Sin cámara? Pegá el código que muestra la computadora nueva:</small>
       <div style="display:flex;gap:6px;width:100%;"><input class="v2-input" name="code" placeholder="via://account-join…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Código de la computadora" style="flex:1;min-width:0;"><button type="submit" class="v2-btn v2-btn-glass v2-btn-sm">Usar</button></div></form>` : '';
  const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>Mis equipos</h2><p class="v2-dialog-sub">Los equipos de tu cuenta tienen tus chats y tus contactos.</p></div></div>
    <div class="v2-dialog-body">${joinedBanner}<div style="display:flex;flex-direction:column;gap:8px;">${list || '<small class="v2-group-hint">Todavía no hay equipos publicados.</small>'}</div>
      <div class="v2-new-ch-actions" style="margin-top:12px;">${actions}</div>${pasteRow}<div id="v2-link-stage"></div></div>`, 'Mis equipos');
  dlg.addEventListener('close', () => { stopAccountLinkPoll(); if (desktop) void linkCall('account.link.cancel').catch(() => {}); }, { once: true });
  dlg.querySelector('[data-v2-link="computer"]')?.addEventListener('click', () => { accountJoinArmedUntil = Date.now() + 120000; dlg.close(); openQrScannerModal(); });
  dlg.querySelector('[data-v2-link="paste"]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = String(e.currentTarget.code.value || '').trim();
    if (!/^via:\/\/account-join/i.test(code)) { showToast('Ese no es el código de una computadora nueva.'); return; }
    dlg.close();
    void startApproveComputer(code);
  });
  dlg.querySelector('[data-v2-link="leave"]')?.addEventListener('click', () => { dlg.close(); void leaveJoinedAccount(st.nick); });
  dlg.querySelectorAll('[data-v2-dev-remove]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await groupConfirm('¿Quitar este equipo?', 'Deja de recibir tus chats nuevos. Si lo querés de vuelta, lo vinculás otra vez.', 'Quitar'))) return;
    try {
      const id = b.dataset.v2DevRemove;
      if (window.ViaAndroidApp?.removeAccountDevice) {
        // Android: the fingerprint sheet always runs (and the authenticator, if set up) before the map changes.
        let code = '';
        if (appState.security?.totpEnabled) { code = await askTotpCode('Escribí el código del autenticador para quitar ese equipo.'); if (!code) return; }
        const r = await androidNativeCall((rid) => window.ViaAndroidApp.removeAccountDevice(rid, id, code));
        if (r?.error) throw new Error(r.error);
      } else await linkCall('account.device.remove', { id });
      showToast('Equipo quitado de tu cuenta.');
    } catch (e) { showToast(e?.message || 'No se pudo quitar.'); }
  }));
  dlg.querySelector('[data-v2-link="phone"]')?.addEventListener('click', async (ev) => {
    const stage = dlg.querySelector('#v2-link-stage');
    try {
      const o = await linkCall('account.link.offer');
      ev.currentTarget.hidden = true;
      const totp = Boolean(appState.security?.totpEnabled);
      stage.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:10px;">
        <img src="${esc(o.qr)}" alt="Código para tu celular" style="width:196px;height:196px;border-radius:14px;background:#fff;padding:8px;">
        <small class="v2-group-hint" style="text-align:center;">En el celular nuevo: abrí Vía y tocá <strong>Escanear el QR de la computadora</strong>. Vence en 5 minutos y sirve una sola vez.</small>
        <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-link="copy">Copiar enlace (sin cámara)</button>
        <div id="v2-link-reqs" style="width:100%;display:flex;flex-direction:column;gap:8px;"></div></div>`;
      stage.querySelector('[data-v2-link="copy"]').addEventListener('click', async () => {
        if (!(await groupConfirm('Copiar el enlace', 'No se lo pases a nadie: da acceso completo a tu cuenta.', 'Copiar'))) return;
        try { await navigator.clipboard.writeText(o.url); showToast('Enlace copiado. Vence en 5 minutos.'); } catch { showToast('No se pudo copiar.'); }
      });
      const reqBox = stage.querySelector('#v2-link-reqs');
      const seen = new Set();
      stopAccountLinkPoll();
      accountLinkTimer = setInterval(async () => {
        try {
          const r = await linkCall('account.link.requests');
          if (!r?.offer) { stopAccountLinkPoll(); reqBox.innerHTML = '<small class="v2-group-hint">El código venció o ya se usó. Cerrá y abrí de nuevo para generar otro.</small>'; return; }
          for (const q of r.requests) {
            if (seen.has(q.id)) continue;
            seen.add(q.id);
            const row = document.createElement('form');
            row.className = 'v2-setting-line';
            row.innerHTML = `<div><strong>${esc(q.name)} quiere sumarse</strong><small>Escribí el código que muestra ese equipo. Huella ${esc(q.fingerprint)}</small></div>
              <div style="display:flex;gap:6px;align-items:center;"><input class="v2-input" name="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000" aria-label="Código del otro equipo" style="width:110px;">
              ${totp ? '<input class="v2-input" name="totp" inputmode="numeric" maxlength="6" placeholder="2FA" aria-label="Código del autenticador" style="width:80px;">' : ''}
              <button type="submit" class="v2-btn v2-btn-accent v2-btn-sm">Aprobar</button></div>`;
            row.addEventListener('submit', (e2) => {
              e2.preventDefault();
              const btn = row.querySelector('[type="submit"]');
              void groupBusy(btn, 'Confirmando…', async () => {
                try {
                  await window.viaDesktop.accountLinkApprove({ id: q.id, pin: row.pin.value.replace(/\D/g, ''), totpCode: row.totp?.value || '' });
                  stopAccountLinkPoll();
                  showToast(`«${q.name}» se sumó a tu cuenta.`);
                  dlg.close();
                } catch (err) { showToast(String(err?.message || 'No se pudo aprobar.').replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
              });
            });
            reqBox.appendChild(row);
          }
        } catch {}
      }, 1500);
    } catch (e) { stage.innerHTML = `<p class="v2-dialog-sub">${esc(e?.message || 'No se pudo generar el código.')}</p>`; }
  });
}


// Approval cards: Aprobar waits until the owner has seen the whole text (the reading box scrolled to its end, or
// "Ver todo"); a text that fits needs nothing. Codes already read stay read for this session.
appState.apprRead = new Set();
const approvalStrongAuth = () => Boolean(window.viaDesktop?.systemAuthConfirm || window.ViaAndroidApp?.confirmIdentity);
function approvalViewOpts(m) {
  return { strongAuth: approvalStrongAuth(), read: appState.apprRead.has(m.card?.code), expanded: Boolean(appState.expandedMsgs?.has(m.id)) };
}
function markApprovalRead(code) {
  if (!code) return;
  appState.apprRead.add(code);
  document.querySelectorAll('.v2-appr').forEach(card => {
    if (card.dataset.v2ApprCode !== code) return;
    card.querySelector('[data-v2-appr-hint]')?.remove();
    card.querySelector('[data-v2-appr-read]')?.removeAttribute('data-v2-appr-read');
    const btn = card.querySelector('[data-v2-appr-approve]');
    if (btn) btn.disabled = false;
  });
}
function syncApprovalReads() {
  document.querySelectorAll('[data-v2-appr-read]').forEach(box => {
    // A hidden box (zero height) has not been read: only a visible one that reached its end counts.
    if (box.clientHeight > 0 && box.scrollHeight - box.clientHeight - box.scrollTop <= 4) markApprovalRead(box.dataset.v2ApprRead);
  });
}
document.addEventListener('scroll', (e) => {
  if (e.target?.matches?.('[data-v2-appr-read]')) syncApprovalReads();
}, { capture: true, passive: true });

// Approval cards count down to their expiry; when one runs out the thread is drawn again (the card closes).
setInterval(() => {
  const els = document.querySelectorAll('[data-v2-appr-expires]');
  if (!els.length || !window.ViaRoomsUi?.expiresLabel) return;
  let ended = false;
  for (const el of els) {
    const label = window.ViaRoomsUi.expiresLabel(Number(el.dataset.v2ApprExpires));
    if (!label) ended = true;
    else if (el.textContent !== label) el.textContent = label;
  }
  if (ended) renderMessages({ preserveScroll: true });
  syncApprovalReads();
}, 1000);

function openCrewPanel(peer) {
  const inf = roomsInfoFor(peer);
  if (!peer || !inf || inf.kind !== 'assistant') return;
  document.querySelector('#v2-chat-opts-title').textContent = `Equipo · ${peer.name}`;
  const n = inf.roster.filter(p => !p.coordinates).length;
  document.querySelector('#v2-chat-opts-sub').textContent = `${n} ${n === 1 ? 'experto' : 'expertos'}${inf.pending.length ? ` · ${inf.pending.length} por aprobar` : ''} · todo queda en el registro firmado`;
  document.querySelector('#v2-chat-opts-body').innerHTML = window.ViaRoomsUi.crewPanelHtml(peer, inf, esc, { approval: { strongAuth: approvalStrongAuth(), read: appState.apprRead } });
  requestAnimationFrame(syncApprovalReads);
  openDialog('v2-chat-options-dialog');
}

function createRoom(peer, rawName) {
  if (!peer || peer.remote) return;
  const name = String(rawName || '').trim().slice(0, 40);
  appState.newRoomFor = '';
  if (!name) { renderMessages(); return; }
  const rooms = [...(peer.rooms || []), { name }];
  window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, rooms })
    .then(() => tryLoadLiveState())
    .then(() => {
      const created = (appState.peers.find(p => p.id === peer.id)?.rooms || []).find(r => r.name === name);
      if (created) appState.roomByPeer[peer.id] = created.id;
      renderMessages();
    })
    .catch(err => showToast(err?.message || 'No se pudo crear la sala'));
}

function renderContactListHtml(activePeer) {
  const filteredPeers = appState.peers.filter(p => {
    if (appState.filter === 'people' && p.kind !== 'person' && p.kind !== 'group') return false;
    if (appState.filter === 'spaces' && p.kind !== 'space' && p.kind !== 'channel') return false;
    if (appState.search.trim()) {
      const q = appState.search.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.preview || '').toLowerCase().includes(q);
    }
    return true;
  });
  const linkedPeerIds = new Set((appState.peers || []).filter(p => p.kind === 'person').map(p => p.id));
  const linkedPeerNames = new Set((appState.peers || []).filter(p => p.kind === 'person').map(p => String(p.name || '').trim().toLowerCase()).filter(Boolean));
  const dismissedPairs = appState._dismissedPairingIds || (appState._dismissedPairingIds = new Set());
  const pendingPairings = (appState.filter !== 'spaces' && !appState.search.trim())
    ? (appState.pairings || []).filter(pr => {
        if (!pr || (pr.status && pr.status !== 'pending')) return false;
        if (dismissedPairs.has(pr.id)) return false;
        if (pr.peer?.id && linkedPeerIds.has(pr.peer.id)) return false;
        const pn = String(pr.peer?.name || '').trim().toLowerCase();
        if (pn && linkedPeerNames.has(pn)) return false;
        return true;
      })
    : [];
  const pendingOutgoing = (appState.filter !== 'spaces' && !appState.search.trim())
    ? (appState.outgoingPairs || []).filter(pr => pr && pr.status === 'pending' && !(pr.peer?.id && linkedPeerIds.has(pr.peer.id)))
    : [];
  const pairingPeerIds = new Set([
    ...pendingPairings.map(pr => pr.peer?.id).filter(Boolean),
    ...pendingOutgoing.map(pr => pr.peer?.id).filter(Boolean),
  ]);
  const unlinkedNearby = (appState.filter !== 'spaces' && !appState.search.trim())
    ? (appState.nearby || []).filter(d => !d.connected && !pairingPeerIds.has(d.id) && !linkedPeerIds.has(d.id))
    : [];
  const shareBannerHtml = appState.pendingShare ? (() => {
    const sh = appState.pendingShare;
    const fCount = Array.isArray(sh.files) ? sh.files.length : 0;
    const label = sh.text
      ? (sh.text.length > 68 ? `${sh.text.slice(0, 67)}…` : sh.text)
      : (fCount === 1 ? (sh.files[0]?.name || '1 archivo') : `${fCount} archivos adjuntos`);
    return `
      <div class="v2-share-pick-banner" role="status">
        <div class="v2-share-pick-copy">
          <strong>Compartir en Vía</strong>
          <small>Tocá un chat o canal para enviar: ${esc(label)}</small>
        </div>
        <button type="button" class="v2-icon-sm" data-v2-action="cancel-pending-share" title="Cancelar" aria-label="Cancelar">${ICONS.close}</button>
      </div>`;
  })() : '';
  const nearbyBlockHtml = shareBannerHtml || '';
  if (!filteredPeers.length && !nearbyBlockHtml) {
    if (appState.search.trim()) {
      return `
        <div class="v2-empty-state">
          <div class="v2-empty-ico">${ICONS.search}</div>
          <strong>Sin resultados para “${esc(appState.search.trim())}”</strong>
          <p>Podés agregar a esa persona pegando su @usuario o enlace Vía.</p>
          <div class="v2-empty-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-action="open-invite">${ICONS.plus} Agregar o invitar</button>
          </div>
        </div>`;
    }
    if (appState.filter === 'people') {
      return `
        <div class="v2-empty-state">
          <div class="v2-empty-ico">${ICONS.userPlus}</div>
          <strong>Sin personas ni agentes todavía</strong>
          <p>Agregá amigos, bots o agentes compartiendo tu enlace Vía o escaneando un código QR.</p>
          <div class="v2-empty-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-action="open-invite">${ICONS.userPlus} Agregar persona o agente</button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-tab="nearby">${ICONS.search} Buscar en Wi-Fi local</button>
          </div>
        </div>`;
    }
    if (appState.filter === 'spaces') {
      return `
        <div class="v2-empty-state">
          <div class="v2-empty-ico">${ICONS.folder}</div>
          <strong>Todavía no tenés canales</strong>
          <p>Creá espacios cifrados de punta a punta para notas personales, archivos compartidos o grupos.</p>
          <div class="v2-empty-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-action="new-channel">${ICONS.plus} Crear primer canal</button>
          </div>
        </div>`;
    }
    return `
      <div class="v2-empty-state">
        <div class="v2-empty-ico">${ICONS.shield}</div>
        <strong>Tu espacio privado está listo</strong>
        <p>Conectá tus dispositivos, agregá amigos o creá tu primer canal cifrado de extremo a extremo.</p>
        <div class="v2-empty-actions">
          <button type="button" class="v2-btn v2-btn-accent" data-v2-action="invite-friends">${ICONS.userPlus} Invitar amigos</button>
          <button type="button" class="v2-btn v2-btn-glass" data-v2-action="open-invite">${ICONS.qr} Vincular equipo o QR</button>
          <button type="button" class="v2-btn v2-btn-glass" data-v2-tab="nearby">${ICONS.search} Buscar en tu Wi-Fi local</button>
          <button type="button" class="v2-btn v2-btn-glass" data-v2-action="new-channel">${ICONS.folder} Crear canal privado</button>
        </div>
      </div>`;
  }
  return nearbyBlockHtml + filteredPeers.map(p => {
    const pAv = getPeerAvatarUrl(p);
    const pRooms = p.kind === 'space' || p.kind === 'channel' ? roomsInfoFor(p) : null;
    return `
    <button type="button" class="v2-contact-card ${activePeer?.id === p.id ? 'is-active' : ''}" data-v2-select-peer="${esc(p.id)}">
      <div class="v2-avatar ${p.isAgent ? 'is-agent' : ''} ${pAv ? 'has-photo' : ''}">${avatarInnerHtml(p.name, pAv, p.isAgent)}</div>
      <div class="v2-contact-meta">
        <div class="v2-contact-top">
          <div class="v2-contact-name-wrap">
            <strong>${esc(p.name)}</strong>
            ${p.isOfficial ? `<span class="v2-official-badge" title="Canal oficial de Vía" aria-label="Canal oficial">✓</span>` : ''}
            ${!p.isOfficial && p.secured ? `<span class="v2-official-badge v2-verified-badge" title="Cuenta protegida (lo informa su equipo; Vía no lo comprueba)" aria-label="Cuenta protegida, según su equipo">✓</span>` : ''}
          </div>
          <time>${esc(p.lastTime || '')}</time>
        </div>
        ${contactHandleLine(p)}
        <div class="v2-contact-sub">
          <span>${esc(contactPreview(p))}</span>
          ${p.unread ? `<span class="v2-unread-pill">${p.unread}</span>` : ''}
        </div>
      </div>
    </button>
    ${pRooms ? window.ViaRoomsUi.sidebarHtml(p, pRooms, activeRoomFor(p, pRooms), activePeer?.id === p.id && pRooms.kind !== 'assistant', esc, appState.newRoomFor === p.id) : ''}
  `;
  }).join('');
}

// Second line under the name: only the @nick of people/agents, no #hash suffix and no channel "#".
function contactHandleLine(p) {
  if (p.isOfficial || p.kind === 'space' || p.kind === 'channel') return '';
  const nick = String(p.handle || '').replace(/#.*$/, '').trim();
  const bare = (v) => String(v || '').replace(/^@+/, '').trim().toLowerCase();
  if (!bare(nick) || bare(nick) === bare(p.name)) return '';
  return `<small class="v2-contact-handle">${esc(nick)}</small>`;
}
// Preview without stray "@" (a mention with no text); if that leaves it empty, fall back to the subtitle.
function contactPreview(p) {
  const strip = (v) => String(v || '').replace(/(^|\s)@+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return strip(p.preview) || strip(p.subtitle);
}

const EMOJI_CATS = [
  { id: 'fav', label: 'Recientes', list: ['😀','😂','🔥','❤️','👍','👏','🙌','🚀','⚡','🎉','😎','🤔','👀','✨','🫶','🤝','😍','🥳','💯','🫡','😭','🤯','🙏','💪','🎯','☕','🧉','⚽','🏎️','💻','📱','🎧'] },
  { id: 'faces', label: 'Caras', list: ['😀','😁','😂','🤣','😊','😇','😉','😍','🥰','😘','😋','😎','🤩','🥳','😏','🤔','🫡','😮','🤯','😭','😤','😴','🤓','🙃','😅','🥹','😬','🫠','🤫','🫣','🤨','🤪'] },
  { id: 'gestures', label: 'Gestos', list: ['👍','👎','👏','🙌','🫶','🤝','🙏','💪','✌️','🤞','🤟','👌','🤙','👋','🫡','☝️','👆','👇','👉','👈','✍️','💅','🧠','👀','🫂','🫀','🫶','👊','✊','🤜','🤛','🤘'] },
  { id: 'vibes', label: 'Fuego', list: ['🔥','⚡','✨','💥','💫','🎉','🎊','🏆','🥇','🎯','🚀','💎','❤️','🧡','💛','💚','💙','💜','🖤','🤍','💯','✅','⚠️','🔔','🌟','🌈','☀️','🌙','⭐','🍀','🌹','🎈'] },
  { id: 'work', label: 'Objetos', list: ['💻','📱','🎧','📷','🎬','🎵','📁','📎','🔗','🔒','🛡️','🔑','📦','🛒','☕','🧉','🍕','🍺','⚽','🏎️','🎮','✈️','🏠','🌍','⏰','📅','📝','📊','🧩','🛠️','⚙️','📡'] },
];

function svgSticker(emoji, caption, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect x="8" y="8" width="164" height="164" rx="38" fill="url(#s)" stroke="rgba(255,255,255,0.22)" stroke-width="4"/><text x="90" y="102" text-anchor="middle" font-size="68">${emoji}</text><rect x="26" y="124" width="128" height="32" rx="16" fill="rgba(8,12,10,0.72)"/><text x="90" y="145" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="16" font-weight="800">${xmlEsc(caption)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const STICKER_PACKS = [
  { id: 'via', label: 'Vía', items: [
    { title: 'Enviado P2P', src: svgSticker('⚡', 'DIRECTO P2P', '#1f3a15', '#4b7a1f') },
    { title: 'Cifrado E2EE', src: svgSticker('🛡️', '100% E2EE', '#132a3a', '#245873') },
    { title: 'Aprobado', src: svgSticker('✅', 'APROBADO', '#153826', '#246b45') },
    { title: 'Fuego total', src: svgSticker('🔥', 'A FULL', '#4a1b12', '#8a3519') },
    { title: 'Lanzamiento', src: svgSticker('🚀', 'SHIP IT!', '#261a44', '#50348c') },
    { title: 'Genio', src: svgSticker('🧠', 'BRILLANTE', '#1c2b3c', '#365678') },
    { title: 'Matecito', src: svgSticker('🧉', 'UNOS MATES', '#1e3522', '#3c6b42') },
    { title: 'Crack', src: svgSticker('🏆', 'CRACK', '#423310', '#85651c') },
    { title: 'Ojo ahí', src: svgSticker('👀', 'OJO AHÍ', '#2a2238', '#524070') },
    { title: 'Gracias', src: svgSticker('🫶', 'GRACIAS', '#451b2e', '#823155') },
    { title: 'Café y código', src: svgSticker('☕', 'CAFEÍNA', '#362318', '#69432d') },
    { title: 'Vuelta rápida', src: svgSticker('🏎️', 'VUELTA RÁPIDA', '#102447', '#1d4991') },
  ] },
  { id: 'react', label: 'Reacciones', items: [
    { title: 'Aplausos', src: svgSticker('👏', 'APLAUSOS', '#293318', '#52692c') },
    { title: 'Jajaja', src: svgSticker('😂', 'JAJAJA', '#423112', '#825f1f') },
    { title: 'Mente explotada', src: svgSticker('🤯', 'MIND BLOWN', '#3d192b', '#7a2c53') },
    { title: 'Listo', src: svgSticker('🫡', 'A LA ORDEN', '#17302e', '#2b5c58') },
    { title: 'Cien por ciento', src: svgSticker('💯', 'TAL CUAL', '#451818', '#872c2c') },
    { title: 'Fiesta', src: svgSticker('🥳', 'A FESTEJAR', '#2c1e4a', '#573b94') },
    { title: 'Pensando', src: svgSticker('🤔', 'MHHH…', '#212b38', '#41556e') },
    { title: 'Hecho', src: svgSticker('🤝', 'TRATO HECHO', '#193326', '#2e6349') },
  ] },
];

function getStickerPacks() {
  if (Array.isArray(window.VIA_STICKER_PACKS) && window.VIA_STICKER_PACKS.length) return window.VIA_STICKER_PACKS;
  return STICKER_PACKS;
}

const videoBlobCache = new Map();
const VIDEO_BLOB_CACHE_MAX = 3;
const VIDEO_BLOB_MAX_BYTES = 8 * 1024 * 1024;
function evictVideo(url) {
  const entry = videoBlobCache.get(url);
  if (!entry) return;
  videoBlobCache.delete(url);
  entry.controller.abort();
  if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl);
}
function releaseVideoBlobCache() {
  for (const url of videoBlobCache.keys()) evictVideo(url);
}
async function prefetchVideoUrl(url) {
  if (!url || !appState.speculativePreload || videoBlobCache.has(url)) return;
  if (videoBlobCache.size >= VIDEO_BLOB_CACHE_MAX) evictVideo(videoBlobCache.keys().next().value);
  const entry = { controller: new AbortController(), blobUrl: '' };
  videoBlobCache.set(url, entry);
  try {
    const response = await fetch(url, { mode: 'cors', signal: entry.controller.signal });
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > VIDEO_BLOB_MAX_BYTES) return;
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > VIDEO_BLOB_MAX_BYTES) { await reader.cancel(); return; }
      chunks.push(value);
    }
    if (size && videoBlobCache.get(url) === entry) {
      entry.blobUrl = URL.createObjectURL(new Blob(chunks, { type: response.headers.get('content-type') || '' }));
    }
  } catch { /* Speculative only. Direct playback remains available. */ }
  finally {
    if (!entry.blobUrl && videoBlobCache.get(url) === entry) evictVideo(url);
  }
}
let hiddenCleanupTimer = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (typeof feedVideoPlayer?.stop === 'function') feedVideoPlayer.stop();
    for (const [url, entry] of videoBlobCache) if (!entry.blobUrl) evictVideo(url);
    clearTimeout(hiddenCleanupTimer);
    hiddenCleanupTimer = setTimeout(() => {
      if (document.hidden) releaseVideoBlobCache();
    }, 60000);
  } else {
    clearTimeout(hiddenCleanupTimer);
    hiddenCleanupTimer = null;
  }
});
window.addEventListener('pagehide', releaseVideoBlobCache);
function isLocalDesktopHost() {
  return location.hostname === '127.0.0.1' || location.hostname === 'localhost';
}
function getCachedVideoSrc(url) {
  const entry = videoBlobCache.get(url);
  if (entry?.blobUrl) return entry.blobUrl;
  // Direct client-IP playback first; local proxy (/api/link-video or /api/media-proxy) is used ONLY as fallback on error
  return url;
}
const androidPrefetchedVideoUrls = new Set();
function androidCachedThumb(url) {
  if (!url || typeof url !== 'string') return '';
  if (window.viaAndroidCore && /^https:\/\//i.test(url)) {
    return `/api/thumb-cache?url=${encodeURIComponent(url)}`;
  }
  return url;
}

function warmVisibleFeedVideos() {
  if (document.hidden) return;
  const list = appState.messages[appState.activePeerId] || [];
  if (window.viaAndroidCore) {
    const proxyOrigin = window.viaAndroidCore.getMediaProxyOrigin?.() || '';
    if (!proxyOrigin) return;
    let queued = 0;
    for (let i = list.length - 1; i >= 0 && queued < 5; i--) {
      const m = list[i];
      const url = m?.link?.videoUrl || m?.link?.slides?.find(s => s?.kind === 'video' && s.src)?.src || '';
      if (url && /^https:\/\//i.test(url) && !androidPrefetchedVideoUrls.has(url)) {
        androidPrefetchedVideoUrls.add(url);
        const refParam = m?.link?.url && /^https:\/\//i.test(m.link.url) ? `&ref=${encodeURIComponent(m.link.url)}` : '';
        void fetch(`${proxyOrigin}/api/video-prefetch?url=${encodeURIComponent(url)}${refParam}`).catch(() => {});
        queued++;
      }
    }
    return;
  }
  if (!appState.speculativePreload || !document.hasFocus()) return;
  // Count cache hits too. Otherwise a redraw evicts the newest videos for older ones.
  const recent = new Set();
  for (let i = list.length - 1; i >= 0 && recent.size < VIDEO_BLOB_CACHE_MAX; i--) {
    const m = list[i];
    const url = m?.link?.videoUrl || m?.link?.slides?.find(s => s?.kind === 'video' && s.src)?.src;
    if (url) recent.add(url);
  }
  for (const url of videoBlobCache.keys()) if (!recent.has(url)) evictVideo(url);
  for (const url of recent) void prefetchVideoUrl(url);
}

const MAX_RECENT_GIFS = 255;
const gifObjectUrls = new Map();
let gifIdbPromise = null;

function openGifDb() {
  if (gifIdbPromise) return gifIdbPromise;
  gifIdbPromise = new Promise((resolve) => {
    if (!window.indexedDB) { resolve(null); return; }
    const req = indexedDB.open('via_v2_recent_gifs_db', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('blobs')) req.result.createObjectStore('blobs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return gifIdbPromise;
}
async function putGifBlob(key, blob) {
  const db = await openGifDb();
  if (!db || !blob) return;
  await new Promise((resolve) => {
    const tx = db.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
async function getGifBlob(key) {
  const db = await openGifDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction('blobs', 'readonly');
    const r = tx.objectStore('blobs').get(key);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => resolve(null);
  });
}
async function hydrateRecentGifBlobs() {
  const list = loadRecentGifsRaw();
  let hydrated = 0;
  for (const g of list) {
    if (g.blobKey && !gifObjectUrls.has(g.blobKey)) {
      const blob = await getGifBlob(g.blobKey);
      if (blob) {
        gifObjectUrls.set(g.blobKey, URL.createObjectURL(blob));
        hydrated++;
      }
    }
  }
  if (hydrated && appState.emojiTrayOpen && pickerState.tab === 'gif' && pickerState.gifScope === 'recent') {
    fetchPickerGifs('', 'recent');
  }
}
async function deleteGifBlob(key) {
  const db = await openGifDb();
  if (!db || !key) return;
  await new Promise((resolve) => {
    const tx = db.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
function removeRecentGif(dedupKey) {
  if (!dedupKey) return;
  const list = loadRecentGifsRaw().filter(g => (g.blobKey || g.gifUrl) !== dedupKey);
  try { localStorage.setItem('via_v2_recent_gifs', JSON.stringify(list)); } catch {}
  if (gifObjectUrls.has(dedupKey)) {
    URL.revokeObjectURL(gifObjectUrls.get(dedupKey));
    gifObjectUrls.delete(dedupKey);
  }
  if (dedupKey.startsWith('tg_') || dedupKey.startsWith('imp_')) void deleteGifBlob(dedupKey);
}
function loadRecentGifsRaw() {
  try {
    const raw = JSON.parse(localStorage.getItem('via_v2_recent_gifs') || '[]');
    if (!Array.isArray(raw)) return [];
    // Drop any stale transient blob: URLs that lack an IndexedDB blobKey
    const clean = raw.filter(g => (g?.blobKey) || (g?.gifUrl && !g.gifUrl.startsWith('blob:')));
    if (clean.length !== raw.length) {
      try { localStorage.setItem('via_v2_recent_gifs', JSON.stringify(clean)); } catch {}
    }
    return clean;
  } catch { return []; }
}
function loadRecentGifs() {
  return loadRecentGifsRaw().map(g => {
    if (g.blobKey && gifObjectUrls.has(g.blobKey)) {
      const liveUrl = gifObjectUrls.get(g.blobKey);
      return { ...g, gifUrl: liveUrl, previewUrl: liveUrl };
    }
    return g;
  }).filter(g => g.gifUrl && !g.gifUrl.startsWith('idb:'));
}
function recordRecentGif(item) {
  if (!item?.gifUrl && !item?.blobKey) return;
  const dedupKey = item.blobKey || item.gifUrl;
  const list = loadRecentGifsRaw().filter(g => (g.blobKey || g.gifUrl) !== dedupKey);
  list.unshift({
    title: item.title || 'GIF',
    previewUrl: item.blobKey ? `idb:${item.blobKey}` : (item.previewUrl || item.gifUrl),
    gifUrl: item.blobKey ? `idb:${item.blobKey}` : item.gifUrl,
    ...(item.blobKey ? { blobKey: item.blobKey } : {}),
    isVideo: Boolean(item.isVideo),
  });
  try { localStorage.setItem('via_v2_recent_gifs', JSON.stringify(list.slice(0, MAX_RECENT_GIFS))); } catch {}
}
function defaultGifScope() {
  return loadRecentGifsRaw().length >= 6 ? 'recent' : 'memes';
}
async function importFromLocalTelegramBridge() {
  const isNativeDesktop = isNativeRuntime() || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(location.origin);
  if (!isNativeDesktop) return false;
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 1400);
  let data = null;
  try {
    const r = await fetch('http://127.0.0.1:47891/telegram-gifs?limit=255', { signal: ctrl.signal });
    if (r.ok) data = await r.json();
  } catch {}
  clearTimeout(to);
  if (!data?.ok || !Array.isArray(data.items) || !data.items.length) return false;
  const items = data.items.slice(0, MAX_RECENT_GIFS);
  showToast(`Importando ${items.length} GIFs únicos de Telegram…`);
  const ordered = new Array(items.length).fill(null);
  const BATCH = 12;
  for (let i = 0; i < items.length; i += BATCH) {
    const slice = items.slice(i, i + BATCH);
    await Promise.all(slice.map(async (it, offset) => {
      try {
        const res = await fetch(it.url);
        if (!res.ok) return;
        const blob = await res.blob();
        const key = `tg_${it.hash || it.id}`;
        await putGifBlob(key, blob);
        gifObjectUrls.set(key, URL.createObjectURL(blob));
        ordered[i + offset] = {
          title: it.title || 'GIF de Telegram',
          previewUrl: `idb:${key}`,
          gifUrl: `idb:${key}`,
          blobKey: key,
          lastUsedAt: it.lastUsedAt || (Date.now() - (i + offset) * 1000),
          isVideo: true,
        };
      } catch {}
    }));
  }
  const cleanList = ordered.filter(Boolean);
  if (cleanList.length) {
    try { localStorage.setItem('via_v2_recent_gifs', JSON.stringify(cleanList.slice(0, MAX_RECENT_GIFS))); } catch {}
  }
  fetch('http://127.0.0.1:47891/done', { method: 'POST' }).catch(() => {});
  pickerState.gifScope = 'recent';
  fetchPickerGifs('', 'recent');
  showToast(`${cleanList.length} GIFs únicos ordenados por último uso`);
  return true;
}
function isWideDesktop() {
  // Only dock the 3rd-column side picker when the chat thread keeps >= 460px comfortable width
  return window.innerWidth >= 1220;
}

function loadSavedPickerTab() {
  try {
    const v = localStorage.getItem('via_v2_picker_tab');
    return ['emoji', 'gif', 'sticker'].includes(v) ? v : 'emoji';
  } catch { return 'emoji'; }
}
function getPickerTriggerIcon() {
  if (pickerState.tab === 'gif') return ICONS.gif;
  if (pickerState.tab === 'sticker') return ICONS.sticker;
  return ICONS.smile;
}
function syncPickerTriggerBtn() {
  const btn = document.querySelector('[data-v2-action="toggle-emoji"]');
  if (!btn) return;
  btn.innerHTML = getPickerTriggerIcon();
  btn.classList.toggle('is-active', Boolean(appState.emojiTrayOpen));
  const lbl = pickerState.tab === 'gif' ? 'GIFs (clic para mostrar/ocultar)' : (pickerState.tab === 'sticker' ? 'Stickers (clic para mostrar/ocultar)' : 'Emojis (clic para mostrar/ocultar)');
  btn.title = lbl;
  btn.setAttribute('aria-label', lbl);
}

const pickerState = {
  tab: loadSavedPickerTab(), // 'emoji' | 'gif' | 'sticker'
  cat: 'fav',
  stickerPack: 'via',
  query: '',
  searchOpen: false,
  full: false,
  mode: 'closed', // 'closed' | 'hover' | 'dock' | 'sheet'
  gifScope: defaultGifScope(),
  gifItems: [],
  gifLoading: false,
};
const CAM_PROFILES = {
  '480p': { width: 854, height: 480, fps: 24, vBps: 750_000, aBps: 64_000, label: 'SD' },
  '720p': { width: 1280, height: 720, fps: 30, vBps: 1_500_000, aBps: 96_000, label: 'HD' },
  '1080p': { width: 1280, height: 720, fps: 30, vBps: 1_500_000, aBps: 96_000, label: 'HD' },
};
const cameraState = {
  stream: null,
  recorder: null,
  chunks: [],
  recording: false,
  seconds: 0,
  timer: null,
  mode: 'photo', // 'photo' | 'video'
  quality: (() => { try { const q = localStorage.getItem('via_v2_cam_quality'); return q === '480p' ? '480p' : '720p'; } catch { return '720p'; } })(),
};
// Why a call ended, one content-free line each (no names, no SDP): the same reasons Android logs natively
// (CallLifecycle.END_REASONS, "Call end: <reason> <callId>").
const CALL_END_REASONS = new Set(['watchdog', 'ice-lost', 'native-ring-timeout', 'remote-hangup', 'remote-cancel', 'remote-reject', 'local-hangup', 'local-decline', 'other']);
function callEndReason(reason) { return CALL_END_REASONS.has(reason) ? reason : 'other'; }
function logCallEnd(reason, callId) {
  const why = callEndReason(reason);
  const id = String(callId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || '-';
  try { console.info(`Call end: ${why} ${id}`); } catch {}
  try { viaDiag?.track?.('call', 'call_end', { code: why }); } catch {}
}
const callState = { active: false, minimized: false, callId: '', peerName: '', phase: 'idle', wasConnected: false, unscheduled: false, caller: null, stream: null, screenStream: null, remoteStream: null, pc: null, pendingIce: [], isCaller: false, muted: false, videoOn: false, swapped: false, mirrored: true, facingMode: 'user', seconds: 0, timer: null, ringTimeout: null, connectTimeout: null, reRingInterval: null, incoming: null };
let pendingSaveContactNick = '';

// Who calls is known only by a verified @nick (the ring's signature, checked by call.ring.verify), never by the name
// the ring carries. caller = { nick, verified, peerId }.
const myCallNick = () => String(appState.user?.handle || '').trim().toLowerCase().replace(/^@+/, '');
// The caller's conversation: their '@nick' entry (the contact's verified nick), never a match on a name.
function callerContact(caller) {
  if (!caller?.verified || !caller.nick) return null;
  const ids = new Set([caller.peerId, `@${caller.nick}`].filter(Boolean));
  return appState.peers.find((p) => p.kind === 'person' && ids.has(p.id)) || null;
}
// A verified contact, or a device of my own account.
function isKnownContact(caller) {
  if (!caller?.verified || !caller.nick) return false;
  return caller.nick === myCallNick() || Boolean(callerContact(caller));
}

function showSaveContactPrompt(caller) {
  // Only a verified @nick can be saved: an unverified ring names nobody.
  if (!caller?.verified || !caller.nick || isKnownContact(caller)) return;
  pendingSaveContactNick = caller.nick;
  const el = document.getElementById('v2-save-contact-prompt');
  if (!el) return;
  const ava = document.getElementById('v2-save-contact-ava');
  const title = document.getElementById('v2-save-contact-title');
  if (ava) ava.textContent = caller.nick.charAt(0).toUpperCase();
  if (title) title.textContent = `¿Agendar a @${caller.nick}?`;
  el.hidden = false;
}

function hideSaveContactPrompt() {
  pendingSaveContactNick = '';
  const el = document.getElementById('v2-save-contact-prompt');
  if (el) el.hidden = true;
}

// Agendar after a call: the verified caller becomes a real contact (person.add takes their devices from the
// directory's signed map), shown in Contacts like anyone added by @nick. Without a core that can add people, an
// invitation goes out instead.
async function saveUnscheduledContact(nick) {
  const clean = String(nick || pendingSaveContactNick || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  hideSaveContactPrompt();
  if (!clean) return;
  // Drop an earlier invitation it left (from a call that was filtered).
  if (appState.contactInvitesIn?.some((x) => x.handle === clean && x.status === 'pending')) {
    appState.contactInvitesIn = appState.contactInvitesIn.filter((x) => !(x.handle === clean && x.status === 'pending'));
    saveContactInvitesToStorage();
    updateChrome();
  }
  try {
    const r = appState.coreConnected && window.ViaCoreApi?.callCoreAction
      ? await window.ViaCoreApi.callCoreAction('person.add', { nick: clean })
      : { unsupported: true };
    if (r?.unsupported) {
      sendContactInvite(clean, 'Invitación enviada después de una llamada');
      showToast(`Invitación enviada a @${clean}`);
      return;
    }
    await tryLoadLiveState();
    refreshLiveViews();
    showToast(`@${clean} agendado en tus contactos`);
  } catch (err) {
    showToast(err?.message || `No se pudo agendar a @${clean}`);
  }
}
let activeWebCallNotif = null;
const RTC_ICE_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function getOutgoingVideoTrack() {
  const scr = callState.screenStream?.getVideoTracks?.().find(tr => tr.readyState === 'live');
  if (scr) return scr;
  return callState.stream?.getVideoTracks?.().find(tr => tr.readyState === 'live') || null;
}

async function syncRtcOutgoingVideoTrack(track) {
  const pc = callState.pc;
  if (!pc || pc.signalingState === 'closed') return;
  const sender = pc.getSenders().find(s => s.track?.kind === 'video' || (!s.track && s._viaKind === 'video'));
  if (sender) {
    try { await sender.replaceTrack(track || null); } catch {}
  } else if (track) {
    try {
      const s = pc.addTrack(track, callState.stream || new MediaStream([track]));
      s._viaKind = 'video';
      if (pc.signalingState === 'stable') {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendCallSignal({ type: 'rtc-offer', callId: callState.callId, sdp: pc.localDescription });
      }
    } catch {}
  }
}

function attachLocalTracksToPc(pc) {
  if (!pc) return;
  const existingKinds = new Set(pc.getSenders().map(s => s.track?.kind || s._viaKind).filter(Boolean));
  const aTrack = callState.stream?.getAudioTracks?.().find(tr => tr.readyState === 'live');
  if (aTrack && !existingKinds.has('audio')) {
    const s = pc.addTrack(aTrack, callState.stream);
    s._viaKind = 'audio';
  } else if (!existingKinds.has('audio')) {
    try { pc.addTransceiver('audio', { direction: 'sendrecv' }); } catch {}
  }
  const vTrack = getOutgoingVideoTrack();
  if (vTrack && !existingKinds.has('video')) {
    const s = pc.addTrack(vTrack, callState.stream || new MediaStream([vTrack]));
    s._viaKind = 'video';
  }
}

function ensureRtcPeerConnection(callId) {
  if (callState.pc && callState.pc.signalingState !== 'closed') return callState.pc;
  if (typeof RTCPeerConnection === 'undefined') return null;
  const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
  callState.pc = pc;
  callState.remoteStream = new MediaStream();

  pc.addEventListener('icecandidate', (ev) => {
    if (ev.candidate && callState.active && callState.callId) {
      const cand = typeof ev.candidate.toJSON === 'function' ? ev.candidate.toJSON() : {
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid,
        sdpMLineIndex: ev.candidate.sdpMLineIndex,
      };
      sendCallSignal({ type: 'rtc-ice', callId: callState.callId, candidate: cand });
    }
  });

  callState.mediaSeen = { bytes: -1, at: Date.now() };
  pc.addEventListener('iceconnectionstatechange', () => {
    if (!callState.active || callState.pc !== pc) return;
    const st = pc.iceConnectionState;
    // The other side vanished without a hangup reaching us (its app closed, no network): end the call here too,
    // after 12 s without media coming back.
    clearTimeout(callState.lostTimer);
    if (st === 'disconnected' || st === 'failed' || st === 'closed') {
      callState.lostTimer = setTimeout(() => {
        if (!callState.active || callState.pc !== pc || ['connected', 'completed'].includes(pc.iceConnectionState)) return;
        const id = callState.callId;
        logCallEnd('ice-lost', id);
        stopCallSession();
        closeDialog('v2-call-dialog');
        if (id) sendCallSignal({ type: 'hangup', callId: id });
        showToast('Se cortó la llamada');
      }, 12000);
    }
    const lbl = document.getElementById('v2-call-state');
    if (!lbl) return;
    if (st === 'connected' || st === 'completed') {
      lbl.textContent = callState.videoOn ? 'Videollamada P2P activa · E2EE' : 'Llamada de voz P2P activa · E2EE';
    } else if (st === 'checking') {
      lbl.textContent = 'Conectando audio P2P…';
    } else if (st === 'failed') {
      lbl.textContent = 'Red restrictiva · Reintentando audio P2P…';
      try { pc.restartIce?.(); } catch {}
    }
  });

  pc.addEventListener('track', (ev) => {
    if (!callState.active) return;
    if (!callState.remoteStream) callState.remoteStream = new MediaStream();
    const tr = ev.track;
    if (tr && !callState.remoteStream.getTracks().includes(tr)) {
      callState.remoteStream.addTrack(tr);
    }
    const ra = document.getElementById('v2-call-remote-audio');
    if (ra && tr?.kind === 'audio') {
      const audioSrc = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream(callState.remoteStream.getAudioTracks());
      ra.srcObject = audioSrc;
      ra.volume = 1.0;
      ra.muted = false;
      ra.play().catch(() => {});
    }
    const rv = document.getElementById('v2-call-remote-video');
    if (rv && tr?.kind === 'video') {
      const videoSrc = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream(callState.remoteStream.getVideoTracks());
      rv.srcObject = videoSrc;
      rv.muted = true; // Audio plays via #v2-call-remote-audio to avoid double-audio echo
      rv.hidden = false;
      rv.play().catch(() => {});
      syncCallBarUi();
      tr.addEventListener('ended', () => {
        if (rv) { rv.hidden = true; rv.srcObject = null; }
        syncCallBarUi();
      });
    }
  });

  attachLocalTracksToPc(pc);
  return pc;
}

async function startRtcOffer() {
  if (!callState.active || !callState.callId) return;
  const pc = ensureRtcPeerConnection(callState.callId);
  if (!pc) return;
  try {
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    const sdp = { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
    sendCallSignal({ type: 'rtc-offer', callId: callState.callId, sdp });
  } catch {}
}

async function flushPendingIce(pc) {
  if (!pc || !pc.remoteDescription || !callState.pendingIce.length) return;
  const list = callState.pendingIce.splice(0, callState.pendingIce.length);
  for (const c of list) {
    try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
  }
}

async function handleRtcOffer(msg) {
  if (!callState.active || (msg.callId && callState.callId && msg.callId !== callState.callId)) return;
  const pc = ensureRtcPeerConnection(callState.callId);
  if (!pc || !msg.sdp) return;
  try {
    attachLocalTracksToPc(pc);
    await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
    await flushPendingIce(pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    const sdp = { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
    sendCallSignal({ type: 'rtc-answer', callId: callState.callId, sdp });
  } catch {}
}

async function handleRtcAnswer(msg) {
  if (!callState.active || !callState.pc || !msg.sdp) return;
  if (msg.callId && callState.callId && msg.callId !== callState.callId) return;
  try {
    await callState.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
    await flushPendingIce(callState.pc);
  } catch {}
}

async function handleRtcIce(msg) {
  if (!callState.active || !msg.candidate) return;
  if (msg.callId && callState.callId && msg.callId !== callState.callId) return;
  const pc = callState.pc;
  if (pc && pc.remoteDescription) {
    try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
  } else {
    callState.pendingIce.push(msg.candidate);
  }
}

// Cross-device call signalling (Cloudflare Durable Object WebSocket + same-origin BroadcastChannel)
const SIGNAL_RELAY_WS = 'wss://via-relay.fitaliano.workers.dev/v1/webrtc/';
const SIGNAL_RELAY_TOKEN = 'tWju0w9azAGBFfhLp6h54D8Tj3efJYuHfInOyth_ECE';
const SIGNAL_DEVICE_ID = (() => {
  try {
    let id = sessionStorage.getItem('via_signal_dev_id');
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem('via_signal_dev_id', id);
    }
    return id;
  } catch {
    return `dev_${Math.random().toString(36).slice(2, 10)}`;
  }
})();
function getLocalDeviceLabel() {
  // This device's own name from the account (the name the other devices know it by).
  const dev = appState.userFromCore ? String(appState.user?.device || '').trim() : '';
  if (dev && dev !== 'Este equipo') return dev;
  if (typeof window !== 'undefined' && window.ViaAndroidApp) return 'Teléfono';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Teléfono';
  if (/Electron/i.test(ua) || /Macintosh/i.test(ua)) return 'Computadora';
  return appState.user.name || 'Vía Web';
}
let signalWs = null;
let signalReconnectTimer = null;
let signalPingTimer = null;
let signalLastPong = 0;
let signalBackoff = 1500;
const signalOutbox = [];

function getSignalRoom() {
  // No room until the @nick is known: the state refresh reconnects (force) as soon as it arrives.
  // The screen starts with a demo user ("ana"): with a core behind it, wait for the account's real @nick.
  if (window.ViaCoreApi && !appState.userFromCore) return '';
  const handle = String(appState.user?.handle || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return handle ? `via_labs_calls_${handle}`.slice(0, 60) : '';
}
function flushSignalOutbox() {
  if (!signalWs || signalWs.readyState !== WebSocket.OPEN) return;
  while (signalOutbox.length) {
    const next = signalOutbox.shift();
    try { signalWs.send(next); } catch { break; }
  }
}
// Where call signalling goes: the core says (its network's relay), so a test profile never rings through the real
// relay. Android's Java core has no 'call.signalling' yet: there the screen keeps the constants, which the canary app
// rewrites to the staging relay; the web keeps them too. A desktop screen never falls back to the constants; it retries.
let signalCfg = window.ViaCoreApi ? null : { ws: SIGNAL_RELAY_WS, accessKey: SIGNAL_RELAY_TOKEN };
const signalStrict = Boolean(window.viaDesktop); // desktop: own core, never the constants
let signalCfgLoading = false;
function loadSignalCfg() {
  if (signalCfg || signalCfgLoading) return;
  signalCfgLoading = true;
  window.ViaCoreApi.callCoreAction('call.signalling', {}, { noRetry: true }).then((r) => {
    if (r?.ws && r?.accessKey) signalCfg = { ws: String(r.ws), accessKey: String(r.accessKey) };
  }).catch(() => {
    if (!signalStrict) signalCfg = { ws: SIGNAL_RELAY_WS, accessKey: SIGNAL_RELAY_TOKEN };
  }).finally(() => {
    signalCfgLoading = false;
    if (signalCfg) connectSignalWs(true);
    else setTimeout(loadSignalCfg, 5000);
  });
}
function connectSignalWs(force = false) {
  if (!signalCfg) { loadSignalCfg(); return; }
  if (force && signalWs) {
    try { signalWs.close(); } catch {}
    signalWs = null;
  }
  if (signalWs && (signalWs.readyState === WebSocket.OPEN || signalWs.readyState === WebSocket.CONNECTING)) {
    if (signalWs.readyState === WebSocket.OPEN && signalLastPong && Date.now() - signalLastPong > 35000) {
      try { signalWs.close(); } catch {}
      signalWs = null;
    } else {
      return;
    }
  }
  try {
    const room = getSignalRoom();
    if (!room) return;
    try { window.ViaAndroidApp?.setSignalRoom?.(room); } catch {}
    const url = `${signalCfg.ws}${room}?role=sender`;
    const ws = new WebSocket(url, ['via.v1', `token.${signalCfg.accessKey}`]);
    signalWs = ws;
    ws.addEventListener('open', () => {
      signalBackoff = 1500;
      signalLastPong = Date.now();
      clearInterval(signalPingTimer);
      signalPingTimer = setInterval(() => {
        if (signalWs !== ws || ws.readyState !== WebSocket.OPEN) return;
        if (Date.now() - signalLastPong > 45000) {
          try { ws.close(); } catch {}
          return;
        }
        try { ws.send('ping'); } catch {}
      }, 20000);
      flushSignalOutbox();
    });
    ws.addEventListener('message', (ev) => {
      signalLastPong = Date.now();
      if (ev.data === 'pong') return;
      try {
        const msg = JSON.parse(String(ev.data || '{}'));
        if (!msg || msg.fromDeviceId === SIGNAL_DEVICE_ID) return;
        handleCallSignalMessage(msg);
      } catch {}
    });
    ws.addEventListener('close', () => {
      if (signalWs === ws) {
        signalWs = null;
        clearInterval(signalPingTimer);
      }
      clearTimeout(signalReconnectTimer);
      signalReconnectTimer = setTimeout(() => {
        signalBackoff = Math.min(8000, Math.round(signalBackoff * 1.5));
        connectSignalWs();
      }, signalBackoff);
    });
    ws.addEventListener('error', () => {
      try { ws.close(); } catch {}
    });
  } catch {}
}
function sendCallSignal(payload) {
  const msg = { ...payload, fromDeviceId: SIGNAL_DEVICE_ID, ts: Date.now() };
  try { callChannel?.postMessage(msg); } catch {}
  const serialized = JSON.stringify(msg);
  try {
    if (signalWs && signalWs.readyState === WebSocket.OPEN) {
      signalWs.send(serialized);
    } else {
      if (signalOutbox.length > 12) signalOutbox.shift();
      signalOutbox.push(serialized);
      connectSignalWs();
    }
  } catch {}
}
window.addEventListener('online', () => connectSignalWs(true));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const stale = !signalLastPong || (Date.now() - signalLastPong > 25000);
    connectSignalWs(stale);
  }
});
// Unlock and keep persistent Web AudioContext alive on user gesture so remote ringtones always play
function ensureUnlockedAudioCtx() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ringAudioCtx || ringAudioCtx.state === 'closed') ringAudioCtx = new AC();
    if (ringAudioCtx.state === 'suspended') ringAudioCtx.resume().catch(() => {});
    return ringAudioCtx;
  } catch {
    return null;
  }
}
document.addEventListener('pointerdown', () => {
  ensureUnlockedAudioCtx();
}, { passive: true });
connectSignalWs();

let ringAudioCtx = null;
let ringAudioTimer = null;

function stopCallRingtone() {
  clearInterval(ringAudioTimer);
  ringAudioTimer = null;
  try { window.ViaAndroidApp?.stopRingtone?.(); } catch {}
}

function startCallRingtone(kind = 'outgoing') {
  // On Android an incoming ring is the native one: stopping it first would also remove its call notification, and
  // starting it again for the same call keeps what already rings.
  if (kind === 'incoming' && window.ViaAndroidApp?.startRingtone) { clearInterval(ringAudioTimer); ringAudioTimer = null; }
  else stopCallRingtone();
  if (kind === 'incoming' && window.ViaAndroidApp?.startRingtone) {
    try {
      window.ViaAndroidApp.startRingtone(
        callState.incoming?.callerName || 'Contacto Vía',
        Boolean(callState.incoming?.withVideo),
        callState.incoming?.callId || ''
      );
      return;
    } catch {}
  }
  const playBurst = async () => {
    try {
      const ctx = ensureUnlockedAudioCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        try { await ctx.resume(); } catch {}
      }
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (kind === 'incoming') {
        // Clear harmonic double-chime for recipient
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.12);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
          gain.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.12 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.36);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now + idx * 0.12); osc.stop(now + idx * 0.12 + 0.38);
        });
        triggerHaptic([180, 100, 180]);
      } else {
        // Gentle outgoing ringback tone
        [440, 480].forEach(freq => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(0.035, now + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now); osc.stop(now + 0.92);
        });
      }
    } catch {}
  };
  playBurst();
  ringAudioTimer = setInterval(playBurst, kind === 'incoming' ? 2200 : 2800);
}

const callChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('via_v2_calls') : null;
const incomingPreviewState = { stream: null };

function stopIncomingVideoPreview() {
  incomingPreviewState.stream?.getTracks?.().forEach(tr => tr.stop());
  incomingPreviewState.stream = null;
  const v = document.getElementById('v2-inc-preview-video');
  if (v) v.srcObject = null;
  const stage = document.getElementById('v2-inc-video-stage');
  if (stage) stage.hidden = true;
}

async function startIncomingVideoPreview() {
  stopIncomingVideoPreview();
  if (!callState.incoming?.withVideo) return;
  const bar = document.getElementById('v2-incoming-call');
  const stage = document.getElementById('v2-inc-video-stage');
  const video = document.getElementById('v2-inc-preview-video');
  if (!stage || !video || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false });
    if (!callState.incoming?.withVideo) {
      stream.getTracks().forEach(tr => tr.stop());
      return;
    }
    incomingPreviewState.stream = stream;
    video.srcObject = stream;
    stage.hidden = false;
    if (bar) bar.classList.add('has-live-video');
    video.play().catch(() => {});
  } catch {
    // Camera permission may not be granted yet; keep theme-aware surface
  }
}

function sendIncomingCallQuickReply(replyText, openAudioRecord = false) {
  const inc = callState.incoming ? { ...callState.incoming } : null;
  hideIncomingCallAlert();
  if (inc?.callId) sendCallSignal({ type: 'reject', callId: inc.callId });
  // Only to the verified caller's own conversation: a name never picks a chat, and nobody else gets the reply.
  const targetPeer = callerContact(inc?.caller);
  if (targetPeer) {
    appState.activePeerId = targetPeer.id;
    appState.tab = 'messages';
    if (replyText) {
      const list = appState.messages[targetPeer.id] || (appState.messages[targetPeer.id] = []);
      list.push({ id: `qr_${Date.now()}`, dir: 'out', text: replyText, time: 'Ahora' });
      targetPeer.preview = replyText;
      targetPeer.lastTime = 'Ahora';
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('peer.message', { peerId: targetPeer.id, text: replyText }).catch(() => {});
      }
      renderCurrentTab();
      showToast('Respuesta rápida enviada');
      return;
    }
    if (openAudioRecord) {
      renderCurrentTab();
      setTimeout(() => {
        voiceState.open = true;
        voiceState.tab = 'record';
        voiceState.locked = true;
        startVoiceRecording();
      }, 120);
      return;
    }
  }
  showToast(replyText ? 'Llamada rechazada' : 'Abrí un chat para responder con audio');
}

// The ring's auth (docs/identity.md) is checked by the core against the caller's @nick: a stored contact or the
// directory's signed map. Capped so a slow directory never holds the ring; not verified in time = "sin verificar".
// No answer in time (or a core error) is not a failure: pending, and the next re-ring pulse asks again.
const RING_VERIFY_MS = 1500;
const verifyingRings = new Set();
async function verifyIncomingCaller(msg) {
  const unverified = { nick: '', verified: false, peerId: '' };
  if (!msg?.auth || typeof msg.auth !== 'object' || !window.ViaCoreApi?.callCoreAction) return unverified;
  const check = window.ViaCoreApi.callCoreAction('call.ring.verify', { auth: msg.auth, callId: String(msg.callId || ''), withVideo: Boolean(msg.withVideo) }, { noRetry: true }).catch(() => null);
  const r = await Promise.race([check, new Promise((resolve) => setTimeout(() => resolve(null), RING_VERIFY_MS))]);
  if (!r) return { ...unverified, pending: true };
  const nick = String(r?.nick || '').trim().toLowerCase().replace(/^@+/, '');
  return r?.verified === true && nick ? { nick, verified: true, peerId: String(r.peerId || '') } : unverified;
}

// Android's notification "Contestar" (WebAppActivity): the ring is verified before its bar shows, so the answer waits
// for that call's bar, for a while. An empty id (an older caller) answers only a bar that is already up.
const ACCEPT_WHEN_READY_MS = 15000;
let acceptWhenReady = null; // { callId, until }
function takeAcceptWhenReady(callId) {
  const hit = Boolean(acceptWhenReady && acceptWhenReady.callId === callId && Date.now() < acceptWhenReady.until);
  if (hit || (acceptWhenReady && Date.now() >= acceptWhenReady.until)) acceptWhenReady = null;
  return hit;
}
window.__viaAcceptWhenReady = (callId) => {
  const id = String(callId || '');
  // Answered: Android stops ringing this call and its next ring pulses do not ring again.
  if (id) { try { window.ViaAndroidApp?.answeringCall?.(id); } catch {} }
  if (callState.incoming && !callState.active && (!id || callState.incoming.callId === id)) { acceptWhenReady = null; callCommand('accept'); return; }
  acceptWhenReady = id ? { callId: id, until: Date.now() + ACCEPT_WHEN_READY_MS } : null;
};

// msg: the ring as it arrived ({ callerName, withVideo, callId, auth? }).
async function showIncomingCallAlert(msg = {}) {
  if (callState.active) return;
  const callerName = String(msg.callerName || '').trim().slice(0, 80) || 'Contacto Vía';
  const withVideo = Boolean(msg.withVideo);
  const resolvedId = String(msg.callId || '') || `call_${Date.now()}`;
  // Deduplicate repeated re-ring pulses for the same callId; an ended call never rings again
  if (callState.incoming && callState.incoming.callId === resolvedId) return;
  if (incomingCallEnded(resolvedId) || verifyingRings.has(resolvedId)) return;
  verifyingRings.add(resolvedId);
  let caller;
  try { caller = await verifyIncomingCaller(msg); } finally { verifyingRings.delete(resolvedId); }
  // While it was checked: a call started, this one rang already, or it was answered elsewhere or cancelled.
  if (callState.active || callState.incoming?.callId === resolvedId || incomingCallEnded(resolvedId)) return;
  const own = caller.verified && caller.nick === myCallNick();
  const contact = own ? null : callerContact(caller);
  const unscheduled = !isKnownContact(caller);
  if (unscheduled && appState.callsFromTrustedOnly === true) {
    // Not verified in time: no decline and no 5-minute block; the next re-ring pulse (2.5 s) asks again, against the
    // directory copy this check leaves cached. Only a definite answer declines.
    if (caller.pending) return;
    endIncomingCall(resolvedId);
    // A verified @nick that is not a contact leaves an invitation; an unverified ring names nobody: declined quietly.
    if (caller.verified && !(appState.contactInvitesIn || []).some(x => x.status === 'pending' && x.handle === caller.nick)) {
      appState.contactInvitesIn = [{
        id: `cinv_call_${Date.now().toString(36)}`,
        handle: caller.nick,
        name: `@${caller.nick}`,
        note: withVideo
          ? 'Intentó hacerte una videollamada · Aceptá para permitir llamadas'
          : 'Intentó llamarte por voz · Aceptá para permitir llamadas',
        status: 'pending',
        at: Date.now(),
      }, ...(appState.contactInvitesIn || [])].slice(0, 50);
      saveContactInvitesToStorage();
      updateChrome();
      if (appState.tab === 'nearby' || appState.tab === 'notifications') renderCurrentTab();
    }
    sendCallSignal({ type: 'decline', callId: resolvedId, reason: 'trusted_contacts_only' });
    return;
  }
  // A contact rings as that contact; a verified stranger as @nick; anything else by the name it sent, unverified.
  const label = own ? callerName : contact ? (contact.name || `@${caller.nick}`) : caller.verified ? `@${caller.nick}` : callerName;
  callState.incoming = { callerName, label, caller, withVideo, unscheduled, callId: resolvedId };
  const bar = document.getElementById('v2-incoming-call');
  if (!bar) return;
  document.getElementById('v2-inc-ava').textContent = (label || 'V').replace(/^@/, '').charAt(0).toUpperCase();
  document.getElementById('v2-inc-peer').textContent = label;
  document.getElementById('v2-inc-sub').textContent = withVideo ? 'Videollamada entrante' : 'Llamada de voz entrante';
  // Already answered from Android's notification while it was being verified: answer now, without ringing again.
  if (takeAcceptWhenReady(resolvedId)) { bar.hidden = false; callCommand('accept'); return; }
  try { window.ViaAndroidApp?.ringIncoming?.(label, withVideo, resolvedId, Boolean(own || contact || caller.verified)); } catch {}
  const qrSheet = document.getElementById('v2-inc-qr-sheet');
  if (qrSheet) qrSheet.hidden = true;
  const unBadge = document.getElementById('v2-inc-unscheduled');
  if (unBadge) {
    unBadge.textContent = caller.verified ? 'verificado' : 'sin verificar';
    unBadge.hidden = !unscheduled;
  }
  bar.classList.remove('has-live-video');
  bar.hidden = false;
  startCallRingtone('incoming');
  clearTimeout(incomingRingTimer);
  incomingRingTimer = setTimeout(() => {
    if (!callState.incoming || callState.incoming.callId !== resolvedId || callState.active) return;
    hideIncomingCallAlert();
    showToast(`Llamada perdida de ${label}`);
  }, CALL_RING_IN_MS);
  const shown = unscheduled ? `${label} · ${caller.verified ? 'verificado' : 'sin verificar'}` : label;
  try {
    if (window.viaDesktop?.notifyIncomingCall) {
      // The Mac/Windows floating card is the ring; the in-window copy stays only if the card could not open.
      bar.classList.add('is-quiet');
      Promise.resolve(window.viaDesktop.notifyIncomingCall({ callerName: shown, withVideo, callId: resolvedId }))
        .then((r) => { if (!r?.card) bar.classList.remove('is-quiet'); }).catch(() => bar.classList.remove('is-quiet'));
    } else if (!window.ViaAndroidApp && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
      if (activeWebCallNotif) { try { activeWebCallNotif.close(); } catch {} }
      const n = new Notification(shown, {
        body: withVideo ? 'Videollamada entrante' : 'Llamada de voz entrante',
        tag: resolvedId,
        requireInteraction: true,
      });
      n.onclick = () => { try { window.focus(); } catch {} n.close(); };
      activeWebCallNotif = n;
    }
  } catch {}
  if (withVideo && window.innerWidth <= 820) {
    // Only auto-start camera preview if permission is already granted so we don't block the incoming screen with a system dialog
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'camera' }).then(st => {
        if (st.state === 'granted' && callState.incoming?.callId === resolvedId) startIncomingVideoPreview();
      }).catch(() => {});
    }
  }
}
// Android's native ring (CallService) hands over the ring it got, auth as raw JSON text: this screen verifies it.
window.__viaNativeIncoming = (callerName, withVideo, callId, auth) => {
  let parsed = null;
  try { parsed = typeof auth === 'string' && auth ? JSON.parse(auth) : (auth && typeof auth === 'object' ? auth : null); } catch {}
  void showIncomingCallAlert({ callerName, withVideo: Boolean(withVideo), callId, ...(parsed ? { auth: parsed } : {}) });
};
function handleViaUri(rawUri) {
  const uri = String(rawUri || '').trim();
  if (!uri) return;
  if (/^via:\/\/web-login/i.test(uri)) {
    handleScannedQrPayload(uri);
    return;
  }
  // Linking codes are opened only from inside Vía (scanner or paste), never from an OS deep link (security review B3).
  if (/^via:\/\/account-(?:link|join)/i.test(uri)) { showToast('Abrí Vía y escaneá el código desde la pantalla de bienvenida o Ajustes → Mis equipos.'); return; }
  if (/^via:\/\/(?:pair|link)/i.test(uri)) {
    if (window.ViaCoreApi?.callCoreAction) {
      showToast('Procesando invitación de Vía…');
      window.ViaCoreApi.callCoreAction('pair.start', { url: uri, link: uri })
        .then(async (res) => {
          await tryLoadLiveState();
          refreshLiveViews();
          showToast(res?.code ? `Código ${res.code} · Aprobá en el otro equipo` : 'Solicitud de vinculación enviada');
        })
        .catch(err => showToast(err?.message || 'No se pudo procesar la invitación de Vía'));
    }
    return;
  }
  if (/^via:\/\/(?:join|channel)/i.test(uri)) {
    try {
      const u = new URL(uri.replace(/^via:/i, 'https:'));
      const chId = u.searchParams.get('id') || u.searchParams.get('channel') || '';
      if (chId && appState.peers.some(p => p.id === chId)) {
        appState.activePeerId = chId;
        appState.tab = 'messages';
        renderCurrentTab();
        showToast('Canal abierto');
        return;
      }
      showToast('Enlace de canal recibido · Aceptá la invitación en Ajustes o Chats');
      return;
    } catch {}
  }
  handleScannedQrPayload(uri);
}

window.__viaDeepLink = (rawUri) => {
  handleViaUri(rawUri);
};
// Android notification taps (WebAppActivity, from ViaService and Updates): open the screen the notification is about.
// screen is one of MainActivity.SCREENS; peerId is the conversation of a chat notification ('@nick', 'group:…').
window.__viaOpenScreen = async (screen, peerId) => {
  const s = String(screen || '');
  const id = String(peerId || '').slice(0, 160);
  try { await tryLoadLiveState(); } catch {}
  closeDialog('v2-command-dialog');
  if (s === 'Agentes') appState.tab = 'agents';
  else if (s === 'Equipos') appState.tab = 'notifications';
  else if (s === 'Recibidos' || s === 'Inicio') appState.tab = 'overview';
  else if (s === 'Actualizaciones') {
    appState.tab = 'settings';
    appState.settingsSection = 'apps';
    appState.settingsMobileDetail = true;
    appState.settingsQuery = '';
  } else {
    appState.tab = 'messages';
    const peer = id ? appState.peers.find(p => p.id === id) : null;
    if (peer) { peer.unread = 0; appState.activePeerId = peer.id; }
  }
  renderCurrentTab();
};
// Android ends a call (CallService, WebAppActivity): callId names the call, reason says why. Only that call ends: another
// id (a ring, a late message about an older call) is ignored, and so is a message with no id while a call is live,
// unless it is this person's own hang-up from the notification. A native ring timeout never ends a started call.
window.__viaNativeHangup = (callId, reason) => {
  if (!callState.active) return;
  const id = String(callId || '');
  const why = callEndReason(reason);
  if (why !== 'local-hangup' && (!id || id !== callState.callId)) return;
  if (why === 'native-ring-timeout') return;
  const prevPhase = callState.phase;
  const prevId = callState.callId;
  logCallEnd(why, prevId);
  stopCallSession();
  closeDialog('v2-call-dialog');
  if (prevId) sendCallSignal({ type: prevPhase === 'connected' ? 'hangup' : 'cancel', callId: prevId });
  showToast('Llamada finalizada');
};
window.__viaNativeRestore = () => {
  if (!callState.active) return;
  callState.minimized = false;
  const dlg = document.getElementById('v2-call-dialog');
  if (dlg && !dlg.open) dlg.show();
  syncCallBarUi();
};

// Unanswered calls end by themselves: the caller gives up at 45 s and the callee stops ringing at 50 s even when the
// caller's 'cancel' never arrives (its phone died or lost the network). Android's native ring uses the same 50 s.
const CALL_RING_OUT_MS = 45000;
const CALL_RING_IN_MS = 50000;
let incomingRingTimer = null;
// An ended (or declined) incoming call never rings again, not even after a reload: kept 5 minutes.
const ENDED_CALL_MS = 5 * 60000;
const endedIncomingCalls = (() => {
  try {
    const now = Date.now();
    const saved = JSON.parse(localStorage.getItem('via_v2_ended_calls') || '{}');
    return new Map(Object.entries(saved && typeof saved === 'object' ? saved : {}).filter(([, at]) => now - Number(at) < ENDED_CALL_MS).map(([id, at]) => [id, Number(at)]));
  } catch { return new Map(); }
})();
function incomingCallEnded(callId) {
  const at = endedIncomingCalls.get(String(callId || ''));
  return Boolean(at) && Date.now() - at < ENDED_CALL_MS;
}
function endIncomingCall(callId) {
  if (!callId) return;
  const now = Date.now();
  endedIncomingCalls.set(String(callId), now);
  for (const [id, at] of endedIncomingCalls) if (now - at >= ENDED_CALL_MS || endedIncomingCalls.size > 50) endedIncomingCalls.delete(id);
  try { localStorage.setItem('via_v2_ended_calls', JSON.stringify(Object.fromEntries(endedIncomingCalls))); } catch {}
}
function hideIncomingCallAlert() {
  clearTimeout(incomingRingTimer); incomingRingTimer = null;
  if (callState.incoming?.callId) endIncomingCall(callState.incoming.callId);
  callState.incoming = null;
  stopIncomingVideoPreview();
  stopCallRingtone();
  try { window.ViaAndroidApp?.stopIncoming?.(); } catch {}
  try { window.viaDesktop?.clearIncomingCall?.(); } catch {}
  const qrSheet = document.getElementById('v2-inc-qr-sheet');
  if (qrSheet) qrSheet.hidden = true;
  if (activeWebCallNotif) { try { activeWebCallNotif.close(); } catch {} activeWebCallNotif = null; }
  const bar = document.getElementById('v2-incoming-call');
  if (bar) {
    bar.hidden = true;
    bar.classList.remove('has-live-video');
  }
}

function handleCallSignalMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ring' && !callState.active) {
    void showIncomingCallAlert(msg);
  } else if ((msg.type === 'answer' || msg.type === 'cancel') && msg.callId && verifyingRings.has(msg.callId)) {
    // Answered on another of my devices, or cancelled, while this ring was still being checked.
    endIncomingCall(msg.callId);
  } else if (msg.type === 'answer' && callState.incoming && !callState.active && msg.callId && callState.incoming.callId === msg.callId) {
    // Another of my devices answered: stop ringing here, quietly.
    hideIncomingCallAlert();
  } else if (msg.type === 'cancel' && callState.incoming && (!msg.callId || callState.incoming.callId === msg.callId)) {
    hideIncomingCallAlert();
    showToast('Llamada perdida');
  } else if ((msg.type === 'hangup' || msg.type === 'cancel') && callState.active && (!msg.callId || !callState.callId || callState.callId === msg.callId)) {
    // 'cancel' too: the other side hangs up before its own screen counted the call as connected.
    logCallEnd(msg.type === 'hangup' ? 'remote-hangup' : 'remote-cancel', callState.callId);
    stopCallSession();
    closeDialog('v2-call-dialog');
    showToast('El otro equipo finalizó la llamada');
  } else if (msg.type === 'answer' && callState.active && callState.phase !== 'connected') {
    enterConnectedCallState();
    startRtcOffer();
  } else if (msg.type === 'reject' && callState.active && callState.isCaller && callState.phase !== 'connected' && msg.callId && msg.callId === callState.callId) {
    // Only the call this device placed, still ringing at the other side. A call answered here ignores a late reject
    // (another device of this account declined it after this one answered), and so does any other call id.
    logCallEnd('remote-reject', callState.callId);
    stopCallSession();
    closeDialog('v2-call-dialog');
    showToast('Llamada rechazada por el destinatario');
  } else if (msg.type === 'rtc-offer') {
    handleRtcOffer(msg);
  } else if (msg.type === 'rtc-answer') {
    handleRtcAnswer(msg);
  } else if (msg.type === 'rtc-ice') {
    handleRtcIce(msg);
  }
}

callChannel?.addEventListener('message', (ev) => {
  const msg = ev.data || {};
  if (msg.fromDeviceId && msg.fromDeviceId === SIGNAL_DEVICE_ID) return;
  handleCallSignalMessage(msg);
});

const voiceState = {
  open: false,
  tab: 'record', // 'record' (default: Nota de voz) | 'dictate'
  mode: 'idle', // 'idle' | 'dictating' | 'recording' | 'preview'
  captureMode: 'audio', // 'audio' | 'video'
  locked: false,
  seconds: 0,
  timer: null,
  recognition: null,
  recorder: null,
  chunks: [],
  stream: null,
  preview: null, // { url, duration, seconds }
  previewAudio: null,
  previewPlaying: false,
  viewOnce: false,
};
let gifSearchTimer = null;

const V2_GIPHY_PUBLIC_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';
async function fetchPickerGifs(q = '', scope = defaultGifScope()) {
  if (!q.trim() && scope === 'recent') {
    pickerState.gifLoading = false;
    pickerState.gifItems = loadRecentGifs();
    renderEmojiPickerPanel();
    return;
  }
  pickerState.gifLoading = true;
  renderEmojiPickerPanel();
  try {
    let items = [];
    const params = new URLSearchParams({ limit: '18' });
    if (q.trim()) params.set('q', q.trim());
    else if (scope === 'memes') params.set('scope', 'regional');
    else if (scope === 'reactions') params.set('q', 'reaction');
    else if (scope === 'party') params.set('q', 'celebration');
    if (!window.viaAndroidCore && !/^https:\/\/via-labs\.local/i.test(location.origin)) {
      try {
        const r = await fetch(`/api/gifs?${params.toString()}`);
        const data = r.ok ? await r.json() : null;
        items = Array.isArray(data?.items) ? data.items : [];
      } catch {}
    }
    if (!items.length) {
      const gq = q.trim()
        || (scope === 'memes' ? 'memes' : scope === 'reactions' ? 'reaction' : scope === 'party' ? 'celebration' : '');
      const giphyUrl = gq
        ? `https://api.giphy.com/v1/gifs/search?api_key=${V2_GIPHY_PUBLIC_KEY}&limit=18&rating=pg-13&q=${encodeURIComponent(gq)}&lang=es`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${V2_GIPHY_PUBLIC_KEY}&limit=18&rating=pg-13`;
      const gr = await fetch(giphyUrl);
      if (gr.ok) {
        const gd = await gr.json().catch(() => ({}));
        items = (Array.isArray(gd?.data) ? gd.data : []).map(it => ({
          id: it.id,
          title: it.title || 'GIF',
          previewUrl: it.images?.fixed_width_small?.url || it.images?.fixed_width?.url || '',
          gifUrl: it.images?.fixed_width?.url || it.images?.downsized?.url || '',
        })).filter(it => it.previewUrl && it.gifUrl);
      }
    }
    pickerState.gifItems = items;
  } catch {
    pickerState.gifItems = [];
  }
  pickerState.gifLoading = false;
  renderEmojiPickerPanel();
}

function syncComposerSurfaceState() {
  const form = document.querySelector('#v2-compose-form');
  if (!form) return;
  const hasSheet = Boolean(form.querySelector('#v2-picker-host .v2-emoji-picker:not(.is-hover-popup):not(.is-closing)'));
  const hasVoice = Boolean(form.querySelector('#v2-voice-slot .v2-voice-banner'));
  form.classList.toggle('has-inline-sheet', hasSheet || hasVoice);
}

function closePickerSmooth() {
  if (!appState.emojiTrayOpen) return;
  const panel = document.querySelector('#v2-picker-host .v2-emoji-picker');
  if (panel && !panel.classList.contains('is-closing')) {
    panel.classList.add('is-closing');
    syncComposerSurfaceState();
    setTimeout(() => {
      appState.emojiTrayOpen = false;
      pickerState.mode = 'closed';
      renderEmojiPickerPanel();
      syncPickerTriggerBtn();
    }, 170);
    return;
  }
  appState.emojiTrayOpen = false;
  pickerState.mode = 'closed';
  renderEmojiPickerPanel();
  syncPickerTriggerBtn();
}

function renderEmojiPickerPanel() {
  const inlineHost = document.querySelector('#v2-picker-host');
  const sideHost = document.querySelector('#v2-picker-side-host');
  const shell = document.querySelector('.v2-chat-shell');
  if (!inlineHost && !sideHost) return;
  const activeMode = !appState.emojiTrayOpen
    ? 'closed'
    : (isWideDesktop() ? (pickerState.mode === 'hover' ? 'hover' : 'dock') : 'sheet');

  if (shell) shell.classList.toggle('has-picker-dock', activeMode === 'dock');
  if (activeMode === 'closed') {
    if (inlineHost) inlineHost.innerHTML = '';
    if (sideHost) sideHost.innerHTML = '';
    syncComposerSurfaceState();
    return;
  }
  const host = activeMode === 'dock' && sideHost ? sideHost : inlineHost;
  if (host === sideHost && inlineHost) inlineHost.innerHTML = '';
  if (host === inlineHost && sideHost) sideHost.innerHTML = '';
  if (!host) return;
  const isGif = pickerState.tab === 'gif';
  const isSticker = pickerState.tab === 'sticker';
  const searchPh = isGif ? 'Buscar GIFs (ej. aplauso, risa, f1)…' : (isSticker ? 'Buscar stickers…' : 'Buscar emojis…');

  const filterBar = (pillsHtml) => pickerState.searchOpen
    ? `<div class="v2-picker-inline-search">
        ${ICONS.search}
        <input type="search" id="v2-picker-search" placeholder="${searchPh}" value="${esc(pickerState.query)}">
        <button type="button" class="v2-icon-sm" data-v2-picker-search-close aria-label="Cancelar búsqueda">${ICONS.close}</button>
      </div>`
    : `<div class="v2-picker-cats" role="tablist">
        <button type="button" class="v2-pill v2-picker-search-pill" data-v2-picker-search-open title="Buscar" aria-label="Buscar">${ICONS.search}</button>
        ${pillsHtml}
      </div>`;

  let bodyHtml = '';
  if (isSticker) {
    const packs = getStickerPacks();
    const q = pickerState.query.trim().toLowerCase();
    const allStickers = packs.flatMap(p => p.items);
    const items = q
      ? allStickers.filter(s => s.title.toLowerCase().includes(q))
      : (packs.find(p => p.id === pickerState.stickerPack)?.items || packs[0].items);
    bodyHtml = `
      ${filterBar(packs.map(p => `<button type="button" class="v2-pill ${pickerState.stickerPack === p.id ? 'is-active' : ''}" data-v2-sticker-pack="${p.id}">${p.label}</button>`).join(''))}
      <div class="v2-sticker-grid">
        ${items.length
          ? items.map(s => `
              <button type="button" class="v2-sticker-tile" data-v2-send-sticker="${esc(s.src)}" data-v2-sticker-title="${esc(s.title)}" title="${esc(s.title)}">
                <img src="${esc(s.src)}" alt="${esc(s.title)}" loading="lazy" decoding="async">
              </button>`).join('')
          : '<p class="v2-picker-empty">Sin stickers para esa búsqueda.</p>'}
      </div>
    `;
  } else if (!isGif) {
    const q = pickerState.query.trim().toLowerCase();
    const pool = q
      ? [...new Set(EMOJI_CATS.flatMap(c => c.list))]
      : (EMOJI_CATS.find(c => c.id === pickerState.cat)?.list || EMOJI_CATS[0].list);
    bodyHtml = `
      ${filterBar(EMOJI_CATS.map(c => `<button type="button" class="v2-pill ${pickerState.cat === c.id ? 'is-active' : ''}" data-v2-picker-cat="${c.id}">${c.label}</button>`).join(''))}
      <div class="v2-emoji-grid">
        ${pool.map(em => `<button type="button" class="v2-emoji-cell" data-v2-insert-emoji="${em}">${em}</button>`).join('')}
      </div>
    `;
  } else {
    const scopes = [['recent', 'Recientes'], ['memes', 'Memes'], ['trending', 'Tendencias'], ['reactions', 'Reacciones'], ['party', 'Festejo']];
    const isRecentView = pickerState.gifScope === 'recent' && !pickerState.query;
    bodyHtml = `
      ${filterBar(scopes.map(([k, lbl]) => `<button type="button" class="v2-pill ${pickerState.gifScope === k && !pickerState.query ? 'is-active' : ''}" data-v2-gif-scope="${k}">${lbl}</button>`).join(''))}
      <div class="v2-gif-grid" id="v2-gif-grid">
        ${pickerState.gifLoading
          ? '<p class="v2-picker-empty">Cargando GIFs…</p>'
          : (pickerState.gifItems.length
            ? pickerState.gifItems.map(g => {
                const key = g.blobKey || g.gifUrl || g.previewUrl;
                return `
                <div class="v2-gif-tile-wrap">
                  <button type="button" class="v2-gif-tile" data-v2-send-gif="${esc(g.gifUrl || g.previewUrl)}" data-v2-gif-preview="${esc(g.previewUrl || g.gifUrl)}" data-v2-gif-key="${esc(g.blobKey || '')}" data-v2-gif-video="${g.isVideo ? '1' : ''}" data-v2-gif-title="${esc(g.title || 'GIF')}" title="${esc(g.title || 'GIF')}">
                    ${g.isVideo
                      ? `<video data-v2-lazy-src="${esc(g.previewUrl || g.gifUrl)}" data-v2-gif-err-key="${esc(key)}" muted loop playsinline preload="metadata"></video>`
                      : `<img src="${esc(g.previewUrl || g.gifUrl)}" alt="${esc(g.title || 'GIF')}" loading="lazy" decoding="async">`}
                  </button>
                  ${isRecentView ? `<button type="button" class="v2-gif-del-btn" data-v2-del-gif="${esc(key)}" title="Eliminar de Recientes" aria-label="Eliminar GIF de Recientes">✕</button>` : ''}
                </div>`;
              }).join('')
            : `<p class="v2-picker-empty">${isRecentView ? 'Tus GIFs más usados aparecerán acá automáticamente.' : 'Sin resultados para esa búsqueda.'}</p>`)}
      </div>
    `;
  }
  const existingPanel = host.querySelector('#v2-emoji-picker');
  const existingMode = existingPanel?.dataset.v2PickerMode;
  if (existingPanel && existingMode === activeMode) {
    // Reuse outer panel so switching tabs/categories NEVER replays the panel entry animation!
    existingPanel.classList.toggle('is-full', activeMode === 'sheet' && pickerState.full);
    existingPanel.querySelectorAll('[data-v2-picker-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.v2PickerTab === pickerState.tab);
    });
    const bodyEl = existingPanel.querySelector('#v2-picker-body');
    if (bodyEl) {
      const fresh = document.createElement('div');
      fresh.className = 'v2-picker-body';
      fresh.id = 'v2-picker-body';
      fresh.innerHTML = bodyHtml;
      bodyEl.replaceWith(fresh);
    }
  } else {
    host.innerHTML = `
      <div class="v2-emoji-picker ${activeMode === 'sheet' && pickerState.full ? 'is-full' : ''} ${activeMode === 'hover' ? 'is-hover-popup' : ''}" id="v2-emoji-picker" data-v2-picker-mode="${activeMode}" role="dialog" aria-label="Selector de emojis, GIFs y stickers">
        <div class="v2-picker-grabber-wrap" id="v2-picker-grabber" title="Tocá o deslizá para ampliar / ocultar"><span class="v2-picker-grabber"></span></div>
        <div class="v2-picker-head" id="v2-picker-head">
          <div class="v2-segmented v2-picker-tabs" role="tablist">
            <button type="button" class="v2-seg-btn ${pickerState.tab === 'emoji' ? 'is-active' : ''}" data-v2-picker-tab="emoji">Emojis</button>
            <button type="button" class="v2-seg-btn ${pickerState.tab === 'gif' ? 'is-active' : ''}" data-v2-picker-tab="gif">GIFs</button>
            <button type="button" class="v2-seg-btn ${pickerState.tab === 'sticker' ? 'is-active' : ''}" data-v2-picker-tab="sticker">Stickers</button>
          </div>
        </div>
        <div class="v2-picker-body" id="v2-picker-body">${bodyHtml}</div>
      </div>
    `;

    // Swipe vertical gesture + tap on grabber bar: tap toggles 40%<->full; swipe up -> full, down -> 40% -> hide
    const grabberEl = host.querySelector('#v2-picker-grabber');
    const headEl = host.querySelector('#v2-picker-head');
    const dragTargets = [grabberEl, headEl].filter(Boolean);
    for (const el of dragTargets) {
      let startY = 0, tracking = false;
      el.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        tracking = true;
        startY = e.clientY;
      });
      el.addEventListener('pointerup', (e) => {
        if (!tracking) return;
        tracking = false;
        const dy = e.clientY - startY;
        if (dy < -28) {
          pickerState.full = true;
          renderEmojiPickerPanel();
        } else if (dy > 28) {
          if (pickerState.full) {
            pickerState.full = false;
            renderEmojiPickerPanel();
          } else {
            closePickerSmooth();
          }
        } else if (el === grabberEl && Math.abs(dy) < 10) {
          pickerState.full = !pickerState.full;
          renderEmojiPickerPanel();
        }
      });
    }
  }
  syncComposerSurfaceState();

  // Viewport-only IntersectionObserver for GIF <video> tiles: prevents Chromium decoder starvation & auto-prunes corrupt tiles
  const gifGrid = host.querySelector('#v2-gif-grid');
  if (gifGrid) {
    const vids = gifGrid.querySelectorAll('video[data-v2-lazy-src]');
    if (vids.length) {
      const io = new IntersectionObserver((entries) => {
        for (const ent of entries) {
          const v = ent.target;
          if (ent.isIntersecting) {
            if (!v.getAttribute('src') && v.dataset.v2LazySrc) v.src = v.dataset.v2LazySrc;
            void v.play().catch(() => {});
          } else {
            if (!v.paused) v.pause();
          }
        }
      }, { root: gifGrid, rootMargin: '140px 0px' });
      for (const v of vids) {
        v.addEventListener('error', () => {
          const k = v.dataset.v2GifErrKey;
          if (k) removeRecentGif(k);
          v.closest('.v2-gif-tile-wrap')?.remove();
        }, { once: true });
        io.observe(v);
      }
    }
  }
}

function syncCameraUi() {
  const prof = CAM_PROFILES[cameraState.quality] || CAM_PROFILES['720p'];
  const st = document.getElementById('v2-camera-status');
  if (st) st.textContent = prof.label;
  document.querySelectorAll('[data-v2-cam-q]').forEach(b => b.classList.toggle('is-active', b.dataset.v2CamQ === cameraState.quality));
  document.querySelectorAll('[data-v2-cam-mode]').forEach(b => b.classList.toggle('is-active', b.dataset.v2CamMode === cameraState.mode));
  const shutter = document.getElementById('v2-cam-shutter');
  if (shutter) {
    shutter.classList.toggle('is-video-mode', cameraState.mode === 'video');
    shutter.classList.toggle('is-recording', cameraState.recording);
    shutter.title = cameraState.recording ? 'Detener y enviar video' : (cameraState.mode === 'video' ? 'Grabar video' : 'Sacar foto');
  }
  const hint = document.getElementById('v2-cam-hint');
  if (hint) hint.textContent = cameraState.recording ? 'Tocá para enviar' : (cameraState.mode === 'video' ? 'Tocá para grabar' : 'Tocá para foto');
  const pill = document.getElementById('v2-cam-rec-pill');
  if (pill) pill.hidden = !cameraState.recording;
  const fsBtn = document.querySelector('[data-v2-toggle-fs="v2-camera-dialog"]');
  const camDlg = document.getElementById('v2-camera-dialog');
  if (fsBtn && camDlg) {
    const isPip = camDlg.classList.contains('is-cam-pip');
    fsBtn.title = isPip ? 'Volver a ventana completa' : 'Bajar a ventana flotante';
    fsBtn.setAttribute('aria-label', isPip ? 'Volver a ventana completa' : 'Bajar a ventana flotante');
    fsBtn.innerHTML = isPip ? ICONS.expand : ICONS.collapse;
  }
}

function pickVideoMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const prefs = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm'];
  return prefs.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
}

function stopLiveCamera() {
  const camDlg = document.getElementById('v2-camera-dialog');
  if (camDlg?.classList.contains('is-cam-pip')) {
    camDlg.classList.remove('is-cam-pip', 'is-cam-pip-win');
    camDlg.classList.add('is-fullscreen');
    if (!callState.active) {
      void window.viaDesktop?.setCallPipMode?.(false);
    }
  }
  clearInterval(cameraState.timer);
  cameraState.timer = null;
  if (cameraState.recorder && cameraState.recorder.state !== 'inactive') {
    try { cameraState.recorder.stop(); } catch {}
  }
  cameraState.recorder = null;
  cameraState.recording = false;
  cameraState.chunks = [];
  cameraState.stream?.getTracks?.().forEach(tr => tr.stop());
  cameraState.stream = null;
  const v = document.getElementById('v2-camera-video');
  if (v) v.srcObject = null;
  syncCameraUi();
}

async function openLiveCamera(keepOpen = false, autoStartVideo = false) {
  if (!navigator.mediaDevices?.getUserMedia) {
    document.querySelector('#v2-camera-input')?.click();
    return;
  }
  const dlg = document.getElementById('v2-camera-dialog');
  const v = document.getElementById('v2-camera-video');
  if (!dlg || !v) return;
  if (autoStartVideo) cameraState.mode = 'video';
  const prof = CAM_PROFILES[cameraState.quality] || CAM_PROFILES['720p'];
  cameraState.stream?.getTracks?.().forEach(tr => tr.stop());
  try {
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: prof.width }, height: { ideal: prof.height }, frameRate: { ideal: prof.fps, max: prof.fps } },
        audio: true,
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: prof.width }, height: { ideal: prof.height } }, audio: false });
    }
    cameraState.stream = stream;
    v.srcObject = stream;
    syncCameraUi();
    if (!keepOpen) {
      dlg.classList.remove('is-cam-pip', 'is-cam-pip-win');
      dlg.classList.add('is-fullscreen');
      syncCameraUi();
      openDialog('v2-camera-dialog');
    }
    if (autoStartVideo && !cameraState.recording) {
      setTimeout(() => {
        if (cameraState.stream && !cameraState.recording) {
          document.getElementById('v2-cam-shutter')?.click();
        }
      }, 120);
    }
  } catch {
    showToast('No se pudo acceder a la cámara · Abriendo selector de archivos');
    document.querySelector('#v2-camera-input')?.click();
  }
}

document.getElementById('v2-camera-dialog')?.addEventListener('close', () => stopLiveCamera());

function attachLocalCallVideo(track) {
  const pip = document.getElementById('v2-call-pip');
  const lv = document.getElementById('v2-call-local-video');
  if (!lv || !pip) return;
  if (track && track.readyState === 'live') {
    lv.srcObject = new MediaStream([track]);
    pip.hidden = false;
    lv.play?.().catch(() => {});
  } else {
    lv.srcObject = null;
    pip.hidden = true;
    callState.swapped = false;
    document.getElementById('v2-call-stage')?.classList.remove('is-swapped');
  }
}

// ── The call outside the app (notification, menu bar, floating window) ────────────────────────────────────────
// Every surface gets the same small state; each platform draws it its own way: Android an ongoing-call
// notification and picture-in-picture, Mac/Windows a menu-bar/tray entry and the floating window, the web a
// Document Picture-in-Picture window (the Meet pattern) and the browser's media controls.
var lastCallReport = '';
function callSnapshot() {
  const active = Boolean(callState.active);
  return { active, phase: active ? callState.phase : 'idle', video: Boolean(active && callState.videoOn), muted: Boolean(active && callState.muted),
    peer: active ? String(callState.peerName || 'Contacto Vía') : '', connectedAt: active ? (callState.connectedAt || 0) : 0,
    callId: active ? String(callState.callId || '') : '' };
}
function reportCallState() {
  const snap = callSnapshot();
  const json = JSON.stringify(snap);
  if (json === lastCallReport) return;
  lastCallReport = json;
  try { window.viaDesktop?.setCallState?.(snap); } catch {}
  try { window.ViaAndroidApp?.setCallState?.(json); } catch {}
  syncCallMediaSession(snap);
  syncWebCallPip(snap);
}
// Commands from outside the page: Mac/Windows menu, Android notification or PiP buttons, the web PiP window.
function callCommand(cmd) {
  // A ringing call answered from outside the window (the Mac's floating ring card, notifications).
  if (callState.incoming && !callState.active) {
    if (cmd === 'accept') document.querySelector('[data-v2-call="accept-incoming"]')?.click();
    else if (cmd === 'reject') document.querySelector('[data-v2-call="reject-incoming"]')?.click();
    else if (cmd === 'reply-sheet') { window.focus?.(); document.getElementById('v2-incoming-call')?.classList.remove('is-quiet'); const sheet = document.getElementById('v2-inc-qr-sheet'); if (sheet?.hidden) document.getElementById('v2-inc-msg-trigger')?.click(); }
    return;
  }
  if (!callState.active) return;
  if (cmd === 'mute') document.getElementById('v2-call-mute-btn')?.click();
  else if (cmd === 'hangup') document.querySelector('[data-v2-call="hangup"]')?.click();
  else if (cmd === 'video') document.getElementById('v2-call-cam-btn')?.click();
  else if (cmd === 'show') { setCallFloating(false); closeWebCallPip(); window.focus?.(); }
  else if (cmd === 'float') setCallFloating(true);
}
// Desktop: the call window shrinks into the always-on-top floating window ('Media pantalla').
function setCallFloating(on) {
  const dlg = document.getElementById('v2-call-dialog');
  if (!dlg) return;
  if (!dlg.open) { if (!on) return; document.querySelector('#v2-call-dialog [data-v2-call="restore"], [data-v2-call="restore"]')?.click(); }
  const floating = dlg.classList.contains('is-call-pip');
  if (floating !== Boolean(on)) document.querySelector('[data-v2-toggle-fs="v2-call-dialog"]')?.click();
}
window.viaDesktop?.onCallCommand?.((cmd) => callCommand(String(cmd || '')));
{ const b = document.querySelector('[data-v2-call="float-web"]'); if (b) b.hidden = !canWebCallPip(); }
window.__viaCallCommand = (cmd) => callCommand(String(cmd || ''));
// Android back button, one step at a time: close what is open, leave a chat, return to Chats; only from Chats does
// the app go to the background (WebAppActivity: 'exit'). During a call the call floats instead ('pip').
window.__viaAndroidBack = () => {
  const d = document.querySelector('dialog[open]');
  if (d) {
    if (d.id === 'v2-call-dialog' && callState.active) return 'pip';
    d.close(); return 'closed';
  }
  const b = document.querySelector('[data-v2-action="close-pinned-feed"],[data-v2-action="clear-peer"]');
  if (b && b.offsetParent) { b.click(); return 'back'; }
  if (appState.tab !== 'messages') {
    const tab = [...document.querySelectorAll('[data-v2-tab="messages"]')].find((x) => x.offsetParent);
    if (tab) tab.click(); else { appState.tab = 'messages'; renderCurrentTab(); }
    return 'home';
  }
  return 'exit';
};
// Android picture-in-picture: only the call's video is shown while the activity is in the small window.
// With no call, the floating window shows only the video that is playing (pipMediaVideo).
let pipMediaVideo = null;
window.__viaAndroidPip = (on) => {
  const media = Boolean(on) && !callState.active && pipMediaVideo && !pipMediaVideo.paused;
  document.body.classList.toggle('is-android-pip', Boolean(on) && !media);
  document.body.classList.toggle('is-android-pip-media', media);
  document.querySelectorAll('video.v2-pip-media').forEach((v) => v.classList.remove('v2-pip-media'));
  if (media) pipMediaVideo.classList.add('v2-pip-media');
};
// Android: tell the app when a video plays or stops, so leaving the app floats it (picture-in-picture).
if (window.ViaAndroidApp?.setMediaPlaying) {
  const report = () => {
    const v = [...document.querySelectorAll('video')].find((x) => !x.paused && !x.ended && x.readyState > 2 && x.closest('#v2-call-dialog') === null && x.videoWidth > 0);
    pipMediaVideo = v || null;
    try { window.ViaAndroidApp.setMediaPlaying(Boolean(v), v ? v.videoWidth / v.videoHeight : 0); } catch {}
  };
  for (const ev of ['playing', 'pause', 'ended', 'emptied']) document.addEventListener(ev, () => setTimeout(report, 50), true);
}

// Browser media controls (Chrome/Edge show them in the toolbar and in the PiP window).
function syncCallMediaSession(snap) {
  const ms = navigator.mediaSession;
  if (!ms || window.viaAndroidCore) return;
  const set = (action, fn) => { try { ms.setActionHandler(action, fn); } catch {} };
  if (!snap.active) {
    for (const a of ['hangup', 'togglemicrophone', 'togglecamera', 'enterpictureinpicture']) set(a, null);
    return;
  }
  set('hangup', () => callCommand('hangup'));
  set('togglemicrophone', () => callCommand('mute'));
  set('togglecamera', () => callCommand('video'));
  // Chrome may open this on its own when the user switches tabs during a call (automatic picture-in-picture).
  if (!window.viaDesktop && canWebCallPip()) set('enterpictureinpicture', () => { void openWebCallPip(); });
  try { ms.setMicrophoneActive?.(!snap.muted); } catch {}
  try { ms.setCameraActive?.(snap.video); } catch {}
  try { ms.metadata = new MediaMetadata({ title: snap.video ? 'Videollamada' : 'Llamada', artist: snap.peer, album: 'Vía' }); } catch {}
}

// ── Web: Document Picture-in-Picture (Chrome/Edge 116+); other browsers float only the video ─────────────────
var webCallPip = null; // var: read by reportCallState, which can run before this line is reached
function canWebCallPip() { return !window.viaDesktop && !window.viaAndroidCore && ('documentPictureInPicture' in window || Boolean(document.pictureInPictureEnabled)); }
async function openWebCallPip() {
  if (!callState.active) return;
  if (!('documentPictureInPicture' in window)) {
    const v = document.getElementById('v2-call-remote-video');
    if (v?.srcObject && !v.hidden && document.pictureInPictureEnabled) { try { await v.requestPictureInPicture(); } catch {} }
    else showToast('Tu navegador sólo puede dejar flotando el video de la llamada.');
    return;
  }
  if (webCallPip && !webCallPip.closed) { webCallPip.focus?.(); return; }
  let win;
  try { win = await window.documentPictureInPicture.requestWindow({ width: 340, height: callState.videoOn ? 420 : 200 }); }
  catch { showToast('No se pudo abrir la ventana flotante.'); return; }
  fillCallPip(win);
}
// Mac/Windows: the floating call is its own small window with no title bar (app/main.js makes it a panel on every
// desktop); the main window hides meanwhile. Same page as the browser's floating window, opened with window.open.
function openDesktopCallPip() {
  if (webCallPip && !webCallPip.closed) return true;
  const video = Boolean(callState.videoOn || callState.remoteStream?.getVideoTracks?.().length);
  const win = window.open('about:blank', 'via-call-pip', `popup,width=340,height=${video ? 470 : 176}`);
  if (!win) return false;
  fillCallPip(win, true);
  return true;
}
// The floating call's avatar ring follows the other side's voice: the call's own receive level (getStats), so
// nothing is attached to the call's audio.
function startCallPipMeter(win) {
  const ava = win.document.getElementById('ava');
  win.__viaMeter = setInterval(async () => {
    const pc = callState.pc;
    if (!pc || !ava) return;
    try {
      let level = 0;
      (await pc.getStats()).forEach((st) => { if (st.type === 'inbound-rtp' && st.kind === 'audio' && typeof st.audioLevel === 'number') level = Math.max(level, st.audioLevel); });
      const l = Math.min(1, level * 4);
      ava.style.boxShadow = `0 0 0 ${(l > 0.06 ? 2 + l * 5 : 0).toFixed(1)}px rgba(213,255,95,.32)`;
    } catch {}
  }, 150);
}
function desktopPipHeight() { return callState.videoOn || callState.remoteStream?.getVideoTracks?.().length ? 470 : 176; }
function fillCallPip(win, desktop = false) {
  webCallPip = win;
  const doc = win.document;
  doc.title = 'Vía · llamada';
  const style = doc.createElement('style');
  style.textContent = `
    :root { color-scheme: dark; font-family: Inter, system-ui, -apple-system, Segoe UI, sans-serif; }
    body { margin: 0; background: #0b0d0e; color: #f2f4ef; display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
    .stage { position: relative; flex: 1; min-height: 0; background: #111; display: grid; place-items: center; }
    .stage video.remote { width: 100%; height: 100%; object-fit: cover; }
    .stage video.local { position: absolute; right: 10px; bottom: 10px; width: 30%; max-width: 110px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25); object-fit: cover; transform: scaleX(-1); }
    .avatar { width: 64px; height: 64px; border-radius: 50%; background: #d5ff5f; color: #0a0f05; display: grid; place-items: center; font-weight: 800; font-size: 26px; }
    .bar { display: flex; align-items: center; gap: 10px; padding: 10px 12px; }
    .who { flex: 1; min-width: 0; }
    .who strong { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .who small { color: #9aa29a; font-size: 12px; font-variant-numeric: tabular-nums; }
    button { width: 44px; height: 44px; border-radius: 50%; border: 0; font: inherit; font-size: 12px; cursor: pointer; color: #f2f4ef; background: rgba(255,255,255,.12); }
    button:focus-visible { outline: 2px solid #d5ff5f; outline-offset: 2px; }
    button.on { background: #f2f4ef; color: #0b0d0e; }
    button.hang { background: #e5484d; }
    svg { width: 20px; height: 20px; vertical-align: middle; }
    .card { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .ava { display: none; }
    .top, .meter, button span { display: none; }
    .id { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; } .actions { display: flex; gap: 10px; }
    /* Mac/Windows floating call, in Vía's own language (the call screen's round controls in a raised pill). */
    body.desktop { background: transparent; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; -webkit-user-select: none; user-select: none; }
    body.desktop .card { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 14px; padding: 16px; border-radius: 18px; -webkit-app-region: drag; overflow: hidden;
      background: radial-gradient(120% 90% at 0% 0%, rgba(213,255,95,.07), transparent 55%), #141716; border: 1px solid rgba(255,255,255,.10); }
    body.desktop .stage { border-radius: 12px; overflow: hidden; background: #090b0c; flex: 1; min-height: 0; }
    body.desktop.voice .stage { display: none; }
    body.desktop .bar { display: flex; flex-direction: column; gap: 14px; padding: 0; }
    body.desktop .id { display: flex; align-items: center; gap: 12px; }
    body.desktop .ava { display: grid; place-items: center; flex: none; width: 46px; height: 46px; border-radius: 50%; background: #d5ff5f; color: #0b1208; font-weight: 700; font-size: 18px;
      box-shadow: 0 0 0 0 rgba(213,255,95,.35); transition: box-shadow .12s ease; }
    body.desktop .who strong { font-size: 15px; font-weight: 650; color: #f3f5f4; letter-spacing: -.01em; }
    body.desktop .who small { display: block; margin-top: 3px; font-size: 12px; color: #9aa49e; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    body.desktop .who small::before { content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #d5ff5f; margin-right: 6px; vertical-align: 1px; }
    body.desktop .top .brand { display: none; }
    body.desktop .actions { align-self: center; display: inline-flex; gap: 14px; padding: 8px 16px 7px; border-radius: 26px; background: rgba(28,31,30,.82); border: 1px solid rgba(255,255,255,.16); -webkit-app-region: no-drag; }
    body.desktop button { -webkit-app-region: no-drag; width: auto; height: auto; background: none; border: 0; padding: 0; color: #9aa49e; cursor: default; display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 50px; font: inherit; font-size: 10.5px; font-weight: 600; }
    body.desktop button svg { box-sizing: border-box; width: 42px; height: 42px; padding: 12px; border-radius: 50%; background: #141716; border: 1px solid rgba(255,255,255,.09); color: #f3f5f4; transition: transform .14s ease, background .14s ease; }
    body.desktop button span { display: block; line-height: 1; }
    body.desktop button:hover svg { background: rgba(38,42,40,.95); transform: translateY(-1px); }
    body.desktop button:focus-visible { outline: none; } body.desktop button:focus-visible svg { outline: 2px solid #d5ff5f; outline-offset: 2px; }
    body.desktop button.on svg { background: rgba(239,68,68,.14); border-color: rgba(239,68,68,.45); color: #ef4444; }
    body.desktop button.hang svg { background: #dc2626; border-color: #dc2626; color: #fff; }
    body.desktop button.hang:hover svg { background: #ef4444; }
    body.desktop:not(.voice) .ava { width: 36px; height: 36px; font-size: 15px; }
    body.desktop .stage video.local { right: 8px; bottom: 8px; width: 28%; border-radius: 8px; }`;
  doc.head.appendChild(style);
  const icon = { mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 10V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3"/></svg>',
    cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg>',
    camOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M16 16H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2M10 6h4a2 2 0 0 1 2 2v2l6-3v10l-2-1"/></svg>',
    hang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 15c5-4 13-4 18 0l-2 3-4-1v-3a10 10 0 0 0-6 0v3l-4 1z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 3h6v6M21 3l-8 8M10 5H5v14h14v-5"/></svg>' };
  doc.body.innerHTML = `<div class="card"><span id="kind" hidden></span>
    <div class="stage" id="stage"></div>
    <div class="bar"><div class="id"><div class="ava" id="ava" aria-hidden="true"></div><div class="who"><strong id="peer"></strong><small id="timer"></small></div>
</div>
      <div class="actions"><button type="button" id="mute" aria-label="Silenciar micrófono" title="Silenciar micrófono"></button>
      <button type="button" id="cam" aria-label="Cámara" title="Cámara"></button>
      <button type="button" id="back" aria-label="Volver a Vía" title="Volver a Vía">${icon.back}<span>Abrir</span></button>
      <button type="button" id="hang" class="hang" aria-label="Colgar" title="Colgar">${icon.hang}<span>Colgar</span></button></div></div></div>`;
  doc.getElementById('mute').addEventListener('click', () => callCommand('mute'));
  doc.getElementById('cam').addEventListener('click', () => callCommand('video'));
  doc.getElementById('hang').addEventListener('click', () => callCommand('hangup'));
  if (desktop) doc.body.classList.add('desktop');
  doc.getElementById('back').addEventListener('click', () => { if (desktop) callCommand('show'); else { window.focus(); closeWebCallPip(); } });
  win.addEventListener('pagehide', () => {
    clearInterval(win.__viaTimer);
    clearInterval(win.__viaMeter);
    if (webCallPip !== win) return;
    webCallPip = null;
    // Closed from outside (the system) while the call goes on: bring the call back to the main window.
    if (desktop && callState.active) setCallFloating(false);
  });
  win.__viaIcons = icon;
  win.__viaTimer = setInterval(() => syncWebCallPip(callSnapshot(), true), 1000);
  if (desktop) startCallPipMeter(win);
  syncWebCallPip(callSnapshot(), true);
}
function closeWebCallPip() { try { webCallPip?.close(); } catch {} webCallPip = null; }
function syncWebCallPip(snap, force = false) {
  const win = webCallPip;
  if (!win || win.closed) return;
  if (!snap.active) { closeWebCallPip(); return; }
  const doc = win.document;
  const t = snap.connectedAt ? Math.floor((Date.now() - snap.connectedAt) / 1000) : -1;
  doc.getElementById('peer').textContent = snap.peer;
  doc.getElementById('kind').textContent = snap.video ? 'Videollamada en curso' : 'Llamada de voz en curso';
  doc.getElementById('ava').textContent = (Array.from(String(snap.peer || '').trim())[0] || 'V').toUpperCase();
  doc.getElementById('timer').textContent = t < 0 ? 'Conectando…' : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${snap.muted ? ' · micrófono apagado' : ''}`;
  const mute = doc.getElementById('mute');
  mute.innerHTML = (snap.muted ? win.__viaIcons.micOff : win.__viaIcons.mic) + `<span>${snap.muted ? 'Activar' : 'Silenciar'}</span>`;
  mute.classList.toggle('on', snap.muted);
  const cam = doc.getElementById('cam');
  cam.innerHTML = (snap.video ? win.__viaIcons.cam : win.__viaIcons.camOff) + `<span>${snap.video ? 'Cámara' : 'Sin cámara'}</span>`;
  cam.classList.toggle('on', !snap.video);
  cam.setAttribute('aria-label', snap.video ? 'Apagar cámara' : 'Encender cámara');
  mute.setAttribute('aria-label', snap.muted ? 'Activar micrófono' : 'Silenciar micrófono');
  if (!force && doc.getElementById('stage').dataset.video === String(snap.video)) return;
  const stage = doc.getElementById('stage');
  stage.dataset.video = String(snap.video);
  const remote = document.getElementById('v2-call-remote-video')?.srcObject || null;
  const local = document.getElementById('v2-call-local-video')?.srcObject || null;
  const want = remote && snap.video ? 'video' : 'avatar';
  const resize = doc.body.classList.contains('desktop') && doc.body.classList.contains('voice') !== (want !== 'video');
  doc.body.classList.toggle('voice', want !== 'video');
  if (resize) void window.viaDesktop?.setCallPipMode?.({ enabled: true, detached: true, height: want === 'video' ? 470 : 176 });
  if (stage.dataset.kind === want && stage.dataset.src === String(remote?.id || '')) return;
  stage.dataset.kind = want; stage.dataset.src = String(remote?.id || '');
  stage.innerHTML = '';
  if (want === 'video') {
    const rv = doc.createElement('video'); rv.className = 'remote'; rv.autoplay = true; rv.playsInline = true; rv.muted = true; rv.srcObject = remote; stage.appendChild(rv);
    if (local) { const lv = doc.createElement('video'); lv.className = 'local'; lv.autoplay = true; lv.playsInline = true; lv.muted = true; lv.srcObject = local; stage.appendChild(lv); }
  } else {
    const av = doc.createElement('div'); av.className = 'avatar'; av.textContent = (snap.peer.trim()[0] || 'V').toUpperCase(); stage.appendChild(av);
  }
}

function syncCallBarUi() {
  const stage = document.getElementById('v2-call-stage');
  const dlg = document.getElementById('v2-call-dialog');
  const hasFullStageVideo = Boolean((callState.videoOn && callState.swapped) || callState.screenStream);
  if (stage) {
    stage.classList.toggle('is-ringing', callState.phase === 'ringing');
    stage.classList.toggle('is-swapped', Boolean(callState.swapped && callState.videoOn));
    stage.classList.toggle('is-unmirrored', !callState.mirrored);
    stage.classList.toggle('has-screen', Boolean(callState.screenStream));
    stage.classList.toggle('has-live-video', hasFullStageVideo);
  }
  const pip = document.getElementById('v2-call-pip');
  if (pip && callState.swapped) {
    pip.style.left = ''; pip.style.top = ''; pip.style.right = ''; pip.style.bottom = ''; pip.style.width = '';
  }
  const miniBar = document.getElementById('v2-call-mini-bar');
  if (miniBar) {
    miniBar.hidden = !(callState.active && callState.minimized);
    const mp = document.getElementById('v2-call-mini-peer');
    if (mp && callState.peerName) mp.textContent = callState.peerName;
  }
  document.querySelectorAll('[data-v2-action="start-call"]').forEach(b => b.classList.toggle('is-call-live', Boolean(callState.active && !callState.videoOn)));
  document.querySelectorAll('[data-v2-action="start-video-call"]').forEach(b => b.classList.toggle('is-call-live', Boolean(callState.active && callState.videoOn)));
  document.body.classList.toggle('has-call-half', Boolean(callState.active && !callState.minimized && dlg?.open && !dlg.classList.contains('is-fullscreen')));
  const muteBtn = document.getElementById('v2-call-mute-btn');
  const muteLbl = document.getElementById('v2-call-mute-lbl');
  if (muteBtn) {
    muteBtn.classList.toggle('is-off', callState.muted);
    muteBtn.innerHTML = callState.muted ? ICONS.micOff : ICONS.mic;
  }
  if (muteLbl) muteLbl.textContent = callState.muted ? 'Silenciado' : 'Mic';

  const camBtn = document.getElementById('v2-call-cam-btn');
  const camLbl = document.getElementById('v2-call-cam-lbl');
  if (camBtn) {
    camBtn.classList.toggle('is-on', callState.videoOn);
    camBtn.classList.toggle('is-off', !callState.videoOn);
    camBtn.innerHTML = callState.videoOn ? ICONS.videoCall : ICONS.videoCallOff;
  }
  if (camLbl) camLbl.textContent = callState.videoOn ? 'Video' : 'Sin video';

  const swapBtn = document.getElementById('v2-call-flip-btn');
  if (swapBtn) {
    swapBtn.classList.toggle('is-on', Boolean(callState.swapped && callState.videoOn));
    swapBtn.disabled = !callState.videoOn;
    swapBtn.style.opacity = callState.videoOn ? '1' : '0.42';
  }

  const scrBtn = document.getElementById('v2-call-screen-btn');
  const scrLbl = document.getElementById('v2-call-screen-lbl');
  const scrCtrl = scrBtn?.closest?.('.v2-call-ctrl');
  const isAndroidCallHost = Boolean(window.ViaAndroidApp) || /Android/i.test(navigator.userAgent || '');
  if (scrCtrl) scrCtrl.hidden = isAndroidCallHost;
  const sharing = Boolean(callState.screenStream);
  if (scrBtn) {
    scrBtn.classList.toggle('is-on', sharing);
    scrBtn.innerHTML = ICONS.screenShare;
  }
  if (scrLbl) scrLbl.textContent = sharing ? 'Detener' : 'Pantalla';
  reportCallState();
}

function enterConnectedCallState() {
  if (!callState.active || callState.phase === 'connected') return;
  clearTimeout(callState.connectTimeout);
  clearTimeout(callState.ringTimeout);
  clearInterval(callState.reRingInterval);
  callState.connectTimeout = null;
  callState.ringTimeout = null;
  callState.reRingInterval = null;
  stopCallRingtone();
  callState.phase = 'connected';
  callState.wasConnected = true;
  callState.connectedAt = Date.now();
  try { window.ViaAndroidApp?.setCallActive?.(true, callState.peerName || 'Contacto Vía', Boolean(callState.videoOn)); } catch {}
  syncCallBarUi();
  triggerHaptic(18);
  const timerTxt2 = document.getElementById('v2-call-timer-text');
  if (timerTxt2) timerTxt2.textContent = '00:00';
  const mel0 = document.getElementById('v2-call-mini-timer');
  if (mel0) mel0.textContent = '00:00';
  if (callState.stream) {
    document.getElementById('v2-call-state').textContent = callState.videoOn ? 'Videollamada P2P activa · E2EE' : 'Llamada de voz P2P activa · E2EE';
  } else {
    document.getElementById('v2-call-state').textContent = 'Conectado · Modo prueba (habilitá micrófono/cámara)';
  }
  clearInterval(callState.timer);
  callState.timer = setInterval(() => {
    callState.seconds += 1;
    const mm = String(Math.floor(callState.seconds / 60)).padStart(2, '0');
    const ss = String(callState.seconds % 60).padStart(2, '0');
    const el = document.getElementById('v2-call-timer-text');
    if (el) el.textContent = `${mm}:${ss}`;
    const mel = document.getElementById('v2-call-mini-timer');
    if (mel) mel.textContent = `${mm}:${ss}`;
  }, 1000);
}

function stopCallSession() {
  clearTimeout(callState.lostTimer);
  callState.connectedAt = 0;
  setTimeout(reportCallState, 0); // after the session is torn down: tells the OS surfaces the call ended
  // Agendar is offered only for a verified @nick that is not a contact yet.
  const shouldPromptSave = Boolean(
    callState.wasConnected &&
    callState.unscheduled &&
    callState.caller?.verified &&
    !isKnownContact(callState.caller)
  );
  const callerToSave = callState.caller;
  stopCallRingtone();
  document.body.classList.remove('is-call-pip', 'is-call-pip-desktop');
  document.getElementById('v2-call-dialog')?.classList.remove('is-call-pip');
  void window.viaDesktop?.setCallPipMode?.(false);
  clearInterval(callState.timer);
  clearInterval(callState.reRingInterval);
  clearTimeout(callState.ringTimeout);
  clearTimeout(callState.connectTimeout);
  callState.timer = null;
  callState.reRingInterval = null;
  callState.ringTimeout = null;
  callState.connectTimeout = null;
  callState.stream?.getTracks?.().forEach(tr => tr.stop());
  callState.screenStream?.getTracks?.().forEach(tr => tr.stop());
  if (callState.pc) { try { callState.pc.close(); } catch {} callState.pc = null; }
  callState.pendingIce = [];
  callState.remoteStream = null;
  callState.stream = null;
  callState.screenStream = null;
  callState.active = false;
  callState.minimized = false;
  callState.callId = '';
  callState.isCaller = false;
  callState.peerName = '';
  callState.phase = 'idle';
  callState.wasConnected = false;
  callState.unscheduled = false;
  callState.caller = null;
  const callUnBadge = document.getElementById('v2-call-unscheduled');
  if (callUnBadge) callUnBadge.hidden = true;
  try { window.ViaAndroidApp?.setOutgoingCallId?.(''); } catch {}
  try { window.ViaAndroidApp?.setCallActive?.(false, '', false); } catch {}
  callState.muted = false;
  callState.videoOn = false;
  callState.swapped = false;
  callState.mirrored = true;
  callState.facingMode = 'user';
  callState.seconds = 0;
  attachLocalCallVideo(null);
  const rv = document.getElementById('v2-call-remote-video');
  if (rv) { rv.srcObject = null; rv.hidden = true; }
  const ra = document.getElementById('v2-call-remote-audio');
  if (ra) { ra.srcObject = null; }
  syncCallBarUi();
  if (shouldPromptSave) {
    setTimeout(() => showSaveContactPrompt(callerToSave), 260);
  }
}

// Android rings natively before this screen is up (CallService): it reads "solo contactos" from its own preferences.
function mirrorCallsContactsOnly() {
  if (!window.viaAndroidCore || !window.ViaCoreApi?.callCoreAction) return;
  window.ViaCoreApi.callCoreAction('preferences.calls-contacts-only', { enabled: appState.callsFromTrustedOnly === true }, { noRetry: true }).catch(() => {});
}

// The ring goes to this account's room (getSignalRoom), so the callee is my own @nick. If signing fails or takes too
// long, the ring goes out unsigned, as older versions sent it.
async function signCallRing(callId, withVideo) {
  const calleeNick = myCallNick();
  if (!calleeNick || !window.ViaCoreApi?.callCoreAction) return null;
  try {
    const r = await Promise.race([
      window.ViaCoreApi.callCoreAction('call.ring.sign', { callId, calleeNick, withVideo: Boolean(withVideo) }, { noRetry: true }),
      new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    if (r?.v !== 1 || !r.nick || !r.key || !r.sig) return null;
    return { v: 1, nick: r.nick, ...(r.account ? { account: r.account } : {}), key: r.key, alg: r.alg, ts: r.ts, sig: r.sig };
  } catch {
    return null;
  }
}

async function startPeerCall(withVideo = false, isAnswering = false, opts = {}) {
  const peer = appState.peers.find(p => p.id === appState.activePeerId);
  const peerLabel = isAnswering ? (opts.callerName || callState.incoming?.callerName || peer?.name || 'Contacto Vía') : (peer?.name || 'Contacto Vía');
  if (!peer && !isAnswering) return;
  // If a call is already active, clicking the glowing header call/video icon restores it instead of restarting
  if (callState.active) {
    callState.minimized = false;
    const dlg = document.getElementById('v2-call-dialog');
    if (dlg && !dlg.open) dlg.show();
    syncCallBarUi();
    return;
  }
  stopCallSession();
  const callId = isAnswering ? (opts.callId || `call_${Date.now()}`) : `call_${Date.now()}`;
  callState.callId = callId;
  callState.isCaller = !isAnswering;
  callState.peerName = peerLabel;
  callState.wasConnected = false;
  callState.caller = isAnswering ? (opts.caller || null) : null;
  callState.unscheduled = Boolean(isAnswering && (opts.unscheduled ?? !isKnownContact(callState.caller)));
  const callUnBadge = document.getElementById('v2-call-unscheduled');
  if (callUnBadge) {
    callUnBadge.textContent = callState.caller?.verified ? 'verificado' : 'sin verificar';
    callUnBadge.hidden = !callState.unscheduled;
  }
  if (!isAnswering) {
    try { window.ViaAndroidApp?.setOutgoingCallId?.(callId); } catch {}
    if (!window.ViaAndroidApp && !window.viaDesktop && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }
  document.getElementById('v2-call-peer-name').textContent = peerLabel;
  const callPeerObj = peer || appState.peers.find(p => p.id === appState.activePeerId);
  applyAvatarToEl(document.getElementById('v2-call-avatar'), peerLabel, getPeerAvatarUrl(callPeerObj), Boolean(callPeerObj?.isAgent));
  document.getElementById('v2-call-state').textContent = isAnswering ? 'Conectando llamada cifrada E2EE…' : 'Conectando…';
  const timerTxt = document.getElementById('v2-call-timer-text');
  if (timerTxt) timerTxt.textContent = 'Conectando…';
  callState.active = true;
  callState.phase = 'connecting';
  callState.muted = false;
  callState.videoOn = false;
  callState.swapped = false;
  callState.mirrored = true;
  callState.facingMode = 'user';
  callState.seconds = 0;
  syncCallBarUi();
  triggerHaptic([24, 90, 24]);
  const callDlg = document.getElementById('v2-call-dialog');
  if (callDlg && !callDlg.open) callDlg.show();
  syncCallBarUi();

  if (!isAnswering) {
    // callerName, withVideo and callId stay for older screens; auth is this device's signature over who calls whom.
    const ringPayload = { type: 'ring', callerName: getLocalDeviceLabel(), withVideo, callId };
    const auth = await signCallRing(callId, withVideo);
    if (auth) ringPayload.auth = auth;
    if (!callState.active || callState.callId !== callId) return;
    sendCallSignal(ringPayload);
    clearInterval(callState.reRingInterval);
    callState.reRingInterval = setInterval(() => {
      if (!callState.active || callState.phase === 'connected') {
        clearInterval(callState.reRingInterval);
        callState.reRingInterval = null;
        return;
      }
      sendCallSignal(ringPayload);
    }, 2500);
  }

  let stream = null;
  try {
    if (withVideo) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
  } catch {
    stream = null;
  }

  if (!callState.active) {
    stream?.getTracks?.().forEach(tr => tr.stop());
    return;
  }

  callState.stream = stream;
  const vTrack = stream?.getVideoTracks?.().find(tr => tr.readyState === 'live') || null;
  callState.videoOn = Boolean(vTrack);
  attachLocalCallVideo(vTrack);
  syncCallBarUi();

  if (isAnswering) {
    enterConnectedCallState();
    ensureRtcPeerConnection(callId);
    sendCallSignal({ type: 'answer', callId });
    return;
  }

  // Phase 1: Conectando... (0.9s) -> Phase 2: Llamando... (sonar + ringback tone, waits for remote answer up to 35s)
  callState.connectTimeout = setTimeout(() => {
    if (!callState.active || callState.phase === 'connected') return;
    callState.phase = 'ringing';
    syncCallBarUi();
    document.getElementById('v2-call-state').textContent = withVideo ? 'Llamando por video…' : 'Llamando…';
    const tt = document.getElementById('v2-call-timer-text');
    if (tt) tt.textContent = 'Sonando…';
    startCallRingtone('outgoing');

    callState.ringTimeout = setTimeout(() => {
      if (!callState.active || callState.phase === 'connected') return;
      sendCallSignal({ type: 'cancel', callId: callState.callId });
      logCallEnd('other', callState.callId);
      stopCallSession();
      closeDialog('v2-call-dialog');
      showToast('No contestó');
    }, CALL_RING_OUT_MS);
  }, 900);
}

// Never kill an active call on Escape/close — minimize it instead; only explicit Hangup ends the call
document.getElementById('v2-call-dialog')?.addEventListener('cancel', (ev) => {
  if (callState.active) {
    ev.preventDefault();
    callState.minimized = true;
    document.getElementById('v2-call-dialog')?.close();
    syncCallBarUi();
  }
});

function flipCallCamera() {
  if (!callState.videoOn) return;
  callState.mirrored = !callState.mirrored;
  callState.facingMode = callState.facingMode === 'user' ? 'environment' : 'user';
  syncCallBarUi();
  triggerHaptic(14);
  showToast('Cámara invertida');
  navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: { exact: callState.facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } } }).then(vs => {
    const vt = vs.getVideoTracks()[0];
    if (!vt) return;
    if (callState.stream) {
      callState.stream.getVideoTracks().forEach(old => { old.stop(); callState.stream.removeTrack(old); });
      callState.stream.addTrack(vt);
    } else {
      callState.stream = vs;
    }
    attachLocalCallVideo(vt);
  }).catch(() => {});
}

// Swipe on pinned banner cycles through pinned messages (bottom segment = newest)
const pinSwipe = { active: false, x: 0, y: 0, el: null };
document.addEventListener('pointerdown', (ev) => {
  const bar = ev.target?.closest?.('#v2-pinned-bar');
  if (!bar || ev.target.closest('button')) return;
  pinSwipe.active = true;
  pinSwipe.x = ev.clientX;
  pinSwipe.y = ev.clientY;
  pinSwipe.el = bar;
});
document.addEventListener('pointerup', (ev) => {
  if (!pinSwipe.active) return;
  const bar = pinSwipe.el;
  pinSwipe.active = false;
  pinSwipe.el = null;
  const dx = ev.clientX - pinSwipe.x;
  const dy = ev.clientY - pinSwipe.y;
  const isHoriz = Math.abs(dx) >= 24 && Math.abs(dx) >= Math.abs(dy);
  const isVert = Math.abs(dy) >= 18 && Math.abs(dy) > Math.abs(dx);
  if (!isHoriz && !isVert) return;
  const peer = appState.peers.find(p => p.id === appState.activePeerId);
  const total = peer?.pinnedIds?.length || 0;
  if (total <= 1) return;
  const dir = isVert ? (dy < 0 ? 1 : -1) : (dx < 0 ? 1 : -1);
  const cur = typeof peer.pinnedActiveIdx === 'number' ? peer.pinnedActiveIdx : total - 1;
  peer.pinnedActiveIdx = (cur + dir + total) % total;
  if (bar) bar.dataset.v2Swiped = '1';
  triggerHaptic(10);
  renderMessages();
});

// Pure tap, drag-to-move, corner-resize & double-tap-flip controls on call PiP video
const pipGesture = { mode: 'none', x: 0, y: 0, startL: 0, startT: 0, startW: 136, moved: false, lastTap: 0, tapTimer: null };
document.addEventListener('pointerdown', (ev) => {
  if (!callState.active || !callState.videoOn) return;
  const resizeHandle = ev.target?.closest?.('#v2-pip-resize');
  const pip = ev.target?.closest?.('#v2-call-pip');
  const ctr = ev.target?.closest?.('#v2-call-center');
  if (!pip && !ctr) return;
  pipGesture.x = ev.clientX;
  pipGesture.y = ev.clientY;
  pipGesture.moved = false;
  if (resizeHandle && pip && !callState.swapped) {
    ev.preventDefault();
    pipGesture.mode = 'resize';
    pipGesture.startW = pip.getBoundingClientRect().width || 136;
    pip.classList.add('is-dragging');
  } else if (pip && !callState.swapped) {
    const stage = document.getElementById('v2-call-stage');
    const sr = stage.getBoundingClientRect();
    const pr = pip.getBoundingClientRect();
    pipGesture.mode = 'drag';
    pipGesture.startL = pr.left - sr.left;
    pipGesture.startT = pr.top - sr.top;
  } else {
    pipGesture.mode = 'tap';
  }
});
document.addEventListener('pointermove', (ev) => {
  if (pipGesture.mode !== 'drag' && pipGesture.mode !== 'resize') return;
  const pip = document.getElementById('v2-call-pip');
  const stage = document.getElementById('v2-call-stage');
  if (!pip || !stage || callState.swapped) return;
  const dx = ev.clientX - pipGesture.x;
  const dy = ev.clientY - pipGesture.y;
  if (Math.hypot(dx, dy) > 6) pipGesture.moved = true;
  if (!pipGesture.moved) return;
  const sr = stage.getBoundingClientRect();
  if (pipGesture.mode === 'resize') {
    const nextW = Math.max(96, Math.min(Math.min(280, sr.width - 32), pipGesture.startW - dx));
    pip.style.width = `${Math.round(nextW)}px`;
  } else if (pipGesture.mode === 'drag') {
    pip.classList.add('is-dragging');
    const pw = pip.offsetWidth || 136;
    const ph = pip.offsetHeight || 180;
    const nl = Math.max(10, Math.min(sr.width - pw - 10, pipGesture.startL + dx));
    const nt = Math.max(54, Math.min(sr.height - ph - 96, pipGesture.startT + dy));
    pip.style.left = `${Math.round(nl)}px`;
    pip.style.top = `${Math.round(nt)}px`;
    pip.style.right = 'auto';
    pip.style.bottom = 'auto';
  }
});
document.addEventListener('pointerup', (ev) => {
  const mode = pipGesture.mode;
  const wasMoved = pipGesture.moved;
  pipGesture.mode = 'none';
  document.getElementById('v2-call-pip')?.classList.remove('is-dragging');
  if (mode === 'none' || wasMoved) return;
  const pip = ev.target?.closest?.('#v2-call-pip');
  const ctr = ev.target?.closest?.('#v2-call-center');
  if ((!pip && !ctr) || !callState.active || !callState.videoOn) return;
  const now = Date.now();
  if (pip && now - pipGesture.lastTap < 280) {
    clearTimeout(pipGesture.tapTimer);
    pipGesture.lastTap = 0;
    flipCallCamera();
    return;
  }
  pipGesture.lastTap = now;
  const canSwap = (pip && !callState.swapped) || (ctr && callState.swapped);
  if (canSwap) {
    clearTimeout(pipGesture.tapTimer);
    pipGesture.tapTimer = setTimeout(() => {
      callState.swapped = !callState.swapped;
      syncCallBarUi();
      triggerHaptic(12);
    }, 220);
  }
});

function triggerHaptic(pattern = 14) {
  try { navigator.vibrate?.(pattern); } catch {}
}

function startVoiceDictation() {
  triggerHaptic(14);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    voiceState.tab = 'record';
    voiceState.mode = 'idle';
    renderVoiceBar();
    showToast('Dictado no disponible en este navegador · Usá Nota de voz');
    return;
  }
  stopVoiceTracksOnly();
  const rec = new SR();
  rec.lang = 'es-AR';
  rec.continuous = true;
  rec.interimResults = true;
  const inp = document.querySelector('#v2-compose-input');
  const baseText = inp ? inp.value : '';
  rec.onresult = (ev) => {
    let transcript = '';
    for (let i = 0; i < ev.results.length; i++) transcript += ev.results[i][0].transcript;
    if (inp) {
      inp.value = (baseText ? `${baseText.trim()} ` : '') + transcript;
      autoGrowCompose(inp);
    }
  };
  rec.onerror = () => {
    voiceState.mode = 'idle';
    renderVoiceBar();
    showToast('Habilitá el micrófono o probá Nota de voz');
  };
  rec.onend = () => {
    if (voiceState.mode === 'dictating') {
      voiceState.mode = 'idle';
      renderVoiceBar();
    }
  };
  voiceState.recognition = rec;
  voiceState.tab = 'dictate';
  voiceState.mode = 'dictating';
  renderVoiceBar();
  try { rec.start(); } catch { voiceState.mode = 'idle'; renderVoiceBar(); }
}

function startVoiceRecording() {
  triggerHaptic([14, 24, 14]);
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    showToast('Grabación de audio no soportada en este navegador');
    return;
  }
  stopVoiceTracksOnly();
  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    voiceState.stream = stream;
    voiceState.chunks = [];
    const mr = new MediaRecorder(stream);
    mr.ondataavailable = (ev) => { if (ev.data?.size) voiceState.chunks.push(ev.data); };
    voiceState.recorder = mr;
    voiceState.seconds = 0;
    voiceState.tab = 'record';
    voiceState.mode = 'recording';
    mr.start();
    voiceState.timer = setInterval(() => {
      voiceState.seconds += 1;
      const el = document.getElementById('v2-audio-chrono-text');
      if (el) {
        const mm = String(Math.floor(voiceState.seconds / 60)).padStart(2, '0');
        const ss = String(voiceState.seconds % 60).padStart(2, '0');
        el.textContent = `${mm}:${ss}`;
      }
    }, 1000);
    renderVoiceBar();
  }).catch(() => {
    voiceState.mode = 'idle';
    renderVoiceBar();
    showToast('Permiso de micrófono denegado');
  });
}

function stopVoiceTracksOnly() {
  clearInterval(voiceState.timer);
  voiceState.timer = null;
  if (voiceState.recognition) { try { voiceState.recognition.stop(); } catch {} voiceState.recognition = null; }
  if (voiceState.recorder && voiceState.recorder.state !== 'inactive') { try { voiceState.recorder.stop(); } catch {} }
  voiceState.recorder = null;
  voiceState.stream?.getTracks?.().forEach(tr => tr.stop());
  voiceState.stream = null;
  voiceState.chunks = [];
}

function renderVoiceBar() {
  const slot = document.querySelector('#v2-voice-slot');
  const capsule = document.querySelector('.v2-compose-capsule');
  const audioStage = document.getElementById('v2-audio-stage');
  const sendBtn = document.getElementById('v2-send-hybrid-btn');
  if (!slot) return;

  if (!voiceState.open) {
    slot.innerHTML = '';
    capsule?.classList.remove('is-audio-mode');
    if (audioStage) { audioStage.hidden = true; audioStage.innerHTML = ''; }
    if (sendBtn) {
      sendBtn.classList.remove('is-rec-btn', 'is-send-audio-btn');
      sendBtn.removeAttribute('data-v2-voice');
      delete sendBtn.dataset.hybridMode;
    }
    syncHybridSendBtn();
    syncComposerSurfaceState();
    return;
  }

  const mm = String(Math.floor(voiceState.seconds / 60)).padStart(2, '0');
  const ss = String(voiceState.seconds % 60).padStart(2, '0');
  const isDictateTab = voiceState.tab === 'dictate';
  const isRecording = voiceState.mode === 'recording';
  const isPreview = voiceState.mode === 'preview' && Boolean(voiceState.preview);
  const wave = (rec = false) => `<span class="v2-voice-wave ${rec ? 'is-rec' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;

  // 1) Tucked sub-surface behind the composer: reuse outer banner DOM so it NEVER re-pops
  const dictateSubHtml = isDictateTab
    ? `<div class="v2-voice-hero" id="v2-voice-hero">
        <div class="v2-voice-live">
          ${voiceState.mode === 'dictating' ? wave(false) : ''}
          <div class="v2-voice-live-copy">
            <strong>${voiceState.mode === 'dictating' ? 'Escuchando… hablá ahora' : 'Dictado por voz'}</strong>
            <small>${voiceState.mode === 'dictating' ? 'Transcribiendo en vivo en tu mensaje' : 'Tocá el micrófono para dictar en el campo de texto'}</small>
          </div>
        </div>
        <button type="button" class="v2-voice-orb ${voiceState.mode === 'dictating' ? 'is-live' : ''}" data-v2-voice="${voiceState.mode === 'dictating' ? 'stop-dictate' : 'dictate'}" title="${voiceState.mode === 'dictating' ? 'Detener dictado' : 'Hablar ahora'}" aria-label="Dictado por voz">${ICONS.mic}</button>
      </div>`
    : '';

  const existingBanner = slot.querySelector('.v2-voice-banner');
  if (existingBanner && existingBanner.querySelector('#v2-voice-dictate-slot')) {
    existingBanner.querySelectorAll('[data-v2-voice-tab]').forEach(b => b.classList.toggle('is-active', b.dataset.v2VoiceTab === voiceState.tab));
    const dSlot = existingBanner.querySelector('#v2-voice-dictate-slot');
    if (dSlot) dSlot.innerHTML = dictateSubHtml;
  } else {
    slot.innerHTML = `
      <div class="v2-voice-banner" role="dialog" aria-label="Modo de voz">
        <div class="v2-segmented" role="tablist" aria-label="Cambiar modo de voz">
          <button type="button" class="v2-seg-btn ${!isDictateTab ? 'is-active' : ''}" data-v2-voice-tab="record">Nota de audio</button>
          <button type="button" class="v2-seg-btn ${isDictateTab ? 'is-active' : ''}" data-v2-voice-tab="dictate">Dictado a texto</button>
        </div>
        <div id="v2-voice-dictate-slot">${dictateSubHtml}</div>
      </div>`;
  }

  // 2) Morph the front composer capsule itself when in Audio Note mode
  if (!isDictateTab) {
    capsule?.classList.add('is-audio-mode');
    if (audioStage) {
      audioStage.hidden = false;
      if (isPreview) {
        const dur = voiceState.preview.duration || `${mm}:${ss}`;
        audioStage.innerHTML = `
          <div class="v2-audio-preview-row">
            <button type="button" class="v2-audio-trash-btn" data-v2-voice="cancel" title="Descartar nota de voz" aria-label="Descartar nota de voz">${ICONS.trash}</button>
            <div class="v2-audio-preview-pill">
              <button type="button" class="v2-audio-preview-play" id="v2-audio-preview-play" data-v2-voice="preview-toggle" title="${voiceState.previewPlaying ? 'Pausar' : 'Escuchar vista previa'}" aria-label="${voiceState.previewPlaying ? 'Pausar' : 'Escuchar vista previa'}">${voiceState.previewPlaying ? '❚❚' : '▶'}</button>
              <div class="v2-audio-preview-track"><span class="v2-audio-preview-fill" id="v2-audio-preview-fill"></span></div>
              <span class="v2-audio-preview-dur" id="v2-audio-preview-dur">${esc(dur)}</span>
            </div>
          </div>`;
      } else if (isRecording) {
        audioStage.innerHTML = `
          <div class="v2-audio-stage-row">
            <div class="v2-audio-stage-left">
              ${wave(true)}
              <div class="v2-audio-stage-copy">
                <div class="v2-audio-chrono"><span class="v2-audio-rec-dot" aria-hidden="true"></span><span id="v2-audio-chrono-text">${mm}:${ss}</span> ${voiceState.locked ? '<span class="v2-voice-lock-badge">🔒 Manos libres</span>' : '<span class="v2-voice-gesture-hint" id="v2-voice-gesture-hint">↑ Fijar · ← Cancelar</span>'}</div>
                <small id="v2-voice-sub-hint">${voiceState.locked ? 'Grabando · tocá enviar al terminar' : 'Mantené y deslizá ↑ para fijar o ← para cancelar'}</small>
              </div>
            </div>
            <div class="v2-voice-actions">
              ${voiceState.locked ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-voice="stop-to-preview" title="Escuchar vista previa">Vista previa</button>` : ''}
              <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-voice="cancel">Descartar</button>
            </div>
          </div>`;
      } else {
        audioStage.innerHTML = `
          <div class="v2-audio-stage-row">
            <div class="v2-audio-stage-left">
              ${wave(true)}
              <div class="v2-audio-stage-copy">
                <strong>Nota de voz lista</strong>
                <small>Tocá el botón rojo para grabar, o mantenelo y deslizá ↑ / ←</small>
              </div>
            </div>
            <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-voice="cancel">Cancelar</button>
          </div>`;
      }
    }
    if (sendBtn) {
      sendBtn.classList.remove('is-voice-hybrid', 'is-video-note');
      sendBtn.removeAttribute('data-v2-action');
      delete sendBtn.dataset.hybridMode;
      sendBtn.type = 'button';
      if (isPreview) {
        sendBtn.classList.remove('is-rec-btn');
        sendBtn.classList.add('is-send-audio-btn');
        sendBtn.setAttribute('data-v2-voice', 'send-preview');
        sendBtn.innerHTML = ICONS.arrow;
        sendBtn.title = 'Enviar nota de voz';
        sendBtn.setAttribute('aria-label', 'Enviar nota de voz');
      } else if (isRecording) {
        sendBtn.classList.remove('is-rec-btn');
        sendBtn.classList.add('is-send-audio-btn');
        sendBtn.setAttribute('data-v2-voice', 'send-audio');
        sendBtn.innerHTML = ICONS.arrow;
        sendBtn.title = 'Enviar nota de voz';
        sendBtn.setAttribute('aria-label', 'Enviar nota de voz');
      } else {
        sendBtn.classList.remove('is-send-audio-btn');
        sendBtn.classList.add('is-rec-btn');
        sendBtn.setAttribute('data-v2-voice', 'record');
        sendBtn.innerHTML = ICONS.arrow;
        sendBtn.title = 'Grabar nota de voz';
        sendBtn.setAttribute('aria-label', 'Grabar nota de voz');
      }
    }
  } else {
    capsule?.classList.remove('is-audio-mode');
    if (audioStage) { audioStage.hidden = true; audioStage.innerHTML = ''; }
    if (sendBtn) {
      sendBtn.classList.remove('is-rec-btn', 'is-send-audio-btn');
      sendBtn.removeAttribute('data-v2-voice');
      delete sendBtn.dataset.hybridMode;
    }
    syncHybridSendBtn();
  }
  syncComposerSurfaceState();
}

function clearVoicePreviewAudio() {
  if (voiceState.previewAudio) {
    try { voiceState.previewAudio.pause(); } catch {}
    voiceState.previewAudio = null;
  }
  voiceState.previewPlaying = false;
  if (voiceState.preview?.url) {
    try { URL.revokeObjectURL(voiceState.preview.url); } catch {}
  }
  voiceState.preview = null;
}

function sendVoicePreviewNow() {
  if (!voiceState.preview?.url || !appState.activePeerId) {
    stopVoiceSession('cancel');
    return;
  }
  if (voiceState.previewAudio) {
    try { voiceState.previewAudio.pause(); } catch {}
    voiceState.previewAudio = null;
  }
  voiceState.previewPlaying = false;
  const { url, duration } = voiceState.preview;
  voiceState.preview = null;
  const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
  list.push({ id: `aud_${Date.now()}`, dir: 'out', text: '', time: 'Ahora', audio: { url, duration } });
  voiceState.open = false;
  voiceState.mode = 'idle';
  voiceState.locked = false;
  voiceState.seconds = 0;
  renderMessages();
  showToast('Nota de voz enviada');
}

function stopVoiceSession(action = 'cancel') {
  const mode = action === true ? 'send' : (action === false ? 'cancel' : action);
  clearInterval(voiceState.timer);
  voiceState.timer = null;
  if (voiceState.recognition) {
    try { voiceState.recognition.stop(); } catch {}
    voiceState.recognition = null;
  }
  if (voiceState.recorder) {
    const rec = voiceState.recorder;
    voiceState.recorder = null;
    if ((mode === 'send' || mode === 'preview') && rec.state !== 'inactive') {
      const capturedSecs = Math.max(1, voiceState.seconds || 0);
      rec.onstop = () => {
        const blob = new Blob(voiceState.chunks, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const dur = `${Math.floor(capturedSecs / 60)}:${String(capturedSecs % 60).padStart(2, '0')}`;
        voiceState.chunks = [];
        voiceState.stream?.getTracks?.().forEach(tr => tr.stop());
        voiceState.stream = null;
        if (mode === 'preview') {
          clearVoicePreviewAudio();
          voiceState.preview = { url, duration: dur, seconds: capturedSecs };
          voiceState.open = true;
          voiceState.tab = 'record';
          voiceState.mode = 'preview';
          voiceState.locked = false;
          renderVoiceBar();
          return;
        }
        const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
        list.push({ id: `aud_${Date.now()}`, dir: 'out', text: '', time: 'Ahora', audio: { url, duration: dur } });
        voiceState.open = false;
        voiceState.mode = 'idle';
        voiceState.locked = false;
        voiceState.seconds = 0;
        renderMessages();
        showToast('Nota de voz enviada');
      };
      try { rec.stop(); } catch {}
      return;
    }
    try { rec.stop(); } catch {}
  }
  clearVoicePreviewAudio();
  voiceState.stream?.getTracks?.().forEach(tr => tr.stop());
  voiceState.stream = null;
  voiceState.chunks = [];
  voiceState.open = false;
  voiceState.mode = 'idle';
  voiceState.locked = false;
  voiceState.seconds = 0;
  renderVoiceBar();
}

function syncMobileChatChrome() {
  const isNarrow = window.innerWidth <= 820;
  const open = Boolean(isNarrow && appState.tab === 'messages' && appState.activePeerId);
  document.querySelector('#v2-app')?.classList.toggle('is-mobile-chat-open', open);
  // Dynamically undock the side Emoji/GIF/Stickers panel into the tucked composer sub-surface if window narrows
  if (appState.emojiTrayOpen && pickerState.mode === 'dock' && !isWideDesktop()) {
    pickerState.mode = 'drawer';
    renderEmojiPickerPanel();
  } else if (appState.emojiTrayOpen && pickerState.mode === 'drawer' && isWideDesktop()) {
    pickerState.mode = 'dock';
    renderEmojiPickerPanel();
  }
}
window.addEventListener('resize', syncMobileChatChrome);

// Filter the full history before paging. Overlap keeps the visible rows anchored.
const HISTORY_LIMIT = 120;
function historyPage(list, start, focusId) {
  const last = Math.max(0, list.length - HISTORY_LIMIT);
  const target = focusId ? list.findIndex(m => m.id === focusId) : -1;
  const from = Math.max(0, Math.min(last, start ?? (target >= 0 ? target - HISTORY_LIMIT / 2 : last)));
  return { from, last, items: list.slice(from, from + HISTORY_LIMIT) };
}

let chatSearchTimer;
let historyMatches;
function searchChat(query) {
  clearTimeout(chatSearchTimer);
  historyMatches = null;
  const peer = appState.activePeerId;
  const refresh = () => {
    const input = document.querySelector('#v2-chat-search-input');
    const focused = input && input === document.activeElement;
    const pos = input?.selectionStart;
    renderMessages({ preserveScroll: true });
    if (focused) {
      const el = document.querySelector('#v2-chat-search-input');
      el?.focus();
      el?.setSelectionRange(pos, pos);
    }
  };
  chatSearchTimer = setTimeout(async () => {
    if (query.trim() && peer && !window.viaAndroidCore && window.ViaCoreApi?.getOwnerToken?.()) {
      try {
        const result = await window.ViaCoreApi.callCoreAction('history.search', { peer, query }, { noRetry: true });
        if (appState.activePeerId !== peer || appState.chatSearchQuery !== query) return;
        historyMatches = { peer, query, ids: new Set(result.ids) };
      } catch { /* Older clients retain substring search. */ }
    }
    if (appState.tab === 'messages' && appState.activePeerId === peer && appState.chatSearchQuery === query) refresh();
  }, query ? 140 : 0);
}

function renderMessages({ preserveScroll = false, historyStart, focusId } = {}) {
  cachedChatShell = null;
  cachedChatPeerId = '';
  cachedChatMsgSig = '';
  if (typeof feedVideoPlayer?.stop === 'function') feedVideoPlayer.stop({ immediate: true });
  const main = document.querySelector('#v2-main');
  const prevStream = document.querySelector('#v2-stream');
  const activePeer = appState.activePeerId
    ? appState.peers.find(p => p.id === appState.activePeerId)
    : (window.innerWidth > 820 ? appState.peers[0] : null);
  const samePeer = activePeer && prevStream?.dataset.peer === activePeer.id;
  const draft = samePeer && (historyStart != null || focusId || preserveScroll) && document.querySelector('#v2-compose-input');
  if (samePeer) captureFeedScrollAnchor(activePeer.id);
  const savedAnchor = activePeer ? feedScrollAnchorByPeer.get(activePeer.id) : null;
  const shouldRestoreAnchor = Boolean(savedAnchor && !savedAnchor.atBottom && savedAnchor.msgId && (preserveScroll || !prevStream));
  syncMobileChatChrome();
  const rawEntries = activePeer ? (appState.messages[activePeer.id] || []) : [];
  const rawPinnedIds = activePeer ? (Array.isArray(activePeer.pinnedIds) ? activePeer.pinnedIds : (activePeer.pinnedMsgId ? [activePeer.pinnedMsgId] : [])) : [];
  const pinnedList = rawPinnedIds.map(id => rawEntries.find(x => x.id === id)).filter(Boolean);
  if (appState.pinnedFeedOpen && !pinnedList.length) appState.pinnedFeedOpen = false;
  const inPinnedFeed = Boolean(activePeer && appState.pinnedFeedOpen && pinnedList.length);
  const activeRooms = activePeer ? roomsInfoFor(activePeer) : null;
  const activeRoomId = activeRoomFor(activePeer, activeRooms);
  const activeRoomTitle = activeRooms && activeRoomId !== undefined ? window.ViaRoomsUi.title(activeRooms, activeRoomId) : '';
  let roomEntries = window.ViaRoomsUi ? rawEntries.filter(m => window.ViaRoomsUi.inRoom(m, activeRoomId, activeRooms)) : rawEntries;
  // Agent progress notes ("🔧 Dev: corriendo npm test"): only the latest one per agent, and none once it answered.
  if (activeRooms?.kind === 'assistant') {
    roomEntries = roomEntries.filter((m, i) => !(m.card?.type === 'notice' && m.card.icon === '🔧')
      || !roomEntries.slice(i + 1).some(x => x.persona?.id === m.persona?.id));
  }
  const baseEntries = inPinnedFeed ? pinnedList : roomEntries;
  const filteredEntries = appState.chatSearchQuery.trim()
    ? baseEntries.filter(m => (historyMatches?.peer === activePeer?.id && historyMatches?.query === appState.chatSearchQuery && historyMatches.ids.has(m.id))
      || `${m.text || ''} ${m.link?.title || ''} ${m.link?.desc || ''} ${m.file?.name || ''}`.toLowerCase().includes(appState.chatSearchQuery.trim().toLowerCase()))
    : baseEntries;
  const page = historyPage(filteredEntries, historyStart, focusId || (shouldRestoreAnchor && savedAnchor.msgId));
  const entries = page.items;

  const prevContactScroll = document.querySelector('#v2-contact-list')?.scrollTop ?? 0;
  const roomPersona = activeRooms?.kind === 'assistant'
    ? (activeRoomId ? activeRooms.rooms.find(r => r.id === activeRoomId)?.persona : (activeRooms.main.persona || { id: 'asesor', name: activeRooms.main.name, coordinates: true })) || null
    : null;
  const teamView = Boolean(activePeer && activeRooms?.kind === 'assistant' && appState.teamViewFor === activePeer.id);
  const roomWorking = Boolean(roomPersona && (activeRoomId ? activeRooms.rooms.find(r => r.id === activeRoomId)?.working : activeRooms.main.working));
  main.innerHTML = `
    <section class="v2-chat-shell ${activePeer ? 'has-active' : ''}">
      <aside class="v2-contacts-pane ${teamView ? 'is-team' : ''}">
       ${teamView ? window.ViaRoomsUi.teamPaneHtml(activePeer, activeRooms, activeRoomId, esc, { back: ICONS.back, plus: ICONS.plus, sliders: ICONS.sliders }) : `
        <div class="v2-contacts-head">
          <div class="v2-contacts-title-row">
            <h2>${appState.filter === 'spaces' ? 'Canales' : (appState.filter === 'people' ? 'Personas' : 'Chats')}</h2>
            <div class="v2-contacts-icon-bar" role="group" aria-label="Acciones de chats">
              <button type="button" class="v2-icon-sm is-accent" data-v2-group-act="create-menu" title="Nuevo grupo o canal" aria-label="Nuevo grupo o canal">${ICONS.plus}</button>
              <button type="button" class="v2-icon-sm" data-v2-action="open-invite" title="Agregar persona, agente o equipo" aria-label="Agregar persona o agente">${ICONS.userPlus}</button>
              <button type="button" class="v2-icon-sm ${appState.showContactSearch ? 'is-active' : ''}" data-v2-action="toggle-contact-search" title="Buscar chats" aria-label="Buscar chats">${ICONS.search}</button>
            </div>
          </div>
          ${appState.showContactSearch ? `
            <label class="v2-search-field">
              ${ICONS.search}
              <input type="search" id="v2-contact-search" placeholder="Buscar persona, agente o canal…" value="${esc(appState.search)}">
            </label>
          ` : ''}
          <div class="v2-filter-pills" role="tablist" aria-label="Filtrar conversaciones">
            <button type="button" role="tab" aria-selected="${appState.filter === 'all'}" class="v2-pill ${appState.filter === 'all' ? 'is-active' : ''}" data-v2-filter="all">Todos</button>
            <button type="button" role="tab" aria-selected="${appState.filter === 'people'}" class="v2-pill ${appState.filter === 'people' ? 'is-active' : ''}" data-v2-filter="people">Personas</button>
            <button type="button" role="tab" aria-selected="${appState.filter === 'spaces'}" class="v2-pill ${appState.filter === 'spaces' ? 'is-active' : ''}" data-v2-filter="spaces">Canales</button>
          </div>
        </div>

        <div class="v2-contact-list" id="v2-contact-list">
          ${renderContactListHtml(activePeer)}
        </div>`}
      </aside>

      <div class="v2-thread-pane" id="v2-thread-pane">
        ${activePeer ? `
          <div class="v2-thread-drop-overlay" aria-hidden="true">
            <strong>Soltá para enviar a ${esc(activePeer.name)}</strong>
            <small>Imágenes, capturas, videos o archivos · E2EE directo</small>
          </div>
          <header class="v2-thread-head">
            <div class="v2-thread-peer ${!inPinnedFeed ? 'is-clickable' : ''}" ${!inPinnedFeed ? 'data-v2-action="open-chat-settings" role="button" tabindex="0" title="Abrir información y ajustes"' : ''}>
              ${inPinnedFeed
                ? `<button type="button" class="v2-btn-icon" data-v2-action="close-pinned-feed" title="Volver al chat" aria-label="Volver al chat">${ICONS.back}</button>`
                : `<button type="button" class="v2-btn-icon v2-back-btn-desktop-hide" data-v2-action="clear-peer" aria-label="Volver">${ICONS.back}</button>`}
              ${!inPinnedFeed && roomPersona
                ? `<span class="v2-thread-agent-av">${window.ViaRoomsUi.personaAvatar(roomPersona, esc)}</span>`
                : `<div class="v2-avatar ${activePeer.isAgent ? 'is-agent' : ''} ${getPeerAvatarUrl(activePeer) ? 'has-photo' : ''}">${avatarInnerHtml(activePeer.name, getPeerAvatarUrl(activePeer), activePeer.isAgent)}</div>`}
              <div>
                <div class="v2-thread-title-row">
                  <strong>${inPinnedFeed ? `${pinnedList.length} ${pinnedList.length === 1 ? 'mensaje fijado' : 'mensajes fijados'}` : esc(roomPersona ? roomPersona.name : activePeer.name)}</strong>
                  ${!inPinnedFeed && activeRoomTitle && !roomPersona ? `<span class="v2-room-crumb" aria-label="Sala">› ${esc(activeRoomTitle)}</span>` : ''}
                  ${!inPinnedFeed && activePeer.isOfficial ? `<span class="v2-official-badge" title="Canal oficial de Vía" aria-label="Canal oficial">✓</span>` : ''}
                </div>
                <small>${inPinnedFeed ? esc(activePeer.name) : (roomPersona ? esc(activePeer.name) : esc(activePeer.handle || activePeer.subtitle))}</small>
              </div>
            </div>
            <div class="v2-thread-actions">
              ${!inPinnedFeed && roomWorking ? `<button type="button" class="v2-agent-stop" data-v2-crew-stop="${esc(activeRoomId ? `/detener @${roomPersona.id}` : '/detener')}" data-v2-crew-peer="${esc(activePeer.id)}" data-v2-room="${esc(activeRoomId || '')}" title="Frenar lo que está haciendo ${esc(roomPersona.name)}" aria-label="Detener a ${esc(roomPersona.name)}"><span class="v2-agent-stop-dot" aria-hidden="true"></span>Trabajando · Detener</button>` : ''}
              ${!inPinnedFeed && activePeer.kind === 'person' ? `
                <button type="button" class="v2-icon-sm" data-v2-action="start-call" title="Llamar (mantené apretado para videollamada)" aria-label="Llamar (mantené para videollamada)">${ICONS.phone}</button>
                <button type="button" class="v2-icon-sm v2-mobile-hide" data-v2-action="start-video-call" title="Videollamada P2P (E2EE)" aria-label="Videollamada">${ICONS.videoCall}</button>
              ` : ''}
              <button type="button" class="v2-icon-sm v2-mobile-hide ${appState.showChatSearch ? 'is-active' : ''}" data-v2-action="toggle-chat-search" title="Buscar en esta conversación" aria-label="Buscar en conversación">${ICONS.search}</button>
              ${!inPinnedFeed && activeRooms?.kind === 'assistant' && !teamView ? `<button type="button" class="v2-icon-sm" data-v2-action="open-crew-panel" title="Equipo y actividad" aria-label="Equipo y actividad">${ICONS.sliders}</button>` : ''}
              ${!inPinnedFeed ? `<button type="button" class="v2-icon-sm" data-v2-action="open-chat-settings" title="Más opciones" aria-label="Más opciones">${ICONS.more}</button>` : ''}
            </div>
          </header>
          ${!inPinnedFeed && activePeer.isAgent && activePeer.isDemoAgent ? `
            <div class="v2-agent-trust-bar">
              <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="provision-agent-channel">Activar canal real</button>
            </div>
          ` : ''}
          ${!inPinnedFeed && activePeer.kind === 'space' && (activePeer.discussionGroupId || (appState.labs === true && Array.isArray(activePeer.hooks) && activePeer.hooks.some(h => h.enabled))) ? (() => {
            const discPeer = activePeer.discussionGroupId ? appState.peers.find(p => p.id === activePeer.discussionGroupId) : null;
            const enabledHooks = appState.labs === true ? (activePeer.hooks || []).filter(h => h.enabled) : [];
            return `
              <div class="v2-ch-action-bar">
                <span class="v2-ch-mode-pill">${activePeer.broadcastMode !== false ? 'Difusión · Viewers' : 'Conversación'}</span>
                ${discPeer ? `<button type="button" class="v2-ch-pill-btn" data-v2-jump-peer="${esc(discPeer.id)}" title="Abrir grupo de comentarios">💬 ${esc(discPeer.name)}</button>` : ''}
                ${enabledHooks.map(h => `<button type="button" class="v2-ch-pill-btn is-hook" data-v2-trigger-hook="${esc(h.id)}" title="${esc(h.webhookUrl ? `Webhook: ${h.webhookUrl}` : 'Acción programable del canal')}">${esc(h.triggerEmoji || (h.kind === 'donation' ? '🎁' : h.kind === 'stream_alert' ? '📺' : h.kind === 'paid_subscription' ? '⭐' : '⚡'))} ${esc(h.label)}${h.amountHint ? ` · ${esc(h.amountHint)}` : ''}</button>`).join('')}
              </div>`;
          })() : ''}
          ${appState.showChatSearch ? `
            <div class="v2-inchat-search">
              ${ICONS.search}
              <input type="search" id="v2-chat-search-input" placeholder="Buscar mensajes o enlaces en ${esc(activePeer.name)}…" value="${esc(appState.chatSearchQuery)}">
              <button type="button" class="v2-icon-sm" data-v2-action="toggle-chat-search" aria-label="Cerrar búsqueda">${ICONS.close}</button>
            </div>
          ` : ''}
          ${!inPinnedFeed && pinnedList.length ? (() => {
            const total = pinnedList.length;
            const idx = typeof activePeer.pinnedActiveIdx === 'number'
              ? Math.max(0, Math.min(total - 1, activePeer.pinnedActiveIdx))
              : total - 1;
            activePeer.pinnedActiveIdx = idx;
            const current = pinnedList[idx];
            const preview = current.text || current.link?.title || current.file?.name || (current.gif ? 'GIF' : (current.sticker ? 'Sticker' : (current.audio ? 'Nota de voz' : 'Mensaje')));
            const multi = total > 1;
            const segCount = Math.min(4, total);
            const activeSeg = total <= 4 ? idx : Math.round((idx / Math.max(1, total - 1)) * (segCount - 1));
            const barHtml = multi
              ? `<span class="v2-pin-stack" aria-hidden="true">${Array.from({ length: segCount }, (_, i) => `<i class="${i === activeSeg ? 'is-active' : ''}"></i>`).join('')}</span>`
              : `<span class="v2-pinned-accent" aria-hidden="true"></span>`;
            return `
              <div class="v2-pinned-bar" id="v2-pinned-bar" data-v2-pin-bar="feed" role="button" tabindex="0" title="Tocá para ver todos · Deslizá para cambiar" aria-label="Mensajes fijados (${idx + 1} de ${total})">
                <div class="v2-pinned-main">
                  ${barHtml}
                  <div class="v2-pinned-copy">
                    <small>${ICONS.pin} ${multi ? `Mensaje fijado #${idx + 1} de ${total}` : 'Mensaje fijado'}</small>
                    <strong>${esc(preview)}</strong>
                  </div>
                </div>
                ${multi ? `<span class="v2-pin-count-pill">${total} fijados ›</span>` : ''}
                <button type="button" class="v2-icon-sm" data-v2-unpin-msg="${esc(current.id)}" title="Desfijar mensaje" aria-label="Desfijar mensaje">${ICONS.close}</button>
              </div>`;
          })() : ''}

          <div class="v2-stream" id="v2-stream" data-peer="${esc(activePeer.id)}" data-newer="${page.from < page.last}">
            ${page.from ? '<button type="button" class="v2-btn v2-btn-glass" data-history-edge="older">Cargar anteriores</button>' : ''}
            ${!inPinnedFeed && entries.length ? '<span class="v2-date-sep">Hoy</span>' : ''}
            ${!inPinnedFeed && !entries.length && !appState.chatSearchQuery && activeRooms?.kind === 'assistant' ? `
              <div class="v2-thread-zero v2-agent-zero">
                ${roomPersona ? `<div class="v2-agent-zero-blob">${window.ViaRoomsUi.personaAvatar(roomPersona, esc)}</div>` : ''}
                <strong>${esc(roomPersona?.name || activePeer.name)}</strong>
                <p>${esc(roomPersona?.role ? roomPersona.role.charAt(0).toUpperCase() + roomPersona.role.slice(1) : 'Contale qué necesitás.')}</p>
                <div class="v2-agent-zero-prompts">
                  ${(activeRoomId
                    ? ['Mostrame en qué podés ayudarme', 'Antes de empezar, haceme preguntas para entender bien el encargo']
                    : ['¿Qué puede hacer este equipo?', 'Revisá el estado de mis proyectos', 'Necesito ayuda con una tarea nueva']
                  ).map(t => `<button type="button" class="v2-agent-prompt" data-v2-agent-prompt="${esc(t)}">${esc(t)}</button>`).join('')}
                </div>
              </div>
            ` : !inPinnedFeed && !entries.length && !appState.chatSearchQuery && activePeer.kind === 'group' ? `
              <div class="v2-thread-zero">
                <strong>${esc(activePeer.name)}</strong>
                <p>${activePeer.status === 'invited' ? (myGroupRole(activePeer) === 'reader' ? 'Aceptá la invitación para leer este grupo.' : 'Aceptá la invitación para leer y escribir en este grupo.') : activePeer.status === 'removed' ? 'Ya no estás en este grupo.' : 'Lo que escribas acá le llega a todos los integrantes, cifrado de punta a punta.'}</p>
              </div>
            ` : !inPinnedFeed && !entries.length && !appState.chatSearchQuery ? `
              <div class="v2-thread-zero">
                <div class="v2-thread-zero-art" aria-hidden="true">
                  <svg viewBox="0 0 180 76" width="180" height="76" fill="none">
                    <rect x="14" y="14" width="44" height="48" rx="12" stroke="rgba(213,255,95,0.45)" stroke-width="1.8" fill="rgba(213,255,95,0.06)"/>
                    <rect x="122" y="14" width="44" height="48" rx="12" stroke="rgba(213,255,95,0.45)" stroke-width="1.8" fill="rgba(213,255,95,0.06)"/>
                    <circle cx="36" cy="38" r="7" fill="#d5ff5f" opacity="0.9"/>
                    <circle cx="144" cy="38" r="7" fill="#d5ff5f" opacity="0.9"/>
                    <path class="v2-zero-arc" d="M62 38 C78 20, 102 20, 118 38" stroke="#d5ff5f" stroke-width="2" stroke-linecap="round" stroke-dasharray="5 5"/>
                    <circle class="v2-zero-dot" cx="90" cy="24" r="4" fill="#d5ff5f"/>
                  </svg>
                </div>
                <strong>${activePeer.kind === 'space' ? `Tu canal ${esc(activePeer.name)} está listo` : `Empezá a chatear con ${esc(activePeer.name)}`}</strong>
                <p>${activePeer.kind === 'space'
                  ? 'Compartí mensajes, links, fotos o archivos pesados con todos los miembros, sin nube.'
                  : 'Mandá mensajes, audios, fotos o archivos pesados directo de pantalla a pantalla.'}</p>
                <div class="v2-thread-zero-actions">
                  <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="quick-attach">${ICONS.attach} Enviar archivo</button>
                  <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="quick-camera">${ICONS.camera} Foto / Video</button>
                  ${activePeer.kind === 'space'
                    ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="open-invite">${ICONS.userPlus} Invitar</button>`
                    : `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="quick-wave">👋 Saludar</button>`}
                </div>
              </div>
            ` : ''}
            ${(() => {
              let lastDateSep = '';
              const isChannel = activePeer.kind === 'space';
              return entries.map(m => {
              const rxEntries = Object.entries(m.reactions || {}).filter(([, c]) => c > 0);
              const isLinkOnly = Boolean(m.link && !m.text);
              const msgYtId = extractClientYouTubeId(m.link?.embedUrl || m.link?.url || '');
              // Video pages whose slides are only loose page images show cover + video preview, not a gallery
              // (X/Twitter photo posts keep their gallery even when flagged hasVideo).
              const isVideoPageGallery = Boolean(m.link?.hasVideo && m.link?.slides?.length > 1
                && !m.link.slides.some(s => s?.kind === 'video' || s?.kind === 'embed')
                && !/^(?:x|twitter)\.com$/i.test(String(m.link.site || '').replace(/^www\./, '')) && !/:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(m.link.url || ''));
              const slides = isVideoPageGallery ? [{ kind: 'video', src: m.link.videoUrl || m.link.slides[0].src, poster: m.link.slides[0].poster || m.link.slides[0].src || m.link.image }]
                : m.link?.slides?.length ? m.link.slides : (m.link?.image ? [{ kind: (m.link.hasVideo || msgYtId) ? 'video' : 'image', src: m.link.videoUrl || m.link.image, poster: m.link.image }] : []);
              const cardSlideIdx = Number(m._slideIdx || 0) % Math.max(1, slides.length);
              const activeSlideObj = slides[cardSlideIdx];
              const slideIsVideo = activeSlideObj?.kind === 'video';
              const fastFeedQuality = (cardSlideIdx === 0 && Array.isArray(m.link?.qualities) && m.link.qualities.length > 1)
                ? (m.link.qualities.find(q => { const r = parseInt(q.label, 10) || 0; return r > 0 && r <= 480; }) || m.link.qualities[m.link.qualities.length - 1])?.src || ''
                : '';
              const slideHoverUrl = slideIsVideo ? (fastFeedQuality || activeSlideObj.src || m.link.videoUrl || '') : '';
              const slideHoverEmbedYtId = (!slideHoverUrl && (slideIsVideo || activeSlideObj?.kind === 'embed' || m.link?.hasVideo || (msgYtId && cardSlideIdx === 0)))
                ? (extractClientYouTubeId(activeSlideObj?.fallback || activeSlideObj?.src || m.link?.embedUrl || m.link?.url || '') || (cardSlideIdx === 0 ? msgYtId : ''))
                : '';
              const isFrameless = Boolean((m.sticker || m.gif) && !m.text && !m.link);
              const msgDate = m.date || '27 nov';
              const dateSepHtml = inPinnedFeed && msgDate !== lastDateSep
                ? `<span class="v2-date-sep">${esc(msgDate)}</span>`
                : '';
              if (inPinnedFeed) lastDateSep = msgDate;
                const channelAuthor = activePeer.kind === 'group' ? (m.dir === 'in' ? (m.author || '') : '') : isChannel && !(activeRooms?.kind === 'assistant' && m.dir === 'out')
                ? (m.author || (activePeer.isOfficial ? 'Vía Messenger' : (m.dir === 'out' ? `${appState.user.name || 'Vos'}${appState.user.handle ? ` (@${appState.user.handle})` : ''}` : 'Contacto')))
                : '';
              const msgHasMedia = m.link ? hasMessageMultimedia(m) : false;
              if (m.card?.type === 'notice' && window.ViaRoomsUi) return dateSepHtml + window.ViaRoomsUi.noticeLineHtml(m, esc);
              return `
              ${dateSepHtml}
              <div class="v2-msg-row ${m.dir === 'out' ? 'is-out' : 'is-in'} ${m.card && (!m.text || m.card.type === 'approval') && m.card.type !== 'notice' ? 'is-card-only' : ''} ${m.persona && !m.card && String(m.text || '').length > 280 ? 'is-agent-doc' : ''} ${m.persona && String(m.text || '').length > 1600 && !appState.expandedMsgs?.has(m.id) ? 'is-collapsed' : ''} ${m.link ? 'has-link' : ''} ${msgHasMedia ? 'is-media' : ''} ${msgYtId ? 'is-yt' : ''} ${isLinkOnly ? 'is-single-canvas' : ''} ${isFrameless ? 'is-frameless' : ''} ${rxEntries.length ? 'has-rx' : ''} ${inPinnedFeed ? 'is-pinned-feed-item' : ''}" data-v2-msg-id="${esc(m.id)}" ${inPinnedFeed ? `data-v2-pin-item="${esc(m.id)}"` : ''}>
                ${inPinnedFeed ? '<div class="v2-pin-item-body"><div class="v2-pin-item-wrap">' : '<div class="v2-msg-box">'}
                <div class="v2-bubble" data-v2-dblreact="${esc(m.id)}" data-v2-ctx-msg="${esc(m.id)}">
                  <button type="button" class="v2-msg-more-btn" data-v2-open-ctx="${esc(m.id)}" aria-label="Opciones del mensaje" title="Opciones y reacciones">${ICONS.more}</button>
                  ${m.persona && window.ViaRoomsUi ? window.ViaRoomsUi.authorHtml(m, esc) : (channelAuthor ? `<div class="v2-msg-author">${esc(channelAuthor)}</div>` : '')}
                  ${m.card && window.ViaRoomsUi ? window.ViaRoomsUi.cardHtml(m, esc, activePeer.id, appState.crewDone, m.card.type === 'question' ? (rawEntries.slice(rawEntries.indexOf(m) + 1).find(x => x.dir === 'out' && (x.room || '') === (m.card.room || ''))?.text || '') : '', m.card.type === 'approval' ? { ...approvalViewOpts(m), canAnswer: window.ViaRoomsUi.canAnswerApproval(activePeer, m), answered: window.ViaRoomsUi.approvalAnswer(rawEntries, m) } : undefined) : ''}
                  ${m.replyTo ? `<div class="v2-quoted-reply"><strong>${esc(m.replyTo.author || 'Mensaje')}</strong><span>${esc(m.replyTo.text)}</span></div>` : ''}
                  ${m.text && m.card?.type !== 'approval' ? `<div class="v2-msg-text" ${m.link && msgHasMedia ? `data-v2-read-link="${esc(m.id)}" data-v2-read-url="${esc(m.link.url || '')}" style="cursor:pointer;"` : ''}>${formatMessageMarkdown(m.text)}</div>` : ''}
                  ${m.persona && String(m.text || '').length > 1600 ? `<button type="button" class="v2-msg-expand" data-v2-expand-msg="${esc(m.id)}">${appState.expandedMsgs?.has(m.id) ? 'Ver menos' : 'Ver todo'}</button>` : ''}
                  ${Array.isArray(m.actions) && m.actions.length ? `
                    <div class="v2-msg-actions">
                      ${m.actions.map(ac => ac.href
                        ? `<a class="v2-btn ${ac.primary ? 'v2-btn-accent' : 'v2-btn-glass'} v2-btn-sm" href="${esc(ac.href)}" target="_blank" rel="noopener noreferrer">${esc(ac.label)}</a>`
                        : `<button type="button" class="v2-btn ${ac.primary ? 'v2-btn-accent' : 'v2-btn-glass'} v2-btn-sm" ${ac.action ? `data-v2-action="${esc(ac.action)}"` : ''} ${ac.tab ? `data-v2-tab-jump="${esc(ac.tab)}"` : ''}>${esc(ac.label)}</button>`).join('')}
                    </div>
                  ` : ''}
                  ${m.sticker ? `<img class="v2-sticker-msg" src="${esc(m.sticker.src)}" alt="${esc(m.sticker.title || 'Sticker')}" title="${esc(m.sticker.title || 'Sticker')}">` : ''}
                  ${m.gif ? (m.gif.isVideo ? `<video class="v2-gif-msg" data-v2-read-link="${esc(m.id)}" src="${esc(m.gif.src)}" autoplay muted loop playsinline></video>` : `<img class="v2-gif-msg" data-v2-read-link="${esc(m.id)}" src="${esc(m.gif.src)}" alt="${esc(m.gif.title || 'GIF')}" loading="lazy" decoding="async">`) : ''}
                  ${m.audio ? `<div class="v2-audio-bubble"><span class="v2-audio-meta">🎙️ Nota de voz · ${esc(m.audio.duration || '0:01')}</span><audio controls src="${esc(m.audio.url)}"></audio></div>` : ''}
                  ${m.decision && window.ViaAgentsUi ? window.ViaAgentsUi.renderDecisionCard(m, esc) : ''}
                  ${m.bridgeCard ? `
                    <div class="v2-bridge-card" data-v2-bridge-card="${esc(m.id)}">
                      <div class="v2-bridge-head">
                        <strong>⚡ Conectar ${esc(m.bridgeCard.handle || 'tu agente')}</strong>
                        <span class="v2-e2ee-chip">🔒 Solo memoria</span>
                      </div>
                      <p class="v2-bridge-desc">El canal ya es cifrado E2EE. Para que tu agente (Claude Code u otro cliente MCP) te responda en vivo desde Mac, Android o Web:</p>
                      <ol class="v2-bridge-steps">
                        <li>Tocá <strong>Copiar comando</strong> y pegalo en tu terminal: suma Vía como servidor MCP de tu agente.</li>
                        <li>Pedile que lea y responda en este canal — sus respuestas llegan a este hilo.</li>
                      </ol>
                      <div class="v2-bridge-code-box">
                        <code data-v2-bridge-code>${esc(m.bridgeCard.revealed ? m.bridgeCard.cmd : m.bridgeCard.maskedCmd)}</code>
                      </div>
                      <div class="v2-bridge-actions">
                        <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-bridge-copy="${esc(m.id)}">Copiar comando</button>
                        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-bridge-toggle="${esc(m.id)}">${m.bridgeCard.revealed ? 'Ocultar token' : 'Mostrar token'}</button>
                      </div>
                      <small class="v2-bridge-foot">Token acotado solo a ${esc(m.bridgeCard.handle || 'este canal')} · Otros clientes y revocación en Ajustes → Agentes.</small>
                    </div>
                  ` : ''}
                  ${m.link ? `
                    <div class="v2-single-card ${msgHasMedia ? 'has-media' : 'is-link-only-card'}" ${msgHasMedia ? `data-v2-read-link="${esc(m.id)}" data-v2-read-url="${esc(m.link.url || '')}"` : (m.link.url ? `data-v2-open-external="${esc(m.link.url)}"` : '')}>
                      ${slides.length ? (() => {
                        const isCurrentSlideVideo = slideIsVideo
                          || Boolean(slideHoverEmbedYtId)
                          || (Boolean(m.link.hasVideo) && (slides.length <= 1 || !slides.some(s => s?.kind === 'video')));
                        // The image strip ignores the hasVideo flag, but the OSD must still render for autoplayed videoUrl posts.
                        const slidesHaveVideo = slides.some(s => s?.kind === 'video' || s?.kind === 'embed') || Boolean(msgYtId);
                        const anySlideHasVideo = slidesHaveVideo || Boolean(m.link.hasVideo);
                        if (slides.length > 1 && !slidesHaveVideo && !m.link.videoUrl && slides.filter(s => s && (s.kind === 'image' || !s.kind) && (s.src || s.poster)).length > 1) {
                          const stripImgs = slides.map((s, si) => {
                            const src = s?.poster || s?.src || m.link.image || '';
                            if (!src) return '';
                            return `<img class="v2-strip-img" src="${esc(src)}" data-v2-read-slide="${si}" alt="${esc(s?.alt || stripPreviewBoilerplate(m.link.title) || m.link.site || '')}" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">`;
                          }).filter(Boolean).join('');
                          return `
                          <div class="v2-card-media has-multi has-strip" data-v2-strip-msg="${esc(m.id)}">
                            <div class="v2-card-strip" data-v2-card-strip>${stripImgs}</div>
                            <button type="button" class="v2-card-nav prev" data-v2-strip-step="-1" aria-label="Desplazar a la izquierda">${ICONS.chevLeft}</button>
                            <button type="button" class="v2-card-nav next" data-v2-strip-step="1" aria-label="Desplazar a la derecha">${ICONS.chevRight}</button>
                            <span class="v2-card-counter">${slides.length} fotos</span>
                          </div>`;
                        }
                        return `
                        <div class="v2-card-media ${isCurrentSlideVideo ? 'has-video' : ''} ${slides.length > 1 ? `has-multi ${cardSlideIdx > 0 ? 'has-prev' : ''} ${cardSlideIdx < slides.length - 1 ? 'has-next' : ''}` : ''}" ${slides.length > 1 ? `data-v2-carousel-msg="${esc(m.id)}"` : ''} ${slideHoverUrl ? `data-v2-hover-video="${esc(slideHoverUrl)}"` : ''} ${slideHoverEmbedYtId ? `data-v2-hover-embed="${esc(slideHoverEmbedYtId)}"` : ''} ${isCurrentSlideVideo && m.link.url ? `data-v2-hover-url="${esc(m.link.url)}" data-v2-hover-msg="${esc(m.id)}"` : ''}>
                          <div class="v2-card-media-track">
                            ${slides.length > 1 ? (() => {
                              const prv = cardSlideIdx > 0 ? slides[cardSlideIdx - 1] : null;
                              const prvSrc = androidCachedThumb(prv ? (prv.kind === 'video' ? (prv.poster || m.link.image || '') : (prv.poster || prv.src || m.link.image || '')) : '');
                              return `<button type="button" class="v2-link-peek-btn is-left" data-v2-card-step="-1" data-v2-card-msg="${esc(m.id)}" aria-label="Slide anterior" ${prvSrc ? '' : 'hidden'}><img class="v2-link-peek is-left" src="${esc(prvSrc)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false"></button>`;
                            })() : ''}
                            ${(() => {
                              const coverSrc = androidCachedThumb(slideIsVideo
                                ? (activeSlideObj?.poster || m.link.image || '')
                                : (activeSlideObj?.poster || activeSlideObj?.src || m.link.image || ''));
                              if (activeSlideObj?.lowResPoster && coverSrc && activeSlideObj.lowResPoster !== coverSrc) {
                                return `<div class="v2-cover-stack"><img class="v2-link-cover is-lowres" src="${esc(androidCachedThumb(activeSlideObj.lowResPoster))}" alt="" loading="lazy" decoding="async" aria-hidden="true" draggable="false"><img class="v2-link-cover is-hires" data-v2-hires-cover src="${esc(coverSrc)}" alt="${esc(stripPreviewBoilerplate(m.link.title) || m.link.site || '')}" loading="lazy" decoding="async" draggable="false"></div>`;
                              }
                              if (coverSrc) {
                                return `<img class="v2-link-cover" src="${esc(coverSrc)}" alt="${esc(stripPreviewBoilerplate(m.link.title) || m.link.site || '')}" loading="lazy" decoding="async" draggable="false">`;
                              }
                              return `<div class="v2-link-cover is-placeholder" aria-hidden="true"></div>`;
                            })()}
                            ${slides.length > 1 ? (() => {
                              const nxt = cardSlideIdx < slides.length - 1 ? slides[cardSlideIdx + 1] : null;
                              const nxtSrc = androidCachedThumb(nxt ? (nxt.kind === 'video' ? (nxt.poster || m.link.image || '') : (nxt.poster || nxt.src || m.link.image || '')) : '');
                              return `<button type="button" class="v2-link-peek-btn is-right" data-v2-card-step="1" data-v2-card-msg="${esc(m.id)}" aria-label="Slide siguiente" ${nxtSrc ? '' : 'hidden'}><img class="v2-link-peek is-right" src="${esc(nxtSrc)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false"></button>`;
                            })() : ''}
                          </div>
                          ${anySlideHasVideo ? `<span class="v2-play-pill" aria-hidden="true" ${isCurrentSlideVideo ? '' : 'style="display:none"'}>▶</span>${(slideHoverEmbedYtId || msgYtId) ? `<button type="button" class="v2-embed-ql-btn" data-v2-read-link="${esc(m.id)}" data-v2-read-url="${esc(m.link.url || '')}" title="Abrir vista previa completa (doble clic)" aria-label="Abrir vista previa completa"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg></button>` : ''}<div class="v2-feed-player-bar" data-v2-feed-controls role="group" aria-label="Controles de video" ${isCurrentSlideVideo ? '' : 'style="display:none"'}><div class="v2-feed-timeline-bar">${buildHeatmapSvg(m.link.heatmap)}<div class="v2-feed-scrubber" data-v2-feed-scrubber role="slider" aria-label="Progreso del video" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="v2-feed-rail"><div class="v2-feed-progress" data-v2-feed-progress></div><span class="v2-feed-thumb" data-v2-feed-thumb></span></div></div></div><div class="v2-feed-ctrl-row"><div class="v2-feed-ctrl-left"><button type="button" class="v2-fctrl-btn" data-v2-hover-pause aria-label="Pausar o reanudar" title="Pausar / Reanudar"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button></div><div class="v2-feed-ctrl-right"><span class="v2-feed-time" data-v2-feed-time>0:00</span><div class="v2-cc-wrap" data-v2-hover-cc-wrap><div class="v2-cc-pop" data-v2-cc-pop hidden></div><button type="button" class="v2-fctrl-btn v2-fctrl-cc" data-v2-hover-cc aria-label="Subtítulos" title="Subtítulos (clic) · Voz y traducir (mantener o clic derecho)" hidden>CC</button></div><div class="v2-vol-wrap"><div class="v2-vol-pop" data-v2-vol-pop><input type="range" class="v2-vol-slider" data-v2-hover-vol min="0" max="1" step="0.05" value="0" aria-label="Volumen"></div><button type="button" class="v2-fctrl-btn" data-v2-hover-mute aria-label="Activar o silenciar sonido" title="Sonido"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg></button></div><div class="v2-gear-wrap"><div class="v2-gear-pop" data-v2-gear-pop hidden><div class="v2-gear-pane" data-v2-gear-pane="main"><button type="button" class="v2-gear-row" data-v2-gear-nav="speed"><span>Velocidad</span><span class="v2-gear-val"><em data-v2-speed-label>1x</em> ›</span></button><button type="button" class="v2-gear-row" data-v2-gear-nav="quality"><span>Calidad</span><span class="v2-gear-val"><em data-v2-qual-label>Auto</em> ›</span></button><button type="button" class="v2-gear-row" data-v2-gear-nav="subs"><span>Subtítulos y voz</span><span class="v2-gear-val"><em data-v2-sub-label>Auto</em> ›</span></button></div><div class="v2-gear-pane" data-v2-gear-pane="speed" hidden><button type="button" class="v2-gear-back" data-v2-gear-nav="main">‹ Velocidad</button>${['0.5', '0.75', '1', '1.25', '1.5', '2'].map(r => `<button type="button" class="v2-gear-opt ${r === '1' ? 'is-selected' : ''}" data-v2-set-speed="${r}"><span>${r === '1' ? 'Normal (1x)' : `${r}x`}</span><span class="v2-gear-check">✓</span></button>`).join('')}</div><div class="v2-gear-pane" data-v2-gear-pane="quality" hidden><button type="button" class="v2-gear-back" data-v2-gear-nav="main">‹ Calidad</button><div data-v2-qual-list></div></div><div class="v2-gear-pane" data-v2-gear-pane="subs" hidden><button type="button" class="v2-gear-back" data-v2-gear-nav="main">‹ Subtítulos y voz</button><div data-v2-sub-list></div></div></div><button type="button" class="v2-fctrl-btn" data-v2-hover-gear aria-label="Configuración de reproducción" title="Velocidad y calidad"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button></div><button type="button" class="v2-fctrl-btn" data-v2-hover-dl aria-label="Descargar video" title="Descargar video"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button><button type="button" class="v2-fctrl-btn" data-v2-hover-pip aria-label="Imagen en imagen" title="Imagen en imagen (PiP)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1" fill="currentColor"/></svg></button><button type="button" class="v2-fctrl-btn" data-v2-hover-fs aria-label="Pantalla completa" title="Pantalla completa"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg></button></div></div></div>` : ''}
                          ${slides.length > 1 ? `
                            <button type="button" class="v2-card-nav prev" data-v2-card-step="-1" data-v2-card-msg="${esc(m.id)}" aria-label="Slide anterior">${ICONS.chevLeft}</button>
                            <button type="button" class="v2-card-nav next" data-v2-card-step="1" data-v2-card-msg="${esc(m.id)}" aria-label="Slide siguiente">${ICONS.chevRight}</button>
                            <span class="v2-card-counter">${cardSlideIdx + 1} / ${slides.length}</span>
                          ` : ''}
                        </div>`;
                      })() : ''}
                      <div class="v2-card-body">
                        ${m.link.isProduct || m.link.price ? `
                          <div class="v2-product-head">
                            <div class="v2-product-source">
                              <span class="v2-card-avatar">${m.link.avatar ? `<img src="${esc(androidCachedThumb(m.link.avatar))}" alt="" onerror="this.replaceWith(document.createTextNode('${esc((m.link.author || m.link.site || '?').charAt(0).toUpperCase())}'))">` : esc((m.link.author || m.link.site || '?').charAt(0).toUpperCase())}</span>
                              <strong>${esc(m.link.author || m.link.site)}</strong>
                            </div>
                            ${m.link.price ? `<span class="v2-product-price">${esc(m.link.price)}</span>` : ''}
                          </div>
                          <strong class="v2-card-title">${esc(stripPreviewBoilerplate(m.link.title) || m.link.site || 'Enlace')}</strong>
                          ${(m.link.shipping || m.link.installments) ? `<span class="v2-product-meta">${esc([m.link.shipping, m.link.installments].filter(Boolean).join(' · '))}</span>` : ''}
                        ` : `
                          <div class="v2-card-byline">
                            <span class="v2-card-avatar">${m.link.avatar ? `<img src="${esc(m.link.avatar)}" alt="" onerror="this.replaceWith(document.createTextNode('${esc((stripPreviewBoilerplate(m.link.author || m.link.site) || '?').charAt(0).toUpperCase())}'))">` : esc((stripPreviewBoilerplate(m.link.author || m.link.site) || '?').charAt(0).toUpperCase())}</span>
                            <div class="v2-card-byline-text">
                              <strong>${esc(stripPreviewBoilerplate(m.link.author || m.link.site) || 'Enlace')}</strong>
                              <small>${esc(m.link.handle ? `${m.link.handle} · ${stripPreviewBoilerplate(m.link.site)}` : stripPreviewBoilerplate(m.link.site))}</small>
                            </div>
                            ${m.link.clean ? '<span class="v2-badge-clean">Sin trackers</span>' : ''}
                          </div>
                          <strong class="v2-card-title">${esc(stripPreviewBoilerplate(m.link.title) || stripPreviewBoilerplate(m.link.site) || 'Enlace')}</strong>
                          ${(() => {
                            const cardDesc = stripPreviewBoilerplate(m.link.desc);
                            if (!cardDesc) return '';
                            const cardHasVid = Boolean(m.link.hasVideo || m.link.videoUrl || slides.some(s => s?.kind === 'video'));
                            const isLong = cardDesc.length > 220 || cardDesc.split('\n').length > 3;
                            return `<p class="v2-card-desc">${formatRichPostText(cardDesc, { msgId: m.id, inQuickLook: false, hasVideo: cardHasVid })}</p>${isLong ? '<button type="button" class="v2-card-desc-more" data-v2-toggle-desc="1">Ver más</button>' : ''}`;
                          })()}
                        `}
                      </div>
                      ${isLinkOnly ? (() => {
                        const rxHtml = rxEntries.length ? (() => {
                          const top3 = rxEntries.slice(0, 3);
                          const totalRx = rxEntries.reduce((acc, [, c]) => acc + c, 0);
                          return `
                          <div class="v2-rx-stack-wrap">
                            <button type="button" class="v2-rx-stack-pill" data-v2-open-rx-modal="${esc(m.id)}" aria-label="${totalRx} reacciones">
                              <span class="v2-rx-icons">${top3.map(([em]) => `<span class="v2-rx-ico">${em}</span>`).join('')}</span>
                              ${totalRx > 1 || rxEntries.length > 3 ? `<span class="v2-rx-total">${totalRx}</span>` : ''}
                            </button>
                            <div class="v2-rx-hover-pop" role="group" aria-label="Todas las reacciones">
                              ${rxEntries.map(([em, c]) => `<button type="button" class="v2-rx-chip" data-v2-react="${esc(em)}" data-v2-react-msg="${esc(m.id)}">${em}${c > 1 ? ` ${c}` : ''}</button>`).join('')}
                            </div>
                          </div>`;
                        })() : '';
                        if (inPinnedFeed) {
                          return `<div class="v2-pin-meta-row v2-card-inside-footer">${rxHtml}<span class="v2-msg-time">${esc(msgDate)} · ${esc(m.time)}</span></div>`;
                        }
                        return `<div class="v2-msg-footer v2-card-inside-footer">${rxHtml}<span class="v2-msg-time">${esc(m.time)}</span></div>`;
                      })() : ''}
                    </div>
                  ` : ''}
                  ${m.file ? `
                    <div class="v2-link-card">
                      <div class="v2-link-card-head">
                        <span>${esc(m.file.speed || 'Archivo directo')}</span>
                        <span class="v2-badge-clean">${esc(m.file.size)}</span>
                      </div>
                      <strong>${esc(m.file.name)}</strong>
                    </div>
                  ` : ''}
                  ${isLinkOnly ? '' : (() => {
                    const rxHtml = rxEntries.length ? (() => {
                      const top3 = rxEntries.slice(0, 3);
                      const totalRx = rxEntries.reduce((acc, [, c]) => acc + c, 0);
                      return `
                      <div class="v2-rx-stack-wrap">
                        <button type="button" class="v2-rx-stack-pill" data-v2-open-rx-modal="${esc(m.id)}" aria-label="${totalRx} reacciones">
                          <span class="v2-rx-icons">${top3.map(([em]) => `<span class="v2-rx-ico">${em}</span>`).join('')}</span>
                          ${totalRx > 1 || rxEntries.length > 3 ? `<span class="v2-rx-total">${totalRx}</span>` : ''}
                        </button>
                        <div class="v2-rx-hover-pop" role="group" aria-label="Todas las reacciones">
                          ${rxEntries.map(([em, c]) => `<button type="button" class="v2-rx-chip" data-v2-react="${esc(em)}" data-v2-react-msg="${esc(m.id)}">${em}${c > 1 ? ` ${c}` : ''}</button>`).join('')}
                        </div>
                      </div>`;
                    })() : '';
                    if (inPinnedFeed) {
                      return `
                        <div class="v2-pin-meta-row">
                          ${rxHtml}
                          <span class="v2-msg-time">${esc(msgDate)} · ${esc(m.time)}</span>
                        </div>`;
                    }
                    return `
                      <div class="v2-msg-footer">
                        ${rxHtml}
                        <span class="v2-msg-time">${esc(m.time)}</span>
                      </div>`;
                  })()}
                </div>
                ${inPinnedFeed ? `
                    </div>
                    <div class="v2-pin-side-actions">
                      <button type="button" class="v2-pin-act-btn is-goto" data-v2-jump-pin="${esc(m.id)}" title="Ir al mensaje" aria-label="Ir al mensaje">${ICONS.external}</button>
                      <button type="button" class="v2-pin-act-btn is-unpin" data-v2-unpin-msg="${esc(m.id)}" title="Desfijar mensaje" aria-label="Desfijar mensaje">${ICONS.pinOff}</button>
                    </div>
                    </div>` : '</div>'}
              </div>`;
            }).join('');
            })()}
            ${page.from < page.last ? `<div class="v2-history-actions">
              <button type="button" class="v2-btn v2-btn-glass" data-history-edge="newer">Cargar siguientes</button>
              <button type="button" class="v2-btn v2-btn-glass" data-history-edge="latest">Ir al final</button>
            </div>` : ''}
            ${(() => {
              const th = activePeer?.isAgent ? agentThinkingByPeer.get(activePeer.id) : null;
              if (!th) return '';
              // baselineCount is measured on the channel's full list: compare against the raw list
              // (not `entries`, filtered by room/search) or the indicator never clears.
              const gotReply = rawEntries.length > th.baselineCount
                && rawEntries.slice(th.baselineCount).some(m => m.dir === 'in' && !m._localOnly);
              if (gotReply || (Date.now() - th.since > 90000)) {
                agentThinkingByPeer.delete(activePeer.id);
                return '';
              }
              return `
                <div class="v2-msg-row is-in v2-agent-thinking-row">
                  <div class="v2-msg-box">
                    <div class="v2-bubble v2-thinking-bubble">
                      <span class="v2-thinking-label">✦ ${esc(activePeer.name || 'El agente')} está pensando</span>
                      <span class="v2-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                    </div>
                  </div>
                </div>`;
            })()}
          </div>

          ${activePeer?.kind === 'group' ? groupBarHtml(activePeer) : ''}
          ${inPinnedFeed ? `
            <div class="v2-pin-feed-footer">
              <button type="button" class="v2-pin-unpin-all-btn" data-v2-action="unpin-all">Desfijar ${pinnedList.length} ${pinnedList.length === 1 ? 'mensaje' : 'mensajes'}</button>
            </div>
          ` : `<form class="v2-compose-bar ${activePeer?.kind === 'group' ? 'is-group' : ''}" id="v2-compose-form" ${activePeer?.kind === 'group' && (activePeer.status !== 'joined' || myGroupRole(activePeer) === 'reader') ? 'hidden' : ''}>
            <div id="v2-draft-slot"></div>
            <div id="v2-voice-slot"></div>
            <div id="v2-picker-host"></div>
            <div class="v2-compose-capsule">
              <div id="v2-draft-thumbs-slot"></div>
              <div class="v2-audio-stage" id="v2-audio-stage" hidden></div>
              <textarea id="v2-compose-input" rows="1" placeholder="${activePeer?.kind === 'group' ? 'Escribí un mensaje…' : 'Escribí un mensaje o adjuntá archivos…'}"></textarea>
              <div class="v2-compose-toolbar">
                <div class="v2-compose-tools-left" role="group" aria-label="Herramientas del mensaje">
                  <button type="button" class="v2-compose-icon ${appState.emojiTrayOpen ? 'is-active' : ''}" data-v2-action="toggle-emoji" title="Emojis, GIFs y Stickers" aria-label="Emojis, GIFs y Stickers">${getPickerTriggerIcon()}</button>
                  <button type="button" class="v2-compose-icon" data-v2-action="quick-attach" title="Adjuntar archivo o imagen" aria-label="Adjuntar archivo">${ICONS.attach}</button>
                  <button type="button" class="v2-compose-icon" data-v2-action="quick-camera" title="Cámara rápida (foto o video)" aria-label="Cámara">${ICONS.camera}</button>
                </div>
                ${activePeer?.kind === 'group'
                  ? `<button type="submit" class="v2-send-btn" id="v2-send-hybrid-btn" data-hybrid-mode="send" title="Enviar mensaje" aria-label="Enviar mensaje" disabled>${ICONS.arrow}</button>`
                  : `<button type="button" class="v2-send-btn is-voice-hybrid ${voiceState.captureMode === 'video' ? 'is-video-note' : ''}" id="v2-send-hybrid-btn" data-v2-action="toggle-capture-mode" data-hybrid-mode="${voiceState.captureMode === 'video' ? 'video' : 'mic'}" title="${voiceState.captureMode === 'video' ? 'Video corto (mantené para grabar · clic para audio)' : 'Nota de voz (mantené para grabar · clic para video corto)'}" aria-label="${voiceState.captureMode === 'video' ? 'Video corto' : 'Grabar nota de voz'}">${voiceState.captureMode === 'video' ? ICONS.videoNote : ICONS.mic}</button>`}
              </div>
            </div>
          </form>`}
        ` : `
          <div class="v2-empty-state is-thread-empty">
            <div class="v2-empty-ico">${ICONS.shield}</div>
            <strong>Elegí un chat o conectá tu primer equipo</strong>
            <p>Mensajes, archivos, notas y llamadas P2P cifrados de extremo a extremo directo entre tus dispositivos.</p>
            <div class="v2-empty-actions">
              <button type="button" class="v2-btn v2-btn-accent" data-v2-action="invite-friends">${ICONS.userPlus} Invitar amigos</button>
          <button type="button" class="v2-btn v2-btn-glass" data-v2-action="open-invite">${ICONS.qr} Vincular equipo o QR</button>
              <button type="button" class="v2-btn v2-btn-glass" data-v2-action="new-channel">${ICONS.folder} Crear canal</button>
            </div>
          </div>
        `}
      </div>
      <aside class="v2-picker-side-pane" id="v2-picker-side-host" aria-label="Panel lateral de emojis, GIFs y stickers"></aside>
    </section>
  `;

  // The re-render rebuilds the contact list: keep its scroll and keep the active chat in view.
  const contactListEl = document.querySelector('#v2-contact-list');
  if (contactListEl) {
    contactListEl.scrollTop = prevContactScroll;
    const activeCard = contactListEl.querySelector('.v2-contact-card.is-active, .v2-chat-item.is-active');
    if (activeCard) {
      const lr = contactListEl.getBoundingClientRect();
      const cr = activeCard.getBoundingClientRect();
      if (cr.top < lr.top || cr.bottom > lr.bottom) activeCard.scrollIntoView({ block: 'nearest' });
    }
  }

  if (appState.emojiTrayOpen) renderEmojiPickerPanel();
  if (activePeer && appState.pendingShare) {
    const sh = appState.pendingShare;
    appState.pendingShare = null;
    const inp = document.getElementById('v2-compose-input');
    if (sh.text && inp) {
      inp.value = sh.text;
      autoGrowCompose(inp);
      scheduleDraftLinkPreview(sh.text, true);
    }
    if (Array.isArray(sh.files) && sh.files.length) {
      for (const f of sh.files) {
        if (!f?.dataUrl) continue;
        appState.draftAttachments.push({
          id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: f.name || 'archivo',
          mime: f.mime || 'application/octet-stream',
          url: f.dataUrl,
          isImage: Boolean(f.isImage),
          isVideo: Boolean(f.isVideo),
        });
      }
    }
    showToast(`Listo para enviar a ${activePeer.name}`);
  }
  renderDraftThumbs();
  renderDraftSlot();
  syncPickerTriggerBtn();
  const stream = document.querySelector('#v2-stream');
  if (stream) {
    const input = document.querySelector('#v2-compose-input');
    if (draft && input && !input.value) {
      input.value = draft.value;
      input.setSelectionRange(draft.selectionStart, draft.selectionEnd);
      autoGrowCompose(input);
    }
    stream.addEventListener('click', event => {
      const edge = event.target.closest('[data-history-edge]')?.dataset.historyEdge;
      if (!edge) return;
      stream.dataset.v2UserScrolled = '1';
      renderMessages({
        preserveScroll: edge !== 'latest',
        historyStart: edge === 'latest' ? page.last : page.from + (edge === 'older' ? -60 : 60)
      });
    });
    const targetAnchor = focusId ? { msgId: focusId, offsetFromTop: stream.clientHeight / 3 } : shouldRestoreAnchor ? savedAnchor : { atBottom: true, msgId: '', offsetFromTop: 0 };
    if (targetAnchor.msgId) stream.dataset.v2UserScrolled = '1';
    const applyAnchor = () => restoreFeedScrollAnchor(stream, targetAnchor);
    positionStreamSilently(stream, applyAnchor);
    let pinned = true;
    let ro = null;
    const unpin = () => {
      stream.dataset.v2UserScrolled = '1';
      if (!pinned) return;
      pinned = false;
      if (ro) { try { ro.disconnect(); } catch {} ro = null; }
      stream.removeEventListener('wheel', unpin);
      stream.removeEventListener('touchstart', unpin);
      stream.removeEventListener('pointerdown', unpin);
      stream.removeEventListener('load', onMediaLoad, true);
    };
    const onMediaLoad = () => {
      if (!pinned || !stream.isConnected) return;
      applyAnchor();
    };
    stream.addEventListener('wheel', unpin, { passive: true });
    stream.addEventListener('touchstart', unpin, { passive: true });
    stream.addEventListener('pointerdown', unpin, { passive: true });
    stream.addEventListener('load', onMediaLoad, true);
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (pinned && stream.isConnected) applyAnchor();
      });
      for (const row of stream.querySelectorAll('.v2-msg-row')) ro.observe(row);
    }
    requestAnimationFrame(() => {
      if (pinned) applyAnchor();
    });
    if (!stream.dataset.v2ScrollBound) {
      stream.dataset.v2ScrollBound = '1';
      let anchorSaveTimer = null;
      stream.addEventListener('scroll', () => {
        if (performance.now() < (window.__viaProgScrollUntil || 0)) return;
        window.__viaLastFeedScrollAt = performance.now();
        feedVideoPlayer?.scheduleFocusCheck?.(420);
        if (!pinned && activePeer && (stream.dataset.v2UserScrolled === '1' || stream.scrollTop > 24)) {
          clearTimeout(anchorSaveTimer);
          anchorSaveTimer = setTimeout(() => captureFeedScrollAnchor(activePeer.id), 180);
        }
      }, { passive: true });
      stream.addEventListener('scrollend', () => {
        if (performance.now() < (window.__viaProgScrollUntil || 0)) return;
        feedVideoPlayer?.scheduleFocusCheck?.(260);
      }, { passive: true });
    }
    if (typeof window.bindCarouselWheelHandlers === 'function') window.bindCarouselWheelHandlers(stream);
  }
  hydrateMissingMessagePreviews(entries);
  requestAnimationFrame(syncApprovalReads);
  if (callState.active) syncCallBarUi();
  warmVisibleFeedVideos();
  if (typeof feedVideoPlayer !== 'undefined') feedVideoPlayer?.scheduleFocusCheck?.(80);
  // Auto-focus message input on desktop so the blinking caret prompt is ready immediately
  if (activePeer && window.innerWidth > 720 && !document.querySelector('dialog[open]') && !appState.showContactSearch && !appState.showChatSearch) {
    requestAnimationFrame(() => document.querySelector('#v2-compose-input')?.focus({ preventScroll: true }));
  }
}

const sendDeskState = {
  files: [],
  targetPeerId: '',
  targetQuery: '',
  minutes: 15,
  busy: false,
  linkBusy: false,
  statusText: '',
  activeShare: null,
};

function fmtFileBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function stageSendFiles(fileList) {
  const incoming = Array.from(fileList || []).filter(Boolean);
  if (!incoming.length) return;
  for (const f of incoming) {
    sendDeskState.files.push({
      id: `sf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      name: f.name || 'archivo',
      size: f.size || 0,
      mime: f.type || 'application/octet-stream',
    });
  }
  if (!sendDeskState.targetPeerId && appState.peers.length) {
    sendDeskState.targetPeerId = appState.activePeerId || appState.peers[0].id;
  }
  sendDeskState.minutes = 15;
  if (appState.tab === 'send') renderSend();
  // Auto-generate the temporary link and QR with a 15 min default, for zero friction
  executeCreateTempLink({ auto: true });
}

async function uploadFileToLocalCore(file, channelId = 'personal') {
  const tok = window.ViaCoreApi?.getOwnerToken?.() || '';
  const headers = {
    'x-filename': encodeURIComponent(file.name || 'archivo'),
    'content-type': 'application/octet-stream',
    ...(tok ? { authorization: `Bearer ${tok}` } : {}),
  };
  const res = await fetch(`/api/upload?channel=${encodeURIComponent(channelId)}`, {
    method: 'POST',
    headers,
    body: file,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    throw new Error(data?.error || 'No se pudo subir el archivo al nodo local');
  }
  return data;
}

async function executeSendDirect() {
  if (sendDeskState.busy || !sendDeskState.files.length) return;
  const targetId = sendDeskState.targetPeerId || appState.activePeerId || appState.peers[0]?.id || '';
  const targetPeer = appState.peers.find(p => p.id === targetId);
  if (!targetPeer) {
    showToast('Elegí un chat o canal de destino');
    return;
  }
  sendDeskState.busy = true;
  sendDeskState.statusText = `Enviando a ${targetPeer.name}…`;
  renderSend();
  const batch = [...sendDeskState.files];
  try {
    if (appState.coreConnected && window.ViaCoreApi) {
      const isChannel = targetPeer.kind === 'space' || targetPeer.kind === 'channel';
      for (const item of batch) {
        if (isChannel) {
          await uploadFileToLocalCore(item.file, targetPeer.id);
        } else {
          const uploaded = await uploadFileToLocalCore(item.file, 'personal');
          await window.ViaCoreApi.callCoreAction('transfer.send', { fileId: uploaded.id, peerId: targetPeer.id });
        }
        appState.transfers.unshift({
          name: item.name,
          size: fmtFileBytes(item.size),
          target: targetPeer.name,
          status: 'Enviado',
        });
      }
      await tryLoadLiveState().catch(() => {});
    } else {
      const list = appState.messages[targetPeer.id] || (appState.messages[targetPeer.id] = []);
      for (const item of batch) {
        const objUrl = URL.createObjectURL(item.file);
        const isImg = /^image\//i.test(item.mime);
        const isVid = /^video\//i.test(item.mime);
        list.push({
          id: `send_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dir: 'out',
          time: 'Ahora',
          text: '',
          ...(isImg || isVid
            ? { gif: { src: objUrl, title: item.name, isVideo: isVid, isImage: isImg } }
            : { file: { name: item.name, size: fmtFileBytes(item.size), speed: '⚡ P2P directo', url: objUrl } }),
        });
        targetPeer.preview = item.name;
        targetPeer.lastTime = 'Ahora';
        appState.transfers.unshift({
          name: item.name,
          size: fmtFileBytes(item.size),
          target: targetPeer.name,
          status: 'Enviado',
        });
      }
    }
    sendDeskState.files = [];
    sendDeskState.statusText = '';
    sendDeskState.busy = false;
    spawnViaSparks(document.querySelector('#v2-dropzone'), { count: 10, spread: 48 });
    showToast(`${batch.length === 1 ? batch[0].name : `${batch.length} archivos`} enviado a ${targetPeer.name}`);
    appState.activePeerId = targetPeer.id;
    appState.tab = 'messages';
    renderCurrentTab();
  } catch (err) {
    sendDeskState.busy = false;
    sendDeskState.statusText = '';
    renderSend();
    showToast(err?.message || 'No se pudo enviar el archivo');
  }
}

async function executeCreateTempLink(opts = {}) {
  if (sendDeskState.linkBusy || !sendDeskState.files.length) return;
  sendDeskState.linkBusy = true;
  if (appState.tab === 'send') renderSend();
  const batch = [...sendDeskState.files];
  const minutes = Number(opts.minutes || sendDeskState.minutes || 15);
  sendDeskState.minutes = minutes;
  try {
    let share = null;
    if (appState.coreConnected && window.ViaCoreApi) {
      // If this batch is already uploaded and only the TTL changed, update the duration in place
      if (sendDeskState.activeShare?.mode === 'local' && sendDeskState.activeShare.id && opts.updateOnly) {
        const upd = await window.ViaCoreApi.callCoreAction('share.update', { id: sendDeskState.activeShare.id, minutes });
        sendDeskState.activeShare.expiresAt = upd?.expiresAt || (Date.now() + minutes * 60000);
        sendDeskState.linkBusy = false;
        if (appState.tab === 'send') renderSend();
        showToast(`Duración actualizada a ${minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`}`);
        return;
      }
      const fileIds = [];
      for (const item of batch) {
        if (item.uploadedId) {
          fileIds.push(item.uploadedId);
        } else {
          const uploaded = await uploadFileToLocalCore(item.file, 'personal');
          item.uploadedId = uploaded.id;
          fileIds.push(uploaded.id);
        }
      }
      const created = await window.ViaCoreApi.callCoreAction('share.create', {
        fileIds,
        minutes,
        access: 'local',
      });
      share = {
        id: created.id,
        url: created.url,
        qr: created.qr,
        label: batch.length === 1 ? batch[0].name : `${batch.length} archivos`,
        size: fmtFileBytes(batch.reduce((acc, x) => acc + x.size, 0)),
        expiresAt: created.expiresAt || (Date.now() + minutes * 60000),
        mode: 'local',
      };
    } else {
      let shareUrl = sendDeskState.activeShare?.url || '';
      let stopFn = sendDeskState.activeShare?.stop || null;
      if (!shareUrl || !opts.updateOnly) {
        if (stopFn) { try { stopFn(); } catch {} }
        shareUrl = '';
        stopFn = null;
        try {
          const ws = await import('/web-share.js');
          if (typeof ws?.startWebRtcShare === 'function') {
            const live = await ws.startWebRtcShare(batch[0].file, {
              relayBase: 'https://via-relay.fitaliano.workers.dev',
              senderNick: appState.user?.handle || appState.user?.name || 'via',
              onStatus: () => {},
            });
            if (live?.url) {
              shareUrl = live.url;
              stopFn = live.stop || null;
            }
          }
        } catch {}
        if (!shareUrl) {
          const token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
          shareUrl = `${window.location.origin}/s/${token}?file=${encodeURIComponent(batch[0].name)}`;
        }
      }
      let qrDataUrl = sendDeskState.activeShare?.qr || '';
      if (!qrDataUrl || !opts.updateOnly) {
        try {
          const qrRes = await fetch(`/api/qr?text=${encodeURIComponent(shareUrl)}`);
          const qrJson = await qrRes.json().catch(() => null);
          if (qrJson?.qr) qrDataUrl = qrJson.qr;
        } catch {}
      }
      share = {
        id: sendDeskState.activeShare?.id || `web_${Date.now()}`,
        url: shareUrl,
        qr: qrDataUrl,
        label: batch.length === 1 ? batch[0].name : `${batch.length} archivos`,
        size: fmtFileBytes(batch.reduce((acc, x) => acc + x.size, 0)),
        expiresAt: Date.now() + minutes * 60000,
        mode: 'web',
        stop: stopFn,
      };
    }
    sendDeskState.activeShare = share;
    if (!opts.updateOnly) {
      appState.transfers.unshift({
        name: share.label,
        size: share.size,
        target: `Enlace QR (${minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`})`,
        status: 'Activo',
        shareUrl: share.url,
      });
    }
    sendDeskState.linkBusy = false;
    if (appState.tab === 'send') renderSend();
    spawnViaSparks(document.querySelector('.v2-send-qr-img, .v2-send-share-card'), { count: 8, spread: 36 });
    if (!opts.auto) showToast(opts.updateOnly ? `Duración cambiada a ${minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`}` : 'Enlace temporal y QR listos');
  } catch (err) {
    sendDeskState.linkBusy = false;
    if (appState.tab === 'send') renderSend();
    showToast(err?.message || 'No se pudo crear el enlace temporal');
  }
}

function renderSend() {
  const main = document.querySelector('#v2-main');
  const peers = appState.peers || [];
  if (!sendDeskState.targetPeerId && peers.length) {
    sendDeskState.targetPeerId = appState.activePeerId || peers[0].id;
  }
  const selectedPeer = peers.find(p => p.id === sendDeskState.targetPeerId) || peers[0] || null;
  const q = String(sendDeskState.targetQuery || '').trim().toLowerCase();
  const matchedPeers = q
    ? peers.filter(p => `${p.name || ''} ${p.handle || ''} ${p.subtitle || ''}`.toLowerCase().includes(q))
    : peers;
  const staged = sendDeskState.files;
  const activeShare = sendDeskState.activeShare;
  const ttlOpts = [
    { m: 15, label: '15 min' },
    { m: 60, label: '1 hora' },
    { m: 1440, label: '24 h' },
  ];

  main.innerHTML = `
    <section class="v2-send-workspace">
      <div class="v2-dropzone ${staged.length ? 'is-compact' : ''}" id="v2-dropzone">
        <div class="v2-avatar v2-avatar-md">${ICONS.upload}</div>
        <h2>${staged.length ? `${staged.length === 1 ? staged[0].name : `${staged.length} archivos seleccionados`}` : 'Enviar archivos sin pasar por la nube'}</h2>
        <p>${staged.length
          ? 'Tu enlace temporal con QR ya está listo. También podés enviarlo directo a un chat o canal.'
          : 'Elegí o arrastrá un archivo: generamos automáticamente un código QR de 15 min y podés enviarlo directo a tus equipos.'}</p>
        ${staged.length ? `
          <div class="v2-send-staged-chips">
            ${staged.map(f => `
              <span class="v2-send-staged-chip">
                <strong>${esc(f.name)}</strong>
                <small>${esc(fmtFileBytes(f.size))}</small>
                <button type="button" class="v2-send-chip-x" data-v2-remove-staged="${esc(f.id)}" aria-label="Quitar archivo" ${sendDeskState.busy ? 'disabled' : ''}>✕</button>
              </span>
            `).join('')}
          </div>
        ` : ''}
        <input type="file" id="v2-file-input" class="v2-sr-only" multiple>
        <div class="v2-dropzone-actions">
          <button type="button" class="v2-btn v2-btn-accent" data-v2-action="pick-file" ${sendDeskState.busy ? 'disabled' : ''}>${staged.length ? 'Agregar otro archivo' : 'Elegir archivo'}</button>
          ${staged.length ? `<button type="button" class="v2-btn v2-btn-glass" data-v2-action="send-clear-staged" ${sendDeskState.busy ? 'disabled' : ''}>Empezar de nuevo</button>` : ''}
        </div>
      </div>

      ${staged.length ? `
        <article class="v2-bento-panel v2-send-unified-card v2-send-share-card">
          <div class="v2-send-unified-grid">
            <div class="v2-send-unified-col">
              <div class="v2-send-card-head">
                <div>
                  <h3>Enlace temporal y QR</h3>
                  <p>${sendDeskState.linkBusy ? 'Generando código QR…' : 'Escaneá o copiá el link sin instalar nada.'}</p>
                </div>
              </div>
              ${activeShare ? `
                <div class="v2-send-qr-stage">
                  ${activeShare.qr ? `<img class="v2-send-qr-img" src="${esc(activeShare.qr)}" alt="Código QR de descarga">` : ''}
                  <div class="v2-send-ttl-chips" role="group" aria-label="Duración del enlace">
                    ${ttlOpts.map(o => `<button type="button" class="v2-ttl-chip ${sendDeskState.minutes === o.m ? 'is-active' : ''}" data-v2-send-ttl="${o.m}" ${sendDeskState.linkBusy ? 'disabled' : ''}>${o.label}</button>`).join('')}
                  </div>
                  <div class="v2-send-url-bar">
                    <code class="v2-send-url-code" title="${esc(activeShare.url)}">${esc(activeShare.url)}</code>
                    <button type="button" class="v2-send-url-copy" data-v2-action="send-copy-link" title="Copiar enlace" aria-label="Copiar enlace">${ICONS.copy}</button>
                  </div>
                </div>
              ` : sendDeskState.linkBusy
                ? `<div class="v2-send-qr-loading">Preparando enlace temporal de 15 minutos…</div>`
                : `<div class="v2-send-qr-loading">No se pudo generar el QR automáticamente. <button type="button" class="v2-link-btn" data-v2-action="send-create-link">Reintentar</button></div>`}
            </div>

            <div class="v2-send-unified-col v2-send-unified-divider">
              <div class="v2-send-card-head">
                <div>
                  <h3>Enviar directo a chat o canal</h3>
                  <p>Buscá un equipo, persona o canal para envío cifrado E2EE.</p>
                </div>
              </div>
              <div class="v2-send-suggest-wrap">
                <input type="search" id="v2-send-suggest-input" class="v2-send-suggest-input" placeholder="Buscar chat, equipo o canal…" value="${esc(sendDeskState.targetQuery)}" autocomplete="off" ${sendDeskState.busy ? 'disabled' : ''}>
                <div class="v2-send-suggest-list" role="listbox" aria-label="Destinos sugeridos">
                  ${matchedPeers.length
                    ? matchedPeers.slice(0, 5).map(p => {
                        const isSel = selectedPeer && p.id === selectedPeer.id;
                        const avUrl = getPeerAvatarUrl(p);
                        return `
                          <button type="button" class="v2-send-suggest-item ${isSel ? 'is-selected' : ''}" data-v2-send-pick-target="${esc(p.id)}" role="option" aria-selected="${isSel ? 'true' : 'false'}">
                            <span class="v2-avatar v2-avatar-xs ${avUrl ? 'has-photo' : ''}">${avatarInnerHtml(p.name, avUrl, p.isAgent)}</span>
                            <span class="v2-send-suggest-meta">
                              <strong>${esc(p.name)}</strong>
                              <small>${esc(p.kind === 'space' || p.kind === 'channel' ? (p.handle || 'Canal') : (p.handle || 'Equipo vinculado'))}</small>
                            </span>
                            ${isSel ? '<span class="v2-send-suggest-check">✓</span>' : ''}
                          </button>`;
                      }).join('')
                    : '<div class="v2-send-suggest-empty">Sin coincidencias</div>'}
                </div>
              </div>
            </div>
          </div>

          <footer class="v2-send-unified-foot">
            <div class="v2-send-foot-col v2-send-foot-pair">
              <button type="button" class="v2-btn v2-btn-accent" data-v2-action="send-copy-link" ${!activeShare ? 'disabled' : ''}>${ICONS.copy} Copiar enlace</button>
              <button type="button" class="v2-btn v2-btn-glass" data-v2-action="send-revoke-link" ${!activeShare ? 'disabled' : ''}>Revocar</button>
            </div>
            <div class="v2-send-foot-col">
              <button type="button" class="v2-btn v2-btn-accent v2-btn-full" data-v2-action="send-direct-files" ${sendDeskState.busy || !selectedPeer ? 'disabled' : ''}>${sendDeskState.busy ? 'Enviando…' : (selectedPeer ? `Enviar a ${esc(selectedPeer.name)}` : 'Enviar directo')}</button>
            </div>
          </footer>
        </article>
      ` : ''}

      ${appState.transfers.length ? `
        <article class="v2-bento-panel v2-send-recents">
          <div class="v2-panel-head">
            <div>
              <h2>Envíos recientes</h2>
              <p>Historial de esta sesión</p>
            </div>
          </div>
          <div class="v2-stage-list">
            ${appState.transfers.slice(0, 6).map(t => `
              <div class="v2-stage-row">
                <div class="v2-stage-top">
                  <span class="v2-stage-name">${esc(t.name)}</span>
                  <span class="v2-badge-clean">${esc(t.status)}</span>
                </div>
                <div class="v2-stage-meta-row">
                  <span class="v2-stage-meta">${esc(t.size)} · ${esc(t.target)}</span>
                  ${t.shareUrl ? `<button type="button" class="v2-link-btn" data-v2-copy-text="${esc(t.shareUrl)}">Copiar link</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </article>
      ` : ''}
    </section>
  `;

  const dz = main.querySelector('#v2-dropzone');
  if (dz) {
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('is-over');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('is-over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('is-over');
      if (e.dataTransfer?.files?.length) {
        stageSendFiles(e.dataTransfer.files);
        spawnViaSparks(dz, { count: 8, spread: 40 });
      }
    });
  }
  const sugInput = main.querySelector('#v2-send-suggest-input');
  if (sugInput) {
    sugInput.addEventListener('input', () => {
      sendDeskState.targetQuery = sugInput.value;
      const pos = sugInput.selectionStart;
      renderSend();
      const next = document.querySelector('#v2-send-suggest-input');
      if (next) {
        next.focus();
        try { next.setSelectionRange(pos, pos); } catch {}
      }
    });
  }
}

function renderNearby() {
  const main = document.querySelector('#v2-main');
  const linkedContacts = (appState.peers || []).filter(p => p && p.kind === 'person');
  const linkedIds = new Set(linkedContacts.map(p => p.id));
  const nearbyOnly = (appState.nearby || []).filter(d => {
    if (!d) return false;
    if (d.connected || linkedIds.has(d.id)) return false;
    return !linkedContacts.some(p => p.name && d.name && p.name.toLowerCase() === d.name.toLowerCase());
  });
  const incomingInv = getIncomingInvitations();
  const outgoingInv = getOutgoingInvitations();
  const activeInvTab = appState.invitesTab === 'sent' ? 'sent' : 'received';
  const activeInvList = activeInvTab === 'sent' ? outgoingInv : incomingInv;
  const hasAny = linkedContacts.length > 0 || nearbyOnly.length > 0 || incomingInv.length > 0 || outgoingInv.length > 0;
  main.innerHTML = `
    <section class="v2-overview v2-contacts-page">
      <div class="v2-hero-row">
        <div>
          <h1 class="v2-hero-title">Contactos</h1>
          <p class="v2-hero-sub">Invitaciones, contactos conectados y personas cerca en tu Wi-Fi.</p>
        </div>
        ${hasAny ? `
          <div class="v2-nearby-hero-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-action="scan-qr">
              ${ICONS.camera}
              <span>Escanear QR</span>
            </button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-action="open-invite">
              ${ICONS.qr}
              <span>Mi QR</span>
            </button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-action="invite-friends">
              ${ICONS.userPlus}
              <span>Invitar</span>
            </button>
          </div>` : ''}
      </div>

      <section class="v2-invites-panel" id="v2-invites-panel" aria-label="Panel de invitaciones">
        <div class="v2-invites-head">
          <div class="v2-invites-head-left">
            <strong>Invitaciones</strong>
            <div class="v2-segmented" role="tablist" aria-label="Tipo de invitaciones">
              <button type="button" class="v2-seg-btn ${activeInvTab === 'received' ? 'is-active' : ''}" data-v2-inv-tab="received" role="tab" aria-selected="${activeInvTab === 'received'}">Recibidas${incomingInv.length ? ` (${incomingInv.length})` : ''}</button>
              <button type="button" class="v2-seg-btn ${activeInvTab === 'sent' ? 'is-active' : ''}" data-v2-inv-tab="sent" role="tab" aria-selected="${activeInvTab === 'sent'}">Enviadas${outgoingInv.length ? ` (${outgoingInv.length})` : ''}</button>
            </div>
          </div>
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="open-invite">${ICONS.userPlus} Nueva invitación</button>
        </div>
        ${activeInvList.length ? `
          <div class="v2-invites-list">
            ${activeInvList.map(inv => `
              <div class="v2-invite-row">
                <div class="v2-avatar">${esc((inv.name || 'C').replace(/^@/, '').charAt(0).toUpperCase())}</div>
                <div class="v2-invite-meta">
                  <strong>${esc(inv.name)}${inv.handle && inv.name !== inv.handle ? ` <span style="color:var(--v2-ink-muted);font-weight:500;">${esc(inv.handle)}</span>` : ''}</strong>
                  <small>${esc(inv.subtitle)}</small>
                </div>
                <div class="v2-invite-actions">
                  ${activeInvTab === 'received'
                    ? (inv.kind === 'pair'
                        ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-pair-accept="${esc(inv.id)}::${esc(inv.code || '')}">Aceptar</button>
                           <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-pair-reject="${esc(inv.id)}">Rechazar</button>`
                        : `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-cinv-accept="${esc(inv.id)}">Aceptar</button>
                           <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-cinv-reject="${esc(inv.id)}">Rechazar</button>`)
                    : `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-cinv-cancel="${esc(inv.id)}">Cancelar</button>`}
                </div>
              </div>`).join('')}
          </div>
        ` : `
          <p class="v2-invites-empty">${activeInvTab === 'received'
            ? 'No tenés solicitudes pendientes. Cuando alguien quiera contactarte aparecerá acá y en la campana de notificaciones.'
            : 'No tenés invitaciones enviadas pendientes. Usá «Nueva invitación» para agregar por @nick o QR.'}</p>`}
      </section>

      ${linkedContacts.length ? `
        <div class="v2-contacts-section">
          <div class="v2-contacts-sec-head">
            <span>Tus contactos</span>
            <small>${linkedContacts.length}</small>
          </div>
          <div class="v2-nearby-grid">
            ${linkedContacts.map(p => {
              const nbMatch = (appState.nearby || []).find(d => d.id === p.id || (d.name && p.name && d.name.toLowerCase() === p.name.toLowerCase()));
              const statusLabel = p.online || nbMatch ? (nbMatch?.host ? `En tu Wi-Fi · ${nbMatch.host}` : 'En línea') : 'Conectado';
              return `
                <article class="v2-device-card is-contact-card">
                  <div class="v2-device-top">
                    <div class="v2-avatar">${esc((p.name || 'C').charAt(0).toUpperCase())}</div>
                    <div style="min-width:0;flex:1;">
                      <strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.name)}</strong>
                      <small style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.handle || p.subtitle || '')} · ${esc(statusLabel)}</small>
                    </div>
                  </div>
                  <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-jump-peer="${esc(p.id)}">
                    Abrir chat
                  </button>
                </article>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${nearbyOnly.length ? `
        <div class="v2-contacts-section">
          <div class="v2-contacts-sec-head">
            <span>Cerca en tu Wi-Fi</span>
            <small>${nearbyOnly.length}</small>
          </div>
          <div class="v2-nearby-grid">
            ${nearbyOnly.map(d => `
              <article class="v2-device-card">
                <div class="v2-device-top">
                  <div class="v2-avatar">${esc(d.name.charAt(0).toUpperCase())}</div>
                  <div style="min-width:0;flex:1;">
                    <strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(d.name)}</strong>
                    <small>${esc(d.platform || d.kind || 'Wi-Fi local')}${d.host ? ` · ${esc(d.host)}` : (d.distance ? ` · ${esc(d.distance)}` : '')}</small>
                  </div>
                </div>
                <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-connect-device="${esc(d.id)}">
                  Conectar
                </button>
              </article>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${!hasAny ? `
        <div class="v2-empty-state" style="margin-top:24px;">
          <div class="v2-empty-ico">${ICONS.userPlus}</div>
          <strong>Todavía no agregaste contactos</strong>
          <p>Escaneá el QR de un amigo o de tu otro equipo para chatear y pasar archivos al instante.</p>
          <div class="v2-empty-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-action="scan-qr">${ICONS.camera} Escanear QR</button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-action="open-invite">${ICONS.qr} Mostrar mi QR</button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-action="invite-friends">${ICONS.userPlus} Invitar amigos</button>
          </div>
        </div>
      ` : ''}
    </section>
  `;
}

function renderAgentsTab() {
  const main = document.querySelector('#v2-main');
  if (!main) return;
  // The signed decision ledger (core/hitl-ledger.js): read-only, refreshed each time the screen renders.
  if (appState.coreConnected && window.ViaCoreApi && !window.viaAndroidCore && !appState._hitlLedgerLoading) {
    appState._hitlLedgerLoading = true;
    const tok = window.ViaCoreApi.getOwnerToken?.() || '';
    fetch('/api/hitl/ledger', { headers: tok ? { Authorization: `Bearer ${tok}` } : {} })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data) return;
        const changed = JSON.stringify(data) !== JSON.stringify(appState.hitlLedger || null);
        appState.hitlLedger = data;
        if (changed && appState.tab === 'agents' && window.ViaAgentsUi?.renderAgentsPage) main.innerHTML = window.ViaAgentsUi.renderAgentsPage(appState, esc);
      })
      .catch(() => {})
      .finally(() => { appState._hitlLedgerLoading = false; });
  }
  main.innerHTML = window.ViaAgentsUi?.renderAgentsPage
    ? window.ViaAgentsUi.renderAgentsPage(appState, esc)
    : '<section class="v2-bento-panel" style="margin:24px;"><h2>Agentes y MCP</h2><p>Cargando módulo de agentes…</p></section>';
}

// Recovery phrase (docs/identity.md): the phrase wraps the account key; with the @nick and an authenticator code
// it brings the account to a new device. It needs the authenticator first.
function recoveryLine(totpOn) {
  const native = Boolean(window.viaAndroidCore || window.viaDesktop) && appState.coreConnected !== false;
  if (!native) return '';
  if (appState.accountProtected === undefined) {
    appState.accountProtected = null;
    window.ViaCoreApi?.callCoreAction?.('account.status', {}).then((r) => { appState.accountProtected = Boolean(r?.account?.protected); if (appState.tab === 'settings') renderCurrentTab(); }).catch(() => {});
  }
  const on = appState.accountProtected === true;
  const text = on ? 'Creada · Para entrar desde otro equipo: tu @apodo, tu frase y un código del autenticador.'
    : totpOn ? 'Sin crear · Si perdés este equipo, es la única forma de recuperar tu cuenta. Elegí una frase tuya.'
    : 'Primero activá el autenticador: la frase se usa junto con un código suyo.';
  return `<div class="v2-setting-line"><div><strong>Frase de recuperación</strong><small>${esc(text)}</small></div><button type="button" class="v2-btn ${on ? 'v2-btn-glass' : 'v2-btn-accent'} v2-btn-sm" data-v2-action="setup-recovery" ${totpOn ? '' : 'disabled'}>${on ? 'Cambiar' : 'Crear'}</button></div>`;
}
// Android: calls ring with the app closed only while Android lets Vía run without battery restriction (CallService).
// The state comes from WebAppActivity (battery.status), read when Settings opens, like the recovery phrase line.
// Android: until Vía may run without battery restriction, a banner that cannot be dismissed stays on top of every screen;
// tapping it opens Android's prompt. Checked at start, when the screen comes back, and after the prompt closes.
function syncBatteryBanner() {
  if (!window.viaAndroidCore || !window.ViaCoreApi?.callCoreAction) return;
  window.ViaCoreApi.callCoreAction('battery.status', {}).then((r) => {
    appState.batteryUnrestricted = Boolean(r?.unrestricted);
    let el = document.getElementById('v2-battery-banner');
    if (appState.batteryUnrestricted) { el?.remove(); if (appState.tab === 'settings') renderSettings(); return; }
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.id = 'v2-battery-banner';
      el.className = 'v2-battery-banner';
      el.dataset.v2Action = 'battery-request';
      el.innerHTML = '<strong>Las llamadas no te suenan con Vía cerrada</strong><span>Android le restringe la batería. Tocá acá y elegí Permitir.</span>';
      document.body.prepend(el);
    }
  }).catch(() => {});
}
window.syncBatteryBanner = syncBatteryBanner;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncBatteryBanner(); });
window.addEventListener('focus', () => syncBatteryBanner());

function batteryLine() {
  if (!window.viaAndroidCore) return '';
  if (appState.batteryUnrestricted === undefined) {
    appState.batteryUnrestricted = null;
    window.ViaCoreApi?.callCoreAction?.('battery.status', {}).then((r) => { appState.batteryUnrestricted = Boolean(r?.unrestricted); if (appState.tab === 'settings') renderCurrentTab(); }).catch(() => { appState.batteryUnrestricted = undefined; });
  }
  const on = appState.batteryUnrestricted === true;
  return `<div class="v2-setting-line"><div><strong>Llamadas con la app cerrada</strong><small>${on ? 'Permitido · Vía puede sonar aunque esté cerrada' : 'Restringido por Android · tocá para permitir'}</small></div>${on ? '' : '<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="battery-request">Permitir</button>'}</div>`;
}
function openRecoveryDialog() {
  const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>Frase de recuperación</h2><p class="v2-dialog-sub">Con tu @apodo, esta frase y un código del autenticador recuperás tu cuenta en otro equipo. Nadie puede recuperarla por vos: anotala en un lugar seguro.</p></div></div>
    <div class="v2-dialog-body"><form class="v2-recovery-form">
      <label class="v2-new-ch-field"><span>Tu frase (al menos 12 caracteres o 3 palabras)</span><input id="v2-rec-1" type="password" autocomplete="new-password" placeholder="Ej.: mate en la rambla con la abuela" required></label>
      <label class="v2-new-ch-field"><span>Repetila</span><input id="v2-rec-2" type="password" autocomplete="new-password" required></label>
      <p class="v2-group-hint" id="v2-rec-err" role="alert"></p>
      <div class="v2-new-ch-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-rec="cancel">Cancelar</button><button type="submit" class="v2-btn v2-btn-accent">Guardar frase</button></div>
    </form></div>`, 'Frase de recuperación');
  const form = dlg.querySelector('form'), err = dlg.querySelector('#v2-rec-err');
  dlg.querySelector('[data-v2-rec="cancel"]').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const a = dlg.querySelector('#v2-rec-1').value.trim(), b = dlg.querySelector('#v2-rec-2').value.trim();
    const normalized = a.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    if (normalized.length < 12 && normalized.split(' ').filter(Boolean).length < 3) { err.textContent = 'La frase tiene que tener al menos 12 caracteres o 3 palabras.'; return; }
    if (a !== b) { err.textContent = 'Las dos frases no coinciden.'; return; }
    const btn = form.querySelector('[type="submit"]');
    void groupBusy(btn, 'Guardando…', async () => {
      try {
        await window.ViaCoreApi.callCoreAction('account.protect', { phrase: a });
        appState.accountProtected = true;
        dlg.close();
        showToast('Frase guardada. Ya podés recuperar tu cuenta en otro equipo.');
        if (appState.tab === 'settings') renderCurrentTab();
      } catch (e) { err.textContent = e?.message || 'No se pudo guardar la frase.'; }
    });
  });
  dlg.querySelector('#v2-rec-1').focus();
}

// Links a person can open: the site of this profile's network (the test network has its own site).
function viaSiteOrigin() { return appState.relayEnv === 'canary' ? 'https://via-p2p-staging.pages.dev' : 'https://via-p2p.pages.dev'; }
// Red de pruebas (docs/test-network.md): a separate profile with its own account, on Vía's test server. The network is
// fixed in the profile when it is created and the core reports it; the screen only shows it.
function relayEnvLine() {
  const native = Boolean(window.viaAndroidCore || window.viaDesktop) && appState.coreConnected !== false;
  if (!native) return '';
  if (appState.relayEnv === 'canary') {
    return `<div class="v2-setting-line"><div><strong>Red de pruebas</strong><small>Este es un perfil aparte, sólo para probar: otra cuenta, otros contactos y el servidor de pruebas de Vía. Tu cuenta real no se toca.</small></div></div>`;
  }
  if (!window.viaDesktop?.openCanary) return '';
  return `<div class="v2-setting-line"><div><strong>Red de pruebas</strong><small>Abre un perfil aparte, con otra cuenta, para probar versiones nuevas. Tu cuenta y tus chats de siempre no se mezclan.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="open-canary">Abrir</button></div>`;
}
(function showNetwork(tries = 0) {
  const api = window.ViaCoreApi?.callCoreAction;
  if (!api) { if (tries < 40) setTimeout(() => showNetwork(tries + 1), 250); return; }
  api('relay.environment', {}).then((r) => {
    appState.relayEnv = r?.env || 'production';
    if (appState.relayEnv !== 'canary' || document.getElementById('v2-canary-banner')) return;
    document.body.classList.add('is-canary');
    const b = document.createElement('div');
    b.id = 'v2-canary-banner';
    b.setAttribute('role', 'status');
    b.textContent = 'RED DE PRUEBAS · perfil aparte, no es tu cuenta real';
    document.body.prepend(b);
  }).catch(() => { if (tries < 40) setTimeout(() => showNetwork(tries + 1), 500); });
})();

// The app version the settings show. It must equal package.json's version (test/app-version.test.js checks it): the
// Android and web cores do not report one.
const VIA_APP_VERSION = '0.15.6';
// Shown wherever the screen names the version, until 1.0.0 (the first stable release).
const VIA_APP_CHANNEL = 'Beta';

function renderSettings() {
  const main = document.querySelector('#v2-main');
  const q = appState.settingsQuery.trim().toLowerCase();
  const match = (kw) => !q || kw.toLowerCase().includes(q);
  const seg = (val, cur, attr, label) => `<button type="button" class="v2-seg-btn ${val === cur ? 'is-active' : ''}" ${attr}="${val}">${label}</button>`;
  const tog = (on, act) => `<button type="button" class="v2-switch ${on ? 'is-on' : ''}" role="switch" aria-checked="${on ? 'true' : 'false'}" data-v2-action="${act}" aria-label="${on ? 'Activado' : 'Desactivado'}"></button>`;
  if (!appState.settingsSection) appState.settingsSection = 'chat';

  const sIco = (path) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  const S_ICONS = {
    account: sIco('<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
    appearance: sIco('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>'),
    chat: sIco('<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L4 21l1.4-4.7A8.5 8.5 0 1 1 21 12Z"/>'),
    notifications: sIco('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>'),
    agents: sIco('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/>'),
    network: sIco('<path d="M12 3l7 3v6c0 5-3.5 8.5-7 9.5-3.5-1-7-4.5-7-9.5V6l7-3Z"/>'),
    diagnostics: sIco('<polyline points="3 12 7 12 10 5 14 19 17 12 21 12"/>'),
    apps: sIco('<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  };

  const sections = [
    {
      id: 'account', ico: S_ICONS.account, label: 'Cuenta e identidad', sub: 'Foto de perfil, @nick y Pasaporte QR',
      kw: 'cuenta perfil identidad usuario nick qr pasaporte enlace invitacion mensajes personas nuevas anonimo llamadas bateria app cerrada',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Mi cuenta e identidad</h2><p>@${esc(appState.user.handle)} · Identidad Ed25519 · Cifrado de extremo a extremo</p></div></div>
          <div class="v2-setting-line v2-setting-avatar-row">
            <div class="v2-setting-avatar-lead">
              <button type="button" class="v2-avatar v2-avatar-lg v2-avatar-editable ${getUserAvatarUrl() ? 'has-photo' : ''}" data-v2-action="edit-user-avatar" title="Cambiar foto de perfil" aria-label="Cambiar foto de perfil">${avatarInnerHtml(appState.user.name, getUserAvatarUrl(), false)}<span class="v2-avatar-cam-hint" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></span></button>
              <div class="v2-setting-avatar-meta">
                <div class="v2-setting-avatar-name">
                  <strong>${esc(appState.user.name)}</strong>
                  <span class="v2-setting-handle">@${esc(appState.user.handle)}</span>
                </div>
                ${(() => {
                  const rawDev = String(appState.user.device || 'Este equipo').trim();
                  const onlineMatch = rawDev.match(/^(.*?)\s*[·•]\s*(En línea)$/i);
                  if (onlineMatch) {
                    return `<small class="v2-setting-device-line"><span class="v2-setting-device-name">${esc(onlineMatch[1].trim())}</span><span class="v2-setting-online-pill"><i class="v2-online-dot" aria-hidden="true"></i>${esc(onlineMatch[2])}</span></small>`;
                  }
                  return `<small class="v2-setting-device-line"><span class="v2-setting-device-name">${esc(rawDev)}</span></small>`;
                })()}
              </div>
            </div>
            <div class="v2-setting-avatar-btns">
              <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="edit-user-avatar">Cambiar foto</button>
              ${getUserAvatarUrl() ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="clear-user-avatar">Quitar</button>` : ''}
            </div>
          </div>
          ${appState.coreConnected && !window.viaBrowserCore?.active ? `<div class="v2-setting-line"><div><strong>Mensajes de personas nuevas</strong><small>${appState.allowAnonymous !== false ? 'Activado · Quien tenga tu @nick puede escribirte por primera vez a través del relay de Vía; el contenido va cifrado de extremo a extremo.' : 'Desactivado · El relay solo te entrega mensajes de tus contactos y tus equipos vinculados.'}</small></div>${tog(appState.allowAnonymous !== false, 'toggle-anonymous')}</div>` : ''}
          <div class="v2-setting-line"><div><strong>Llamadas de voz y video solo de contactos</strong><small>${appState.callsFromTrustedOnly === true ? 'Activado · Sólo te suenan las llamadas de tus contactos; las demás llegan como solicitud, sin sonar.' : 'Desactivado · Cualquier persona que sepa tu @apodo puede llamarte.'}</small></div>${tog(appState.callsFromTrustedOnly === true, 'toggle-calls-trusted-only')}</div>
          <div class="v2-setting-line"><div><strong>Labs (beta)</strong><small>${appState.labs === true ? 'Activado · Muestra funciones sin terminar, como los hooks y reacciones programables de los grupos.' : 'Desactivado · Las funciones sin terminar quedan ocultas.'}</small></div>${tog(appState.labs === true, 'toggle-labs')}</div>
          ${batteryLine()}
          ${appState.accountLink?.joined ? `<div class="v2-setting-line"><div><strong>Este equipo es parte de la cuenta @${esc(appState.accountLink.nick)}</strong><small>Se sumó escaneando un código. Si esa cuenta no es tuya, sacalo.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="account-leave">No es mía → salir</button></div>` : ''}
          ${hasLocalCore() ? `<div class="v2-setting-line"><div><strong>Mis equipos</strong><small>Sumá tu celular o tu computadora a esta misma cuenta, o quitá uno.</small></div><button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="my-devices">Abrir</button></div>` : ''}
          <div class="v2-setting-line"><div><strong>Pasaporte QR</strong><small>Mostrá tu código para que otra persona te agregue.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="open-invite">Ver QR</button></div>
          <div class="v2-setting-line"><div><strong>Sesión y cuenta</strong><small>Cambiá de @nick o cerrá sesión en este equipo.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="switch-account">Cambiar</button></div>
          <div class="v2-setting-line"><div><strong>Enlace de invitación</strong><small>Tu enlace y tu @nick se resuelven en el directorio del relay de Vía; lo que se escriben va cifrado de extremo a extremo.</small></div><button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="open-invite">Compartir</button></div>
        </article>`,
    },
    {
      id: 'appearance', ico: S_ICONS.appearance, label: 'Apariencia', sub: 'Tema oscuro/claro y paleta de color',
      kw: 'apariencia tema oscuro claro auto paleta lima nordica ambar escala densidad idioma',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Apariencia y paleta</h2><p>Tema y paleta de color</p></div></div>
          <div class="v2-setting-line"><div><strong>Tema</strong><small>Automático según SO, claro u oscuro.</small></div><div class="v2-segmented">${seg('auto', appState.theme, 'data-v2-theme', 'Auto')}${seg('light', appState.theme, 'data-v2-theme', 'Claro')}${seg('dark', appState.theme, 'data-v2-theme', 'Oscuro')}</div></div>
          <div class="v2-setting-line"><div><strong>Paleta de color</strong><small>Lima, Nórdica o Ámbar.</small></div><div class="v2-segmented">${seg('lime', appState.palette, 'data-v2-palette', 'Lima')}${seg('blue', appState.palette, 'data-v2-palette', 'Nórdica')}${seg('amber', appState.palette, 'data-v2-palette', 'Ámbar')}</div></div>
          <div class="v2-setting-line"><div><strong>Modo Desarrollo</strong><small>Tipografía y espaciado tipo editor de código (Inter + mono), pensado para trabajar en escritorio.</small></div><div class="v2-segmented">${seg('off', appState.readable ? 'on' : 'off', 'data-v2-readable-set', 'Normal')}${seg('on', appState.readable ? 'on' : 'off', 'data-v2-readable-set', 'Desarrollo')}</div></div>
        </article>`,
    },
    {
      id: 'chat', ico: S_ICONS.chat, label: 'Chat y multimedia', sub: 'Autoplay, QuickLook y privacidad',
      kw: 'chat multimedia autoplay hover video precarga cache especulativa quicklook pantalla completa fullscreen instagram relacionados',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Chat y multimedia</h2><p>Reproducción, visor QuickLook y privacidad en conversaciones</p></div></div>
          <div class="v2-setting-line"><div><strong>Autoplay de videos en el feed</strong><small>Reproduce videos silenciados automáticamente al aparecer en pantalla o deslizar un carrusel.</small></div>${tog(appState.feedAutoplay, 'toggle-feed-autoplay')}</div>
          <div class="v2-setting-line"><div><strong>Subtítulos automáticos (CC)</strong><small>Muestra subtítulos multi-idioma por defecto cuando el video o embed los expone.</small></div>${tog(Boolean(appState.videoCcAuto), 'toggle-video-cc-auto')}</div>
          <div class="v2-setting-line"><div><strong>Idioma preferido para subtítulos (CC)</strong><small>Se aplica a subtítulos locales y embeds de YouTube.</small></div><div class="v2-segmented">${seg('auto', appState.videoLang, 'data-v2-video-lang', 'Auto')}${seg('es', appState.videoLang, 'data-v2-video-lang', 'ES')}${seg('en', appState.videoLang, 'data-v2-video-lang', 'EN')}${seg('pt', appState.videoLang, 'data-v2-video-lang', 'PT')}${seg('fr', appState.videoLang, 'data-v2-video-lang', 'FR')}</div></div>
          <div class="v2-setting-line"><div><strong>Relacionados en sitios de videos y multimedia</strong><small>Muestra videos, fotos, música o contenido relacionado debajo del visor QuickLook en sitios multimedia.</small></div>${tog(Boolean(appState.videoRelated), 'toggle-video-related')}</div>
          ${(window.viaAndroidCore || window.innerWidth <= 720) ? `<div class="v2-setting-line"><div><strong>Post relacionados en visor móvil</strong><small>Opcional (opt-in). Muestra videos, fotos y publicaciones relacionadas dentro del panel de texto expandible.</small></div>${tog(Boolean(appState.mobileRelated), 'toggle-mobile-related')}</div>` : ''}
          <div class="v2-setting-line"><div><strong>Enviar nota de voz al soltar</strong><small>Desactivado por defecto. Si está apagado, al soltar queda una vista previa en el composer para escucharla antes de enviar.</small></div>${tog(Boolean(appState.voiceInstantSend), 'toggle-voice-instant-send')}</div>
          <div class="v2-setting-line"><div><strong>Precarga rápida de videos</strong><small>Prepara los videos visibles en memoria para que arranquen al instante.</small></div>${tog(appState.speculativePreload, 'toggle-speculative-preload')}</div>
          <div class="v2-setting-line"><div><strong>QuickLook en pantalla completa por defecto</strong><small>Opt-in · Abre siempre en pantalla completa y al contraer vuelve directo al feed sin tamaño intermedio.</small></div>${tog(appState.quicklookFullscreen, 'toggle-ql-fullscreen')}</div>
          ${!window.viaAndroidCore ? `<div class="v2-setting-line"><div><strong>Publicaciones relacionadas de Instagram</strong><small>Solo contenido público.</small></div>${tog(Boolean(appState.igRelated), 'toggle-ig-related')}</div>` : ''}
        </article>`,
    },
    // Only what each platform really has: the message-preview switch is Android's (ViaService), the test fires the
    // desktop app's own notification path (core 'incoming' → app/main.js). The web has neither, so no section.
    ...((window.viaAndroidCore || (window.viaDesktop && appState.coreConnected)) ? [{
      id: 'notifications', ico: S_ICONS.notifications, label: 'Notificaciones', sub: window.viaAndroidCore ? 'Vista previa del mensaje' : 'Probar avisos',
      kw: 'notificaciones push alertas vista previa probar',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Notificaciones</h2><p>Cómo te avisa Vía cuando llega un mensaje</p></div></div>
          ${window.viaAndroidCore ? `<div class="v2-setting-line"><div><strong>Vista previa del mensaje</strong><small>${appState.notifPreview !== false ? 'Activado · La notificación muestra el texto y el sitio del enlace.' : 'Desactivado · La notificación solo dice “Nuevo mensaje cifrado” y quién lo envía.'}</small></div>${tog(appState.notifPreview !== false, 'toggle-notif-preview')}</div>` : ''}
          ${window.viaDesktop && appState.coreConnected ? `<div class="v2-setting-line"><div><strong>Probar notificación</strong><small>Muestra un aviso como el de un mensaje nuevo. Si no aparece, revisá los permisos de notificaciones del sistema para Vía.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="test-notif">Probar</button></div>` : ''}
        </article>`,
    }] : []),
    ...(window.ViaAgentsUi ? [{
      id: 'agents', ico: S_ICONS.agents, label: 'Agentes IA', sub: 'MCP, permisos y aprobaciones',
      kw: 'agentes bots mcp permisos aprobaciones claude gemini cli',
      html: window.ViaAgentsUi.renderAgentsCard(appState, esc),
    }] : []),
    {
      id: 'network', ico: S_ICONS.network, label: 'Red y seguridad', sub: 'Wi-Fi local, bóveda y biometría',
      kw: 'red internet wifi cercania nearby gps seguridad boveda touch id windows hello totp respaldo frase ventana verificacion',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Red, cercanía y seguridad</h2><p>Conexión directa P2P, segundo factor, bóveda local y ventana de verificación</p></div></div>
          ${(() => {
            const totpOn = Boolean(appState.security?.totpEnabled);
            const sysOn = Boolean(appState.security?.systemApprovalEnabled);
            const any2fa = totpOn || sysOn || Boolean(appState.security?.enabled);
            const nativeAuth = appState.nativeAuth || { available: false, enabled: false, label: 'Biometría del sistema' };
            const statusParts = [];
            if (totpOn) statusParts.push('Autenticador TOTP');
            if (sysOn) statusParts.push(nativeAuth.label || 'Biometría');
            const statusText = any2fa
              ? `Activo (${statusParts.join(' + ') || '2FA'}) · Protege vinculaciones, agentes y enlaces largos.`
              : 'Sin configurar · Recomendado. Con él, sumar un equipo a tu cuenta también pide un código. Reserva tu @nick, te da la insignia ✓ y es necesario para agentes IA y enlaces de más de 1 hora.';
            return `
            <div class="v2-setting-line"><div><strong>Segundo factor</strong><small>${esc(statusText)}</small></div><button type="button" class="v2-btn ${any2fa ? 'v2-btn-glass' : 'v2-btn-accent'} v2-btn-sm" data-v2-action="setup-2fa">${totpOn ? 'Verificar' : 'Configurar'}</button></div>
            ${recoveryLine(totpOn)}
            ${nativeAuth.available ? `<div class="v2-setting-line"><div><strong>${esc(nativeAuth.label || 'Windows Hello / Touch ID')}</strong><small>${sysOn ? 'Activo · Aprobás operaciones locales sin ingresar códigos.' : 'Disponible en este equipo para aprobar con biometría o PIN del sistema.'}</small></div><button type="button" class="v2-btn ${sysOn ? 'v2-btn-glass' : 'v2-btn-accent'} v2-btn-sm" data-v2-action="toggle-native-auth">${sysOn ? 'Desactivar' : 'Activar'}</button></div>` : ''}`;
          })()}
          <div class="v2-setting-line"><div><strong>Descubrimiento en tu misma red Wi-Fi</strong><small>Encontrá tus otros equipos cercanos para vincular rápido.</small></div>${tog(appState.nearbyDiscovery, 'toggle-nearby')}</div>
          ${appState.coreConnected && !window.viaBrowserCore?.active ? `<div class="v2-setting-line"><div><strong>Mostrarme a personas a menos de 70 km</strong><small>Apagado por defecto. Comparte tu nombre y @nick, no tu red. Solo te ven quienes también lo activan; la zona es aproximada y sale de tu conexión a internet.</small></div>${tog(Boolean(appState.nearbyArea), 'toggle-nearby-area')}</div>` : ''}
          ${window.ViaAgentsUi ? window.ViaAgentsUi.renderTrustWindowLine(appState) : ''}
          <div class="v2-setting-line"><div><strong>Bóveda, biometría y frase de respaldo</strong><small>Tus llaves Ed25519/X25519 se crean y se guardan en este equipo.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="open-security">Ver seguridad</button></div>
        </article>`,
    },
    {
      id: 'diagnostics', ico: S_ICONS.diagnostics, label: 'Diagnóstico', sub: 'Traza local y reporte de fallas',
      kw: 'diagnostico traza errores fallas telemetria informe debug logs',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Diagnóstico y registro de errores</h2><p>Registro local y anónimo de fallas de vista previa para ayudar a mejorar Vía</p></div></div>
          <div class="v2-setting-line"><div><strong>Guardar registro de errores</strong><small>Desactivado por defecto. Nunca guarda mensajes ni tokens; solo dominio, código de error y tiempos.</small></div>${tog(Boolean(appState.diagnosticsOptIn), 'toggle-diagnostics-optin')}</div>
          ${relayEnvLine()}
          <div class="v2-setting-line"><div><strong>Informe de diagnóstico</strong><small>${viaDiag.countSummary()}</small></div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="diag-view">Ver traza</button><button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="diag-download">Exportar informe JSON</button><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="diag-clear">Limpiar</button></div></div>
        </article>`,
    },
    {
      id: 'apps', ico: S_ICONS.apps, label: 'Apps y caché', sub: 'Instaladores nativos y limpieza',
      kw: 'instalar descargar app pwa mac windows android cache previews limpiar version ota',
      html: `
        <article class="v2-bento-panel">
          <div class="v2-panel-head"><div><h2>Instalar app, caché y versión</h2><p>Vía ${VIA_APP_VERSION} ${VIA_APP_CHANNEL} · Apps nativas (Mac, Windows, Android) y mantenimiento local</p></div></div>
          <div class="v2-setting-line"><div><strong>Descargar Vía nativa</strong><small>Instaladores oficiales para macOS, Windows y Android APK.</small></div><a class="v2-btn v2-btn-accent v2-btn-sm" href="/landing/#descargar" target="_blank" rel="noopener noreferrer">Descargar</a></div>
          <div class="v2-setting-line"><div><strong>Limpiar caché de vistas previas</strong><small>Libera miniaturas y previews cacheados localmente.</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="clear-cache">Limpiar caché</button></div>
          <div class="v2-setting-line"><div><strong>Modo de vista</strong><small>${appState.demoMode ? 'Vista previa interactiva' : `Sesión en vivo conectada · Vía ${VIA_APP_VERSION} ${VIA_APP_CHANNEL}`}</small></div><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="toggle-demo">${appState.demoMode ? 'Sesión real' : 'Modo demo'}</button></div>
        </article>`,
    },
  ];

  const activeSecObj = sections.find(s => s.id === appState.settingsSection) || sections[0];
  const visibleCards = q
    ? sections.filter(s => match(s.kw + ' ' + s.label)).map(s => s.html)
    : [activeSecObj.html];
  const isMobileDetail = Boolean(appState.settingsMobileDetail) && !q;

  main.innerHTML = `
    <section class="v2-overview v2-settings-page ${isMobileDetail ? 'is-mobile-detail' : 'is-mobile-index'} ${q ? 'is-searching' : ''}">
      <div class="v2-hero-row v2-settings-hero">
        <div class="v2-settings-hero-lead">
          ${isMobileDetail
            ? `<button type="button" class="v2-icon-sm v2-settings-mobile-back" data-v2-action="settings-mobile-back" title="Volver" aria-label="Volver">${ICONS.back}</button>`
            : `<button type="button" class="v2-icon-sm v2-settings-desktop-back" data-v2-tab="messages" title="Volver a Chats (Esc)" aria-label="Volver a Chats">${ICONS.back}</button>`}
          <div>
            <h1 class="v2-hero-title">${isMobileDetail ? esc(activeSecObj.label) : 'Ajustes'}</h1>
            <p class="v2-hero-sub">Cuenta, apariencia, chat, notificaciones, red y apps nativas.</p>
          </div>
        </div>
        <button type="button" class="v2-icon-sm v2-settings-close-btn" data-v2-tab="messages" title="Cerrar ajustes (Esc)" aria-label="Cerrar ajustes">${ICONS.close}</button>
      </div>
      <div class="v2-settings-workspace">
        <nav class="v2-settings-nav" aria-label="Secciones de ajustes">
          <label class="v2-search-field v2-settings-nav-search">
            ${ICONS.search}
            <input type="search" id="v2-settings-search" placeholder="Filtrar ajustes…" value="${esc(appState.settingsQuery)}">
          </label>
          <div class="v2-settings-nav-list">
            ${hasLocalCore() ? `
              <button type="button" class="v2-settings-nav-btn" data-v2-action="my-devices">
                <span class="v2-settings-nav-ico" aria-hidden="true">${sIco('<rect x="2" y="4" width="14" height="10" rx="1.5"/><path d="M6 18h6"/><rect x="17" y="8" width="5" height="12" rx="1"/>')}</span>
                <span class="v2-settings-nav-text">
                  <strong>Mis equipos</strong>
                  <small>${appState.accountLink?.joined ? `Este equipo es parte de @${esc(appState.accountLink.nick || '')}` : 'Sumá tu celular o tu computadora a tu cuenta'}</small>
                </span>
                <span class="v2-settings-nav-chev" aria-hidden="true">${ICONS.chevRight}</span>
              </button>` : ''}
            ${sections.map(s => `
              <button type="button" class="v2-settings-nav-btn ${!q && appState.settingsSection === s.id ? 'is-active' : ''}" data-v2-settings-sec="${s.id}">
                <span class="v2-settings-nav-ico" aria-hidden="true">${s.ico}</span>
                <span class="v2-settings-nav-text">
                  <strong>${s.label}</strong>
                  <small>${s.sub}</small>
                </span>
                <span class="v2-settings-nav-chev" aria-hidden="true">${ICONS.chevRight}</span>
              </button>
            `).join('')}
          </div>
        </nav>
        <div class="v2-settings-content">
          ${visibleCards.length ? visibleCards.join('') : '<article class="v2-bento-panel"><p style="margin:0;color:var(--v2-ink-muted)">No encontramos ajustes para esa búsqueda.</p></article>'}
        </div>
      </div>
    </section>
  `;
}

function renderNotifications() {
  const main = document.querySelector('#v2-main');
  if (!main) return;
  const unreadPeers = (appState.peers || []).filter(p => p.unread > 0);
  const incomingInv = getIncomingInvitations();
  const outgoingInv = getOutgoingInvitations();
  const totalCount = unreadPeers.reduce((a, p) => a + p.unread, 0) + incomingInv.length;
  main.innerHTML = `
    <section class="v2-overview v2-contacts-page v2-notif-page">
      <div class="v2-hero-row">
        <div>
          <h1 class="v2-hero-title">Notificaciones</h1>
          <p class="v2-hero-sub">${totalCount ? `${totalCount} ${totalCount === 1 ? 'pendiente' : 'pendientes'} para revisar` : 'Todo al día en tus chats, canales e invitaciones.'}</p>
        </div>
        ${totalCount ? `
          <div class="v2-nearby-hero-actions">
            <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="snooze-notifications">Leer después</button>
            ${unreadPeers.length ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-action="mark-all-read">Marcar leídos</button>` : ''}
          </div>` : ''}
      </div>

      ${incomingInv.length ? `
        <div class="v2-contacts-section">
          <div class="v2-contacts-sec-head">
            <span>Invitaciones recibidas</span>
            <small>${incomingInv.length}</small>
          </div>
          <div class="v2-notif-card-list">
            ${incomingInv.map(inv => `
              <div class="v2-notif-card-row">
                <div class="v2-avatar">${esc((inv.name || 'C').replace(/^@/, '').charAt(0).toUpperCase())}</div>
                <div class="v2-contact-meta">
                  <div class="v2-contact-top"><strong>${esc(inv.name)}${inv.handle && inv.name !== inv.handle ? ` · ${esc(inv.handle)}` : ''}</strong></div>
                  <div class="v2-contact-sub"><span>${esc(inv.subtitle)}</span></div>
                </div>
                ${inv.kind === 'pair'
                  ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-pair-accept="${esc(inv.id)}::${esc(inv.code || '')}">Aceptar</button>
                     <button type="button" class="v2-icon-sm" data-v2-pair-reject="${esc(inv.id)}" title="Rechazar" aria-label="Rechazar">${ICONS.close}</button>`
                  : `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-cinv-accept="${esc(inv.id)}">Aceptar</button>
                     <button type="button" class="v2-icon-sm" data-v2-cinv-reject="${esc(inv.id)}" title="Rechazar" aria-label="Rechazar">${ICONS.close}</button>`}
              </div>`).join('')}
          </div>
        </div>` : ''}

      ${outgoingInv.length ? `
        <div class="v2-contacts-section">
          <div class="v2-contacts-sec-head">
            <span>Invitaciones enviadas</span>
            <small>${outgoingInv.length}</small>
          </div>
          <div class="v2-notif-card-list">
            ${outgoingInv.map(inv => `
              <div class="v2-notif-card-row">
                <div class="v2-avatar">${esc((inv.name || 'C').replace(/^@/, '').charAt(0).toUpperCase())}</div>
                <div class="v2-contact-meta">
                  <div class="v2-contact-top"><strong>${esc(inv.name)}</strong></div>
                  <div class="v2-contact-sub"><span>${esc(inv.subtitle)}</span></div>
                </div>
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-cinv-cancel="${esc(inv.id)}">Cancelar</button>
              </div>`).join('')}
          </div>
        </div>` : ''}

      ${unreadPeers.length ? `
        <div class="v2-contacts-section">
          <div class="v2-contacts-sec-head">
            <span>Mensajes sin leer</span>
            <small>${unreadPeers.length}</small>
          </div>
          <div class="v2-notif-card-list">
            ${unreadPeers.map(p => `
              <button type="button" class="v2-notif-card-row is-clickable" data-v2-jump-peer="${esc(p.id)}">
                <div class="v2-avatar">${esc((p.name || 'C').charAt(0).toUpperCase())}</div>
                <div class="v2-contact-meta">
                  <div class="v2-contact-top">
                    <strong>${esc(p.name)}</strong>
                    <time>${esc(p.lastTime || '')}</time>
                  </div>
                  <div class="v2-contact-sub">
                    <span>${esc(p.preview || p.subtitle || 'Nuevo mensaje')}</span>
                    <span class="v2-unread-pill">${p.unread}</span>
                  </div>
                </div>
              </button>`).join('')}
          </div>
        </div>` : ''}

      ${!totalCount ? `
        <div class="v2-empty-state" style="margin-top:24px;">
          <div class="v2-empty-ico">${ICONS.shield}</div>
          <strong>Estás al día</strong>
          <p>Las alertas nuevas aparecerán en la campanita sin interrumpir tus chats.</p>
          <div class="v2-empty-actions">
            <button type="button" class="v2-btn v2-btn-accent" data-v2-tab="messages">Ir a Chats</button>
            <button type="button" class="v2-btn v2-btn-glass" data-v2-tab="nearby">Contactos</button>
          </div>
        </div>` : ''}
    </section>
  `;
}

window.__viaIncomingShare = (payload) => {
  if (!payload || (!payload.text && !(Array.isArray(payload.files) && payload.files.length))) return;
  appState.pendingShare = {
    text: String(payload.text || '').trim(),
    files: Array.isArray(payload.files) ? payload.files : [],
  };
  appState.tab = 'messages';
  appState.activePeerId = '';
  renderCurrentTab();
  showToast('Elegí un chat o canal para enviar');
};

function renderCurrentTab() {
  const main = document.querySelector('#v2-main');
  if (appState.tab !== 'messages') {
    const existingShell = main?.querySelector('.v2-chat-shell');
    if (existingShell && appState.activePeerId) {
      captureFeedScrollAnchor(appState.activePeerId);
      cachedChatShell = existingShell;
      cachedChatPeerId = appState.activePeerId;
      cachedChatMsgSig = getPeerMsgSig(appState.activePeerId);
    }
    if (typeof feedVideoPlayer?.stop === 'function') feedVideoPlayer.stop();
    document.querySelector('#v2-app')?.classList.remove('is-mobile-chat-open');
  }
  updateChrome();
  if (appState.tab === 'overview') renderOverview();
  else if (appState.tab === 'messages') {
    const activeId = appState.activePeerId || (window.innerWidth > 820 ? appState.peers[0]?.id : '');
    if (cachedChatShell && activeId && cachedChatPeerId === activeId && cachedChatMsgSig === getPeerMsgSig(activeId) && main) {
      const shell = cachedChatShell;
      cachedChatShell = null;
      const stream = shell.querySelector('#v2-stream');
      if (stream) {
        const savedAnchor = feedScrollAnchorByPeer.get(activeId);
        const savedTop = savedScrollTopByPeer.get(activeId);
        const restoringScrolled = Boolean(savedAnchor && !savedAnchor.atBottom && savedAnchor.msgId && (stream.dataset.v2UserScrolled === '1' || Number(savedTop) > 24));
        main.replaceChildren(shell);
        positionStreamSilently(stream, () => {
          if (restoringScrolled) {
            if (typeof savedTop === 'number' && savedTop > 0) {
              window.__viaProgScrollUntil = performance.now() + 60;
              stream.scrollTop = savedTop;
            }
            restoreFeedScrollAnchor(stream, savedAnchor);
          } else {
            stream.dataset.v2UserScrolled = '';
            scrollFeedToNewest(stream);
          }
        });
        if (!restoringScrolled) {
          requestAnimationFrame(() => {
            if (stream.isConnected && stream.dataset.v2UserScrolled !== '1' && (stream.scrollHeight - stream.scrollTop - stream.clientHeight) > 2) {
              scrollFeedToNewest(stream);
            }
          });
        }
      } else {
        main.replaceChildren(shell);
      }
      if (typeof feedVideoPlayer !== 'undefined') feedVideoPlayer?.scheduleFocusCheck?.(40);
    } else {
      renderMessages();
    }
  }
  else if (appState.tab === 'send') renderSend();
  else if (appState.tab === 'nearby') renderNearby();
  else if (appState.tab === 'agents') renderAgentsTab();
  else if (appState.tab === 'notifications') renderNotifications();
  else if (appState.tab === 'settings') renderSettings();
}

const galleryState = { filter: 'all', period: 'all', query: '', mode: 'grid' };

function hasMessageMultimedia(m, cardOrEl = null) {
  if (!m) return false;
  if (m.gif?.src) return true;
  if (m.file && /\.(png|jpe?g|gif|webp|avif|mp4|mov|webm|m4v)$/i.test(String(m.file.name || '')) && (m.file.previewUrl || m.file.url)) {
    return true;
  }
  const lk = m.link;
  if (!lk || lk._mediaBroken) return false;
  const mediaEl = cardOrEl?.closest?.('.v2-msg-row')?.querySelector?.('.v2-card-media')
    || (m.id ? document.querySelector(`.v2-msg-row[data-v2-msg-id="${CSS.escape(m.id)}"] .v2-card-media`) : null);
  if (mediaEl?.classList?.contains('is-no-media')) return false;
  const hasVideo = Boolean(lk.hasVideo || lk.videoUrl || (Array.isArray(lk.slides) && lk.slides.some(s => s?.kind === 'video' && (s.src || s.poster || lk.videoUrl))));
  if (hasVideo) return true;
  if (lk.embedUrl && /^https:\/\/(?:www\.)?(?:youtube-nocookie\.com\/embed\/|youtube\.com\/embed\/|player\.vimeo\.com\/video\/|platform\.twitter\.com\/embed\/)/i.test(lk.embedUrl)) return true;
  return Boolean(
    (typeof lk.image === 'string' && lk.image.trim())
    || (Array.isArray(lk.slides) && lk.slides.some(s => s && (s.src || s.poster)))
  );
}

function collectSharedItems() {
  const peerId = appState.activePeerId || appState.peers[0]?.id;
  const list = peerId ? (appState.messages[peerId] || []) : Object.values(appState.messages).flat();
  const out = [];
  for (const m of list) {
    if (m.link) {
      const site = m.link.site || '';
      const isSocial = /x\.com|twitter|instagram|tiktok|threads/i.test(site + ' ' + (m.link.url || ''));
      const mediaOk = hasMessageMultimedia(m);
      const hasVid = Boolean(mediaOk && (m.link.hasVideo || m.link.videoUrl || m.link.slides?.some(s => s?.kind === 'video')));
      const kind = hasVid ? 'video' : (isSocial ? 'social' : 'link');
      const thumbSrc = mediaOk ? (m.link.image || m.link.slides?.[0]?.poster || m.link.slides?.[0]?.src || '') : '';
      out.push({
        id: m.id,
        kind,
        isSocial,
        hasVideo: hasVid,
        hasMedia: mediaOk,
        title: m.link.title || m.link.site || 'Enlace',
        sub: `${m.link.author || m.link.site || 'Enlace'} · ${m.time || 'Hoy'}`,
        desc: m.link.desc || m.link.url || '',
        thumb: thumbSrc,
        isToday: true,
        isWeek: true,
        msg: m,
      });
    } else if (m.gif?.src) {
      const hasVid = Boolean(m.gif.isVideo);
      out.push({
        id: m.id,
        kind: hasVid ? 'video' : 'photo',
        isSocial: false,
        hasVideo: hasVid,
        hasMedia: true,
        title: m.gif.title || (hasVid ? 'GIF video' : 'Imagen'),
        sub: `${hasVid ? 'Video / GIF' : 'Foto'} · ${m.time || 'Hoy'}`,
        desc: m.text || '',
        thumb: m.gif.isVideo ? '' : m.gif.src,
        isToday: true,
        isWeek: true,
        msg: m,
      });
    } else if (m.file) {
      const isImg = /\.(png|jpe?g|gif|webp|avif)$/i.test(m.file.name || '');
      const isVid = /\.(mp4|mov|webm|m4v)$/i.test(m.file.name || '');
      const hasFilePreview = Boolean(m.file.previewUrl || m.file.url);
      out.push({
        id: m.id,
        kind: isImg ? 'photo' : (isVid ? 'video' : 'file'),
        isSocial: false,
        hasVideo: isVid,
        hasMedia: (isImg || isVid) && hasFilePreview,
        title: m.file.name || 'Archivo',
        sub: `${isImg ? 'Foto' : (isVid ? 'Video' : 'Archivo')} · ${m.file.size || ''} · ${m.time || 'Hoy'}`,
        desc: m.file.speed || 'Transferencia directa P2P',
        thumb: isImg ? (m.file.previewUrl || m.file.url || '') : '',
        isToday: true,
        isWeek: true,
        msg: m,
      });
    }
  }
  return out.reverse();
}

function renderSharedGallery() {
  const body = document.querySelector('#v2-gallery-body');
  if (!body) return;
  const all = collectSharedItems();
  const q = galleryState.query.trim().toLowerCase();
  const filtered = all.filter(it => {
    if (galleryState.period === 'today' && !it.isToday) return false;
    if (galleryState.period === 'week' && !it.isWeek) return false;
    if (galleryState.filter === 'photos' && !(it.hasMedia && !it.hasVideo && (it.kind === 'photo' || Boolean(it.thumb)))) return false;
    if (galleryState.filter === 'videos' && !(it.hasMedia && it.hasVideo)) return false;
    if (galleryState.filter === 'files' && it.kind !== 'file' && it.kind !== 'photo') return false;
    if (galleryState.filter === 'social' && !it.isSocial) return false;
    if (galleryState.filter === 'links' && !it.msg.link) return false;
    if (q && !`${it.title} ${it.sub} ${it.desc}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const peer = appState.peers.find(p => p.id === appState.activePeerId);
  const subEl = document.querySelector('#v2-gallery-subtitle');
  if (subEl) subEl.textContent = peer ? peer.name : '';

  const filters = [
    ['all', 'Todo'],
    ['photos', 'Fotos'],
    ['videos', 'Videos'],
    ['files', 'Archivos'],
    ['social', 'Redes'],
    ['links', 'Enlaces'],
  ];

  const itemsHtml = filtered.length
    ? (galleryState.mode === 'list'
      ? `<div class="v2-gallery-list">${filtered.map(it => `
          <button type="button" class="v2-gal-row" data-v2-gal-open="${esc(it.id)}">
            <span class="v2-gal-row-thumb">${it.thumb ? `<img class="v2-gal-img" src="${esc(it.thumb)}" alt="" loading="lazy" decoding="async">` : (it.msg.link ? ICONS.external : ICONS.folder)}</span>
            <span class="v2-gal-row-copy"><strong>${esc(it.title)}</strong><small>${esc(it.sub)}</small></span>
            <span class="v2-opt-chev">›</span>
          </button>`).join('')}</div>`
      : `<div class="v2-gallery-grid">${filtered.map(it => `
          <button type="button" class="v2-gal-card" data-v2-gal-open="${esc(it.id)}">
            <span class="v2-gal-thumb">
              ${it.thumb ? `<img class="v2-gal-img" src="${esc(it.thumb)}" alt="" loading="lazy" decoding="async">` : (it.msg.link ? ICONS.external : ICONS.folder)}
              ${it.hasVideo ? '<span class="v2-gal-play" aria-hidden="true">▶</span>' : ''}
            </span>
            <span class="v2-gal-info"><strong>${esc(it.title)}</strong><small>${esc(it.sub)}</small></span>
          </button>`).join('')}</div>`)
    : '<p style="margin:24px 0;text-align:center;color:var(--v2-ink-muted)">No hay elementos para este filtro.</p>';

  body.innerHTML = `
    <div class="v2-gallery-top">
      <label class="v2-search-field">
        ${ICONS.search}
        <input type="search" id="v2-gal-search" placeholder="Buscar texto, archivo o enlace…" value="${esc(galleryState.query)}">
      </label>
      <select class="v2-gallery-period" id="v2-gal-period" aria-label="Filtrar por fecha">
        <option value="today" ${galleryState.period === 'today' ? 'selected' : ''}>Hoy</option>
        <option value="week" ${galleryState.period === 'week' ? 'selected' : ''}>Esta semana</option>
        <option value="month" ${galleryState.period === 'month' ? 'selected' : ''}>Último mes</option>
        <option value="all" ${galleryState.period === 'all' ? 'selected' : ''}>Cualquier fecha</option>
      </select>
    </div>
    <div class="v2-gallery-bar">
      <div class="v2-gallery-filters" role="group" aria-label="Filtrar contenido">
        ${filters.map(([k, lbl]) => `<button type="button" class="v2-pill ${galleryState.filter === k ? 'is-active' : ''}" data-v2-gal-filter="${k}">${lbl}</button>`).join('')}
      </div>
      <div class="v2-gallery-meta">
        <span class="v2-gallery-count">${filtered.length} de ${all.length} elementos</span>
        <div class="v2-segmented" role="group" aria-label="Modo de vista">
          <button type="button" class="v2-seg-btn ${galleryState.mode === 'grid' ? 'is-active' : ''}" data-v2-gal-mode="grid">Mosaico</button>
          <button type="button" class="v2-seg-btn ${galleryState.mode === 'list' ? 'is-active' : ''}" data-v2-gal-mode="list">Lista</button>
        </div>
      </div>
    </div>
    <div class="v2-gallery-scroll">${itemsHtml}</div>
  `;
}

function openSharedGallery(initialFilter = 'all') {
  galleryState.filter = initialFilter;
  const all = collectSharedItems();
  const hasToday = all.some(i => i.isToday);
  const hasWeek = all.some(i => i.isWeek);
  // Default period optimized for speed: "Hoy" when high volume, otherwise "Esta semana"
  galleryState.period = (all.length > 24 && hasToday) ? 'today' : (hasWeek ? 'week' : 'all');
  try { galleryState.mode = localStorage.getItem('via_v2_gallery_view') === 'list' ? 'list' : 'grid'; } catch {}
  const dlg = document.getElementById('v2-gallery-dialog');
  dlg?.classList.add('is-fullscreen');
  renderSharedGallery();
  openDialog('v2-gallery-dialog');
}

function openChannelManageView(peer) {
  document.querySelector('#v2-chat-opts-title').textContent = `Editar canal · ${peer.name}`;
  document.querySelector('#v2-chat-opts-sub').textContent = 'Identidad, difusión para viewers, reacciones y bienvenida';
  const body = document.querySelector('#v2-chat-opts-body');
  const isPub = Boolean(peer.isPublic || peer.visibility === 'public');
  const isBroadcast = peer.broadcastMode !== false;
  const rx = peer.reactions || { enabled: true, allowCustom: true, emojis: ['❤️', '🔥', '👏', '⚡', '🎉', '🙏'] };
  const rxList = Array.isArray(rx.emojis) && rx.emojis.length ? rx.emojis.join(' ') : '❤️ 🔥 👏 ⚡ 🎉 🙏';
  const joinUrl = `${location.origin}/?channel=${encodeURIComponent(peer.id)}${peer.publicToken ? `&token=${encodeURIComponent(peer.publicToken)}` : ''}`;
  body.innerHTML = `
    <div class="v2-ch-form">
      <div class="v2-ch-field">
        <label for="v2-ch-name">Nombre del canal</label>
        <input id="v2-ch-name" class="v2-input" type="text" maxlength="60" value="${esc(peer.name)}" placeholder="Ej. Diseño UX/UI">
      </div>
      <div class="v2-ch-field">
        <label for="v2-ch-desc">Descripción</label>
        <input id="v2-ch-desc" class="v2-input" type="text" maxlength="200" value="${esc(peer.description || '')}" placeholder="De qué trata este canal…">
      </div>
      <div class="v2-ch-field">
        <label>Tipo de canal</label>
        <div class="v2-segmented" role="group" aria-label="Visibilidad del canal">
          <button type="button" class="v2-seg-btn ${!isPub ? 'is-active' : ''}" data-v2-ch-vis="private">Privado E2EE</button>
          <button type="button" class="v2-seg-btn ${isPub ? 'is-active' : ''}" data-v2-ch-vis="public">Público con enlace</button>
        </div>
      </div>
      <div class="v2-perm-row">
        <div>
          <strong>Modo difusión (Viewers)</strong>
          <small>Vos y los admins publican; el resto solo reacciona o dispara acciones habilitadas.</small>
        </div>
        <button type="button" role="switch" id="v2-ch-broadcast" class="v2-switch" aria-checked="${isBroadcast}" data-v2-ch-toggle-switch="broadcast"></button>
      </div>
      <div class="v2-perm-row">
        <div>
          <strong>Reacciones con íconos</strong>
          <small>Permitir que los viewers reaccionen en tus publicaciones.</small>
        </div>
        <button type="button" role="switch" id="v2-ch-rx-enabled" class="v2-switch" aria-checked="${rx.enabled !== false}" data-v2-ch-toggle-switch="reactions"></button>
      </div>
      <div class="v2-ch-field">
        <label for="v2-ch-rx-emojis">Emojis permitidos (separados por espacio)</label>
        <input id="v2-ch-rx-emojis" class="v2-input" type="text" value="${esc(rxList)}" placeholder="❤️ 🔥 👏 ⚡ 🎉 🙏">
      </div>
      <div class="v2-ch-field">
        <label for="v2-ch-welcome">Mensaje de bienvenida (opcional)</label>
        <input id="v2-ch-welcome" class="v2-input" type="text" maxlength="300" value="${esc(peer.welcomeMessage || '')}" placeholder="Ej. ¡Bienvenido al canal! Usá el grupo para comentar.">
      </div>
      <div class="v2-ch-field">
        <label>Enlace de invitación</label>
        <div class="v2-code-box">${esc(joinUrl)}</div>
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px;">
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Volver</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-ch-action="copy-link">Copiar enlace</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-ch-action="save-channel">Guardar cambios</button>
        </div>
      </div>
    </div>`;
}

function openChannelDiscussionView(peer) {
  document.querySelector('#v2-chat-opts-title').textContent = `Conversación · ${peer.name}`;
  document.querySelector('#v2-chat-opts-sub').textContent = 'Grupo de comentarios vinculado para tus viewers';
  const body = document.querySelector('#v2-chat-opts-body');
  const otherChannels = (appState.peers || []).filter(p => p.kind === 'space' && p.id !== peer.id);
  const currentId = peer.discussionGroupId || '';
  body.innerHTML = `
    <div class="v2-ch-form">
      <p style="margin:0;color:var(--v2-ink-soft);font-size:13px;line-height:1.5;">
        En un canal de difusión vos publicás y los suscriptores son <strong>viewers</strong>. Vinculá un grupo de conversación para que puedan debatir y comentar sin ensuciar el feed principal.
      </p>
      <div class="v2-ch-field">
        <label for="v2-ch-discussion-select">Grupo de conversación vinculado</label>
        <select id="v2-ch-discussion-select" class="v2-input">
          <option value="" ${!currentId ? 'selected' : ''}>Sin grupo vinculado</option>
          ${otherChannels.map(ch => `<option value="${esc(ch.id)}" ${currentId === ch.id ? 'selected' : ''}>${esc(ch.name)}${ch.broadcastMode === false ? ' (Conversación)' : ''}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;padding-top:4px;">
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Volver</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-ch-action="create-discussion-group">+ Crear grupo «Comentarios · ${esc(peer.name)}»</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-ch-action="save-discussion">Guardar vínculo</button>
        </div>
      </div>
    </div>`;
}

const HOOK_KIND_LABELS = {
  donation: 'Donación / Propina',
  stream_alert: 'Alerta en stream (OBS)',
  paid_subscription: 'Suscripción paga / VIP',
  custom_reaction: 'Reacción con webhook',
};

function openChannelHooksView(peer) {
  document.querySelector('#v2-chat-opts-title').textContent = `Hooks y acciones · ${peer.name}`;
  document.querySelector('#v2-chat-opts-sub').textContent = 'Donaciones, alertas en stream de video, suscripciones y reacciones programables';
  const body = document.querySelector('#v2-chat-opts-body');
  const hooks = Array.isArray(peer.hooks) ? peer.hooks : [];
  body.innerHTML = `
    <div class="v2-ch-form">
      <div class="v2-opt-list">
        ${hooks.length
          ? hooks.map(h => `
            <div class="v2-member-row" style="align-items:flex-start;gap:10px;">
              <div class="v2-member-meta" style="min-width:0;flex:1;">
                <div class="v2-avatar">${esc(h.triggerEmoji || '⚡')}</div>
                <div style="min-width:0;">
                  <strong>${esc(h.label)} ${h.amountHint ? `<span class="v2-badge-clean">${esc(h.amountHint)}</span>` : ''}</strong>
                  <small>${esc(HOOK_KIND_LABELS[h.kind] || h.kind)}${h.webhookUrl ? ` · ${esc(h.webhookUrl)}` : ' · Evento local en Vía'}</small>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-ch-hook-test="${esc(h.id)}">Probar</button>
                <button type="button" role="switch" class="v2-switch" aria-checked="${h.enabled !== false}" data-v2-ch-hook-toggle="${esc(h.id)}" aria-label="Activar ${esc(h.label)}"></button>
                <button type="button" class="v2-icon-sm" data-v2-ch-hook-del="${esc(h.id)}" title="Eliminar hook" aria-label="Eliminar hook">${ICONS.close}</button>
              </div>
            </div>`).join('')
          : '<p style="margin:0;color:var(--v2-ink-muted);font-size:13px;">Todavía no hay hooks programados. Agregá una donación, alerta de stream OBS, suscripción paga o reacción abajo.</p>'}
      </div>
      <div class="v2-perms-section" style="display:grid;gap:10px;padding:12px;">
        <div class="v2-perms-head" style="padding:0;">Agregar acción / hook programable</div>
        <div class="v2-form-2col" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div class="v2-ch-field">
            <label for="v2-hook-kind">Tipo de acción</label>
            <select id="v2-hook-kind" class="v2-input">
              <option value="donation">🎁 Donación / Propina</option>
              <option value="stream_alert">📺 Alerta en stream de video (OBS)</option>
              <option value="paid_subscription">⭐ Suscripción paga / VIP</option>
              <option value="custom_reaction">⚡ Reacción con webhook</option>
            </select>
          </div>
          <div class="v2-ch-field">
            <label for="v2-hook-label">Etiqueta visible al viewer</label>
            <input id="v2-hook-label" class="v2-input" type="text" maxlength="60" placeholder="Ej. Invitar un café / Alerta en vivo">
          </div>
          <div class="v2-ch-field">
            <label for="v2-hook-amount">Monto o nivel (opcional)</label>
            <input id="v2-hook-amount" class="v2-input" type="text" maxlength="40" placeholder="Ej. $5 USD · VIP">
          </div>
          <div class="v2-ch-field">
            <label for="v2-hook-emoji">Ícono / Emoji</label>
            <input id="v2-hook-emoji" class="v2-input" type="text" maxlength="8" value="🎁" placeholder="🎁">
          </div>
        </div>
        <div class="v2-ch-field">
          <label for="v2-hook-url">Webhook URL destino (opcional — OBS, overlay local o API)</label>
          <input id="v2-hook-url" class="v2-input" type="url" maxlength="400" placeholder="http://127.0.0.1:4455/via-alert o https://...">
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Volver</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-ch-action="add-hook">+ Guardar hook</button>
        </div>
      </div>
    </div>`;
}

function openChannelRecentActionsView(peer) {
  document.querySelector('#v2-chat-opts-title').textContent = `Acciones recientes · ${peer.name}`;
  document.querySelector('#v2-chat-opts-sub').textContent = 'Registro de cambios, permisos y eventos de hooks del canal';
  const body = document.querySelector('#v2-chat-opts-body');
  const actions = Array.isArray(peer.recentActions) ? peer.recentActions : [];
  const fmtAt = ts => {
    try { return new Date(ts).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch { return 'Reciente'; }
  };
  body.innerHTML = `
    <div class="v2-ch-form">
      <div class="v2-opt-list">
        ${actions.length
          ? actions.map(ev => `
            <div class="v2-pin-hist-card" style="align-items:flex-start;">
              <div class="v2-pin-hist-copy">
                <small>${esc(ev.actor || 'Propietario')} · ${esc(fmtAt(ev.at))}</small>
                <strong>${esc(ev.action || 'Evento')}</strong>
                ${ev.detail ? `<small style="color:var(--v2-ink-soft);margin-top:2px;">${esc(ev.detail)}</small>` : ''}
              </div>
            </div>`).join('')
          : '<p style="margin:0;color:var(--v2-ink-muted);font-size:13px;">Aún no hay acciones recientes registradas en este canal. Cada cambio de nombre, vínculo o hook quedará auditado acá.</p>'}
      </div>
      <div style="display:flex;justify-content:flex-start;padding-top:4px;">
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Volver</button>
      </div>
    </div>`;
}

const CHANNEL_PERMS_DEF = [
  { key: 'canPostMessages', label: 'Enviar mensajes', def: true },
  { key: 'canPublishFiles', label: 'Enviar multimedia y archivos', def: true },
  { key: 'canDownloadFiles', label: 'Descargar archivos y medios', def: true },
  { key: 'canDeleteOwn', label: 'Borrar sus propios mensajes', def: true },
  { key: 'canInviteMembers', label: 'Añadir / invitar miembros', def: false },
];

const ADMIN_POWERS_DEF = [
  { key: 'canManageChannel', label: 'Administrar info y fijar mensajes' },
  { key: 'canRemoveMembers', label: 'Expulsar integrantes' },
  { key: 'canManagePermissions', label: 'Editar permisos de usuarios' },
  { key: 'canInviteMembers', label: 'Añadir miembros y enlaces' },
  { key: 'canAddAdmins', label: 'Gestionar administradores' },
  { key: 'canPostMessages', label: 'Enviar mensajes en difusión' },
  { key: 'canPublishFiles', label: 'Enviar multimedia y archivos' },
];

const MEMBER_PERMS_DEF = [
  { key: 'canPostMessages', label: 'Enviar mensajes' },
  { key: 'canPublishFiles', label: 'Enviar multimedia y archivos' },
  { key: 'canDownloadFiles', label: 'Descargar archivos y medios' },
  { key: 'canDeleteOwn', label: 'Borrar sus propios mensajes' },
  { key: 'canInviteMembers', label: 'Añadir / invitar miembros' },
];

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'reader', label: 'Lector' },
];

let editingMemberPermsId = null;
let confirmKickMemberId = null;

function resolveMemberRolePreset(role = 'editor') {
  if (role === 'owner' || role === 'admin') {
    return { canRead: true, canPostMessages: true, canPublishFiles: true, canDownloadFiles: true, canDeleteOwn: true, canInviteMembers: true, canRemoveMembers: true, canManageChannel: true, canManagePermissions: true, canAddAdmins: true };
  }
  if (role === 'reader') {
    return { canRead: true, canPostMessages: false, canPublishFiles: false, canDownloadFiles: true, canDeleteOwn: false, canInviteMembers: false, canRemoveMembers: false, canManageChannel: false, canManagePermissions: false, canAddAdmins: false };
  }
  return { canRead: true, canPostMessages: true, canPublishFiles: true, canDownloadFiles: true, canDeleteOwn: true, canInviteMembers: false, canRemoveMembers: false, canManageChannel: false, canManagePermissions: false, canAddAdmins: false };
}

function resolveMemberUiPerms(mb) {
  const base = resolveMemberRolePreset(mb?.role === 'custom' ? 'editor' : (mb?.role || 'editor'));
  if (mb?.permissions && typeof mb.permissions === 'object') {
    const out = { ...base };
    for (const k of Object.keys(out)) {
      if (typeof mb.permissions[k] === 'boolean') out[k] = mb.permissions[k];
    }
    return out;
  }
  return base;
}

function deriveUiMemberRole(perms = {}, currentRole = '') {
  if (currentRole === 'admin') return 'admin';
  const keys = Object.keys(resolveMemberRolePreset('admin'));
  for (const r of ['admin', 'editor', 'reader']) {
    const preset = resolveMemberRolePreset(r);
    if (keys.every(k => Boolean(perms[k]) === Boolean(preset[k]))) return r;
  }
  return 'custom';
}

function isLimitedAdminMember(mb) {
  if (!mb || mb.role !== 'admin') return false;
  const p = resolveMemberUiPerms(mb);
  return ADMIN_POWERS_DEF.some(def => p[def.key] === false);
}

function resolveChannelDefaultsUi(peer) {
  const src = peer.defaultPermissions || peer.perms || {};
  const out = {};
  for (const d of CHANNEL_PERMS_DEF) {
    out[d.key] = typeof src[d.key] === 'boolean' ? src[d.key] : (peer.broadcastMode ? (d.key === 'canDownloadFiles') : d.def);
  }
  return out;
}

function openChannelMembersView(peer) {
  document.querySelector('#v2-chat-opts-title').textContent = `Permisos e integrantes · ${peer.name}`;
  if (!peer.members) {
    peer.members = [
      { id: 'me', isSelf: true, name: appState.user.name || 'Vos', handle: appState.user.handle ? `@${appState.user.handle}` : '', role: 'owner' },
    ];
  }
  const memberCount = peer.members.length;
  document.querySelector('#v2-chat-opts-sub').textContent = `${memberCount} ${memberCount === 1 ? 'integrante' : 'integrantes'}`;
  const defaults = resolveChannelDefaultsUi(peer);
  peer.defaultPermissions = defaults;
  peer.perms = defaults;

  const isOwnerUser = !peer.remote;
  const selfMember = peer.members.find(m => m.isSelf || m.id === 'me' || (peer.myPeerId && (m.id === peer.myPeerId || m.peerId === peer.myPeerId)));
  const myPerms = peer.myPermissions
    || (selfMember ? resolveMemberUiPerms(selfMember) : null)
    || resolveMemberRolePreset(isOwnerUser ? 'owner' : 'reader');
  const canEditGlobalPerms = isOwnerUser || Boolean(myPerms.canManagePermissions || myPerms.canManageChannel);
  const canEditUsers = isOwnerUser || Boolean(myPerms.canManagePermissions || myPerms.canManageChannel);
  const canEditAdmins = isOwnerUser || Boolean(myPerms.canAddAdmins);
  const canKickUsers = isOwnerUser || Boolean(myPerms.canRemoveMembers || myPerms.canManageChannel);
  const canInvite = isOwnerUser || Boolean(myPerms.canInviteMembers || myPerms.canManageChannel);

  const memberIds = new Set(peer.members.map(m => m.id || m.peerId).filter(Boolean));
  const pairedNotInChannel = appState.peers.filter(p => p.kind === 'person' && !p.isAgent && !memberIds.has(p.id));
  const roleLabel = (mb, hasEx) => {
    if (mb.role === 'admin') return isLimitedAdminMember(mb) ? 'Admin limitado' : 'Admin';
    if (hasEx || mb.role === 'custom') return 'Excepción';
    return ROLE_OPTIONS.find(o => o.value === mb.role)?.label || 'Editor';
  };

  const admins = peer.members.filter(mb => mb.role === 'owner' || mb.role === 'admin');
  const regularMembers = peer.members.filter(mb => mb.role !== 'owner' && mb.role !== 'admin');

  const renderMemberCard = (mb) => {
    const mbId = String(mb.id || mb.peerId || '');
    const isOwnerMb = mb.role === 'owner';
    const isAdminMb = mb.role === 'admin';
    const isSelfMb = Boolean(mb.isSelf || mbId === 'me' || (peer.myPeerId && mbId === peer.myPeerId));
    const canModifyTarget = !isOwnerMb && !isSelfMb && Boolean(mbId) && (isAdminMb ? canEditAdmins : canEditUsers);
    const canKickTarget = !isOwnerMb && !isSelfMb && Boolean(mbId) && (isAdminMb ? canEditAdmins : canKickUsers);
    const canExpand = canModifyTarget || canKickTarget;
    const isConfirmingKick = canKickTarget && confirmKickMemberId === mbId;
    const isExpanded = canExpand && (editingMemberPermsId === mbId || isConfirmingKick);
    const mbPerms = resolveMemberUiPerms(mb);
    const isLimitedAdm = isAdminMb && isLimitedAdminMember(mb);
    const hasCustomDiff = !isOwnerMb && !isAdminMb && CHANNEL_PERMS_DEF.some(def => (mbPerms[def.key] !== false) !== (defaults[def.key] !== false));
    const isExceptionMb = !isOwnerMb && !isAdminMb && Boolean(mb.hasException || mb.role === 'custom' || hasCustomDiff);
    const defsToRender = isAdminMb ? ADMIN_POWERS_DEF : MEMBER_PERMS_DEF;
    const cleanSub = (mb.handle && mb.handle !== 'Propietario' && mb.handle !== mb.name) ? mb.handle : '';
    const rightLabel = isOwnerMb ? 'Propietario' : roleLabel(mb, isExceptionMb);

    const rowInner = `
      <div class="v2-member-meta">
        <div class="v2-avatar">${esc(mb.name.charAt(0).toUpperCase())}</div>
        <div class="v2-member-copy">
          <strong>${esc(mb.name)}</strong>
          ${cleanSub ? `<small>${esc(cleanSub)}</small>` : ''}
        </div>
      </div>
      ${canExpand
        ? `<span class="v2-member-trail">
            <span class="v2-member-role-muted ${(isLimitedAdm || isExceptionMb) ? 'is-accent' : ''}">${esc(rightLabel)}</span>
            <svg class="v2-member-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </span>`
        : `<span class="v2-member-role-muted">${esc(rightLabel)}</span>`}`;

    return `
    <div class="v2-member-card ${isExpanded ? 'is-expanded' : ''}">
      ${canExpand
        ? `<button type="button" class="v2-member-row is-selectable" data-v2-toggle-member-perms="${esc(mbId)}" aria-expanded="${isExpanded}">${rowInner}</button>`
        : `<div class="v2-member-row">${rowInner}</div>`}
      ${isExpanded ? `
        <div class="v2-member-expand" role="group" aria-label="${esc(mb.name)}">
          ${canModifyTarget ? `
            <div class="v2-member-role-bar">
              <span class="v2-member-expand-label">Rol</span>
              <div class="v2-segmented v2-member-role-seg">
                ${ROLE_OPTIONS.filter(o => o.value !== 'admin' || canEditAdmins).map(o => `
                  <button type="button" class="${mb.role === o.value ? 'is-active' : ''}" data-v2-role-pick="${esc(mbId)}" data-v2-role-val="${o.value}">${o.label}</button>`).join('')}
              </div>
            </div>
            <div class="v2-member-perms-list">
              <div class="v2-member-expand-label">${isAdminMb ? 'Poderes de administrador' : 'Permisos'}</div>
              ${defsToRender.map(p => {
                const on = mbPerms[p.key] !== false;
                return `
                  <div class="v2-perm-row is-compact">
                    <strong>${p.label}</strong>
                    <button type="button" role="switch" class="v2-switch" aria-checked="${on}" aria-label="${esc(`${mb.name}: ${p.label}`)}" data-v2-member-perm="${esc(p.key)}" data-v2-member-id="${esc(mbId)}"></button>
                  </div>`;
              }).join('')}
            </div>` : ''}
          ${isConfirmingKick ? `
            <div class="v2-member-kick-confirm">
              <span>¿Expulsar a ${esc(mb.name)}?</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-kick-cancel="${esc(mbId)}">Cancelar</button>
                <button type="button" class="v2-btn v2-btn-glass v2-btn-sm v2-member-kick-btn" data-v2-kick-confirm="${esc(mbId)}">Expulsar</button>
              </div>
            </div>` : `
            <div class="v2-member-expand-foot">
              <div class="v2-member-expand-links">
                ${!isAdminMb && isExceptionMb && canModifyTarget ? `<button type="button" class="v2-link-btn" data-v2-member-perm-reset="${esc(mbId)}">Eliminar excepción</button>` : ''}
                ${isOwnerUser && canModifyTarget ? `<button type="button" class="v2-link-btn" data-v2-transfer-owner="${esc(mbId)}" data-v2-ch-id="${esc(peer.id)}">Transferir propiedad</button>` : ''}
                ${canKickTarget ? `<button type="button" class="v2-link-btn is-danger" data-v2-kick-member="${esc(mbId)}">Expulsar</button>` : ''}
              </div>
              <button type="button" class="v2-link-btn" data-v2-toggle-member-perms="${esc(mbId)}">Listo</button>
            </div>`}
        </div>` : ''}
    </div>`;
  };

  const body = document.querySelector('#v2-chat-opts-body');
  body.innerHTML = `
    <div class="v2-ch-form">
      <div class="v2-perms-section" role="group" aria-label="Qué pueden hacer los miembros en general">
        <div class="v2-perms-head">¿Qué pueden hacer los miembros?</div>
        ${CHANNEL_PERMS_DEF.map(p => {
          const on = defaults[p.key] !== false;
          return `
            <div class="v2-perm-row is-compact ${canEditGlobalPerms ? '' : 'is-disabled'}">
              <strong>${p.label}</strong>
              <button type="button" role="switch" class="v2-switch" aria-checked="${on}" aria-label="${p.label}" data-v2-ch-perm="${p.key}" ${canEditGlobalPerms ? '' : 'disabled'}></button>
            </div>`;
        }).join('')}
      </div>
      ${pairedNotInChannel.length && canInvite ? `
        <div class="v2-perms-section" style="margin-bottom:2px;">
          <div class="v2-perms-head">Equipos vinculados</div>
          ${pairedNotInChannel.map(dp => `
            <div class="v2-member-row">
              <div class="v2-member-meta">
                <div class="v2-avatar">${esc(dp.name.charAt(0).toUpperCase())}</div>
                <div class="v2-member-copy"><strong>${esc(dp.name)}</strong>${dp.handle ? `<small>${esc(dp.handle)}</small>` : ''}</div>
              </div>
              <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-add-peer-to-ch="${esc(dp.id)}" data-v2-ch-id="${esc(peer.id)}">+ Agregar</button>
            </div>`).join('')}
        </div>` : ''}
      <div class="v2-perms-section-label">Administradores (${admins.length})</div>
      <div class="v2-opt-list">
        ${admins.map(renderMemberCard).join('')}
      </div>
      <div class="v2-perms-section-label">Miembros (${regularMembers.length})</div>
      <div class="v2-opt-list">
        ${regularMembers.length
          ? regularMembers.map(renderMemberCard).join('')
          : '<p style="margin:4px 2px;color:var(--v2-ink-muted);font-size:12.5px;">Todavía no hay otros miembros en este grupo.</p>'}
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;padding-top:4px;flex-wrap:wrap;">
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Volver</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-ch-action="open-invite-gen">Enlace / QR</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-ch-action="add-member">+ Invitar integrante</button>
        </div>
      </div>
    </div>`;
}

function openPinnedHistoryModal(peer) {
  const msgs = appState.messages[peer.id] || [];
  const ids = Array.isArray(peer.pinnedIds) ? peer.pinnedIds : (peer.pinnedMsgId ? [peer.pinnedMsgId] : []);
  const pinnedList = ids.map(id => msgs.find(x => x.id === id)).filter(Boolean);
  document.querySelector('#v2-chat-opts-title').textContent = `Mensajes fijados (${pinnedList.length})`;
  document.querySelector('#v2-chat-opts-sub').textContent = `${peer.name} · Tocá "Ir al mensaje" para saltar al feed`;
  const body = document.querySelector('#v2-chat-opts-body');
  if (!pinnedList.length) {
    body.innerHTML = '<p style="color:var(--v2-ink-muted);font-size:13px;">No hay mensajes fijados en esta conversación.</p>';
  } else {
    body.innerHTML = `
      <div class="v2-pin-hist-list">
        ${pinnedList.map((m, idx) => {
          const preview = m.text || m.link?.title || m.file?.name || (m.gif ? 'GIF' : (m.sticker ? 'Sticker' : (m.audio ? 'Nota de voz' : 'Mensaje')));
          const who = m.dir === 'out' ? 'Vos' : peer.name;
          return `
            <div class="v2-pin-hist-card">
              <div class="v2-pin-hist-copy">
                <small>#${idx + 1} · ${esc(who)} · ${esc(m.time || 'Hoy')}</small>
                <strong>${esc(preview)}</strong>
              </div>
              <div class="v2-pin-hist-actions">
                <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-jump-pin="${esc(m.id)}">Ir al mensaje</button>
                <button type="button" class="v2-icon-sm" data-v2-unpin-msg="${esc(m.id)}" title="Desfijar" aria-label="Desfijar">${ICONS.close}</button>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }
  openDialog('v2-chat-options-dialog');
}

function openChatOptionsModal() {
  const peer = appState.peers.find(p => p.id === appState.activePeerId) || appState.peers[0];
  if (!peer) return;
  const isChannel = peer.kind === 'space' || peer.kind === 'channel';
  const isOwner = !peer.remote;
  document.querySelector('#v2-chat-opts-title').textContent = isChannel ? peer.name : 'Opciones de conversación';
  document.querySelector('#v2-chat-opts-sub').textContent = isChannel
    ? `${peer.isPublic || peer.visibility === 'public' ? 'Canal público' : 'Canal privado E2EE'} · ${peer.broadcastMode !== false ? 'Difusión (viewers)' : 'Conversación'}${peer.description ? ` · ${peer.description}` : ''}`
    : (peer.subtitle || '');
  const body = document.querySelector('#v2-chat-opts-body');
  const row = (ic, title, sub, act, danger = false) => `
    <button type="button" class="v2-opt-row ${danger ? 'is-danger' : ''}" data-v2-chat-opt="${act}">
      <span class="v2-opt-icon">${ic}</span>
      <span class="v2-opt-copy"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
      <span class="v2-opt-chev" aria-hidden="true">›</span>
    </button>`;
  const bridgeRow = peer.isAgent && !peer.isDemoAgent ? [`
    <button type="button" class="v2-opt-row" data-v2-action="issue-agent-bridge-token" data-v2-channel-id="${esc(peer.id)}">
      <span class="v2-opt-icon">${ICONS.bolt || ICONS.shield}</span>
      <span class="v2-opt-copy"><strong>Generar comando bridge</strong><small>Conectá este agente a tu equipo con un token de un solo uso</small></span>
      <span class="v2-opt-chev" aria-hidden="true">›</span>
    </button>`] : [];
  const linkedDisc = peer.discussionGroupId ? appState.peers.find(p => p.id === peer.discussionGroupId) : null;
  const hooksCount = Array.isArray(peer.hooks) ? peer.hooks.filter(h => h.enabled !== false).length : 0;
  const actionsCount = Array.isArray(peer.recentActions) ? peer.recentActions.length : 0;
  body.innerHTML = `<div class="v2-opt-list">${
    isChannel
      ? [
          ...bridgeRow,
          row(ICONS.camera || ICONS.gallery, 'Foto del grupo / canal', 'Elegir imagen y recortar en círculo', 'edit-peer-avatar'),
          row(ICONS.sliders, 'Editar canal', 'Cambiar nombre, descripción, tipo, modo difusión y bienvenida', 'group-manage'),
          ...(isOwner && !roomsInfoFor(peer)?.roster?.length ? [row(ICONS.chat || ICONS.copy, 'Salas', peer.rooms?.length ? `${peer.rooms.length} sala${peer.rooms.length === 1 ? '' : 's'} · Nueva sala` : 'Dividí el canal en sub-conversaciones por tema', 'group-rooms')] : []),
          row(ICONS.chat || ICONS.copy, 'Conversación (comentarios)', linkedDisc ? `Vinculado a «${linkedDisc.name}»` : 'Añadir un grupo de chat para comentarios de viewers', 'group-discussion'),
          ...(appState.labs === true ? [row(ICONS.bolt || ICONS.shield, 'Reacciones y hooks programables', hooksCount ? `${hooksCount} hook${hooksCount === 1 ? '' : 's'} activo${hooksCount === 1 ? '' : 's'} (donaciones, stream, VIP)` : 'Donaciones, alertas en stream de video, suscripciones y reacciones', 'group-hooks')] : []),
          row(ICONS.qr, 'Enlaces de invitación (QR)', 'Agregar por @usuario, URL Vía o crear link/QR temporal', 'group-invites'),
          row(ICONS.shield, 'Administradores y suscriptores', `${(peer.members?.length || 1)} integrante${(peer.members?.length || 1) === 1 ? '' : 's'} · Roles y permisos E2EE`, 'group-members'),
          row(ICONS.activity || ICONS.upload, 'Acciones recientes', actionsCount ? `${actionsCount} evento${actionsCount === 1 ? '' : 's'} registrados en este canal` : 'Historial de cambios, permisos y eventos de hooks', 'group-recent'),
          row(ICONS.gallery, 'Contenido compartido', 'Archivos, imágenes, videos y enlaces de este canal', 'open-gallery'),
          row(ICONS.sliders, 'Preferencias del grupo / canal', 'Autoplay, precarga, QuickLook, avisos y privacidad', 'open-settings-chat'),
          row(ICONS.download, 'Exportar feed (JSON + ZIP)', 'Descarga feed.json y la multimedia empaquetada juntos en un ZIP', 'export-feed'),
          row(ICONS.trash, 'Eliminar todo el feed', isOwner ? 'Vacía todos los mensajes y archivos de este canal (sos propietario)' : 'Borra los mensajes de este canal solo para vos', 'clear-feed', true),
          row(ICONS.trash, 'Eliminar canal', 'Quita este canal de tus conversaciones', 'delete-channel', true),
        ].join('')
      : [
          ...bridgeRow,
          row(ICONS.gallery, 'Contenido compartido', 'Archivos, imágenes, videos y enlaces de este chat', 'open-gallery'),
          row(ICONS.upload, 'Historial de envíos', 'Transferencias y textos de esta conversación', 'open-activity'),
          row(ICONS.download, 'Exportar feed (JSON + ZIP)', 'Descarga feed.json y la multimedia empaquetada juntos en un ZIP', 'export-feed'),
          // chat.backfill lives in the desktop core only (Android and the browser have no history request).
          ...(appState.coreConnected && !window.viaAndroidCore && !window.viaBrowserCore?.active ? [row(ICONS.copy, 'Recuperar historial del contacto', 'Pedí a este equipo los mensajes que conserva', 'backfill')] : []),
          row(ICONS.qr, 'Compartir e invitar', 'Agregar por @usuario, crear un QR o gestionar enlaces', 'open-invite'),
          row(ICONS.sliders, 'Preferencias de este chat', 'Recepción automática, avisos y notas pendientes', 'open-settings-chat'),
          row(ICONS.trash, 'Eliminar todo el feed', 'Vacía los mensajes de esta conversación (para vos o para todos)', 'clear-feed', true),
        ].join('')
  }</div>`;
  openDialog('v2-chat-options-dialog');
}

function openClearFeedConfirmView(peer) {
  if (!peer) return;
  const isChannel = peer.kind === 'space';
  const isOwner = !peer.remote;
  const count = (appState.messages[peer.id] || []).length;
  document.querySelector('#v2-chat-opts-title').textContent = `Eliminar todo · ${peer.name}`;
  document.querySelector('#v2-chat-opts-sub').textContent = `${count} publicación${count === 1 ? '' : 'es'} en este feed`;
  const body = document.querySelector('#v2-chat-opts-body');
  const note = isChannel
    ? (isOwner
      ? 'Sos propietario de este canal: esta acción eliminará todos los mensajes y archivos guardados en el canal.'
      : 'No sos propietario de este canal: los mensajes se borrarán únicamente para vos en este equipo.')
    : 'Podés vaciar el historial solo en este equipo o solicitar el borrado también para tus mensajes enviados.';
  body.innerHTML = `
    <div class="v2-subpanel" style="display:flex;flex-direction:column;gap:14px;">
      <p style="margin:0;color:var(--ink-soft);font-size:13px;line-height:1.5;">${esc(note)}</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="back-opts">← Cancelar</button>
        ${isChannel
          ? `<button type="button" class="v2-btn v2-btn-danger v2-btn-sm" data-v2-chat-opt="${isOwner ? 'confirm-clear-all' : 'confirm-clear-self'}">${isOwner ? 'Eliminar todo del canal' : 'Borrar todo para mí'}</button>`
          : `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-chat-opt="confirm-clear-self">Borrar solo para mí</button><button type="button" class="v2-btn v2-btn-danger v2-btn-sm" data-v2-chat-opt="confirm-clear-all">Borrar para todos</button>`}
      </div>
    </div>
  `;
}

function executeClearFeed(peer, forEveryone = false) {
  if (!peer) return;
  const isChannel = peer.kind === 'space';
  const isOwner = !peer.remote;
  appState.messages[peer.id] = [];
  peer.preview = '';
  peer.unread = 0;
  feedVideoPlayer?.stop?.();
  renderCurrentTab();
  if (appState.coreConnected && window.ViaCoreApi) {
    const payload = isChannel
      ? { channelId: peer.id, forEveryone: Boolean(isOwner && forEveryone) }
      : { peerId: peer.id, forEveryone: Boolean(forEveryone) };
    window.ViaCoreApi.callCoreAction('chat.clear', payload)
      .then((res) => {
        showToast(isChannel
          ? (isOwner ? `Canal vaciado (${res?.deletedMessages ?? 0} mensajes, ${res?.deletedFiles ?? 0} archivos)` : 'Mensajes borrados para vos')
          : (forEveryone ? 'Conversación vaciada para todos' : 'Conversación vaciada para vos'));
        return tryLoadLiveState();
      })
      .catch((err) => showToast(err?.message || 'No se pudo vaciar el feed'));
  } else {
    showToast(forEveryone ? 'Feed vaciado' : 'Feed borrado para vos');
  }
}

function buildClientZipBlob(entries) {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let count = 0;
  for (const e of entries) {
    if (!e?.name) continue;
    const nameBytes = enc.encode(e.name);
    const dataBytes = e.data instanceof Uint8Array ? e.data : enc.encode(String(e.data ?? ''));
    const crc = crc32(dataBytes);
    const sz = dataBytes.length;
    const lfh = new DataView(new ArrayBuffer(30));
    lfh.setUint32(0, 0x04034b50, true);
    lfh.setUint16(4, 20, true);
    lfh.setUint16(6, 0x0800, true);
    lfh.setUint32(14, crc, true);
    lfh.setUint32(18, sz, true);
    lfh.setUint32(22, sz, true);
    lfh.setUint16(26, nameBytes.length, true);
    localParts.push(new Uint8Array(lfh.buffer), nameBytes, dataBytes);

    const cdh = new DataView(new ArrayBuffer(46));
    cdh.setUint32(0, 0x02014b50, true);
    cdh.setUint16(4, 20, true);
    cdh.setUint16(6, 20, true);
    cdh.setUint16(8, 0x0800, true);
    cdh.setUint32(16, crc, true);
    cdh.setUint32(20, sz, true);
    cdh.setUint32(24, sz, true);
    cdh.setUint16(28, nameBytes.length, true);
    cdh.setUint32(42, offset, true);
    centralParts.push(new Uint8Array(cdh.buffer), nameBytes);

    offset += 30 + nameBytes.length + sz;
    count++;
  }
  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, count, true);
  eocd.setUint16(10, count, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd.buffer)], { type: 'application/zip' });
}

async function exportCurrentFeedZip(peer) {
  if (!peer) return;
  const isChannel = peer.kind === 'space';
  const slug = String(peer.name || peer.id || 'feed').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'feed';
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fallbackName = `via-${slug}-${stamp}.zip`;
  showToast('Empaquetando JSON + multimedia en ZIP…');

  const triggerDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (appState.coreConnected && window.ViaCoreApi) {
    try {
      const tok = window.ViaCoreApi.getOwnerToken?.() || '';
      const qs = isChannel ? `channelId=${encodeURIComponent(peer.id)}` : `peerId=${encodeURIComponent(peer.id)}`;
      const res = await fetch(`/api/export-feed?${qs}`, {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const disp = res.headers.get('content-disposition') || '';
      const fnMatch = disp.match(/filename="([^"]+)"/i);
      const blob = await res.blob();
      triggerDownload(blob, fnMatch?.[1] || fallbackName);
      showToast('Exportación descargada (JSON + ZIP multimedia)');
      return;
    } catch (err) {
      showToast(`Usando exportación local (${err?.message || 'sin servidor'})`);
    }
  }

  // Pure-JS client-side fallback (Web / offline mode)
  const msgs = appState.messages[peer.id] || [];
  const zipEntries = [];
  const serialized = [];
  let mediaIdx = 0;
  for (const m of msgs) {
    const mediaRefs = [];
    const candidates = [m.file?.url, m.audio?.url, m.link?.image].filter(u => typeof u === 'string' && /^(blob:|data:|\/api\/)/i.test(u));
    for (const u of candidates) {
      try {
        const r = await fetch(u);
        if (!r.ok) continue;
        const buf = new Uint8Array(await r.arrayBuffer());
        const ct = r.headers.get('content-type') || '';
        const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : ct.includes('mp4') ? 'mp4' : ct.includes('webm') ? 'webm' : 'jpg';
        const pathInZip = `media/item-${++mediaIdx}.${ext}`;
        zipEntries.push({ name: pathInZip, data: buf });
        mediaRefs.push(pathInZip);
      } catch {}
    }
    serialized.push({
      id: m.id,
      time: m.time || '',
      author: m.author || '',
      dir: m.dir || '',
      text: m.text || '',
      pinned: Boolean(m.pinned),
      reactions: m.reactions || null,
      link: m.link || null,
      mediaRefs,
    });
  }
  const payload = {
    schema: 'via.feed.export/1',
    exportedAt: new Date().toISOString(),
    kind: isChannel ? 'channel' : 'direct',
    id: peer.id,
    name: peer.name,
    counts: { messages: serialized.length, packagedMedia: zipEntries.length },
    messages: serialized,
  };
  const zipBlob = buildClientZipBlob([
    { name: 'feed.json', data: JSON.stringify(payload, null, 2) },
    ...zipEntries,
  ]);
  triggerDownload(zipBlob, fallbackName);
  showToast('Exportación descargada (JSON + ZIP multimedia)');
}

const DIRECTORY_CONTACTS = [];

const inviteGenState = {
  targetPeerId: null,
  dirScope: 'lan', // 'lan' | 'all'
  dirQuery: '',
  mode: 'once', // 'once' | 'time' | 'uses'
  ttl: '24h',   // '15m' | '1h' | '24h' | '7d'
  uses: 5,      // 1 | 5 | 10 | 25
  role: 'member', // 'member' | 'reader' (never 'admin' via invite link)
  selectedToken: null, // immutable minted link currently inspected (null = creation form)
  activeLinks: [],
  liveQrDataUrl: '',
  liveQrUrl: '',
  liveQrKind: '', // 'pair' | 'passport'
  liveQrLoading: false,
  liveQrError: '',
};

function makeInviteToken() {
  const bytes = new Uint8Array(6);
  try { crypto.getRandomValues(bytes); } catch { for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256); }
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function renderQrSvg(text) {
  // Deterministic 25x25 high-density QR-style matrix with 3 finder patterns + subtle center Vía mark
  const n = 25;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const isCenter = (r, c) => r >= 10 && r <= 14 && c >= 10 && c <= 14;
  const finderBit = (r, c) => {
    const lr = r >= n - 7 ? r - (n - 7) : r;
    const lc = c >= n - 7 ? c - (n - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    return lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
  };
  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (isCenter(r, c)) continue;
      let on = false;
      if (isFinder(r, c)) on = finderBit(r, c);
      else if (r === 7 || c === 7 || (r === n - 8 && c < 8) || (c === n - 8 && r < 8)) on = false;
      else {
        hash = Math.imul(hash ^ (r * 31 + c * 17 + 7), 16777619) >>> 0;
        on = (hash & 1) === 1;
      }
      if (on) rects += `<rect x="${c}" y="${r}" width="0.92" height="0.92" rx="0.24" fill="#0b1208"/>`;
    }
  }
  const badge = '<rect x="10.2" y="10.2" width="4.6" height="4.6" rx="1.2" fill="#a3e635"/><path d="M11.4 11.7 12.5 13.7 13.6 11.7" fill="none" stroke="#0b1208" stroke-width="0.65" stroke-linecap="round" stroke-linejoin="round"/>';
  return `<svg viewBox="0 0 ${n} ${n}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Código QR de invitación">${rects}${badge}</svg>`;
}

function buildInviteUrlForToken(token) {
  const base = `${location.origin}/?join=${encodeURIComponent(inviteGenState.targetPeerId || appState.user.handle || 'via')}&tok=${token}`;
  if (inviteGenState.mode === 'once') return `${base}&uses=1`;
  if (inviteGenState.mode === 'time') return `${base}&exp=${inviteGenState.ttl}`;
  return `${base}&uses=${inviteGenState.uses}`;
}

function describeInvitePolicy() {
  const roleMap = { member: 'Miembro', reader: 'Lector' };
  const roleTag = inviteGenState.targetPeerId ? ` · Rol ${roleMap[inviteGenState.role] || 'Miembro'}` : '';
  if (inviteGenState.mode === 'once') return `Única vez (1 uso)${roleTag}`;
  if (inviteGenState.mode === 'time') {
    const tMap = { '15m': '15 min', '1h': '1 hora', '24h': '24 horas', '7d': '7 días' };
    return `Vence en ${tMap[inviteGenState.ttl] || '24 horas'}${roleTag}`;
  }
  return `Hasta ${inviteGenState.uses} ${inviteGenState.uses === 1 ? 'uso' : 'usos'}${roleTag}`;
}

function getFilteredInviteContacts() {
  const q = (inviteGenState.dirQuery || '').trim().toLowerCase();
  if (appState.coreConnected || !appState.demoMode) {
    const source = inviteGenState.dirScope === 'lan'
      ? (Array.isArray(appState.liveNearby) ? appState.liveNearby : []).map(d => ({
          id: d.id,
          handle: d.handle ? `@${String(d.handle).replace(/^@+/, '')}` : '',
          name: d.name || d.person || 'Equipo cercano',
          hint: d.host ? `Wi-Fi local · ${d.host}:${d.port || 47437}` : 'Wi-Fi local · Disponible ahora',
          scope: 'lan',
          online: true,
        }))
      : (Array.isArray(appState.peers) ? appState.peers : [])
          .filter(p => p.kind === 'person')
          .map(p => ({
            id: p.id,
            handle: p.handle ? `@${String(p.handle).replace(/^@+/, '')}` : '',
            name: p.name || 'Equipo vinculado',
            hint: p.online ? 'Equipo vinculado · En línea' : 'Equipo vinculado',
            scope: 'contacts',
            online: Boolean(p.online),
          }));
    return source.filter(c => !q || c.handle.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
  }
  return DIRECTORY_CONTACTS.filter(c => {
    if (inviteGenState.dirScope === 'lan' && c.scope !== 'lan') return false;
    if (q && !c.handle.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

async function loadRealInviteQr(preferPair = false) {
  if (!appState.coreConnected || !window.ViaCoreApi) return;
  inviteGenState.liveQrLoading = true;
  inviteGenState.liveQrError = '';
  renderInviteModalBody();
  try {
    if (preferPair) {
      const pairRes = await window.ViaCoreApi.callCoreAction('pair.invite', {});
      if (pairRes?.qr && pairRes?.url) {
        inviteGenState.liveQrDataUrl = pairRes.qr;
        inviteGenState.liveQrUrl = pairRes.url;
        inviteGenState.liveQrKind = 'pair';
        inviteGenState.liveQrLoading = false;
        renderInviteModalBody();
        return;
      }
    }
    const passRes = await window.ViaCoreApi.callCoreAction('via.passport', {});
    const handle = String(appState.user?.handle || '').replace(/^@+/, '');
    if (!passRes?.qr && handle && /^https?:$/.test(location.protocol)) {
      // In the browser: the invite link of this site, drawn as a real QR by the site.
      const link = `${location.origin}/@${handle}`;
      const r = await fetch(`/api/qr?text=${encodeURIComponent(link)}`).then((x) => x.json()).catch(() => null);
      if (r?.qr) {
        inviteGenState.liveQrDataUrl = r.qr;
        inviteGenState.liveQrUrl = link;
        inviteGenState.liveQrKind = 'passport';
      }
    } else if (passRes?.qr) {
      inviteGenState.liveQrDataUrl = passRes.qr;
      inviteGenState.liveQrUrl = passRes.connectUri || passRes.uri || '';
      inviteGenState.liveQrKind = 'passport';
    }
  } catch (err) {
    inviteGenState.liveQrError = err?.message || 'No se pudo generar el QR real';
  } finally {
    inviteGenState.liveQrLoading = false;
    renderInviteModalBody();
  }
}

function renderInviteModalBody() {
  const body = document.querySelector('#v2-invite-body');
  if (!body) return;
  const targetPeer = inviteGenState.targetPeerId ? appState.peers.find(p => p.id === inviteGenState.targetPeerId) : null;
  document.querySelector('#v2-invite-title').textContent = targetPeer ? `Invitar a ${targetPeer.name}` : 'Conectar';
  const selectedLink = inviteGenState.selectedToken
    ? inviteGenState.activeLinks.find(x => x.token === inviteGenState.selectedToken) || null
    : null;
  const q = (inviteGenState.dirQuery || '').trim();
  const isViaUrl = /^(?:via:\/\/|https?:\/\/)/i.test(q);
  const extractedHandle = isViaUrl
    ? (q.match(/[?&](?:join|user|handle|invite)=([^&]+)/i)?.[1] || q.split('/').filter(Boolean).pop() || 'contacto')
    : q.replace(/^@/, '');
  const dirMatches = getFilteredInviteContacts();
  const fallbackInviteUrl = `${viaSiteOrigin()}/?invite=@${encodeURIComponent(String(appState.user?.handle || 'via').replace(/^@+/, ''))}`;

  body.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <button type="button" class="v2-btn v2-btn-accent" data-v2-action="scan-qr" style="width:100%;justify-content:center;min-height:48px;font-size:15px;font-weight:700;">
        ${ICONS.camera} Escanear QR con la cámara
      </button>

      <div class="v2-inv-grid">
        <div class="v2-inv-col">
          <div class="v2-inv-panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="v2-inv-field-lbl">Tu código QR</span>
              ${appState.coreConnected ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-inv-act="real-pair-qr" title="Actualizar QR">${ICONS.qr} Actualizar</button>` : ''}
            </div>
            ${inviteGenState.liveQrError ? `<p class="v2-inv-hint" style="color:var(--v2-danger);">${esc(inviteGenState.liveQrError)}</p>` : ''}
            <div class="v2-inv-qr-card" style="border-top:0;padding-top:4px;">
              <div class="v2-inv-qr-box" id="v2-inv-qr-box">
                ${inviteGenState.liveQrDataUrl
                  ? `<img src="${esc(inviteGenState.liveQrDataUrl)}" alt="Tu código QR de Vía">`
                  : renderQrSvg(inviteGenState.liveQrUrl || selectedLink?.url || fallbackInviteUrl)}
              </div>
              <div class="v2-inv-qr-meta">
                <div class="v2-inv-actions" style="width:100%;">
                  <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-inv-act="${appState.coreConnected ? 'copy-live-link' : 'copy-link'}" style="flex:1;justify-content:center;">${ICONS.copy} Copiar link</button>
                  <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="invite-friends" style="flex:1;justify-content:center;">${ICONS.userPlus} Invitar</button>
                </div>
              </div>
            </div>
          </div>
          ${Array.isArray(appState.pairings) && appState.pairings.length ? `
            <div class="v2-inv-active-list">
              <div class="v2-perms-head">Solicitudes (${appState.pairings.length})</div>
              ${appState.pairings.map(pr => `
                <div class="v2-inv-active-row">
                  <div>
                    <strong>${esc(pr.peer?.name || 'Nuevo equipo')} · ${esc(pr.code)}</strong>
                    <small>Confirmá este código</small>
                  </div>
                  <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-pair-accept="${esc(pr.id)}::${esc(pr.code)}">Aprobar</button>
                </div>`).join('')}
            </div>` : ''}
        </div>

        <div class="v2-inv-col">
          <div class="v2-inv-dir-box">
            <div class="v2-search-field" style="width:100%;">
              ${ICONS.search}
              <input type="search" id="v2-inv-dir-input" placeholder="Buscar @usuario o pegar link" value="${esc(q)}" autocomplete="off">
            </div>
            <div class="v2-inv-dir-list" id="v2-inv-dir-list">
              ${q && !dirMatches.some(c => c.handle.toLowerCase() === `@${extractedHandle.toLowerCase()}`) ? `
                <div class="v2-inv-dir-row">
                  <div>
                    <strong>@${esc(decodeURIComponent(extractedHandle))}</strong>
                    <small>${isViaUrl ? 'Link detectado' : 'Agregar a tus chats'}</small>
                  </div>
                  <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-inv-add="${esc(decodeURIComponent(extractedHandle))}">Agregar</button>
                </div>` : ''}
              ${dirMatches.map(c => `
                <div class="v2-inv-dir-row">
                  <div><strong>${esc(c.name)} ${c.handle ? `<span style="color:var(--v2-ink-muted);font-weight:500;">${esc(c.handle)}</span>` : ''}</strong><small>${esc(c.hint)}</small></div>
                  <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-inv-add="${esc((c.handle || c.name).replace(/^@/, ''))}">Agregar</button>
                </div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderInviteDirListOnly() {
  const list = document.getElementById('v2-inv-dir-list');
  if (!list) return;
  const q = (inviteGenState.dirQuery || '').trim();
  const isViaUrl = /^(?:via:\/\/|https?:\/\/)/i.test(q);
  const extractedHandle = isViaUrl
    ? (q.match(/[?&](?:join|user|handle)=([^&]+)/i)?.[1] || q.split('/').filter(Boolean).pop() || 'contacto')
    : q.replace(/^@/, '');
  const dirMatches = getFilteredInviteContacts();
  list.innerHTML = `
    ${q && !dirMatches.some(c => c.handle.toLowerCase() === `@${extractedHandle.toLowerCase()}`) ? `
      <div class="v2-inv-dir-row">
        <div>
          <strong>@${esc(decodeURIComponent(extractedHandle))}</strong>
          <small>${isViaUrl ? 'URL Vía detectada · Listo para vincular E2EE' : 'Agregar usuario directo como Miembro'}</small>
        </div>
        <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-inv-add="${esc(decodeURIComponent(extractedHandle))}">Agregar</button>
      </div>` : ''}
    ${dirMatches.map(c => {
      const targetCh = inviteGenState.targetPeerId ? appState.peers.find(p => p.id === inviteGenState.targetPeerId && (p.kind === 'space' || p.kind === 'channel')) : null;
      const isDirectPeer = Boolean(targetCh && c.id && c.scope === 'contacts');
      return `
      <div class="v2-inv-dir-row">
        <div><strong>${esc(c.name)} <span style="color:var(--v2-ink-muted);font-weight:500;">${esc(c.handle)}</span></strong><small>${esc(c.hint)}</small></div>
        ${isDirectPeer
          ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-add-peer-to-ch="${esc(c.id)}" data-v2-ch-id="${esc(targetCh.id)}">+ Agregar</button>`
          : `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-inv-add="${esc(c.handle.replace(/^@/, '') || c.name)}">Agregar</button>`}
      </div>`;
    }).join('')}
  `;
}

document.addEventListener('input', (ev) => {
  if (ev.target?.id === 'v2-inv-dir-input') {
    inviteGenState.dirQuery = ev.target.value;
    renderInviteDirListOnly();
  }
});

let obQrPollTimer = null;
function stopOnboardingQrPoll() {
  if (obQrPollTimer) {
    clearInterval(obQrPollTimer);
    obQrPollTimer = null;
  }
}

function openOnboardingModal() {
  stopOnboardingQrPoll();
  const dlg = document.getElementById('v2-onboarding-dialog');
  const body = document.getElementById('v2-ob-body');
  const titleEl = document.getElementById('v2-ob-title');
  if (!dlg || !body) return;
  const isLocalNative = hasLocalCore();
  const obIsPhone = Boolean(window.ViaAndroidApp?.openNativeQrScanner);
  const qs = new URLSearchParams(location.search || '');
  const inviterRaw = String(qs.get('invite') || qs.get('add') || '').trim().replace(/^@+/, '').replace(/[^a-z0-9._-]/gi, '').slice(0, 24);
  if (titleEl) titleEl.textContent = inviterRaw ? `@${inviterRaw} te invitó a Vía` : 'Bienvenido a Vía';
  // Only a real account's nick is offered; the demo profile ("ana") must never prefill someone's new account.
  const realUser = appState.coreConnected && !appState.demoMode;
  const curNick = (realUser && appState.user?.handle && !/^(usuario|local|via-?demo)$/i.test(appState.user.handle)) ? appState.user.handle : '';
  const curName = (realUser && appState.user?.name && appState.user.name !== appState.user.device && !/^(este equipo|usuario)$/i.test(appState.user.name)) ? appState.user.name : '';
  const curDevice = appState.user?.device && appState.user.device !== 'Este equipo' ? appState.user.device : '';

  body.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="padding:16px;border-radius:16px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:12px;">
        <div>
          <strong style="font-size:14.5px;color:var(--v2-ink);display:block;">${isLocalNative ? 'Crear una cuenta nueva' : 'Empezar ahora'}</strong>
          <small style="font-size:12.5px;color:var(--v2-ink-muted);">Elegí cómo te van a encontrar. Tu cuenta se crea en este equipo, sin teléfono ni correo, y tu @apodo queda reservado para vos. ${isLocalNative ? 'Para poder recuperarla en otro equipo, protegela después en Seguridad.' : 'Este navegador puede tener la única llave de tu cuenta. Si borrás sus datos, podés perder tu @apodo para siempre.'}</small>
        </div>
        <form id="v2-ob-form" style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span id="v2-ob-ava" style="width:36px;height:36px;border-radius:50%;background:var(--v2-accent);color:var(--v2-accent-ink,#0a0f05);display:grid;place-items:center;font-weight:800;font-size:15px;flex-shrink:0;">${esc((curName || curNick || 'V').charAt(0).toUpperCase())}</span>
            <input type="text" id="v2-ob-nick" class="v2-input" placeholder="@tu-apodo" value="${esc(curNick)}" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Tu @apodo" style="flex:1;min-width:0;">
          </div>
          ${isLocalNative ? `<input type="text" id="v2-ob-name" class="v2-input" placeholder="Tu nombre (opcional)" value="${esc(curName)}" maxlength="40" autocomplete="name" aria-label="Tu nombre">` : ''}
          <small id="v2-ob-hint" style="font-size:12px;color:var(--v2-ink-muted);min-height:15px;">Letras, números, punto, guion o guion bajo (2 a 24).</small>
          <button type="submit" class="v2-btn v2-btn-accent" id="v2-ob-submit">Empezar →</button>
        </form>
      </div>

      <div style="padding:16px;border-radius:16px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:10px;${isLocalNative ? 'order:-1;' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;${isLocalNative ? 'flex-wrap:wrap;' : ''}">
          <div>
            <strong style="font-size:14px;color:var(--v2-ink);display:block;">Ya uso Vía en otro equipo</strong>
            <small style="font-size:12.5px;color:var(--v2-ink-muted);">${!isLocalNative ? 'Escaneá este QR desde Vía en tu celular o computadora.'
              : obIsPhone ? 'En tu computadora abrí Ajustes → Mis equipos → Vincular un celular, y escaneá el código que aparece.'
              : 'Mostrá un código y escanealo con tu celular: Ajustes → Mis equipos → Vincular una computadora.'}</small>
          </div>
          <button type="button" class="v2-btn ${isLocalNative ? 'v2-btn-accent' : 'v2-btn-glass v2-btn-sm'}" id="v2-ob-qr-btn">${!isLocalNative ? 'Ver QR' : obIsPhone ? 'Escanear el QR de la computadora' : 'Mostrar el código para mi celular'}</button>
        </div>
        ${isLocalNative ? `<form id="v2-ob-link-form" style="display:flex;gap:8px;">
          <input type="text" id="v2-ob-link" class="v2-input" placeholder="via://… o @apodo" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Enlace del otro equipo" style="flex:1;min-width:0;">
          <button type="submit" class="v2-btn v2-btn-glass v2-btn-sm">Vincular</button>
        </form>` : ''}
        <div id="v2-ob-qr-stage" hidden style="display:flex;flex-direction:column;align-items:center;gap:8px;padding-top:6px;"></div>
      </div>

      <div class="v2-ob-recover">
        <button type="button" class="v2-ob-recover-toggle" id="v2-ob-recover-toggle" aria-expanded="false">
          <span><strong>Recuperar mi cuenta</strong><small>Con tu @apodo, tu frase y un código del autenticador.</small></span>
          <span aria-hidden="true">›</span>
        </button>
        <form id="v2-ob-recover-form" hidden>
          <input type="text" id="v2-ob-rec-nick" class="v2-input" placeholder="@tu-apodo" autocomplete="username" autocapitalize="off" spellcheck="false" aria-label="Tu @apodo">
          <input type="password" id="v2-ob-rec-phrase" class="v2-input" placeholder="Tu frase de recuperación" autocomplete="current-password" aria-label="Tu frase de recuperación">
          <input type="text" id="v2-ob-rec-code" class="v2-input" placeholder="Código de 6 dígitos" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="Código del autenticador">
          <small id="v2-ob-rec-hint" class="v2-ob-rec-hint" role="status"></small>
          <button type="submit" class="v2-btn v2-btn-accent" id="v2-ob-rec-submit">Recuperar</button>
        </form>
      </div>

      ${!isLocalNative ? `
        <div style="display:flex;justify-content:center;padding-top:2px;">
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" id="v2-ob-demo-btn" style="font-size:12.5px;color:var(--v2-ink-muted);">Explorar primero en modo demo</button>
        </div>
      ` : ''}
    </div>`;

  dlg.addEventListener('close', () => { stopOnboardingQrPoll(); stopAccountLinkPoll(); }, { once: true });

  const nickIn = body.querySelector('#v2-ob-nick');
  const nameIn = body.querySelector('#v2-ob-name');
  const avaEl = body.querySelector('#v2-ob-ava');
  const hintEl = body.querySelector('#v2-ob-hint');
  const cleanNick = value => String(value || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  const updateAvatar = () => {
    const c = String(nameIn?.value || '').trim() || cleanNick(nickIn?.value);
    if (avaEl) avaEl.textContent = (c.charAt(0) || 'V').toUpperCase();
  };
  nickIn?.addEventListener('input', () => {
    const c = cleanNick(nickIn.value);
    if (hintEl) hintEl.textContent = c ? `Te van a encontrar como @${c}` : 'Letras, números, punto, guion o guion bajo (2 a 24).';
    updateAvatar();
  });
  nameIn?.addEventListener('input', updateAvatar);

  const recForm = body.querySelector('#v2-ob-recover-form');
  body.querySelector('#v2-ob-recover-toggle')?.addEventListener('click', ev => {
    const open = recForm.hidden;
    recForm.hidden = !open;
    ev.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) body.querySelector('#v2-ob-rec-nick')?.focus();
  });
  recForm?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const nick = cleanNick(body.querySelector('#v2-ob-rec-nick')?.value);
    const phrase = String(body.querySelector('#v2-ob-rec-phrase')?.value || '');
    const code = String(body.querySelector('#v2-ob-rec-code')?.value || '').replace(/\D/g, '');
    const hint = body.querySelector('#v2-ob-rec-hint');
    const btn = body.querySelector('#v2-ob-rec-submit');
    if (!nick || !phrase || code.length !== 6) { hint.textContent = 'Completá tu @apodo, tu frase y los 6 dígitos del autenticador.'; return; }
    btn.disabled = true; hint.textContent = 'Verificando… puede tardar unos segundos.';
    try {
      if (isLocalNative) await window.ViaCoreApi.callCoreAction('account.recover', { nick, phrase, code });
      else await window.ViaCoreApi.recoverWebAccount({ nick, phrase, code });
      await tryLoadLiveState();
      try { localStorage.setItem('via_v2_onboarded', '1'); } catch {}
      closeDialog('v2-onboarding-dialog');
      renderCurrentTab();
      showToast(`Bienvenido de nuevo, @${nick}`);
    } catch (err) {
      hint.textContent = err?.message || 'No se pudo recuperar la cuenta.';
      btn.disabled = false;
    }
  });

  body.querySelector('#v2-ob-link-form')?.addEventListener('submit', ev => {
    ev.preventDefault();
    const raw = String(body.querySelector('#v2-ob-link')?.value || '').trim();
    if (!raw) { body.querySelector('#v2-ob-link')?.focus(); return; }
    if (/^via:\/\/account-link/i.test(raw)) { void startAccountJoin(raw); return; }
    try { localStorage.setItem('via_v2_onboarded', '1'); } catch {}
    closeDialog('v2-onboarding-dialog');
    if (/^via:\/\//i.test(raw)) handleViaUri(raw);
    else handleScannedQrPayload(raw);
  });

  body.querySelector('#v2-ob-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const raw = String(nickIn?.value || '').trim();
    const btn = body.querySelector('#v2-ob-submit');
    if (!raw) { nickIn?.focus(); return; }
    if (isLocalNative && cleanNick(raw).length < 2) {
      if (hintEl) hintEl.textContent = 'El @apodo necesita al menos 2 caracteres válidos.';
      nickIn?.focus();
      return;
    }
    if (btn) btn.disabled = true;
    try {
      if (isLocalNative && window.ViaCoreApi) {
        const clean = cleanNick(raw);
        const person = String(nameIn?.value || '').trim().slice(0, 40) || clean;
        await window.ViaCoreApi.callCoreAction('chat.identity', { person, handle: clean, device: curDevice });
        await window.ViaCoreApi.callCoreAction('remote.ensureDefault', {}).catch(() => {});
        await tryLoadLiveState();
        try { localStorage.setItem('via_v2_onboarded', '1'); } catch {}
        closeDialog('v2-onboarding-dialog');
        renderCurrentTab();
        showToast(`¡Listo! Conectado como @${clean}`);
      } else if (window.ViaCoreApi?.registerWebNick) {
        const { nick } = await window.ViaCoreApi.registerWebNick(raw);
        await tryLoadLiveState();
        if (inviterRaw && inviterRaw.toLowerCase() !== nick.toLowerCase()) {
          try {
            const lr = await fetch(`/api/directory/lookup?nick=${encodeURIComponent(inviterRaw)}`);
            const ld = lr.ok ? await lr.json().catch(() => null) : null;
            const peerId = ld?.user?.address || `peer_web_${inviterRaw}`;
            if (!appState.peers.some(p => p.id === peerId || String(p.handle || '').toLowerCase() === `@${inviterRaw.toLowerCase()}`)) {
              appState.peers.unshift({
                id: peerId,
                name: ld?.user?.person || `@${inviterRaw}`,
                handle: `@${inviterRaw}`,
                subtitle: `@${inviterRaw} · Invitación directa`,
                kind: 'person',
                online: true,
                unread: 0,
                preview: 'Conectados por invitación',
                lastTime: 'Ahora',
              });
              appState.activePeerId = peerId;
            }
          } catch {}
        }
        try { localStorage.setItem('via_v2_onboarded', '1'); } catch {}
        closeDialog('v2-onboarding-dialog');
        renderCurrentTab();
        showToast(inviterRaw ? `¡Listo @${nick}! Ya quedaste conectado con @${inviterRaw}` : `¡Listo! Tu cuenta @${nick} ya está activa`);
      }
    } catch (err) {
      showToast(err?.message || 'Elegí otro @apodo e intentá de nuevo');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  body.querySelector('#v2-ob-qr-btn')?.addEventListener('click', async () => {
    const stage = body.querySelector('#v2-ob-qr-stage');
    const btn = body.querySelector('#v2-ob-qr-btn');
    if (!stage) return;
    if (isLocalNative) {
      // Same account on a new device (core/account-link.js). The phone camera always scans the computer screen.
      if (obIsPhone) { openQrScannerModal(); return; }
      if (btn) btn.hidden = true;
      void startComputerJoinStage(stage);
      return;
    }
    if (btn) btn.disabled = true;
    stage.hidden = false;
    stage.innerHTML = '<small style="color:var(--v2-ink-muted);">Generando QR…</small>';
    try {
      const qrParams = await window.ViaCoreApi?.getWebQrChallengeParams?.().catch?.(() => null);
      const challengeUrl = qrParams?.wid && qrParams?.wpub
        ? `/api/auth/challenge?${new URLSearchParams(qrParams).toString()}`
        : '/api/auth/challenge';
      const r = await fetch(challengeUrl, { cache: 'no-store' });
      const data = await r.json();
      if (!r.ok || (!data?.id && !data?.code)) throw new Error(data?.error || 'No se pudo generar el QR.');
      stage.innerHTML = `
        ${data.qr ? `<img src="${esc(data.qr)}" alt="QR de acceso" style="width:176px;height:176px;border-radius:14px;background:#fff;padding:8px;">` : ''}
        <div style="font-family:var(--v2-font-mono);font-size:18px;font-weight:800;letter-spacing:0.18em;color:var(--v2-ink);">${esc(data.code || '')}</div>
        <small style="font-size:12px;color:var(--v2-ink-muted);text-align:center;">Escaneá desde Vía en tu celular o Mac para aprobar esta pantalla.</small>`;
      stopOnboardingQrPoll();
      obQrPollTimer = setInterval(async () => {
        try {
          const pollQuery = data.id ? `id=${encodeURIComponent(data.id)}` : `code=${encodeURIComponent(data.code)}`;
          const pr = await fetch(`/api/auth/poll?${pollQuery}`, { cache: 'no-store' });
          const pd = await pr.json().catch(() => ({}));
          if (pd?.status === 'approved' && pd?.token) {
            stopOnboardingQrPoll();
            window.ViaCoreApi?.setOwnerToken?.(pd.token);
            await window.ViaCoreApi?.adoptLinkedAccount?.(pd);
            if (pd.identity?.handle || pd.identity?.person) {
              try {
                if (pd.identity.handle) localStorage.setItem('via_last_nick', String(pd.identity.handle).replace(/^@+/, ''));
                localStorage.setItem('via_local_identity', JSON.stringify(pd.identity));
              } catch {}
            }
            await tryLoadLiveState();
            try { localStorage.setItem('via_v2_onboarded', '1'); } catch {}
            closeDialog('v2-onboarding-dialog');
            renderCurrentTab();
            showToast(`Sesión vinculada como @${appState.user?.handle || pd.identity?.handle || 'usuario'}`);
          } else if (pd?.status === 'expired') {
            stopOnboardingQrPoll();
            body.querySelector('#v2-ob-qr-btn')?.click();
          }
        } catch {}
      }, 1500);
    } catch (err) {
      stage.innerHTML = `<small style="color:var(--v2-danger,#f87171);">${esc(err?.message || 'Error generando QR')}</small>`;
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  body.querySelector('#v2-ob-demo-btn')?.addEventListener('click', () => {
    stopOnboardingQrPoll();
    closeDialog('v2-onboarding-dialog');
    showToast('Vista previa demo · Podés crear tu @nick desde tu avatar arriba a la derecha');
  });

  openDialog('v2-onboarding-dialog');
  setTimeout(() => nickIn?.focus?.(), 60);
}

function maybeShowFirstRunOnboarding() {
  const qs = new URLSearchParams(location.search || '');
  if (qs.get('demo') === '1') return;
  const isLocalNative = hasLocalCore();
  if (!isLocalNative) {
    const hasTok = Boolean(window.ViaCoreApi?.getOwnerToken?.());
    if (!hasTok && appState.demoMode) {
      openOnboardingModal();
    }
    return;
  }
  // Without an @nick nobody can find this account, so every launch opens the guided onboarding until one is set.
  const h = String(appState.user?.handle || '').trim().toLowerCase();
  if (h && h !== 'usuario' && h !== 'local' && h !== 'via-demo') return;
  openOnboardingModal();
}

let accSwitchPollTimer = null;
function stopAccountSwitchPoll() {
  if (accSwitchPollTimer) {
    clearInterval(accSwitchPollTimer);
    accSwitchPollTimer = null;
  }
}

function openInviteFriendsModal() {
  const dlg = document.getElementById('v2-account-switch-dialog');
  const titleEl = document.getElementById('v2-acc-sw-title');
  const sub = document.getElementById('v2-acc-sw-sub');
  const body = document.getElementById('v2-acc-sw-body');
  if (!dlg || !body) return;
  try { document.getElementById('v2-profile-popover')?.hidePopover?.(); } catch {}
  const myHandle = String(appState.user?.handle || 'usuario').replace(/^@+/, '');
  const inviteUrl = `${viaSiteOrigin()}/v2/?invite=${encodeURIComponent('@' + myHandle)}`;
  const inviteText = `Me pasé a Vía (chats privados sin nube, fotos y videos 4K sin compresión y sin dar tu número). Entrá en 1 clic y quedamos conectados: ${inviteUrl}`;
  const supportsContacts = typeof navigator !== 'undefined' && Boolean(navigator.contacts && typeof navigator.contacts.select === 'function');
  const supportsShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  if (titleEl) titleEl.textContent = 'Invitar amigos a Vía';
  if (sub) sub.textContent = 'Tu agenda nunca se sube a ningún servidor · Opt-in 100% local.';
  body.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="padding:14px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:12.5px;font-weight:700;color:var(--v2-ink);">Tu enlace de invitación 1-clic</div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="text" class="v2-input" readonly value="${esc(inviteUrl)}" id="v2-inv-fr-url" style="flex:1;min-width:0;font-family:var(--v2-font-mono);font-size:12px;">
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" id="v2-inv-fr-copy">Copiar</button>
        </div>
        <small style="font-size:12px;color:var(--v2-ink-muted);">Al tocar este enlace entran en 5 segundos y quedan conectados directo con @${esc(myHandle)}.</small>
      </div>

      <div style="padding:14px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:12.5px;font-weight:700;color:var(--v2-ink);">Elegir a quién invitar (Opt-in)</div>
        ${supportsContacts ? `<button type="button" class="v2-btn v2-btn-accent v2-btn-sm" id="v2-inv-fr-contacts" style="width:100%;">Elegir contactos de mi agenda (privado)</button>` : ''}
        <div id="v2-inv-fr-picked" hidden style="display:flex;flex-direction:column;gap:6px;"></div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          ${supportsShare ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" id="v2-inv-fr-native">Compartir…</button>` : ''}
          <a class="v2-btn v2-btn-glass v2-btn-sm" href="https://wa.me/?text=${encodeURIComponent(inviteText)}" target="_blank" rel="noopener noreferrer" style="text-align:center;">WhatsApp</a>
          <a class="v2-btn v2-btn-glass v2-btn-sm" href="https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent('Me pasé a Vía (privado, sin nube y sin compresión). Sumate en 1 clic:')}" target="_blank" rel="noopener noreferrer" style="text-align:center;">Telegram</a>
          <a class="v2-btn v2-btn-glass v2-btn-sm" href="mailto:?subject=${encodeURIComponent('Te invito a chatear en Vía')}&body=${encodeURIComponent(inviteText)}" style="text-align:center;">Email</a>
        </div>
      </div>
    </div>`;

  body.querySelector('#v2-inv-fr-copy')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(inviteText).then(() => showToast('Invitación copiada')).catch(() => showToast('Copiá el enlace de arriba'));
  });
  body.querySelector('#v2-inv-fr-native')?.addEventListener('click', () => {
    navigator.share?.({ title: 'Vía — Chat privado', text: inviteText, url: inviteUrl }).catch(() => {});
  });
  body.querySelector('#v2-inv-fr-contacts')?.addEventListener('click', async () => {
    const pickedEl = body.querySelector('#v2-inv-fr-picked');
    try {
      const contacts = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: true });
      if (!Array.isArray(contacts) || !contacts.length) return;
      if (pickedEl) {
        pickedEl.hidden = false;
        pickedEl.innerHTML = contacts.slice(0, 8).map(c => {
          const nm = (Array.isArray(c.name) ? c.name[0] : c.name) || 'Contacto';
          const tel = String((Array.isArray(c.tel) ? c.tel[0] : c.tel) || '').replace(/[^\d+]/g, '');
          const em = (Array.isArray(c.email) ? c.email[0] : c.email) || '';
          const href = tel ? `https://wa.me/${encodeURIComponent(tel.replace(/^\+/, ''))}?text=${encodeURIComponent(inviteText)}` : (em ? `mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent('Te invito a Vía')}&body=${encodeURIComponent(inviteText)}` : `https://wa.me/?text=${encodeURIComponent(inviteText)}`);
          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:var(--v2-surface);border:1px solid var(--v2-line);"><span style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(nm)}</span><a class="v2-btn v2-btn-accent v2-btn-sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Enviar →</a></div>`;
        }).join('');
      }
    } catch {
      showToast('No se abrió la agenda; usá los botones de abajo');
    }
  });
  openDialog('v2-account-switch-dialog');
}

function openAccountSwitchModal() {
  stopAccountSwitchPoll();
  const dlg = document.getElementById('v2-account-switch-dialog');
  const titleEl = document.getElementById('v2-acc-sw-title');
  const body = document.getElementById('v2-acc-sw-body');
  const sub = document.getElementById('v2-acc-sw-sub');
  if (!dlg || !body) return;
  if (titleEl) titleEl.textContent = 'Cuenta y sesión';
  try { document.getElementById('v2-profile-popover')?.hidePopover?.(); } catch {}
  const curHandle = appState.user?.handle || 'usuario';
  if (sub) sub.textContent = `Sesión actual: @${curHandle}${appState.demoMode ? ' (demo)' : ' · Conectado'}`;
  const isLocalNative = hasLocalCore();

  body.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="padding:14px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:13px;font-weight:700;color:var(--v2-ink);">Entrar con otro @nick</div>
        <form id="v2-acc-nick-form" style="display:flex;gap:8px;align-items:center;">
          <input type="text" id="v2-acc-nick-input" class="v2-input" placeholder="@nuevo-apodo" value="" maxlength="24" autocomplete="off" spellcheck="false" style="flex:1;min-width:0;">
          <button type="submit" class="v2-btn v2-btn-accent v2-btn-sm" id="v2-acc-nick-btn">Conectar</button>
        </form>
        <small style="font-size:12px;color:var(--v2-ink-muted);">Crea o cambia a ese @nick con llaves nuevas en este dispositivo.</small>
      </div>

      <div style="padding:14px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:700;color:var(--v2-ink);">Vincular con QR desde tu celular o Mac</div>
            <small style="font-size:12px;color:var(--v2-ink-muted);">Escaneá desde un equipo ya conectado para traer tu cuenta.</small>
          </div>
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" id="v2-acc-qr-btn">Generar QR</button>
        </div>
        <div id="v2-acc-qr-stage" hidden style="display:flex;flex-direction:column;align-items:center;gap:8px;padding-top:6px;"></div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:6px;border-top:1px solid var(--v2-line);">
        <small style="font-size:12px;color:var(--v2-ink-muted);">${isLocalNative ? 'Borra la sesión web/caché local para re-vincular.' : 'Borra esta cuenta de este navegador. Tus otros equipos no cambian.'}</small>
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" id="v2-acc-logout-btn" style="color:var(--v2-danger,#f87171);border-color:color-mix(in oklab,var(--v2-danger,#f87171) 35%,transparent);">${window.viaDesktop?.logout ? 'Cerrar sesión y salir' : isLocalNative ? 'Desconectar' : window.viaBrowserCore?.active ? 'Olvidar este navegador' : 'Cerrar sesión'}</button>
      </div>
    </div>`;

  dlg.addEventListener('close', stopAccountSwitchPoll, { once: true });

  body.querySelector('#v2-acc-nick-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const inp = body.querySelector('#v2-acc-nick-input');
    const btn = body.querySelector('#v2-acc-nick-btn');
    const raw = String(inp?.value || '').trim();
    if (!raw) { inp?.focus(); return; }
    if (btn) btn.disabled = true;
    try {
      if (isLocalNative && window.ViaCoreApi) {
        const clean = raw.toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
        await window.ViaCoreApi.callCoreAction('chat.identity', { person: clean, handle: clean });
        await window.ViaCoreApi.callCoreAction('remote.ensureDefault', {}).catch(() => {});
        await tryLoadLiveState();
        closeDialog('v2-account-switch-dialog');
        renderCurrentTab();
        showToast(`Conectado como @${clean}`);
      } else if (window.ViaCoreApi?.registerWebNick) {
        const { nick } = await window.ViaCoreApi.registerWebNick(raw);
        await tryLoadLiveState();
        closeDialog('v2-account-switch-dialog');
        renderCurrentTab();
        showToast(`Sesión activa como @${nick}`);
      }
    } catch (err) {
      showToast(err?.message || 'No se pudo cambiar de @nick');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  body.querySelector('#v2-acc-qr-btn')?.addEventListener('click', async () => {
    const stage = body.querySelector('#v2-acc-qr-stage');
    const btn = body.querySelector('#v2-acc-qr-btn');
    if (!stage) return;
    if (isLocalNative) {
      closeDialog('v2-account-switch-dialog');
      openInviteModal();
      return;
    }
    if (btn) btn.disabled = true;
    stage.hidden = false;
    stage.innerHTML = '<small style="color:var(--v2-ink-muted);">Generando código QR…</small>';
    try {
      const qrParams = await window.ViaCoreApi?.getWebQrChallengeParams?.().catch?.(() => null);
      const challengeUrl = qrParams?.wid && qrParams?.wpub
        ? `/api/auth/challenge?${new URLSearchParams(qrParams).toString()}`
        : '/api/auth/challenge';
      const r = await fetch(challengeUrl, { cache: 'no-store' });
      const data = await r.json();
      if (!r.ok || (!data?.id && !data?.code)) throw new Error(data?.error || 'No se pudo generar el QR.');
      stage.innerHTML = `
        ${data.qr ? `<img src="${esc(data.qr)}" alt="QR de vinculación" style="width:176px;height:176px;border-radius:14px;background:#fff;padding:8px;">` : ''}
        <div style="font-family:var(--v2-font-mono);font-size:18px;font-weight:800;letter-spacing:0.18em;color:var(--v2-ink);">${esc(data.code || '')}</div>
        <small style="font-size:12px;color:var(--v2-ink-muted);text-align:center;">Escaneá este QR desde Vía en tu celular o Mac para aprobar el acceso.</small>`;
      stopAccountSwitchPoll();
      accSwitchPollTimer = setInterval(async () => {
        try {
          const pollQuery = data.id ? `id=${encodeURIComponent(data.id)}` : `code=${encodeURIComponent(data.code)}`;
          const pr = await fetch(`/api/auth/poll?${pollQuery}`, { cache: 'no-store' });
          const pd = await pr.json().catch(() => ({}));
          if (pd?.status === 'approved' && pd?.token) {
            stopAccountSwitchPoll();
            window.ViaCoreApi?.setOwnerToken?.(pd.token);
            await window.ViaCoreApi?.adoptLinkedAccount?.(pd);
            if (pd.identity?.handle || pd.identity?.person) {
              try {
                if (pd.identity.handle) localStorage.setItem('via_last_nick', String(pd.identity.handle).replace(/^@+/, ''));
                localStorage.setItem('via_local_identity', JSON.stringify(pd.identity));
              } catch {}
            }
            await tryLoadLiveState();
            closeDialog('v2-account-switch-dialog');
            renderCurrentTab();
            showToast(`Sesión vinculada como @${appState.user?.handle || pd.identity?.handle || 'usuario'}`);
          } else if (pd?.status === 'expired') {
            stopAccountSwitchPoll();
            body.querySelector('#v2-acc-qr-btn')?.click();
          }
        } catch {}
      }, 1500);
    } catch (err) {
      stage.innerHTML = `<small style="color:var(--v2-danger,#f87171);">${esc(err?.message || 'Error generando QR')}</small>`;
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  body.querySelector('#v2-acc-logout-btn')?.addEventListener('click', async () => {
    stopAccountSwitchPoll();
    if (window.viaDesktop?.logout) {
      try {
        const status = await window.viaDesktop.systemAuthStatus();
        if (!status.available || !status.enabled) {
          if (!status.label) { showToast('El cierre de sesión requiere autenticación del sistema compatible.'); return; }
          if (window.confirm(`Para volver a entrar necesitás activar ${status.label}. ¿Abrir Seguridad?`)) {
            closeDialog('v2-account-switch-dialog');
            openSecurityModal();
          }
          return;
        }
        if (window.confirm(`¿Cerrar sesión y salir? Se cortarán las transferencias y la conexión de este equipo. Tus datos se conservan. Para volver a entrar necesitás ${status.label}.`)) {
          await window.viaDesktop.logout();
        }
      } catch { showToast('No se pudo cerrar la sesión. Revisá la autenticación y el almacenamiento.'); }
      return;
    }
    // In the browser the account lives here (IndexedDB): signing out has to forget it, or a reload signs back in.
    if (!isLocalNative && window.viaBrowserCore?.active) {
      if (!window.confirm('¿Olvidar este navegador? Se borrarán todos los chats, contactos y llaves locales de todas las cuentas de Vía.')) return;
      const button = body.querySelector('#v2-acc-logout-btn');
      button.disabled = true;
      try {
        const done = await window.viaBrowserCore.signOut(
          nick => window.prompt(`Podés perder el acceso a @${nick} para siempre. Para borrar su llave escribí @${nick}.`) === '@' + nick,
          () => { button.textContent = 'Cerrá las otras pestañas de Vía para terminar'; }
        );
        if (done) location.replace('/v2/');
      } catch (error) {
        button.textContent = 'Reintentar borrado';
        showToast(error.message || 'No se completó el borrado.');
      } finally { button.disabled = false; }
      return;
    }
    window.ViaCoreApi?.setOwnerToken?.('');
    try {
      localStorage.removeItem('via_last_nick');
      localStorage.removeItem('via_local_identity');
      sessionStorage.removeItem('via_v2_owner_token');
      localStorage.removeItem('via_v2_owner_token');
      sessionStorage.removeItem('via-session');
      localStorage.removeItem('via-session');
    } catch {}
    closeDialog('v2-account-switch-dialog');
    if (isLocalNative) {
      showToast('Sesión desconectada · Podés vincular otra cuenta');
      openInviteModal();
    } else {
      location.href = '/landing/';
    }
  });

  openDialog('v2-account-switch-dialog');
}

let qrScanStream = null;
let qrScanRaf = 0;

function stopQrScanner() {
  if (qrScanRaf) { cancelAnimationFrame(qrScanRaf); qrScanRaf = 0; }
  qrScanStream?.getTracks?.().forEach(tr => tr.stop());
  qrScanStream = null;
  const v = document.getElementById('v2-qr-scan-video');
  if (v) v.srcObject = null;
}

window.__viaQrScanned = (raw) => {
  handleScannedQrPayload(raw);
};

// via:// passports carry the raw 32-byte Ed25519 key; the core expects SPKI PEM.
function rawEd25519ToPem(rawB64) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(rawB64 || '')) return '';
  try {
    const raw = atob(rawB64.replace(/-/g, '+').replace(/_/g, '/') + '=');
    if (raw.length !== 32) return '';
    const der = String.fromCharCode(0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00) + raw;
    return `-----BEGIN PUBLIC KEY-----\n${btoa(der)}\n-----END PUBLIC KEY-----\n`;
  } catch {
    return '';
  }
}

async function handleScannedQrPayload(raw) {
  const val = String(raw || '').trim();
  if (!val) return;
  stopQrScanner();
  closeDialog('v2-qr-scanner-dialog');
  closeDialog('v2-invite-dialog');
  if (/^via:\/\/account-link/i.test(val)) { void startAccountJoin(val); return; }
  if (/^via:\/\/account-join/i.test(val)) {
    if (Date.now() > accountJoinArmedUntil) { showToast('Para sumar una computadora: Ajustes → Mis equipos → Vincular una computadora, y escaneá desde ahí.'); return; }
    accountJoinArmedUntil = 0;
    void startApproveComputer(val);
    return;
  }
  if (/^via:\/\/web-login/i.test(val)) {
    if (window.ViaCoreApi?.callCoreAction) {
      showToast('Autorizando sesión en Vía Web…');
      try {
        try {
          await window.ViaCoreApi.callCoreAction('auth.approve-web', { url: val });
        } catch (err) {
          // Adding a device to the account shares the whole history: show what is being added and ask first.
          if (err?.code !== 'LINK_CONFIRM') throw err;
          const d = err.details || {};
          const ok = window.confirm(`¿Sumar este equipo a tu cuenta?\n\n${d.name || 'Vía Web'} en ${d.host || 'Vía Web'}\nCódigo en esa pantalla: ${d.code || '—'}\nHuella: ${d.fingerprint || '—'}\n\nVa a ver todo tu historial y tus contactos. Aceptá solo si es un equipo tuyo que tenés delante y muestra ese mismo código.`);
          if (!ok) { showToast('No se sumó el equipo.'); return; }
          await window.ViaCoreApi.callCoreAction('auth.approve-web', { url: val, confirmLink: true });
        }
        showToast('¡Equipo sumado a tu cuenta!');
        await tryLoadLiveState();
        renderCurrentTab();
      } catch (err) {
        showToast(err?.message || 'No se pudo autorizar la sesión web');
      }
      return;
    }
    showToast('Abrí este QR desde Vía en tu celular o Mac para aprobar el acceso web');
    return;
  }
  if (/^via:\/\/pair/i.test(val) && appState.coreConnected && window.ViaCoreApi) {
    showToast('Vinculando equipo…');
    try {
      const res = await window.ViaCoreApi.callCoreAction('pair.start', { url: val, link: val });
      showToast(res?.code ? `Código ${res.code} · Aprobá en el otro equipo` : 'Solicitud enviada');
      await tryLoadLiveState();
      renderCurrentTab();
    } catch (err) {
      showToast(err?.message || 'No se pudo vincular el QR');
    }
    return;
  }
  // Invite links: https://via-p2p.pages.dev/@nick (or staging / this site), via://open/@nick and the older via://@nick.
  // The person is added from the directory's verified map (a key in the link is never trusted) and their chat opens.
  const inviteMatch = val.match(/^https:\/\/(?:via-p2p|via-p2p-staging)\.pages\.dev\/@([a-zA-Z0-9._-]{2,32})\/?$/i)
    || (/^https?:$/.test(location.protocol) ? val.match(new RegExp('^' + location.origin.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\/@([a-zA-Z0-9._-]{2,32})\\/?$', 'i')) : null)
    || val.match(/^via:\/\/(?:open\/)?(?:@|user\/)([a-zA-Z0-9._-]{2,32})(?:[?#].*)?$/i)
    || val.match(/[?&](?:invite|add)=@?([a-zA-Z0-9._-]{2,32})/i)
    || val.match(/^@([a-zA-Z0-9._-]{2,32})$/);
  if (inviteMatch) {
    const nick = inviteMatch[1].toLowerCase();
    if (nick === String(appState.user?.handle || '').toLowerCase()) { showToast('Ese es tu propio código.'); return; }
    if (!appState.coreConnected || !window.ViaCoreApi?.callCoreAction) { location.href = `/@${nick}`; return; }
    try {
      showToast(`Buscando a @${nick}…`);
      const r = await window.ViaCoreApi.callCoreAction('person.add', { nick });
      const conv = r?.conv || `@${nick}`;
      appState.tab = 'messages';
      appState.activePeerId = conv;
      appState.openPeerWhenReady = conv;
      await tryLoadLiveState();
      renderCurrentTab();
      showToast(`Listo: ya podés escribirle a @${nick}`);
    } catch (err) {
      showToast(err?.message || `No se pudo agregar a @${nick}`);
    }
    return;
  }
  // A via:// code this build does not know comes from a newer Vía (should-fix 9).
  if (/^via:\/\//i.test(val)) { showToast('Ese código es de una versión más nueva de Vía: actualizá Vía en este equipo y volvé a escanear.'); return; }
  showToast('Código QR no reconocido como enlace de Vía');
}

async function openQrScannerModal() {
  closeDialog('v2-invite-dialog');
  if (window.ViaAndroidApp?.openNativeQrScanner) {
    try {
      window.ViaAndroidApp.openNativeQrScanner();
      return;
    } catch {}
  }
  const dlg = document.getElementById('v2-qr-scanner-dialog');
  const video = document.getElementById('v2-qr-scan-video');
  const status = document.getElementById('v2-qr-scan-status');
  const manualInp = document.getElementById('v2-qr-manual-input');
  if (!dlg || !video) return;
  if (manualInp) manualInp.value = '';
  if (status) status.textContent = 'Apuntá al código QR de Vía.';
  openDialog('v2-qr-scanner-dialog');
  stopQrScanner();
  if (!navigator.mediaDevices?.getUserMedia) {
    if (status) status.textContent = 'Cámara no disponible. Pegá el enlace abajo.';
    return;
  }
  try {
    qrScanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    video.srcObject = qrScanStream;
    await video.play().catch(() => {});
    if (typeof window.BarcodeDetector === 'function') {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      let busy = false;
      const tick = () => {
        if (!qrScanStream || !dlg.open) return;
        if (!busy && video.readyState >= 2) {
          busy = true;
          detector.detect(video).then(codes => {
            busy = false;
            const hit = codes?.find(c => c?.rawValue)?.rawValue;
            if (hit) {
              triggerHaptic(15);
              handleScannedQrPayload(hit);
            }
          }).catch(() => { busy = false; });
        }
        qrScanRaf = requestAnimationFrame(tick);
      };
      qrScanRaf = requestAnimationFrame(tick);
    } else if (status) {
      status.textContent = 'Escáner automático no soportado en este navegador. Pegá el enlace abajo.';
    }
  } catch {
    if (status) status.textContent = 'Permití la cámara o pegá el enlace abajo.';
  }
}

document.getElementById('v2-qr-scanner-dialog')?.addEventListener('close', () => stopQrScanner());
document.getElementById('v2-qr-manual-go')?.addEventListener('click', () => {
  handleScannedQrPayload(document.getElementById('v2-qr-manual-input')?.value || '');
});

function openInviteModal(targetPeer = null) {
  inviteGenState.targetPeerId = targetPeer?.id || null;
  inviteGenState.selectedToken = null;
  renderInviteModalBody();
  openDialog('v2-invite-dialog');
  if (appState.coreConnected && window.ViaCoreApi) {
    loadRealInviteQr(false);
  }
}

async function addContactByHandle(rawHandle) {
  const clean = String(rawHandle || '').replace(/^@+/, '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  if (!clean) return;
  let user = null;
  try {
    const lr = await fetch(`/api/directory/lookup?nick=${encodeURIComponent(clean)}`);
    const ld = lr.ok ? await lr.json().catch(() => null) : null;
    if (ld?.found && ld.user) user = ld.user;
  } catch {}
  if (appState.coreConnected && window.ViaCoreApi?.callCoreAction && user?.publicKey) {
    try {
      await window.ViaCoreApi.callCoreAction('peer.add.nearby', {
        handle: clean,
        name: user.person || `@${clean}`,
        publicKey: user.publicKey,
        id: user.address || '',
        source: 'network',
        relay: user.relay || null,
      });
      await tryLoadLiveState();
      refreshLiveViews();
      showToast(`@${clean} agregado · Ya podés escribirle por Vía`);
      return;
    } catch (err) {
      showToast(err?.message || `No se pudo agregar a @${clean}`);
      return;
    }
  }
  sendContactInvite(clean, user
    ? 'En el directorio · Pendiente de aceptación (confirmá QR)'
    : 'Todavía no está en el directorio · Invitación pendiente');
  renderCurrentTab();
  showToast(user
    ? `Invitación enviada a @${clean} · Podés seguirla en Contactos → Invitaciones`
    : `@${clean} no figura aún en el directorio · Quedó en Invitaciones enviadas`);
}

function describeProtectedAction(action = '') {
  const a = String(action || '');
  if (a.startsWith('pair.')) return 'vincular un equipo';
  if (a.startsWith('agent.')) return 'administrar un agente IA';
  if (a.startsWith('share.')) return 'compartir por más de 1 hora';
  if (a.startsWith('channel.')) return 'modificar permisos del canal';
  if (a.startsWith('backup.')) return 'gestionar respaldos cifrados';
  return 'completar esta operación sensible';
}

let active2faResolve = null;
function resolveActive2fa(value) {
  const fn = active2faResolve;
  active2faResolve = null;
  if (fn) fn(value);
}

async function openSecondFactorModal({ mode = 'setup', action = '', needsSetup = false, error = null } = {}) {
  const dlg = document.getElementById('v2-2fa-dialog');
  const titleEl = document.getElementById('v2-2fa-title');
  const subEl = document.getElementById('v2-2fa-sub');
  const body = document.getElementById('v2-2fa-body');
  if (!dlg || !body) return { cancelled: true };

  if (window.ViaCoreApi?.getNativeAuthStatus) {
    appState.nativeAuth = await window.ViaCoreApi.getNativeAuthStatus();
  }
  const nativeAuth = appState.nativeAuth || { available: false, enabled: false, label: 'Biometría del sistema' };
  const actionLabel = describeProtectedAction(action);

  return await new Promise((resolve) => {
    resolveActive2fa({ cancelled: true });
    active2faResolve = resolve;

    const finish = (result) => {
      closeDialog('v2-2fa-dialog');
      resolveActive2fa(result);
    };

    const onDialogClose = () => {
      dlg.removeEventListener('close', onDialogClose);
      resolveActive2fa({ cancelled: true });
    };
    dlg.removeEventListener('close', onDialogClose);
    dlg.addEventListener('close', onDialogClose, { once: true });

    const runNativeEnable = async (errEl) => {
      try {
        const res = await window.ViaCoreApi.configureNativeAuth(true);
        appState.nativeAuth = await window.ViaCoreApi.getNativeAuthStatus(true);
        await tryLoadLiveState();
        if (appState.tab === 'settings') renderSettings();
        showToast(`${nativeAuth.label} activado`);
        finish({ approval: res?.approval || '', stepupUntil: res?.stepupUntil, trustedUntil: res?.trustedUntil });
      } catch (e) {
        if (errEl) {
          errEl.textContent = e?.message || `No se pudo activar ${nativeAuth.label}.`;
          errEl.hidden = false;
        }
      }
    };

    const renderTotpSetup = async () => {
      if (titleEl) titleEl.textContent = 'Configurar segundo factor (TOTP)';
      if (subEl) subEl.textContent = action ? `Al activar, se completará automáticamente: ${actionLabel}.` : 'Escaneá el QR con tu app de autenticación y confirmá un código.';
      body.innerHTML = '<p class="v2-phone-privacy-note">Generando código QR y secreto TOTP…</p>';
      let setupData;
      try {
        setupData = await window.ViaCoreApi.callCoreAction('security.setup', {}, { noRetry: true });
      } catch (e) {
        if (/ya está configurado/i.test(String(e?.message || ''))) {
          renderTotpUnlock();
          return;
        }
        body.innerHTML = `<p class="v2-2fa-error">${esc(e?.message || 'No se pudo iniciar la configuración de 2FA.')}</p>
          <div style="display:flex;justify-content:flex-end;margin-top:12px;"><button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-close-dialog="v2-2fa-dialog">Cerrar</button></div>`;
        return;
      }
      body.innerHTML = `
        <form class="v2-2fa-stack" id="v2-2fa-setup-form">
          ${nativeAuth.available && !appState.security?.systemApprovalEnabled ? `
            <div class="v2-invite-row">
              <div class="v2-invite-meta">
                <strong>¿Preferís ${esc(nativeAuth.label)}?</strong>
                <small>Aprobá sin códigos usando la biometría o PIN del sistema.</small>
              </div>
              <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-2fa-native>Usar ${esc(nativeAuth.label)}</button>
            </div>` : ''}
          <div class="v2-2fa-qr-wrap">
            <div class="v2-2fa-qr-card"><img src="${esc(setupData.qr)}" alt="Código QR TOTP"></div>
            <p class="v2-phone-privacy-note" style="text-align:center;">Escaneá este QR con Google Authenticator, Apple Passwords, Bitwarden o 1Password.</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:11.5px;font-weight:700;color:var(--v2-ink-muted);text-transform:uppercase;">Secreto manual</span>
            <div class="v2-2fa-secret-row">
              <code>${esc(setupData.secret)}</code>
              <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-2fa-copy-secret>Copiar</button>
            </div>
          </div>
          <label style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:var(--v2-ink);">Código de verificación (6 dígitos)</span>
            <input type="text" class="v2-2fa-code-input" id="v2-2fa-code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" required>
          </label>
          <p class="v2-2fa-error" id="v2-2fa-err" hidden></p>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-close-dialog="v2-2fa-dialog">Cancelar</button>
            <button type="submit" class="v2-btn v2-btn-accent v2-btn-sm">${action ? 'Activar y continuar' : 'Activar 2FA'}</button>
          </div>
        </form>
      `;
      const errEl = body.querySelector('#v2-2fa-err');
      body.querySelector('[data-v2-2fa-copy-secret]')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(String(setupData.secret || '')).catch(() => {});
        showToast('Secreto TOTP copiado');
      });
      body.querySelector('[data-v2-2fa-native]')?.addEventListener('click', () => runNativeEnable(errEl));
      body.querySelector('#v2-2fa-setup-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const code = String(body.querySelector('#v2-2fa-code-input')?.value || '').replace(/\s+/g, '');
        if (!/^\d{6}$/.test(code)) {
          if (errEl) { errEl.textContent = 'Ingresá los 6 dígitos de tu autenticador.'; errEl.hidden = false; }
          return;
        }
        try {
          const res = await window.ViaCoreApi.callCoreAction('security.confirm', { code }, { noRetry: true });
          if (res?.approval) {
            window.ViaCoreApi.setCachedApproval(res.approval, res.stepupUntil || (Date.now() + 5 * 60000), res.trustedUntil);
          }
          await tryLoadLiveState();
          if (appState.tab === 'settings') renderSettings();
          showToast('Segundo factor activado');
          finish({ approval: res?.approval || '', stepupUntil: res?.stepupUntil, trustedUntil: res?.trustedUntil });
        } catch (e) {
          if (errEl) { errEl.textContent = e?.message || 'Código inválido o vencido.'; errEl.hidden = false; }
        }
      });
      requestAnimationFrame(() => body.querySelector('#v2-2fa-code-input')?.focus());
    };

    const renderTotpUnlock = () => {
      if (titleEl) titleEl.textContent = 'Confirmá tu identidad';
      if (subEl) subEl.textContent = action ? `Se requiere verificación para ${actionLabel}.` : 'Ingresá el código de 6 dígitos de tu autenticador.';
      body.innerHTML = `
        <form class="v2-2fa-stack" id="v2-2fa-unlock-form">
          ${nativeAuth.available && appState.security?.systemApprovalEnabled ? `
            <button type="button" class="v2-btn v2-btn-glass" data-v2-2fa-bio-unlock style="width:100%;justify-content:center;">Confirmar con ${esc(nativeAuth.label)}</button>` : ''}
          <label style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:var(--v2-ink);">Código TOTP de 6 dígitos</span>
            <input type="text" class="v2-2fa-code-input" id="v2-2fa-unlock-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" required>
          </label>
          <p class="v2-2fa-error" id="v2-2fa-unlock-err" hidden></p>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-close-dialog="v2-2fa-dialog">Cancelar</button>
            <button type="submit" class="v2-btn v2-btn-accent v2-btn-sm">Confirmar y continuar</button>
          </div>
        </form>
      `;
      const errEl = body.querySelector('#v2-2fa-unlock-err');
      body.querySelector('[data-v2-2fa-bio-unlock]')?.addEventListener('click', async () => {
        try {
          const fn = window.viaDesktop?.systemAuthUnlock;
          const res = fn ? await fn() : null;
          if (res?.approval) {
            window.ViaCoreApi.setCachedApproval(res.approval, res.stepupUntil, res.trustedUntil);
            finish({ approval: res.approval, stepupUntil: res.stepupUntil, trustedUntil: res.trustedUntil });
          }
        } catch (e) {
          if (errEl) { errEl.textContent = e?.message || `No se pudo confirmar con ${nativeAuth.label}.`; errEl.hidden = false; }
        }
      });
      body.querySelector('#v2-2fa-unlock-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const code = String(body.querySelector('#v2-2fa-unlock-input')?.value || '').replace(/\s+/g, '');
        if (!/^\d{6}$/.test(code)) {
          if (errEl) { errEl.textContent = 'Ingresá los 6 dígitos de tu autenticador.'; errEl.hidden = false; }
          return;
        }
        try {
          const res = await window.ViaCoreApi.callCoreAction('security.unlock', { code }, { noRetry: true });
          if (res?.approval) {
            window.ViaCoreApi.setCachedApproval(res.approval, res.stepupUntil || (Date.now() + 5 * 60000), res.trustedUntil);
          }
          await tryLoadLiveState();
          finish({ approval: res?.approval || '', stepupUntil: res?.stepupUntil, trustedUntil: res?.trustedUntil });
        } catch (e) {
          if (errEl) { errEl.textContent = e?.message || 'Código inválido o vencido.'; errEl.hidden = false; }
        }
      });
      requestAnimationFrame(() => body.querySelector('#v2-2fa-unlock-input')?.focus());
    };

    const renderExplain = () => {
      if (titleEl) titleEl.textContent = 'Segundo factor requerido';
      if (subEl) subEl.textContent = `Para ${actionLabel} necesitás activar el segundo factor en este equipo.`;
      body.innerHTML = `
        <div class="v2-2fa-stack">
          <p class="v2-phone-privacy-note">
            <strong>¿Por qué se pide esto?</strong> Vía protege con segundo factor las operaciones que autorizan nuevos equipos, crean integraciones/agentes o comparten acceso por más de 1 hora, evitando que un proceso local no autorizado actúe por su cuenta.
          </p>
          <p class="v2-2fa-error" id="v2-2fa-explain-err" hidden></p>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${nativeAuth.available ? `<button type="button" class="v2-btn v2-btn-accent" data-v2-2fa-start-native style="width:100%;justify-content:center;">Activar con ${esc(nativeAuth.label)}</button>` : ''}
            <button type="button" class="v2-btn ${nativeAuth.available ? 'v2-btn-glass' : 'v2-btn-accent'}" data-v2-2fa-start-setup style="width:100%;justify-content:center;">${nativeAuth.available ? 'Activar con autenticador (TOTP)' : 'Activar ahora'}</button>
            <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-close-dialog="v2-2fa-dialog" style="width:100%;justify-content:center;">Cancelar</button>
          </div>
        </div>
      `;
      const errEl = body.querySelector('#v2-2fa-explain-err');
      body.querySelector('[data-v2-2fa-start-native]')?.addEventListener('click', () => runNativeEnable(errEl));
      body.querySelector('[data-v2-2fa-start-setup]')?.addEventListener('click', () => void renderTotpSetup());
    };

    openDialog('v2-2fa-dialog');
    if (mode === 'explain' || needsSetup) renderExplain();
    else if (mode === 'unlock') renderTotpUnlock();
    else void renderTotpSetup();
  });
}

function openSecurityModal() {
  const body = document.querySelector('#v2-security-body');
  const native = isNativeRuntime();
  body.innerHTML = `
    <div class="v2-stage-row">
      <div class="v2-stage-top"><span class="v2-stage-name">Cifrado de esta sesión</span><span class="v2-badge-clean">${native ? 'Nativo' : 'Web'}</span></div>
      <span class="v2-stage-meta">${native
        ? 'En la misma red, tus equipos se hablan por TLS, con el certificado de cada uno fijado al vincularlos. Por internet, cada paquete va cifrado de punta a punta con AES-256-GCM. La clave combina P-256 y ML-KEM-768 (resistente a computadoras cuánticas) cuando los dos equipos lo soportan, y desde entonces ese equipo no acepta volver a la versión anterior. Los mensajes que esperan en el relay van sellados con X25519 y ML-KEM-768.'
        : 'Este navegador es un equipo más de tu cuenta y se habla con los otros por el relay. Cada paquete va cifrado de punta a punta con AES-256-GCM, con una clave que combina P-256 y ML-KEM-768 (resistente a computadoras cuánticas) cuando el otro equipo lo soporta. Los mensajes que esperan en el relay van sellados con X25519 y ML-KEM-768. El relay solo los reenvía: no puede leerlos.'}</span>
    </div>
    <div class="v2-stage-row">
      <div class="v2-stage-top"><span class="v2-stage-name">Limpieza de enlaces</span><span class="v2-badge-clean">Activa</span></div>
      <span class="v2-stage-meta">Se quitan parámetros de seguimiento (utm, igsh, fbclid y similares) antes de compartir o abrir vistas previas.</span>
    </div>
    <div class="v2-stage-row">
      <div class="v2-stage-top"><span class="v2-stage-name">Verificación de contactos</span><span class="v2-badge-clean">QR</span></div>
      <span class="v2-stage-meta">Compará el código que muestra el QR en ambos equipos antes de confiar en un contacto nuevo.</span>
    </div>
    <div class="v2-stage-row">
      <div class="v2-stage-top"><span class="v2-stage-name">${native ? 'Bóveda y biometría' : 'Sin biometría en la web'}</span><span class="v2-badge-clean">${native ? 'Sistema' : 'No'}</span></div>
      <span class="v2-stage-meta">${native
        ? 'Las llaves se guardan en Keychain, DPAPI o Android Keystore y el desbloqueo biométrico depende del sistema operativo.'
        : 'El navegador no ofrece bloqueo biométrico nativo ni muestra una frase semilla en esta pantalla.'}</span>
    </div>
  `;
  openDialog('v2-security-dialog');
}

const readerState = { items: [], msgIdx: 0, slideIdx: 0, animating: false, fit: 'contain', zoom: 1, panX: 0, panY: 0, trail: [], trailIdx: 0, histMenuOpen: false };

function renderReaderHistoryBar() {
  const slot = document.getElementById('v2-ql-hist-slot');
  if (!slot) return;
  const tr = readerState.trail || [];
  if (tr.length <= 1) {
    slot.innerHTML = '';
    return;
  }
  const idx = Math.max(0, Math.min(readerState.trailIdx, tr.length - 1));
  const canBack = idx > 0;
  const canFwd = idx < tr.length - 1;
  slot.innerHTML = `
    <div class="v2-ql-hist-pill" role="group" aria-label="Historial de relacionados">
      <button type="button" class="v2-ql-hist-btn" data-v2-hist-step="-1" ${canBack ? '' : 'disabled'} title="Anterior en el recorrido" aria-label="Atrás">←</button>
      <button type="button" class="v2-ql-hist-btn" data-v2-hist-step="1" ${canFwd ? '' : 'disabled'} title="Siguiente en el recorrido" aria-label="Adelante">→</button>
      <button type="button" class="v2-ql-hist-btn is-list ${readerState.histMenuOpen ? 'is-open' : ''}" data-v2-hist-menu title="Ver recorrido (${tr.length})" aria-expanded="${readerState.histMenuOpen ? 'true' : 'false'}">▾ ${tr.length}</button>
      ${readerState.histMenuOpen ? `
        <div class="v2-ql-hist-pop" role="menu" aria-label="Lista de recorrido">
          ${tr.map((item, i) => `
            <button type="button" class="v2-ql-hist-item ${i === idx ? 'is-current' : ''}" data-v2-hist-goto="${i}" role="menuitem">
              <span class="v2-ql-hist-num">${i + 1}</span>
              <span class="v2-ql-hist-txt">${esc(item.title)}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function buildChapterLinks(rawUrl) {
  if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) return [];
  try {
    const u = new URL(rawUrl);
    const full = u.pathname + u.search;
    const hash = u.hash || '';
    const padFmt = (n, sample) => (sample.length > 1 && sample.startsWith('0') ? String(n).padStart(sample.length, '0') : String(n));

    const kwRe = /(capitulo|cap|chapter|ch|episodio|ep|parte|part|tomo|volumen|vol|issue)([-_ /=]?)(\d{1,4})(?=$|[/?#&._-])/i;
    const kwM = kwRe.exec(full);
    if (kwM) {
      const current = parseInt(kwM[3], 10);
      if (Number.isFinite(current) && current >= 1 && current <= 5000) {
        const pretty = /^ep/i.test(kwM[1]) ? 'Ep.' : /^part/i.test(kwM[1]) ? 'Parte' : /^vol|^tomo/i.test(kwM[1]) ? 'Vol.' : 'Cap.';
        const out = [];
        for (let n = Math.max(1, current - 2); n <= current + 3; n++) {
          const rep = `${kwM[1]}${kwM[2]}${padFmt(n, kwM[3])}`;
          const nextUrl = n === current ? rawUrl : `${u.origin}${full.slice(0, kwM.index)}${rep}${full.slice(kwM.index + kwM[0].length)}${hash}`;
          out.push({ num: n, label: `${pretty} ${padFmt(n, kwM[3])}`, current: n === current, url: nextUrl });
        }
        return out;
      }
    }

    const trRe = /^(\/[a-z0-9][a-z0-9._-]{2,}(?:\/[a-z0-9._-]+)*\/)(\d{1,4})(\/?)$/i;
    const trM = trRe.exec(u.pathname);
    if (trM) {
      const current = parseInt(trM[2], 10);
      if (Number.isFinite(current) && current >= 1 && current <= 2500 && !(current >= 1900 && current <= 2099)) {
        const out = [];
        for (let n = Math.max(1, current - 2); n <= current + 3; n++) {
          const nextUrl = n === current ? rawUrl : `${u.origin}${trM[1]}${padFmt(n, trM[2])}${trM[3]}${u.search || ''}${hash}`;
          out.push({ num: n, label: `Ep. ${padFmt(n, trM[2])}`, current: n === current, url: nextUrl });
        }
        return out;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function applyQuickLookView() {
  const stage = document.getElementById('v2-ql-stage');
  const media = stage?.querySelector('img, video');
  if (!stage || !media) return;
  stage.classList.toggle('is-cover', readerState.fit === 'cover');
  stage.classList.toggle('is-native', readerState.fit === 'none');
  stage.classList.toggle('is-zoomed', readerState.zoom > 1.01);
  if (readerState.zoom <= 1.01) {
    readerState.zoom = 1;
    readerState.panX = 0;
    readerState.panY = 0;
    media.style.transform = '';
  } else {
    media.style.transform = `translate3d(${readerState.panX}px, ${readerState.panY}px, 0) scale(${readerState.zoom})`;
  }
  document.querySelectorAll('[data-v2-ql-fit]').forEach(b => b.classList.toggle('is-active', b.dataset.v2QlFit === readerState.fit && readerState.zoom === 1));
  const zLbl = document.getElementById('v2-ql-zoom-label');
  if (zLbl) zLbl.textContent = `${Math.round(readerState.zoom * 100)}%`;
}

function setQuickLookZoom(nextZoom) {
  readerState.zoom = Math.max(1, Math.min(5, Number(nextZoom.toFixed(2))));
  if (readerState.zoom <= 1.01) { readerState.zoom = 1; readerState.panX = 0; readerState.panY = 0; }
  applyQuickLookView();
}

function getReaderTimeline() {
  const peerId = appState.activePeerId || appState.peers[0]?.id;
  const list = appState.messages[peerId] || Object.values(appState.messages).flat();
  return list.filter(m => hasMessageMultimedia(m)).map(m => {
    if (m.link) return m;
    const isActualGif = Boolean(m.gif.isVideo) || /\.gif(\?|$)/i.test(String(m.gif.src || '')) || /\bgif\b/i.test(String(m.gif.title || ''));
    const safeTitle = (m.gif.title && !/^blob$/i.test(String(m.gif.title).trim()))
      ? String(m.gif.title).trim()
      : (isActualGif ? 'GIF' : 'Imagen');
    const isExternalUrl = /^https?:\/\//i.test(String(m.gif.src || ''));
    return {
      ...m,
      link: {
        site: m.gif.isVideo ? 'GIF · Video' : (isActualGif ? 'GIF' : 'Imagen adjunta'),
        title: safeTitle,
        url: isExternalUrl ? m.gif.src : '',
        image: m.gif.isVideo ? '' : m.gif.src,
        hasVideo: Boolean(m.gif.isVideo),
        videoUrl: m.gif.isVideo ? m.gif.src : '',
        slides: [{ kind: m.gif.isVideo ? 'video' : 'image', src: m.gif.src, poster: m.gif.isVideo ? '' : m.gif.src }],
        desc: String(m.text || '').trim(),
      },
    };
  });
}

function renderReaderContent(dir = 0, isPostChange = false, { preserveStage = false } = {}) {
  const dlg = document.getElementById('v2-reader-dialog');
  if (readerState.items.length && (!Number.isInteger(readerState.msgIdx) || readerState.msgIdx < 0 || readerState.msgIdx >= readerState.items.length)) {
    readerState.msgIdx = readerState.items.length - 1;
  }
  const m = readerState.items[readerState.msgIdx];
  if (!dlg || !m?.link) return;
  const link = m.link;
  const fallbackYtId = (!link.slides?.length && !link.videoUrl)
    ? extractClientYouTubeId(link.embedUrl || link.url || '')
    : '';
  // Pages that embed a YouTube video keep it as slide 0 in the preview, matching the feed card,
  // so opening without a live player still lands on the video and not on the page's cover image.
  const linkYtId = extractClientYouTubeId(link.embedUrl || link.url || '');
  const ytSlide0 = linkYtId && link.slides?.length && !['video', 'embed'].includes(link.slides[0]?.kind)
    ? [{ kind: 'embed', src: buildClientYouTubeEmbedUrl(linkYtId, { autoplay: true }), poster: link.slides[0]?.src || link.image || '' }, ...link.slides.slice(1)]
    : null;
  const slides = ytSlide0 || (link.slides?.length
    ? link.slides
    : (fallbackYtId
      ? [{ kind: 'embed', src: buildClientYouTubeEmbedUrl(fallbackYtId, { autoplay: true }), poster: link.image || '' }]
      : (link.image ? [{ kind: link.hasVideo ? 'video' : 'image', src: link.videoUrl || link.image, poster: link.image }] : [])));
  readerState.slideIdx = Math.max(0, Math.min(readerState.slideIdx, Math.max(0, slides.length - 1)));
  const activeSlide = slides[readerState.slideIdx];

  document.querySelector('#v2-reader-site').textContent = `${readerState.msgIdx + 1} / ${readerState.items.length}`;
  const cleanReaderTitle = stripPreviewBoilerplate(link.title) || stripPreviewBoilerplate(link.site) || 'Enlace';
  const cleanReaderAuthor = stripPreviewBoilerplate(link.author || '');
  const cleanReaderDesc = stripPreviewBoilerplate(link.desc || '');
  document.querySelector('#v2-reader-title').textContent = cleanReaderAuthor ? `${cleanReaderAuthor} · ${cleanReaderTitle}` : cleanReaderTitle;

  const body = document.querySelector('#v2-reader-body');
  const computeVideoProxy = (src, pageUrl = '') => {
    if (typeof src !== 'string' || !/^https:\/\//i.test(src)) return '';
    const refParam = pageUrl && /^https:\/\//i.test(pageUrl) ? `&ref=${encodeURIComponent(pageUrl)}` : '';
    if (isLocalDesktopHost()) {
      if (/^https:\/\/(?:video\.twimg\.com|[^/]*(?:fbcdn\.net|cdninstagram\.com))\//i.test(src)) {
        return `/api/link-video?url=${encodeURIComponent(src)}`;
      }
      return `/api/media-proxy?url=${encodeURIComponent(src)}${refParam}`;
    }
    if (/^https:\/\/via-labs\.local/i.test(location.origin) || !window.viaNative) {
      const androidProxyOrigin = window.viaAndroidCore?.getMediaProxyOrigin?.() || '';
      return `${androidProxyOrigin}/api/media-proxy?url=${encodeURIComponent(src)}${refParam}`;
    }
    return '';
  };
  const isKnownStandardEmbed = (u) => /^https:\/\/(?:www\.)?(?:youtube-nocookie\.com\/embed\/|youtube\.com\/embed\/|player\.vimeo\.com\/video\/|platform\.twitter\.com\/embed\/)/i.test(u);
  const isSafeEmbedIframe = (u) => {
    if (typeof u !== 'string' || !/^https:\/\//i.test(u)) return false;
    if (window.viaAndroidCore && /^https:\/\/platform\.twitter\.com\/embed\//i.test(u)) return false;
    if (isKnownStandardEmbed(u)) return true;
    try {
      const eu = new URL(u);
      const h = eu.hostname.toLowerCase();
      if (!h || h === 'localhost' || h.endsWith('.local') || /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|::1|\[::1\])/.test(h)) return false;
      // Social login-wall embeds (IG/FB) are handled via preview card instead of broken login iframe
      if (/(?:^|\.)(?:instagram\.com|facebook\.com|fb\.watch)$/i.test(h)) return false;
      return true;
    } catch {
      return false;
    }
  };
  const buildExternalPreviewCard = (posterUrl, targetUrl, siteLabel, authorLabel) => {
    const label = siteLabel || 'la app original';
    const hasPoster = Boolean(posterUrl && /^https?:\/\/|^\/api\/|^data:image\//i.test(posterUrl));
    if (hasPoster) {
      return `<div class="v2-ql-ext-full">
        <a class="v2-ql-ext-full-link" href="${esc(targetUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir en ${esc(label)}">
          <img class="v2-ql-img" src="${esc(posterUrl)}" alt="${esc(link.title || label)}" referrerpolicy="no-referrer" draggable="false">
          <span class="v2-ql-ext-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><polygon points="8,5 20,12 8,19"/></svg></span>
        </a>
        <div class="v2-ql-stage-ref v2-ql-ext-pill">
          <a href="${esc(targetUrl)}" target="_blank" rel="noopener noreferrer">Abrir en ${esc(label)} ↗</a>
          <button type="button" class="v2-ql-ext-retry" data-v2-ql-retry="${esc(targetUrl)}" title="Reintentar vista previa" aria-label="Reintentar vista previa">↻</button>
        </div>
      </div>`;
    }
    return `<div class="v2-ql-external-card">
      <div class="v2-ql-ext-bar">
        <div class="v2-ql-ext-copy">
          <strong>${esc(authorLabel ? `${authorLabel} · ${label}` : label)}</strong>
          <small>Abrí esta publicación directamente en ${esc(label)}.</small>
        </div>
        <div class="v2-ql-ext-actions">
          <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-ql-retry="${esc(targetUrl)}">Reintentar</button>
          <a class="v2-btn v2-btn-accent v2-btn-sm" href="${esc(targetUrl)}" target="_blank" rel="noopener noreferrer">Abrir en ${esc(label)} ↗</a>
        </div>
      </div>
    </div>`;
  };
  const resolveEmbedFallback = (slide, lnk) => {
    if (slide?.fallback && !/\.(?:mp4|webm|m4v|ogv)(?:\?|$)/i.test(slide.fallback) && isSafeEmbedIframe(slide.fallback)) return slide.fallback;
    if (lnk?.embedUrl && isSafeEmbedIframe(lnk.embedUrl)) return lnk.embedUrl;
    const raw = String(lnk?.url || '');
    const xM = raw.match(/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/i);
    if (xM && !window.viaAndroidCore) return `https://platform.twitter.com/embed/Tweet.html?id=${xM[1]}&theme=dark&dnt=true`;
    const ytM = raw.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    if (ytM) return buildClientYouTubeEmbedUrl(ytM[1], { autoplay: true });
    return '';
  };
  const activeProxyFallback = activeSlide?.kind === 'video' ? computeVideoProxy(activeSlide.src, link?.url || '') : '';
  const activeEmbedFallback = activeSlide?.kind === 'video' ? resolveEmbedFallback(activeSlide, link) : '';
  const activeQualities = activeSlide?.kind === 'video'
    ? (Array.isArray(activeSlide.qualities) && activeSlide.qualities.length > 1
      ? activeSlide.qualities
      : (Array.isArray(link.qualities) && link.qualities.length > 1 ? link.qualities : []))
    : [];
  const activeSubtitles = activeSlide?.kind === 'video'
    ? (Array.isArray(activeSlide.subtitles) && activeSlide.subtitles.length
      ? activeSlide.subtitles
      : (Array.isArray(link.subtitles) && link.subtitles.length ? link.subtitles : []))
    : [];
  const useSameOriginProxyForSubs = isLocalDesktopHost() || Boolean(window.viaAndroidCore) || /^https:\/\/via-labs\.local/i.test(location.origin);
  const subTracksHtml = activeSubtitles.map((sub, idx) => {
    const subSrc = (useSameOriginProxyForSubs && /^https:\/\//i.test(sub.src))
      ? `/api/media-proxy?url=${encodeURIComponent(sub.src)}`
      : sub.src;
    return `<track kind="subtitles" src="${esc(subSrc)}" srclang="${esc(sub.lang || 'es')}" label="${esc(sub.label || `Sub ${idx + 1}`)}"${idx === 0 ? ' default' : ''}>`;
  }).join('');
  const siteDisplayName = link.site || (/instagram\.com/i.test(link.url || '') ? 'Instagram' : (/tiktok\.com/i.test(link.url || '') ? 'TikTok' : 'la app original'));
  let stageHtml = '<div class="v2-ql-empty">Sin multimedia</div>';
  const borrowedMatch = (readerBorrowedMedia && readerBorrowedMedia.msgId === m.id && Number(readerBorrowedMedia.slideIdx || 0) === readerState.slideIdx && readerBorrowedMedia.node)
    ? readerBorrowedMedia
    : null;
  if (activeSlide) {
    if (activeSlide.kind === 'video') {
      const isDirectAndroidX = Boolean(window.viaAndroidCore) && /^https:\/\/video\.twimg\.com\//i.test(activeSlide.src || '');
      const useAndroidProxyFirst = Boolean(window.viaAndroidCore) && Boolean(activeProxyFallback) && !isDirectAndroidX;
      const directSrc = useAndroidProxyFirst ? activeProxyFallback : getCachedVideoSrc(activeSlide.src);
      const fallbackSrcAttr = useAndroidProxyFirst ? activeSlide.src : activeProxyFallback;
      const isSameOriginSrc = typeof directSrc === 'string' && directSrc.startsWith('/');
      const qlQualRows = activeQualities.length > 1
        ? [
            `<button type="button" class="v2-gear-opt is-selected" data-v2-ql-qual="${esc(activeSlide.src)}" data-v2-ql-qlabel="Automática"><span>Automática</span><span class="v2-gear-check">✓</span></button>`,
            ...activeQualities.map(q => `<button type="button" class="v2-gear-opt ${q.src === activeSlide.src ? 'is-selected' : ''}" data-v2-ql-qual="${esc(q.src)}" data-v2-ql-qlabel="${esc(q.label || 'HD')}"><span>${esc(q.label || 'HD')}</span><span class="v2-gear-check">✓</span></button>`),
          ].join('')
        : '<button type="button" class="v2-gear-opt is-selected" data-v2-ql-qual="" data-v2-ql-qlabel="Automática"><span>Automática</span><span class="v2-gear-check">✓</span></button>';
      const vidNodeHtml = (borrowedMatch?.kind === 'video')
        ? '<div class="v2-ql-borrow-slot" data-v2-ql-borrow-slot></div>'
        : `<video class="v2-ql-video" src="${esc(directSrc)}" ${fallbackSrcAttr ? `data-fallback-src="${esc(fallbackSrcAttr)}"` : ''} ${activeEmbedFallback ? `data-embed-fallback="${esc(activeEmbedFallback)}"` : ''} poster="${esc(activeSlide.poster || link.image || '')}" referrerpolicy="no-referrer" preload="auto" autoplay muted loop playsinline>${subTracksHtml}</video>`;
      stageHtml = `<div class="v2-ql-video-wrap is-playing" id="v2-ql-video-wrap">${vidNodeHtml}<div class="v2-feed-player-bar" data-v2-ql-controls role="group" aria-label="Controles de video"><div class="v2-feed-timeline-bar">${buildHeatmapSvg(link.heatmap)}<div class="v2-feed-scrubber" data-v2-ql-scrubber role="slider" aria-label="Progreso del video" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="v2-feed-rail"><div class="v2-feed-progress" data-v2-ql-progress></div><span class="v2-feed-thumb" data-v2-ql-thumb></span></div></div></div><div class="v2-feed-ctrl-row"><div class="v2-feed-ctrl-left"><button type="button" class="v2-fctrl-btn" data-v2-ql-pause aria-label="Pausar o reanudar" title="Pausar / Reanudar"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button></div><div class="v2-feed-ctrl-right"><span class="v2-feed-time" data-v2-ql-time>0:00</span><div class="v2-cc-wrap" data-v2-ql-cc-wrap><div class="v2-cc-pop" data-v2-cc-pop hidden></div><button type="button" class="v2-fctrl-btn v2-fctrl-cc" data-v2-ql-cc aria-label="Subtítulos" aria-pressed="false" title="Subtítulos (clic) · Voz y traducir (mantener o clic derecho)" hidden>CC</button></div><div class="v2-vol-wrap"><div class="v2-vol-pop" data-v2-vol-pop><input type="range" class="v2-vol-slider" data-v2-ql-vol min="0" max="1" step="0.05" value="0" aria-label="Volumen"></div><button type="button" class="v2-fctrl-btn" data-v2-ql-mute aria-label="Activar o silenciar sonido" title="Sonido"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg></button></div><div class="v2-gear-wrap"><div class="v2-gear-pop" data-v2-ql-gear-pop hidden><div class="v2-gear-pane" data-v2-ql-pane="main"><button type="button" class="v2-gear-row" data-v2-ql-nav="speed"><span>Velocidad</span><span class="v2-gear-val"><em data-v2-ql-speed-lbl>1x</em> ›</span></button><button type="button" class="v2-gear-row" data-v2-ql-nav="quality"><span>Calidad</span><span class="v2-gear-val"><em data-v2-ql-qual-lbl>Auto</em> ›</span></button><button type="button" class="v2-gear-row" data-v2-ql-nav="subs"><span>Subtítulos y voz</span><span class="v2-gear-val"><em data-v2-ql-sub-lbl>Auto</em> ›</span></button></div><div class="v2-gear-pane" data-v2-ql-pane="speed" hidden><button type="button" class="v2-gear-back" data-v2-ql-nav="main">‹ Velocidad</button>${['0.5', '0.75', '1', '1.25', '1.5', '2'].map(r => `<button type="button" class="v2-gear-opt ${r === '1' ? 'is-selected' : ''}" data-v2-ql-speed="${r}"><span>${r === '1' ? 'Normal (1x)' : `${r}x`}</span><span class="v2-gear-check">✓</span></button>`).join('')}</div><div class="v2-gear-pane" data-v2-ql-pane="quality" hidden><button type="button" class="v2-gear-back" data-v2-ql-nav="main">‹ Calidad</button>${qlQualRows}</div><div class="v2-gear-pane" data-v2-ql-pane="subs" hidden><button type="button" class="v2-gear-back" data-v2-ql-nav="main">‹ Subtítulos y voz</button><div data-v2-ql-sub-list></div></div></div><button type="button" class="v2-fctrl-btn" data-v2-ql-gear aria-label="Configuración de reproducción" title="Velocidad y calidad"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button></div><button type="button" class="v2-fctrl-btn" data-v2-ql-dl aria-label="Descargar video" title="Descargar video"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button><button type="button" class="v2-fctrl-btn" data-v2-ql-pip aria-label="Imagen en imagen" title="Imagen en imagen (PiP)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1" fill="currentColor"/></svg></button><button type="button" class="v2-fctrl-btn" data-v2-ql-fs-vid aria-label="Pantalla completa" title="Pantalla completa"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg></button></div></div></div></div>`;
    } else if (activeSlide.kind === 'embed') {
      if (isSafeEmbedIframe(activeSlide.src)) {
        const ytEmbedM = String(activeSlide.src).match(/^https:\/\/(?:www\.)?(?:youtube-nocookie|youtube)\.com\/embed\/([A-Za-z0-9_-]{11})/i);
        const ytResume = ytEmbedM ? getEffectiveYtTime(ytEmbedM[1], link?.url || '') : 0;
        const ytMuted = ytEmbedM ? (ytLiveStates.get(ytEmbedM[1])?.muted ?? false) : false;
        const embedSrc = ytEmbedM ? buildClientYouTubeEmbedUrl(ytEmbedM[1], { autoplay: true, mute: ytMuted, start: ytResume }) : activeSlide.src;
        const sandboxAttr = isKnownStandardEmbed(embedSrc) ? '' : ' sandbox="allow-scripts allow-same-origin allow-presentation allow-fullscreen"';
        stageHtml = (borrowedMatch?.kind === 'embed')
          ? '<div class="v2-ql-borrow-slot" data-v2-ql-borrow-slot></div>'
          : `<iframe class="v2-ql-iframe" ${ytEmbedM ? `data-v2-yt-id="${esc(ytEmbedM[1])}"` : ''} src="${esc(embedSrc)}"${sandboxAttr} referrerpolicy="no-referrer-when-downgrade" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen></iframe>`;
      } else {
        viaDiag?.track?.('preview', 'embed_restricted_fallback', { level: 'warn', url: link.url || activeSlide.src, detail: 'Replaced restricted social embed with preview card' });
        stageHtml = buildExternalPreviewCard(activeSlide.poster || link.image || '', link.url || activeSlide.src, siteDisplayName, link.handle || link.author || '');
      }
    } else {
      stageHtml = `<img class="v2-ql-img" src="${esc(activeSlide.src)}" alt="${esc(link.title)}" referrerpolicy="no-referrer" draggable="false">`;
    }
  }

  const isVideoSlide = activeSlide?.kind === 'video' || activeSlide?.kind === 'embed';
  const formatCompactRefUrl = (raw) => {
    try {
      const u = new URL(String(raw || ''));
      const host = u.hostname.replace(/^www\./i, '');
      const p = (u.pathname || '/').replace(/\/+$/, '');
      const full = p && p !== '/' ? `${host}${p}` : host;
      return full.length > 46 ? `${full.slice(0, 45)}…` : full;
    } catch {
      return String(raw || '').slice(0, 46);
    }
  };
  const stageRefUrl = (!isVideoSlide && /^https?:\/\//i.test(activeSlide?.href || link.resourceUrl || link.url || ''))
    ? (activeSlide?.href || link.resourceUrl || link.url)
    : '';
  const detailRefUrls = [];
  const pushDetailRef = (raw, label) => {
    if (!raw || !/^https?:\/\//i.test(raw)) return;
    if (detailRefUrls.some(it => it.url === raw)) return;
    detailRefUrls.push({ url: raw, text: formatCompactRefUrl(raw), label });
  };
  if (activeSlide?.href && activeSlide.href !== link.url) pushDetailRef(activeSlide.href, 'Imagen vinculada');
  if (link.resourceUrl && link.resourceUrl !== link.url) pushDetailRef(link.resourceUrl, 'Enlace citado');
  const mediaOptsHtml = (activeSlide?.kind === 'video' && (activeQualities.length > 1 || activeSubtitles.length > 0)) ? `
    <div class="v2-ql-media-opts" role="group" aria-label="Opciones de video">
      ${activeQualities.length > 1 ? `
        <label class="v2-ql-opt-wrap" title="Calidad de video">
          <span class="v2-ql-opt-lbl">HD</span>
          <select class="v2-ql-opt-select" id="v2-ql-quality-select" aria-label="Calidad de video">
            ${activeQualities.map(q => `<option value="${esc(q.src)}" ${q.src === activeSlide.src ? 'selected' : ''}>${esc(q.label)}</option>`).join('')}
          </select>
        </label>
      ` : ''}
      ${activeSubtitles.length > 0 ? `
        <label class="v2-ql-opt-wrap" title="Subtítulos">
          <span class="v2-ql-opt-lbl">CC</span>
          <select class="v2-ql-opt-select" id="v2-ql-subs-select" aria-label="Subtítulos">
            <option value="-1">Off</option>
            ${activeSubtitles.map((s, i) => `<option value="${i}"${i === 0 ? ' selected' : ''}>${esc(s.label || s.lang || `Sub ${i + 1}`)}</option>`).join('')}
          </select>
        </label>
      ` : ''}
    </div>` : '';
  const isVerticalSocial = /(?:instagram\.com|tiktok\.com|facebook\.com\/reel|fb\.watch|youtube\.com\/shorts)/i.test(String(link.url || ''));
  const buildChatSamePlatformVideos = () => {
    if (!isVideoSlide || (Array.isArray(link.related) && link.related.length > 0)) return [];
    const curUrl = sanitizeUrlClient(link.url || '');
    const curHost = (() => { try { return new URL(curUrl).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return ''; } })();
    if (!curHost) return [];
    const curAuthor = String(link.handle || link.author || '').replace(/^@+/, '').trim().toLowerCase();
    const curTags = new Set([...String(cleanReaderDesc || '').matchAll(/#([a-zA-Z0-9_\u00C0-\u024F]{2,32})/g)].map(tm => tm[1].toLowerCase()));
    const seen = new Set(curUrl ? [curUrl] : []);
    const candidates = [];
    const addCandidate = (item, msgIdx) => {
      const lnk = item?.link;
      if (!lnk?.url) return;
      const hasVid = Boolean(lnk.hasVideo || lnk.videoUrl || lnk.slides?.some(s => s?.kind === 'video' || s?.kind === 'embed'));
      if (!hasVid) return;
      const u = sanitizeUrlClient(lnk.url);
      if (!u || seen.has(u)) return;
      const h = (() => { try { return new URL(u).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return ''; } })();
      const samePlatform = Boolean(h && (h === curHost || h.endsWith(`.${curHost}`) || curHost.endsWith(`.${h}`)));
      const a = String(lnk.handle || lnk.author || '').replace(/^@+/, '').trim().toLowerCase();
      const sameCreator = Boolean(curAuthor && a && a === curAuthor);
      let sharedTags = 0;
      if (curTags.size) {
        const txt = `${lnk.title || ''} ${lnk.desc || ''}`;
        for (const tm of txt.matchAll(/#([a-zA-Z0-9_\u00C0-\u024F]{2,32})/g)) {
          if (curTags.has(tm[1].toLowerCase())) sharedTags++;
        }
      }
      // Strict match: never mix unrelated sites/posts
      if (!sameCreator && !samePlatform && sharedTags === 0) return;
      seen.add(u);
      const score = (sameCreator ? 50 : 0) + (samePlatform ? 25 : 0) + (sharedTags * 15) + (msgIdx >= 0 ? 5 : 0);
      const thumb = lnk.image || lnk.slides?.find(s => s?.poster)?.poster || '';
      const siteTag = /instagram\.com/i.test(h) ? 'IG' : /tiktok\.com/i.test(h) ? 'TikTok' : /(?:facebook|fb\.watch)/i.test(h) ? 'FB' : /(?:x|twitter)\.com/i.test(h) ? 'X' : /youtu/i.test(h) ? 'YT' : (lnk.site || h);
      candidates.push({
        score,
        url: u,
        title: stripPreviewBoilerplate(lnk.title || lnk.desc || lnk.site || 'Video'),
        author: stripPreviewBoilerplate(lnk.author || lnk.handle || lnk.site || ''),
        thumb,
        badge: sameCreator ? 'Mismo creador' : siteTag,
        msgIdx,
      });
    };
    (readerState.items || []).forEach((it, idx) => addCandidate(it, idx));
    for (const list of Object.values(appState.messages || {})) {
      if (!Array.isArray(list)) continue;
      for (const it of list) addCandidate(it, -1);
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, 8);
  };
  const chatMatchedVideos = [];
  const nextInner = `
    <div class="v2-ql-layout">
      <div class="v2-ql-stage-wrap ${isVideoSlide ? 'is-video-stage' : ''}" id="v2-ql-stage-wrap">
        <div class="v2-ql-stage ${dir > 0 ? 'enter-from-right' : dir < 0 ? 'enter-from-left' : ''}" id="v2-ql-stage">
          ${stageHtml}
          <div class="v2-ql-flash" id="v2-ql-flash"></div>
          <div class="v2-ql-speed" id="v2-ql-speed">2×</div>
        </div>
        ${mediaOptsHtml}
        ${slides.length > 1 ? `
          <button type="button" class="v2-ql-arrow prev" data-v2-ql-slide="-1" aria-label="Slide anterior">${ICONS.chevLeft}</button>
          <button type="button" class="v2-ql-arrow next" data-v2-ql-slide="1" aria-label="Slide siguiente">${ICONS.chevRight}</button>
          <div class="v2-ql-dots ${isVideoSlide ? 'is-video-dots' : ''}">
            ${slides.map((_, i) => `<button type="button" class="v2-ql-dot ${i === readerState.slideIdx ? 'is-active' : ''}" data-v2-ql-goto="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}
          </div>
        ` : ''}
        ${stageRefUrl && !(window.viaAndroidCore || window.innerWidth <= 720) ? `
        <a class="v2-ql-stage-ref" href="${esc(stageRefUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(stageRefUrl)}">
          <span class="v2-ql-stage-ref-ico" aria-hidden="true">🔗</span>
          <span class="v2-ql-stage-ref-txt">${esc(formatCompactRefUrl(stageRefUrl))}</span>
          <span class="v2-ql-stage-ref-ext" aria-hidden="true">↗</span>
        </a>` : ''}
        ${!isVideoSlide && !(window.viaAndroidCore || window.innerWidth <= 720) ? `
        <div class="v2-fit-pill v2-stage-fit-overlay" role="group" aria-label="Ajuste y zoom de pantalla">
          <button type="button" class="v2-fit-btn ${readerState.fit === 'contain' ? 'is-active' : ''}" data-v2-ql-fit="contain">Fit</button>
          <button type="button" class="v2-fit-btn ${readerState.fit === 'cover' ? 'is-active' : ''}" data-v2-ql-fit="cover">Auto</button>
          <button type="button" class="v2-fit-btn ${readerState.fit === 'none' ? 'is-active' : ''}" data-v2-ql-fit="none">1:1</button>
          <span class="v2-fit-sep" aria-hidden="true"></span>
          <button type="button" class="v2-fit-btn" data-v2-ql-zoom="-0.35" title="Alejar (−)" aria-label="Alejar">−</button>
          <button type="button" class="v2-fit-btn" id="v2-ql-zoom-label" data-v2-ql-zoom="reset" title="Restablecer zoom (0)">100%</button>
          <button type="button" class="v2-fit-btn" data-v2-ql-zoom="0.35" title="Acercar (+)" aria-label="Acercar">+</button>
          <span class="v2-fit-sep" aria-hidden="true"></span>
          <button type="button" class="v2-fit-btn v2-fit-fs-btn" data-v2-ql-fs-stage title="Pantalla completa" aria-label="Pantalla completa">${ICONS.expand}</button>
        </div>` : ''}
      </div>
      <aside class="v2-ql-details" id="v2-ql-details" data-sheet="rest">
        <div class="v2-sheet-grabber-wrap" id="v2-sheet-grabber" aria-hidden="true"><span class="v2-sheet-grabber"></span></div>
        <div class="v2-card-byline">
          <span class="v2-card-avatar">${link.avatar ? `<img src="${esc(androidCachedThumb(link.avatar))}" alt="">` : esc((cleanReaderAuthor || cleanReaderTitle || link.site || '?').charAt(0).toUpperCase())}</span>
          <div class="v2-card-byline-text">
            <strong>${esc((cleanReaderAuthor && cleanReaderAuthor.toLowerCase() !== String(link.site || '').toLowerCase()) ? cleanReaderAuthor : (cleanReaderTitle || link.author || link.site))}</strong>
            <small>${esc(link.handle ? `${link.handle} · ${link.site}` : (link.site || ''))}</small>
          </div>
          ${link.price ? `<span class="v2-price-pill">${esc(link.price)}</span>` : ''}
        </div>
        ${(() => {
          const chapters = (Array.isArray(link.episodes) && link.episodes.length > 1) ? link.episodes : buildChapterLinks(link.url);
          const hasChapters = chapters.length > 1;
          const sourceRelated = Array.isArray(link.related) ? link.related : [];
          const usingChatFallback = sourceRelated.length === 0 && chatMatchedVideos.length > 0;
          const rawRelated = usingChatFallback ? chatMatchedVideos : sourceRelated;
          const isCreatorRelated = !usingChatFallback && sourceRelated.length > 0 && sourceRelated.some(r => /instagram\.com\/(?:p|reel)\//i.test(r?.url || ''));
          const isVideoSite = Boolean((link.hasVideo || isVideoSlide || hasChapters || sourceRelated.length >= 2) && !isCreatorRelated && !link.isProduct && !/(?:instagram\.com|x\.com|twitter\.com|facebook\.com|fb\.watch)/i.test(link.url || ''));
          const validComments = (Array.isArray(link.comments) ? link.comments : []).filter(c => {
            const txt = String(c?.text || '').trim();
            return txt.length >= 2 && !/^(?:cargando|loading|comentario)\b\.{0,3}$/i.test(txt);
          });
          const hasComments = Boolean(!isVideoSite && validComments.length);
          // Always show an even, balanced grid: 4 (if 5), 6 (if 6–7), up to 8 (if 8+)
          const cappedRelated = rawRelated.slice(0, 8);
          const unifiedRelated = (cappedRelated.length > 2 && cappedRelated.length % 2 === 1)
            ? cappedRelated.slice(0, cappedRelated.length - 1)
            : cappedRelated;
          const isMobileSheet = Boolean(window.viaAndroidCore || window.innerWidth <= 720);
          const hasRelated = isMobileSheet
            ? Boolean(unifiedRelated.length > 0 && appState.mobileRelated)
            : Boolean(unifiedRelated.length > 0 && (!isVideoSite || appState.videoRelated));
          const showMobileRelatedOptIn = Boolean(isMobileSheet && unifiedRelated.length > 0 && !appState.mobileRelated);
          const showReaderDesc = Boolean(cleanReaderDesc && !isVideoSite);
          const creatorName = (cleanReaderAuthor || link.handle || '').replace(/^@+/, '').trim();
          const relatedHeading = isMobileSheet
            ? 'Post relacionados'
            : (usingChatFallback
              ? `Más de ${link.site || 'esta red'} en tus chats`
              : (isCreatorRelated && creatorName
                ? `Más publicaciones de ${creatorName}`
                : (link.isProduct ? 'Productos relacionados' : (link.hasVideo ? 'Videos relacionados' : 'Más publicaciones'))));
          // Only show jump tabs when there are deeper sections (Capítulos / Comentarios) — avoid redundant Texto / Publicaciones pills
          const navTabs = (hasChapters || hasComments) ? `
            <div class="v2-ql-jump-tabs" role="tablist" aria-label="Secciones">
              ${hasChapters ? `<button type="button" class="v2-ql-jump-tab" data-v2-ql-jump="v2-ql-sec-chapters">Capítulos</button>` : ''}
              ${hasComments ? `<button type="button" class="v2-ql-jump-tab" data-v2-ql-jump="v2-ql-sec-comments">${link.isProduct ? 'Opiniones' : 'Comentarios'} (${validComments.length})</button>` : ''}
              ${hasRelated ? `<button type="button" class="v2-ql-jump-tab" data-v2-ql-jump="v2-ql-sec-related">${usingChatFallback ? 'En tus chats' : (isCreatorRelated ? 'Publicaciones' : 'Relacionados')} (${unifiedRelated.length})</button>` : ''}
            </div>` : '';
          return `${navTabs}
        <div class="v2-ql-sheet-extra" id="v2-ql-sheet-extra">
          ${detailRefUrls.length && !isVideoSite ? `
            <div class="v2-ql-ref-links" aria-label="Enlaces de referencia">
              ${detailRefUrls.map((ref, ri) => {
                let refHost = '';
                try { refHost = new URL(ref.url).hostname; } catch {}
                const favUrl = refHost ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(refHost)}&sz=32` : '';
                return `
                <a class="v2-ql-ref-link is-oneline ${ri === 0 && detailRefUrls.length > 1 ? 'is-primary' : ''}" href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer" title="${esc(ref.url)}">
                  ${favUrl ? `<img class="v2-ql-ref-fav" src="${esc(favUrl)}" alt="" width="14" height="14" referrerpolicy="no-referrer">` : ''}
                  <span class="v2-ql-ref-url">${esc(ref.text)}</span>
                  <span class="v2-ql-ref-ext" aria-hidden="true">↗</span>
                </a>`;
              }).join('')}
            </div>
          ` : ''}
          ${link.price ? `<div class="v2-product-row">${link.installments ? `<span class="v2-meta-chip">${esc(link.installments)}</span>` : ''}${link.shipping ? `<span class="v2-meta-chip is-green">${esc(link.shipping)}</span>` : ''}${link.rating ? `<span class="v2-meta-chip">${esc(link.rating)}</span>` : ''}</div>` : ''}
          ${showReaderDesc ? `<p class="v2-ql-desc" id="v2-ql-sec-desc">${formatRichPostText(cleanReaderDesc, { msgId: m.id || '', inQuickLook: true, hasVideo: Boolean(link.hasVideo || link.videoUrl || slides.some(s => s?.kind === 'video')) })}</p>` : ''}
          ${hasChapters ? `
            <div class="v2-ql-section" id="v2-ql-sec-chapters">
              <h4>Capítulos</h4>
              <div class="v2-ql-chapters">
                ${chapters.map(ch => ch.current
                  ? `<span class="v2-ql-chapter-pill is-current">${esc(ch.label)}</span>`
                  : `<button type="button" class="v2-ql-chapter-pill" data-v2-open-related="${esc(ch.url)}" data-v2-rel-title="${esc(ch.label)}">${esc(ch.label)}</button>`
                ).join('')}
              </div>
            </div>
          ` : ''}
          ${hasComments ? `
            <div class="v2-ql-section" id="v2-ql-sec-comments">
              <h4>${link.isProduct ? 'Opiniones' : 'Comentarios'} (${validComments.length})</h4>
              ${validComments.map(c => `<div class="v2-ql-comment"><strong>${esc(c.author)}</strong><p>${esc(c.text)}</p></div>`).join('')}
            </div>
          ` : ''}
          ${showMobileRelatedOptIn ? `
            <div class="v2-ql-section" id="v2-ql-sec-related-optin">
              <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" style="width:100%" data-v2-action="toggle-mobile-related">Mostrar Post relacionados (${unifiedRelated.length})</button>
            </div>
          ` : (isMobileSheet && unifiedRelated.length === 0 ? `
            <div class="v2-ql-section" id="v2-ql-sec-related-loading">
              <small style="color:var(--v2-ink-muted)">${link._detailLoading ? 'Buscando post relacionados…' : 'Sin post relacionados para este enlace'}</small>
            </div>
          ` : '')}
          ${hasRelated ? `
            <div class="v2-ql-section" id="v2-ql-sec-related">
              <div class="v2-ql-sec-head-row">
                <h4>${esc(relatedHeading)} (${unifiedRelated.length})</h4>
                ${isMobileSheet
                  ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-action="toggle-mobile-related" title="Ocultar Post relacionados">Ocultar</button>`
                  : (isVideoSite ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-action="toggle-video-related" title="Ocultar relacionados">Ocultar</button>` : '')}
              </div>
              <div class="v2-ql-related ${isCreatorRelated ? (unifiedRelated.length === 6 ? 'is-creator-grid' : 'is-creator-grid is-cols-2') : (isVideoSite ? 'is-video-grid' : (isVerticalSocial ? 'is-vertical-feed' : ''))}">
                ${unifiedRelated.map(r => {
                  const cleanThumb = String(r.thumb || '')
                    .replace(/\\+u0026/gi, '&')
                    .replace(/\\+u0025/gi, '%')
                    .replace(/\\+%/g, '%')
                    .replace(/&amp;/g, '&');
                  const thumbSrc = cleanThumb ? androidCachedThumb(cleanThumb) : '';
                  const playSvg = '<svg viewBox="0 0 12 12" aria-hidden="true"><polygon points="3,1.8 10.2,6 3,10.2" fill="currentColor"/></svg>';
                  const playBadge = isCreatorRelated && (r.isVideo || /\/reel\//i.test(r.url || ''))
                    ? `<span class="v2-ql-rel-play" aria-hidden="true">${playSvg}</span>`
                    : '';
                  const overlayTitle = isVideoSite && (r.title || r.author)
                    ? `<span class="v2-ql-rel-overlay-title"><span>${esc(r.title || r.author)}</span></span>`
                    : '';
                  const thumbHtml = thumbSrc
                    ? `<div class="v2-ql-rel-thumb"><img class="v2-ql-rel-img" src="${esc(thumbSrc)}" data-v2-rel-orig-src="${esc(cleanThumb)}" data-v2-rel-ref="${esc(link.url || r.url || '')}" alt="" referrerpolicy="no-referrer">${playBadge}${r.badge ? `<span class="v2-ql-rel-badge">${esc(r.badge)}</span>` : ''}${overlayTitle}</div>`
                    : ((isVideoSlide || isCreatorRelated || isVideoSite) ? `<div class="v2-ql-rel-thumb is-ph">${playSvg}${r.badge ? `<span class="v2-ql-rel-badge">${esc(r.badge)}</span>` : ''}${overlayTitle}</div>` : '');
                  const captionHtml = (isCreatorRelated || isVideoSite) ? '' : `<span>${esc(r.title || r.author || 'Ver')}</span>`;
                  if (Number.isInteger(r.msgIdx) && r.msgIdx >= 0) {
                    return `<button type="button" class="v2-ql-rel-card is-clickable" data-v2-ql-jump-msg="${r.msgIdx}" title="${esc(r.title || '')}">${thumbHtml}${captionHtml}</button>`;
                  }
                  if (r.url) {
                    return `<button type="button" class="v2-ql-rel-card is-clickable" data-v2-open-related="${esc(r.url)}" data-v2-rel-title="${esc(r.title || '')}" data-v2-rel-thumb="${esc(cleanThumb)}" title="${esc(r.title || creatorName || 'Ver')}">${thumbHtml}${captionHtml}</button>`;
                  }
                  return `<div class="v2-ql-rel-card">${thumbHtml}${captionHtml}</div>`;
                }).join('')}
              </div>
            </div>
          ` : ''}
          ${(() => {
            const u = String(link.url || '');
            const tags = [...new Set([...String(cleanReaderDesc || '').matchAll(/#([a-zA-Z0-9_\u00C0-\u024F]{2,32})/g)].map(tm => tm[1]))].slice(0, 8);
            if (!tags.length) return '';
            let tagBase = '';
            if (/instagram\.com/i.test(u)) tagBase = 'https://www.instagram.com/explore/tags/';
            else if (/tiktok\.com/i.test(u)) tagBase = 'https://www.tiktok.com/tag/';
            else if (/(?:facebook\.com|fb\.watch)/i.test(u)) tagBase = 'https://www.facebook.com/hashtag/';
            else if (/(?:x|twitter)\.com/i.test(u)) tagBase = 'https://x.com/hashtag/';
            else if (/(?:youtube\.com|youtu\.be)/i.test(u)) tagBase = 'https://www.youtube.com/hashtag/';
            if (!tagBase) return '';
            return `<div class="v2-ql-section v2-ql-tags-bottom"><div class="v2-ql-chapters">${tags.map(tg => `<a class="v2-ql-chapter-pill" href="${esc(tagBase + encodeURIComponent(tg))}" target="_blank" rel="noopener noreferrer">#${esc(tg)} ↗</a>`).join('')}</div></div>`;
          })()}
        </div>`;
        })()}
        <div class="v2-ql-footer-actions">
          <a class="v2-btn v2-btn-accent v2-btn-sm" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">Abrir original ↗</a>
        </div>
      </aside>
    </div>
  `;

  readerState.zoom = 1;
  readerState.panX = 0;
  readerState.panY = 0;
  const prevQlUrl = body.dataset.v2QlUrl || '';
  const curQlUrl = String(link.url || '');
  const prevSheetState = (prevQlUrl && prevQlUrl === curQlUrl)
    ? (body.querySelector('#v2-ql-details')?.dataset?.sheet || 'rest')
    : 'rest';
  let preservedRelatedEl = null;
  if (prevQlUrl && prevQlUrl === curQlUrl) {
    const existingRel = body.querySelector('#v2-ql-sec-related');
    if (existingRel && existingRel.querySelector('.v2-ql-rel-img')) {
      preservedRelatedEl = existingRel;
    }
  }
  const existingLiveStage = preserveStage
    ? body.querySelector('#v2-ql-stage-wrap')
    : null;
  const existingHasLivePlayer = Boolean(existingLiveStage?.querySelector?.('.v2-ql-iframe, .v2-ql-video'));
  if (preserveStage && existingHasLivePlayer) {
    const tmp = document.createElement('div');
    tmp.innerHTML = nextInner;
    const freshDetails = tmp.querySelector('#v2-ql-details');
    const oldDetails = body.querySelector('#v2-ql-details');
    if (freshDetails && oldDetails) {
      if (prevSheetState && prevSheetState !== 'rest') freshDetails.dataset.sheet = prevSheetState;
      if (preservedRelatedEl) {
        const fr = freshDetails.querySelector('#v2-ql-sec-related');
        if (fr) fr.replaceWith(preservedRelatedEl);
      }
      oldDetails.replaceWith(freshDetails);
      renderReaderHistoryBar();
  syncReaderFullscreenUi(Boolean(dlg.classList.contains('is-stage-fullscreen')));
      return;
    }
  }
  if (readerBorrowedMedia?.node && body.contains(readerBorrowedMedia.node) && !(borrowedMatch && borrowedMatch.node === readerBorrowedMedia.node)) {
    readerBorrowedMedia = null;
  }
  const stagedBorrowed = (borrowedMatch && borrowedMatch.node && body.contains(borrowedMatch.node))
    ? borrowedMatch
    : null;
  if (stagedBorrowed) {
    // Rescue live node temporarily if body.innerHTML runs while it is inside
    try {
      if (typeof document.body.moveBefore === 'function') {
        document.body.moveBefore(stagedBorrowed.node, null);
      } else {
        document.body.append(stagedBorrowed.node);
      }
    } catch {}
  }
  body.dataset.v2QlUrl = curQlUrl;
  body.innerHTML = nextInner;
  const borrowSlot = body.querySelector('[data-v2-ql-borrow-slot]');
  if (borrowedMatch?.node && borrowSlot) {
    const targetParent = borrowSlot.parentElement;
    try {
      if (typeof targetParent.moveBefore === 'function') {
        targetParent.moveBefore(borrowedMatch.node, borrowSlot);
      } else {
        targetParent.insertBefore(borrowedMatch.node, borrowSlot);
      }
      borrowSlot.remove();
    } catch {}
    if (borrowedMatch.kind === 'video') {
      borrowedMatch.node.className = 'v2-ql-video';
      borrowedMatch.node._viaBorrowedWasPlaying = !borrowedMatch.node.paused;
      borrowedMatch.node._viaBorrowedFromFeed = true;
      if (borrowedMatch.node._viaBorrowedWasPlaying) {
        void borrowedMatch.node.play().catch(() => {});
      }
    } else if (borrowedMatch.kind === 'embed') {
      borrowedMatch.node.className = 'v2-ql-iframe';
      if (borrowedMatch.ytId) bindYtFrameMessaging(borrowedMatch.node, borrowedMatch.ytId);
    }
  }
  const qlEmbedFrame = body.querySelector('#v2-ql-stage .v2-ql-iframe');
  if (qlEmbedFrame && qlEmbedFrame.dataset.v2YtId) {
    bindYtFrameMessaging(qlEmbedFrame, qlEmbedFrame.dataset.v2YtId);
  }
  if (prevSheetState && prevSheetState !== 'rest') {
    const freshSheet = body.querySelector('#v2-ql-details');
    if (freshSheet) freshSheet.dataset.sheet = prevSheetState;
  }
  if (preservedRelatedEl) {
    const freshRel = body.querySelector('#v2-ql-sec-related');
    if (freshRel) freshRel.replaceWith(preservedRelatedEl);
  }
  renderReaderHistoryBar();
  syncReaderFullscreenUi(Boolean(dlg.classList.contains('is-stage-fullscreen')));
  const stage = document.querySelector('#v2-ql-stage');
  const detailsPanel = document.querySelector('#v2-ql-details');
  if (stage && dir !== 0) {
    const startX = dir > 0 ? 44 : -44;
    stage.classList.remove('enter-from-right', 'enter-from-left');
    stage.classList.add('is-settled');
    stage.style.opacity = '0.82';
    stage.style.transition = 'opacity 180ms ease';
    if (typeof window.viaSpringToZero === 'function') {
      window.viaSpringToZero(stage, startX, 0, dir > 0 ? -90 : 90, 0, { k: 320, d: 28, maxX: 48 });
    } else {
      stage.style.transform = `translate3d(${startX}px, 0, 0)`;
      void stage.offsetWidth;
      stage.style.transition = 'transform 340ms cubic-bezier(0.22, 1.12, 0.36, 1), opacity 180ms ease';
      stage.style.transform = 'translate3d(0, 0, 0)';
    }
    requestAnimationFrame(() => { if (stage.isConnected) stage.style.opacity = '1'; });
    if (isPostChange && detailsPanel && typeof window.viaSpringToZero === 'function') {
      const dStart = dir > 0 ? 22 : -22;
      window.viaSpringToZero(detailsPanel, dStart, 0, dir > 0 ? -45 : 45, 0, { k: 340, d: 30, maxX: 24 });
    }
  } else if (stage) {
    stage.classList.add('is-settled');
  }
    if (activeSlide?.kind === 'embed' && !isSafeEmbedIframe(activeSlide.src)) {
      const doRefresh = (btn = null) => {
        if (btn) { btn.disabled = true; btn.textContent = '…'; }
        requestLinkPreview(link.url, true, true)
          .then(fresh => {
            if (!fresh) return;
            const upgraded = normalizePreviewMeta(link.url, fresh);
            if (!upgraded) return;
            upgraded._detailLoaded = true;
            upgraded._hydrated = true;
            upgraded._embedRefreshTried = true;
            if (msg) msg.link = upgraded;
            if (linkReaderState.open && (upgraded.videoUrl || upgraded.slides?.some(s => s.kind === 'video'))) {
              renderLinkReader();
            } else if (btn) {
              btn.disabled = false;
              btn.textContent = '↻';
            }
          })
          .catch(() => { if (btn) { btn.disabled = false; btn.textContent = '↻'; } });
      };
      // Automatically try once to fetch direct playable MP4 inside Vía before settling on external fallback
      if (!link._embedRefreshTried && link.url) {
        link._embedRefreshTried = true;
        doRefresh(null);
      }
      const retryBtn = stage?.querySelector('[data-v2-ql-retry]');
      retryBtn?.addEventListener('click', () => doRefresh(retryBtn));
    }
    const qlVideo = stage?.querySelector('.v2-ql-video');
  if (qlVideo) {
    const isBorrowedQl = Boolean(qlVideo._viaBorrowedFromFeed);
    const wasBorrowedPlaying = Boolean(qlVideo._viaBorrowedWasPlaying);
    delete qlVideo._viaBorrowedFromFeed;
    delete qlVideo._viaBorrowedWasPlaying;
    let triedFallback = false;
    let triedEmbed = false;
    let qlSettled = Boolean(isBorrowedQl && (qlVideo.readyState >= 2 || qlVideo.videoWidth > 0 || !qlVideo.paused || wasBorrowedPlaying));
    let qlHangTimer = null;
    if (!isBorrowedQl) {
      qlVideo.muted = true;
      qlVideo.defaultMuted = true;
    }
    const savedSec = isBorrowedQl ? 0 : (typeof feedVideoPlayer?.getResumeTime === 'function' ? feedVideoPlayer.getResumeTime(activeSlide?.src || '', link?.url || '') : 0);
    let appliedResume = Boolean(isBorrowedQl);
    const mountStaticCover = () => {
      if (!stage) return false;
      viaDiag?.track?.('video', 'ql_video_fallback_card', { level: 'error', url: link?.url || activeSlide?.src || '' });
      const coverSrc = activeSlide?.poster || link.image || '';
      const wrap = document.createElement('div');
      wrap.innerHTML = buildExternalPreviewCard(coverSrc, link?.url || activeSlide?.src || '', siteDisplayName, link?.handle || link?.author || '');
      const card = wrap.firstElementChild;
      if (card) qlVideo.replaceWith(card);
      body.querySelector('.v2-ql-media-opts')?.remove();
      return true;
    };
    let triedFreshPreview = false;
    const tryRefreshExpiredMedia = () => {
      if (triedFreshPreview || !link?.url || !/^https:\/\//i.test(link.url)) return false;
      triedFreshPreview = true;
      viaDiag?.track?.('video', 'ql_refresh_expired', { url: link.url });
      requestLinkPreview(link.url, true, true)
        .then(fresh => {
          if (!fresh || !qlVideo.isConnected) return;
          const upgraded = normalizePreviewMeta(link.url, fresh);
          if (!upgraded) return;
          upgraded._detailLoaded = true;
          upgraded._hydrated = true;
          const prevRelMap = new Map((Array.isArray(link?.related) ? link.related : []).filter(r => r?.url && r?.thumb).map(r => [r.url, r.thumb]));
          if (Array.isArray(upgraded.related) && prevRelMap.size) {
            upgraded.related = upgraded.related.map(r => {
              const prevT = prevRelMap.get(r?.url);
              if (prevT && (!r.thumb || (prevT.startsWith('data:') && !String(r.thumb).startsWith('data:')))) {
                return { ...r, thumb: prevT };
              }
              return r;
            });
          } else if ((!upgraded.related || !upgraded.related.length) && Array.isArray(link?.related) && link.related.length) {
            upgraded.related = link.related;
          }
          if (msg) msg.link = upgraded;
          if (linkReaderState.open) renderLinkReader();
        })
        .catch(() => {});
      return true;
    };
    const mountRemoteEmbed = () => {
      const embedUrl = qlVideo.dataset.embedFallback;
      // Never dump an Instagram /embed/ iframe that renders a white "4xx Client Error" page
      if (!embedUrl || /instagram\.com\/.*\/embed/i.test(embedUrl)) {
        tryRefreshExpiredMedia();
        return false;
      }
      if (triedEmbed || !stage) return false;
      triedEmbed = true;
      clearTimeout(qlHangTimer); qlHangTimer = null;
      const iframe = document.createElement('iframe');
      iframe.className = 'v2-ql-iframe';
      iframe.src = embedUrl;
      iframe.title = cleanReaderTitle || 'Reproductor remoto';
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen');
      iframe.allowFullscreen = true;
      qlVideo.replaceWith(iframe);
      body.querySelector('.v2-ql-media-opts')?.remove();
      return true;
    };
    let switchingQuality = false;
    let prevGoodSrc = qlVideo.src;
    let prevGoodValue = activeSlide?.src || '';
    let prevGoodLabel = '';
    let prevGoodTime = 0;
    let prevGoodPaused = false;
    let prevGoodMuted = true;
    const triedQualitySrcs = new Set([activeSlide?.src || ''].filter(Boolean));
    const handleVideoFailure = () => {
      if (!qlVideo.isConnected) return;
      const fb = qlVideo.dataset.fallbackSrc;
      if (!triedFallback && fb && qlVideo.src !== fb) {
        triedFallback = true;
        clearTimeout(qlHangTimer);
        qlHangTimer = setTimeout(() => {
          if (!qlSettled && qlVideo.isConnected) {
            if (switchingQuality && prevGoodSrc) {
              switchingQuality = false;
              qlVideo.dataset.fallbackSrc = '';
              qlVideo.src = prevGoodSrc;
              qlVideo.load();
              qlVideo.addEventListener('loadedmetadata', () => {
                try {
                  if (prevGoodTime > 0.1 && Number.isFinite(qlVideo.duration) && prevGoodTime < qlVideo.duration - 0.25) qlVideo.currentTime = prevGoodTime;
                  qlVideo.muted = prevGoodMuted;
                  if (!prevGoodPaused) void qlVideo.play().catch(() => {});
                } catch {}
              }, { once: true });
              const qs = body.querySelector('#v2-ql-quality-select');
              if (qs && prevGoodValue) qs.value = prevGoodValue;
              showToast(`Resolución no disponible · volviendo a ${prevGoodLabel || 'anterior'}`);
              return;
            }
            if (!mountRemoteEmbed()) mountStaticCover();
          }
        }, 9000);
        qlVideo.src = fb;
        qlVideo.load();
        void qlVideo.play().catch(() => {});
        return;
      }
      clearTimeout(qlHangTimer); qlHangTimer = null;
      if (switchingQuality && prevGoodSrc) {
        switchingQuality = false;
        qlVideo.dataset.fallbackSrc = '';
        qlVideo.src = prevGoodSrc;
        qlVideo.load();
        qlVideo.addEventListener('loadedmetadata', () => {
          try {
            if (prevGoodTime > 0.1 && Number.isFinite(qlVideo.duration) && prevGoodTime < qlVideo.duration - 0.25) qlVideo.currentTime = prevGoodTime;
            qlVideo.muted = prevGoodMuted;
            if (!prevGoodPaused) void qlVideo.play().catch(() => {});
          } catch {}
        }, { once: true });
        const qs = body.querySelector('#v2-ql-quality-select');
        if (qs && prevGoodValue) qs.value = prevGoodValue;
        showToast(`Resolución no disponible · volviendo a ${prevGoodLabel || 'anterior'}`);
        return;
      }
      // Step down to next available lower quality before giving up to remote iframe
      const nextQual = (link.qualities || []).find(q => q?.src && !triedQualitySrcs.has(q.src));
      if (nextQual) {
        triedQualitySrcs.add(nextQual.src);
        triedFallback = false;
        const nextPlay = getCachedVideoSrc(nextQual.src);
        const nextFb = computeVideoProxy(nextQual.src);
        qlVideo.dataset.fallbackSrc = nextFb && nextFb !== nextPlay ? nextFb : '';
        const qs = body.querySelector('#v2-ql-quality-select');
        if (qs) qs.value = nextQual.src;
        prevGoodValue = nextQual.src;
        prevGoodLabel = nextQual.label || '';
        qlHangTimer = setTimeout(() => { if (!qlSettled && qlVideo.isConnected) handleVideoFailure(); }, 9000);
        qlVideo.src = nextPlay;
        qlVideo.load();
        void qlVideo.play().catch(() => {});
        return;
      }
      if (!mountRemoteEmbed()) mountStaticCover();
    };
    const checkPlayableMeta = () => {
      if (!qlVideo.isConnected) return;
      if (!Number.isFinite(qlVideo.duration) || qlVideo.duration <= 0.25) {
        handleVideoFailure();
        return;
      }
      if (qlVideo.videoWidth > 0 && qlVideo.readyState >= 2) {
        qlSettled = true;
        switchingQuality = false;
        prevGoodSrc = qlVideo.currentSrc || qlVideo.src;
        clearTimeout(qlHangTimer); qlHangTimer = null;
      }
      if (!switchingQuality && !appliedResume && savedSec > 0.1 && savedSec < qlVideo.duration - 0.25) {
        appliedResume = true;
        try { qlVideo.currentTime = savedSec; } catch {}
      }
    };
    qlVideo.addEventListener('loadedmetadata', checkPlayableMeta);
    qlVideo.addEventListener('canplay', checkPlayableMeta);
    qlVideo.addEventListener('playing', checkPlayableMeta);
    qlVideo.addEventListener('error', handleVideoFailure);
    if (!qlSettled) {
      qlHangTimer = setTimeout(() => {
        if (!qlSettled && qlVideo.isConnected && (!Number.isFinite(qlVideo.duration) || qlVideo.duration <= 0.25 || qlVideo.videoWidth === 0 || qlVideo.readyState < 2)) {
          handleVideoFailure();
        }
      }, 8000);
    }
    const qualSel = body.querySelector('#v2-ql-quality-select');
    if (qualSel) {
      prevGoodValue = qualSel.value;
      prevGoodLabel = qualSel.options[qualSel.selectedIndex]?.textContent || '';
      qualSel.addEventListener('change', () => {
        const nextSrc = qualSel.value;
        if (!nextSrc) return;
        const resolvedNext = getCachedVideoSrc(nextSrc);
        if (qlVideo.src === resolvedNext || qlVideo.currentSrc === resolvedNext) return;
        prevGoodSrc = qlVideo.currentSrc || qlVideo.src;
        prevGoodTime = Number.isFinite(qlVideo.currentTime) ? qlVideo.currentTime : 0;
        prevGoodPaused = qlVideo.paused;
        prevGoodMuted = qlVideo.muted;
        const nextLabel = qualSel.options[qualSel.selectedIndex]?.textContent || 'HD';
        switchingQuality = true;
        qlSettled = false;
        triedFallback = false;
        clearTimeout(qlHangTimer);
        qlHangTimer = setTimeout(() => {
          if (switchingQuality && !qlSettled && qlVideo.isConnected) handleVideoFailure();
        }, 8000);
        qlVideo.dataset.fallbackSrc = computeVideoProxy(nextSrc);
        qlVideo.src = resolvedNext;
        qlVideo.addEventListener('loadedmetadata', () => {
          try {
            if (prevGoodTime > 0.1 && Number.isFinite(qlVideo.duration) && prevGoodTime < qlVideo.duration - 0.25) {
              qlVideo.currentTime = prevGoodTime;
            }
            qlVideo.muted = prevGoodMuted;
            prevGoodValue = nextSrc;
            prevGoodLabel = nextLabel;
            if (!prevGoodPaused) void qlVideo.play().catch(() => {});
          } catch {}
        }, { once: true });
        qlVideo.load();
        void qlVideo.play().catch(() => {});
        showToast(`Cambiando a ${nextLabel}…`);
      });
    }
    const subsSel = body.querySelector('#v2-ql-subs-select');
    // Wire unified X-style custom player controls for QuickLook full-width video
    const qlWrap = stage?.querySelector('#v2-ql-video-wrap');
    if (qlWrap) {
      const SVG_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';
      const SVG_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
      const SVG_MUTED = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
      const SVG_VOL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
      const pauseBtn = qlWrap.querySelector('[data-v2-ql-pause]');
      const muteBtn = qlWrap.querySelector('[data-v2-ql-mute]');
      const volSlider = qlWrap.querySelector('[data-v2-ql-vol]');
      const ccWrapEl = qlWrap.querySelector('[data-v2-ql-cc-wrap]');
      const ccPopEl = ccWrapEl?.querySelector('[data-v2-cc-pop]');
      const ccBtn = qlWrap.querySelector('[data-v2-ql-cc]');
      const gearBtn = qlWrap.querySelector('[data-v2-ql-gear]');
      const gearPop = qlWrap.querySelector('[data-v2-ql-gear-pop]');
      const subListEl = qlWrap.querySelector('[data-v2-ql-sub-list]');
      const subLblEl = qlWrap.querySelector('[data-v2-ql-sub-lbl]');
      const dlBtn = qlWrap.querySelector('[data-v2-ql-dl]');
      const pipBtn = qlWrap.querySelector('[data-v2-ql-pip]');
      const fsBtn = qlWrap.querySelector('[data-v2-ql-fs-vid]');
      const qlA11y = attachVideoAccessibility(qlVideo, {
        ccBtn,
        ccWrapEl,
        ccPopEl,
        subListEl,
        subLblEl,
        subsSelect: subsSel,
        onAfterSelect: () => {
          if (gearPop) {
            gearPop.hidden = true;
            qlWrap.classList.remove('has-menu-open');
          }
        },
      });
      bindCcHoldInteractions(ccWrapEl, () => qlA11y);
      if (subsSel) {
        subsSel.addEventListener('change', () => {
          const idx = Number(subsSel.value);
          qlA11y?.setTrack(idx, { showCc: idx >= 0, toast: true });
        });
      }
      const progEl = qlWrap.querySelector('[data-v2-ql-progress]');
      const thumbEl = qlWrap.querySelector('[data-v2-ql-thumb]');
      const timeEl = qlWrap.querySelector('[data-v2-ql-time]');
      const scrubberEl = qlWrap.querySelector('[data-v2-ql-scrubber]');
      const speedLbl = qlWrap.querySelector('[data-v2-ql-speed-lbl]');
      const qualLbl = qlWrap.querySelector('[data-v2-ql-qual-lbl]');
      let lastVol = 0.85;
      const syncQlUi = () => {
        if (!qlVideo.isConnected) return;
        qlWrap.classList.toggle('is-paused', Boolean(qlVideo.paused));
        if (pauseBtn) pauseBtn.innerHTML = qlVideo.paused ? SVG_PLAY : SVG_PAUSE;
        const effVol = qlVideo.muted ? 0 : (Number.isFinite(qlVideo.volume) ? qlVideo.volume : lastVol);
        if (muteBtn) muteBtn.innerHTML = (qlVideo.muted || effVol <= 0.01) ? SVG_MUTED : SVG_VOL;
        if (volSlider) volSlider.value = String(effVol);
        if (speedLbl) speedLbl.textContent = `${qlVideo.playbackRate || 1}x`;
        const dur = Number.isFinite(qlVideo.duration) && qlVideo.duration > 0 ? qlVideo.duration : 0;
        const cur = Number.isFinite(qlVideo.currentTime) ? qlVideo.currentTime : 0;
        const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
        if (progEl) progEl.style.width = `${pct.toFixed(2)}%`;
        if (thumbEl) thumbEl.style.left = `${pct.toFixed(2)}%`;
        if (scrubberEl) scrubberEl.setAttribute('aria-valuenow', String(Math.round(pct)));
        if (timeEl) timeEl.textContent = dur > 0 ? `${formatVideoTime(cur)} / ${formatVideoTime(dur)}` : formatVideoTime(cur);
      };
      qlVideo.addEventListener('timeupdate', syncQlUi);
      qlVideo.addEventListener('loadedmetadata', syncQlUi);
      qlVideo.addEventListener('play', syncQlUi);
      qlVideo.addEventListener('pause', syncQlUi);
      qlVideo.addEventListener('volumechange', syncQlUi);
      const isTouchQl = Boolean(window.viaAndroidCore || window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 720);
      const showQlControls = () => {
        qlWrap.classList.add('is-controls-open');
        clearTimeout(qlWrap._hudTimer);
        if (!qlVideo.paused) {
          qlWrap._hudTimer = setTimeout(() => {
            if (!qlWrap.classList.contains('is-scrubbing') && !qlWrap.classList.contains('has-menu-open')) {
              qlWrap.classList.remove('is-controls-open');
            }
          }, 3400);
        }
      };
      qlVideo.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isTouchQl) {
          if (!qlWrap.classList.contains('is-controls-open')) {
            showQlControls();
            return;
          }
          qlWrap.classList.remove('is-controls-open');
          clearTimeout(qlWrap._hudTimer);
          return;
        }
        if (qlVideo.paused) void qlVideo.play().catch(() => {});
        else qlVideo.pause();
        syncQlUi();
      });
      pauseBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (qlVideo.paused) void qlVideo.play().catch(() => {});
        else qlVideo.pause();
        syncQlUi();
        if (isTouchQl) showQlControls();
      });
      muteBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        qlVideo.muted = !qlVideo.muted;
        if (!qlVideo.muted && qlVideo.volume <= 0.05) qlVideo.volume = lastVol || 0.85;
        syncQlUi();
      });
      volSlider?.addEventListener('input', (e) => {
        e.stopPropagation();
        const val = Math.max(0, Math.min(1, Number(volSlider.value) || 0));
        if (val > 0.01) lastVol = val;
        qlVideo.volume = val;
        qlVideo.muted = val <= 0.01;
        syncQlUi();
      });
      syncQlUi();
      gearBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!gearPop) return;
        const willOpen = gearPop.hidden;
        gearPop.hidden = !willOpen;
        qlWrap.classList.toggle('has-menu-open', willOpen);
        if (willOpen) gearPop.querySelectorAll('[data-v2-ql-pane]').forEach(p => { p.hidden = p.dataset.v2QlPane !== 'main'; });
      });
      gearPop?.addEventListener('click', (e) => {
        e.stopPropagation();
        const nav = e.target?.closest?.('[data-v2-ql-nav]');
        if (nav) {
          gearPop.querySelectorAll('[data-v2-ql-pane]').forEach(p => { p.hidden = p.dataset.v2QlPane !== nav.dataset.v2QlNav; });
          return;
        }
        const sp = e.target?.closest?.('[data-v2-ql-speed]');
        if (sp) {
          qlVideo.playbackRate = Number(sp.dataset.v2QlSpeed) || 1;
          gearPop.querySelectorAll('[data-v2-ql-speed]').forEach(b => b.classList.toggle('is-selected', b === sp));
          gearPop.hidden = true;
          qlWrap.classList.remove('has-menu-open');
          syncQlUi();
          return;
        }
        const qBtn = e.target?.closest?.('[data-v2-ql-qual]');
        if (qBtn) {
          const nextSrc = qBtn.dataset.v2QlQual || '';
          const nextLabel = qBtn.dataset.v2QlQlabel || 'HD';
          if (qualLbl) qualLbl.textContent = nextLabel;
          gearPop.querySelectorAll('[data-v2-ql-qual]').forEach(b => b.classList.toggle('is-selected', b === qBtn));
          gearPop.hidden = true;
          qlWrap.classList.remove('has-menu-open');
          if (nextSrc && qualSel) {
            qualSel.value = nextSrc;
            qualSel.dispatchEvent(new Event('change'));
          }
        }
      });
      dlBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const dlSrc = activeSlide?.src || qlVideo.currentSrc || qlVideo.src || '';
        const safeName = String(link?.title || 'via-video').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 48) || 'via-video';
        downloadMediaAsset(dlSrc, safeName.endsWith('.mp4') ? safeName : `${safeName}.mp4`);
      });
      pipBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (document.pictureInPictureElement === qlVideo) {
          void document.exitPictureInPicture?.().catch(() => {});
        } else {
          void feedVideoPlayer?.openFloatingPip?.(qlVideo, {
            title: link?.title || '',
            msgId: m?.id || '',
            url: link?.url || '',
            slideIdx: readerState.slideIdx || 0,
            poster: activeSlide?.poster || link?.image || '',
            fromQuickLook: true,
          });
        }
      });
      fsBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleReaderStageFullscreen();
      });
      syncReaderFullscreenUi(Boolean(dlg.classList.contains('is-stage-fullscreen')));
      if (scrubberEl) {
        let lastSeekCommit = 0;
        let pendingSeekSec = null;
        const paintScrub = (clientX, commit = false) => {
          if (!Number.isFinite(qlVideo.duration) || qlVideo.duration <= 0) return;
          const rect = scrubberEl.getBoundingClientRect();
          if (rect.width <= 0) return;
          const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          const sec = ratio * qlVideo.duration;
          pendingSeekSec = sec;
          if (progEl) progEl.style.width = `${(ratio * 100).toFixed(2)}%`;
          if (thumbEl) thumbEl.style.left = `${(ratio * 100).toFixed(2)}%`;
          if (timeEl) timeEl.textContent = `${formatVideoTime(sec)} / ${formatVideoTime(qlVideo.duration)}`;
          const now = performance.now();
          if (commit || now - lastSeekCommit >= 160) {
            lastSeekCommit = now;
            qlVideo.currentTime = sec;
          }
        };
        scrubberEl.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          qlWrap.classList.add('is-scrubbing');
          try { scrubberEl.setPointerCapture?.(e.pointerId); } catch {}
          paintScrub(e.clientX, true);
          const onM = (me) => { me.preventDefault(); paintScrub(me.clientX, false); };
          const onU = () => {
            qlWrap.classList.remove('is-scrubbing');
            if (pendingSeekSec !== null && Number.isFinite(qlVideo.duration)) {
              qlVideo.currentTime = pendingSeekSec;
              pendingSeekSec = null;
            }
            document.removeEventListener('pointermove', onM);
            document.removeEventListener('pointerup', onU);
            document.removeEventListener('pointercancel', onU);
          };
          document.addEventListener('pointermove', onM, { passive: false });
          document.addEventListener('pointerup', onU);
          document.addEventListener('pointercancel', onU);
        });
        scrubberEl.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
      }
      syncQlUi();
    }
    void qlVideo.play().catch(() => {});
  }
  applyQuickLookView();

  // Drag-to-pan when zoomed > 1x + double-click zoom toggle on images
  if (stage) {
    let panning = false, startX = 0, startY = 0, origX = 0, origY = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (readerState.zoom <= 1.01 || e.button !== 0 || e.target.closest('button')) return;
      panning = true;
      startX = e.clientX; startY = e.clientY;
      origX = readerState.panX; origY = readerState.panY;
      stage.classList.add('is-panning');
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!panning) return;
      readerState.panX = origX + (e.clientX - startX);
      readerState.panY = origY + (e.clientY - startY);
      applyQuickLookView();
    });
    const endPan = () => { panning = false; stage.classList.remove('is-panning'); };
    stage.addEventListener('pointerup', endPan);
    stage.addEventListener('pointercancel', endPan);
    const imgEl = stage.querySelector('.v2-ql-img');
    if (imgEl) {
      imgEl.addEventListener('dblclick', (e) => {
        e.preventDefault();
        setQuickLookZoom(readerState.zoom > 1.05 ? 1 : 2.2);
      });
      // Smooth 2-finger pinch-to-zoom on mobile/touch
      let pinchStartDist = 0;
      let pinchStartZoom = 1;
      stage.addEventListener('touchstart', (te) => {
        if (te.touches.length === 2) {
          te.preventDefault();
          const [t0, t1] = te.touches;
          pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
          pinchStartZoom = readerState.zoom || 1;
        }
      }, { passive: false });
      stage.addEventListener('touchmove', (te) => {
        if (te.touches.length === 2 && pinchStartDist > 0) {
          te.preventDefault();
          const [t0, t1] = te.touches;
          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          setQuickLookZoom(Math.max(1, Math.min(4, pinchStartZoom * (dist / pinchStartDist))));
        }
      }, { passive: false });
      stage.addEventListener('touchend', (te) => {
        if (te.touches.length < 2) pinchStartDist = 0;
      });
    }
    // Velocity-proportional pull & harmonic bounce on QuickLook stage (horizontal slides/posts + vertical pull-to-dismiss + desktop mouse drag)
    let stx = 0, sty = 0, stLastX = 0, stLastY = 0, stLastT = 0, stVx = 0, stVy = 0, stTracking = false, stAxis = '';
    const hasPrevNav = readerState.slideIdx > 0 || readerState.msgIdx > 0;
    const hasNextNav = readerState.slideIdx < slides.length - 1 || readerState.msgIdx < readerState.items.length - 1;
    const rb = (d, max = 64, c = 115) => (typeof window.viaRubberBand === 'function' ? window.viaRubberBand(d, max, c) : d * 0.28);

    stage.addEventListener('touchstart', (te) => {
      if (te.touches.length !== 1 || readerState.zoom > 1.05) { stTracking = false; return; }
      if (te.target?.closest?.('[data-v2-ql-scrubber], [data-v2-ql-controls], button, input')) { stTracking = false; return; }
      window.viaCancelSpring?.(stage);
      stTracking = true;
      stAxis = '';
      stx = stLastX = te.touches[0].clientX;
      sty = stLastY = te.touches[0].clientY;
      stLastT = performance.now();
      stVx = 0;
      stVy = 0;
    }, { passive: true });
    stage.addEventListener('touchmove', (te) => {
      if (!stTracking || te.touches.length !== 1) return;
      const x = te.touches[0].clientX;
      const y = te.touches[0].clientY;
      const now = performance.now();
      const dt = Math.max(4, now - stLastT);
      stVx = ((x - stLastX) / dt) * 1000;
      stVy = ((y - stLastY) / dt) * 1000;
      stLastX = x;
      stLastY = y;
      stLastT = now;
      const dx = x - stx;
      const dy = y - sty;
      if (!stAxis) {
        if (Math.abs(dx) > 7 && Math.abs(dx) >= Math.abs(dy) * 1.05) stAxis = 'x';
        else if (dy > 12 && dy > Math.abs(dx) * 1.25) stAxis = 'y';
        else return;
      }
      te.preventDefault();
      stage.style.transition = 'none';
      if (stAxis === 'x') {
        const atEdge = (dx > 0 && !hasPrevNav) || (dx < 0 && !hasNextNav);
        const effDx = atEdge ? rb(dx, 42, 125) : rb(dx, 96, 165);
        stage.style.transform = `translate3d(${effDx.toFixed(2)}px, 0, 0)`;
      } else {
        const pullY = dy > 0 ? rb(dy, 130, 195) : rb(dy, 24, 110);
        const sc = Math.max(0.91, 1 - Math.max(0, pullY) / 1100);
        stage.style.transform = `translate3d(0, ${pullY.toFixed(2)}px, 0) scale(${sc.toFixed(3)})`;
      }
    }, { passive: false });
    const endStageSwipe = (te, cancelled = false) => {
      if (!stTracking) return;
      const axis = stAxis;
      stTracking = false;
      stAxis = '';
      const touch = te?.changedTouches?.[0];
      const dx = touch ? touch.clientX - stx : 0;
      const dy = touch ? touch.clientY - sty : 0;
      if (!cancelled && axis === 'y') {
        if (dy > 105 || (dy > 48 && stVy > 620)) {
          if (typeof triggerHaptic === 'function') triggerHaptic(10);
          closeReaderToFeedFocus();
          return;
        }
        const curY = dy > 0 ? rb(dy, 130, 195) : rb(dy, 24, 110);
        stage.style.transform = `translate3d(0, ${curY.toFixed(2)}px, 0)`;
        window.viaSpringToZero?.(stage, 0, curY, 0, 0, { maxY: 130 });
        return;
      }
      if (!cancelled && axis === 'x') {
        const fastFlick = Math.abs(stVx) > 360 && Math.abs(dx) > 20;
        const farEnough = Math.abs(dx) > 40;
        const dir = dx < 0 ? 1 : -1;
        const canGo = dir > 0 ? hasNextNav : hasPrevNav;
        if (canGo && (fastFlick || farEnough)) {
          stage.style.transition = '';
          stage.style.transform = '';
          if (slides.length > 1) {
            const nextSlide = readerState.slideIdx + dir;
            if (nextSlide >= 0 && nextSlide < slides.length) {
              stepReaderSlide(dir);
              return;
            }
          }
          stepReaderMessage(dir);
          return;
        }
        const atEdge = (dx > 0 && !hasPrevNav) || (dx < 0 && !hasNextNav);
        const curX = atEdge ? rb(dx, 42, 125) : rb(dx, 96, 165);
        window.viaSpringToZero?.(stage, curX, 0, stVx * 0.14, 0, { maxX: atEdge ? 42 : 96 });
        if (atEdge && typeof triggerHaptic === 'function') triggerHaptic(6);
        return;
      }
      stage.style.transition = '';
      stage.style.transform = '';
    };
    stage.addEventListener('touchend', (te) => endStageSwipe(te, false), { passive: true });
    stage.addEventListener('touchcancel', (te) => endStageSwipe(te, true), { passive: true });

    // Desktop mouse drag pull & bounce inside QuickLook when unzoomed (zoom <= 1.01)
    let qDown = false, qX0 = 0, qLastX = 0, qLastT = 0, qVx = 0, qMoved = false;
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0 || readerState.zoom > 1.01) return;
      if (e.target?.closest?.('[data-v2-ql-scrubber], [data-v2-ql-controls], button, input, a')) return;
      window.viaCancelSpring?.(stage);
      qDown = true;
      qMoved = false;
      qX0 = qLastX = e.clientX;
      qLastT = performance.now();
      qVx = 0;
    }, { passive: true });
    stage.addEventListener('pointermove', (e) => {
      if (!qDown) return;
      const now = performance.now();
      const dt = Math.max(4, now - qLastT);
      qVx = ((e.clientX - qLastX) / dt) * 1000;
      qLastX = e.clientX;
      qLastT = now;
      const dx = e.clientX - qX0;
      if (!qMoved && Math.abs(dx) > 8) qMoved = true;
      if (qMoved) {
        const atEdge = (dx > 0 && !hasPrevNav) || (dx < 0 && !hasNextNav);
        const effDx = atEdge ? rb(dx, 42, 125) : rb(dx, 96, 165);
        stage.style.transition = 'none';
        stage.style.transform = `translate3d(${effDx.toFixed(2)}px, 0, 0)`;
      }
    }, { passive: true });
    const endQDrag = (e) => {
      if (!qDown) return;
      qDown = false;
      if (!qMoved) return;
      qMoved = false;
      const dx = (e?.clientX ?? qLastX) - qX0;
      const dir = dx < 0 ? 1 : -1;
      const canGo = dir > 0 ? hasNextNav : hasPrevNav;
      if (canGo && (Math.abs(dx) > 46 || (Math.abs(qVx) > 380 && Math.abs(dx) > 22))) {
        stage.style.transition = '';
        stage.style.transform = '';
        stepReaderSlide(dir);
        return;
      }
      const atEdge = (dx > 0 && !hasPrevNav) || (dx < 0 && !hasNextNav);
      const curX = atEdge ? rb(dx, 42, 125) : rb(dx, 96, 165);
      window.viaSpringToZero?.(stage, curX, 0, qVx * 0.14, 0, { maxX: atEdge ? 42 : 96 });
    };
    stage.addEventListener('pointerup', endQDrag, { passive: true });
    stage.addEventListener('pointercancel', endQDrag, { passive: true });
    stage.addEventListener('pointerleave', endQDrag, { passive: true });
  }

  // Dedicated top drag handle (grabber + header) to smoothly open/close the bottom details panel without clashing with text scroll
  const detailsEl = body.querySelector('#v2-ql-details');
  if (detailsEl) {
    const grabber = body.querySelector('#v2-sheet-grabber');
    const byline = detailsEl.querySelector('.v2-card-byline');
    const dragZones = [grabber, byline].filter(Boolean);
    for (const dz of dragZones) {
      let sy = 0, sx = 0, tracking = false;
      dz.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        tracking = true;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });
      dz.addEventListener('touchmove', (e) => {
        if (!tracking || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - sy;
        const dx = e.touches[0].clientX - sx;
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) e.preventDefault();
      }, { passive: false });
      dz.addEventListener('touchend', (e) => {
        if (!tracking) return;
        tracking = false;
        const dy = e.changedTouches[0].clientY - sy;
        const dx = e.changedTouches[0].clientX - sx;
        if (Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx)) {
          const cur = detailsEl.dataset.sheet || 'rest';
          if (dy < 0) detailsEl.dataset.sheet = cur === 'collapsed' ? 'rest' : 'expanded';
          else detailsEl.dataset.sheet = cur === 'expanded' ? 'rest' : 'collapsed';
        }
      }, { passive: true });
    }
    const toggleSheet = () => {
      const cur = detailsEl.dataset.sheet || 'rest';
      detailsEl.dataset.sheet = cur === 'expanded' ? 'rest' : (cur === 'collapsed' ? 'rest' : 'expanded');
    };
    if (grabber) grabber.addEventListener('click', toggleSheet);
    if (byline) {
      byline.style.cursor = 'pointer';
      byline.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        toggleSheet();
      });
    }
  }

  // Video gestures inside QuickLook (±10s double-click + 2x hold)
  const vid = body.querySelector('.v2-ql-video');
  if (vid) {
    const flash = body.querySelector('#v2-ql-flash');
    const speed = body.querySelector('#v2-ql-speed');
    const showF = (txt) => {
      if (!flash) return;
      flash.textContent = txt;
      flash.classList.add('is-on');
      clearTimeout(flash._t);
      flash._t = setTimeout(() => flash.classList.remove('is-on'), 580);
    };
    vid.addEventListener('dblclick', (e) => {
      const r = vid.getBoundingClientRect();
      const rel = (e.clientX - r.left) / Math.max(1, r.width);
      if (rel < 0.35) { e.preventDefault(); vid.currentTime = Math.max(0, vid.currentTime - 10); showF('−10s'); }
      else if (rel > 0.65) { e.preventDefault(); vid.currentTime = Math.min(vid.duration || vid.currentTime + 10, vid.currentTime + 10); showF('+10s'); }
    });
    let ht = null, fast = false;
    const stop2x = () => { clearTimeout(ht); if (fast) { fast = false; vid.playbackRate = 1; speed?.classList.remove('is-on'); } };
    vid.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      clearTimeout(ht);
      ht = setTimeout(() => { if (!vid.paused) { fast = true; vid.playbackRate = 2; speed?.classList.add('is-on'); } }, 260);
    });
    vid.addEventListener('pointerup', stop2x);
    vid.addEventListener('pointerleave', stop2x);
  }
}

function stepReaderMessage(delta, forceHint = 24) {
  const next = readerState.msgIdx + delta;
  if (next < 0 || next >= readerState.items.length) {
    const stage = document.getElementById('v2-ql-stage');
    const detailsPanel = document.getElementById('v2-ql-details');
    if (stage && typeof window.viaSpringToZero === 'function') {
      const pull = -Math.sign(delta || 1) * Math.min(34, Math.max(16, forceHint * 0.75));
      window.viaSpringToZero(stage, pull, 0, 0, 0, { k: 320, d: 28, maxX: 36 });
      if (detailsPanel) window.viaSpringToZero(detailsPanel, pull * 0.45, 0, 0, 0, { k: 340, d: 30, maxX: 18 });
      if (typeof triggerHaptic === 'function') triggerHaptic(6);
    }
    return false;
  }
  readerState.msgIdx = next;
  readerState.slideIdx = 0;
  renderReaderContent(delta, true);
  hydrateReaderDetail(readerState.items[next]);
  return true;
}

function stepReaderSlide(delta, forceHint = 26) {
  const m = readerState.items[readerState.msgIdx];
  const slides = m?.link?.slides?.length ? m.link.slides : [];
  if (slides.length <= 1) return stepReaderMessage(delta, forceHint);
  const next = readerState.slideIdx + delta;
  if (next < 0 || next >= slides.length) return stepReaderMessage(delta, forceHint);
  readerState.slideIdx = next;
  renderReaderContent(delta);
  return true;
}

function findFeedBoxForItem(msgId) {
  if (!msgId) return null;
  const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(msgId) : String(msgId).replace(/"/g, '\\"');
  return document.querySelector(`.v2-msg-row[data-v2-msg-id="${safeId}"] .v2-card-media`)
    || document.querySelector(`.v2-msg-row[data-v2-msg-id="${safeId}"]`)
    || null;
}

function closeReaderToFeedFocus() {
  const dlg = document.getElementById('v2-reader-dialog');
  if (!dlg?.open) { closeDialog('v2-reader-dialog'); return; }
  const curItem = readerState.items[readerState.msgIdx];
  const qlVid = dlg.querySelector('.v2-ql-video');
  const qlEmbed = dlg.querySelector('.v2-ql-iframe');
  const qlMedia = qlVid || qlEmbed || dlg.querySelector('.v2-ql-img');
  const fromRect = qlMedia?.getBoundingClientRect?.() || dlg.querySelector('#v2-ql-stage')?.getBoundingClientRect?.() || null;
  const fromPoster = qlVid?.poster || curItem?.link?.slides?.[readerState.slideIdx]?.poster || curItem?.link?.image || curItem?.gif?.src || '';

  if (qlVid && Number.isFinite(qlVid.currentTime) && qlVid.currentTime > 0.2) {
    feedVideoPlayer?.setResumeTime?.(curItem?.link?.url || '', qlVid.currentTime);
    feedVideoPlayer?.setResumeTime?.(qlVid.currentSrc || qlVid.src || '', qlVid.currentTime);
  }
  const ytCloseId = qlEmbed?.dataset?.v2YtId || extractClientYouTubeId(qlEmbed?.src || curItem?.link?.url || '');
  if (ytCloseId) {
    const ytSec = getEffectiveYtTime(ytCloseId, curItem?.link?.url || '');
    if (ytSec > 0.2) feedVideoPlayer?.setResumeTime?.(curItem?.link?.url || '', ytSec);
  }

  let reclaimed = false;
  const borrowed = readerBorrowedMedia;
  readerBorrowedMedia = null;
  if (borrowed && borrowed.node && borrowed.homeBox?.isConnected && curItem?.id === borrowed.msgId && readerState.slideIdx === Number(borrowed.slideIdx || 0)) {
    reclaimed = Boolean(feedVideoPlayer?.reclaimFromQuickLook?.(borrowed.homeBox, borrowed.node, borrowed));
  }

  let targetRow = null;
  if (curItem?.id) {
    const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(curItem.id) : curItem.id;
    targetRow = document.querySelector(`.v2-msg-row[data-v2-msg-id="${safeId}"]`);
    const stream = document.querySelector('#v2-stream');
    if (!targetRow && stream && appState.messages[stream.dataset.peer]?.some(m => m.id === curItem.id)) {
      renderMessages({ focusId: curItem.id });
    }
    if (targetRow && stream) {
      const rr = targetRow.getBoundingClientRect();
      const sr = stream.getBoundingClientRect();
      if (rr.bottom < sr.top + 40 || rr.top > sr.bottom - 40) {
        try { targetRow.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch {}
      }
    }
  }
  const targetHomeBox = (borrowed?.homeBox?.isConnected ? borrowed.homeBox : findFeedBoxForItem(curItem?.id));
  if (reclaimed && borrowed?.node) {
    teardownReaderMedia(dlg);
    if (dlg.open) dlg.close('');
    const savedAnchor = appState.activePeerId ? feedScrollAnchorByPeer.get(appState.activePeerId) : null;
    const stream = document.querySelector('#v2-stream');
    if (stream) {
      restoreFeedScrollAnchor(stream, savedAnchor);
    }
    if (fromRect) animateElementFlip(borrowed.node, fromRect, 280);
    feedVideoPlayer?.scheduleFocusCheck?.(220);
    return;
  }
  if (fromRect && targetHomeBox && !qlVid?.paused) {
    launchHeroMediaMorph({
      fromRect,
      sourceEl: qlMedia?.tagName === 'IMG' || qlMedia?.tagName === 'VIDEO' ? qlMedia : null,
      posterSrc: fromPoster,
      getToRect: () => targetHomeBox.getBoundingClientRect(),
      fromRadius: 12,
      toRadius: 14,
      duration: 280,
    });
  }
  closeDialog('v2-reader-dialog');
}

function openLinkReader(msgId, fallbackUrl = '', initialSlideIdx = 0, explicitOriginRect = null, originBox = null, stageFullscreen = false) {
  const rawMatch = Object.values(appState.messages || {}).flat().find(m => m.id === msgId);
  if (rawMatch && !hasMessageMultimedia(rawMatch)) {
    const ext = rawMatch.link?.url || fallbackUrl || '';
    if (/^https?:\/\//i.test(ext)) {
      window.open(ext, '_blank', 'noopener,noreferrer');
    }
    return;
  }
  readerState.items = getReaderTimeline();
  let idx = readerState.items.findIndex(m => m.id === msgId);
  if (idx < 0 && fallbackUrl) {
    idx = readerState.items.findIndex(m => m.link?.url === fallbackUrl);
  }
  if (idx < 0 && fallbackUrl) {
    let host = 'Enlace';
    try { host = new URL(fallbackUrl).hostname.replace(/^www\./, ''); } catch {}
    const synthetic = {
      id: msgId || `open_${Date.now()}`,
      link: { url: fallbackUrl, site: host, title: host, desc: 'Cargando vista previa…', image: '', slides: [], clean: true },
    };
    readerState.items.push(synthetic);
    idx = readerState.items.length - 1;
  }
  if (idx < 0) return;

  const rootItem = readerState.items[idx];
  const slideIdxClean = Math.max(0, Number(initialSlideIdx) || 0);
  const resolvedBox = (originBox && originBox.isConnected) ? originBox : findFeedBoxForItem(rootItem.id);
  const liveFeedMedia = resolvedBox?.querySelector?.('.v2-hover-video, .v2-hover-embed') || null;
  const coverEl = liveFeedMedia || resolvedBox?.querySelector?.('.v2-link-cover, .v2-gif-msg, .v2-sticker-msg') || resolvedBox;
  const fromRect = explicitOriginRect || coverEl?.getBoundingClientRect?.() || null;
  const posterSrc = liveFeedMedia?.poster || coverEl?.currentSrc || coverEl?.src || rootItem?.link?.slides?.[slideIdxClean]?.poster || rootItem?.link?.image || rootItem?.gif?.src || '';

  let borrowed = null;
  if (resolvedBox) {
    borrowed = feedVideoPlayer?.detachForQuickLook?.(resolvedBox, rootItem.id, slideIdxClean) || null;
  }
  if (!borrowed && typeof feedVideoPlayer?.stop === 'function') {
    feedVideoPlayer.stop({ immediate: true });
  }
  readerBorrowedMedia = borrowed;

  readerState.msgIdx = idx;
  readerState.slideIdx = slideIdxClean;
  const rootTitle = (stripPreviewBoilerplate(rootItem?.link?.title) || rootItem?.link?.site || 'Original').slice(0, 28);
  readerState.trail = [{ msgId: rootItem.id, title: rootTitle, url: rootItem?.link?.url || '' }];
  readerState.trailIdx = 0;
  readerState.histMenuOpen = false;
  const effectiveStageFs = Boolean(stageFullscreen || appState.quicklookFullscreen);
  readerState.directFullscreen = effectiveStageFs;
  const dlg = document.getElementById('v2-reader-dialog');
  dlg?.classList.remove('is-closing', 'is-zoom-closing', 'is-hero-entering', 'is-stage-fullscreen', 'has-details-drawer', 'is-hud-active');
  dlg?.classList.add('v2-reader-wide', 'is-fullscreen');
  document.querySelectorAll('[data-v2-ql-tool="details"]').forEach(b => {
    b.classList.remove('is-active');
    b.setAttribute('aria-pressed', 'false');
  });
  if (effectiveStageFs) {
    dlg?.classList.add('is-stage-fullscreen');
    pulseReaderFullscreenHud(dlg);
    if (!window.viaAndroidCore && !document.fullscreenElement && typeof document.documentElement?.requestFullscreen === 'function') {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  syncReaderFullscreenUi(effectiveStageFs);
  // Open modal BEFORE moving live node via moveBefore so the node never enters a display:none container
  openDialog('v2-reader-dialog');
  renderReaderContent(0);

  const stageSlotEl = dlg?.querySelector('#v2-ql-stage > .v2-ql-iframe, #v2-ql-stage #v2-ql-video-wrap, #v2-ql-stage > *') || dlg?.querySelector('#v2-ql-stage');
  if (borrowed && stageSlotEl && fromRect && fromRect.width >= 24) {
    animateElementFlip(stageSlotEl, fromRect, 320);
  } else if (fromRect && fromRect.width >= 24 && stageSlotEl) {
    dlg?.classList?.add('is-hero-entering');
    launchHeroMediaMorph({
      fromRect,
      sourceEl: (liveFeedMedia?.tagName === 'VIDEO' || coverEl?.tagName === 'IMG') ? coverEl : null,
      posterSrc,
      getToRect: () => (dlg?.querySelector('#v2-ql-stage > .v2-ql-iframe, #v2-ql-stage .v2-ql-video, #v2-ql-stage .v2-ql-img, #v2-ql-stage')?.getBoundingClientRect?.() || null),
      fromRadius: 14,
      toRadius: 12,
      duration: 320,
      onSettled: () => dlg?.classList?.remove('is-hero-entering'),
    });
  }
  hydrateReaderDetail(readerState.items[idx]);
}

// Feed OSD: a mouse resting 1.5 s over the top or bottom band (where the controls live) reveals them;
// the middle of the video stays a plain click target that opens the preview.
(() => {
  const OSD_DELAY_MS = 1500;
  const BAND_PX = 72;
  let box = null;
  let timer = null;
  const keepOpen = (b) => b.classList.contains('is-scrubbing') || b.classList.contains('has-menu-open');
  const reset = () => {
    clearTimeout(timer);
    timer = null;
    if (box && !keepOpen(box)) box.classList.remove('is-controls-open');
    box = null;
  };
  document.addEventListener('pointermove', (ev) => {
    if (ev.pointerType && ev.pointerType !== 'mouse') return;
    const b = ev.target?.closest?.('#v2-stream .v2-card-media.has-video');
    if (!b || b.closest('.v2-msg-row.is-yt')) { if (box) reset(); return; }
    if (b !== box) { reset(); box = b; }
    if (b.classList.contains('is-controls-open')) {
      if (ev.target.closest('.v2-feed-player-bar, .v2-msg-more-btn')) return;
    }
    const r = b.getBoundingClientRect();
    const inBand = ev.clientY - r.top <= BAND_PX || r.bottom - ev.clientY <= BAND_PX;
    if (!inBand) {
      clearTimeout(timer);
      timer = null;
      if (!keepOpen(b)) b.classList.remove('is-controls-open');
      return;
    }
    if (!timer && !b.classList.contains('is-controls-open')) {
      timer = setTimeout(() => { timer = null; if (box === b) b.classList.add('is-controls-open'); }, OSD_DELAY_MS);
    }
  }, { passive: true });
  document.addEventListener('pointerleave', reset);
})();

// Smooth trackpad inertia-filtered wheel swipe inside persistent QuickLook dialog (live stage pull + 1-step-per-gesture lock + soft edge bounce)
(() => {
  const dlg = document.getElementById('v2-reader-dialog');
  if (!dlg) return;
  let acc = 0, lastAt = 0, lastAx = 0, peak = 0, gestStartAt = 0, stepped = false, steppedAt = 0, relTimer = null, curPull = 0;
  const getStage = () => document.getElementById('v2-ql-stage');
  const canNavigate = (dir, onStage) => {
    const m = readerState.items[readerState.msgIdx];
    const slides = m?.link?.slides?.length ? m.link.slides : [];
    if (onStage && slides.length > 1) {
      if (dir > 0 && readerState.slideIdx < slides.length - 1) return true;
      if (dir < 0 && readerState.slideIdx > 0) return true;
    }
    return dir > 0 ? readerState.msgIdx < readerState.items.length - 1 : readerState.msgIdx > 0;
  };
  const releaseStagePull = () => {
    clearTimeout(relTimer);
    const st = getStage();
    const px = curPull;
    acc = 0;
    peak = 0;
    gestStartAt = 0;
    curPull = 0;
    if (st && Math.abs(px) > 0.5) {
      window.viaSpringToZero?.(st, px, 0, 0, 0, { maxX: 34 });
    }
  };
  dlg.addEventListener('wheel', (ev) => {
    if (!dlg.open) return;
    // Mac trackpad pinch-to-zoom (ctrlKey === true on wheel)
    if (ev.ctrlKey) {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 0.14 : -0.14;
      setQuickLookZoom(readerState.zoom + factor);
      return;
    }
    if (ev.metaKey || readerState.zoom > 1.05) return;
    const ax = Math.abs(ev.deltaX), ay = Math.abs(ev.deltaY);
    if (ax < 2 || ax <= ay * 1.15) return;
    ev.preventDefault();
    const now = performance.now();
    const gap = now - lastAt;
    // Reset gesture state only after a genuine pause between trackpad swipes
    if (gap > 160) {
      acc = 0;
      peak = 0;
      gestStartAt = 0;
      stepped = false;
    }
    // Strictly lock out the entire inertia tail of a swipe so 1 swipe NEVER advances 2 slides/posts
    if (stepped) {
      const freshPush = ax > lastAx * 1.9 && ax > 18 && (now - steppedAt) > 280;
      if (!freshPush) {
        lastAt = now;
        lastAx = ax;
        return;
      }
      stepped = false;
      acc = 0;
      peak = 0;
      gestStartAt = now;
    }
    lastAt = now;
    lastAx = ax;
    if (!gestStartAt) gestStartAt = now;
    peak = Math.max(peak, ax);
    acc += ev.deltaX;
    const dir = acc > 0 ? 1 : -1;
    const onStage = Boolean(ev.target.closest('#v2-ql-stage-wrap'));
    const canGo = canNavigate(dir, onStage);
    const st = getStage();
    const rb = (d, max, c) => (typeof window.viaRubberBand === 'function' ? window.viaRubberBand(d, max, c) : d * 0.25);

    if (!canGo) {
      // Soft, force-limited edge rubber-band capped at 85ms so it never hangs stretched or slams
      if ((peak > 4 && ax < peak * 0.65 && Math.abs(curPull) > 3) || (now - gestStartAt >= 85 && Math.abs(curPull) > 3)) {
        stepped = true;
        steppedAt = now;
        releaseStagePull();
        return;
      }
      if (st) {
        window.viaCancelSpring?.(st);
        curPull = rb(-acc * 0.85, 38, 120);
        st.style.transition = 'none';
        st.style.transform = `translate3d(${curPull.toFixed(2)}px, 0, 0)`;
      }
      clearTimeout(relTimer);
      relTimer = setTimeout(() => { stepped = true; steppedAt = performance.now(); releaseStagePull(); }, 36);
      return;
    }

    // Live swipe drag feedback on the fullscreen preview stage
    if (st) {
      window.viaCancelSpring?.(st);
      curPull = rb(-acc * 0.9, 64, 165);
      st.style.transition = 'none';
      st.style.transform = `translate3d(${curPull.toFixed(2)}px, 0, 0)`;
    }
    clearTimeout(relTimer);
    if (Math.abs(acc) >= 52) {
      const force = Math.min(22, Math.max(12, peak * 0.55));
      acc = 0;
      peak = 0;
      curPull = 0;
      gestStartAt = 0;
      stepped = true;
      steppedAt = now;
      if (st) { st.style.transition = ''; st.style.transform = ''; }
      if (onStage) stepReaderSlide(dir, force);
      else stepReaderMessage(dir, force);
    } else {
      relTimer = setTimeout(releaseStagePull, 55);
    }
  }, { passive: false });
})();

// Single-focus viewport autoplay + X-style hover controls (play/pause, scrubber, CC, volume slider, speed/quality gear, PiP, expand)
const feedVideoPlayer = (() => {
  let activeBox = null, activeUrl = '', timer = null, hangTimer = null, activeVid = null, activeEmbed = null, activeEmbedId = '';
  let pipVid = null, pipBox = null;
  let focusRaf = null;
  let preferredMuted = true;
  let preferredVolume = 0.85;
  let preferredRate = 1;
  const resumeTimes = new Map();
  const failedUrls = new Set();
  const userPausedBoxes = new WeakSet();
  const pendingHoverDetail = new Map();
  let hoveredBox = null;

  const SVG_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';
  const SVG_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const SVG_MUTED = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const SVG_VOL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  const findLinkForBox = (box) => {
    const msgId = box?.dataset?.v2HoverMsg || box?.closest?.('[data-v2-read-link]')?.dataset?.v2ReadLink || '';
    if (!msgId) return null;
    for (const list of Object.values(appState.messages || {})) {
      const m = Array.isArray(list) ? list.find(x => x?.id === msgId) : null;
      if (m?.link) return m.link;
    }
    return null;
  };

  const closeGearMenus = (exceptBox = null) => {
    document.querySelectorAll('.v2-card-media.has-menu-open').forEach(b => {
      if (b === exceptBox) return;
      b.classList.remove('has-menu-open');
      const pop = b.querySelector('[data-v2-gear-pop]');
      if (pop) pop.hidden = true;
      const ccPop = b.querySelector('[data-v2-cc-pop]');
      if (ccPop) ccPop.hidden = true;
    });
  };

  const syncControlUi = (box, v) => {
    if (!box || !v) return;
    const pauseBtn = box.querySelector('[data-v2-hover-pause]');
    const muteBtn = box.querySelector('[data-v2-hover-mute]');
    const volSlider = box.querySelector('[data-v2-hover-vol]');
    const speedLbl = box.querySelector('[data-v2-speed-label]');
    if (pauseBtn) pauseBtn.innerHTML = v.paused ? SVG_PLAY : SVG_PAUSE;
    box.classList.toggle('is-paused', Boolean(v.paused));
    const effVol = v.muted ? 0 : (Number.isFinite(v.volume) ? v.volume : preferredVolume);
    if (muteBtn) muteBtn.innerHTML = (v.muted || effVol <= 0.01) ? SVG_MUTED : SVG_VOL;
    if (volSlider) volSlider.value = String(effVol);
    if (speedLbl) speedLbl.textContent = `${v.playbackRate || 1}x`;
    box.querySelectorAll('[data-v2-set-speed]').forEach(btn => {
      btn.classList.toggle('is-selected', Number(btn.dataset.v2SetSpeed) === Number(v.playbackRate || 1));
    });
  };

  const populateQualities = (box, link, currentSrc) => {
    const listEl = box?.querySelector('[data-v2-qual-list]');
    const qualLbl = box?.querySelector('[data-v2-qual-label]');
    if (!listEl) return;
    const quals = Array.isArray(link?.qualities)
      ? link.qualities.map(q => ({ label: q?.label || 'HD', url: q?.url || q?.src || '' })).filter(q => q.url)
      : [];
    const currentMatch = quals.find(q => q.url === currentSrc);
    const activeLabel = currentMatch?.label || (quals[0]?.label ? `Automática (${quals[0].label})` : 'Automática');
    if (qualLbl) qualLbl.textContent = activeLabel;
    const rows = [
      `<button type="button" class="v2-gear-opt ${!currentMatch ? 'is-selected' : ''}" data-v2-set-quality="auto" data-v2-q-label="Automática"><span>Automática</span><span class="v2-gear-check">✓</span></button>`,
      ...quals.map(q => `<button type="button" class="v2-gear-opt ${q.url === currentSrc ? 'is-selected' : ''}" data-v2-set-quality="${esc(q.url)}" data-v2-q-label="${esc(q.label || 'HD')}"><span>${esc(q.label || 'HD')}</span><span class="v2-gear-check">✓</span></button>`),
    ];
    listEl.innerHTML = rows.join('');
  };

  const saveCurrentTime = () => {
    if (activeVid && Number.isFinite(activeVid.currentTime) && activeVid.currentTime > 0.1) {
      if (activeUrl) resumeTimes.set(activeUrl, activeVid.currentTime);
      const pageU = activeBox?.dataset?.v2HoverUrl;
      if (pageU) resumeTimes.set(pageU, activeVid.currentTime);
    }
  };
  const disposeVideoEl = (v) => {
    if (!v) return;
    try { v._viaA11y?.destroy?.(); } catch {}
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch {}
    try { v.remove(); } catch {}
  };
  const disposePipVid = (exceptVid = null) => {
    if (!pipVid || pipVid === exceptVid) return;
    const oldPip = pipVid;
    pipVid = null;
    pipBox = null;
    if (oldPip.classList?.contains('is-pip-detached')) {
      disposeVideoEl(oldPip);
    }
  };
  const bindPipLeaveCleanup = (v) => {
    if (!v || v.dataset.v2PipLeaveBound === '1') return;
    v.dataset.v2PipLeaveBound = '1';
    v.addEventListener('leavepictureinpicture', () => {
      if (pipVid === v) {
        pipVid = null;
        pipBox = null;
      }
      if (v.classList?.contains('is-pip-detached')) {
        disposeVideoEl(v);
      }
    });
  };
  const adoptExternalPip = (v) => {
    if (!v) return;
    disposePipVid(v);
    pipVid = v;
    pipBox = null;
    bindPipLeaveCleanup(v);
  };
const TRANSPARENT_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let activeFloatingPip = null;
let activeDocPipWin = null;
function closeFloatingPip() {
  if (activeDocPipWin) {
    try { activeDocPipWin.close(); } catch {}
    activeDocPipWin = null;
  }
  if (!activeFloatingPip) return;
  try {
    clearTimeout(activeFloatingPip._hideTimer);
    const v = activeFloatingPip.querySelector('video');
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
  } catch {}
  activeFloatingPip.remove();
  activeFloatingPip = null;
}
async function openFloatingPip(sourceVid, meta = {}) {
  if (!sourceVid || !(sourceVid.currentSrc || sourceVid.src)) return;
  closeFloatingPip();
  const srcUrl = sourceVid.currentSrc || sourceVid.src;
  const startTime = Number.isFinite(sourceVid.currentTime) ? sourceVid.currentTime : 0;
  const initMuted = Boolean(sourceVid.muted);
  const initVol = Number.isFinite(sourceVid.volume) ? sourceVid.volume : 1;
  const initRate = Number.isFinite(sourceVid.playbackRate) ? sourceVid.playbackRate : 1;
  const vw = sourceVid.videoWidth || 0;
  const vh = sourceVid.videoHeight || 0;
  const ar = (vw > 0 && vh > 0) ? Math.max(0.42, Math.min(2.2, vw / vh)) : 1.6;
  const isPortrait = vh > vw * 1.05;
  let desktopW = isPortrait ? 310 : 520;
  let desktopH = Math.round(desktopW / ar);
  const maxDesktopH = isPortrait ? 580 : 420;
  if (desktopH > maxDesktopH) {
    desktopH = maxDesktopH;
    desktopW = Math.round(desktopH * ar);
  }
  if (desktopW < 220) {
    desktopW = 220;
    desktopH = Math.round(desktopW / ar);
  }

  // On Mac/Desktop Electron: open a REAL frameless always-on-top OS floating PiP window with our Design System HUD
  if (!window.viaAndroidCore && window.viaDesktop?.openPipWindow) {
    try {
      const tracks = [...(sourceVid.querySelectorAll?.('track') || [])].map(tr => ({
        kind: tr.kind || 'subtitles',
        label: tr.label || 'CC',
        srclang: tr.srclang || 'es',
        src: tr.src,
      }));
      const prevTrackShowing = [...(sourceVid.textTracks || [])].some(t => t.mode === 'showing');
      try { sourceVid.pause(); } catch {}
      if (meta.fromQuickLook) closeDialog('v2-reader-dialog');
      await window.viaDesktop.openPipWindow({
        src: srcUrl,
        title: meta.title || '',
        poster: meta.poster || sourceVid.poster || TRANSPARENT_POSTER,
        currentTime: startTime,
        muted: initMuted,
        volume: initVol,
        playbackRate: initRate,
        tracks,
        ccOn: tracks.length > 0,
        msgId: meta.msgId || '',
        url: meta.url || '',
        slideIdx: Number(meta.slideIdx || 0),
        width: desktopW,
        height: desktopH,
        aspectRatio: ar,
      });
      return;
    } catch {}
  }

  // On Desktop Web: open a REAL independent floating OS window via Document Picture-in-Picture
  let targetDoc = document;
  let docPipWin = null;
  if (!window.viaAndroidCore && window.documentPictureInPicture?.requestWindow) {
    try {
      docPipWin = await window.documentPictureInPicture.requestWindow({
        width: Math.max(260, Math.min(580, desktopW)),
        height: Math.max(200, Math.min(680, desktopH)),
      });
      activeDocPipWin = docPipWin;
      targetDoc = docPipWin.document;
      targetDoc.documentElement.dataset.theme = document.documentElement.dataset.theme || 'dark';
      document.querySelectorAll('link[rel="stylesheet"], style').forEach(node => {
        try { targetDoc.head.appendChild(node.cloneNode(true)); } catch {}
      });
      targetDoc.body.style.cssText = 'margin:0;padding:0;background:#090b0c;overflow:hidden;width:100vw;height:100vh;';
      docPipWin.addEventListener('pagehide', () => {
        activeDocPipWin = null;
        activeFloatingPip = null;
      });
    } catch {
      // Fallback to native OS video PiP if Document PiP is rejected on desktop
      if (document.pictureInPictureEnabled && typeof sourceVid.requestPictureInPicture === 'function') {
        try {
          await sourceVid.requestPictureInPicture();
          adoptExternalPip(sourceVid);
          return;
        } catch {}
      }
      targetDoc = document;
      docPipWin = null;
    }
  } else if (!window.viaAndroidCore && document.pictureInPictureEnabled && typeof sourceVid.requestPictureInPicture === 'function') {
    try {
      await sourceVid.requestPictureInPicture();
      adoptExternalPip(sourceVid);
      return;
    } catch {}
  }

  const wrap = targetDoc.createElement('div');
  wrap.id = 'v2-floating-pip';
  wrap.className = `v2-floating-pip${docPipWin ? ' is-doc-pip' : ''}`;
  const posterUrl = meta.poster || sourceVid.poster || TRANSPARENT_POSTER;
  const srcTracks = [...(sourceVid.querySelectorAll?.('track') || [])];
  const hasSubs = srcTracks.length > 0;
  const SVG_PIP_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';
  const SVG_PIP_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const SVG_PIP_MUTED = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const SVG_PIP_SOUND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const SVG_PIP_RESIZE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 10 4 4 10 4"/><line x1="4" y1="4" x2="11" y2="11"/><polyline points="20 14 20 20 14 20"/><line x1="20" y1="20" x2="13" y2="13"/></svg>';
  const SVG_PIP_EXPAND = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  const SVG_PIP_CLOSE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  wrap.innerHTML = `
    <video class="v2-fpip-vid" poster="${esc(posterUrl)}" playsinline autoplay loop></video>
    <div class="v2-fpip-top-bar">
      ${!docPipWin ? `<button type="button" class="v2-fctrl-btn v2-fpip-top-btn" data-fpip-resize aria-label="Redimensionar PiP" title="Redimensionar" style="touch-action:none">${SVG_PIP_RESIZE}</button>` : '<span></span>'}
      <div class="v2-fpip-top-right">
        ${meta.msgId ? `<button type="button" class="v2-fctrl-btn v2-fpip-top-btn" data-fpip-act="expand" aria-label="Pantalla completa" title="Pantalla completa">${SVG_PIP_EXPAND}</button>` : ''}
        <button type="button" class="v2-fctrl-btn v2-fpip-top-btn" data-fpip-act="close" aria-label="Cerrar PiP" title="Cerrar">${SVG_PIP_CLOSE}</button>
      </div>
    </div>
    <div class="v2-feed-player-bar v2-fpip-hud" data-fpip-hud role="group" aria-label="Controles PiP">
      <div class="v2-feed-timeline-bar">
        <div class="v2-feed-scrubber" data-fpip-scrubber role="slider" aria-label="Línea de tiempo PiP">
          <div class="v2-feed-rail"><div class="v2-feed-progress" data-fpip-progress></div><span class="v2-feed-thumb" data-fpip-thumb></span></div>
        </div>
      </div>
      <div class="v2-feed-ctrl-row">
        <div class="v2-feed-ctrl-left">
          <button type="button" class="v2-fctrl-btn" data-fpip-act="play" aria-label="Pausar o reanudar" title="Pausar / Reanudar">${SVG_PIP_PAUSE}</button>
        </div>
        <div class="v2-feed-ctrl-right">
          <span class="v2-feed-time" data-fpip-time>0:00</span>
          <button type="button" class="v2-fctrl-btn v2-fctrl-cc${hasSubs ? ' is-active' : ''}" data-fpip-act="cc" aria-label="Subtítulos" aria-pressed="${hasSubs ? 'true' : 'false'}" title="Subtítulos (CC)" ${hasSubs ? '' : 'hidden'}>CC</button>
          <button type="button" class="v2-fctrl-btn" data-fpip-act="mute" aria-label="Sonido" title="Sonido">${SVG_PIP_MUTED}</button>
        </div>
      </div>
    </div>`;
  const v = wrap.querySelector('video');
  const playBtn = wrap.querySelector('[data-fpip-act="play"]');
  const muteBtn = wrap.querySelector('[data-fpip-act="mute"]');
  const ccBtn = wrap.querySelector('[data-fpip-act="cc"]');
  const expandBtn = wrap.querySelector('[data-fpip-act="expand"]');
  const closeBtn = wrap.querySelector('[data-fpip-act="close"]');
  const scrubber = wrap.querySelector('[data-fpip-scrubber]');
  const progEl = wrap.querySelector('[data-fpip-progress]');
  const thumbEl = wrap.querySelector('[data-fpip-thumb]');
  const timeEl = wrap.querySelector('[data-fpip-time]');
  const resizeBtn = wrap.querySelector('[data-fpip-resize]');
  v.src = srcUrl;
  srcTracks.forEach((tr, idx) => {
    const nt = targetDoc.createElement('track');
    nt.kind = tr.kind || 'subtitles';
    nt.label = tr.label || 'CC';
    nt.srclang = tr.srclang || 'es';
    nt.src = tr.src;
    if (idx === 0) nt.default = true;
    v.append(nt);
  });
  let ccOn = hasSubs;
  const syncCc = () => {
    const tracks = [...(v.textTracks || [])];
    tracks.forEach((tr, idx) => { tr.mode = (ccOn && idx === 0) ? 'showing' : 'hidden'; });
    if (ccBtn) {
      ccBtn.classList.toggle('is-active', ccOn);
      ccBtn.setAttribute('aria-pressed', String(ccOn));
    }
  };
  v.muted = initMuted;
  v.volume = initVol;
  v.playbackRate = initRate;
  const applyDefaultPipSize = (vidW, vidH) => {
    if (docPipWin) return;
    if (vidW > 0 && vidH > 0) {
      const ratio = Math.max(0.5625, Math.min(1.85, vidW / vidH));
      wrap.style.aspectRatio = String(ratio.toFixed(4));
      if (!wrap.dataset.v2UserResized) {
        const port = vidH > vw * 1.05;
        if (window.innerWidth > 760) {
          const baseW = port ? 320 * 1.3 : 420 * 1.3;
          const maxByH = Math.round(window.innerHeight * 0.72 * ratio);
          const targetW = Math.max(240, Math.min(Math.round(window.innerWidth * 0.48), maxByH, Math.round(baseW)));
          wrap.style.width = `${targetW}px`;
        } else {
          const maxMobH = Math.round(window.innerHeight * 0.42 * ratio);
          const targetW = Math.max(176, Math.min(Math.round(window.innerWidth * 0.58), maxMobH, 250));
          wrap.style.width = `${targetW}px`;
        }
      }
    }
  };
  applyDefaultPipSize(vw, vh);
  const pipOriginRect = !docPipWin ? (sourceVid.getBoundingClientRect?.() || null) : null;
  try { sourceVid.pause(); } catch {}
  if (meta.fromQuickLook) closeDialog('v2-reader-dialog');
  const scheduleHideControls = () => {
    clearTimeout(wrap._hideTimer);
    if (!v.paused && !wrap.classList.contains('is-scrubbing') && !wrap.classList.contains('is-resizing')) {
      const hideDelay = (window.viaAndroidCore || window.innerWidth <= 820) ? 4000 : 2600;
      wrap._hideTimer = setTimeout(() => wrap.classList.remove('is-controls-open'), hideDelay);
    }
  };
  const showControls = () => {
    wrap.classList.add('is-controls-open');
    scheduleHideControls();
  };
  const syncBtns = () => {
    if (playBtn) playBtn.innerHTML = v.paused ? SVG_PIP_PLAY : SVG_PIP_PAUSE;
    if (muteBtn) muteBtn.innerHTML = v.muted ? SVG_PIP_MUTED : SVG_PIP_SOUND;
    wrap.classList.toggle('is-paused', v.paused);
    if (v.paused) {
      clearTimeout(wrap._hideTimer);
      wrap.classList.add('is-controls-open');
    } else {
      scheduleHideControls();
    }
  };
  const syncProg = () => {
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const cur = Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    if (progEl) progEl.style.width = `${pct.toFixed(2)}%`;
    if (thumbEl) thumbEl.style.left = `${pct.toFixed(2)}%`;
    if (timeEl) timeEl.textContent = dur > 0 ? `${formatVideoTime(cur)} / ${formatVideoTime(dur)}` : formatVideoTime(cur);
  };
  const reopenFullPreview = (fullMachine = false) => {
    const curT = Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const pipRect = !docPipWin ? wrap.getBoundingClientRect() : null;
    if (meta.url && curT > 0.2) resumeTimes.set(meta.url, curT);
    if (srcUrl && curT > 0.2) resumeTimes.set(srcUrl, curT);
    closeFloatingPip();
    try { window.focus(); } catch {}
    if (meta.msgId) {
      openLinkReader(meta.msgId, meta.url || '', meta.slideIdx || 0, pipRect, null, Boolean(fullMachine));
    }
  };
  v.addEventListener('loadedmetadata', () => {
    applyDefaultPipSize(v.videoWidth, v.videoHeight);
    syncCc();
    syncProg();
  });
  v.addEventListener('canplay', () => {
    if (startTime > 0.2 && Number.isFinite(v.duration) && startTime < v.duration - 0.3 && v.currentTime < 0.2) {
      try { v.currentTime = startTime; } catch {}
    }
  }, { once: true });
  v.addEventListener('play', syncBtns);
  v.addEventListener('pause', syncBtns);
  v.addEventListener('volumechange', syncBtns);
  v.addEventListener('timeupdate', syncProg);
  playBtn?.addEventListener('click', (e) => { e.stopPropagation(); if (v.paused) void v.play().catch(() => {}); else v.pause(); });
  muteBtn?.addEventListener('click', (e) => { e.stopPropagation(); v.muted = !v.muted; syncBtns(); showControls(); });
  ccBtn?.addEventListener('click', (e) => { e.stopPropagation(); ccOn = !ccOn; syncCc(); showControls(); });
  expandBtn?.addEventListener('click', (e) => { e.stopPropagation(); reopenFullPreview(true); });
  closeBtn?.addEventListener('click', (e) => { e.stopPropagation(); closeFloatingPip(); });
  if (scrubber) {
    let lastPipSeek = 0;
    let pipPending = null;
    const seekPip = (clientX, commit = false) => {
      if (!Number.isFinite(v.duration) || v.duration <= 0) return;
      const r = scrubber.getBoundingClientRect();
      if (r.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      const sec = ratio * v.duration;
      pipPending = sec;
      if (progEl) progEl.style.width = `${(ratio * 100).toFixed(2)}%`;
      if (thumbEl) thumbEl.style.left = `${(ratio * 100).toFixed(2)}%`;
      if (timeEl) timeEl.textContent = `${formatVideoTime(sec)} / ${formatVideoTime(v.duration)}`;
      const now = performance.now();
      if (commit || now - lastPipSeek >= 160) {
        lastPipSeek = now;
        v.currentTime = sec;
      }
    };
    scrubber.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      wrap.classList.add('is-scrubbing');
      showControls();
      try { scrubber.setPointerCapture?.(e.pointerId); } catch {}
      seekPip(e.clientX, true);
      const onM = (me) => { me.preventDefault(); seekPip(me.clientX, false); };
      const onU = () => {
        wrap.classList.remove('is-scrubbing');
        if (pipPending !== null && Number.isFinite(v.duration)) { v.currentTime = pipPending; pipPending = null; }
        scheduleHideControls();
        targetDoc.removeEventListener('pointermove', onM);
        targetDoc.removeEventListener('pointerup', onU);
        targetDoc.removeEventListener('pointercancel', onU);
      };
      targetDoc.addEventListener('pointermove', onM, { passive: false });
      targetDoc.addEventListener('pointerup', onU);
      targetDoc.addEventListener('pointercancel', onU);
    });
    scrubber.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
  }
  resizeBtn?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    wrap.dataset.v2UserResized = '1';
    wrap.classList.add('is-resizing');
    showControls();
    clearTimeout(wrap._hideTimer);
    const startX = e.clientX;
    const startY = e.clientY;
    const rect = wrap.getBoundingClientRect();
    const startW = rect.width || 220;
    let anchorRight = Math.max(8, window.innerWidth - rect.right);
    const anchorBottom = Math.max(8, window.innerHeight - rect.bottom);
    wrap.style.left = 'auto';
    wrap.style.top = 'auto';
    wrap.style.right = `${anchorRight}px`;
    wrap.style.bottom = `${anchorBottom}px`;
    try { resizeBtn.setPointerCapture?.(e.pointerId); } catch {}
    const onM = (me) => {
      if (me.pointerId !== e.pointerId) return;
      me.preventDefault();
      const dx = startX - me.clientX;
      const dy = startY - me.clientY;
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      const maxW = Math.round(window.innerWidth * 0.94);
      const nextW = Math.max(140, Math.min(maxW, Math.round(startW + delta)));
      const maxRight = Math.max(8, window.innerWidth - nextW - 8);
      if (anchorRight > maxRight) {
        anchorRight = maxRight;
        wrap.style.right = `${anchorRight}px`;
      }
      wrap.style.width = `${nextW}px`;
    };
    const onU = (ue) => {
      if (ue.pointerId !== undefined && ue.pointerId !== e.pointerId) return;
      wrap.classList.remove('is-resizing');
      try { resizeBtn.releasePointerCapture?.(e.pointerId); } catch {}
      scheduleHideControls();
      targetDoc.removeEventListener('pointermove', onM);
      targetDoc.removeEventListener('pointerup', onU);
      targetDoc.removeEventListener('pointercancel', onU);
    };
    targetDoc.addEventListener('pointermove', onM, { passive: false });
    targetDoc.addEventListener('pointerup', onU);
    targetDoc.addEventListener('pointercancel', onU);
  });
  // Two-finger pinch-to-resize on Android/touch PiP
  if (!docPipWin) {
    let pinchStartDist = 0;
    let pinchStartW = 0;
    wrap.addEventListener('touchstart', (te) => {
      if (te.touches.length === 2) {
        te.preventDefault();
        const [t0, t1] = te.touches;
        pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        pinchStartW = wrap.getBoundingClientRect().width || 220;
        wrap.dataset.v2UserResized = '1';
        wrap.classList.add('is-resizing');
        showControls();
        clearTimeout(wrap._hideTimer);
      }
    }, { passive: false });
    wrap.addEventListener('touchmove', (te) => {
      if (te.touches.length === 2 && pinchStartDist > 0) {
        te.preventDefault();
        const [t0, t1] = te.touches;
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const nextW = Math.max(140, Math.min(Math.round(window.innerWidth * 0.94), Math.round(pinchStartW * (dist / pinchStartDist))));
        wrap.style.width = `${nextW}px`;
      }
    }, { passive: false });
    wrap.addEventListener('touchend', (te) => {
      if (te.touches.length < 2 && pinchStartDist > 0) {
        pinchStartDist = 0;
        wrap.classList.remove('is-resizing');
        scheduleHideControls();
      }
    });
  }
  let dragStart = null;
  let dragged = false;
  let lastTapAt = 0;
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, [data-fpip-scrubber]')) return;
    if (docPipWin) {
      dragStart = { x: e.clientX, y: e.clientY, left: 0, top: 0, pid: e.pointerId, type: e.pointerType };
      dragged = false;
      return;
    }
    const r = wrap.getBoundingClientRect();
    dragStart = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, pid: e.pointerId, type: e.pointerType };
    dragged = false;
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!dragStart || docPipWin || e.pointerId !== dragStart.pid) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    const tapSlack = dragStart.type === 'touch' ? 12 : 6;
    if (!dragged && (Math.abs(dx) > tapSlack || Math.abs(dy) > tapSlack)) {
      dragged = true;
      try { wrap.setPointerCapture?.(e.pointerId); } catch {}
    }
    if (!dragged) return;
    const nx = Math.max(8, Math.min(window.innerWidth - wrap.offsetWidth - 8, dragStart.left + dx));
    const ny = Math.max(8, Math.min(window.innerHeight - wrap.offsetHeight - 8, dragStart.top + dy));
    wrap.style.left = `${nx}px`;
    wrap.style.top = `${ny}px`;
    wrap.style.right = 'auto';
    wrap.style.bottom = 'auto';
  });
  const endDrag = (e) => {
    if (!dragStart) return;
    if (e.pointerId !== undefined && e.pointerId !== dragStart.pid) return;
    const wasDrag = dragged;
    const capPid = dragStart.pid;
    dragStart = null;
    dragged = false;
    try { wrap.releasePointerCapture?.(capPid); } catch {}
    if (!wasDrag && e.type === 'pointerup') {
      const now = Date.now();
      if (now - lastTapAt < 280) {
        lastTapAt = 0;
        reopenFullPreview();
      } else {
        lastTapAt = now;
        if (wrap.classList.contains('is-controls-open')) {
          clearTimeout(wrap._hideTimer);
          wrap.classList.remove('is-controls-open');
        } else {
          showControls();
        }
      }
    }
  };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);
  targetDoc.body.append(wrap);
  activeFloatingPip = wrap;
  syncBtns();
  showControls();
  void v.play().catch(() => { v.muted = true; syncBtns(); showControls(); void v.play().catch(() => {}); });
}

  const promoteActiveToPip = (v, box) => {
    if (!v) return;
    const card = box?.closest?.('[data-v2-read-link]');
    const pipMeta = {
      msgId: card?.dataset?.v2ReadLink || box?.dataset?.v2HoverMsg || '',
      url: card?.dataset?.v2ReadUrl || box?.dataset?.v2HoverUrl || '',
      poster: box?.querySelector?.('.v2-link-cover')?.src || '',
    };
    void openFloatingPip(v, pipMeta).then(() => {
      if (activeVid === v && document.pictureInPictureElement !== v) {
        stop();
      }
    });
    return;
    void v.requestPictureInPicture()
      .then(() => {
        disposePipVid(v);
        pipVid = v;
        pipBox = box || null;
        v.classList.add('is-pip-detached');
        bindPipLeaveCleanup(v);
        if (activeVid === v) {
          activeVid = null;
          activeUrl = '';
        }
        if (activeBox === box || box) {
          const targetBox = activeBox === box ? activeBox : box;
          targetBox?.classList?.remove('is-playing', 'is-paused', 'has-menu-open');
          const pop = targetBox?.querySelector?.('[data-v2-gear-pop]');
          if (pop) pop.hidden = true;
          if (activeBox === targetBox) activeBox = null;
        }
      })
      .catch(() => openFloatingPip(v));
  };
  const clearBoxFade = (box) => {
    if (!box) return;
    if (box._v2FadeTimer) {
      clearTimeout(box._v2FadeTimer);
      box._v2FadeTimer = null;
    }
    if (typeof box._v2FadeCleanup === 'function') {
      try { box._v2FadeCleanup(); } catch {}
      box._v2FadeCleanup = null;
    }
    box.classList.remove('is-fading-out');
  };

  const stop = ({ forcePip = false, immediate = false } = {}) => {
    clearTimeout(timer); timer = null;
    clearTimeout(hangTimer); hangTimer = null;
    saveCurrentTime();
    if (forcePip && pipVid) {
      if (document.pictureInPictureElement === pipVid) {
        void document.exitPictureInPicture?.().catch(() => {});
      }
      disposePipVid();
    }
    const oldBox = activeBox;
    const oldEmbed = activeEmbed;
    const oldVid = activeVid;
    activeVid = null;
    if (oldVid) {
      if (oldVid !== pipVid) {
        try { oldVid.muted = true; oldVid.pause(); } catch {}
        try { oldVid._viaA11y?.destroy?.(); } catch {}
      }
    }
    activeEmbed = null;
    activeEmbedId = '';
    activeBox = null;
    activeUrl = '';

    const canFade = !immediate && oldBox?.isConnected && ((oldVid && oldVid !== pipVid) || oldEmbed);
    if (canFade) {
      oldBox.classList.remove('is-playing', 'is-paused', 'has-menu-open', 'is-embed-playing');
      const pop = oldBox.querySelector('[data-v2-gear-pop]');
      if (pop) pop.hidden = true;
      oldBox.classList.add('is-fading-out');
      const cleanup = () => {
        oldBox._v2FadeCleanup = null;
        oldBox.classList.remove('is-fading-out');
        if (oldVid && oldVid !== pipVid) disposeVideoEl(oldVid);
        if (oldEmbed) { try { oldEmbed.remove(); } catch {} }
      };
      oldBox._v2FadeCleanup = cleanup;
      oldBox._v2FadeTimer = setTimeout(() => {
        oldBox._v2FadeTimer = null;
        cleanup();
      }, 220);
      return;
    }

    if (oldVid && oldVid !== pipVid) disposeVideoEl(oldVid);
    if (oldEmbed) { try { oldEmbed.remove(); } catch {} }
    if (oldBox) {
      clearBoxFade(oldBox);
      oldBox.classList.remove('is-playing', 'is-paused', 'has-menu-open', 'is-embed-playing');
      const pop = oldBox.querySelector('[data-v2-gear-pop]');
      if (pop) pop.hidden = true;
    }
  };

  const playEmbedInBox = (box, ytId, delayMs = 0, { force = false } = {}) => {
    if (!box || !ytId || (!force && !appState.feedAutoplay)) return;
    if (!force && !isFeedFocused()) return;
    if (activeBox === box && activeEmbedId === ytId && (activeEmbed?.isConnected || timer)) return;
    clearBoxFade(box);
    stop({ immediate: activeBox === box });
    activeBox = box;
    activeEmbedId = ytId;
    const mount = () => {
      if (!box.isConnected || activeBox !== box) return;
      if (!force && !isFeedFocused()) { stop({ immediate: true }); return; }
      clearBoxFade(box);
      const ifr = document.createElement('iframe');
      ifr.className = 'v2-hover-video v2-hover-embed';
      const resumeYt = getEffectiveYtTime(ytId, box.dataset.v2HoverUrl || '');
      const resumeMuted = ytLiveStates.get(ytId)?.muted ?? true;
      ifr.src = buildClientYouTubeEmbedUrl(ytId, { autoplay: true, mute: resumeMuted, start: resumeYt });
      ifr.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen');
      ifr.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      ifr.allowFullscreen = true;
      box.append(ifr);
      activeEmbed = ifr;
      bindYtFrameMessaging(ifr, ytId);
      requestAnimationFrame(() => {
        if (activeEmbed === ifr && box.isConnected) {
          box.classList.add('is-playing', 'is-embed-playing');
        }
      });
    };
    if (delayMs > 0) timer = setTimeout(mount, delayMs);
    else mount();
  };

  const pickFeedAutoplayUrl = (lnk) => {
    if (!lnk) return '';
    const isDirectMp4 = (u) => typeof u === 'string' && /^https?:\/\//i.test(u) && !/\.m3u8(?:\?|$)/i.test(u);
    if (Array.isArray(lnk.qualities) && lnk.qualities.length) {
      const mp4s = lnk.qualities.filter(q => isDirectMp4(q?.url || q?.src));
      const pool = mp4s.length ? mp4s : lnk.qualities;
      const fast = pool.find(q => { const r = parseInt(q?.label, 10) || 0; return r > 0 && r <= 480 && (q.url || q.src); })
        || pool[pool.length - 1];
      if (fast?.url || fast?.src) return fast.url || fast.src;
    }
    if (isDirectMp4(lnk.videoUrl)) return lnk.videoUrl;
    const vidSlide = lnk.slides?.find(s => s?.kind === 'video' && isDirectMp4(s.src)) || lnk.slides?.find(s => s?.kind === 'video' && s.src);
    return vidSlide?.src || lnk.videoUrl || '';
  };

  const isFeedFocused = () => {
    if (!appState.feedAutoplay) return false;
    if (appState.tab !== 'messages') return false;
    if (document.hidden) return false;
    if (document.querySelector('dialog[open]')) return false;
    return true;
  };

  const attachFeedHudToVideo = (box, v, url, { preRevealed = false } = {}) => {
    v._viaFeedAc?.abort?.();
    const ac = new AbortController();
    v._viaFeedAc = ac;
    const { signal } = ac;
    const link = findLinkForBox(box);
    const ccWrapEl = box.querySelector('[data-v2-hover-cc-wrap]');
    const ccPopEl = ccWrapEl?.querySelector('[data-v2-cc-pop]');
    const ccBtn = box.querySelector('[data-v2-hover-cc]');
    const subListEl = box.querySelector('[data-v2-sub-list]');
    const subLblEl = box.querySelector('[data-v2-sub-label]');
    populateQualities(box, link, url);
    attachVideoAccessibility(v, {
      ccBtn,
      ccWrapEl,
      ccPopEl,
      subListEl,
      subLblEl,
      onAfterSelect: () => closeGearMenus(),
    });
    bindCcHoldInteractions(ccWrapEl, () => v._viaA11y);
    const progEl = box.querySelector('[data-v2-feed-progress]');
    const thumbEl = box.querySelector('[data-v2-feed-thumb]');
    const timeEl = box.querySelector('[data-v2-feed-time]');
    const scrubberEl = box.querySelector('[data-v2-feed-scrubber]');
    const syncTimeline = () => {
      if (!v.isConnected || activeVid !== v) return;
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      const cur = Number.isFinite(v.currentTime) ? v.currentTime : 0;
      const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
      if (progEl) progEl.style.width = `${pct.toFixed(2)}%`;
      if (thumbEl) thumbEl.style.left = `${pct.toFixed(2)}%`;
      if (scrubberEl) scrubberEl.setAttribute('aria-valuenow', String(Math.round(pct)));
      if (timeEl) timeEl.textContent = dur > 0 ? `${formatVideoTime(cur)} / ${formatVideoTime(dur)}` : formatVideoTime(cur);
    };
    v.addEventListener('timeupdate', syncTimeline, { signal });
    v.addEventListener('loadedmetadata', syncTimeline, { signal });
    v.addEventListener('playing', () => syncControlUi(box, v), { signal });
    v.addEventListener('pause', () => syncControlUi(box, v), { signal });
    v.addEventListener('volumechange', () => syncControlUi(box, v), { signal });
    if (preRevealed) {
      box.classList.add('is-playing');
      syncTimeline();
      syncControlUi(box, v);
    }
  };

  const playInBox = (box, url, delayMs = 0, { force = false } = {}) => {
    if (!box || !url || (!force && !appState.feedAutoplay) || failedUrls.has(url)) return;
    if (!force && !isFeedFocused()) return;
    if (activeBox === box && activeUrl === url && activeVid) {
      if (activeVid.paused && !userPausedBoxes.has(box)) {
        void activeVid.play().catch(() => {});
        syncControlUi(box, activeVid);
      }
      return;
    }
    clearBoxFade(box);
    stop({ immediate: activeBox === box });
    activeBox = box;
    activeUrl = url;
    const start = () => {
      if (!box.isConnected || activeBox !== box) return;
      if (!force && !isFeedFocused()) { stop({ immediate: true }); return; }
      clearBoxFade(box);
      const link = findLinkForBox(box);
      const v = document.createElement('video');
      v.className = 'v2-hover-video';
      const startMuted = preferredMuted || Boolean(document.pictureInPictureElement);
      v.muted = startMuted;
      v.defaultMuted = startMuted;
      if (startMuted) v.setAttribute('muted', '');
      v.volume = preferredVolume;
      v.playbackRate = preferredRate;
      v.setAttribute('referrerpolicy', 'no-referrer');
      v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
      // Direct client-IP playback first WITHOUT crossOrigin='anonymous' (avoids CORS failures on streaming CDNs)
      const slideSubs = Array.isArray(link?.slides)
        ? (link.slides.find(s => s?.kind === 'video' && (s.src === url || !url))?.subtitles || [])
        : [];
      const rawSubs = slideSubs.length ? slideSubs : (Array.isArray(link?.subtitles) ? link.subtitles : []);
      const subs = rawSubs
        .map(s => ({ label: s?.label || s?.lang || 'CC', lang: s?.lang || 'es', url: s?.src || s?.url || '' }))
        .filter(s => s.url);
      const useSameOriginProxyForSubs = isLocalDesktopHost() || Boolean(window.viaAndroidCore) || /^https:\/\/via-labs\.local/i.test(location.origin);
      const attachSubTracks = () => {
        if (!subs.length || v.querySelector('track')) return;
        subs.forEach((s, idx) => {
          const tr = document.createElement('track');
          tr.kind = 'subtitles';
          tr.label = s.label || s.lang || `Sub ${idx + 1}`;
          tr.srclang = s.lang || 'es';
          tr.src = (useSameOriginProxyForSubs && /^https:\/\//i.test(s.url))
            ? `/api/media-proxy?url=${encodeURIComponent(s.url)}`
            : s.url;
          if (idx === 0) tr.default = true;
          v.append(tr);
        });
      };
      const isDirectAndroidCdn = Boolean(window.viaAndroidCore) && /^https:\/\/video\.twimg\.com\//i.test(url);
      const isAndroidProxyFirst = Boolean(window.viaAndroidCore) && /^https:\/\//i.test(url) && !isDirectAndroidCdn;
      const initialRefParam = link?.url && /^https:\/\//i.test(link.url) ? `&ref=${encodeURIComponent(link.url)}` : '';
      const androidProxyOrigin = Boolean(window.viaAndroidCore) ? (window.viaAndroidCore?.getMediaProxyOrigin?.() || '') : '';
      v.src = isAndroidProxyFirst
        ? `${androidProxyOrigin}/api/media-proxy?url=${encodeURIComponent(url)}${initialRefParam}`
        : getCachedVideoSrc(url);
      attachSubTracks();
      attachFeedHudToVideo(box, v, url);
      let triedProxy = isAndroidProxyFirst;
      let triedDirectFallback = !isAndroidProxyFirst;
      let revealed = false;
      const failAndKeepPhoto = (permanent = false) => {
        if (permanent && !window.viaAndroidCore) failedUrls.add(url);
        if (activeVid === v) stop();
      };
      const revealIfPlayable = () => {
        if (revealed || activeVid !== v) return;
        const durOk = Number.isFinite(v.duration) && v.duration > 0.25;
        const dimOk = v.videoWidth > 0 && v.videoHeight > 0;
        if (durOk && dimOk && v.readyState >= 2) {
          revealed = true;
          clearTimeout(hangTimer); hangTimer = null;
          box.classList.add('is-playing');
          syncControlUi(box, v);
        }
      };
      const tryProxyOrFail = () => {
        if (!triedProxy && /^https:\/\//i.test(url) && !window.viaNative) {
          triedProxy = true;
          clearTimeout(hangTimer);
          hangTimer = setTimeout(() => {
            if (!revealed && activeVid === v) {
              if (box?.dataset?.v2HoverUrl && !box.dataset.v2RefreshedOnce) {
                box.dataset.v2RefreshedOnce = '1';
                resolveAndPlay(box, true);
              }
              failAndKeepPhoto(false);
            }
          }, 5500);
          const isSocialCdn = /^https:\/\/(?:video\.twimg\.com|[^/]*(?:fbcdn\.net|cdninstagram\.com))\//i.test(url);
          const refParam = link?.url && /^https:\/\//i.test(link.url) ? `&ref=${encodeURIComponent(link.url)}` : '';
          v.src = window.viaAndroidCore
            ? `${androidProxyOrigin}/api/media-proxy?url=${encodeURIComponent(url)}${refParam}`
            : ((isLocalDesktopHost() && isSocialCdn)
              ? `/api/link-video?url=${encodeURIComponent(url)}`
              : `/api/media-proxy?url=${encodeURIComponent(url)}${refParam}`);
          v.load();
          void v.play().catch(() => {});
          return true;
        }
        if (!triedDirectFallback && /^https:\/\//i.test(url)) {
          triedDirectFallback = true;
          clearTimeout(hangTimer);
          hangTimer = setTimeout(() => {
            if (!revealed && activeVid === v) failAndKeepPhoto(false);
          }, 5500);
          v.src = url;
          v.load();
          void v.play().catch(() => {});
          return true;
        }
        return false;
      };
      const savedSec = resumeTimes.get(url) || resumeTimes.get(box.dataset.v2HoverUrl || '') || 0;
      const evSig = v._viaFeedAc?.signal;
      v.addEventListener('loadedmetadata', () => {
        if (activeVid !== v) return;
        if (!Number.isFinite(v.duration) || v.duration <= 0.25) {
          if (!tryProxyOrFail()) failAndKeepPhoto(true);
          return;
        }
        v.playbackRate = preferredRate;
        if (v.videoWidth > 0 && v.videoHeight > 0) {
          applyPortraitCardLayout(box, v.videoWidth, v.videoHeight);
        }
        if (!window.viaAndroidCore && savedSec > 0.1 && savedSec < v.duration - 0.25) {
          try { v.currentTime = savedSec; } catch {}
        }
        revealIfPlayable();
      }, { signal: evSig });
      v.addEventListener('playing', () => { revealIfPlayable(); }, { signal: evSig });
      v.addEventListener('canplay', revealIfPlayable, { signal: evSig });
      v.addEventListener('error', () => {
        if (activeVid !== v) return;
        if (tryProxyOrFail()) return;
        if (box?.dataset?.v2HoverUrl && !box.dataset.v2RefreshedOnce) {
          box.dataset.v2RefreshedOnce = '1';
          failAndKeepPhoto(true);
          resolveAndPlay(box, true);
          return;
        }
        failAndKeepPhoto(true);
      }, { signal: evSig });
      hangTimer = setTimeout(() => {
        if (!revealed && activeVid === v) {
          if (!tryProxyOrFail()) failAndKeepPhoto(false);
        }
      }, window.viaAndroidCore ? 9500 : 3500);
      v.addEventListener('timeupdate', revealIfPlayable, { signal: evSig });
      box.append(v);
      activeVid = v;
      syncControlUi(box, v);
      void v.play().catch(() => {
        if (!v.muted) {
          v.muted = true;
          preferredMuted = true;
          syncControlUi(box, v);
          void v.play().catch(() => {});
        }
      });
    };
    if (delayMs > 0) timer = setTimeout(start, delayMs);
    else start();
  };

  const resolveAndPlay = (box, forceRefresh = false) => {
    const hoverUrl = box?.dataset?.v2HoverUrl;
    const msgId = box?.dataset?.v2HoverMsg || '';
    if (!hoverUrl) return;
    let work = !forceRefresh ? pendingHoverDetail.get(hoverUrl) : null;
    if (!work) {
      work = requestLinkPreview(hoverUrl, true, forceRefresh)
        .then(meta => (meta ? normalizePreviewMeta(hoverUrl, meta) : null))
        .catch(() => null)
        .finally(() => pendingHoverDetail.delete(hoverUrl));
      pendingHoverDetail.set(hoverUrl, work);
    }
    work.then(upgraded => {
      if (!upgraded) return;
      upgraded._detailLoaded = true;
      upgraded._hydrated = true;
      if (msgId) {
        for (const list of Object.values(appState.messages || {})) {
          const target = Array.isArray(list) ? list.find(m => m?.id === msgId) : null;
          if (target) {
            const prevImg = target.link?.image || '';
            const prevSlides = Array.isArray(target.link?.slides) ? target.link.slides : [];
            const upSlides = Array.isArray(upgraded.slides) ? upgraded.slides : [];
            const upAddsVideo = upSlides.some(s => s?.kind === 'video') && !prevSlides.some(s => s?.kind === 'video');
            if (prevSlides.length > upSlides.length && !upAddsVideo) {
              upgraded.slides = prevSlides;
            }
            if (!upgraded.image && prevImg) upgraded.image = prevImg;
            if (prevImg && Array.isArray(upgraded.slides)) {
              upgraded.slides = upgraded.slides.map(s => (s?.kind === 'video' && !s.poster ? { ...s, poster: prevImg } : s));
            }
            target.link = upgraded;
            break;
          }
        }
      }
      const vUrl = pickFeedAutoplayUrl(upgraded) || upgraded.videoUrl || upgraded.slides?.find(s => s.kind === 'video')?.src || '';
      if (!vUrl || !box.isConnected) return;
      failedUrls.delete(vUrl);
      box.dataset.v2HoverVideo = vUrl;
      scheduleFocusCheck(0);
    });
  };

  // Single-focus viewport algorithm: picks at most 1 visible video card when the feed has focus
  const evaluateViewportFocus = () => {
    focusRaf = null;
    if (!isFeedFocused()) {
      if (activeVid && !activeVid.paused) {
        saveCurrentTime();
        try { activeVid.pause(); } catch {}
        syncControlUi(activeBox, activeVid);
      }
      return;
    }
    const stream = document.querySelector('#v2-stream');
    if (!stream || !stream.isConnected) { stop(); return; }
    const sRect = stream.getBoundingClientRect();
    if (sRect.height < 40) return;
    const focalY = sRect.top + sRect.height * 0.45;
    const boxes = stream.querySelectorAll('.v2-card-media.has-video');
    let bestBox = null;
    let bestScore = Infinity;
    for (const box of boxes) {
      if (box === pipBox && pipVid && document.pictureInPictureElement === pipVid) continue;
      const r = box.getBoundingClientRect();
      if (r.height <= 0 || r.width <= 0) continue;
      const visTop = Math.max(r.top, sRect.top);
      const visBot = Math.min(r.bottom, sRect.bottom);
      const visH = Math.max(0, visBot - visTop);
      const visRatio = visH / r.height;
      if (visRatio < 0.05) {
        userPausedBoxes.delete(box);
        continue;
      }
      if (visRatio < (box === hoveredBox ? 0.2 : 0.35)) continue;
      let dist = Math.abs((r.top + r.height / 2) - focalY);
      if (box === hoveredBox) dist *= 0.25;
      else if (box === activeBox && visRatio >= 0.5) dist *= 0.80;
      const score = dist / Math.max(0.45, visRatio);
      if (score < bestScore) {
        bestScore = score;
        bestBox = box;
      }
    }
    if (!bestBox) {
      stop();
      return;
    }
    if (userPausedBoxes.has(bestBox)) {
      if (activeBox && activeBox !== bestBox) stop();
      return;
    }
    const url = bestBox.dataset.v2HoverVideo;
    const embedYtId = bestBox.dataset.v2HoverEmbed;
    if (url) {
      if (activeBox === bestBox && activeVid) {
        if (activeVid.paused) {
          void activeVid.play().catch(() => {});
          syncControlUi(bestBox, activeVid);
        }
      } else {
        playInBox(bestBox, url, 60);
      }
    } else if (embedYtId) {
      if (activeBox === bestBox && activeEmbedId === embedYtId && (activeEmbed?.isConnected || timer)) return;
      playEmbedInBox(bestBox, embedYtId, 40);
    } else if (bestBox.dataset.v2HoverUrl) {
      resolveAndPlay(bestBox);
    }
  };

  let focusTimer = null;
  const scheduleFocusCheck = (delayMs = 360) => {
    clearTimeout(focusTimer);
    focusTimer = null;
    if (delayMs <= 0) {
      if (!focusRaf) focusRaf = requestAnimationFrame(evaluateViewportFocus);
      return;
    }
    focusTimer = setTimeout(() => {
      focusTimer = null;
      if (focusRaf) return;
      focusRaf = requestAnimationFrame(evaluateViewportFocus);
    }, delayMs);
  };

  window.addEventListener('focus', scheduleFocusCheck);
  window.addEventListener('blur', () => {
    if (activeVid && !activeVid.paused) {
      saveCurrentTime();
      try { activeVid.pause(); } catch {}
      syncControlUi(activeBox, activeVid);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (activeVid && !activeVid.paused) {
        saveCurrentTime();
        try { activeVid.pause(); } catch {}
        syncControlUi(activeBox, activeVid);
      }
    } else {
      scheduleFocusCheck();
    }
  });

  const getResumeTime = (url, pageUrl = '') => {
    saveCurrentTime();
    return (url && resumeTimes.get(url)) || (pageUrl && resumeTimes.get(pageUrl)) || 0;
  };
  let scrubbingBox = null;
  let lastFeedSeekCommit = 0;
  let pendingFeedSeekSec = null;
  const scrubToClientX = (scrubber, clientX, commit = false) => {
    if (!activeVid || !scrubber || !Number.isFinite(activeVid.duration) || activeVid.duration <= 0) return;
    const rect = scrubber.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const sec = ratio * activeVid.duration;
    pendingFeedSeekSec = sec;
    const progEl = activeBox?.querySelector('[data-v2-feed-progress]');
    const thumbEl = activeBox?.querySelector('[data-v2-feed-thumb]');
    const timeEl = activeBox?.querySelector('[data-v2-feed-time]');
    if (progEl) progEl.style.width = `${(ratio * 100).toFixed(2)}%`;
    if (thumbEl) thumbEl.style.left = `${(ratio * 100).toFixed(2)}%`;
    if (timeEl) timeEl.textContent = `${formatVideoTime(sec)} / ${formatVideoTime(activeVid.duration)}`;
    const now = performance.now();
    if (commit || now - lastFeedSeekCommit >= 160) {
      lastFeedSeekCommit = now;
      activeVid.currentTime = sec;
      if (activeUrl) resumeTimes.set(activeUrl, sec);
    }
  };
  document.addEventListener('pointerdown', (e) => {
    const scrubber = e.target?.closest?.('[data-v2-feed-scrubber]');
    if (!scrubber || !activeVid || !activeBox?.contains(scrubber)) return;
    e.stopPropagation();
    e.preventDefault();
    scrubbingBox = activeBox;
    activeBox.classList.add('is-scrubbing');
    try { scrubber.setPointerCapture?.(e.pointerId); } catch {}
    scrubToClientX(scrubber, e.clientX, true);
    const onMove = (me) => { me.preventDefault(); scrubToClientX(scrubber, me.clientX, false); };
    const onUp = () => {
      if (pendingFeedSeekSec !== null && activeVid && Number.isFinite(activeVid.duration)) {
        activeVid.currentTime = pendingFeedSeekSec;
        if (activeUrl) resumeTimes.set(activeUrl, pendingFeedSeekSec);
        pendingFeedSeekSec = null;
      }
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (scrubbingBox) scrubbingBox.classList.remove('is-scrubbing');
      scrubbingBox = null;
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  }, true);
  document.addEventListener('click', (e) => {
    if (e.target?.closest?.('[data-v2-feed-scrubber]')) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || !appState.feedAutoplay) return;
    const box = e.target?.closest?.('[data-v2-hover-video], [data-v2-hover-embed], [data-v2-hover-url]');
    if (!box || box === hoveredBox) return;
    hoveredBox = box;
    scheduleFocusCheck(40);
  });
  document.addEventListener('pointerout', (e) => {
    if (hoveredBox && (!e.relatedTarget || !hoveredBox.contains(e.relatedTarget))) {
      hoveredBox = null;
      scheduleFocusCheck();
    }
  });

  // Volume slider live input
  document.addEventListener('input', (e) => {
    const slider = e.target?.closest?.('[data-v2-hover-vol]');
    if (!slider) return;
    e.stopPropagation();
    const val = Math.max(0, Math.min(1, Number(slider.value) || 0));
    preferredVolume = val > 0 ? val : preferredVolume;
    preferredMuted = val <= 0.01;
    if (activeVid) {
      activeVid.volume = val;
      activeVid.muted = preferredMuted;
      syncControlUi(activeBox, activeVid);
    }
  }, true);

  document.addEventListener('click', (e) => {
    const playPill = e.target?.closest?.('.v2-play-pill');
    if (playPill) {
      const box = playPill.closest('.v2-card-media');
      if (box && (box.dataset.v2HoverVideo || box.dataset.v2HoverEmbed || box.dataset.v2HoverUrl)) {
        e.stopPropagation();
        e.preventDefault();
        userPausedBoxes.delete(box);
        if (box.dataset.v2HoverVideo) {
          playInBox(box, box.dataset.v2HoverVideo, 0, { force: true });
        } else if (box.dataset.v2HoverEmbed) {
          playEmbedInBox(box, box.dataset.v2HoverEmbed, 0, { force: true });
        } else {
          resolveAndPlay(box, true);
        }
        return;
      }
    }
    const ctrlZone = e.target?.closest?.('[data-v2-feed-controls]');
    if (ctrlZone) {
      e.stopPropagation();
      const box = ctrlZone.closest('.v2-card-media');
      const pauseBtn = e.target?.closest?.('[data-v2-hover-pause]');
      if (pauseBtn) {
        e.preventDefault();
        if (activeVid && activeBox === box) {
          if (activeVid.paused) {
            userPausedBoxes.delete(box);
            void activeVid.play().catch(() => {});
          } else {
            userPausedBoxes.add(box);
            activeVid.pause();
          }
          syncControlUi(box, activeVid);
        } else if (box?.dataset?.v2HoverVideo) {
          userPausedBoxes.delete(box);
          playInBox(box, box.dataset.v2HoverVideo, 0, { force: true });
        }
        return;
      }
      const muteBtn = e.target?.closest?.('[data-v2-hover-mute]');
      if (muteBtn && activeVid && activeBox === box) {
        e.preventDefault();
        activeVid.muted = !activeVid.muted;
        if (!activeVid.muted && activeVid.volume <= 0.05) activeVid.volume = preferredVolume || 0.85;
        preferredMuted = activeVid.muted;
        syncControlUi(box, activeVid);
        return;
      }
      const gearBtn = e.target?.closest?.('[data-v2-hover-gear]');
      if (gearBtn && box) {
        e.preventDefault();
        const pop = box.querySelector('[data-v2-gear-pop]');
        if (!pop) return;
        const willOpen = pop.hidden;
        closeGearMenus(willOpen ? box : null);
        pop.hidden = !willOpen;
        box.classList.toggle('has-menu-open', willOpen);
        if (willOpen) {
          pop.querySelectorAll('[data-v2-gear-pane]').forEach(p => { p.hidden = p.dataset.v2GearPane !== 'main'; });
        }
        return;
      }
      const navBtn = e.target?.closest?.('[data-v2-gear-nav]');
      if (navBtn && box) {
        e.preventDefault();
        const pane = navBtn.dataset.v2GearNav;
        const pop = box.querySelector('[data-v2-gear-pop]');
        pop?.querySelectorAll('[data-v2-gear-pane]').forEach(p => { p.hidden = p.dataset.v2GearPane !== pane; });
        return;
      }
      const speedBtn = e.target?.closest?.('[data-v2-set-speed]');
      if (speedBtn && activeVid && activeBox === box) {
        e.preventDefault();
        const rate = Number(speedBtn.dataset.v2SetSpeed) || 1;
        preferredRate = rate;
        activeVid.playbackRate = rate;
        syncControlUi(box, activeVid);
        closeGearMenus();
        return;
      }
      const qualBtn = e.target?.closest?.('[data-v2-set-quality]');
      if (qualBtn && activeVid && activeBox === box) {
        e.preventDefault();
        const qVal = qualBtn.dataset.v2SetQuality;
        const link = findLinkForBox(box);
        const nextUrl = qVal === 'auto'
          ? (pickFeedAutoplayUrl(link) || link?.videoUrl || activeUrl)
          : qVal;
        if (nextUrl && nextUrl !== activeUrl) {
          const curTime = activeVid.currentTime || 0;
          const wasPaused = activeVid.paused;
          activeUrl = nextUrl;
          resumeTimes.set(nextUrl, curTime);
          box.dataset.v2HoverVideo = nextUrl;
          activeVid.src = getCachedVideoSrc(nextUrl);
          activeVid.load();
          activeVid.addEventListener('loadedmetadata', () => {
            try { activeVid.currentTime = curTime; activeVid.playbackRate = preferredRate; } catch {}
            if (!wasPaused) void activeVid.play().catch(() => {});
          }, { once: true });
        }
        populateQualities(box, link, nextUrl);
        closeGearMenus();
        return;
      }
      const dlBtn = e.target?.closest?.('[data-v2-hover-dl]');
      if (dlBtn) {
        e.preventDefault();
        const dlUrl = (activeBox === box && (activeVid?.currentSrc || activeUrl)) || box.dataset.v2HoverVideo || '';
        const msgId = box.closest('.v2-msg-row')?.dataset?.v2MsgId || '';
        const link = msgId ? findMsgLink(msgId) : null;
        const safeName = String(link?.title || 'via-video').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 48) || 'via-video';
        downloadMediaAsset(dlUrl, safeName.endsWith('.mp4') ? safeName : `${safeName}.mp4`);
        return;
      }
      const pipBtn = e.target?.closest?.('[data-v2-hover-pip]');
      if (pipBtn && box) {
        const pipTarget = (activeVid && activeBox === box) ? activeVid : box.querySelector('.v2-hover-video:not(.v2-hover-embed)');
        if (pipTarget) {
          e.preventDefault();
          if (document.pictureInPictureElement === pipTarget) {
            void document.exitPictureInPicture?.().catch(() => {});
          } else {
            promoteActiveToPip(pipTarget, box);
          }
          return;
        }
      }
      const fsBtn = e.target?.closest?.('[data-v2-hover-fs]');
      if (fsBtn && box) {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        }
        const readBtn = box.closest('[data-v2-read-link]');
        const msgId = readBtn?.dataset?.v2ReadLink || box.dataset?.v2HoverMsg || '';
        const readUrl = readBtn?.dataset?.v2ReadUrl || box.dataset?.v2HoverUrl || '';
        const slideIdx = Number(box.dataset?.v2SlideIdx || 0);
        const originRect = (activeVid && activeVid.isConnected ? activeVid : box).getBoundingClientRect();
        if (msgId) {
          openLinkReader(msgId, readUrl, slideIdx, originRect, box, true);
        }
        return;
      }
      const expandBtn = e.target?.closest?.('[data-v2-hover-expand]');
      if (expandBtn) {
        e.preventDefault();
        const msgId = expandBtn.dataset.v2ExpandMsg || '';
        const readUrl = expandBtn.dataset.v2ExpandUrl || '';
        const slideIdx = Number(box?.dataset?.v2SlideIdx || 0);
        const originRect = box?.getBoundingClientRect?.() || null;
        if (msgId) openLinkReader(msgId, readUrl, slideIdx, originRect, box || null);
        return;
      }
      return;
    }
    closeGearMenus();
  }, true);

  const seekAndPlay = (box, sec) => {
    if (!box || !Number.isFinite(sec) || sec < 0) return false;
    const url = box.dataset.v2HoverVideo || '';
    const hoverUrl = box.dataset.v2HoverUrl || '';
    if (url) resumeTimes.set(url, sec);
    if (hoverUrl) resumeTimes.set(hoverUrl, sec);
    userPausedBoxes.delete(box);
    if (activeBox === box && activeVid) {
      const applySeek = () => {
        try {
          const target = Number.isFinite(activeVid.duration) && activeVid.duration > 0
            ? Math.min(sec, Math.max(0, activeVid.duration - 0.25))
            : sec;
          activeVid.currentTime = target;
        } catch {}
        void activeVid.play().catch(() => {});
        syncControlUi(box, activeVid);
      };
      if (activeVid.readyState >= 1) applySeek();
      else activeVid.addEventListener('loadedmetadata', applySeek, { once: true });
      return true;
    }
    if (url) {
      playInBox(box, url, 0, { force: true });
      return true;
    }
    if (hoverUrl) {
      resolveAndPlay(box, false);
      return true;
    }
    return false;
  };

  window.viaDesktop?.onPipReturn?.((info) => {
    if (!info || typeof info !== 'object') return;
    const t = Number(info.currentTime || 0);
    if (info.url && t > 0.2) resumeTimes.set(info.url, t);
    if (info.src && t > 0.2) resumeTimes.set(info.src, t);
    if (info.msgId) {
      openLinkReader(info.msgId, info.url || '', Number(info.slideIdx || 0), null, null, info.mode === 'fullscreen');
    }
  });

  const setResumeTime = (url, sec) => {
    if (url && Number.isFinite(sec) && sec > 0.2) resumeTimes.set(url, sec);
  };

  const detachForQuickLook = (targetBox, msgId, slideIdx = 0) => {
    if (!targetBox) return null;
    clearBoxFade(targetBox);
    const liveVid = (activeBox === targetBox && activeVid?.isConnected && activeVid !== pipVid)
      ? activeVid
      : targetBox.querySelector('.v2-hover-video:not(.v2-hover-embed)');
    const liveEmbed = (activeBox === targetBox && activeEmbed?.isConnected)
      ? activeEmbed
      : targetBox.querySelector('.v2-hover-embed');
    if (!liveVid && !liveEmbed) return null;
    clearTimeout(timer); timer = null;
    clearTimeout(hangTimer); hangTimer = null;
    if (liveVid && liveVid.isConnected && liveVid !== pipVid && (liveVid.readyState >= 2 || liveVid.videoWidth > 0 || !liveVid.paused)) {
      const node = liveVid;
      const url = (activeVid === node ? activeUrl : '') || targetBox.dataset.v2HoverVideo || node.currentSrc || node.src || '';
      if (activeVid === node) { activeVid = null; activeUrl = ''; }
      if (activeBox === targetBox) activeBox = null;
      try { node._viaFeedAc?.abort?.(); } catch {}
      try { node._viaA11y?.destroy?.(); } catch {}
      targetBox.classList.remove('is-playing', 'is-paused', 'has-menu-open');
      return { kind: 'video', node, homeBox: targetBox, msgId, slideIdx, url };
    }
    if (liveEmbed && liveEmbed.isConnected) {
      const node = liveEmbed;
      const ytId = (activeEmbed === node ? activeEmbedId : '') || node.dataset.v2YtId || '';
      const url = targetBox.dataset.v2HoverUrl || '';
      if (activeEmbed === node) { activeEmbed = null; activeEmbedId = ''; activeUrl = ''; }
      if (activeBox === targetBox) activeBox = null;
      targetBox.classList.remove('is-playing', 'is-embed-playing', 'has-menu-open');
      return { kind: 'embed', node, homeBox: targetBox, msgId, slideIdx, ytId, url };
    }
    return null;
  };

  const reclaimFromQuickLook = (homeBox, node, info = {}) => {
    if (!homeBox?.isConnected || !node) return false;
    stop({ immediate: true });
    clearBoxFade(homeBox);
    activeBox = homeBox;
    try {
      if (typeof homeBox.moveBefore === 'function') homeBox.moveBefore(node, null);
      else homeBox.append(node);
    } catch {
      return false;
    }
    if (info.kind === 'embed') {
      node.className = 'v2-hover-video v2-hover-embed';
      activeEmbed = node;
      activeEmbedId = info.ytId || node.dataset.v2YtId || '';
      bindYtFrameMessaging(node, activeEmbedId);
      homeBox.classList.add('is-playing', 'is-embed-playing');
      return true;
    }
    if (info.kind === 'video') {
      try { node._viaA11y?.destroy?.(); } catch {}
      node.className = 'v2-hover-video';
      activeVid = node;
      activeUrl = info.url || homeBox.dataset.v2HoverVideo || node.currentSrc || node.src || '';
      preferredMuted = Boolean(node.muted);
      if (Number.isFinite(node.volume) && node.volume > 0.05) preferredVolume = node.volume;
      if (Number.isFinite(node.playbackRate) && node.playbackRate > 0) preferredRate = node.playbackRate;
      attachFeedHudToVideo(homeBox, node, activeUrl, { preRevealed: true });
      if (!node.paused) void node.play().catch(() => {});
      return true;
    }
    return false;
  };

  return { playInBox, stop, detachForQuickLook, reclaimFromQuickLook, getResumeTime, setResumeTime, scheduleFocusCheck, evaluateViewportFocus, seekAndPlay, adoptExternalPip, openFloatingPip };
})();

document.addEventListener('click', (ev) => {
  const extLink = ev.target?.closest?.('[data-v2-ext-link]');
  if (extLink) {
    ev.stopPropagation();
    return;
  }
  const moreBtn = ev.target?.closest?.('[data-v2-toggle-desc]');
  if (moreBtn) {
    ev.stopPropagation();
    ev.preventDefault();
    const descEl = moreBtn.previousElementSibling;
    if (descEl?.classList?.contains('v2-card-desc')) {
      const expanded = descEl.classList.toggle('is-expanded');
      moreBtn.textContent = expanded ? 'Ver menos' : 'Ver más';
    }
    return;
  }
  const tsBtn = ev.target?.closest?.('[data-v2-seek-sec]');
  if (tsBtn) {
    ev.stopPropagation();
    ev.preventDefault();
    const sec = Number(tsBtn.dataset.v2SeekSec);
    if (!Number.isFinite(sec) || sec < 0) return;
    const scope = tsBtn.dataset.v2SeekScope;
    if (scope === 'ql') {
      const v = document.querySelector('#v2-reader-dialog .v2-ql-video');
      if (v) {
        const apply = () => {
          try {
            const target = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(sec, Math.max(0, v.duration - 0.25)) : sec;
            v.currentTime = target;
          } catch {}
          void v.play().catch(() => {});
        };
        if (v.readyState >= 1) apply();
        else v.addEventListener('loadedmetadata', apply, { once: true });
      }
      return;
    }
    const msgId = tsBtn.dataset.v2SeekMsg || '';
    const card = tsBtn.closest('.v2-single-card')
      || (msgId ? document.querySelector(`.v2-msg-row[data-v2-msg-id="${CSS.escape(msgId)}"] .v2-single-card`) : null);
    const mediaBox = card?.querySelector('.v2-card-media');
    if (mediaBox && typeof feedVideoPlayer?.seekAndPlay === 'function') {
      feedVideoPlayer.seekAndPlay(mediaBox, sec);
    }
  }
}, true);

// Opt-in privacy-safe client diagnostics & error trace ring buffer
const viaDiag = (() => {
  const MAX_LOCAL = 150;
  const events = [];
  const sanitizeHost = (raw) => {
    if (!raw || typeof raw !== 'string') return '';
    try { return new URL(raw.includes('://') ? raw : `https://${raw}`).hostname.toLowerCase(); } catch { return ''; }
  };
  const track = (category, event, { level = 'info', url = '', host = '', code = '', detail = '', durationMs = null } = {}) => {
    const cleanHost = sanitizeHost(host || url);
    const entry = {
      at: new Date().toISOString(),
      level,
      source: 'renderer',
      category: String(category || 'ui').slice(0, 40),
      event: String(event || 'event').slice(0, 64),
      ...(cleanHost ? { host: cleanHost } : {}),
      ...(code !== '' && code !== null && code !== undefined ? { code: String(code).slice(0, 24) } : {}),
      ...(detail ? { detail: String(detail).slice(0, 180) } : {}),
      ...(Number.isFinite(Number(durationMs)) && durationMs !== null ? { durationMs: Math.round(Number(durationMs)) } : {}),
    };
    events.push(entry);
    if (events.length > MAX_LOCAL) events.splice(0, events.length - MAX_LOCAL);
    if (appState.diagnosticsOptIn && appState.coreConnected && window.ViaCoreApi) {
      const tok = window.ViaCoreApi.getOwnerToken?.() || '';
      void fetch('/api/diagnostics/event', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
        body: JSON.stringify(entry),
      }).catch(() => {});
    }
  };
  const countSummary = () => {
    const errs = events.filter(e => e.level === 'error' || e.level === 'warn').length;
    return `${events.length} eventos en sesión (${errs} fallas/alertas) · ${appState.diagnosticsOptIn ? 'Registro activo' : 'Solo esta sesión'}`;
  };
  const getReport = async () => {
    if (appState.coreConnected && window.ViaCoreApi) {
      try {
        const tok = window.ViaCoreApi.getOwnerToken?.() || '';
        const res = await fetch('/api/diagnostics/report', { headers: tok ? { Authorization: `Bearer ${tok}` } : {} });
        if (res.ok) return await res.json();
      } catch {}
    }
    return {
      schema: 'via.diagnostics/1',
      generatedAt: new Date().toISOString(),
      optIn: Boolean(appState.diagnosticsOptIn),
      platform: navigator.platform || 'web',
      summary: { total: events.length, errors: events.filter(e => e.level === 'error').length, warnings: events.filter(e => e.level === 'warn').length },
      events: [...events],
    };
  };
  const clear = async () => {
    events.length = 0;
    if (appState.coreConnected && window.ViaCoreApi) {
      const tok = window.ViaCoreApi.getOwnerToken?.() || '';
      await fetch('/api/diagnostics/clear', { method: 'POST', headers: tok ? { Authorization: `Bearer ${tok}` } : {} }).catch(() => {});
    }
  };
  window.addEventListener('error', (ev) => {
    track('runtime', 'window_error', { level: 'error', detail: ev?.message || 'Error inesperado' });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    track('runtime', 'unhandled_rejection', { level: 'error', detail: ev?.reason?.message || String(ev?.reason || 'Promise rejected') });
  });
  return { track, countSummary, getReport, clear };
})();

document.addEventListener('submit', (ev) => {
  const mintForm = ev.target?.closest?.('#v2-agent-mint-form');
  if (!mintForm) return;
  ev.preventDefault();
  const fd = new FormData(mintForm);
  const name = String(fd.get('name') || 'Agente MCP').trim().slice(0, 48);
  const role = String(fd.get('role') || 'reader');
  const hours = Number(fd.get('hours') || 8);
  const requestsPerMinute = Number(fd.get('requestsPerMinute') || 120);
  const ttlLabel = hours <= 0 ? 'Permanente' : (hours >= 24 ? `${Math.round(hours / 24)} día(s)` : `${hours} h`);
  // The core turns the role into the grant's permissions (core/agent-policy.js AGENT_ROLES) and enforces the limit.
  const payload = {
    name,
    hours: hours > 0 ? hours : 0,
    role,
    requestsPerMinute,
    channelIds: (appState.peers || []).filter(p => p.kind === 'space' || p.kind === 'channel').map(p => p.id),
    peerIds: (appState.peers || []).filter(p => p.kind === 'person').map(p => p.id),
  };
  if (!appState.coreConnected || !window.ViaCoreApi) {
    showToast('Abrí la app de Vía para generar el token del agente');
    return;
  }
  window.ViaCoreApi.callCoreAction('agent.create', payload)
    .then(async (res) => {
      const token = res?.token || '';
      if (!token) throw new Error('Vía no devolvió el token del agente');
      appState.mintedAgentToken = { name, token, config: res?.config || null, ttlLabel, requestsPerMinute };
      await tryLoadLiveState();
      if (appState.tab === 'agents') renderAgentsTab();
      showToast(`Token generado para ${name} (${ttlLabel} · ${requestsPerMinute} solicitudes/min)`);
    })
    .catch(err => showToast(err?.message || 'No se pudo generar el token'));
});

// Self-heal broken thumbnails & feed/QuickLook cover images (proxy fallback on local core)
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  const isRel = img.classList.contains('v2-ql-rel-img');
  const isCover = img.classList.contains('v2-link-cover') || img.classList.contains('v2-ql-img');
  if (!isRel && !isCover) return;
  const orig = img.dataset.v2RelOrigSrc || img.src || '';
  const refUrl = img.dataset.v2RelRef || '';
  const triedStep = Number(img.dataset.v2ProxyTried || '0');
  if (triedStep < 3 && /^https:\/\//i.test(orig)) {
    if (triedStep < 2) {
      const useRef = triedStep === 0 && refUrl && /^https:\/\//i.test(refUrl);
      const refParam = useRef ? `&ref=${encodeURIComponent(refUrl)}` : '';
      let proxyUrl = '';
      if (/^https:\/\/via-labs\.local/i.test(location.origin) && window.viaAndroidCore?.getMediaProxyOrigin) {
        const origin = window.viaAndroidCore.getMediaProxyOrigin() || '';
        if (origin) proxyUrl = `${origin}/api/media-proxy?url=${encodeURIComponent(orig)}${refParam}`;
      } else if (appState.coreConnected || /^https?:\/\//i.test(location.origin)) {
        proxyUrl = `/api/media-proxy?url=${encodeURIComponent(orig)}${refParam}`;
      }
      if (proxyUrl) {
        img.dataset.v2ProxyTried = String(useRef ? 1 : 2);
        viaDiag.track('media', isRel ? 'rel_thumb_proxy_retry' : 'cover_proxy_retry', { level: 'warn', url: orig });
        img.src = proxyUrl;
        return;
      }
    }
    // Step 3: direct Chromium fetch with standard referrer policy (bypasses Node TLS blocks on strict CDNs)
    img.dataset.v2ProxyTried = '3';
    img.referrerPolicy = 'no-referrer-when-downgrade';
    img.src = orig;
    return;
  }
  if (isRel) {
    viaDiag.track('media', 'rel_thumb_failed', { level: 'error', url: orig });
    const wrap = img.closest('.v2-ql-rel-thumb');
    img.remove();
    if (wrap) wrap.classList.add('is-ph');
  }
}, true);

// Telegram Desktop hover-popup pattern on wide screens (>= 1040px)
(() => {
  let closeTimer = null;
  const scheduleClose = () => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (pickerState.mode === 'hover') {
        appState.emojiTrayOpen = false;
        pickerState.mode = 'closed';
        renderEmojiPickerPanel();
      }
    }, 240);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || !isWideDesktop()) return;
    const onBtn = e.target?.closest?.('[data-v2-action="toggle-emoji"]');
    const onPop = e.target?.closest?.('#v2-emoji-picker.is-hover-popup');
    if (onBtn || onPop) {
      clearTimeout(closeTimer);
      if (onBtn && !appState.emojiTrayOpen) {
        appState.emojiTrayOpen = true;
        pickerState.mode = 'hover';
        renderEmojiPickerPanel();
        if (pickerState.tab === 'gif') {
          pickerState.gifScope = defaultGifScope();
          fetchPickerGifs('', pickerState.gifScope);
        }
      }
    }
  });
  document.addEventListener('pointerout', (e) => {
    if (pickerState.mode !== 'hover') return;
    const leaving = e.target?.closest?.('[data-v2-action="toggle-emoji"], #v2-emoji-picker.is-hover-popup');
    if (!leaving) return;
    const to = e.relatedTarget;
    if (to && (to.closest?.('[data-v2-action="toggle-emoji"]') || to.closest?.('#v2-emoji-picker.is-hover-popup'))) return;
    scheduleClose();
  });
})();

// Touch long-press (~640ms) opens context menu ONLY once the feed has settled from scroll/inertia
(() => {
  let lpTimer = null, sx = 0, sy = 0, lpFired = false, lastFeedScrollAt = 0;
  const cancel = () => { clearTimeout(lpTimer); lpTimer = null; };
  document.addEventListener('scroll', (e) => {
    const tgt = e.target;
    if (tgt === document || tgt?.id === 'v2-stream' || tgt?.closest?.('#v2-stream')) {
      lastFeedScrollAt = performance.now();
      cancel();
    }
  }, { capture: true, passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    // If the user just tapped to stop momentum scrolling, wait until the feed has been stationary (>= 480ms)
    if (performance.now() - lastFeedScrollAt < 480) {
      cancel();
      return;
    }
    const target = e.target?.closest?.('[data-v2-ctx-msg], [data-v2-msg-id]');
    const msgId = target?.dataset?.v2CtxMsg || target?.dataset?.v2MsgId;
    if (!msgId) { cancel(); return; }
    sx = e.clientX; sy = e.clientY;
    lpFired = false;
    cancel();
    lpTimer = setTimeout(() => {
      lpTimer = null;
      if (performance.now() - lastFeedScrollAt < 480) return;
      lpFired = true;
      navigator.vibrate?.(12);
      openContextMenu(msgId, sx, sy);
    }, 640);
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!lpTimer) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 6) {
      cancel();
    }
  }, { passive: true });
  document.addEventListener('pointerup', () => { cancel(); lpFired = false; }, { passive: true });
  document.addEventListener('pointercancel', () => { cancel(); lpFired = false; }, { passive: true });
})();

// Shared Harmonic Spring & Asymptotic Rubber-Band Physics Engine (cards, carousels, QuickLook & feed overscroll)
(() => {
  const activeSprings = new WeakMap();
  const reducedMotion = () => {
    try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
  };
  window.viaRubberBand = (delta, maxStretch = 62, resistance = 115) => {
    const d = Number(delta) || 0;
    if (!d) return 0;
    const sign = d >= 0 ? 1 : -1;
    const a = Math.abs(d);
    return sign * maxStretch * (1 - 1 / (1 + a / resistance));
  };
  window.viaCancelSpring = (el) => {
    if (!el) return;
    const st = activeSprings.get(el);
    if (st?.raf) cancelAnimationFrame(st.raf);
    activeSprings.delete(el);
  };
  window.viaSpringToZero = (el, startX = 0, startY = 0, vx0 = 0, vy0 = 0, opts = {}) => {
    if (!el) return;
    window.viaCancelSpring(el);
    if (reducedMotion() || (Math.abs(startX) < 0.5 && Math.abs(startY) < 0.5 && Math.abs(vx0) < 12 && Math.abs(vy0) < 12)) {
      el.style.transition = '';
      el.style.transform = '';
      return;
    }
    // Apple iOS / SwiftUI interactive spring (k=320, d=28 -> zeta ~ 0.78: 1 soft ~4% organic bounce, settles in ~340ms)
    // with a gentle force/displacement limiter so fast flicks feel alive and never violent
    const maxX = Number(opts.maxX) || 46;
    const maxY = Number(opts.maxY) || 56;
    const maxV = Number(opts.maxV) || 380;
    let x = Math.max(-maxX, Math.min(maxX, startX));
    let y = Math.max(-maxY, Math.min(maxY, startY));
    let vx = (Math.sign(vx0) === Math.sign(x) && Math.abs(x) > 4)
      ? Math.max(-140, Math.min(140, vx0 * 0.35))
      : Math.max(-maxV, Math.min(maxV, vx0));
    let vy = (Math.sign(vy0) === Math.sign(y) && Math.abs(y) > 4)
      ? Math.max(-140, Math.min(140, vy0 * 0.35))
      : Math.max(-maxV, Math.min(maxV, vy0));
    const k = Number(opts.k) || 320;
    const d = Number(opts.d) || 28;
    let lastTs = performance.now();
    el.style.transition = 'none';
    const state = { raf: 0 };
    activeSprings.set(el, state);
    const tick = (now) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      vx += (-k * x - d * vx) * dt;
      vy += (-k * y - d * vy) * dt;
      x += vx * dt;
      y += vy * dt;
      if (Math.abs(x) < 0.6 && Math.abs(y) < 0.6 && Math.abs(vx) < 14 && Math.abs(vy) < 14) {
        el.style.transform = '';
        el.style.transition = '';
        activeSprings.delete(el);
        return;
      }
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      state.raf = requestAnimationFrame(tick);
    };
    state.raf = requestAnimationFrame(tick);
  };
})();

// In-place card carousel step (shared by arrows, peek click, touch swipe, mouse drag, and trackpad 2-finger swipe — zero scroll jump)
function stepCardSlide(mediaBox, msgId, delta, forceHint = 28) {
  const targetId = String(msgId || mediaBox?.dataset?.v2CarouselMsg || '');
  const m = Object.values(appState.messages).flat().find(x => String(x?.id) === targetId);
  let slides = Array.isArray(m?.link?.slides) ? m.link.slides : [];
  if (slides.length <= 1 && m?.link?.url && window.ViaCoreApi?.getCachedLinkPreview) {
    const cached = window.ViaCoreApi.getCachedLinkPreview(m.link.url);
    if (Array.isArray(cached?.slides) && cached.slides.length > 1) {
      m.link.slides = cached.slides;
      slides = cached.slides;
    }
  }
  if (slides.length <= 1 || !mediaBox) return false;
  const len = slides.length;
  const curIdx = Math.max(0, Math.min(len - 1, Number(m._slideIdx || 0)));
  const dir = Number(delta) >= 0 ? 1 : -1;
  const nextIdx = Math.max(0, Math.min(len - 1, curIdx + Number(delta)));
  const track = mediaBox.querySelector('.v2-card-media-track');
  if (nextIdx === curIdx) {
    // Organic iOS-style force-limited edge bounce + light haptic
    if (track) {
      const pull = -dir * Math.min(34, Math.max(16, forceHint * 0.75));
      window.viaSpringToZero?.(track, pull, 0, 0, 0, { maxX: 34 });
    }
    if (typeof triggerHaptic === 'function') triggerHaptic(6);
    return false;
  }
  m._slideIdx = nextIdx;
  const slide = slides[nextIdx];
  if (!slide) return false;
  if (typeof triggerHaptic === 'function') triggerHaptic(12);
  if (typeof feedVideoPlayer?.stop === 'function') feedVideoPlayer.stop();
  mediaBox.querySelectorAll('.v2-hover-video:not(.is-pip-detached)').forEach(el => el.remove());
  mediaBox.classList.remove('is-playing', 'is-paused', 'has-menu-open');
  mediaBox.classList.toggle('has-prev', nextIdx > 0);
  mediaBox.classList.toggle('has-next', nextIdx < len - 1);
  if (track) {
    track.style.transition = '';
    track.style.transform = '';
    track.classList.remove('is-slide-next', 'is-slide-prev');
    void track.offsetWidth;
    track.classList.add(dir > 0 ? 'is-slide-next' : 'is-slide-prev');
  }
  const imgSrcFor = (s) => (s ? (s.kind === 'video' ? (s.poster || m.link.image || '') : (s.poster || s.src || m.link.image || '')) : '');
  const nextImgSrc = imgSrcFor(slide);
  const lowImg = mediaBox.querySelector('.v2-link-cover.is-lowres');
  const hiImg = mediaBox.querySelector('.v2-link-cover.is-hires');
  if (lowImg && hiImg) {
    lowImg.src = slide.lowResPoster || nextImgSrc;
    hiImg.src = nextImgSrc;
    hiImg.classList.add('is-loaded');
  } else {
    const img = mediaBox.querySelector('.v2-link-cover');
    if (img) img.src = nextImgSrc;
  }
  const leftBtn = mediaBox.querySelector('.v2-link-peek-btn.is-left');
  const leftImg = leftBtn?.querySelector('img');
  if (leftBtn && leftImg) {
    const srcL = nextIdx > 0 ? imgSrcFor(slides[nextIdx - 1]) : '';
    leftBtn.hidden = !srcL;
    if (srcL) leftImg.src = srcL;
  }
  const rightBtn = mediaBox.querySelector('.v2-link-peek-btn.is-right');
  const rightImg = rightBtn?.querySelector('img');
  if (rightBtn && rightImg) {
    const srcR = nextIdx < len - 1 ? imgSrcFor(slides[nextIdx + 1]) : '';
    rightBtn.hidden = !srcR;
    if (srcR) rightImg.src = srcR;
  }
  const counter = mediaBox.querySelector('.v2-card-counter');
  if (counter) {
    counter.textContent = `${nextIdx + 1} / ${len}`;
    counter.classList.remove('is-bumping');
    void counter.offsetWidth;
    counter.classList.add('is-bumping');
  }
  const isVid = slide.kind === 'video';
  mediaBox.classList.toggle('has-video', isVid);
  if (isVid && slide.src) {
    mediaBox.dataset.v2HoverVideo = slide.src;
    if (appState.feedAutoplay) feedVideoPlayer.playInBox(mediaBox, slide.src, 0, { force: true });
  } else {
    delete mediaBox.dataset.v2HoverVideo;
  }
  const playPill = mediaBox.querySelector('.v2-play-pill');
  if (playPill) playPill.style.display = isVid ? '' : 'none';
  const playerBar = mediaBox.querySelector('.v2-feed-player-bar');
  if (playerBar) playerBar.style.display = isVid ? '' : 'none';
  return true;
}

// Feed card carousel & multimedia pull/bounce physics (touch + mouse drag + Mac 2-finger trackpad wheel + stream overscroll)
let suppressCardClickUntil = 0;
(() => {
  const rb = (d, max = 60, c = 110) => (window.viaRubberBand ? window.viaRubberBand(d, max, c) : d * 0.3);
  const getTrackDragOffset = (box, dx) => {
    const atEdge = (dx > 0 && !box.classList.contains('has-prev')) || (dx < 0 && !box.classList.contains('has-next'));
    return atEdge ? rb(dx, 40, 120) : rb(dx, 92, 165);
  };
  const applyLiveDrag = (box, dx) => {
    const track = box?.querySelector('.v2-card-media-track');
    if (!track) return;
    window.viaCancelSpring?.(track);
    const damped = getTrackDragOffset(box, dx);
    track.style.transition = 'none';
    track.style.transform = `translate3d(${damped.toFixed(2)}px, 0, 0)`;
  };
  const springBackLiveDrag = (box, dx = 0, vx = 0) => {
    const track = box?.querySelector('.v2-card-media-track');
    if (!track) return;
    const atEdge = (dx > 0 && !box.classList.contains('has-prev')) || (dx < 0 && !box.classList.contains('has-next'));
    const startX = getTrackDragOffset(box, dx);
    window.viaSpringToZero?.(track, startX, 0, vx * 0.14, 0, { maxX: atEdge ? 40 : 92 });
  };

  let sx = 0, sy = 0, sLastX = 0, sLastT = 0, sVx = 0, activeMedia = null, touchHorizontal = false;
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const box = e.target?.closest?.('[data-v2-carousel-msg]');
    if (!box) return;
    activeMedia = box;
    touchHorizontal = false;
    sx = sLastX = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    sLastT = performance.now();
    sVx = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!activeMedia || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const now = performance.now();
    const dt = Math.max(4, now - sLastT);
    sVx = ((x - sLastX) / dt) * 1000;
    sLastX = x;
    sLastT = now;
    const dx = x - sx;
    const dy = e.touches[0].clientY - sy;
    if (!touchHorizontal && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.12) {
      touchHorizontal = true;
    }
    if (touchHorizontal) {
      e.preventDefault();
      applyLiveDrag(activeMedia, dx);
    }
  }, { passive: false });
  document.addEventListener('touchend', (e) => {
    if (!activeMedia) return;
    const box = activeMedia;
    const wasHoriz = touchHorizontal;
    activeMedia = null;
    touchHorizontal = false;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    const fastFlick = Math.abs(sVx) > 360 && Math.abs(dx) > 20;
    if (wasHoriz && (Math.abs(dx) > 38 || fastFlick) && Math.abs(dx) > Math.abs(dy) * 1.05) {
      const dir = dx < 0 ? 1 : -1;
      const canStep = (dir > 0 && box.classList.contains('has-next')) || (dir < 0 && box.classList.contains('has-prev'));
      if (canStep && stepCardSlide(box, box.dataset.v2CarouselMsg, dir)) {
        suppressCardClickUntil = performance.now() + 380;
        return;
      }
      springBackLiveDrag(box, dx, sVx);
      if (typeof triggerHaptic === 'function') triggerHaptic(6);
    } else if (wasHoriz) {
      springBackLiveDrag(box, dx, sVx);
    }
  }, { passive: true });
  document.addEventListener('touchcancel', () => {
    if (activeMedia) springBackLiveDrag(activeMedia, sLastX - sx, 0);
    activeMedia = null;
    touchHorizontal = false;
  }, { passive: true });

  // Pointer drag swipe on desktop mouse with live asymptotic rubber-band & harmonic spring release
  let dragBox = null, dx0 = 0, dy0 = 0, dLastX = 0, dLastT = 0, dVx = 0, dragPid = null, dragMoved = false;
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (e.target?.closest?.('[data-v2-card-step], [data-v2-feed-controls], button, a')) return;
    const box = e.target?.closest?.('[data-v2-carousel-msg]');
    if (!box) return;
    dragBox = box;
    dx0 = dLastX = e.clientX;
    dy0 = e.clientY;
    dLastT = performance.now();
    dVx = 0;
    dragPid = e.pointerId;
    dragMoved = false;
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!dragBox || e.pointerId !== dragPid) return;
    const now = performance.now();
    const dt = Math.max(4, now - dLastT);
    dVx = ((e.clientX - dLastX) / dt) * 1000;
    dLastX = e.clientX;
    dLastT = now;
    const dx = e.clientX - dx0;
    const dy = e.clientY - dy0;
    if (!dragMoved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      dragMoved = true;
      dragBox.classList.add('is-dragging');
    }
    if (dragMoved) applyLiveDrag(dragBox, dx);
  }, { passive: true });
  document.addEventListener('pointerup', (e) => {
    if (!dragBox || e.pointerId !== dragPid) return;
    const box = dragBox;
    const moved = dragMoved;
    dragBox = null;
    dragPid = null;
    dragMoved = false;
    box.classList.remove('is-dragging');
    const dx = e.clientX - dx0;
    const dy = e.clientY - dy0;
    const fastFlick = Math.abs(dVx) > 380 && Math.abs(dx) > 20;
    if (moved && (Math.abs(dx) > 40 || fastFlick) && Math.abs(dx) > Math.abs(dy) * 1.1) {
      suppressCardClickUntil = performance.now() + 380;
      const dir = dx < 0 ? 1 : -1;
      const canStep = (dir > 0 && box.classList.contains('has-next')) || (dir < 0 && box.classList.contains('has-prev'));
      if (!(canStep && stepCardSlide(box, box.dataset.v2CarouselMsg, dir))) {
        springBackLiveDrag(box, dx, dVx);
      }
    } else if (moved) {
      suppressCardClickUntil = performance.now() + 200;
      springBackLiveDrag(box, dx, dVx);
    }
  }, { passive: true });
  document.addEventListener('pointercancel', () => {
    if (dragBox) {
      dragBox.classList.remove('is-dragging');
      springBackLiveDrag(dragBox, dLastX - dx0, 0);
    }
    dragBox = null;
    dragPid = null;
    dragMoved = false;
  }, { passive: true });

  // Tactile elastic pull & bounce on single-media cards & standalone feed photos/GIFs
  (() => {
    let smEl = null, smX0 = 0, smY0 = 0, smLastX = 0, smLastT = 0, smVx = 0, smActive = false;
    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target?.closest?.('[data-v2-carousel-msg], [data-v2-strip-msg], [data-v2-feed-controls], button, a, input')) return;
      const card = e.target?.closest?.('.v2-card-media:not(.has-multi), .v2-gif-msg');
      if (!card) return;
      smEl = card;
      smX0 = smLastX = e.clientX;
      smY0 = e.clientY;
      smLastT = performance.now();
      smVx = 0;
      smActive = false;
    }, { passive: true });
    document.addEventListener('pointermove', (e) => {
      if (!smEl) return;
      const dx = e.clientX - smX0;
      const dy = e.clientY - smY0;
      const now = performance.now();
      const dt = Math.max(4, now - smLastT);
      smVx = ((e.clientX - smLastX) / dt) * 1000;
      smLastX = e.clientX;
      smLastT = now;
      if (!smActive) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          smActive = true;
          window.viaCancelSpring?.(smEl);
        } else if (Math.abs(dy) > 14) {
          smEl = null;
          return;
        } else {
          return;
        }
      }
      const px = rb(dx, 22, 120);
      smEl.style.transition = 'none';
      smEl.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`;
    }, { passive: true });
    const endSinglePull = (e) => {
      if (!smEl) return;
      const el = smEl;
      const was = smActive;
      smEl = null;
      smActive = false;
      if (!was) return;
      suppressCardClickUntil = performance.now() + 180;
      const dx = (e?.clientX ?? smLastX) - smX0;
      window.viaSpringToZero?.(el, rb(dx, 22, 120), 0, 0, 0, { maxX: 22 });
    };
    document.addEventListener('pointerup', endSinglePull, { passive: true });
    document.addEventListener('pointercancel', endSinglePull, { passive: true });
  })();

  const carouselPeekObs = null; // Disabled sideways peek-bounce jump that felt like a layout glitch on feed open

  window.bindCarouselWheelHandlers = (root) => {
    if (!root) return;
    // Bind vertical overscroll rubber-band on #v2-stream (capped 85ms impulse, immediate decay release)
    if (root.id === 'v2-stream' && !root.dataset.v2StreamRubberBound) {
      root.dataset.v2StreamRubberBound = '1';
      let rawOverY = 0, overY = 0, peakY = 0, lastAy = 0, startYAt = 0, releaseTimerY = null, ignoringY = false;
      const releaseWheelY = () => {
        clearTimeout(releaseTimerY);
        if (Math.abs(overY) < 0.5) { rawOverY = 0; overY = 0; peakY = 0; startYAt = 0; return; }
        const sY = overY;
        rawOverY = 0;
        overY = 0;
        peakY = 0;
        startYAt = 0;
        ignoringY = true;
        window.viaSpringToZero?.(root, 0, sY, 0, 0, { k: 720, d: 52 });
      };
      root.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) return;
        const ay = Math.abs(e.deltaY), ax = Math.abs(e.deltaX);
        if (ay < 1.5 || ax > ay) return;
        const maxTop = Math.max(0, root.scrollHeight - root.clientHeight);
        const atTop = root.scrollTop <= 1 && e.deltaY < 0;
        const atBot = root.scrollTop >= maxTop - 2 && e.deltaY > 0;
        if (atTop || atBot || Math.abs(overY) > 0.5) {
          e.preventDefault();
          if (ignoringY) {
            if (ay > lastAy * 1.55 && ay > 10) {
              ignoringY = false;
            } else {
              lastAy = ay;
              clearTimeout(releaseTimerY);
              releaseTimerY = setTimeout(() => { ignoringY = false; lastAy = 0; }, 140);
              return;
            }
          }
          lastAy = ay;
          if ((overY > 0 && e.deltaY > 0 && !atTop) || (overY < 0 && e.deltaY < 0 && !atBot)) {
            releaseWheelY();
            return;
          }
          const now = performance.now();
          if (!startYAt) startYAt = now;
          if ((peakY > 4 && ay < peakY * 0.65 && Math.abs(overY) > 4) || (now - startYAt >= 85 && Math.abs(overY) > 4)) {
            releaseWheelY();
            return;
          }
          window.viaCancelSpring?.(root);
          peakY = Math.max(peakY, ay);
          rawOverY -= e.deltaY * 0.72;
          overY = rb(rawOverY, 38, 115);
          root.style.transition = 'none';
          root.style.transform = `translate3d(0, ${overY.toFixed(2)}px, 0)`;
          clearTimeout(releaseTimerY);
          releaseTimerY = setTimeout(releaseWheelY, 28);
        }
      }, { passive: false });

      let tsY0 = 0, tsX0 = 0, tsOverY = 0, tsPullingY = false;
      root.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        window.viaCancelSpring?.(root);
        tsY0 = e.touches[0].clientY;
        tsX0 = e.touches[0].clientX;
        tsOverY = 0;
        tsPullingY = false;
      }, { passive: true });
      root.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - tsY0;
        const dx = e.touches[0].clientX - tsX0;
        if (Math.abs(dx) > Math.abs(dy)) return;
        const maxTop = Math.max(0, root.scrollHeight - root.clientHeight);
        const atTop = root.scrollTop <= 1 && dy > 10;
        const atBot = root.scrollTop >= maxTop - 2 && dy < -10;
        if (atTop || atBot) {
          tsPullingY = true;
          tsOverY = rb(dy, 48, 125);
          root.style.transition = 'none';
          root.style.transform = `translate3d(0, ${tsOverY.toFixed(2)}px, 0)`;
        } else if (tsPullingY) {
          tsPullingY = false;
          tsOverY = 0;
          root.style.transform = '';
        }
      }, { passive: true });
      const endStreamTouch = () => {
        if (!tsPullingY) return;
        tsPullingY = false;
        window.viaSpringToZero?.(root, 0, tsOverY, 0, 0);
        tsOverY = 0;
      };
      root.addEventListener('touchend', endStreamTouch, { passive: true });
      root.addEventListener('touchcancel', endStreamTouch, { passive: true });
    }

    // Horizontal strip multi-photo carousels: native in-range scroll + real-time boundary rubber-band on trackpad wheel, touch & mouse
    for (const sbox of root.querySelectorAll('[data-v2-strip-msg]')) {
      if (carouselPeekObs && !sbox.dataset.v2PeekObserved) {
        sbox.dataset.v2PeekObserved = '1';
        carouselPeekObs.observe(sbox);
      }
      const strip = sbox.querySelector('[data-v2-card-strip]');
      if (strip && !strip.dataset.v2RubberBound) {
        strip.dataset.v2RubberBound = '1';
        let springRaf = 0;
        const cancelSpring = () => {
          if (springRaf) {
            cancelAnimationFrame(springRaf);
            springRaf = 0;
          }
          window.viaCancelSpring?.(strip);
          strip.style.scrollSnapType = '';
        };
        const getSlideStops = () => {
          const imgs = Array.from(strip.querySelectorAll('.v2-strip-img'));
          const maxL = Math.max(0, strip.scrollWidth - strip.clientWidth);
          const stops = [0];
          for (const im of imgs) {
            const x = Math.max(0, Math.min(maxL, im.offsetLeft));
            if (x - stops[stops.length - 1] > 18) stops.push(x);
          }
          if (maxL - stops[stops.length - 1] > 18) stops.push(maxL);
          return { stops, maxL };
        };
        const animateStripSpring = (targetLeft, initVel = 0) => {
          cancelSpring();
          const { maxL } = getSlideStops();
          const target = Math.max(0, Math.min(maxL, targetLeft));
          let pos = strip.scrollLeft;
          let vel = Math.max(-720, Math.min(720, initVel));
          const k = 320;
          const d = 28;
          let lastTs = performance.now();
          strip.style.scrollSnapType = 'none';
          strip.style.transition = 'none';
          const tick = (now) => {
            const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
            lastTs = now;
            const acc = -k * (pos - target) - d * vel;
            vel += acc * dt;
            pos += vel * dt;
            if (pos < 0) {
              strip.scrollLeft = 0;
              strip.style.transform = `translate3d(${Math.min(38, -pos * 0.44).toFixed(2)}px, 0, 0)`;
            } else if (pos > maxL) {
              strip.scrollLeft = maxL;
              strip.style.transform = `translate3d(${Math.max(-38, (maxL - pos) * 0.44).toFixed(2)}px, 0, 0)`;
            } else {
              strip.scrollLeft = pos;
              strip.style.transform = '';
            }
            if (Math.abs(pos - target) < 0.6 && Math.abs(vel) < 14) {
              strip.scrollLeft = target;
              strip.style.transform = '';
              strip.style.scrollSnapType = '';
              springRaf = 0;
              return;
            }
            springRaf = requestAnimationFrame(tick);
          };
          springRaf = requestAnimationFrame(tick);
        };
        strip._viaSpringStep = (dir) => {
          const { stops, maxL } = getSlideStops();
          const cur = strip.scrollLeft;
          let target = cur;
          if (dir > 0) {
            target = stops.find(x => x > cur + 16) ?? maxL;
          } else {
            for (let i = stops.length - 1; i >= 0; i--) {
              if (stops[i] < cur - 16) { target = stops[i]; break; }
            }
          }
          if (Math.abs(target - cur) < 4) {
            animateStripSpring(cur, dir * 320);
            if (typeof triggerHaptic === 'function') triggerHaptic(6);
          } else {
            animateStripSpring(target, dir * 240);
            if (typeof triggerHaptic === 'function') triggerHaptic(10);
          }
        };

        // Mac trackpad 2-finger wheel: native scroll in-range + crisp capped-85ms rubber-band snap at edges
        let wRawOver = 0, wOver = 0, wPeak = 0, wLastAx = 0, wStartAt = 0, wRelTimer = null, wIgnoring = false;
        const releaseStripWheel = () => {
          clearTimeout(wRelTimer);
          if (Math.abs(wOver) < 0.5) { wRawOver = 0; wOver = 0; wPeak = 0; wStartAt = 0; return; }
          const sx0 = wOver;
          wRawOver = 0;
          wOver = 0;
          wPeak = 0;
          wStartAt = 0;
          wIgnoring = true;
          window.viaSpringToZero?.(strip, sx0, 0, 0, 0, { k: 320, d: 28, maxX: 40 });
        };
        strip.addEventListener('wheel', (e) => {
          if (e.ctrlKey || e.metaKey) return;
          const ax = Math.abs(e.deltaX), ay = Math.abs(e.deltaY);
          if (ax < 1.5 || ax <= ay * 1.05) return;
          const { maxL } = getSlideStops();
          const atStart = strip.scrollLeft <= 1 && e.deltaX < 0;
          const atEnd = strip.scrollLeft >= maxL - 2 && e.deltaX > 0;
          if (atStart || atEnd || Math.abs(wOver) > 0.5) {
            e.preventDefault();
            if (wIgnoring) {
              if (ax > wLastAx * 1.55 && ax > 10) {
                wIgnoring = false;
              } else {
                wLastAx = ax;
                clearTimeout(wRelTimer);
                wRelTimer = setTimeout(() => { wIgnoring = false; wLastAx = 0; }, 140);
                return;
              }
            }
            wLastAx = ax;
            const now = performance.now();
            if (!wStartAt) wStartAt = now;
            if ((wPeak > 4 && ax < wPeak * 0.65 && Math.abs(wOver) > 4) || (now - wStartAt >= 85 && Math.abs(wOver) > 4)) {
              releaseStripWheel();
              return;
            }
            cancelSpring();
            wPeak = Math.max(wPeak, ax);
            wRawOver -= e.deltaX * 0.85;
            wOver = rb(wRawOver, 38, 118);
            strip.style.transition = 'none';
            strip.style.transform = `translate3d(${wOver.toFixed(2)}px, 0, 0)`;
            clearTimeout(wRelTimer);
            wRelTimer = setTimeout(releaseStripWheel, 28);
          }
        }, { passive: false });

        // Touch swipe (Android & iOS): full interactive 1:1 drag + organic iOS spring settle & edge rubber-band
        let tX0 = 0, tY0 = 0, tLeft0 = 0, tStartIdx = 0, tLastX = 0, tLastT = 0, tVel = 0, tOver = 0, tAxis = '';
        strip.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1) return;
          cancelSpring();
          tX0 = tLastX = e.touches[0].clientX;
          tY0 = e.touches[0].clientY;
          tLeft0 = strip.scrollLeft;
          const { stops } = getSlideStops();
          tStartIdx = 0;
          for (let i = 0; i < stops.length; i++) {
            if (Math.abs(stops[i] - tLeft0) < Math.abs(stops[tStartIdx] - tLeft0)) tStartIdx = i;
          }
          tLastT = performance.now();
          tVel = 0;
          tOver = 0;
          tAxis = '';
        }, { passive: true });
        strip.addEventListener('touchmove', (e) => {
          if (e.touches.length !== 1) return;
          const x = e.touches[0].clientX;
          const y = e.touches[0].clientY;
          const dx = x - tX0;
          const dy = y - tY0;
          if (!tAxis) {
            if (Math.abs(dx) > 7 && Math.abs(dx) >= Math.abs(dy) * 1.05) {
              tAxis = 'x';
              strip.style.scrollSnapType = 'none';
            } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
              tAxis = 'y';
              return;
            } else {
              return;
            }
          }
          if (tAxis !== 'x') return;
          e.preventDefault();
          const now = performance.now();
          const dt = Math.max(4, now - tLastT);
          tVel = ((tLastX - x) / dt) * 1000;
          tLastX = x;
          tLastT = now;
          const { maxL } = getSlideStops();
          const raw = tLeft0 - dx;
          if (raw < 0) {
            strip.scrollLeft = 0;
            tOver = rb(-raw, 40, 120);
            strip.style.transition = 'none';
            strip.style.transform = `translate3d(${tOver.toFixed(2)}px, 0, 0)`;
          } else if (raw > maxL) {
            strip.scrollLeft = maxL;
            tOver = rb(maxL - raw, 40, 120);
            strip.style.transition = 'none';
            strip.style.transform = `translate3d(${tOver.toFixed(2)}px, 0, 0)`;
          } else {
            tOver = 0;
            strip.style.transform = '';
            strip.scrollLeft = raw;
          }
        }, { passive: false });
        const releaseTouchRubber = () => {
          const wasX = tAxis === 'x';
          tAxis = '';
          if (!wasX) return;
          suppressCardClickUntil = performance.now() + 260;
          if (Math.abs(tOver) > 0.5) {
            const ox = tOver;
            tOver = 0;
            window.viaSpringToZero?.(strip, ox, 0, -tVel * 0.14, 0, { k: 320, d: 28, maxX: 40 });
            if (typeof triggerHaptic === 'function') triggerHaptic(6);
            return;
          }
          const { stops } = getSlideStops();
          const projected = strip.scrollLeft + Math.max(-220, Math.min(220, tVel * 0.11));
          let bestIdx = tStartIdx;
          for (let i = Math.max(0, tStartIdx - 1); i <= Math.min(stops.length - 1, tStartIdx + 1); i++) {
            if (Math.abs(stops[i] - projected) < Math.abs(stops[bestIdx] - projected)) bestIdx = i;
          }
          animateStripSpring(stops[bestIdx], Math.max(-520, Math.min(520, tVel * 0.35)));
          if (bestIdx !== tStartIdx && typeof triggerHaptic === 'function') triggerHaptic(8);
        };
        strip.addEventListener('touchend', releaseTouchRubber, { passive: true });
        strip.addEventListener('touchcancel', releaseTouchRubber, { passive: true });

        // Desktop mouse drag-to-swipe with force-limited rubber-band & 1-step max per drag
        let mDown = false, mX0 = 0, mLeft0 = 0, mStartIdx = 0, mLastX = 0, mLastT = 0, mVel = 0, mMoved = false;
        strip.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'touch' || e.button !== 0) return;
          cancelSpring();
          mDown = true;
          mMoved = false;
          mX0 = mLastX = e.clientX;
          mLeft0 = strip.scrollLeft;
          const { stops } = getSlideStops();
          mStartIdx = 0;
          for (let i = 0; i < stops.length; i++) {
            if (Math.abs(stops[i] - mLeft0) < Math.abs(stops[mStartIdx] - mLeft0)) mStartIdx = i;
          }
          mLastT = performance.now();
          mVel = 0;
        }, { passive: true });
        strip.addEventListener('pointermove', (e) => {
          if (!mDown) return;
          const x = e.clientX;
          const now = performance.now();
          const dt = Math.max(4, now - mLastT);
          mVel = ((mLastX - x) / dt) * 1000;
          mLastX = x;
          mLastT = now;
          const dx = x - mX0;
          if (!mMoved && Math.abs(dx) > 6) {
            mMoved = true;
            sbox.classList.add('is-dragging');
          }
          if (mMoved) {
            const { maxL } = getSlideStops();
            const raw = mLeft0 - dx;
            if (raw < 0) {
              strip.scrollLeft = 0;
              strip.style.transform = `translate3d(${rb(-raw, 26, 130).toFixed(2)}px, 0, 0)`;
            } else if (raw > maxL) {
              strip.scrollLeft = maxL;
              strip.style.transform = `translate3d(${rb(maxL - raw, 26, 130).toFixed(2)}px, 0, 0)`;
            } else {
              strip.style.transform = '';
              strip.scrollLeft = raw;
            }
          }
        }, { passive: true });
        const endMouseDrag = () => {
          if (!mDown) return;
          mDown = false;
          sbox.classList.remove('is-dragging');
          if (mMoved) {
            suppressCardClickUntil = performance.now() + 260;
            mMoved = false;
            const { stops } = getSlideStops();
            const projected = strip.scrollLeft + Math.max(-220, Math.min(220, mVel * 0.1));
            let bestIdx = mStartIdx;
            for (let i = Math.max(0, mStartIdx - 1); i <= Math.min(stops.length - 1, mStartIdx + 1); i++) {
              if (Math.abs(stops[i] - projected) < Math.abs(stops[bestIdx] - projected)) bestIdx = i;
            }
            animateStripSpring(stops[bestIdx], Math.max(-520, Math.min(520, mVel * 0.35)));
          }
        };
        strip.addEventListener('pointerup', endMouseDrag, { passive: true });
        strip.addEventListener('pointercancel', endMouseDrag, { passive: true });
        strip.addEventListener('pointerleave', endMouseDrag, { passive: true });
      }
    }

    // Single-frame peek carousels: live trackpad pull, soft edge bounce & strict 1-step-per-gesture inertia lock
    for (const box of root.querySelectorAll('[data-v2-carousel-msg]')) {
      if (carouselPeekObs && !box.dataset.v2PeekObserved) {
        box.dataset.v2PeekObserved = '1';
        carouselPeekObs.observe(box);
      }
      if (box.dataset.v2WheelBound) continue;
      box.dataset.v2WheelBound = '1';
      let cAcc = 0, cLastAt = 0, cLastAx = 0, cPeak = 0, cStartAt = 0, cStepped = false, cSteppedAt = 0, cRelTimer = null;
      const releaseTrackWheel = () => {
        clearTimeout(cRelTimer);
        if (cStepped || Math.abs(cAcc) < 1) { cAcc = 0; cPeak = 0; cStartAt = 0; return; }
        springBackLiveDrag(box, -cAcc * 0.85, 0);
        cAcc = 0;
        cPeak = 0;
        cStartAt = 0;
      };
      box.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) return;
        const ax = Math.abs(e.deltaX), ay = Math.abs(e.deltaY);
        if (ax < 2 || ax <= ay * 1.1) return;
        e.preventDefault();
        const now = performance.now();
        if (now - cLastAt > 160) {
          cAcc = 0;
          cPeak = 0;
          cStartAt = 0;
          cStepped = false;
        }
        // Strictly ignore inertia tail after stepping 1 slide (never advance 2 slides in 1 gesture)
        if (cStepped) {
          const freshPush = ax > cLastAx * 1.9 && ax > 18 && (now - cSteppedAt) > 280;
          if (!freshPush) {
            cLastAt = now;
            cLastAx = ax;
            return;
          }
          cStepped = false;
          cAcc = 0;
          cPeak = 0;
          cStartAt = now;
        }
        cLastAt = now;
        cLastAx = ax;
        if (!cStartAt) cStartAt = now;
        cPeak = Math.max(cPeak, ax);
        cAcc += e.deltaX;
        const dir = cAcc > 0 ? 1 : -1;
        const canStep = (dir > 0 && box.classList.contains('has-next')) || (dir < 0 && box.classList.contains('has-prev'));
        if (!canStep) {
          if ((cPeak > 4 && ax < cPeak * 0.65 && Math.abs(cAcc) > 6) || (now - cStartAt >= 85 && Math.abs(cAcc) > 6)) {
            cStepped = true;
            cSteppedAt = now;
            releaseTrackWheel();
            return;
          }
          applyLiveDrag(box, -cAcc * 0.75);
          clearTimeout(cRelTimer);
          cRelTimer = setTimeout(() => { cStepped = true; cSteppedAt = performance.now(); releaseTrackWheel(); }, 36);
          return;
        }
        applyLiveDrag(box, -cAcc * 0.9);
        clearTimeout(cRelTimer);
        if (Math.abs(cAcc) >= 48) {
          cAcc = 0;
          cPeak = 0;
          cStartAt = 0;
          cStepped = true;
          cSteppedAt = now;
          if (stepCardSlide(box, box.dataset.v2CarouselMsg, dir)) {
            suppressCardClickUntil = now + 380;
          }
        } else {
          cRelTimer = setTimeout(releaseTrackWheel, 55);
        }
      }, { passive: false });
    }
  };
})();

function buildReactionStackHtml(m) {
  const rxEntries = Object.entries(m?.reactions || {}).filter(([, c]) => c > 0);
  if (!rxEntries.length) return '';
  const top3 = rxEntries.slice(0, 3);
  const totalRx = rxEntries.reduce((acc, [, c]) => acc + c, 0);
  return `
    <div class="v2-rx-stack-wrap">
      <button type="button" class="v2-rx-stack-pill" data-v2-open-rx-modal="${esc(m.id)}" aria-label="${totalRx} reacciones">
        <span class="v2-rx-icons">${top3.map(([em]) => `<span class="v2-rx-ico">${em}</span>`).join('')}</span>
        ${totalRx > 1 || rxEntries.length > 3 ? `<span class="v2-rx-total">${totalRx}</span>` : ''}
      </button>
      <div class="v2-rx-hover-pop" role="group" aria-label="Todas las reacciones">
        ${rxEntries.map(([em, c]) => `<button type="button" class="v2-rx-chip" data-v2-react="${esc(em)}" data-v2-react-msg="${esc(m.id)}">${em}${c > 1 ? ` ${c}` : ''}</button>`).join('')}
      </div>
    </div>`;
}

function patchMessageReactionsInPlace(msg) {
  const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(msg.id) : String(msg.id).replace(/"/g, '\\"');
  const row = document.querySelector(`.v2-msg-row[data-v2-msg-id="${safeId}"]`);
  if (!row) return false;
  const rxEntries = Object.entries(msg.reactions || {}).filter(([, c]) => c > 0);
  row.classList.toggle('has-rx', rxEntries.length > 0);
  const footer = row.querySelector('.v2-msg-footer, .v2-pin-meta-row');
  if (!footer) return false;
  footer.querySelector('.v2-rx-stack-wrap')?.remove();
  const rxHtml = buildReactionStackHtml(msg);
  if (rxHtml) footer.insertAdjacentHTML('afterbegin', rxHtml);
  return true;
}

function spawnViaSparks(anchorEl, opts = {}) {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  } catch {}
  const rect = anchorEl?.getBoundingClientRect?.();
  if (!rect || (!rect.width && !rect.height)) return;
  const count = Math.min(12, Math.max(4, Number(opts.count || 7)));
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = ['#D5FF5F', '#B8F230', '#FFFFFF', '#D5FF5F'];
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'v2-spark-particle';
    dot.style.left = `${cx}px`;
    dot.style.top = `${cy}px`;
    dot.style.background = colors[i % colors.length];
    const size = 4 + (i % 3) * 2;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.45 - 0.22);
    const dist = (opts.spread || 38) + Math.random() * 24;
    dot.style.setProperty('--sx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    dot.style.setProperty('--sy', `${(Math.sin(angle) * dist - 14).toFixed(1)}px`);
    document.body.append(dot);
    setTimeout(() => dot.remove(), 560);
  }
}

function pulseSendLaunch(btnEl) {
  const btn = btnEl || document.getElementById('v2-send-hybrid-btn');
  if (!btn) return;
  btn.classList.remove('is-launching');
  void btn.offsetWidth;
  btn.classList.add('is-launching');
  spawnViaSparks(btn, { count: 6, spread: 28 });
  if (typeof triggerHaptic === 'function') triggerHaptic(10);
  setTimeout(() => btn.classList.remove('is-launching'), 420);
}

function triggerReaction(msgId, emoji, anchorEl) {
  const all = Object.values(appState.messages).flat();
  const msg = all.find(m => m.id === msgId);
  if (!msg) return;
  msg.reactions = msg.reactions || {};
  msg.reactionUsers = msg.reactionUsers || {};
  const me = appState.user.name || 'Vos';

  // Ensure any seeded reactions without explicit authors belong to the remote peer (not me)
  const peerName = appState.peers.find(p => p.id === appState.activePeerId)?.name || 'Contacto';
  for (const [em, cnt] of Object.entries(msg.reactions)) {
    if (cnt > 0 && (!Array.isArray(msg.reactionUsers[em]) || !msg.reactionUsers[em].length)) {
      msg.reactionUsers[em] = [peerName];
    }
  }

  // Enforce 1 reaction per user per message: clicking the same emoji removes it; clicking another replaces it
  let prevEmoji = null;
  for (const [em, users] of Object.entries(msg.reactionUsers)) {
    if (Array.isArray(users) && users.includes(me)) {
      prevEmoji = em;
      msg.reactionUsers[em] = users.filter(u => u !== me);
      msg.reactions[em] = msg.reactionUsers[em].length;
    }
  }

  if (prevEmoji !== emoji) {
    const list = Array.isArray(msg.reactionUsers[emoji]) ? [...msg.reactionUsers[emoji]] : [];
    list.push(me);
    msg.reactionUsers[emoji] = list;
    msg.reactions[emoji] = list.length;
  }
  if (anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const p = document.createElement('span');
      p.className = 'v2-burst-particle';
      p.textContent = emoji;
      p.style.left = `${rect.left + rect.width / 2}px`;
      p.style.top = `${rect.top + rect.height / 2}px`;
      const angle = (Math.PI * 2 * i) / 6 + (Math.random() * 0.4 - 0.2);
      const dist = 32 + Math.random() * 26;
      p.style.setProperty('--bx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--by', `${Math.sin(angle) * dist - 18}px`);
      document.body.append(p);
      setTimeout(() => p.remove(), 650);
    }
    if (prevEmoji !== emoji) {
      spawnViaSparks(anchorEl, { count: 7, spread: 34 });
      if (typeof triggerHaptic === 'function') triggerHaptic(14);
    }
  }
  if (!patchMessageReactionsInPlace(msg)) {
    renderMessages({ preserveScroll: true });
  }
}

document.addEventListener('dblclick', (e) => {
  const ytCardMedia = e.target?.closest?.('.v2-card-media[data-v2-hover-embed]');
  if (ytCardMedia) {
    const readBtn = ytCardMedia.closest('[data-v2-read-link]');
    if (readBtn) {
      e.preventDefault();
      e.stopPropagation();
      openLinkReader(readBtn.dataset.v2ReadLink, readBtn.dataset.v2ReadUrl || '', 0, ytCardMedia.getBoundingClientRect(), ytCardMedia);
      document.getElementById('v2-reader-dialog')?.classList.add('is-fullscreen');
      return;
    }
  }
  const bub = e.target?.closest?.('[data-v2-dblreact]');
  if (!bub || e.target.closest('button, a, video, .v2-single-card, .v2-card-media')) return;
  triggerReaction(bub.dataset.v2Dblreact, '❤️', bub);
});

// Mobile touch double-tap to quick-react (❤️) with fluor-lime burst + haptic
(() => {
  let lastTapAt = 0;
  let lastTapId = '';
  document.addEventListener('touchend', (e) => {
    if (e.changedTouches.length !== 1) return;
    const bub = e.target?.closest?.('[data-v2-dblreact]');
    if (!bub || e.target.closest('button, a, video, input, textarea, .v2-single-card, .v2-card-media')) return;
    const id = bub.dataset.v2Dblreact || '';
    const now = performance.now();
    if (id && id === lastTapId && now - lastTapAt < 300) {
      lastTapAt = 0;
      lastTapId = '';
      triggerReaction(id, '❤️', bub);
    } else {
      lastTapAt = now;
      lastTapId = id;
    }
  }, { passive: true });
})();

// Kinetic send launch spark on message submit
document.addEventListener('submit', (e) => {
  if (e.target?.closest?.('.v2-composer, #v2-msg-form')) {
    pulseSendLaunch(e.target.querySelector('#v2-send-hybrid-btn, .v2-send-btn'));
  }
}, true);

function renderCommandResults(query = '') {
  const list = document.querySelector('#v2-cmd-results');
  if (!list) return;
  const q = query.trim().toLowerCase();
  const items = [
    ...appState.peers.map(p => ({ label: p.name, hint: p.subtitle, peerId: p.id })),
    { label: 'Ir a Resumen', hint: 'Panel principal', tab: 'overview' },
    { label: 'Enviar archivo', hint: 'Transferencia directa', tab: 'send' },
    { label: 'Ver equipos cerca', hint: 'Descubrimiento local', tab: 'nearby' },
  ].filter(i => !q || i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q));

  list.innerHTML = items.map(i => `
    <button type="button" class="v2-cmd-item" ${i.peerId ? `data-v2-jump-peer="${esc(i.peerId)}"` : `data-v2-tab-jump="${esc(i.tab)}"`}>
      <strong>${esc(i.label)}</strong>
      <small style="color:var(--v2-ink-muted)">${esc(i.hint)}</small>
    </button>
  `).join('');
}

let liveStateInFlight = null;
// An invite link (/@nick → /v2/?add=nick) remembers who to talk to until there is an account here: then the person is
// added from the directory and their chat opens.
(() => {
  try {
    const add = new URLSearchParams(location.search).get('add');
    const nick = String(add || '').toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 32);
    if (nick) {
      sessionStorage.setItem('via_pending_add', nick);
      const u = new URL(location.href); u.searchParams.delete('add'); history.replaceState(null, '', u.toString());
    }
  } catch {}
})();
let pendingInviteRunning = false;
async function runPendingInviteAdd() {
  let nick = '';
  try { nick = sessionStorage.getItem('via_pending_add') || ''; } catch {}
  if (!nick || pendingInviteRunning || !window.ViaCoreApi?.callCoreAction) return;
  pendingInviteRunning = true;
  try {
    try { sessionStorage.removeItem('via_pending_add'); } catch {}
    const r = await window.ViaCoreApi.callCoreAction('person.add', { nick });
    if (r?.unsupported || r?.own) return;
    await tryLoadLiveState();
    const conv = r?.conv || `@${nick}`;
    appState.tab = 'messages';
    appState.activePeerId = conv;
    appState.openPeerWhenReady = conv;
    await tryLoadLiveState();
    renderCurrentTab();
    showToast(`Listo: ya podés escribirle a @${nick}`);
  } catch (err) {
    showToast(err?.message || `No se pudo agregar a @${nick}`);
  } finally {
    pendingInviteRunning = false;
  }
}

async function tryLoadLiveState() {
  if (liveStateInFlight) return liveStateInFlight;
  liveStateInFlight = (async () => {
    try {
      const prevHandle = appState.user?.handle;
      const data = window.ViaCoreApi ? await window.ViaCoreApi.fetchCoreState() : null;
      if (!data) return false;
      const applied = window.ViaCoreApi.applySnapshotToV2(data, appState);
      const firstFromCore = applied && !appState.userFromCore;
      if (applied) appState.userFromCore = true;
      if (applied && appState.user?.handle && (appState.user.handle !== prevHandle || firstFromCore)) {
        connectSignalWs(true);
      }
      if (applied && appState.user?.handle) void runPendingInviteAdd();
      if (applied && hasLocalCore() && Date.now() - (appState.accountLinkAt || 0) > 15000) {
        appState.accountLinkAt = Date.now();
        void window.ViaCoreApi.callCoreAction('account.link.status', {}).then((st) => {
          const was = Boolean(appState.accountLink?.joined);
          appState.accountLink = st || null;
          if (appState.tab === 'settings' && was !== Boolean(st?.joined)) renderSettings();
        }).catch(() => {});
      }
      return applied;
    } catch {
      return false;
    } finally {
      liveStateInFlight = null;
    }
  })();
  return liveStateInFlight;
}

function refreshLiveViews({ preserveScroll = true } = {}) {
  const listEl = document.querySelector('#v2-contact-list');
  const activePeer = appState.peers.find(p => p.id === appState.activePeerId);
  if (listEl) listEl.innerHTML = renderContactListHtml(activePeer);
  if (appState.tab === 'messages') renderMessages({ preserveScroll });
  if (appState.tab === 'nearby') renderNearby();
  if (appState.tab === 'settings') renderSettings();
  const invDlg = document.querySelector('#v2-invite-dialog');
  if (invDlg?.open) renderInviteModalBody();
}

function captureLiveStateKey() {
  const nearbyKey = (appState.nearby || []).map(d => `${d.id}:${d.host}:${d.port}:${d.connected}`).join('|');
  const pairKey = (appState.pairings || []).map(p => `${p.id}:${p.status || 'pending'}`).join('|') + '||' + (appState.outgoingPairs || []).map(p => `${p.id}:${p.status}`).join('|');
  const peerKey = (appState.peers || []).map(p => `${p.id}:${p.online}:${p.name}`).join('|');
  const msgKey = Object.entries(appState.messages || {}).map(([k, v]) => `${k}:${v.length}:${v[v.length - 1]?.id || ''}`).sort().join('|');
  return `${nearbyKey}##${pairKey}##${peerKey}##${msgKey}`;
}

let reactiveSyncTimer = null;
function scheduleReactiveSync(delayMs = 140) {
  if (window.__viaForceDemo) return;
  if (reactiveSyncTimer) return;
  reactiveSyncTimer = setTimeout(() => {
    reactiveSyncTimer = null;
    if (document.hidden) return;
    const prevKey = captureLiveStateKey();
    tryLoadLiveState().then(ok => {
      if (!ok) return;
      if (captureLiveStateKey() !== prevKey) {
        refreshLiveViews({ preserveScroll: true });
      }
    });
  }, delayMs);
}

window.addEventListener('via-core-update', () => {
  scheduleReactiveSync(80);
});

if (window.viaAndroidCore) {
  document.documentElement.classList.add('is-android-webview');
  setTimeout(() => {
    tryLoadLiveState().then(ok => {
      if (!ok) return;
      refreshLiveViews({ preserveScroll: true });
    });
  }, 1200);
} else if (window.ViaCoreApi?.subscribeCoreEvents) {
  window.ViaCoreApi.subscribeCoreEvents(() => {
    scheduleReactiveSync(120);
  });
}

window.addEventListener('focus', () => {
  if (!appState.coreConnected) return;
  scheduleReactiveSync(60);
});

// Safety-net fallback ONLY if SSE stream is disconnected (never polls when SSE or Android native hook is active)
setInterval(() => {
  if (!appState.coreConnected || document.hidden || window.viaAndroidCore) return;
  if (window.ViaCoreApi?.isEventStreamConnected?.()) return;
  scheduleReactiveSync(0);
}, 30000);

function sanitizeUrlClient(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(u.protocol)) return rawUrl;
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
    let clean = u.href;
    if (clean.endsWith('?')) clean = clean.slice(0, -1);
    return clean;
  } catch {
    return rawUrl;
  }
}

function smartClientFallback(rawUrl) {
  const cleanUrl = sanitizeUrlClient(rawUrl);
  try {
    const u = new URL(cleanUrl);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host.includes('instagram.com')) {
      const isReel = /\/reels?\//i.test(u.pathname);
      return {
        url: cleanUrl,
        host: u.hostname,
        site: 'Instagram',
        title: isReel ? 'Reel de Instagram' : (u.pathname.includes('/p/') ? 'Publicación de Instagram' : 'Instagram'),
        description: 'Contenido compartido en Instagram',
        hasVideo: isReel,
      };
    }
    if (host === 'x.com' || host === 'twitter.com') {
      return { url: cleanUrl, host: u.hostname, site: 'X', title: 'Publicación en X', description: 'Publicación compartida en X' };
    }
    if (host.includes('youtube.com') || host === 'youtu.be') {
      return { url: cleanUrl, host: u.hostname, site: 'YouTube', title: u.pathname.includes('/shorts') ? 'YouTube Short' : 'Video de YouTube', description: 'Video compartido en YouTube', hasVideo: true };
    }
    if (host.includes('tiktok.com')) {
      return { url: cleanUrl, host: u.hostname, site: 'TikTok', title: 'Video de TikTok', description: 'Video compartido en TikTok', hasVideo: true };
    }
    if (host.includes('github.com')) {
      const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
      return { url: cleanUrl, host: u.hostname, site: 'GitHub', title: parts.length >= 2 ? `${parts[0]}/${parts[1]}` : 'GitHub', description: 'Repositorio en GitHub' };
    }
    return { url: cleanUrl, host: u.hostname, site: host, title: host || 'Enlace compartido', description: cleanUrl };
  } catch {
    return { url: cleanUrl, host: '', site: 'Enlace', title: 'Enlace compartido', description: cleanUrl };
  }
}

const hydratingLinkIds = new Set();
const hydrateRetryAt = new Map();
const hydrateQueue = [];
const hydrateQueuedIds = new Set();
let hydrateActiveWorkers = 0;
let feedHydrateObserver = null;

function needsFeedPreview(link) {
  if (!link?.url || link.image || link.slides?.length) return false;
  return !link._hydrated || /^https?:\/\/(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com\//i.test(link.url);
}

function pumpHydrateQueue() {
  while (hydrateActiveWorkers < 3 && hydrateQueue.length > 0) {
    const m = hydrateQueue.shift();
    if (!m?.id) continue;
    hydrateQueuedIds.delete(m.id);
    if (!needsFeedPreview(m?.link) || hydratingLinkIds.has(m.id)) continue;
    if ((hydrateRetryAt.get(m.id) || 0) > Date.now()) continue;
    hydratingLinkIds.add(m.id);
    hydrateActiveWorkers++;
    (async () => {
      try {
        const meta = await requestLinkPreview(m.link.url, false, false);
        const rich = meta && !meta.deferred && (meta.image || meta.slides?.length || (window.ViaCoreApi?.isRichPreviewPayload ? window.ViaCoreApi.isRichPreviewPayload(meta) : Boolean(meta.videoUrl || meta.title)));
        if (meta && rich) {
          if (!meta.image && !meta.slides?.length && m.link.desc) {
            hydrateRetryAt.set(m.id, Date.now() + 300000);
            return;
          }
          const prevImg = m.link.image || '';
          m.link = normalizePreviewMeta(m.link.url, meta);
          if (!m.link.image && prevImg) m.link.image = prevImg;
          if (m.link.image || m.link.slides?.length) m.link._hydrated = true;
          else hydrateRetryAt.set(m.id, Date.now() + 25000);
          window.ViaCoreApi?.setCachedLinkPreview?.(m.link.url, m.link, Boolean(m.link._detailLoaded));
          if (appState.tab === 'messages') renderMessages({ preserveScroll: true });
        } else {
          hydrateRetryAt.set(m.id, Date.now() + (meta?.deferred ? 2500 : 45000));
        }
      } catch {
        hydrateRetryAt.set(m.id, Date.now() + 45000);
      } finally {
        hydratingLinkIds.delete(m.id);
        hydrateActiveWorkers--;
        pumpHydrateQueue();
      }
    })();
  }
}

function enqueueHydrateMessage(m, priority = false) {
  if (!m?.id || !needsFeedPreview(m.link)) return;
  if (hydratingLinkIds.has(m.id) || hydrateQueuedIds.has(m.id)) return;
  if ((hydrateRetryAt.get(m.id) || 0) > Date.now()) return;
  hydrateQueuedIds.add(m.id);
  if (priority) hydrateQueue.unshift(m);
  else hydrateQueue.push(m);
  pumpHydrateQueue();
}

function hydrateMissingMessagePreviews(entries) {
  if (!Array.isArray(entries)) return;
  // Rebuild pending work for the current page, leaving active requests alone.
  hydrateQueue.length = 0;
  hydrateQueuedIds.clear();
  for (const [id, until] of hydrateRetryAt) if (until <= Date.now()) hydrateRetryAt.delete(id);
  let restoredAny = false;
  const byId = new Map();
  for (const m of entries) {
    if (!m?.link?.url) continue;
    byId.set(m.id, m);
    const hasVisual = Boolean(m.link.image || m.link.slides?.length);
    if (hasVisual) {
      if (!m.link._fromCache && window.ViaCoreApi?.setCachedLinkPreview) {
        window.ViaCoreApi.setCachedLinkPreview(m.link.url, m.link, Boolean(m.link._detailLoaded));
      }
      continue;
    }
    const cached = window.ViaCoreApi?.getCachedLinkPreview?.(m.link.url);
    if (cached && (cached.image || cached.slides?.length)) {
      m.link = { ...normalizePreviewMeta(m.link.url, cached), _hydrated: true, _fromCache: true };
      restoredAny = true;
    }
  }
  if (restoredAny) {
    queueMicrotask(() => { if (appState.tab === 'messages') renderMessages({ preserveScroll: true }); });
  }
  // 1. Immediately hydrate the newest 6 missing link messages (newest-first)
  for (const m of [...entries.slice(-6)].reverse()) {
    enqueueHydrateMessage(m, false);
  }
  // 2. Preventively hydrate any older link message as it nears or enters the scroll viewport (420px lookahead)
  if (feedHydrateObserver) { try { feedHydrateObserver.disconnect(); } catch {} feedHydrateObserver = null; }
  const stream = document.querySelector('#v2-stream');
  if (stream && typeof IntersectionObserver !== 'undefined') {
    feedHydrateObserver = new IntersectionObserver((obsEntries) => {
      for (const ent of obsEntries) {
        if (!ent.isIntersecting) continue;
        const id = ent.target?.dataset?.v2MsgId;
        const m = id ? byId.get(id) : null;
        if (m) enqueueHydrateMessage(m, true);
        feedHydrateObserver?.unobserve(ent.target);
      }
    }, { root: stream, rootMargin: '420px 0px' });
    for (const row of stream.querySelectorAll('.v2-msg-row[data-v2-msg-id]')) {
      const m = byId.get(row.dataset.v2MsgId);
      if (needsFeedPreview(m?.link)) {
        feedHydrateObserver.observe(row);
      }
    }
  }
}

const androidPreviewPending = new Map();
let androidPreviewSeq = 0;
window.__viaAndroidPreviewCb = (reqId, rawJson) => {
  const entry = androidPreviewPending.get(reqId);
  if (!entry) return;
  clearTimeout(entry.timer);
  androidPreviewPending.delete(reqId);
  try {
    const parsed = rawJson ? JSON.parse(rawJson) : null;
    entry.resolve(parsed && !parsed.error ? parsed : null);
  } catch {
    entry.resolve(null);
  }
};

function requestAndroidPreviewAsync(cleanUrl, cover = true) {
  if (window.viaAndroidCore?.requestLinkPreviewAsync) {
    return new Promise((resolve) => {
      const reqId = `ap_${++androidPreviewSeq}_${Date.now()}`;
      const timer = setTimeout(() => {
        androidPreviewPending.delete(reqId);
        resolve(null);
      }, 9000);
      androidPreviewPending.set(reqId, { resolve, timer });
      try {
        window.viaAndroidCore.requestLinkPreviewAsync(reqId, cleanUrl, Boolean(cover));
      } catch {
        clearTimeout(timer);
        androidPreviewPending.delete(reqId);
        resolve(null);
      }
    });
  }
  if (window.viaAndroidCore?.getLinkPreviewJson) {
    try {
      const raw = window.viaAndroidCore.getLinkPreviewJson(cleanUrl, Boolean(cover));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && !parsed.error) return Promise.resolve(parsed);
      }
    } catch {}
  }
  return Promise.resolve(null);
}

async function requestLinkPreview(url, detail = false, forceRefresh = false) {
  const cleanUrl = sanitizeUrlClient(url);
  if (!forceRefresh && window.ViaCoreApi?.getCachedLinkPreview) {
    const cached = window.ViaCoreApi.getCachedLinkPreview(cleanUrl);
    if (cached && (cached.image || cached.slides?.length)) {
      if (!detail) return cached;
      const missingAndroidRelated = Boolean(window.viaAndroidCore && (!Array.isArray(cached.related) || !cached.related.length) && !cached._androidRelatedChecked);
      if (cached._detailLoaded && !cached._videoStale && !missingAndroidRelated) return cached;
    }
  }
  const cacheAndReturn = (data) => {
    if (data && !data.error) {
      if (detail && window.viaAndroidCore) data._androidRelatedChecked = true;
      window.ViaCoreApi?.setCachedLinkPreview?.(cleanUrl, data, Boolean(detail));
      return data;
    }
    return null;
  };
  if (window.viaAndroidCore) {
    const nativeMeta = await requestAndroidPreviewAsync(cleanUrl, true);
    if (nativeMeta) return cacheAndReturn(nativeMeta) || nativeMeta;
    // In the Android WebView (https://via-labs.local), /api/link-preview does not exist locally
    if (/^https:\/\/via-labs\.local/i.test(location.origin)) return null;
  }
  if (window.ViaCoreApi?.getOwnerToken?.()) {
    try {
      const data = await window.ViaCoreApi.callCoreAction('link.preview-draft', { text: cleanUrl, cover: true, detail, force: Boolean(forceRefresh) });
      const saved = cacheAndReturn(data);
      if (saved) return saved;
    } catch {}
  }
  try {
    const tok = window.ViaCoreApi?.getOwnerToken?.();
    const headers = tok ? { authorization: `Bearer ${tok}` } : {};
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(cleanUrl)}&cover=1${detail ? '&detail=1' : ''}`, { headers });
    if (res.ok) {
      const data = await res.json();
      const saved = cacheAndReturn(data);
      if (saved) return saved;
    }
  } catch {}
  return null;
}

function hydrateReaderDetail(msg) {
  if (!msg?.link?.url || msg.link._detailLoading) return;
  const needsAndroidRelated = Boolean(window.viaAndroidCore && (!Array.isArray(msg.link.related) || !msg.link.related.length) && !msg.link._androidRelatedChecked);
  if (msg.link._detailLoaded && !needsAndroidRelated) return;
  msg.link._detailLoading = true;
  if (needsAndroidRelated) msg.link._androidRelatedChecked = true;
  requestLinkPreview(msg.link.url, true, needsAndroidRelated)
    .then(meta => {
      if (!meta) return;
      const prevSlides = Array.isArray(msg.link?.slides) ? msg.link.slides : [];
      const upgraded = normalizePreviewMeta(msg.link.url, meta);
      const upSlides = Array.isArray(upgraded.slides) ? upgraded.slides : [];
      const upAddsVideo = upSlides.some(s => s?.kind === 'video') && !prevSlides.some(s => s?.kind === 'video');
      if (prevSlides.length > upSlides.length && !upAddsVideo) {
        upgraded.slides = prevSlides;
      }
      upgraded._detailLoaded = true;
      upgraded._hydrated = true;
      if (window.viaAndroidCore) upgraded._androidRelatedChecked = true;
      msg.link = upgraded;
      const dlg = document.getElementById('v2-reader-dialog');
      const cur = readerState.items[readerState.msgIdx];
      if (dlg?.open && cur && cur.id === msg.id) {
        renderReaderContent(0, false, { preserveStage: true });
      }
    })
    .catch(() => {})
    .finally(() => {
      if (msg.link) msg.link._detailLoading = false;
    });
}

function parseTimestampToSeconds(ts) {
  const parts = String(ts || '').trim().split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n) || n < 0)) return -1;
  if (parts.length === 2) {
    const [m, s] = parts;
    return s < 60 ? (m * 60 + s) : -1;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return (m < 60 && s < 60) ? (h * 3600 + m * 60 + s) : -1;
  }
  return -1;
}

function formatRichPostText(rawText, { msgId = '', inQuickLook = false, hasVideo = false } = {}) {
  const text = String(rawText || '').trim();
  if (!text) return '';
  const urlRe = /https?:\/\/[^\s<>"')]+/gi;
  const linkifyChunk = (chunk) => {
    const escaped = esc(chunk);
    if (!hasVideo) return escaped;
    return escaped.replace(/(^|[\s•·\-(\[])(\d{1,2}:\d{2}(?::\d{2})?)(?=[\s.,;:!?\-)\]]|$)/g, (full, pre, ts) => {
      const secs = parseTimestampToSeconds(ts);
      if (secs < 0) return full;
      return `${pre}<button type="button" class="v2-ts-link" data-v2-seek-sec="${secs}" data-v2-seek-scope="${inQuickLook ? 'ql' : 'feed'}" data-v2-seek-msg="${esc(msgId)}" title="Ir a ${esc(ts)}">${esc(ts)}</button>`;
    });
  };
  let out = '';
  let last = 0;
  let m;
  while ((m = urlRe.exec(text)) !== null) {
    if (m.index > last) out += linkifyChunk(text.slice(last, m.index));
    const rawUrl = m[0].replace(/[.,;:!?)\]]+$/, '');
    const trailing = m[0].slice(rawUrl.length);
    const cleanUrl = sanitizeUrlClient(rawUrl);
    if (/^https?:\/\//i.test(cleanUrl)) {
      let label = cleanUrl.replace(/^https?:\/\/(?:www\.)?/i, '');
      if (label.length > 48) label = `${label.slice(0, 46)}…`;
      out += `<a class="v2-rich-link" href="${esc(cleanUrl)}" target="_blank" rel="noopener noreferrer" data-v2-ext-link="1" title="${esc(cleanUrl)}">${esc(label)}</a>`;
    } else {
      out += esc(rawUrl);
    }
    if (trailing) out += linkifyChunk(trailing);
    last = m.index + m[0].length;
  }
  if (last < text.length) out += linkifyChunk(text.slice(last));
  return out;
}

function stripPreviewBoilerplate(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\b(?:logo\s+)?redirect\s+url\b/gi, '')
    .replace(/\b(?:you\s+are\s+being\s+redirected|please\s+wait\s+while\s+we\s+redirect)[^.\n]*\.?/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Progressive blur-up crossfade + Telegram-style portrait aspect detection for single vertical videos/covers ONLY (never multi-image carousels)
function applyPortraitCardLayout(mediaBox, width, height) {
  if (!mediaBox || !width || !height) return;
  const row = mediaBox.closest('.v2-msg-row');
  if (mediaBox.classList.contains('has-strip') || mediaBox.classList.contains('has-multi')) {
    mediaBox.classList.remove('is-portrait');
    mediaBox.style.removeProperty('--v2-portrait-ar');
    if (row) row.classList.remove('is-portrait');
    return;
  }
  const isPortrait = height > width * 1.08;
  mediaBox.classList.toggle('is-portrait', isPortrait);
  if (row) row.classList.toggle('is-portrait', isPortrait);
  if (isPortrait) {
    const ar = Math.max(0.5625, Math.min(0.85, width / height));
    mediaBox.style.setProperty('--v2-portrait-ar', ar.toFixed(4));
  } else {
    mediaBox.style.removeProperty('--v2-portrait-ar');
  }
}
document.addEventListener('load', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.hasAttribute('data-v2-hires-cover')) {
    img.classList.add('is-loaded');
  }
  if (img.classList.contains('v2-link-cover')) {
    const mediaBox = img.closest('.v2-card-media');
    if (mediaBox && img.naturalWidth > 0 && img.naturalHeight > 0) {
      applyPortraitCardLayout(mediaBox, img.naturalWidth, img.naturalHeight);
    }
  }
}, true);

function normalizePreviewMeta(url, meta) {
  const okUrl = u => typeof u === 'string' && /^(?:data:image\/|https?:\/\/|\/)/i.test(u);
  const cleanUrl = sanitizeUrlClient(url);
  let host = '';
  try { host = new URL(cleanUrl).hostname.replace(/^www\./, ''); } catch {}
  const fb = smartClientFallback(cleanUrl);
  const fullParagraphs = Array.isArray(meta?.reader?.paragraphs) && meta.reader.paragraphs.length
    ? meta.reader.paragraphs.map(stripPreviewBoilerplate).filter(Boolean).join('\n\n')
    : '';
  const cleanSite = stripPreviewBoilerplate(meta?.site || '') || fb.site || host || 'Enlace';
  const cleanTitle = stripPreviewBoilerplate(meta?.title || '') || fb.title || host || 'Enlace compartido';
  const cleanDesc = fullParagraphs || stripPreviewBoilerplate(meta?.description || meta?.desc || '') || fb.description || '';
  const out = {
    site: cleanSite,
    author: stripPreviewBoilerplate(meta?.author || meta?.reader?.author || ''),
    handle: meta?.handle || meta?.reader?.handle || '',
    avatar: okUrl(meta?.avatar || meta?.reader?.avatar || meta?.favicon) ? (meta.avatar || meta.reader?.avatar || meta.favicon) : '',
    title: cleanTitle,
    desc: cleanDesc,
    url: cleanUrl,
    ...(meta?.resourceUrl || meta?.reader?.resourceUrl ? { resourceUrl: meta.resourceUrl || meta.reader?.resourceUrl } : {}),
    image: okUrl(meta?.image) ? meta.image : '',
    clean: true,
    ...(meta?.loading ? { loading: true } : {}),
  };
  if (meta?.price) { out.price = meta.price; out.isProduct = true; }
  if (meta?.installments) out.installments = meta.installments;
  if (meta?.shipping) out.shipping = meta.shipping;
  if (meta?.rating?.value) out.rating = `★ ${meta.rating.value}${meta.rating.count ? ` (${meta.rating.count})` : ''}`;

  const slides = [];
  const seen = new Set();
  const pushSlide = s => {
    if (!s?.src || seen.has(s.src)) return;
    seen.add(s.src);
    slides.push(s);
  };
  const imgs = (Array.isArray(meta?.images) ? meta.images : []).filter(okUrl);
  const allCandidateImgs = [...imgs, ...(out.image && !imgs.includes(out.image) ? [out.image] : [])];
  // Prefer higher-resolution cover as HD poster, keeping any smaller/low-res preview for instant progressive blur-up
  const isLowResThumb = (u) => /(?:^|[\/._?&=-])(?:small|thumb(?:nail)?|low|mini|mqdefault|sddefault|hqdefault|240|320|360|w=320|w=400)(?:[\/._?&=-]|$)/i.test(String(u || ''));
  const hdPoster = allCandidateImgs.find(u => !isLowResThumb(u)) || allCandidateImgs[0] || '';
  const lowResPoster = allCandidateImgs.find(u => u !== hdPoster && isLowResThumb(u)) || '';
  const poster = hdPoster;

  const hasOrderedMetaSlides = Array.isArray(meta?.slides) && meta.slides.length > 0;
  if (hasOrderedMetaSlides) {
    for (const s of meta.slides) {
      if (!s || !s.src) continue;
      if (s.kind === 'video') {
        out.hasVideo = true;
        if (!out.videoUrl) out.videoUrl = s.src;
        pushSlide({ kind: 'video', src: s.src, fallback: s.fallback || out.embedUrl || '', fallbackKind: s.fallbackKind || (out.embedUrl ? 'embed' : ''), poster: s.poster || poster, ...(lowResPoster ? { lowResPoster } : {}) });
      } else if (s.kind === 'embed') {
        out.hasVideo = true;
        pushSlide({ kind: 'embed', src: s.src, poster: s.poster || poster });
      } else if (okUrl(s.src)) {
        pushSlide({ kind: 'image', src: s.src, ...(s.href ? { href: s.href } : {}) });
      }
    }
  } else if (Array.isArray(meta?.media)) {
    for (const item of meta.media) {
      if (item?.kind === 'player' && item.player?.url) {
        const isEmb = item.player.kind === 'embed' || item.player.kind === 'iframe';
        const fbKind = item.player.fallback?.kind || '';
        const fbUrl = item.player.fallback?.url || '';
        if (fbUrl && (fbKind === 'embed' || fbKind === 'iframe') && !out.embedUrl) out.embedUrl = fbUrl;
        pushSlide({ kind: isEmb ? 'embed' : 'video', src: item.player.url, fallback: fbUrl, fallbackKind: fbKind, poster: item.poster || poster, ...(lowResPoster ? { lowResPoster } : {}) });
        out.hasVideo = true;
        if (!isEmb && !out.videoUrl) out.videoUrl = item.player.url;
      } else if (item?.kind === 'image' && okUrl(item.src)) {
        pushSlide({ kind: 'image', src: item.src, ...(item.href ? { href: item.href } : {}) });
      }
    }
  }
  if (meta?.embedUrl && !out.embedUrl) out.embedUrl = meta.embedUrl;
  const directVid = meta?.videoUrl || (meta?.player && meta.player.kind !== 'embed' && meta.player.kind !== 'iframe' ? meta.player.url : '') || '';
  if (directVid) {
    out.videoUrl = directVid;
    out.hasVideo = true;
    pushSlide({ kind: 'video', src: directVid, fallback: out.embedUrl || '', fallbackKind: out.embedUrl ? 'embed' : '', poster, ...(lowResPoster ? { lowResPoster } : {}) });
  } else if (meta?.hasVideo) {
    out.hasVideo = true;
  }
  const hasVideoSlide = slides.some(s => s.kind === 'video' || s.kind === 'embed');
  const isDedicatedVideoHost = /(?:youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|dailymotion\.com|twitch\.tv)/i.test(host);
  const isVideoPreviewThumb = (imgUrl) => {
    if (!imgUrl) return true;
    if (isDedicatedVideoHost) return true;
    if (/(?:ext_tw_video_thumb|amplify_video_thumb|video_thumb|ytimg\.com|vimeocdn\.com|\/thumb(?:s|nail)?\/|\/preview\/|\/poster\/|\/sprite)/i.test(imgUrl)) return true;
    if (/pbs\.twimg\.com\/media\//i.test(imgUrl) && imgs.length >= 1) return false;
    if (imgUrl === poster || imgUrl === out.image || imgUrl === lowResPoster) return true;
    return false;
  };
  if (hasVideoSlide && !hasOrderedMetaSlides) {
    // Drop redundant IG /embed/ when direct MP4 exists, but preserve attachment order (image-first stays image-first!)
    const hasDirectVideo = slides.some(s => s.kind === 'video');
    const ordered = slides.filter(s => {
      if (s.kind === 'embed' && hasDirectVideo && /instagram\.com\/.*\/embed/i.test(s.src || '')) return false;
      if (s.kind !== 'video' && s.kind !== 'embed' && isVideoPreviewThumb(s.src)) return false;
      return true;
    });
    slides.length = 0;
    slides.push(...ordered);
    for (const img of imgs) {
      if (!isVideoPreviewThumb(img)) pushSlide({ kind: 'image', src: img });
    }
  } else if (!hasOrderedMetaSlides) {
    for (const img of imgs) pushSlide({ kind: 'image', src: img });
  }
  if (!slides.length && out.image) pushSlide({ kind: 'image', src: out.image });
  if (slides.length) {
    out.slides = slides;
    if (!out.image) out.image = slides[0].poster || (slides[0].kind === 'image' ? slides[0].src : '');
  }
  if (Array.isArray(meta?.reader?.comments) && meta.reader.comments.length) out.comments = meta.reader.comments;
  const relList = (Array.isArray(meta?.reader?.related) && meta.reader.related.length)
    ? meta.reader.related
    : (Array.isArray(meta?.related) && meta.related.length ? meta.related : []);
  if (relList.length) out.related = relList;
  if (Array.isArray(meta?.heatmap) && meta.heatmap.length >= 4) out.heatmap = meta.heatmap.map(Number).filter(n => Number.isFinite(n));
  if (Array.isArray(meta?.qualities) && meta.qualities.length > 1) {
    out.qualities = meta.qualities.filter(q => q?.src && okUrl(q.src)).map(q => ({ label: String(q.label || 'HD'), src: q.src }));
  }
  if (Array.isArray(meta?.subtitles) && meta.subtitles.length) {
    out.subtitles = meta.subtitles.filter(s => s?.src && okUrl(s.src)).map(s => ({ label: String(s.label || s.lang || 'CC'), lang: String(s.lang || 'es'), src: s.src }));
  }
  if (Array.isArray(meta?.episodes) && meta.episodes.length > 1) {
    out.episodes = meta.episodes.filter(ep => ep?.url).map(ep => ({ num: Number(ep.num) || 0, label: String(ep.label || `Ep. ${ep.num}`), url: ep.url, current: Boolean(ep.current) }));
  }
  return out;
}

function syncHybridSendBtn() {
  const btn = document.getElementById('v2-send-hybrid-btn');
  if (!btn) return;
  if (voiceState.open && voiceState.tab !== 'dictate') return;
  const input = document.getElementById('v2-compose-input');
  const hasText = Boolean(input?.value?.trim());
  const hasAtts = appState.draftAttachments.length > 0;
  const captureMode = voiceState.captureMode === 'video' ? 'video' : 'mic';
  // Groups carry text only: the button is always 'send' (disabled while empty), never a mic or video note.
  const inGroup = Boolean(btn.closest('.v2-compose-bar.is-group'));
  const nextMode = (hasText || hasAtts || inGroup) ? 'send' : captureMode;
  btn.disabled = inGroup && !hasText;
  const prevMode = btn.dataset.hybridMode || '';
  const changed = prevMode !== nextMode;
  btn.dataset.hybridMode = nextMode;
  if (nextMode === 'mic' || nextMode === 'video') {
    btn.type = 'button';
    btn.classList.add('is-voice-hybrid');
    btn.classList.toggle('is-video-note', nextMode === 'video');
    btn.setAttribute('data-v2-action', 'toggle-capture-mode');
    if (nextMode === 'video') {
      btn.title = 'Video corto (mantené para grabar · clic para audio)';
      btn.setAttribute('aria-label', 'Video corto');
      if (changed || !btn.querySelector('svg')) btn.innerHTML = ICONS.videoNote;
    } else {
      btn.title = 'Nota de voz (mantené para grabar · clic para video corto)';
      btn.setAttribute('aria-label', 'Grabar nota de voz');
      if (changed || !btn.querySelector('svg')) btn.innerHTML = ICONS.mic;
    }
  } else {
    btn.type = 'submit';
    btn.classList.remove('is-voice-hybrid', 'is-video-note');
    btn.removeAttribute('data-v2-action');
    btn.title = 'Enviar mensaje';
    btn.setAttribute('aria-label', 'Enviar mensaje');
    if (changed || !btn.querySelector('svg')) btn.innerHTML = ICONS.arrow;
  }
  if (changed && prevMode) {
    btn.classList.remove('is-morphing');
    void btn.offsetWidth;
    btn.classList.add('is-morphing');
  }
}

// ── Groups (docs/groups.md) ──────────────────────────────────────────────────────────────────────────────────────
const GROUP_ROLE_LABEL = { owner: 'Dueño', admin: 'Admin', writer: 'Escribe', reader: 'Sólo lee' };
const myNick = () => String(appState.user?.handle || '').replace(/^@+/, '').toLowerCase();
function myGroupRole(peer) { return (peer?.members || []).find((m) => m.nick === myNick())?.role || ''; }
function groupBarHtml(peer) {
  if (peer.status === 'invited') {
    return `<div class="v2-group-bar is-invite"><span><strong>@${esc(peer.invitedBy || peer.owner)}</strong> te invitó a <strong>${esc(peer.name)}</strong>. Hasta que aceptes no recibís mensajes.</span>
      <span class="v2-group-bar-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-group-act="decline">Rechazar</button><button type="button" class="v2-btn v2-btn-accent" data-v2-group-act="accept">Aceptar</button></span></div>`;
  }
  if (peer.status === 'removed') {
    return `<div class="v2-group-bar"><span>Ya no estás en este grupo.</span><span class="v2-group-bar-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-group-act="forget">Quitar de la lista</button></span></div>`;
  }
  const joined = (peer.members || []).filter((m) => m.status === 'joined').length;
  const reader = myGroupRole(peer) === 'reader';
  return `<div class="v2-group-bar is-slim"><span>${reader ? 'En este grupo sólo podés leer.' : `${joined} ${joined === 1 ? 'persona' : 'personas'}`}</span>
    <span class="v2-group-bar-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-group-act="members" aria-label="Integrantes de ${esc(peer.name)}">${ICONS.users} Integrantes</button></span></div>`;
}
function groupDialog(html, label = '') {
  let dlg = document.getElementById('v2-group-dialog');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'v2-group-dialog'; dlg.className = 'v2-dialog v2-group-dialog'; dlg.setAttribute('closedby', 'any'); document.body.appendChild(dlg); }
  dlg.innerHTML = html;
  if (label) dlg.setAttribute('aria-label', label); else dlg.removeAttribute('aria-label');
  openDialog('v2-group-dialog');
  return dlg;
}
// Our own confirmation (window.confirm shows "The page at … says" inside the Android app).
function groupConfirm(title, text, okLabel) {
  return new Promise((resolve) => {
    const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>${esc(title)}</h2><p class="v2-dialog-sub">${esc(text)}</p></div></div>
      <div class="v2-dialog-body"><div class="v2-new-ch-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-confirm="no">Cancelar</button><button type="button" class="v2-btn v2-btn-accent" data-v2-confirm="yes">${esc(okLabel)}</button></div></div>`, title);
    let done = false;
    const finish = (v) => { if (done) return; done = true; dlg.close(); resolve(v); };
    dlg.querySelector('[data-v2-confirm="yes"]').addEventListener('click', () => finish(true));
    dlg.querySelector('[data-v2-confirm="no"]').addEventListener('click', () => finish(false));
    dlg.addEventListener('close', () => finish(false), { once: true });
    dlg.querySelector('[data-v2-confirm="yes"]').focus();
  });
}
// The button shows what is happening and cannot be pressed twice while the network answers.
async function groupBusy(btn, label, fn) {
  if (btn?.disabled) return undefined;
  const before = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = label; }
  try { return await fn(); } finally { if (btn?.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = before; } }
}
const GROUP_INVITE_HINT = '<p class="v2-dialog-sub v2-group-hint">Sólo le llega la invitación a quien ya te tiene entre sus contactos.</p>';
function groupCandidates(exclude = []) {
  const out = [];
  for (const p of appState.peers) {
    const nick = String(p.handle || '').replace(/^@+/, '').toLowerCase();
    if (p.kind !== 'person' || p.ownDevice || !nick || exclude.includes(nick) || out.some((x) => x.nick === nick)) continue;
    out.push({ nick, name: p.name || nick });
  }
  return out;
}
function groupPeopleHtml(list) {
  if (!list.length) return '<p class="v2-dialog-sub">Todavía no tenés contactos con @apodo para sumar. Agregalos primero desde "Agregar persona".</p>';
  return `<div class="v2-group-pick">${list.map((c) => `
    <label class="v2-group-pick-row"><input type="checkbox" value="${esc(c.nick)}"><span>${esc(c.name)} <small>@${esc(c.nick)}</small></span>
      <select aria-label="Permiso de @${esc(c.nick)}"><option value="writer">Escribe</option><option value="reader">Sólo lee</option></select></label>`).join('')}</div>${GROUP_INVITE_HINT}`;
}
function pickedPeople(dlg) {
  return [...dlg.querySelectorAll('.v2-group-pick-row')].filter((r) => r.querySelector('input').checked)
    .map((r) => ({ nick: r.querySelector('input').value, role: r.querySelector('select').value }));
}
function openCreateMenu() {
  groupDialog(`<div class="v2-dialog-head"><div><h2>Crear</h2></div>
      <button type="button" class="v2-btn-icon" data-v2-close-dialog="v2-group-dialog" aria-label="Cerrar">✕</button></div>
    <div class="v2-dialog-body v2-create-menu">
      <button type="button" class="v2-create-option" data-v2-group-act="new">${ICONS.users}<span><strong>Nuevo grupo</strong><small>Una conversación con varias personas. Cada una tiene que aceptar.</small></span></button>
      <button type="button" class="v2-create-option" data-v2-action="new-channel" id="v2-create-channel-opt">${ICONS.folder}<span><strong>Nuevo canal</strong><small>Un espacio para tus equipos y archivos.</small></span></button>
    </div>`, 'Crear');
  // Close this chooser first; the usual handler then opens the channel dialog.
  document.getElementById('v2-create-channel-opt')?.addEventListener('click', () => document.getElementById('v2-group-dialog')?.close?.());
}
function openNewGroup() {
  const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>Nuevo grupo</h2><p class="v2-dialog-sub">Cada integrante tiene que aceptar. Los mensajes llegan a todos sus equipos, cifrados de punta a punta.</p></div>
      <button type="button" class="v2-btn-icon" data-v2-close-dialog="v2-group-dialog" aria-label="Cerrar">✕</button></div>
    <form class="v2-dialog-body" id="v2-group-new-form">
      <label class="v2-new-ch-field"><span>Nombre</span><input type="text" name="name" maxlength="60" required autocomplete="off" placeholder="Ej. Equipo de desarrollo"></label>
      <div class="v2-new-ch-field"><span>Personas <small>(hasta 24)</small></span>${groupPeopleHtml(groupCandidates())}</div>
      <div class="v2-new-ch-actions"><button type="button" class="v2-btn v2-btn-glass" data-v2-close-dialog="v2-group-dialog">Cancelar</button><button type="submit" class="v2-btn v2-btn-accent">Crear grupo</button></div>
    </form>`, 'Nuevo grupo');
  dlg.querySelector('input[name="name"]').focus();
  dlg.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const name = ev.target.name.value.trim();
    const members = pickedPeople(dlg);
    if (!name) return;
    await groupBusy(ev.target.querySelector('button[type="submit"]'), 'Creando…', async () => {
      try {
        const g = await window.ViaCoreApi.callCoreAction('group.create', { name, members });
        dlg.close();
        appState.openPeerWhenReady = g?.id || '';
        await tryLoadLiveState(); renderCurrentTab();
        showToast(members.length ? `Grupo creado. Le avisamos a ${members.length === 1 ? '1 persona' : `${members.length} personas`}.` : 'Grupo creado.');
      } catch (err) { showToast(err?.message || 'No se pudo crear el grupo'); }
    });
  });
}
function openGroupMembers(peer) {
  const role = myGroupRole(peer), admin = role === 'owner' || role === 'admin';
  const rows = (peer.members || []).map((m) => `<div class="v2-group-member"><span><strong>@${esc(m.nick)}</strong>${m.nick === myNick() ? ' (vos)' : ''}<small>${esc(GROUP_ROLE_LABEL[m.role] || m.role)}${m.status === 'invited' ? ' · todavía no aceptó' : ''}</small></span>
      ${admin && m.role !== 'owner' && m.nick !== myNick() && (role === 'owner' || m.role !== 'admin') ? `<button type="button" class="v2-btn v2-btn-glass" data-v2-group-act="remove" data-nick="${esc(m.nick)}" aria-label="Quitar a @${esc(m.nick)}">Quitar</button>` : ''}</div>`).join('');
  const candidates = admin ? groupCandidates((peer.members || []).map((m) => m.nick)) : [];
  const dlg = groupDialog(`<div class="v2-dialog-head"><div><h2>${esc(peer.name)}</h2><p class="v2-dialog-sub">Al quitar a alguien o cuando alguien se va, la clave del grupo cambia: no puede leer nada nuevo.</p></div>
      <button type="button" class="v2-btn-icon" data-v2-close-dialog="v2-group-dialog" aria-label="Cerrar">✕</button></div>
    <div class="v2-dialog-body">
      <div class="v2-group-members">${rows}</div>
      ${admin && candidates.length ? `<div class="v2-new-ch-field"><span>Sumar personas</span>${groupPeopleHtml(candidates)}<button type="button" class="v2-btn v2-btn-accent" data-v2-group-act="invite">Invitar</button></div>` : ''}
      <div class="v2-new-ch-actions">${role !== 'owner' ? '<button type="button" class="v2-btn v2-btn-glass" data-v2-group-act="leave">Salir del grupo</button>' : '<p class="v2-dialog-sub">Sos el dueño del grupo: por ahora no podés salir.</p>'}</div>
    </div>`, `Integrantes de ${peer.name}`);
  return dlg;
}
async function groupAction(act, el) {
  const peer = appState.peers.find((p) => p.id === appState.activePeerId);
  if (act === 'create-menu') return openCreateMenu();
  if (act === 'new') return openNewGroup();
  if (!peer || peer.kind !== 'group') return;
  if (act === 'members') return openGroupMembers(peer);
  const refresh = async () => { await tryLoadLiveState(); renderCurrentTab(); };
  try {
    if (act === 'accept') {
      await groupBusy(el, 'Entrando…', () => window.ViaCoreApi.callCoreAction('group.accept', { id: peer.id }));
      showToast(`Ya estás en ${peer.name}.`);
    }
    if (act === 'decline' || act === 'forget') {
      await groupBusy(el, act === 'decline' ? 'Rechazando…' : 'Quitando…', () => window.ViaCoreApi.callCoreAction('group.leave', { id: peer.id }));
      appState.activePeerId = '';
      if (act === 'decline') showToast('Invitación rechazada.');
    }
    if (act === 'leave') {
      if (!(await groupConfirm(`¿Salir de ${peer.name}?`, 'No vas a recibir más mensajes de este grupo.', 'Salir'))) return;
      showToast('Saliendo del grupo…');
      await window.ViaCoreApi.callCoreAction('group.leave', { id: peer.id });
      appState.activePeerId = '';
      showToast(`Saliste de ${peer.name}.`);
    }
    if (act === 'remove') {
      const nick = el.dataset.nick;
      if (!(await groupConfirm(`¿Quitar a @${nick}?`, `Deja de recibir los mensajes de ${peer.name}. La clave del grupo cambia.`, 'Quitar'))) return;
      showToast(`Quitando a @${nick}…`);
      await window.ViaCoreApi.callCoreAction('group.edit', { id: peer.id, remove: [nick] });
      showToast(`Quitaste a @${nick}. La clave del grupo cambió.`);
    }
    if (act === 'invite') {
      const dlg = document.getElementById('v2-group-dialog');
      const members = pickedPeople(dlg);
      if (!members.length) return showToast('Elegí a quién sumar.');
      await groupBusy(el, 'Invitando…', () => window.ViaCoreApi.callCoreAction('group.invite', { id: peer.id, members }));
      dlg.close();
      showToast(members.length === 1 ? 'Invitación enviada.' : `${members.length} invitaciones enviadas.`);
    }
    await refresh();
  } catch (err) { showToast(err?.message || 'No se pudo cambiar el grupo'); await refresh().catch(() => {}); }
}

// ── Files to a device or a group ─────────────────────────────────────────────────────────────────────────────
// A person ('@nick') may have several devices: a file goes to the one that is connected (default), to one chosen
// device, or to all of them. A group is a channel: a file posted there is available to every member.
function attachTargetChoices(peer) {
  const devs = Array.isArray(peer?.devices) ? peer.devices : [];
  if (!peer || !String(peer.id).startsWith('@') || devs.length < 2) return null;
  return devs;
}
function attachTargetsFor(peer) {
  const devs = attachTargetChoices(peer);
  if (!devs) return [peer.id];
  const mode = appState.attachTarget?.[peer.id] || 'best';
  if (mode === 'all') return devs.map((d) => d.id);
  if (devs.some((d) => d.id === mode)) return [mode];
  return [peer.id]; // '@nick': the core picks the connected device
}
async function attachmentBlob(att) {
  if (att.file) return att.file;
  const b = await (await fetch(att.url)).blob();
  return new File([b], att.name || 'archivo', { type: att.mime || b.type || 'application/octet-stream' });
}
async function attachmentBase64(att) {
  const blob = await attachmentBlob(att);
  const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || '')); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  return { base64: data.slice(data.indexOf(',') + 1), mime: blob.type || att.mime || 'application/octet-stream' };
}
const NO_WEB_FILES = 'Desde la web todavía no se pueden mandar archivos: abrí Vía en tu Mac o tu teléfono.';
async function sendAttachmentToPerson(att, peer) {
  const targets = attachTargetsFor(peer);
  if (window.viaAndroidCore) {
    const { base64, mime } = await attachmentBase64(att);
    for (const id of targets) await window.ViaCoreApi.callCoreAction('peer.send.base64', { peerId: id, name: att.name || 'archivo', mime, base64 });
  } else if (hasLocalCore()) {
    const up = await uploadFileToLocalCore(await attachmentBlob(att), 'personal');
    for (const id of targets) await window.ViaCoreApi.callCoreAction('transfer.send', { fileId: up.id, peerId: id });
  } else throw new Error(NO_WEB_FILES);
  return targets.length;
}
async function sendAttachmentToGroup(att, channel) {
  if (window.viaAndroidCore) {
    const { base64, mime } = await attachmentBase64(att);
    return window.ViaCoreApi.callCoreAction('channel.send.base64', { channelId: channel.id, name: att.name || 'archivo', mime, base64 });
  }
  if (!hasLocalCore()) throw new Error(NO_WEB_FILES);
  const blob = await attachmentBlob(att);
  try {
    return await uploadFileToLocalCore(blob, channel.id);
  } catch (err) {
    // A channel I joined lives on its host: keep a copy in Privado and publish it there.
    if (!/Importá primero/i.test(String(err?.message || ''))) throw err;
    const up = await uploadFileToLocalCore(blob, 'personal');
    return window.ViaCoreApi.callCoreAction('channel.publish', { fileId: up.id, channelId: channel.id });
  }
}
function renderAttachTargetBar() {
  const peer = appState.peers.find((p) => p.id === appState.activePeerId);
  if (!peer || !appState.draftAttachments.length) return '';
  if (peer.kind === 'space' || peer.kind === 'channel') {
    return `<div class="v2-att-target"><small>Lo reciben todos los miembros de este grupo.</small></div>`;
  }
  const devs = attachTargetChoices(peer);
  if (!devs) return '';
  const mode = appState.attachTarget?.[peer.id] || 'best';
  const chip = (val, label, title = '') => `<button type="button" class="v2-att-target-chip ${mode === val ? 'is-active' : ''}" data-v2-att-target="${esc(val)}" title="${esc(title)}">${esc(label)}</button>`;
  const plat = (p) => ({ darwin: 'Mac', android: 'Android', win32: 'Windows', linux: 'Linux', web: 'Web' })[p] || '';
  return `<div class="v2-att-target" role="group" aria-label="Enviar a"><small>Enviar a</small>
    ${chip('best', 'El que esté conectado')}
    ${devs.map((d) => chip(d.id, `${d.name || plat(d.platform) || 'Equipo'}${d.online ? ' ●' : ''}`, plat(d.platform))).join('')}
    ${chip('all', `Todos (${devs.length})`)}
  </div>`;
}

function renderDraftThumbs() {
  const slot = document.querySelector('#v2-draft-thumbs-slot');
  if (!slot) return;
  if (!appState.draftAttachments.length) { slot.innerHTML = ''; syncHybridSendBtn(); return; }
  slot.innerHTML = renderAttachTargetBar() + `<div class="v2-draft-thumbs">${appState.draftAttachments.map(att => `
    <div class="v2-draft-thumb-chip" title="${esc(att.name)}">
      ${att.isImage ? `<img src="${esc(att.url)}" alt="${esc(att.name)}">` : (att.isVideo ? `<video src="${esc(att.url)}" muted playsinline></video>` : ICONS.folder)}
      <button type="button" class="v2-draft-thumb-del" data-v2-del-draft-att="${esc(att.id)}" aria-label="Quitar adjunto">✕</button>
    </div>`).join('')}</div>`;
  syncHybridSendBtn();
}

function renderDraftSlot() {
  const slot = document.querySelector('#v2-draft-slot');
  if (!slot) return;
  const parts = [];
  if (copiedImageMemory && (Date.now() - copiedImageMemory.at < 5 * 60 * 1000)) {
    parts.push(`
      <div class="v2-paste-img-banner">
        <img class="v2-paste-img-thumb" src="${esc(copiedImageMemory.previewUrl)}" alt="">
        <button type="button" class="v2-paste-img-btn" data-v2-action="paste-copied-image">
          <small>Portapapeles</small>
          Pegar imagen (${esc(copiedImageMemory.name || 'Imagen')})
        </button>
        <button type="button" class="v2-btn-icon" data-v2-action="clear-copied-image" aria-label="Descartar imagen copiada">✕</button>
      </div>
    `);
  } else if (copiedTextMemory?.text && (Date.now() - copiedTextMemory.at < 5 * 60 * 1000)) {
    const snippet = copiedTextMemory.text.length > 56 ? `${copiedTextMemory.text.slice(0, 55)}…` : copiedTextMemory.text;
    parts.push(`
      <div class="v2-paste-img-banner">
        <button type="button" class="v2-paste-img-btn" data-v2-action="paste-copied-text">
          <small>Portapapeles · Tocar para pegar</small>
          ${esc(snippet)}
        </button>
        <button type="button" class="v2-btn-icon" data-v2-action="clear-copied-text" aria-label="Descartar texto copiado">✕</button>
      </div>
    `);
  }
  if (appState.replyTo) {
    parts.push(`
      <div class="v2-draft-banner">
        <div class="v2-draft-info">
          <small>Respondiendo a ${esc(appState.replyTo.author || 'mensaje')}</small>
          <strong>${esc(appState.replyTo.text)}</strong>
        </div>
        <button type="button" class="v2-btn-icon" data-v2-action="clear-reply" aria-label="Cancelar respuesta">✕</button>
      </div>
    `);
  }
  if (appState.draftPreview) {
    const d = appState.draftPreview;
    const sourceLine = d.author ? `${d.author}${d.handle ? ` (${d.handle})` : ''} · ${d.site}` : d.site;
    const statusTail = d.loading ? ' · Cargando vista previa…' : (d.hasVideo ? ' · Video' : '');
    if (d.image) {
      parts.push(`
        <div class="v2-draft-card">
          <div class="v2-draft-cover-wrap">
            <img src="${esc(d.image)}" alt="${esc(d.title)}">
            ${d.hasVideo ? '<span class="v2-play-pill" aria-hidden="true">▶</span>' : ''}
          </div>
          <div class="v2-draft-copy-row">
            <div class="v2-draft-info">
              <div class="v2-draft-info-top">
                <small>${esc(sourceLine + statusTail)}</small>
                ${d.clean ? '<span class="v2-badge-clean">Sin trackers</span>' : ''}
              </div>
              <strong>${esc(d.title)}</strong>
              ${d.desc ? `<span class="v2-draft-desc">${esc(d.desc)}</span>` : ''}
            </div>
            <button type="button" class="v2-btn-icon" data-v2-action="clear-draft-preview" aria-label="Quitar vista previa">✕</button>
          </div>
        </div>
      `);
    } else {
      parts.push(`
        <div class="v2-draft-banner is-link">
          <span class="v2-card-avatar">${esc((d.author || d.site || '?').replace(/^@+/, '').charAt(0).toUpperCase())}</span>
          <div class="v2-draft-info">
            <div class="v2-draft-info-top">
              <small>${esc(sourceLine + statusTail)}</small>
              ${d.clean ? '<span class="v2-badge-clean">Sin trackers</span>' : ''}
            </div>
            <strong>${esc(d.title)}</strong>
            ${d.desc ? `<span class="v2-draft-desc">${esc(d.desc)}</span>` : ''}
          </div>
          <button type="button" class="v2-btn-icon" data-v2-action="clear-draft-preview" aria-label="Quitar vista previa">✕</button>
        </div>
      `);
    }
  }
  slot.innerHTML = parts.join('');
}

let activeCtxMenu = null;
let activeCtxBackdrop = null;
let activeCtxScrollAnchor = null;
let activeCtxOpenedAt = 0;

function closeContextMenu() {
  if (activeCtxMenu) { activeCtxMenu.remove(); activeCtxMenu = null; }
  if (activeCtxBackdrop) { activeCtxBackdrop.remove(); activeCtxBackdrop = null; }
  activeCtxScrollAnchor = null;
  activeCtxOpenedAt = 0;
}

// Keep context menu locked to the exact message where it was opened as the feed scrolls
document.addEventListener('scroll', (ev) => {
  if (!activeCtxMenu || !activeCtxScrollAnchor) return;
  const scroller = activeCtxScrollAnchor.scroller;
  if (!scroller || ev.target !== scroller) return;
  const delta = scroller.scrollTop - activeCtxScrollAnchor.startScrollTop;
  const nextTop = activeCtxScrollAnchor.startTop - delta;
  const rect = scroller.getBoundingClientRect();
  if (nextTop < rect.top - 120 || nextTop > rect.bottom + 40) {
    closeContextMenu();
    return;
  }
  activeCtxMenu.style.top = `${nextTop}px`;
}, true);

function getMessageReactionList(m, peerObj) {
  const rows = [];
  Object.entries(m.reactions || {}).filter(([, c]) => c > 0).forEach(([em, c]) => {
    const known = Array.isArray(m.reactionUsers?.[em]) && m.reactionUsers[em].length
      ? m.reactionUsers[em]
      : [m.dir === 'out' ? (appState.user.name || 'Vos') : (peerObj?.name || 'Contacto')];
    known.forEach(who => rows.push({ who, em }));
    for (let k = known.length; k < c; k++) rows.push({ who: peerObj?.name || 'Contacto', em });
  });
  return rows;
}

function openReactionsModal(msgId, filterEm = 'all') {
  const peer = appState.peers.find(p => p.id === appState.activePeerId);
  const list = appState.messages[appState.activePeerId] || [];
  const m = list.find(x => x.id === msgId);
  if (!m) return;
  const rows = getMessageReactionList(m, peer);
  const byEmoji = {};
  rows.forEach(r => { byEmoji[r.em] = (byEmoji[r.em] || 0) + 1; });
  const visible = filterEm === 'all' ? rows : rows.filter(r => r.em === filterEm);

  document.querySelector('#v2-chat-opts-title').textContent = `Reacciones (${rows.length})`;
  document.querySelector('#v2-chat-opts-sub').textContent = peer ? peer.name : 'Detalle por usuario';
  const body = document.querySelector('#v2-chat-opts-body');
  body.innerHTML = `
    <div class="v2-rx-modal-tabs" role="tablist" aria-label="Filtrar reacciones">
      <button type="button" class="v2-rx-modal-tab ${filterEm === 'all' ? 'is-active' : ''}" data-v2-rx-tab="${esc(msgId)}" data-v2-rx-em="all">Todas (${rows.length})</button>
      ${Object.entries(byEmoji).map(([em, cnt]) => `
        <button type="button" class="v2-rx-modal-tab ${filterEm === em ? 'is-active' : ''}" data-v2-rx-tab="${esc(msgId)}" data-v2-rx-em="${esc(em)}">${em} ${cnt}</button>
      `).join('')}
    </div>
    <div class="v2-rx-modal-list">
      ${visible.map(r => `
        <div class="v2-rx-modal-row">
          <div class="v2-rx-modal-who">
            <div class="v2-avatar" style="width:32px;height:32px;font-size:13px;">${esc(r.who.charAt(0).toUpperCase())}</div>
            <div>
              <strong>${esc(r.who)}</strong>
              <small>${r.who === (appState.user.name || 'Vos') ? 'Tu reacción' : 'Integrante verificado E2EE'}</small>
            </div>
          </div>
          <span class="v2-rx-modal-em">${r.em}</span>
        </div>`).join('')}
    </div>`;
  openDialog('v2-chat-options-dialog');
}

function openContextMenu(msgId, x, y) {
  closeContextMenu();
  const list = appState.messages[appState.activePeerId] || [];
  const m = list.find(item => item.id === msgId);
  if (!m) return;
  activeCtxOpenedAt = performance.now();
  const menu = document.createElement('div');
  menu.className = 'v2-ctx-menu';
  menu.dataset.v2CtxFor = msgId;
  menu.setAttribute('role', 'menu');
  const peerObj = appState.peers.find(p => p.id === appState.activePeerId);
  const rxDetailRows = getMessageReactionList(m, peerObj);
  menu.innerHTML = `
    <div class="v2-ctx-emojis">
      ${['👍', '❤️', '😂', '🔥', '👏', '👀'].map(em => `<button type="button" class="v2-qr-btn" data-v2-react="${esc(em)}" data-v2-react-msg="${esc(m.id)}">${em}</button>`).join('')}
    </div>
    ${rxDetailRows.length ? `
      <button type="button" class="v2-ctx-rx-trigger" data-v2-open-rx-modal="${esc(m.id)}">
        <span class="v2-ctx-rx-trigger-left">
          <span class="v2-ctx-rx-avas">${rxDetailRows.slice(0, 3).map(r => `<span class="v2-ctx-rx-ava">${esc(r.who.charAt(0).toUpperCase())}</span>`).join('')}</span>
          <span>${rxDetailRows.length} ${rxDetailRows.length === 1 ? 'reacción' : 'reacciones'}</span>
        </span>
        <span style="color:var(--v2-ink-muted);">›</span>
      </button>` : ''}
    ${appState.pinnedFeedOpen ? `<button type="button" class="v2-ctx-item" data-v2-jump-pin="${esc(m.id)}">${ICONS.external} Ir al mensaje</button>` : ''}
    <button type="button" class="v2-ctx-item" data-v2-ctx-act="reply" data-v2-ctx-id="${esc(m.id)}">${ICONS.reply} Responder</button>
    <button type="button" class="v2-ctx-item" data-v2-ctx-act="pin" data-v2-ctx-id="${esc(m.id)}">${ICONS.pin} ${(appState.peers.find(p => p.id === appState.activePeerId)?.pinnedIds || []).includes(m.id) ? 'Desfijar mensaje' : 'Fijar mensaje'}</button>
    <button type="button" class="v2-ctx-item" data-v2-ctx-act="copy" data-v2-ctx-id="${esc(m.id)}">${ICONS.copy} Copiar</button>
    ${resolveMessageDownloadInfo(m) ? `<button type="button" class="v2-ctx-item" data-v2-ctx-act="download" data-v2-ctx-id="${esc(m.id)}">${ICONS.download} Descargar</button>` : ''}
    ${m.link?.url ? `<a class="v2-ctx-item" href="${esc(m.link.url)}" target="_blank" rel="noopener noreferrer">${ICONS.external} Abrir original</a>` : ''}
    <button type="button" class="v2-ctx-item is-danger" data-v2-ctx-act="delete" data-v2-ctx-id="${esc(m.id)}">${ICONS.trash} Borrar para mí</button>
    ${m.dir === 'out' ? `<button type="button" class="v2-ctx-item is-danger" data-v2-ctx-act="delete-all" data-v2-ctx-id="${esc(m.id)}">${ICONS.trash} Borrar para todos</button>` : ''}
  `;
  const isMobileSheet = window.innerWidth <= 760 || window.matchMedia?.('(pointer: coarse)').matches;
  if (isMobileSheet) {
    menu.classList.add('is-sheet');
    const handle = document.createElement('div');
    handle.className = 'v2-ctx-sheet-handle';
    menu.prepend(handle);
    const backdrop = document.createElement('div');
    backdrop.className = 'v2-ctx-backdrop';
    backdrop.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (performance.now() - activeCtxOpenedAt < 380) return;
      closeContextMenu();
    });
    document.body.append(backdrop, menu);
    activeCtxBackdrop = backdrop;
    activeCtxMenu = menu;
    activeCtxScrollAnchor = null;
    return;
  }
  document.body.append(menu);
  const mw = menu.offsetWidth || 210, mh = menu.offsetHeight || 220;
  let ax = Number(x) || 0, ay = Number(y) || 0;
  if (ax === 0 && ay === 0) {
    const bubRect = document.querySelector(`.v2-msg-row[data-v2-msg-id="${CSS.escape(msgId)}"] .v2-bubble`)?.getBoundingClientRect();
    if (bubRect) {
      ax = Math.max(12, bubRect.right - mw);
      ay = Math.min(window.innerHeight - mh - 12, bubRect.top + 32);
    }
  }
  const left = Math.max(12, Math.min(ax, window.innerWidth - mw - 12));
  const top = Math.max(12, Math.min(ay, window.innerHeight - mh - 12));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  activeCtxMenu = menu;
  const scroller = document.getElementById('v2-stream');
  activeCtxScrollAnchor = scroller ? { scroller, startScrollTop: scroller.scrollTop, startTop: top } : null;
}

document.addEventListener('contextmenu', (e) => {
  const gifWrap = e.target?.closest?.('.v2-gif-tile-wrap');
  const delBtn = gifWrap?.querySelector?.('[data-v2-del-gif]');
  if (gifWrap && delBtn) {
    e.preventDefault();
    closeContextMenu();
    const key = delBtn.dataset.v2DelGif;
    const menu = document.createElement('div');
    menu.className = 'v2-ctx-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = `<button type="button" class="v2-ctx-item is-danger" data-v2-del-gif="${esc(key)}">${ICONS.trash} Eliminar de Recientes</button>`;
    document.body.append(menu);
    const mw = menu.offsetWidth || 210, mh = menu.offsetHeight || 52;
    menu.style.left = `${Math.max(12, Math.min(e.clientX, window.innerWidth - mw - 12))}px`;
    menu.style.top = `${Math.max(12, Math.min(e.clientY, window.innerHeight - mh - 12))}px`;
    activeCtxMenu = menu;
    return;
  }
  const target = e.target?.closest?.('[data-v2-ctx-msg], [data-v2-msg-id]');
  const msgId = target?.dataset?.v2CtxMsg || target?.dataset?.v2MsgId;
  if (!msgId) return;
  e.preventDefault();
  openContextMenu(msgId, e.clientX, e.clientY);
});

// Capture-phase carousel button/peek click handler so Mac desktop clicks NEVER get intercepted by card/QuickLook
document.addEventListener('click', (ev) => {
  const stripStepCap = ev.target?.closest?.('[data-v2-strip-step]');
  if (stripStepCap) {
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    suppressCardClickUntil = performance.now() + 260;
    const strip = stripStepCap.closest('.v2-card-media')?.querySelector('[data-v2-card-strip]');
    if (strip) {
      const dir = Number(stripStepCap.dataset.v2StripStep) >= 0 ? 1 : -1;
      if (typeof strip._viaSpringStep === 'function') {
        strip._viaSpringStep(dir);
      } else {
        strip.scrollBy({ left: dir * Math.max(180, Math.round(strip.clientWidth * 0.78)), behavior: 'smooth' });
      }
    }
    return;
  }
  const cardStepCap = ev.target?.closest?.('[data-v2-card-step]');
  if (!cardStepCap) return;
  ev.preventDefault();
  ev.stopPropagation();
  ev.stopImmediatePropagation();
  suppressCardClickUntil = performance.now() + 300;
  stepCardSlide(cardStepCap.closest('.v2-card-media'), cardStepCap.dataset.v2CardMsg, Number(cardStepCap.dataset.v2CardStep));
}, true);

document.addEventListener('click', ev => {
  const t = ev.target;
  const galFilter = t.closest('[data-v2-gal-filter]');
  if (galFilter) {
    galleryState.filter = galFilter.dataset.v2GalFilter;
    renderSharedGallery();
    return;
  }

  const galMode = t.closest('[data-v2-gal-mode]');
  if (galMode) {
    galleryState.mode = galMode.dataset.v2GalMode;
    try { localStorage.setItem('via_v2_gallery_view', galleryState.mode); } catch {}
    renderSharedGallery();
    return;
  }

  const galOpen = t.closest('[data-v2-gal-open]');
  if (galOpen) {
    const id = galOpen.dataset.v2GalOpen;
    const found = Object.values(appState.messages).flat().find(m => m.id === id);
    if (found?.link) {
      if (hasMessageMultimedia(found)) {
        closeDialog('v2-gallery-dialog');
        openLinkReader(id);
      } else if (/^https?:\/\//i.test(found.link.url || '')) {
        window.open(found.link.url, '_blank', 'noopener,noreferrer');
      } else {
        showToast('Este enlace no contiene multimedia');
      }
    } else if (found?.gif?.src) {
      closeDialog('v2-gallery-dialog');
      openLinkReader(id);
    } else if (found?.file) {
      showToast(`Archivo listo: ${found.file.name} (${found.file.size})`);
    }
    return;
  }

  const cliTabBtn = t.closest('[data-v2-agent-cli-tab]');
  if (cliTabBtn) {
    appState.agentCliClient = cliTabBtn.dataset.v2AgentCliTab || 'claude';
    if (appState.tab === 'agents') renderAgentsTab();
    return;
  }

  const chatOpt = t.closest('[data-v2-chat-opt]');
  if (chatOpt) {
    const kind = chatOpt.dataset.v2ChatOpt;
    const peer = appState.peers.find(p => p.id === appState.activePeerId) || appState.peers[0];
    if (kind === 'group-rooms' && peer) {
      closeDialog('v2-chat-options-dialog');
      appState.newRoomFor = peer.id;
      renderMessages();
      document.querySelector('.v2-new-room-form input')?.focus();
      return;
    }
    if (kind === 'back-opts') {
      openChatOptionsModal();
      return;
    }
    if (kind === 'group-manage' && peer) {
      openChannelManageView(peer);
      return;
    }
    if (kind === 'group-discussion' && peer) {
      openChannelDiscussionView(peer);
      return;
    }
    if (kind === 'group-hooks' && peer && appState.labs === true) {
      openChannelHooksView(peer);
      return;
    }
    if (kind === 'group-recent' && peer) {
      openChannelRecentActionsView(peer);
      return;
    }
    if (kind === 'group-members' && peer) {
      openChannelMembersView(peer);
      return;
    }
    if (kind === 'group-invites' && peer) {
      closeDialog('v2-chat-options-dialog');
      openInviteModal(peer);
      return;
    }
    if (kind === 'group-security' && peer) {
      closeDialog('v2-chat-options-dialog');
      openSecurityModal();
      return;
    }
    if (kind === 'clear-feed' && peer) {
      openClearFeedConfirmView(peer);
      return;
    }
    if (kind === 'confirm-clear-self' && peer) {
      closeDialog('v2-chat-options-dialog');
      executeClearFeed(peer, false);
      return;
    }
    if (kind === 'confirm-clear-all' && peer) {
      closeDialog('v2-chat-options-dialog');
      executeClearFeed(peer, true);
      return;
    }
    closeDialog('v2-chat-options-dialog');
    if (kind === 'edit-peer-avatar' && peer) {
      pickAndCropAvatar({
        title: `Foto de ${peer.name}`,
        onSave: (dataUrl) => {
          savePeerAvatarUrl(peer.id, dataUrl);
          renderCurrentTab();
          updateChrome();
          showToast(`Foto de ${peer.name} actualizada`);
        },
      });
    } else if (kind === 'export-feed' && peer) {
      void exportCurrentFeedZip(peer);
    } else if (kind === 'open-gallery') {
      openSharedGallery('all');
    } else if (kind === 'open-activity') {
      appState.tab = 'overview'; renderCurrentTab();
    } else if (kind === 'open-invite') {
      openInviteModal();
    } else if (kind === 'open-settings-chat') {
      appState.tab = 'settings';
      appState.settingsSection = 'chat';
      appState.settingsMobileDetail = true;
      appState.settingsFromChat = true;
      appState.settingsQuery = '';
      renderCurrentTab();
    } else if (kind === 'backfill' && peer) {
      document.querySelector('#v2-chat-options-dialog')?.close();
      showToast('Pidiendo el historial a este contacto…');
      window.ViaCoreApi?.callCoreAction('chat.backfill', { peerId: peer.id })
        .then(async (r) => {
          await tryLoadLiveState();
          refreshLiveViews();
          showToast(r?.disabled ? 'Ese equipo no comparte su historial' : r?.imported ? `${r.imported} mensajes recuperados` : 'No había mensajes nuevos para recuperar');
        })
        .catch(err => showToast(err?.message || 'No se pudo pedir el historial'));
    } else if (kind === 'delete-channel' && peer && peer.kind === 'space') {
      if (peer.id === 'personal' || peer.id === 'general' || peer.isOfficial || peer.systemGeneral) {
        showToast('El canal principal no se puede eliminar');
        return;
      }
      const otherMembers = (peer.members || []).filter(mb => mb.role !== 'owner' && mb.id !== 'me');
      if (!peer.remote && otherMembers.length > 0) {
        showToast('Sos propietario: antes de salir transferí la propiedad a un Sustituto (Admin) o integrante');
        openChannelMembersView(peer);
        return;
      }
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.delete', { id: peer.id })
          .then(() => {
            appState.peers = appState.peers.filter(p => p.id !== peer.id);
            delete appState.messages[peer.id];
            if (appState.activePeerId === peer.id) appState.activePeerId = appState.peers[0]?.id || null;
            return tryLoadLiveState().then(() => { renderCurrentTab(); showToast(`Saliste de «${peer.name}»`); });
          })
          .catch(err => {
            showToast(err?.message || 'Transferí la propiedad antes de salir del grupo');
            openChannelMembersView(peer);
          });
      } else {
        appState.peers = appState.peers.filter(p => p.id !== peer.id);
        delete appState.messages[peer.id];
        if (appState.activePeerId === peer.id) appState.activePeerId = appState.peers[0]?.id || null;
        renderCurrentTab();
        showToast(`Canal «${peer.name}» eliminado`);
      }
    }
    return;
  }

  const transferOwnerBtn = t.closest('[data-v2-transfer-owner]');
  if (transferOwnerBtn) {
    const newOwnerId = transferOwnerBtn.dataset.v2TransferOwner;
    const chId = transferOwnerBtn.dataset.v2ChId;
    const peer = appState.peers.find(p => p.id === chId);
    const targetMb = peer?.members?.find(m => (m.id || m.peerId) === newOwnerId);
    if (peer && targetMb) {
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.transferOwnership', { id: chId, newOwnerPeerId: newOwnerId })
          .then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === chId);
            if (refreshed) openChannelMembersView(refreshed);
            showToast(`Propiedad transferida a ${targetMb.name}`);
          })
          .catch(err => showToast(err?.message || 'No se pudo transferir la propiedad'));
      } else {
        peer.members.forEach(m => { if (m.role === 'owner') m.role = 'admin'; });
        targetMb.role = 'owner';
        peer.remote = true;
        openChannelMembersView(peer);
        showToast(`Propiedad transferida a ${targetMb.name}`);
      }
    }
    return;
  }

  const chVis = t.closest('[data-v2-ch-vis]');
  if (chVis) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) {
      peer.isPublic = chVis.dataset.v2ChVis === 'public';
      chVis.closest('.v2-segmented')?.querySelectorAll('[data-v2-ch-vis]').forEach(b => b.classList.toggle('is-active', b === chVis));
    }
    return;
  }

  const roleToggle = t.closest('[data-v2-role-toggle]');
  if (roleToggle) {
    ev.stopPropagation();
    const dd = roleToggle.closest('.v2-role-dd');
    const menu = dd?.querySelector('.v2-role-menu');
    const willOpen = Boolean(menu?.hidden);
    document.querySelectorAll('.v2-role-dd.is-open').forEach(el => {
      el.classList.remove('is-open');
      const m = el.querySelector('.v2-role-menu');
      if (m) m.hidden = true;
      el.querySelector('.v2-role-trigger')?.setAttribute('aria-expanded', 'false');
    });
    if (willOpen && dd && menu) {
      dd.classList.add('is-open');
      menu.hidden = false;
      roleToggle.setAttribute('aria-expanded', 'true');
    }
    return;
  }

  const rolePick = t.closest('[data-v2-role-pick]');
  if (rolePick) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const targetId = rolePick.dataset.v2RolePick;
    const nextRole = rolePick.dataset.v2RoleVal;
    const mb = peer?.members?.find(m => String(m.id || m.peerId) === targetId);
    if (mb && nextRole) {
      const nextPerms = resolveMemberRolePreset(nextRole);
      mb.role = nextRole;
      mb.hasException = false;
      mb.permissions = nextPerms;
      openChannelMembersView(peer);
      if (appState.coreConnected && window.ViaCoreApi && !peer.isDemoSandbox && targetId && targetId !== 'me') {
        window.ViaCoreApi.callCoreAction('channel.member.update', {
          id: peer.id,
          peerId: mb.peerId || targetId,
          role: nextRole,
          permissions: nextPerms,
        }).then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id);
            if (refreshed) openChannelMembersView(refreshed);
            showToast(`Rol de ${mb.name} actualizado`);
          })
          .catch(err => showToast(err?.message || 'No se pudo actualizar el rol en el canal'));
      } else {
        showToast(`Rol de ${mb.name} actualizado`);
      }
    }
    return;
  }

  const kickBtn = t.closest('[data-v2-kick-member]');
  if (kickBtn) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    confirmKickMemberId = kickBtn.dataset.v2KickMember;
    editingMemberPermsId = confirmKickMemberId;
    if (peer) openChannelMembersView(peer);
    return;
  }

  const kickCancelBtn = t.closest('[data-v2-kick-cancel]');
  if (kickCancelBtn) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const keepOpenId = kickCancelBtn.dataset.v2KickCancel;
    confirmKickMemberId = null;
    if (keepOpenId && keepOpenId !== '1') editingMemberPermsId = keepOpenId;
    if (peer) openChannelMembersView(peer);
    return;
  }

  const kickConfirmBtn = t.closest('[data-v2-kick-confirm]');
  if (kickConfirmBtn) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const targetId = kickConfirmBtn.dataset.v2KickConfirm;
    const mb = peer?.members?.find(m => String(m.id || m.peerId) === targetId);
    confirmKickMemberId = null;
    editingMemberPermsId = null;
    if (peer && mb) {
      const removedName = mb.name || 'Integrante';
      peer.members = (peer.members || []).filter(m => String(m.id || m.peerId) !== targetId);
      if (peer.subtitle && /\d+\s+integrante/i.test(peer.subtitle)) {
        peer.subtitle = peer.subtitle.replace(/\d+\s+integrantes?/i, `${peer.members.length} ${peer.members.length === 1 ? 'integrante' : 'integrantes'}`);
      }
      openChannelMembersView(peer);
      triggerHaptic(12);
      if (appState.coreConnected && window.ViaCoreApi && !peer.isDemoSandbox && targetId && targetId !== 'me') {
        window.ViaCoreApi.callCoreAction('channel.member.remove', {
          id: peer.id,
          peerId: mb.peerId || targetId,
        }).then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id);
            if (refreshed) openChannelMembersView(refreshed);
            showToast(`${removedName} fue expulsado del grupo`);
          })
          .catch(err => showToast(err?.message || 'No se pudo expulsar al integrante'));
      } else {
        showToast(`${removedName} fue expulsado del grupo`);
      }
    }
    return;
  }

  const toggleMemberPerms = t.closest('[data-v2-toggle-member-perms]');
  if (toggleMemberPerms) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const targetId = toggleMemberPerms.dataset.v2ToggleMemberPerms;
    confirmKickMemberId = null;
    editingMemberPermsId = (editingMemberPermsId === targetId) ? null : targetId;
    if (peer) openChannelMembersView(peer);
    return;
  }

  const memberPermReset = t.closest('[data-v2-member-perm-reset]');
  if (memberPermReset) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const targetId = memberPermReset.dataset.v2MemberPermReset;
    const mb = peer?.members?.find(m => String(m.id || m.peerId) === targetId);
    if (peer && mb) {
      const defaults = resolveChannelDefaultsUi(peer);
      const resetPerms = { ...resolveMemberRolePreset('editor'), ...defaults };
      mb.permissions = resetPerms;
      mb.hasException = false;
      mb.role = deriveUiMemberRole(resetPerms);
      editingMemberPermsId = null;
      openChannelMembersView(peer);
      triggerHaptic(10);
      if (appState.coreConnected && window.ViaCoreApi && !peer.isDemoSandbox && targetId && targetId !== 'me') {
        window.ViaCoreApi.callCoreAction('channel.member.update', {
          id: peer.id,
          peerId: mb.peerId || targetId,
          resetException: true,
        }).then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id);
            if (refreshed) openChannelMembersView(refreshed);
            showToast(`Excepción de ${mb.name} eliminada`);
          })
          .catch(err => showToast(err?.message || 'No se pudo quitar la excepción'));
      } else {
        showToast(`Excepción de ${mb.name} eliminada`);
      }
    }
    return;
  }

  const memberPermSwitch = t.closest('[data-v2-member-perm]');
  if (memberPermSwitch) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const targetId = memberPermSwitch.dataset.v2MemberId;
    const key = memberPermSwitch.dataset.v2MemberPerm;
    const mb = peer?.members?.find(m => String(m.id || m.peerId) === targetId);
    if (peer && mb && key) {
      const wasAdmin = mb.role === 'admin';
      const curPerms = resolveMemberUiPerms(mb);
      const next = !(curPerms[key] !== false);
      const nextPerms = { ...curPerms, [key]: next };
      const nextRole = wasAdmin ? 'admin' : deriveUiMemberRole(nextPerms);
      mb.permissions = nextPerms;
      mb.role = nextRole;
      mb.hasException = !wasAdmin;
      editingMemberPermsId = targetId;
      openChannelMembersView(peer);
      triggerHaptic(10);
      if (appState.coreConnected && window.ViaCoreApi && !peer.isDemoSandbox && targetId && targetId !== 'me') {
        window.ViaCoreApi.callCoreAction('channel.member.update', {
          id: peer.id,
          peerId: mb.peerId || targetId,
          role: nextRole,
          hasException: mb.hasException,
          permissions: nextPerms,
        }).then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id);
            if (refreshed) openChannelMembersView(refreshed);
          })
          .catch(err => showToast(err?.message || 'Confirmá tu identidad o revisá los permisos'));
      }
    }
    return;
  }

  if (!t.closest('.v2-role-dd')) {
    document.querySelectorAll('.v2-role-dd.is-open').forEach(el => {
      el.classList.remove('is-open');
      const m = el.querySelector('.v2-role-menu');
      if (m) m.hidden = true;
    });
  }

  const permSwitch = t.closest('[data-v2-ch-perm]');
  if (permSwitch) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) {
      const key = permSwitch.dataset.v2ChPerm;
      const defaults = resolveChannelDefaultsUi(peer);
      const next = !(defaults[key] !== false);
      defaults[key] = next;
      peer.defaultPermissions = defaults;
      peer.perms = defaults;
      permSwitch.setAttribute('aria-checked', String(next));
      triggerHaptic(10);
      if (appState.coreConnected && window.ViaCoreApi && !peer.isDemoSandbox) {
        window.ViaCoreApi.callCoreAction('channel.update', {
          id: peer.id,
          defaultPermissions: defaults,
        }).then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id);
            if (refreshed) openChannelMembersView(refreshed);
          })
          .catch(err => showToast(err?.message || 'No se pudieron actualizar los permisos generales'));
      }
    }
    return;
  }

  const chToggleSw = t.closest('[data-v2-ch-toggle-switch]');
  if (chToggleSw) {
    const next = chToggleSw.getAttribute('aria-checked') !== 'true';
    chToggleSw.setAttribute('aria-checked', String(next));
    triggerHaptic(10);
    return;
  }

  const hookToggle = t.closest('[data-v2-ch-hook-toggle]');
  if (hookToggle) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) {
      const hid = hookToggle.dataset.v2ChHookToggle;
      const hooks = Array.isArray(peer.hooks) ? peer.hooks.map(h => h.id === hid ? { ...h, enabled: h.enabled === false } : h) : [];
      peer.hooks = hooks;
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, hooks })
          .then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id) || peer;
            openChannelHooksView(refreshed);
            renderMessages();
          })
          .catch(err => showToast(err?.message || 'No se pudo actualizar el hook'));
      } else {
        openChannelHooksView(peer);
        renderMessages();
      }
    }
    return;
  }

  const hookDel = t.closest('[data-v2-ch-hook-del]');
  if (hookDel) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) {
      const hid = hookDel.dataset.v2ChHookDel;
      const hooks = (Array.isArray(peer.hooks) ? peer.hooks : []).filter(h => h.id !== hid);
      peer.hooks = hooks;
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, hooks })
          .then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id) || peer;
            openChannelHooksView(refreshed);
            renderMessages();
            showToast('Hook eliminado');
          })
          .catch(err => showToast(err?.message || 'No se pudo eliminar el hook'));
      } else {
        openChannelHooksView(peer);
        renderMessages();
        showToast('Hook eliminado');
      }
    }
    return;
  }

  const hookFireBtn = t.closest('[data-v2-ch-hook-test], [data-v2-trigger-hook]');
  if (hookFireBtn) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const hid = hookFireBtn.dataset.v2ChHookTest || hookFireBtn.dataset.v2TriggerHook;
    const isTest = Boolean(hookFireBtn.dataset.v2ChHookTest);
    if (peer && hid) {
      const hook = (peer.hooks || []).find(h => h.id === hid);
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.hook.trigger', { channelId: peer.id, hookId: hid, test: isTest })
          .then(res => tryLoadLiveState().then(() => res))
          .then(res => {
            const label = hook?.label || 'Hook';
            showToast(res?.delivered
              ? `✅ ${label} enviado al webhook (HTTP ${res.status})`
              : `⚡ ${label} disparado y registrado en Acciones recientes`);
          })
          .catch(err => showToast(err?.message || 'No se pudo disparar el hook'));
      } else {
        showToast(`⚡ ${hook?.label || 'Hook'} disparado`);
      }
    }
    return;
  }

  const addPeerToCh = t.closest('[data-v2-add-peer-to-ch]');
  if (addPeerToCh) {
    const peerIdToAdd = addPeerToCh.dataset.v2AddPeerToCh;
    const chId = addPeerToCh.dataset.v2ChId;
    const chPeer = appState.peers.find(p => p.id === chId);
    const devPeer = appState.peers.find(p => p.id === peerIdToAdd);
    if (chPeer && devPeer) {
      const existingIds = (chPeer.members || []).map(m => m.peerId || m.id).filter(x => x && x !== 'me');
      const nextPeerIds = [...new Set([...existingIds, peerIdToAdd])];
      if (appState.coreConnected && window.ViaCoreApi) {
        addPeerToCh.disabled = true;
        addPeerToCh.textContent = 'Agregando…';
        window.ViaCoreApi.callCoreAction('channel.configure', { id: chId, peerIds: nextPeerIds })
          .then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === chId) || chPeer;
            if (!refreshed.members) refreshed.members = [];
            if (!refreshed.members.some(m => (m.peerId || m.id) === peerIdToAdd)) {
              refreshed.members.push({ id: peerIdToAdd, peerId: peerIdToAdd, name: devPeer.name, handle: devPeer.handle || 'Equipo vinculado', role: 'editor' });
            }
            openChannelMembersView(refreshed);
            showToast(`${devPeer.name} invitado a ${refreshed.name} (E2EE)`);
          })
          .catch(err => {
            addPeerToCh.disabled = false;
            addPeerToCh.textContent = '+ Agregar';
            showToast(err?.message || 'No se pudo agregar al canal');
          });
      } else {
        if (!chPeer.members) chPeer.members = [];
        chPeer.members.push({ id: peerIdToAdd, name: devPeer.name, handle: devPeer.handle || 'Equipo vinculado', role: 'editor' });
        openChannelMembersView(chPeer);
        showToast(`${devPeer.name} agregado al canal`);
      }
    }
    return;
  }

  const chAct = t.closest('[data-v2-ch-action]')?.dataset.v2ChAction;
  if (chAct) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (!peer) return;
    if (chAct === 'save-channel') {
      const nextName = document.getElementById('v2-ch-name')?.value.trim();
      const nextDesc = document.getElementById('v2-ch-desc')?.value.trim() || '';
      const nextWelcome = document.getElementById('v2-ch-welcome')?.value.trim() || '';
      const isBroadcast = document.getElementById('v2-ch-broadcast')?.getAttribute('aria-checked') !== 'false';
      const rxEnabled = document.getElementById('v2-ch-rx-enabled')?.getAttribute('aria-checked') !== 'false';
      const rxRaw = document.getElementById('v2-ch-rx-emojis')?.value.trim() || '';
      const rxEmojis = rxRaw ? rxRaw.split(/\s+/).filter(Boolean).slice(0, 16) : ['❤️', '🔥', '👏', '⚡', '🎉', '🙏'];
      const visibility = peer.isPublic ? 'public' : 'private';
      if (!nextName) { showToast('El canal necesita un nombre'); return; }
      const payload = {
        id: peer.id,
        name: nextName,
        description: nextDesc,
        visibility,
        broadcastMode: isBroadcast,
        welcomeMessage: nextWelcome,
        reactions: { enabled: rxEnabled, allowCustom: true, emojis: rxEmojis },
      };
      const applyLocal = () => {
        peer.name = nextName;
        peer.description = nextDesc;
        peer.visibility = visibility;
        peer.broadcastMode = isBroadcast;
        peer.welcomeMessage = nextWelcome;
        peer.reactions = payload.reactions;
        peer.subtitle = nextDesc || (peer.isPublic ? 'Canal público' : 'Canal privado E2EE');
        closeDialog('v2-chat-options-dialog');
        renderMessages();
        showToast(`Canal «${peer.name}» actualizado`);
      };
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.update', payload)
          .then(() => tryLoadLiveState())
          .then(() => {
            closeDialog('v2-chat-options-dialog');
            renderMessages();
            showToast(`Canal «${nextName}» guardado`);
          })
          .catch(err => showToast(err?.message || 'No se pudo guardar el canal'));
      } else {
        applyLocal();
      }
    } else if (chAct === 'save-discussion') {
      const sel = document.getElementById('v2-ch-discussion-select')?.value || null;
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, discussionGroupId: sel })
          .then(() => tryLoadLiveState())
          .then(() => {
            closeDialog('v2-chat-options-dialog');
            renderMessages();
            showToast(sel ? 'Grupo de conversación vinculado' : 'Grupo de conversación desvinculado');
          })
          .catch(err => showToast(err?.message || 'No se pudo vincular el grupo'));
      } else {
        peer.discussionGroupId = sel;
        closeDialog('v2-chat-options-dialog');
        renderMessages();
        showToast(sel ? 'Grupo de conversación vinculado' : 'Grupo de conversación desvinculado');
      }
    } else if (chAct === 'create-discussion-group') {
      const groupName = `Comentarios · ${peer.name}`.slice(0, 60);
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.create', {
          name: groupName,
          description: `Grupo de conversación y comentarios para ${peer.name}`,
          visibility: peer.isPublic ? 'public' : 'private',
          broadcastMode: false,
          defaultRole: 'editor',
        })
          .then(created => {
            const newId = created?.id || created?.channel?.id;
            if (!newId) throw new Error('No se recibió el ID del grupo creado');
            return window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, discussionGroupId: newId });
          })
          .then(() => tryLoadLiveState())
          .then(() => {
            closeDialog('v2-chat-options-dialog');
            renderMessages();
            showToast(`Grupo «${groupName}» creado y vinculado`);
          })
          .catch(err => showToast(err?.message || 'No se pudo crear el grupo de conversación'));
      } else {
        const newId = `disc_${Date.now().toString(36)}`;
        appState.peers.push({ id: newId, name: groupName, subtitle: 'Grupo de conversación', kind: 'space', broadcastMode: false, online: true });
        peer.discussionGroupId = newId;
        closeDialog('v2-chat-options-dialog');
        renderMessages();
        showToast(`Grupo «${groupName}» creado y vinculado`);
      }
    } else if (chAct === 'add-hook') {
      const kind = document.getElementById('v2-hook-kind')?.value || 'donation';
      const label = document.getElementById('v2-hook-label')?.value.trim()
        || (kind === 'donation' ? 'Donación' : kind === 'stream_alert' ? 'Alerta en stream' : kind === 'paid_subscription' ? 'Suscripción VIP' : 'Reacción custom');
      const amountHint = document.getElementById('v2-hook-amount')?.value.trim() || '';
      const triggerEmoji = document.getElementById('v2-hook-emoji')?.value.trim() || '🎁';
      const webhookUrl = document.getElementById('v2-hook-url')?.value.trim() || '';
      if (webhookUrl && !/^https?:\/\/.+/i.test(webhookUrl)) {
        showToast('La URL del webhook debe empezar con http:// o https://');
        return;
      }
      const nextHooks = [
        ...(Array.isArray(peer.hooks) ? peer.hooks : []),
        { id: `hk_${Date.now().toString(36)}`, kind, label, enabled: true, webhookUrl, amountHint, triggerEmoji },
      ];
      if (appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('channel.update', { id: peer.id, hooks: nextHooks })
          .then(() => tryLoadLiveState())
          .then(() => {
            const refreshed = appState.peers.find(p => p.id === peer.id) || peer;
            openChannelHooksView(refreshed);
            renderMessages();
            showToast(`Hook «${label}» guardado`);
          })
          .catch(err => showToast(err?.message || 'No se pudo guardar el hook'));
      } else {
        peer.hooks = nextHooks;
        openChannelHooksView(peer);
        renderMessages();
        showToast(`Hook «${label}» guardado`);
      }
    } else if (chAct === 'open-invite-gen') {
      closeDialog('v2-chat-options-dialog');
      openInviteModal(peer);
    } else if (chAct === 'copy-link') {
      const joinUrl = `${location.origin}/?channel=${encodeURIComponent(peer.id)}${peer.publicToken ? `&token=${encodeURIComponent(peer.publicToken)}` : ''}`;
      navigator.clipboard?.writeText(joinUrl).catch(() => {});
      showToast('Enlace del canal copiado');
    } else if (chAct === 'add-member') {
      document.querySelector('#v2-chat-options-dialog')?.close();
      openInviteModal(peer.id);
    }
    return;
  }

  const tabBtn = t.closest('[data-v2-tab], [data-v2-tab-jump]');
  if (tabBtn) {
    appState.tab = tabBtn.dataset.v2Tab || tabBtn.dataset.v2TabJump;
    if (appState.tab === 'settings') {
      appState.settingsMobileDetail = false;
      appState.settingsFromChat = false;
    }
    document.querySelector('#v2-user-popover')?.hidePopover?.();
    closeDialog('v2-command-dialog');
    renderCurrentTab();
    return;
  }

  const jumpPeer = t.closest('[data-v2-jump-peer]');
  if (jumpPeer) {
    const id = jumpPeer.dataset.v2JumpPeer;
    const peer = appState.peers.find(p => p.id === id);
    if (peer) peer.unread = 0;
    appState.activePeerId = id;
    appState.tab = 'messages';
    document.querySelector('#v2-notif-popover')?.hidePopover?.();
    closeDialog('v2-command-dialog');
    renderCurrentTab();
    return;
  }

  const selRoom = t.closest('[data-v2-select-room]');
  if (selRoom) {
    const id = selRoom.dataset.v2SelectRoom;
    const peer = appState.peers.find(p => p.id === id);
    if (peer) peer.unread = 0;
    appState.activePeerId = id;
    appState.roomByPeer[id] = selRoom.dataset.v2Room || '';
    appState.pinnedFeedOpen = false;
    if (selRoom.dataset.v2CloseDialog) closeDialog('v2-chat-options-dialog');
    renderCurrentTab();
    return;
  }

  const crewCmd = t.closest('[data-v2-crew-cmd]');
  if (crewCmd) {
    const code = crewCmd.dataset.v2CrewCode;
    if (code) appState.crewDone.set(code, '✅ Aprobado desde Vía');
    if (crewCmd.dataset.v2CloseDialog || code) closeDialog('v2-chat-options-dialog');
    // Commands always go to the assistant's main room, where the coordinator listens.
    appState.roomByPeer[crewCmd.dataset.v2CrewPeer] = '';
    void sendCrewCommand(crewCmd.dataset.v2CrewPeer, crewCmd.dataset.v2CrewCmd);
    return;
  }

  // Approval card: Aprobar asks who is there first (confirmOwnerIdentity), then sends "/aprobar CODE" from the
  // account into the channel; cancelling sends nothing. Rechazar sends "/rechazar CODE".
  const apprMore = t.closest('[data-v2-appr-more]');
  if (apprMore) {
    // "Ver todo": the whole text opens in place (in the thread or the team panel) and counts as read.
    (appState.expandedMsgs || (appState.expandedMsgs = new Set())).add(apprMore.dataset.v2ApprMore);
    apprMore.closest('.v2-appr')?.querySelector('.v2-appr-read')?.classList.remove('is-scroll');
    markApprovalRead(apprMore.dataset.v2ApprCode);
    apprMore.remove();
    return;
  }
  const apprBtn = t.closest('[data-v2-appr-approve], [data-v2-appr-reject]');
  if (apprBtn) {
    const approve = apprBtn.hasAttribute('data-v2-appr-approve');
    const code = approve ? apprBtn.dataset.v2ApprApprove : apprBtn.dataset.v2ApprReject;
    const peerId = apprBtn.dataset.v2CrewPeer;
    if (!/^(?:[0-9A-F]{6}|[A-Z2-7]{10})$/.test(code || '') || approvalInFlight || apprBtn.disabled) return;
    const card = (appState.messages[peerId] || []).find(x => x.id === apprBtn.dataset.v2ApprMsg && x.card?.code === code)?.card;
    if (!card) return;
    approvalInFlight = true;
    const buttons = [...(apprBtn.closest('.v2-appr-actions')?.querySelectorAll('button') || [])];
    buttons.forEach(b => { b.disabled = true; });
    void (async () => {
      try {
        if (approve && !(await confirmOwnerIdentity(`aprobar: ${apprBtn.dataset.v2ApprTitle || code}`))) {
          buttons.forEach(b => { b.disabled = false; });
          return;
        }
        // Commands always go to the assistant's main room, where the coordinator listens.
        appState.roomByPeer[peerId] = '';
        const hash = await window.ViaRoomsUi.approvalHash(card);
        if (await sendCrewCommand(peerId, `/${approve ? 'aprobar' : 'rechazar'} ${code} #${hash}`)) {
          appState.crewDone.set(code, approve ? '✅ Aprobaste' : '❌ Rechazaste');
          closeDialog('v2-chat-options-dialog');
        }
        renderMessages({ preserveScroll: true });
      } finally { approvalInFlight = false; }
    })();
    return;
  }

  // Answering an agent's question (human in the loop): the answer goes to the room of the agent who asked.
  const crewStop = t.closest('[data-v2-crew-stop]');
  if (crewStop) {
    crewStop.disabled = true;
    crewStop.lastChild.textContent = 'Deteniendo…';
    sendCrewCommand(crewStop.dataset.v2CrewPeer, crewStop.dataset.v2CrewStop, crewStop.dataset.v2Room || '');
    return;
  }
  const crewAnswer = t.closest('[data-v2-crew-answer], [data-v2-crew-answer-multi]');
  if (crewAnswer) {
    const room = crewAnswer.dataset.v2Room || '';
    let text = crewAnswer.dataset.v2CrewAnswer || '';
    if (crewAnswer.dataset.v2CrewAnswerMulti) {
      text = [...crewAnswer.closest('.v2-crew-card').querySelectorAll('input[type=checkbox]:checked')].map(i => i.value).join(', ');
      if (!text) { showToast('Elegí al menos una opción'); return; }
    }
    appState.roomByPeer[crewAnswer.dataset.v2CrewPeer] = room;
    void sendCrewCommand(crewAnswer.dataset.v2CrewPeer, text, room);
    return;
  }

  // Command chips in the team panel: open the expert's room and leave "/cmd " ready in the composer.
  const crewFill = t.closest('[data-v2-crew-fill]');
  if (crewFill) {
    closeDialog('v2-chat-options-dialog');
    appState.roomByPeer[crewFill.dataset.v2CrewPeer] = crewFill.dataset.v2Room || '';
    renderCurrentTab();
    requestAnimationFrame(() => {
      const inp = document.querySelector('#v2-compose-input');
      if (!inp) return;
      inp.value = crewFill.dataset.v2CrewFill;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus({ preventScroll: true });
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    return;
  }

  const crewDismiss = t.closest('[data-v2-crew-dismiss]');
  if (crewDismiss) {
    appState.crewDone.set(crewDismiss.dataset.v2CrewDismiss, 'Ignorado (vence solo)');
    renderMessages({ preserveScroll: true });
    return;
  }

  const selPeer = t.closest('[data-v2-select-peer]');
  if (selPeer) {
    const id = selPeer.dataset.v2SelectPeer;
    const peer = appState.peers.find(p => p.id === id);
    if (peer) peer.unread = 0;
    appState.activePeerId = id;
    appState.pinnedFeedOpen = false;
    // Opening an assistant channel swaps the chats column for its team.
    appState.teamViewFor = roomsInfoFor(peer)?.kind === 'assistant' ? id : '';
    renderCurrentTab();
    return;
  }

  const filterBtn = t.closest('[data-v2-filter]');
  if (filterBtn) {
    appState.filter = filterBtn.dataset.v2Filter;
    renderMessages();
    return;
  }

  const themeBtn = t.closest('[data-v2-theme]');
  if (themeBtn) {
    setTheme(themeBtn.dataset.v2Theme);
    if (appState.tab === 'settings') renderSettings();
    return;
  }

  const readableBtn = t.closest('[data-v2-readable-set]');
  if (readableBtn) {
    setReadable(readableBtn.dataset.v2ReadableSet === 'on');
    if (appState.tab === 'settings') renderSettings();
    return;
  }

  const paletteBtn = t.closest('[data-v2-palette]');
  if (paletteBtn) {
    setPalette(paletteBtn.dataset.v2Palette);
    if (appState.tab === 'settings') renderSettings();
    showToast(`Paleta: ${paletteBtn.dataset.v2Palette === 'blue' ? 'Nórdica' : paletteBtn.dataset.v2Palette === 'amber' ? 'Ámbar' : 'Lima'}`);
    return;
  }

  const videoLangBtn = t.closest('[data-v2-video-lang]');
  if (videoLangBtn) {
    const nextLang = String(videoLangBtn.dataset.v2VideoLang || 'auto').toLowerCase();
    appState.videoLang = nextLang;
    try { localStorage.setItem('via_v2_video_lang', nextLang); } catch {}
    if (appState.tab === 'settings') renderSettings();
    showToast(`Idioma de video y CC: ${VIDEO_SUBTITLE_LANG_MAP[nextLang] || nextLang.toUpperCase()}`);
    return;
  }

  const openRxModal = t.closest('[data-v2-open-rx-modal]');
  if (openRxModal) {
    ev.stopPropagation();
    closeContextMenu();
    openReactionsModal(openRxModal.dataset.v2OpenRxModal, 'all');
    return;
  }
  const rxTab = t.closest('[data-v2-rx-tab]');
  if (rxTab) {
    openReactionsModal(rxTab.dataset.v2RxTab, rxTab.dataset.v2RxEm);
    return;
  }

  const agentPrompt = t.closest('[data-v2-agent-prompt]');
  if (agentPrompt) {
    const inp = document.querySelector('#v2-compose-input');
    if (inp) {
      inp.value = agentPrompt.dataset.v2AgentPrompt;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus({ preventScroll: true });
    }
    return;
  }

  const expandBtn = t.closest('[data-v2-expand-msg]');
  if (expandBtn) {
    const set = appState.expandedMsgs || (appState.expandedMsgs = new Set());
    const id = expandBtn.dataset.v2ExpandMsg;
    if (set.has(id)) set.delete(id); else set.add(id);
    renderMessages({ preserveScroll: true });
    return;
  }

  const openCtxBtn = t.closest('[data-v2-open-ctx]');
  if (openCtxBtn) {
    ev.stopPropagation();
    ev.preventDefault();
    const msgId = openCtxBtn.dataset.v2OpenCtx;
    if (activeCtxMenu?.dataset?.v2CtxFor === msgId) {
      closeContextMenu();
      return;
    }
    const r = openCtxBtn.getBoundingClientRect();
    openContextMenu(msgId, r.right - 220, r.bottom + 6);
    return;
  }

  // Invite directory add (@handle or pasted Vía URL)
  const invAdd = t.closest('[data-v2-inv-add]');
  if (invAdd) {
    const rawQuery = (inviteGenState.dirQuery || '').trim();
    const clean = invAdd.dataset.v2InvAdd.replace(/^@/, '').trim();
    const targetPeer = inviteGenState.targetPeerId ? appState.peers.find(p => p.id === inviteGenState.targetPeerId) : null;
    if (!targetPeer && appState.coreConnected && window.ViaCoreApi && /^via:\/\//i.test(rawQuery)) {
      window.ViaCoreApi.callCoreAction('pair.start', { url: rawQuery }).then(async () => {
        inviteGenState.dirQuery = '';
        await tryLoadLiveState();
        renderInviteModalBody();
        renderCurrentTab();
        showToast('Solicitud de vinculación enviada · Confirmá el código en ambos equipos');
      }).catch(err => {
        if (!err?.handledByStepUp) showToast(err?.message || 'No se pudo iniciar la vinculación con ese enlace');
      });
      return;
    }
    if (targetPeer && clean) {
      targetPeer.members = targetPeer.members || [];
      if (!targetPeer.members.some(m => m.handle.toLowerCase() === `@${clean.toLowerCase()}`)) {
        targetPeer.members.push({ id: `mb_${Date.now()}`, name: clean, handle: `@${clean}`, role: inviteGenState.role || 'editor' });
        targetPeer.subtitle = `${targetPeer.isPublic ? 'Canal público' : 'Canal privado E2EE'} · ${targetPeer.members.length} integrantes`;
      }
      showToast(`@${clean} agregado a ${targetPeer.name}`);
    } else if (clean) {
      void addContactByHandle(clean);
    }
    inviteGenState.dirQuery = '';
    renderInviteModalBody();
    return;
  }

  // Invite link + QR generator interactions
  const invScope = t.closest('[data-v2-inv-scope]');
  if (invScope) { inviteGenState.dirScope = invScope.dataset.v2InvScope; renderInviteModalBody(); return; }
  const invMode = t.closest('[data-v2-inv-mode]');
  if (invMode) { inviteGenState.mode = invMode.dataset.v2InvMode; renderInviteModalBody(); return; }
  const invTtl = t.closest('[data-v2-inv-ttl]');
  if (invTtl) { inviteGenState.ttl = invTtl.dataset.v2InvTtl; renderInviteModalBody(); return; }
  const invUses = t.closest('[data-v2-inv-uses]');
  if (invUses) { inviteGenState.uses = Number(invUses.dataset.v2InvUses); renderInviteModalBody(); return; }
  const invRole = t.closest('[data-v2-inv-role]');
  if (invRole) { inviteGenState.role = invRole.dataset.v2InvRole; renderInviteModalBody(); return; }
  const invRevoke = t.closest('[data-v2-inv-revoke]');
  if (invRevoke) {
    ev.stopPropagation();
    const tok = invRevoke.dataset.v2InvRevoke;
    inviteGenState.activeLinks = inviteGenState.activeLinks.filter(x => x.token !== tok);
    if (inviteGenState.selectedToken === tok) inviteGenState.selectedToken = null;
    renderInviteModalBody();
    showToast('Enlace de invitación revocado');
    return;
  }
  const invSelect = t.closest('[data-v2-inv-select]');
  if (invSelect) {
    inviteGenState.selectedToken = invSelect.dataset.v2InvSelect;
    renderInviteModalBody();
    return;
  }
  const pairRejectBtn = t.closest('[data-v2-pair-reject]');
  if (pairRejectBtn) {
    const pairId = String(pairRejectBtn.dataset.v2PairReject || '');
    if (pairId) {
      (appState._dismissedPairingIds || (appState._dismissedPairingIds = new Set())).add(pairId);
      appState.pairings = (appState.pairings || []).filter(p => p.id !== pairId);
      if (window.ViaCoreApi && appState.coreConnected) {
        window.ViaCoreApi.callCoreAction('pair.reject', { id: pairId }).catch(() => {});
      }
      renderMessages({ preserveScroll: true });
      showToast('Solicitud descartada');
    }
    return;
  }
  const pairAcceptBtn = t.closest('[data-v2-pair-accept]');
  if (pairAcceptBtn && window.ViaCoreApi) {
    const [pairId, code] = String(pairAcceptBtn.dataset.v2PairAccept || '').split('::');
    if (pairId && code) {
      window.ViaCoreApi.callCoreAction('pair.accept', { id: pairId, code }).then(async () => {
        await tryLoadLiveState();
        renderInviteModalBody();
        renderCurrentTab();
        showToast('Equipo vinculado con éxito');
      }).catch(err => {
        if (!err?.handledByStepUp) showToast(err?.message || 'Confirmá tu identidad para aprobar la vinculación');
      });
    }
    return;
  }
  const invAct = t.closest('[data-v2-inv-act]')?.dataset.v2InvAct;
  if (invAct) {
    if (invAct === 'real-pair-qr') {
      loadRealInviteQr(true);
    } else if (invAct === 'copy-live-link') {
      if (inviteGenState.liveQrUrl) {
        navigator.clipboard?.writeText(inviteGenState.liveQrUrl).catch(() => {});
        showToast('Enlace real copiado al portapapeles');
      }
    } else if (invAct === 'create-link') {
      const tok = makeInviteToken();
      const url = buildInviteUrlForToken(tok);
      const target = inviteGenState.targetPeerId ? (appState.peers.find(p => p.id === inviteGenState.targetPeerId)?.name || 'Canal') : 'Red privada';
      inviteGenState.activeLinks.unshift({ token: tok, url, policy: describeInvitePolicy(), target });
      inviteGenState.selectedToken = tok;
      renderInviteModalBody();
      showToast('Enlace creado · Listo para copiar o compartir QR');
    } else if (invAct === 'new-form') {
      inviteGenState.selectedToken = null;
      renderInviteModalBody();
    } else if (invAct === 'copy-link') {
      const lk = inviteGenState.activeLinks.find(x => x.token === inviteGenState.selectedToken);
      if (lk) {
        navigator.clipboard?.writeText(lk.url).catch(() => {});
        showToast('Enlace copiado al portapapeles');
      }
    } else if (invAct === 'copy-qr') {
      const lk = inviteGenState.activeLinks.find(x => x.token === inviteGenState.selectedToken);
      const imgEl = document.querySelector('#v2-inv-qr-box img');
      const svgEl = document.querySelector('#v2-inv-qr-box svg');
      const copyQrPng = async () => {
        if (imgEl && imgEl.src.startsWith('data:image/png')) {
          const resp = await fetch(imgEl.src);
          const blob = await resp.blob();
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('Código QR copiado como imagen');
          return;
        }
        if (!svgEl) throw new Error('no-svg');
        const xml = new XMLSerializer().serializeToString(svgEl);
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`; });
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 36, 36, 440, 440);
        const blob = await new Promise(res => c.toBlob(res, 'image/png'));
        if (blob && window.ClipboardItem && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('Código QR copiado como imagen');
        } else if (blob) {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `via-qr-${(lk?.token || 'code').slice(0, 6)}.png`;
          a.click();
          showToast('Código QR descargado');
        }
      };
      copyQrPng().catch(() => {
        const fallbackUrl = inviteGenState.liveQrUrl || lk?.url || '';
        if (fallbackUrl) navigator.clipboard?.writeText(fallbackUrl).catch(() => {});
        showToast('Enlace del QR copiado al portapapeles');
      });
    }
    return;
  }

  // Pinned message bar: unpin, open full-width pinned feed, or jump & flash in main feed
  const unpinBtn = t.closest('[data-v2-unpin-msg]');
  if (unpinBtn) {
    ev.stopPropagation();
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const rmId = unpinBtn.dataset.v2UnpinMsg;
    if (peer) {
      peer.pinnedIds = (peer.pinnedIds || []).filter(id => id !== rmId);
      peer.pinnedActiveIdx = Math.max(0, peer.pinnedIds.length - 1);
      peer.pinnedMsgId = peer.pinnedIds[peer.pinnedIds.length - 1] || null;
      if (!peer.pinnedIds.length) appState.pinnedFeedOpen = false;
      renderMessages();
      showToast('Mensaje desfijado');
    }
    return;
  }
  const pinBar = t.closest('[data-v2-pin-bar]');
  if (pinBar) {
    if (pinBar.dataset.v2Swiped === '1') { pinBar.dataset.v2Swiped = ''; return; }
    appState.pinnedFeedOpen = true;
    renderMessages();
    return;
  }
  const jumpPin = t.closest('[data-v2-jump-pin]');
  if (jumpPin) {
    const targetId = jumpPin.dataset.v2JumpPin;
    closeContextMenu();
    closeDialog('v2-chat-options-dialog');
    appState.pinnedFeedOpen = false;
    renderMessages({ focusId: targetId });
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-v2-msg-id="${CSS.escape(targetId)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('is-pin-flash');
        void el.offsetWidth;
        el.classList.add('is-pin-flash');
      }
    });
    return;
  }
  // Tap on a bubble inside the Pinned Feed jumps to that message in the main feed
  const pinItem = t.closest('[data-v2-pin-item]');
  if (pinItem && appState.pinnedFeedOpen && !t.closest('button, a, video, .v2-single-card')) {
    const targetId = pinItem.dataset.v2PinItem;
    appState.pinnedFeedOpen = false;
    renderMessages({ focusId: targetId });
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-v2-msg-id="${CSS.escape(targetId)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('is-pin-flash');
        void el.offsetWidth;
        el.classList.add('is-pin-flash');
      }
    });
    return;
  }

  const ctxAct = t.closest('[data-v2-ctx-act]');
  if (ctxAct) {
    ev.stopPropagation();
    const id = ctxAct.dataset.v2CtxId;
    const kind = ctxAct.dataset.v2CtxAct;
    const list = appState.messages[appState.activePeerId] || [];
    const idx = list.findIndex(x => x.id === id);
    const m = list[idx];
    closeContextMenu();
    if (!m) return;
    if (kind === 'reply') {
      appState.replyTo = { id: m.id, author: m.dir === 'out' ? 'Vos' : (appState.peers.find(p => p.id === appState.activePeerId)?.name || 'Contacto'), text: m.text || m.link?.title || m.file?.name || 'Mensaje' };
      renderDraftSlot();
      document.querySelector('#v2-compose-input')?.focus();
    } else if (kind === 'download') {
      const dl = resolveMessageDownloadInfo(m);
      if (dl) downloadMediaAsset(dl.url, dl.name);
      else showToast('Este mensaje no tiene multimedia descargable');
    } else if (kind === 'pin') {
      const peer = appState.peers.find(p => p.id === appState.activePeerId);
      if (peer) {
        peer.pinnedIds = Array.isArray(peer.pinnedIds) ? peer.pinnedIds : (peer.pinnedMsgId ? [peer.pinnedMsgId] : []);
        const exists = peer.pinnedIds.includes(m.id);
        if (exists) {
          peer.pinnedIds = peer.pinnedIds.filter(id => id !== m.id);
        } else {
          peer.pinnedIds.push(m.id);
        }
        // Keep active green segment at the bottom (latest pinned message)
        peer.pinnedActiveIdx = Math.max(0, peer.pinnedIds.length - 1);
        peer.pinnedMsgId = peer.pinnedIds[peer.pinnedIds.length - 1] || null;
        renderMessages();
        showToast(exists ? 'Mensaje desfijado' : `Mensaje fijado (${peer.pinnedIds.length} en total)`);
      }
    } else if (kind === 'copy') {
      const imgUrl = m.gif?.src || m.sticker?.src || m.image || ((m.file && m.file.previewUrl) ? m.file.previewUrl : '') || '';
      const isAttachedImage = Boolean(imgUrl && (m.gif?.isImage || m.image || m.sticker || m.file || imgUrl.startsWith('/api/file/') || imgUrl.startsWith('data:image/') || imgUrl.startsWith('blob:')));
      if (isAttachedImage) {
        const domImg = document.querySelector(`[data-v2-msg-id="${CSS.escape(m.id)}"] img`);
        copyImageToClipboardUnified(imgUrl, domImg).catch(() => {
          showToast('No se pudo copiar la imagen');
        });
      } else if (imgUrl) {
        const domImg = document.querySelector(`[data-v2-msg-id="${CSS.escape(m.id)}"] img`);
        copyImageToClipboardUnified(imgUrl, domImg).catch(() => {
          navigator.clipboard?.writeText(imgUrl).catch(() => {});
          showToast('Enlace del GIF copiado');
        });
      } else {
        const txt = m.text || m.link?.url || m.link?.title || '';
        navigator.clipboard?.writeText(txt).catch(() => {});
        viaHaptic('light');
        showToast('Copiado al portapapeles');
      }
    } else if (kind === 'delete' || kind === 'delete-all') {
      const targetId = m.id;
      const forEveryone = kind === 'delete-all';
      list.splice(idx, 1);
      const activeP = appState.peers.find(p => p.id === appState.activePeerId);
      if (activeP) {
        const last = list[list.length - 1];
        activeP.preview = last?.decision?.title || last?.text || last?.link?.title || '';
        activeP.lastTime = last?.time || '';
      }
      renderMessages();
      if (appState.coreConnected && window.ViaCoreApi && targetId) {
        window.ViaCoreApi.callCoreAction('chat.delete', { id: targetId, forEveryone })
          .then(() => tryLoadLiveState())
          .then(() => { renderMessages(); showToast(forEveryone ? 'Mensaje borrado para todos' : 'Mensaje borrado para vos'); })
          .catch(err => showToast(err?.message || 'No se pudo borrar el mensaje'));
      } else {
        showToast(forEveryone ? 'Mensaje borrado para todos' : 'Mensaje borrado para vos');
      }
    }
    return;
  }

  if (activeCtxMenu && !t.closest('.v2-ctx-menu') && (performance.now() - activeCtxOpenedAt > 250)) closeContextMenu();

  // Click outside partial sheets/popups (e.g. on the feed) contracts & hides them cleanly
  if (appState.emojiTrayOpen && pickerState.mode !== 'dock' && !t.closest('#v2-compose-form, #v2-picker-side-host, .v2-ctx-menu')) {
    closePickerSmooth();
  }
  if (voiceState.open && voiceState.mode === 'idle' && !t.closest('#v2-compose-form')) {
    stopVoiceSession(false);
    document.querySelector('[data-v2-action="toggle-voice"]')?.classList.remove('is-active');
  }
  // Backdrop click on any open non-fullscreen <dialog> closes it
  if (t.tagName === 'DIALOG' && t.open) {
    const rect = t.getBoundingClientRect();
    const inside = ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom;
    if (!inside) t.close();
  }

  const reactBtn = t.closest('[data-v2-react]');
  if (reactBtn) {
    ev.stopPropagation();
    closeContextMenu();
    triggerReaction(reactBtn.dataset.v2ReactMsg, reactBtn.dataset.v2React, reactBtn);
    return;
  }

  // In-place card carousel update (NO full re-render, NO scroll jump!)
  const cardStep = t.closest('[data-v2-card-step]');
  if (cardStep) {
    ev.stopPropagation();
    ev.preventDefault();
    stepCardSlide(cardStep.closest('.v2-card-media'), cardStep.dataset.v2CardMsg, Number(cardStep.dataset.v2CardStep));
    return;
  }

  if (t.closest('[data-v2-picker-fs]')) {
    pickerState.full = !pickerState.full;
    renderEmojiPickerPanel();
    return;
  }

  const voiceTab = t.closest('[data-v2-voice-tab]');
  if (voiceTab) {
    const nextTab = voiceTab.dataset.v2VoiceTab;
    voiceState.tab = nextTab;
    try { localStorage.setItem('via_v2_voice_tab', nextTab); } catch {}
    if (voiceState.mode !== 'idle') stopVoiceTracksOnly();
    voiceState.mode = 'idle';
    renderVoiceBar();
    return;
  }

  const voiceCmd = t.closest('[data-v2-voice]')?.dataset.v2Voice;
  if (voiceCmd) {
    if (voiceCmd === 'cancel' || voiceCmd === 'stop-dictate') {
      stopVoiceSession('cancel');
    } else if (voiceCmd === 'send-audio') {
      stopVoiceSession('send');
    } else if (voiceCmd === 'stop-to-preview') {
      stopVoiceSession('preview');
    } else if (voiceCmd === 'toggle-once') {
      voiceState.viewOnce = !voiceState.viewOnce;
      triggerHaptic(8);
      renderVoiceBar();
      showToast(voiceState.viewOnce ? '① Nota de voz: ver una sola vez' : 'Nota de voz normal');
    } else if (voiceCmd === 'switch-dictate') {
      stopVoiceTracksOnly();
      voiceState.tab = 'dictate';
      voiceState.mode = 'idle';
      voiceState.locked = false;
      renderVoiceBar();
      startVoiceDictation();
    } else if (voiceCmd === 'send-preview') {
      sendVoicePreviewNow();
    } else if (voiceCmd === 'preview-toggle' && voiceState.preview?.url) {
      if (!voiceState.previewAudio) {
        const a = new Audio(voiceState.preview.url);
        voiceState.previewAudio = a;
        a.addEventListener('timeupdate', () => {
          const fill = document.getElementById('v2-audio-preview-fill');
          const durEl = document.getElementById('v2-audio-preview-dur');
          if (fill && a.duration > 0) fill.style.width = `${Math.min(100, (a.currentTime / a.duration) * 100).toFixed(1)}%`;
          if (durEl) durEl.textContent = formatVideoTime(a.currentTime);
        });
        a.addEventListener('ended', () => {
          voiceState.previewPlaying = false;
          const btnEl = document.getElementById('v2-audio-preview-play');
          const fill = document.getElementById('v2-audio-preview-fill');
          const durEl = document.getElementById('v2-audio-preview-dur');
          if (btnEl) btnEl.textContent = '▶';
          if (fill) fill.style.width = '0%';
          if (durEl && voiceState.preview?.duration) durEl.textContent = voiceState.preview.duration;
        });
      }
      const btnEl = document.getElementById('v2-audio-preview-play');
      if (voiceState.previewPlaying) {
        voiceState.previewAudio.pause();
        voiceState.previewPlaying = false;
        if (btnEl) btnEl.textContent = '▶';
      } else {
        voiceState.previewAudio.play().catch(() => {});
        voiceState.previewPlaying = true;
        if (btnEl) btnEl.textContent = '❚❚';
      }
    } else if (voiceCmd === 'dictate') {
      startVoiceDictation();
    } else if (voiceCmd === 'record') {
      startVoiceRecording();
    }
    return;
  }

  const camQ = t.closest('[data-v2-cam-q]');
  if (camQ && !cameraState.recording) {
    cameraState.quality = camQ.dataset.v2CamQ;
    try { localStorage.setItem('via_v2_cam_quality', cameraState.quality); } catch {}
    openLiveCamera(true);
    return;
  }

  const camMode = t.closest('[data-v2-cam-mode]');
  if (camMode && !cameraState.recording) {
    cameraState.mode = camMode.dataset.v2CamMode;
    syncCameraUi();
    return;
  }

  const quickReplyBtn = t.closest('[data-v2-call-reply]');
  if (quickReplyBtn) {
    const txt = String(quickReplyBtn.dataset.v2CallReply || '').trim();
    if (txt) sendIncomingCallQuickReply(txt, false);
    return;
  }

  const callCmd = t.closest('[data-v2-call]')?.dataset.v2Call;
  if (callCmd) {
    if (callCmd === 'accept-incoming') {
      const inc = callState.incoming ? { ...callState.incoming } : null;
      // Answered: Android stops ringing this call, cancels its ring timeout and ignores its later ring pulses.
      if (inc?.callId) { try { window.ViaAndroidApp?.answeringCall?.(inc.callId); } catch {} }
      hideIncomingCallAlert();
      startPeerCall(Boolean(inc?.withVideo), true, { callId: inc?.callId, callerName: inc?.label || inc?.callerName, caller: inc?.caller || null, unscheduled: Boolean(inc?.unscheduled) });
    } else if (callCmd === 'quick-reply-toggle') {
      const sheet = document.getElementById('v2-inc-qr-sheet');
      const trig = document.getElementById('v2-inc-msg-trigger');
      if (sheet) {
        sheet.hidden = !sheet.hidden;
        trig?.setAttribute('aria-expanded', String(!sheet.hidden));
      }
    } else if (callCmd === 'send-custom-reply') {
      const inp = document.getElementById('v2-inc-custom-reply');
      const txt = String(inp?.value || '').trim();
      if (!txt) return;
      if (inp) inp.value = '';
      sendIncomingCallQuickReply(txt, false);
    } else if (callCmd === 'reply-with-audio') {
      sendIncomingCallQuickReply('', true);
    } else if (callCmd === 'reject-incoming') {
      const inc = callState.incoming ? { ...callState.incoming } : null;
      hideIncomingCallAlert();
      sendCallSignal({ type: 'reject', callId: inc?.callId });
      showToast('Llamada rechazada');
    } else if (callCmd === 'hangup') {
      const prevPhase = callState.phase;
      const prevId = callState.callId;
      if (callState.active) logCallEnd('local-hangup', prevId);
      stopCallSession();
      closeDialog('v2-call-dialog');
      if (prevId) sendCallSignal({ type: prevPhase === 'connected' ? 'hangup' : 'cancel', callId: prevId });
      showToast('Llamada finalizada');
    } else if (callCmd === 'float-web') {
      void openWebCallPip();
    } else if (callCmd === 'minimize') {
      callState.minimized = true;
      closeDialog('v2-call-dialog');
      syncCallBarUi();
    } else if (callCmd === 'restore') {
      callState.minimized = false;
      const dlg = document.getElementById('v2-call-dialog');
      if (dlg && !dlg.open) dlg.show();
      syncCallBarUi();
    } else if (callCmd === 'mute') {
      callState.muted = !callState.muted;
      callState.stream?.getAudioTracks?.().forEach(tr => { tr.enabled = !callState.muted; });
      syncCallBarUi();
    } else if (callCmd === 'video') {
      if (callState.videoOn) {
        callState.stream?.getVideoTracks?.().forEach(tr => {
          tr.stop();
          callState.stream.removeTrack(tr);
        });
        callState.videoOn = false;
        attachLocalCallVideo(null);
        syncRtcOutgoingVideoTrack(null);
        document.getElementById('v2-call-state').textContent = 'Llamada de voz P2P activa · E2EE';
        syncCallBarUi();
      } else {
        navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } }).then(vs => {
          const vt = vs.getVideoTracks()[0];
          if (!vt) return;
          if (callState.stream) {
            callState.stream.getVideoTracks().forEach(old => { old.stop(); callState.stream.removeTrack(old); });
            callState.stream.addTrack(vt);
          } else {
            callState.stream = vs;
          }
          callState.videoOn = true;
          attachLocalCallVideo(vt);
          document.getElementById('v2-call-state').textContent = 'Videollamada P2P activa · E2EE';
          syncCallBarUi();
          syncRtcOutgoingVideoTrack(vt);
        }).catch(() => {
          callState.videoOn = false;
          syncCallBarUi();
          showToast('No se pudo activar la cámara');
        });
      }
    } else if (callCmd === 'swap') {
      if (!callState.videoOn) return;
      callState.swapped = !callState.swapped;
      syncCallBarUi();
      triggerHaptic(12);
    } else if (callCmd === 'flip') {
      if (!callState.videoOn) return;
      callState.mirrored = !callState.mirrored;
      callState.facingMode = callState.facingMode === 'user' ? 'environment' : 'user';
      syncCallBarUi();
      triggerHaptic(12);
      // Try switching physical camera on devices with rear+front cameras; fallback keeps mirror toggle
      navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: { exact: callState.facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } } }).then(vs => {
        const vt = vs.getVideoTracks()[0];
        if (!vt) return;
        if (callState.stream) {
          callState.stream.getVideoTracks().forEach(old => { old.stop(); callState.stream.removeTrack(old); });
          callState.stream.addTrack(vt);
        } else {
          callState.stream = vs;
        }
        attachLocalCallVideo(vt);
      }).catch(() => {});
    } else if (callCmd === 'screen') {
      if (Boolean(window.ViaAndroidApp) || /Android/i.test(navigator.userAgent || '')) return;
      if (callState.screenStream) {
        callState.screenStream.getTracks().forEach(tr => tr.stop());
        callState.screenStream = null;
        const rv = document.getElementById('v2-call-remote-video');
        if (rv && !callState.remoteStream) { rv.srcObject = null; rv.hidden = true; }
        if (callState.pc) syncRtcOutgoingVideoTrack(getOutgoingVideoTrack());
        syncCallBarUi();
      } else if (window.viaDesktop?.listDisplaySources && window.viaDesktop?.selectDisplaySource) {
        openDesktopScreenPicker();
      } else {
        startDisplayMediaShare();
      }
    }
    return;
  }

  if (t.closest('#v2-call-pip') || (t.closest('#v2-call-center') && callState.swapped)) return;

  const camCmd = t.closest('[data-v2-cam]')?.dataset.v2Cam;
  if (camCmd) {
    if (camCmd === 'file') {
      closeDialog('v2-camera-dialog');
      document.querySelector('#v2-camera-input')?.click();
    } else if (camCmd === 'shutter' && appState.activePeerId) {
      if (cameraState.mode === 'photo') {
        const v = document.getElementById('v2-camera-video');
        const srcEl = v;
        const sw = v?.videoWidth || 0;
        const sh = v?.videoHeight || 0;
        if (srcEl && sw > 0) {
          const c = document.createElement('canvas');
          c.width = sw; c.height = sh;
          const ctx = c.getContext('2d');
          ctx.translate(c.width, 0); ctx.scale(-1, 1);
          ctx.drawImage(srcEl, 0, 0, c.width, c.height);
          const dataUrl = c.toDataURL('image/jpeg', 0.88);
          const peer = appState.peers.find(p => p.id === appState.activePeerId);
          const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
          const optMsg = {
            id: `cam_${Date.now()}`,
            dir: 'out',
            text: '',
            time: 'Ahora',
            _pending: true,
            _pendingAt: Date.now(),
            gif: { src: dataUrl, title: 'Foto de cámara', isVideo: false },
          };
          list.push(optMsg);
          if (peer) {
            peer.preview = 'Foto de cámara';
            peer.lastTime = 'Ahora';
          }
          if (peer?.isAgent) {
            agentThinkingByPeer.set(peer.id, { since: Date.now(), baselineCount: list.length });
          }
          closeDialog('v2-camera-dialog');
          renderMessages();
          if (appState.coreConnected && !peer?.isDemoSandbox && window.ViaCoreApi && peer) {
            const b64Idx = dataUrl.indexOf(',');
            const rawB64 = b64Idx >= 0 ? dataUrl.slice(b64Idx + 1) : '';
            if (peer.kind === 'space' || peer.kind === 'channel') {
              window.ViaCoreApi.callCoreAction('message.send', {
                channelId: peer.id,
                text: '',
                imageBase64: rawB64,
                imageMime: 'image/jpeg',
                imageName: `foto-camara-${Date.now()}.jpg`,
              })
                .then(res => {
                  delete optMsg._pending;
                  delete optMsg._pendingAt;
                  if (res?.id) optMsg.id = res.id;
                  return tryLoadLiveState().then(() => renderMessages());
                })
                .catch(err => {
                  delete optMsg._pending;
                  delete optMsg._pendingAt;
                  if (peer.isAgent) agentThinkingByPeer.delete(peer.id);
                  renderMessages();
                  showToast(err?.message || 'No se pudo enviar la foto al canal');
                });
            } else if (peer.kind === 'person' && rawB64) {
              window.ViaCoreApi.callCoreAction('peer.send.base64', {
                peerId: peer.id,
                name: `foto-camara-${Date.now()}.jpg`,
                mime: 'image/jpeg',
                base64: rawB64,
              })
                .then(() => {
                  delete optMsg._pending;
                  delete optMsg._pendingAt;
                  showToast(`Foto enviada a ${peer.name}`);
                })
                .catch(err => {
                  delete optMsg._pending;
                  delete optMsg._pendingAt;
                  showToast(err?.message || 'No se pudo enviar la foto');
                });
            }
          } else {
            showToast('Foto enviada');
          }
        }
      } else if (cameraState.recording && cameraState.recorder) {
        const rec = cameraState.recorder;
        cameraState.recording = false;
        clearInterval(cameraState.timer);
        const qLabel = cameraState.quality;
        rec.onstop = () => {
          const blob = new Blob(cameraState.chunks, { type: rec.mimeType || 'video/webm' });
          const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
          const url = URL.createObjectURL(blob);
          const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
          list.push({
            id: `camv_${Date.now()}`, dir: 'out', text: '', time: 'Ahora',
            link: { site: `Cámara · ${qLabel}`, title: `Video (${sizeMb} MB)`, url, image: '', hasVideo: true, videoUrl: url, slides: [{ kind: 'video', src: url, poster: '' }] },
          });
          closeDialog('v2-camera-dialog');
          renderMessages();
          showToast(`Video comprimido enviado (${sizeMb} MB · ${qLabel})`);
        };
        try { rec.stop(); } catch {}
      } else if (cameraState.stream && typeof MediaRecorder !== 'undefined') {
        const prof = CAM_PROFILES[cameraState.quality] || CAM_PROFILES['720p'];
        const mimeType = pickVideoMimeType();
        cameraState.chunks = [];
        const recStream = cameraState.stream;
        const mr = new MediaRecorder(recStream, {
          ...(mimeType ? { mimeType } : {}),
          videoBitsPerSecond: prof.vBps,
          audioBitsPerSecond: prof.aBps,
        });
        mr.ondataavailable = (ev) => { if (ev.data?.size) cameraState.chunks.push(ev.data); };
        cameraState.recorder = mr;
        cameraState.recording = true;
        cameraState.seconds = 0;
        mr.start(250);
        const recTime = document.getElementById('v2-cam-rec-time');
        if (recTime) recTime.textContent = '0:00';
        syncCameraUi();
        cameraState.timer = setInterval(() => {
          cameraState.seconds += 1;
          const mm = Math.floor(cameraState.seconds / 60);
          const ss = String(cameraState.seconds % 60).padStart(2, '0');
          if (recTime) recTime.textContent = `${mm}:${ss}`;
        }, 1000);
      }
    }
    return;
  }

  const pickerTab = t.closest('[data-v2-picker-tab]');
  if (pickerTab) {
    pickerState.tab = pickerTab.dataset.v2PickerTab;
    try { localStorage.setItem('via_v2_picker_tab', pickerState.tab); } catch {}
    pickerState.query = '';
    pickerState.searchOpen = false;
    syncPickerTriggerBtn();
    if (pickerState.tab === 'gif') {
      pickerState.gifScope = defaultGifScope();
      fetchPickerGifs('', pickerState.gifScope);
    } else {
      renderEmojiPickerPanel();
    }
    return;
  }

  if (t.closest('[data-v2-picker-search-open]')) {
    pickerState.searchOpen = true;
    renderEmojiPickerPanel();
    document.querySelector('#v2-picker-search')?.focus();
    return;
  }

  if (t.closest('[data-v2-picker-search-close]')) {
    pickerState.searchOpen = false;
    const hadQ = Boolean(pickerState.query);
    pickerState.query = '';
    if (pickerState.tab === 'gif' && hadQ) fetchPickerGifs('', pickerState.gifScope);
    else renderEmojiPickerPanel();
    return;
  }

  const stickerPack = t.closest('[data-v2-sticker-pack]');
  if (stickerPack) {
    pickerState.stickerPack = stickerPack.dataset.v2StickerPack;
    renderEmojiPickerPanel();
    return;
  }

  const pickerCat = t.closest('[data-v2-picker-cat]');
  if (pickerCat) {
    pickerState.cat = pickerCat.dataset.v2PickerCat;
    renderEmojiPickerPanel();
    return;
  }

  const gifScope = t.closest('[data-v2-gif-scope]');
  if (gifScope) {
    pickerState.gifScope = gifScope.dataset.v2GifScope;
    pickerState.query = '';
    fetchPickerGifs('', pickerState.gifScope);
    return;
  }

  const sendSticker = t.closest('[data-v2-send-sticker]');
  if (sendSticker && appState.activePeerId) {
    const src = sendSticker.dataset.v2SendSticker;
    const title = sendSticker.dataset.v2StickerTitle || 'Sticker';
    const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
    list.push({ id: `st_${Date.now()}`, dir: 'out', text: '', time: 'Ahora', sticker: { src, title } });
    if (pickerState.mode !== 'dock') { appState.emojiTrayOpen = false; pickerState.mode = 'closed'; }
    renderMessages();
    if (coreApi?.isConnected?.()) {
      const peerObj = appState.peers.find(p => p.id === appState.activePeerId);
      const wireText = `✨ ${title}`;
      void coreApi.sendText(appState.activePeerId, wireText, Boolean(peerObj?.isChannel)).catch(() => {});
    }
    return;
  }

  const groupAct = t.closest('[data-v2-group-act]');
  if (groupAct) { void groupAction(groupAct.dataset.v2GroupAct, groupAct); return; }
  const attTarget = t.closest('[data-v2-att-target]');
  if (attTarget) {
    appState.attachTarget = { ...(appState.attachTarget || {}), [appState.activePeerId]: attTarget.dataset.v2AttTarget };
    renderDraftThumbs();
    return;
  }
  const delDraftAtt = t.closest('[data-v2-del-draft-att]');
  if (delDraftAtt) {
    appState.draftAttachments = appState.draftAttachments.filter(a => a.id !== delDraftAtt.dataset.v2DelDraftAtt);
    renderDraftThumbs();
    return;
  }

  const delGif = t.closest('[data-v2-del-gif]');
  if (delGif) {
    ev.stopPropagation();
    ev.preventDefault();
    const key = delGif.dataset.v2DelGif;
    closeContextMenu();
    removeRecentGif(key);
    pickerState.gifItems = pickerState.gifItems.filter(g => (g.blobKey || g.gifUrl || g.previewUrl) !== key);
    const wrap = delGif.closest('.v2-gif-tile-wrap') || document.querySelector(`[data-v2-del-gif="${CSS.escape(key)}"]`)?.closest('.v2-gif-tile-wrap');
    wrap?.remove();
    showToast('GIF eliminado de Recientes');
    return;
  }

  const sendGif = t.closest('[data-v2-send-gif]');
  if (sendGif && appState.activePeerId) {
    const gifUrl = sendGif.dataset.v2SendGif;
    const previewUrl = sendGif.dataset.v2GifPreview || gifUrl;
    const blobKey = sendGif.dataset.v2GifKey || '';
    const isVideo = sendGif.dataset.v2GifVideo === '1';
    const title = sendGif.dataset.v2GifTitle || 'GIF';
    if (blobKey) recordRecentGif({ blobKey, title, isVideo });
    else if (!gifUrl.startsWith('blob:')) recordRecentGif({ gifUrl, previewUrl, title, isVideo });
    const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
    list.push({ id: `g_${Date.now()}`, dir: 'out', text: '', time: 'Ahora', gif: { src: gifUrl, title, isVideo } });
    if (pickerState.mode !== 'dock') { appState.emojiTrayOpen = false; pickerState.mode = 'closed'; }
    renderMessages();
    if (coreApi?.isConnected?.() && /^https?:\/\//i.test(gifUrl)) {
      const peerObj = appState.peers.find(p => p.id === appState.activePeerId);
      void coreApi.sendText(appState.activePeerId, gifUrl, Boolean(peerObj?.isChannel)).catch(() => {});
    }
    return;
  }

  const insertEm = t.closest('[data-v2-insert-emoji]');
  if (insertEm) {
    const em = insertEm.dataset.v2InsertEmoji;
    const inp = document.querySelector('#v2-compose-input');
    if (inp) { inp.value += em; autoGrowCompose(inp); inp.focus(); }
    const fav = EMOJI_CATS[0].list;
    const idx = fav.indexOf(em);
    if (idx > 0) { fav.splice(idx, 1); fav.unshift(em); }
    else if (idx < 0) { fav.unshift(em); if (fav.length > 24) fav.pop(); }
    return;
  }

  const qlFit = t.closest('[data-v2-ql-fit]');
  if (qlFit) {
    readerState.fit = qlFit.dataset.v2QlFit;
    readerState.zoom = 1;
    readerState.panX = 0;
    readerState.panY = 0;
    applyQuickLookView();
    return;
  }

  const qlZoom = t.closest('[data-v2-ql-zoom]');
  if (qlZoom) {
    const val = qlZoom.dataset.v2QlZoom;
    if (val === 'reset') setQuickLookZoom(1);
    else setQuickLookZoom(readerState.zoom + Number(val));
    return;
  }

  const qlTool = t.closest('[data-v2-ql-tool]');
  if (qlTool) {
    const tool = qlTool.dataset.v2QlTool;
    const m = readerState.items[readerState.msgIdx];
    if (tool === 'fullscreen') {
      toggleReaderStageFullscreen();
    } else if (tool === 'details') {
      const dlg = document.getElementById('v2-reader-dialog');
      if (dlg) {
        const open = dlg.classList.toggle('has-details-drawer');
        qlTool.classList.toggle('is-active', open);
        qlTool.setAttribute('aria-pressed', open ? 'true' : 'false');
        if (open) dlg.classList.add('is-hud-active');
        else pulseReaderFullscreenHud(dlg);
      }
    } else if (tool === 'copy' && m?.link) {
      const qlImg = document.querySelector('#v2-ql-stage .v2-ql-img');
      const rawUrl = m.link.url || '';
      if (qlImg) {
        const src = qlImg.currentSrc || qlImg.src || m.link.image || rawUrl;
        copyImageToClipboardUnified(src, qlImg).catch(() => {
          if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
            navigator.clipboard?.writeText(rawUrl).catch(() => {});
            showToast('Enlace copiado');
          } else {
            showToast('No se pudo copiar la imagen');
          }
        });
      } else if (rawUrl) {
        navigator.clipboard?.writeText(rawUrl).catch(() => {});
        viaHaptic('light');
        showToast('Enlace copiado');
      }
    } else if (tool === 'download' && m?.link) {
      const dl = resolveMessageDownloadInfo(m);
      downloadMediaAsset(dl?.url || m.link.videoUrl || m.link.image || m.link.url, dl?.name || 'via-media');
    }
    return;
  }

  const settingsSecBtn = t.closest('[data-v2-settings-sec]');
  if (settingsSecBtn) {
    appState.settingsSection = settingsSecBtn.dataset.v2SettingsSec;
    appState.settingsMobileDetail = true;
    appState.settingsFromChat = false;
    appState.settingsQuery = '';
    viaHaptic('light');
    renderSettings();
    return;
  }

  const qlSlide = t.closest('[data-v2-ql-slide]');
  if (qlSlide) { stepReaderSlide(Number(qlSlide.dataset.v2QlSlide)); return; }

  const qlGoto = t.closest('[data-v2-ql-goto]');
  if (qlGoto) {
    const nextIdx = Number(qlGoto.dataset.v2QlGoto);
    const dir = Math.sign(nextIdx - readerState.slideIdx);
    readerState.slideIdx = nextIdx;
    renderReaderContent(dir, false);
    return;
  }

  const qlMsg = t.closest('[data-v2-ql-msg]');
  if (qlMsg) { stepReaderMessage(Number(qlMsg.dataset.v2QlMsg)); return; }

  const qlJump = t.closest('[data-v2-ql-jump]');
  if (qlJump) {
    const targetId = qlJump.dataset.v2QlJump;
    const sec = targetId ? document.getElementById(targetId) : null;
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const qlHistMenu = t.closest('[data-v2-hist-menu]');
  if (qlHistMenu) {
    readerState.histMenuOpen = !readerState.histMenuOpen;
    renderReaderHistoryBar();
    return;
  }

  const qlHistStep = t.closest('[data-v2-hist-step]');
  if (qlHistStep) {
    const delta = Number(qlHistStep.dataset.v2HistStep) || 0;
    const nextIdx = readerState.trailIdx + delta;
    const entry = readerState.trail[nextIdx];
    if (entry) {
      readerState.trailIdx = nextIdx;
      readerState.histMenuOpen = false;
      const found = readerState.items.findIndex(m => m.id === entry.msgId);
      if (found >= 0) {
        readerState.msgIdx = found;
        readerState.slideIdx = 0;
        renderReaderContent(delta);
        hydrateReaderDetail(readerState.items[found]);
      }
    }
    return;
  }

  const qlHistGoto = t.closest('[data-v2-hist-goto]');
  if (qlHistGoto) {
    const gIdx = Number(qlHistGoto.dataset.v2HistGoto);
    const entry = Number.isFinite(gIdx) ? readerState.trail[gIdx] : null;
    if (entry) {
      const dir = gIdx < readerState.trailIdx ? -1 : 1;
      readerState.trailIdx = gIdx;
      readerState.histMenuOpen = false;
      const found = readerState.items.findIndex(m => m.id === entry.msgId);
      if (found >= 0) {
        readerState.msgIdx = found;
        readerState.slideIdx = 0;
        renderReaderContent(dir);
        hydrateReaderDetail(readerState.items[found]);
      }
    }
    return;
  }

  if (readerState.histMenuOpen && !t.closest('.v2-ql-hist-pill')) {
    readerState.histMenuOpen = false;
    renderReaderHistoryBar();
  }

  const qlJumpMsg = t.closest('[data-v2-ql-jump-msg]');
  if (qlJumpMsg) {
    const nextIdx = Number(qlJumpMsg.dataset.v2QlJumpMsg);
    if (Number.isInteger(nextIdx) && nextIdx >= 0 && nextIdx < readerState.items.length && nextIdx !== readerState.msgIdx) {
      const dir = nextIdx > readerState.msgIdx ? 1 : -1;
      const targetItem = readerState.items[nextIdx];
      if (targetItem?.link?.url) {
        readerState.trail = (readerState.trail || []).slice(0, readerState.trailIdx + 1);
        readerState.trail.push({ url: targetItem.link.url, title: stripPreviewBoilerplate(targetItem.link.title || targetItem.link.site || 'Video') });
        readerState.trailIdx = readerState.trail.length - 1;
        readerState.histMenuOpen = false;
      }
      readerState.msgIdx = nextIdx;
      readerState.slideIdx = 0;
      renderReaderHistoryBar();
      renderReaderContent(dir);
      hydrateReaderDetail(targetItem);
    }
    return;
  }

  const qlRel = t.closest('[data-v2-open-related]');
  if (qlRel) {
    const relUrl = qlRel.dataset.v2OpenRelated || '';
    if (relUrl) {
      const relTitle = qlRel.dataset.v2RelTitle || relUrl;
      const relThumb = qlRel.dataset.v2RelThumb || '';
      let host = 'Enlace';
      try { host = new URL(relUrl).hostname.replace(/^www\./, ''); } catch {}
      const relItem = {
        id: `rel_${Date.now()}`,
        link: {
          url: relUrl,
          site: host,
          title: relTitle,
          desc: 'Cargando publicación…',
          image: relThumb,
          hasVideo: /youtube\.com|youtu\.be|tiktok\.com|instagram\.com\/reel|x\.com|twitter\.com|vimeo\.com/i.test(relUrl),
          slides: relThumb ? [{ kind: 'image', src: relThumb }] : [],
          clean: true,
        },
      };
      readerState.items.splice(readerState.msgIdx + 1, 0, relItem);
      readerState.msgIdx = readerState.msgIdx + 1;
      readerState.slideIdx = 0;
      const shortCrumb = (stripPreviewBoilerplate(relTitle) || host).slice(0, 28);
      const baseTrail = (readerState.trail || []).slice(0, readerState.trailIdx + 1);
      baseTrail.push({ msgId: relItem.id, title: shortCrumb, url: relUrl });
      readerState.trail = baseTrail.slice(-12);
      readerState.trailIdx = readerState.trail.length - 1;
      readerState.histMenuOpen = false;
      renderReaderContent(1);
      hydrateReaderDetail(relItem);
    }
    return;
  }

  const readBtn = t.closest('[data-v2-read-link]');
  if (readBtn) {
    if (performance.now() < suppressCardClickUntil) return;
    if (t.closest('[data-v2-open-ctx], [data-v2-react], [data-v2-open-rx-modal], [data-v2-toggle-desc], .v2-msg-more-btn')) return;
    const explicitEmbedTrigger = Boolean(t.closest('.v2-embed-ql-btn'));
    if (explicitEmbedTrigger) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    const videoBox = t.closest('.v2-card-media.has-video');
    // YouTube cards open QuickLook on double-click (or explicit QuickLook button / footer),
    // keeping native YouTube controls (mute, scrub, CC, gear) interactive in the feed.
    if (!explicitEmbedTrigger && videoBox?.dataset?.v2HoverEmbed) {
      ev.preventDefault();
      if (typeof feedVideoPlayer !== 'undefined') feedVideoPlayer?.scheduleFocusCheck?.(0);
      return;
    }
    const msgObj = Object.values(appState.messages || {}).flat().find(m => m.id === readBtn.dataset.v2ReadLink);
    if (msgObj && !hasMessageMultimedia(msgObj, readBtn)) {
      const extUrl = readBtn.dataset.v2ReadUrl || msgObj.link?.url || '';
      if (/^https?:\/\//i.test(extUrl)) {
        window.open(extUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    const isTouchFeed = Boolean(window.viaAndroidCore || window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 720);
    if (!explicitEmbedTrigger && isTouchFeed && videoBox && videoBox.classList.contains('is-playing') && !videoBox.classList.contains('is-controls-open')) {
      ev.preventDefault();
      ev.stopPropagation();
      videoBox.classList.add('is-controls-open');
      clearTimeout(videoBox._hudTimer);
      videoBox._hudTimer = setTimeout(() => {
        if (!videoBox.classList.contains('is-scrubbing') && !videoBox.classList.contains('has-menu-open')) {
          videoBox.classList.remove('is-controls-open');
        }
      }, 3400);
      return;
    }
    const fromVideo = Boolean(t.closest('.v2-hover-video, .v2-card-media.has-video'));
    const originBox = videoBox || t.closest('.v2-card-media') || readBtn.querySelector?.('.v2-card-media') || readBtn;
    const originEl = originBox?.querySelector?.('.v2-hover-video, .v2-hover-embed, .v2-link-cover') || originBox;
    const originRect = originEl?.getBoundingClientRect?.() || null;
    const slideEl = t.closest('[data-v2-read-slide]');
    const initialSlide = slideEl ? Number(slideEl.dataset.v2ReadSlide) || 0 : 0;
    openLinkReader(readBtn.dataset.v2ReadLink, readBtn.dataset.v2ReadUrl || '', initialSlide, originRect, originBox);
    if (fromVideo) {
      document.getElementById('v2-reader-dialog')?.classList.add('is-fullscreen');
    }
    return;
  }

  const extCard = t.closest('[data-v2-open-external]');
  if (extCard && !t.closest('button, a, video, audio, [data-v2-open-ctx], [data-v2-react], [data-v2-open-rx-modal], [data-v2-toggle-desc]')) {
    const extUrl = extCard.dataset.v2OpenExternal || '';
    if (/^https?:\/\//i.test(extUrl)) {
      window.open(extUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

  const qlFsStage = t.closest('[data-v2-ql-fs-stage]');
  if (qlFsStage) {
    ev.stopPropagation();
    toggleReaderStageFullscreen();
    return;
  }

  const toggleFsBtn = t.closest('[data-v2-toggle-fs]');
  if (toggleFsBtn) {
    const dlg = document.getElementById(toggleFsBtn.dataset.v2ToggleFs);
    if (dlg) {
      const nowFs = dlg.classList.toggle('is-fullscreen');
      if (dlg.id === 'v2-call-dialog') {
        const enteringPip = !nowFs;
        dlg.classList.toggle('is-call-pip', enteringPip);
        document.body.classList.toggle('is-call-pip', enteringPip);
        const hasNativeWinPip = Boolean(!window.viaAndroidCore && window.viaDesktop?.setCallPipMode);
        document.body.classList.toggle('is-call-pip-desktop', enteringPip && hasNativeWinPip);
        if (hasNativeWinPip) {
          // Its own small window when the call floats; the main window hides meanwhile and comes back after.
          const own = enteringPip ? openDesktopCallPip() : (closeWebCallPip(), false);
          void window.viaDesktop.setCallPipMode(own ? { enabled: true, detached: true, height: desktopPipHeight() } : enteringPip);
        }
        syncCallBarUi();
      } else if (dlg.id === 'v2-camera-dialog') {
        const enteringPip = !nowFs;
        const hasNativeWinPip = Boolean(!window.viaAndroidCore && window.viaDesktop?.setCallPipMode);
        dlg.classList.toggle('is-cam-pip', enteringPip);
        dlg.classList.toggle('is-cam-pip-win', enteringPip && hasNativeWinPip);
        if (hasNativeWinPip) {
          void window.viaDesktop.setCallPipMode(enteringPip ? { enabled: true, width: 340, height: 420 } : false);
        }
        syncCameraUi();
      }
    }
    return;
  }

  const closeBtn = t.closest('[data-v2-close-dialog]');
  if (closeBtn) {
    if (closeBtn.dataset.v2CloseDialog === 'v2-reader-dialog') {
      closeReaderToFeedFocus();
    } else {
      closeDialog(closeBtn.dataset.v2CloseDialog);
    }
    return;
  }

  const connBtn = t.closest('[data-v2-connect-device]');
  if (connBtn) {
    const dev = appState.nearby.find(d => d.id === connBtn.dataset.v2ConnectDevice);
    if (dev) {
      if (!dev.connected) {
        if (appState.coreConnected && window.ViaCoreApi && dev.host && dev.port) {
          connBtn.disabled = true;
          window.ViaCoreApi.callCoreAction('pair.start', { host: dev.host, port: dev.port }).then(async () => {
            await tryLoadLiveState();
            refreshLiveViews();
            showToast(`Solicitud enviada a ${dev.name} · Aprobala en ambos equipos`);
          }).catch(err => {
            connBtn.disabled = false;
            showToast(err?.message || `No se pudo iniciar vinculación con ${dev.name}`);
          });
        } else if (appState.coreConnected && window.ViaCoreApi && dev.publicKey) {
          connBtn.disabled = true;
          window.ViaCoreApi.callCoreAction('peer.add.nearby', {
            id: dev.id,
            name: dev.name,
            publicKey: dev.publicKey,
            platform: dev.platform,
            handle: dev.handle ? String(dev.handle).replace(/^@+/, '') : '',
            source: dev.source || 'network',
            relay: dev.relay || null,
          }).then(async () => {
            await tryLoadLiveState();
            refreshLiveViews();
            showToast(`Vinculado con ${dev.name} por Relay E2EE`);
          }).catch(err => {
            connBtn.disabled = false;
            showToast(err?.message || `No se pudo vincular con ${dev.name}`);
          });
        } else {
          dev.connected = true;
          showToast(`Conectado con ${dev.name}`);
          renderNearby();
        }
      } else {
        appState.tab = 'messages';
        renderCurrentTab();
      }
    }
    return;
  }

  const bridgeCopyBtn = t.closest('[data-v2-bridge-copy]');
  if (bridgeCopyBtn) {
    ev.stopPropagation();
    const mid = bridgeCopyBtn.dataset.v2BridgeCopy;
    const list = appState.messages[appState.activePeerId] || [];
    const found = list.find(x => x.id === mid && x.bridgeCard?.cmd);
    if (found) {
      const cmd = found.bridgeCard.cmd;
      const done = () => {
        bridgeCopyBtn.textContent = '✓ Copiado';
        setTimeout(() => { bridgeCopyBtn.textContent = 'Copiar comando'; }, 1600);
        showToast('Comando copiado al portapapeles');
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(cmd).then(done).catch(() => {
          const ta = document.createElement('textarea');
          ta.value = cmd; ta.style.cssText = 'position:fixed;opacity:0;';
          document.body.append(ta); ta.select(); document.execCommand?.('copy'); ta.remove();
          done();
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = cmd; ta.style.cssText = 'position:fixed;opacity:0;';
        document.body.append(ta); ta.select(); document.execCommand?.('copy'); ta.remove();
        done();
      }
    }
    return;
  }

  const bridgeToggleBtn = t.closest('[data-v2-bridge-toggle]');
  if (bridgeToggleBtn) {
    ev.stopPropagation();
    const mid = bridgeToggleBtn.dataset.v2BridgeToggle;
    const list = appState.messages[appState.activePeerId] || [];
    const found = list.find(x => x.id === mid && x.bridgeCard);
    if (found) {
      found.bridgeCard.revealed = !found.bridgeCard.revealed;
      renderMessages({ preserveScroll: true });
    }
    return;
  }

  const decPickBtn = t.closest('[data-v2-decision-pick]');
  if (decPickBtn) {
    ev.stopPropagation();
    const [msgId, optionId] = String(decPickBtn.dataset.v2DecisionPick || '').split('::');
    if (msgId && optionId) {
      const list = appState.messages[appState.activePeerId] || [];
      const localMsg = list.find(x => x.id === msgId && x.decision);
      const isLocalDecision = Boolean(localMsg?.decision?.localOnly || String(msgId).startsWith('ag-'));
      if (!isLocalDecision && appState.coreConnected && window.ViaCoreApi) {
        window.ViaCoreApi.callCoreAction('chat.decision.answer', { id: msgId, optionId }).then(async () => {
          await tryLoadLiveState();
          renderMessages();
          showToast('Decisión enviada al agente');
        }).catch(err => showToast(err?.message || 'No se pudo responder la decisión'));
      } else {
        const opt = localMsg?.decision?.options?.find(o => o.id === optionId);
        if (localMsg && opt) {
          const ownHandle = String(appState.user?.handle || '').replace(/^@+/, '');
          const handleLbl = ownHandle ? `@${ownHandle}` : 'Vos';
          localMsg.decision.status = 'answered';
          localMsg.decision.answer = { optionId: opt.id, optionLabel: opt.label, answeredBy: handleLbl, answeredAt: Date.now() };
          const replyId = `ag-reply-${opt.id}`;
          if (!list.some(x => x.id === replyId)) {
            list.push({
              id: replyId,
              dir: 'in',
              author: localMsg.author || 'Agente',
              agent: true,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              text: `✓ Política confirmada por ${handleLbl}: "${opt.label}".\nEl canal queda sincronizado E2EE entre ${localMsg.author || 'el agente'} y ${handleLbl} en Mac, Web y Android.`,
            });
          }
          renderMessages();
          showToast(`Política aplicada: ${opt.label}`);
        }
      }
    }
    return;
  }

  const trustWinBtn = t.closest('[data-v2-trust-window]');
  if (trustWinBtn) {
    const minutes = Number(trustWinBtn.dataset.v2TrustWindow);
    if (appState.coreConnected && window.ViaCoreApi) {
      window.ViaCoreApi.callCoreAction('security.trust-window', { minutes }).then(res => {
        appState.security.trustMinutes = Number(res?.trustMinutes) || minutes;
        renderSettings();
        showToast(minutes === 5 ? 'Ventana: 5 min (verificación estricta)' : `Ventana diaria: ${minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`}`);
      }).catch(err => showToast(err?.message || 'Confirmá tu identidad para cambiar la ventana'));
    } else {
      appState.security.trustMinutes = minutes;
      renderSettings();
      showToast(`Ventana diaria: ${minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`}`);
    }
    return;
  }

  const approveBtn = t.closest('[data-v2-agent-approve]');
  if (approveBtn && window.ViaCoreApi) {
    window.ViaCoreApi.callCoreAction('approval.accept', { id: approveBtn.dataset.v2AgentApprove }).then(async () => {
      await tryLoadLiveState();
      renderSettings();
      showToast('Operación de agente aprobada');
    }).catch(err => showToast(err?.message || 'No se pudo aprobar'));
    return;
  }

  const rejectBtn = t.closest('[data-v2-agent-reject]');
  if (rejectBtn && window.ViaCoreApi) {
    window.ViaCoreApi.callCoreAction('approval.reject', { id: rejectBtn.dataset.v2AgentReject }).then(async () => {
      await tryLoadLiveState();
      renderSettings();
      showToast('Solicitud rechazada');
    }).catch(err => showToast(err?.message || 'No se pudo rechazar'));
    return;
  }

  const remoteResolveBtn = t.closest('[data-v2-remote-approve], [data-v2-remote-reject]');
  if (remoteResolveBtn && window.ViaCoreApi) {
    const isApprove = Boolean(remoteResolveBtn.dataset.v2RemoteApprove);
    const raw = remoteResolveBtn.dataset.v2RemoteApprove || remoteResolveBtn.dataset.v2RemoteReject || '';
    const [originPeerId, id] = raw.split('::');
    if (originPeerId && id) {
      window.ViaCoreApi.callCoreAction('approval.remote.resolve', {
        originPeerId,
        id,
        decision: isApprove ? 'accept' : 'reject',
      }).then(async () => {
        await tryLoadLiveState();
        renderSettings();
        showToast(isApprove ? 'Operación remota aprobada y firmada' : 'Operación remota rechazada');
      }).catch(err => showToast(err?.message || 'No se pudo resolver la solicitud remota'));
    }
    return;
  }

  const peerApproverBtn = t.closest('[data-v2-peer-approver]');
  if (peerApproverBtn && window.ViaCoreApi) {
    const peerId = peerApproverBtn.dataset.v2PeerApprover;
    const enabled = peerApproverBtn.dataset.v2PeerApproverNext === '1';
    window.ViaCoreApi.callCoreAction('peer.approver.set', { peerId, enabled }).then(async () => {
      await tryLoadLiveState();
      renderSettings();
      showToast(enabled ? 'Equipo autorizado como aprobador remoto' : 'Permiso de aprobador remoto revocado');
    }).catch(err => showToast(err?.message || 'Confirmá tu identidad (2FA reciente) para cambiar aprobadores'));
    return;
  }

  const chanToggle = t.closest('[data-v2-agent-channel]');
  if (chanToggle && window.ViaCoreApi) {
    const [id, channelId] = String(chanToggle.dataset.v2AgentChannel || '').split('::');
    const adding = chanToggle.checked === true;
    // Adding widens what the agent reads and writes: only the desktop's native confirmation can do it.
    const run = adding
      ? (window.viaDesktop?.agentChannelAdd ? window.viaDesktop.agentChannelAdd({ id, channelId }) : Promise.reject(new Error('Para sumar un canal usá Vía en la computadora donde corre el agente.')))
      : window.ViaCoreApi.callCoreAction('agent.channel.remove', { id, channelId });
    run.then(async () => {
      await tryLoadLiveState();
      renderSettings();
      showToast(adding ? 'Listo: el agente ya puede usar ese canal' : 'Canal quitado del agente');
    }).catch(async err => {
      chanToggle.checked = !adding;
      showToast(err?.message || 'No se pudo cambiar el canal');
    });
    return;
  }

  const revokeBtn = t.closest('[data-v2-agent-revoke]');
  if (revokeBtn && window.ViaCoreApi) {
    window.ViaCoreApi.callCoreAction('agent.revoke', { id: revokeBtn.dataset.v2AgentRevoke }).then(async () => {
      await tryLoadLiveState();
      renderSettings();
      showToast('Integración revocada');
    }).catch(err => showToast(err?.message || 'No se pudo revocar'));
    return;
  }

  const act = t.closest('[data-v2-action]')?.dataset.v2Action;
  if (act === 'team-back') {
    appState.teamViewFor = '';
    renderMessages();
    return;
  }
  if (act === 'new-agent') {
    const peerId = t.closest('[data-v2-action]').dataset.v2Peer;
    appState.roomByPeer[peerId] = '';
    renderMessages();
    requestAnimationFrame(() => {
      const inp = document.querySelector('#v2-compose-input');
      if (!inp) return;
      inp.value = 'Creame un agente ';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus({ preventScroll: true });
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    return;
  }
  if (act === 'open-crew-panel') {
    openCrewPanel(appState.peers.find(p => p.id === appState.activePeerId));
    return;
  }
  if (act === 'new-room') {
    appState.newRoomFor = appState.activePeerId;
    renderMessages();
    document.querySelector('.v2-new-room-form input')?.focus();
    return;
  }
  if (act === 'close-pinned-feed') {
    appState.pinnedFeedOpen = false;
    renderMessages();
    return;
  }
  if (act === 'unpin-all') {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) {
      peer.pinnedIds = [];
      peer.pinnedMsgId = null;
      peer.pinnedActiveIdx = 0;
      appState.pinnedFeedOpen = false;
      renderMessages();
      showToast('Todos los mensajes fueron desfijados');
    }
    return;
  }
  const invTabBtn = t.closest('[data-v2-inv-tab]');
  if (invTabBtn) {
    appState.invitesTab = invTabBtn.dataset.v2InvTab === 'sent' ? 'sent' : 'received';
    renderNearby();
    return;
  }
  const openInvPanelBtn = t.closest('[data-v2-open-invites-panel]');
  if (openInvPanelBtn) {
    try { document.getElementById('v2-notif-popover')?.hidePopover?.(); } catch {}
    appState.tab = 'nearby';
    renderCurrentTab();
    updateChrome();
    return;
  }
  const cInvAccept = t.closest('[data-v2-cinv-accept]');
  if (cInvAccept) {
    acceptContactInvite(cInvAccept.dataset.v2CinvAccept);
    return;
  }
  const cInvReject = t.closest('[data-v2-cinv-reject]');
  if (cInvReject) {
    rejectContactInvite(cInvReject.dataset.v2CinvReject);
    return;
  }
  const cInvCancel = t.closest('[data-v2-cinv-cancel]');
  if (cInvCancel) {
    cancelOutgoingInvite(cInvCancel.dataset.v2CinvCancel);
    return;
  }
  if (act === 'my-devices') void openMyDevicesDialog();
  else if (act === 'account-leave') void leaveJoinedAccount(appState.accountLink?.nick || '');
  else if (act === 'open-invite') openInviteModal();
  else if (act === 'setup-2fa') {
    const mode = appState.security?.totpEnabled ? 'unlock' : 'setup';
    void openSecondFactorModal({ mode });
  } else if (act === 'toggle-native-auth') {
    const next = !appState.security?.systemApprovalEnabled;
    window.ViaCoreApi?.configureNativeAuth?.(next).then(async () => {
      appState.nativeAuth = await window.ViaCoreApi.getNativeAuthStatus(true);
      await tryLoadLiveState();
      renderSettings();
      showToast(next ? `${appState.nativeAuth?.label || 'Biometría'} activado` : `${appState.nativeAuth?.label || 'Biometría'} desactivado`);
    }).catch(err => showToast(err?.message || 'No se pudo actualizar la autenticación del sistema'));
  }
  else if (act === 'scan-qr') openQrScannerModal();
  else if (act === 'invite-friends') openInviteFriendsModal();
  else if (act === 'snooze-notifications') {
    appState.tab = 'messages';
    renderCurrentTab();
    showToast('Quedan sin leer en cada chat');
  } else if (act === 'cancel-pending-share') {
    appState.pendingShare = null;
    renderMessages({ preserveScroll: true });
    showToast('Envío cancelado');
  } else if (act === 'quick-wave' && appState.activePeerId) {
    const inp = document.getElementById('v2-compose-input');
    if (inp) {
      inp.value = '¡Hola! 👋';
      autoGrowCompose(inp);
      document.getElementById('v2-compose-form')?.requestSubmit();
    }
  }
  else if (act === 'switch-account') openAccountSwitchModal();
  else if (act === 'settings-mobile-back') {
    if (appState.settingsFromChat) {
      appState.settingsFromChat = false;
      appState.settingsMobileDetail = false;
      appState.tab = 'messages';
      renderCurrentTab();
    } else {
      appState.settingsMobileDetail = false;
      renderSettings();
    }
  }
  else if (act === 'edit-user-avatar') {
    document.querySelector('#v2-user-popover')?.hidePopover?.();
    pickAndCropAvatar({
      title: 'Foto de perfil',
      onSave: (dataUrl) => {
        saveUserAvatarUrl(dataUrl);
        updateChrome();
        renderCurrentTab();
        spawnViaSparks(document.querySelector('#v2-rail-avatar'), { count: 10, spread: 42 });
        showToast('Foto de perfil actualizada');
      },
    });
  } else if (act === 'clear-user-avatar') {
    saveUserAvatarUrl('');
    updateChrome();
    renderCurrentTab();
    showToast('Foto de perfil eliminada');
  } else if (act === 'edit-peer-avatar') {
    const peer = getActivePeer();
    if (!peer) return;
    closeDialog('v2-chat-options-dialog');
    pickAndCropAvatar({
      title: `Foto de ${peer.name}`,
      onSave: (dataUrl) => {
        savePeerAvatarUrl(peer.id, dataUrl);
        renderCurrentTab();
        updateChrome();
        showToast(`Foto de ${peer.name} actualizada`);
      },
    });
  }
  else if (act === 'open-security') openSecurityModal();
  else if (act === 'open-onboarding') openOnboardingModal();
  else if (act === 'open-command') {
    renderCommandResults('');
    openDialog('v2-command-dialog');
    setTimeout(() => document.querySelector('#v2-cmd-input')?.focus(), 40);
  } else if (act === 'cycle-theme') {
    const order = ['auto', 'dark', 'light'];
    setTheme(order[(order.indexOf(appState.theme) + 1) % order.length]);
    showToast(`Apariencia: ${appState.theme === 'auto' ? 'Automática' : appState.theme === 'dark' ? 'Oscura' : 'Clara'}`);
  } else if (act === 'mark-all-read') {
    appState.peers.forEach(p => { p.unread = 0; });
    document.querySelector('#v2-notif-popover')?.hidePopover?.();
    spawnViaSparks(document.querySelector('#v2-bell-btn'), { count: 8, spread: 34 });
    if (typeof triggerHaptic === 'function') triggerHaptic(12);
    renderCurrentTab();
  } else if (act === 'save-unscheduled-contact') {
    saveUnscheduledContact();
  } else if (act === 'dismiss-save-contact') {
    hideSaveContactPrompt();
  } else if (act === 'clear-peer') {
    appState.activePeerId = '';
    renderMessages();
  } else if (act === 'agent-copy-snippet') {
    const pre = document.querySelector('#v2-agent-cli-snippet');
    const txt = pre?.textContent?.trim() || '';
    if (txt) {
      navigator.clipboard?.writeText(txt).then(() => showToast('Comando / JSON copiado al portapapeles')).catch(() => showToast('No se pudo copiar'));
    }
  } else if (act === 'agent-hide-token') {
    appState.mintedAgentToken = null;
    if (appState.tab === 'agents') renderAgentsTab();
  } else if (act === 'setup-recovery') {
    openRecoveryDialog();
  } else if (act === 'open-canary') {
    window.viaDesktop?.openCanary?.().then(() => showToast('Abriendo la red de pruebas en otra ventana…')).catch(() => showToast('No se pudo abrir la red de pruebas.'));
  } else if (act === 'toggle-diagnostics-optin') {
    appState.diagnosticsOptIn = !appState.diagnosticsOptIn;
    try { localStorage.setItem('via_v2_diag_optin', appState.diagnosticsOptIn ? '1' : '0'); } catch {}
    if (appState.coreConnected && window.ViaCoreApi) {
      const tok = window.ViaCoreApi.getOwnerToken?.() || '';
      void fetch('/api/diagnostics/optin', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
        body: JSON.stringify({ optIn: appState.diagnosticsOptIn }),
      }).catch(() => {});
    }
    showToast(appState.diagnosticsOptIn ? 'Registro de errores activado' : 'Registro de errores desactivado');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'diag-view') {
    void viaDiag.getReport().then(rep => {
      document.querySelector('#v2-chat-opts-title').textContent = 'Traza de diagnóstico (anonimizada)';
      document.querySelector('#v2-chat-opts-sub').textContent = `${rep.summary?.total ?? 0} eventos · ${rep.summary?.errors ?? 0} errores · ${rep.summary?.warnings ?? 0} alertas`;
      const recent = (rep.events || []).slice(-30).reverse();
      document.querySelector('#v2-chat-opts-body').innerHTML = recent.length
        ? `<div style="display:flex;flex-direction:column;gap:6px;max-height:360px;overflow:auto;font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;">${recent.map(ev => `<div style="padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);"><strong style="color:${ev.level === 'error' ? '#ff6b6b' : ev.level === 'warn' ? '#fbbf24' : 'var(--accent)'};">[${esc(ev.level)}]</strong> ${esc(ev.category)}.${esc(ev.event)}${ev.host ? ` · ${esc(ev.host)}` : ''}${ev.code ? ` (${esc(ev.code)})` : ''}<div style="color:var(--ink-faint);font-size:10.5px;">${esc(ev.at)}${ev.detail ? ` — ${esc(ev.detail)}` : ''}</div></div>`).join('')}</div>`
        : '<p style="color:var(--ink-soft);font-size:13px;">Sin eventos registrados todavía.</p>';
      openDialog('v2-chat-options-dialog');
    });
  } else if (act === 'diag-download') {
    void viaDiag.getReport().then(rep => {
      const blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `via-diagnostico-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 3000);
      showToast('Informe de diagnóstico JSON descargado');
    });
  } else if (act === 'diag-clear') {
    void viaDiag.clear().then(() => {
      showToast('Traza de diagnóstico limpiada');
      if (appState.tab === 'settings') renderSettings();
    });
  } else if (act === 'toggle-video-related') {
    appState.videoRelated = !appState.videoRelated;
    try { localStorage.setItem('via_v2_video_related', appState.videoRelated ? '1' : '0'); } catch {}
    showToast(appState.videoRelated ? 'Relacionados en sitios multimedia activado' : 'Relacionados en sitios multimedia desactivado');
    if (appState.tab === 'settings') renderSettings();
    const dlg = document.getElementById('v2-reader-dialog');
    if (dlg?.open) renderReaderContent(0);
  } else if (act === 'toggle-mobile-related') {
    appState.mobileRelated = !appState.mobileRelated;
    try { localStorage.setItem('via_v2_mobile_related', appState.mobileRelated ? '1' : '0'); } catch {}
    showToast(appState.mobileRelated ? 'Post relacionados activado' : 'Post relacionados oculto');
    if (appState.tab === 'settings') renderSettings();
    const dlg = document.getElementById('v2-reader-dialog');
    if (dlg?.open) {
      renderReaderContent(0);
      if (appState.mobileRelated) {
        const sheet = dlg.querySelector('#v2-ql-details');
        if (sheet) sheet.dataset.sheet = 'expanded';
      }
    }
  } else if (act === 'toggle-voice-instant-send') {
    appState.voiceInstantSend = !appState.voiceInstantSend;
    try { localStorage.setItem('via_v2_voice_instant_send', appState.voiceInstantSend ? '1' : '0'); } catch {}
    showToast(appState.voiceInstantSend ? 'Notas de voz: envío directo al soltar activado' : 'Notas de voz: vista previa antes de enviar (por defecto)');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-nearby-area') {
    const next = !appState.nearbyArea;
    appState.nearbyArea = next;
    window.ViaCoreApi?.callCoreAction('discovery.area', { enabled: next })
      .then(() => showToast(next ? 'Ahora te ven personas a menos de 70 km que también lo activaron' : 'Ya no te ven fuera de tu misma red'))
      .catch(err => { appState.nearbyArea = !next; showToast(err?.message || 'No se pudo guardar la preferencia'); })
      .finally(() => { if (appState.tab === 'settings') renderSettings(); });
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-ig-related') {
    const next = !appState.igRelated;
    appState.igRelated = next;
    if (appState.coreConnected && window.ViaCoreApi) {
      window.ViaCoreApi.callCoreAction('preferences.ig-related', { enabled: next })
        .catch(err => { appState.igRelated = !next; showToast(err?.message || 'No se pudo guardar la preferencia'); })
        .finally(() => { if (appState.tab === 'settings') renderSettings(); });
    }
    showToast(next ? 'Relacionados de Instagram activados' : 'Relacionados de Instagram desactivados (solo el post)');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-feed-autoplay') {
    appState.feedAutoplay = !appState.feedAutoplay;
    try { localStorage.setItem('via_v2_autoplay', appState.feedAutoplay ? '1' : '0'); } catch {}
    showToast(appState.feedAutoplay ? 'Autoplay en feed activado (silenciado)' : 'Autoplay en feed desactivado');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-video-cc-auto') {
    appState.videoCcAuto = !appState.videoCcAuto;
    try { localStorage.setItem('via_v2_video_cc_auto', appState.videoCcAuto ? '1' : '0'); } catch {}
    showToast(appState.videoCcAuto ? 'Subtítulos automáticos (CC) activados' : 'Subtítulos automáticos desactivados');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-speculative-preload') {
    appState.speculativePreload = !appState.speculativePreload;
    try { localStorage.setItem('via_v2_preload', appState.speculativePreload ? '1' : '0'); } catch {}
    if (appState.speculativePreload) warmVisibleFeedVideos();
    showToast(appState.speculativePreload ? 'Precarga especulativa de videos activada' : 'Precarga especulativa desactivada');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-ql-fullscreen') {
    appState.quicklookFullscreen = !appState.quicklookFullscreen;
    try { localStorage.setItem('via_v2_ql_fs', appState.quicklookFullscreen ? '1' : '0'); } catch {}
    showToast(appState.quicklookFullscreen ? 'QuickLook en pantalla completa por defecto' : 'QuickLook en ventana modal');
    if (appState.tab === 'settings') renderSettings();
  } else if (act === 'toggle-anonymous' || act === 'toggle-notif-preview') {
    // Real preferences (core preferences.anonymous; Android also preferences.notif-preview); the switch shows what
    // the core reports back.
    const anon = act === 'toggle-anonymous';
    const key = anon ? 'allowAnonymous' : 'notifPreview';
    const next = appState[key] === false;
    if (!appState.coreConnected || !window.ViaCoreApi?.callCoreAction) return;
    appState[key] = next;
    renderSettings();
    window.ViaCoreApi.callCoreAction(anon ? 'preferences.anonymous' : 'preferences.notif-preview', { enabled: next })
      .then(() => tryLoadLiveState())
      .then(() => {
        if (appState.tab === 'settings') renderSettings();
        showToast(anon
          ? (appState.allowAnonymous !== false ? 'Personas nuevas pueden escribirte' : 'Solo tus contactos pueden escribirte')
          : (appState.notifPreview !== false ? 'Las notificaciones muestran el mensaje' : 'Las notificaciones ocultan el mensaje'));
      })
      .catch(err => { appState[key] = !next; if (appState.tab === 'settings') renderSettings(); showToast(err?.message || 'No se pudo guardar la preferencia'); });
  } else if (act === 'toggle-labs') {
    appState.labs = appState.labs !== true;
    try { localStorage.setItem('via_v2_labs', appState.labs ? '1' : '0'); } catch {}
    renderSettings();
    showToast(appState.labs ? 'Labs activado: verás funciones sin terminar' : 'Labs desactivado');
  } else if (act === 'toggle-calls-trusted-only') {
    appState.callsFromTrustedOnly = appState.callsFromTrustedOnly !== true;
    try { localStorage.setItem('via_v2_calls_trusted_only', appState.callsFromTrustedOnly ? '1' : '0'); } catch {}
    mirrorCallsContactsOnly();
    renderSettings();
    showToast(appState.callsFromTrustedOnly
      ? 'Llamadas de voz y video: solo contactos de confianza'
      : 'Llamadas abiertas: cualquiera con tu @apodo puede llamarte');
  } else if (act === 'battery-request') {
    // Android's own prompt opens on top of Vía: the row reads the state again when the screen comes back.
    window.ViaCoreApi?.callCoreAction?.('battery.request', {}).then((r) => {
      if (r?.unrestricted) { appState.batteryUnrestricted = true; if (appState.tab === 'settings') renderSettings(); return; }
      window.addEventListener('focus', () => { appState.batteryUnrestricted = undefined; if (appState.tab === 'settings') renderSettings(); syncBatteryBanner(); }, { once: true });
    }).catch((err) => showToast(err?.message || 'No se pudo abrir el permiso de batería'));
  } else if (act === 'toggle-nearby') {
    const next = !appState.nearbyDiscovery;
    appState.nearbyDiscovery = next;
    renderSettings();
    if (appState.coreConnected && window.ViaCoreApi) {
      window.ViaCoreApi.callCoreAction('discovery.set', { enabled: next })
        .then(() => showToast(next ? 'Te encuentran en tu misma red' : 'Ya no te encuentran en tu red'))
        .catch(err => { appState.nearbyDiscovery = !next; renderSettings(); showToast(err?.message || 'No se pudo guardar la preferencia'); });
    }
  } else if (act === 'test-notif') {
    window.ViaCoreApi?.callCoreAction('notifications.test', {})
      .then(r => showToast(r?.shown ? 'Notificación de prueba enviada' : 'Esta sesión no puede mostrar notificaciones del sistema'))
      .catch(err => showToast(err?.message || 'No se pudo mostrar la notificación'));
  } else if (act === 'clear-cache') {
    if (!window.ViaCoreApi?.clearPreviewCache) return;
    window.ViaCoreApi.clearPreviewCache()
      .then(r => showToast(r.removed ? `Caché de vistas previas limpiada · ${r.removed} archivos` : 'Caché de vistas previas limpiada'))
      .catch(err => showToast(err?.message || 'No se pudo limpiar la caché'));
  } else if (act === 'toggle-contact-search') {
    appState.showContactSearch = !appState.showContactSearch;
    if (!appState.showContactSearch) appState.search = '';
    renderMessages();
    if (appState.showContactSearch) document.querySelector('#v2-contact-search')?.focus();
  } else if (act === 'toggle-chat-search') {
    appState.showChatSearch = !appState.showChatSearch;
    if (!appState.showChatSearch) appState.chatSearchQuery = '';
    renderMessages();
    if (appState.showChatSearch) document.querySelector('#v2-chat-search-input')?.focus();
  } else if (act === 'new-channel') {
    const dlg = document.querySelector('#v2-new-channel-dialog');
    const nameInput = document.querySelector('#v2-new-ch-name');
    const descInput = document.querySelector('#v2-new-ch-desc');
    const avatarEl = document.querySelector('#v2-new-ch-avatar');
    if (dlg) {
      if (nameInput) nameInput.value = '';
      if (descInput) descInput.value = '';
      if (avatarEl) avatarEl.textContent = '#';
      dlg.dataset.visibility = 'private';
      dlg.querySelectorAll('[data-v2-new-ch-vis]').forEach(b => b.classList.toggle('is-active', b.dataset.v2NewChVis === 'private'));
      const membersEl = document.querySelector('#v2-new-ch-members');
      const submitBtn = document.querySelector('#v2-new-ch-submit');
      if (membersEl) {
        const people = (appState.peers || []).filter(p => p.kind === 'person');
        const autoSelectSingle = people.length === 1;
        membersEl.innerHTML = people.length
          ? people.map(p => `
              <button type="button" class="v2-new-ch-member-chip${autoSelectSingle ? ' is-selected' : ''}" data-v2-new-ch-member="${esc(p.id)}" aria-pressed="${autoSelectSingle ? 'true' : 'false'}">
                <span class="v2-new-ch-member-ava">${esc((p.name || '?').charAt(0).toUpperCase())}</span>
                <span class="v2-new-ch-member-name">${esc(p.name)}</span>
                <span class="v2-new-ch-member-chk" aria-hidden="true">✓</span>
              </button>
            `).join('')
          : '<p class="v2-new-ch-members-empty">Necesitás al menos 1 persona o equipo vinculado para crear un canal. Usá «+ Invitar por QR / enlace» primero.</p>';
        if (submitBtn) submitBtn.disabled = people.length === 0;
      }
      dlg.showModal();
      setTimeout(() => nameInput?.focus(), 40);
    }
  } else if (act === 'open-chat-gallery') {
    openSharedGallery('all');
  } else if (act === 'open-chat-settings') {
    openChatOptionsModal();
  } else if (act === 'quick-attach') {
    document.querySelector('#v2-quick-attach-input')?.click();
  } else if (act === 'start-call') {
    if (performance.now() < suppressCallClickUntil) return;
    startPeerCall(false);
  } else if (act === 'start-video-call') {
    startPeerCall(true);
  } else if (act === 'quick-camera') {
    if (performance.now() < suppressCameraClickUntil) return;
    openLiveCamera();
  } else if (act === 'toggle-capture-mode') {
    if (performance.now() < suppressVoiceClickUntil) return;
    if (voiceState.open) {
      stopVoiceSession(false);
      return;
    }
    voiceState.captureMode = voiceState.captureMode === 'video' ? 'audio' : 'video';
    syncHybridSendBtn();
    triggerHaptic(8);
    showToast(voiceState.captureMode === 'video'
      ? 'Video corto · Mantené apretado para grabar'
      : 'Nota de voz · Mantené apretado para grabar');
  } else if (act === 'toggle-voice') {
    if (performance.now() < suppressVoiceClickUntil) return;
    if (voiceState.open) {
      stopVoiceSession(false);
    } else {
      // Mutually exclusive with Emoji/GIF/Stickers picker
      if (appState.emojiTrayOpen) {
        appState.emojiTrayOpen = false;
        pickerState.mode = 'closed';
        renderEmojiPickerPanel();
        syncPickerTriggerBtn();
      }
      voiceState.open = true;
      // Default ALWAYS to Nota de audio ('record'), hands-free when activated by tap/click
      voiceState.tab = 'record';
      voiceState.locked = true;
      startVoiceRecording();
    }
    document.querySelector('[data-v2-action="toggle-voice"]')?.classList.toggle('is-active', voiceState.open);
  } else if (act === 'provision-agent-channel' || act === 'issue-agent-bridge-token') {
    // An agent channel (@name#scope) with a token scoped to it, plus a copyable command that adds Vía as an MCP
    // server to the person's agent client (Claude Code by default; Settings → Agents has the other clients).
    if (act === 'issue-agent-bridge-token') closeDialog('v2-chat-options-dialog');
    const ownerH = String(appState.user?.handle || '').replace(/^@+/, '');
    const chName = '@asistente#local';
    const actionEl = t.closest('[data-v2-action]');
    const pushBridgeSetupCard = (chId, grant) => {
      const tok = grant.token;
      const snippet = (token) => window.ViaAgentsUi?.buildClientSnippet?.('claude', { ...grant, token }, 'via-asistente') || '';
      const cmd = snippet(tok);
      if (!cmd) {
        appState.activePeerId = chId;
        renderMessages();
        showToast(`Canal ${chName} listo · Conectá el agente desde la app de Vía en la computadora donde corre`);
        return;
      }
      const maskedTok = `${tok.slice(0, 4)}${'•'.repeat(16)}${tok.slice(-4)}`;
      const maskedCmd = snippet(maskedTok);
      const list = appState.messages[chId] || (appState.messages[chId] = []);
      const cardId = `ag-bridge-${Date.now()}`;
      list.push({
        id: cardId,
        dir: 'in',
        author: chName,
        agent: true,
        _localOnly: true,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: '',
        bridgeCard: { handle: chName, cmd, maskedCmd, revealed: false },
      });
      appState.activePeerId = chId;
      renderMessages();
      showToast('Tarjeta de conexión lista en el chat');
    };
    if (window.ViaCoreApi?.callCoreAction) {
      const existingChId = act === 'issue-agent-bridge-token'
        ? (actionEl?.dataset?.v2ChannelId || appState.activePeerId || '')
        : '';
      const ensureChannel = existingChId
        ? Promise.resolve({ id: existingChId })
        : window.ViaCoreApi.callCoreAction('channel.create', {
            name: chName,
            description: ownerH ? `Asistente de @${ownerH} · Canal privado E2EE` : 'Asistente local · Canal privado E2EE',
            visibility: 'private',
            memberIds: appState.peers.find(p => p.kind === 'person' && !p.isAgent)?.id
              ? [appState.peers.find(p => p.kind === 'person' && !p.isAgent).id]
              : [],
          });
      ensureChannel.then(async (chRes) => {
        const chId = chRes?.channel?.id || chRes?.id || '';
        if (chId) appState.activePeerId = chId;
        let grant = null;
        if (chId) {
          grant = await window.ViaCoreApi.callCoreAction('agent.create', {
            name: chName,
            channelIds: [chId],
            hours: 168,
            allowMessages: true,
            allowReadMessages: true,
            allowDirectMessages: false,
            allowSendFiles: false,
            allowPublish: false,
            allowShareLinks: false,
          });
        }
        if (typeof refreshLiveCoreState === 'function') await refreshLiveCoreState();
        if (chId && grant?.token) {
          pushBridgeSetupCard(chId, grant);
        } else {
          if (chId) { appState.activePeerId = chId; renderMessages(); }
          showToast(`Canal E2EE ${chName} listo`);
        }
      }).catch(err => showToast(err?.message || 'No se pudo configurar el bridge'));
    } else {
      showToast('Abrí la app de Vía para conectar tu asistente');
    }
  } else if (act === 'clear-draft-preview') {
    appState.draftPreview = null;
    appState.draftUrl = '';
    renderDraftSlot();
  } else if (act === 'paste-copied-image') {
    if (copiedImageMemory?.dataUrl || copiedImageMemory?.blob) {
      const mime = copiedImageMemory.mime || 'image/png';
      const name = copiedImageMemory.name || `Screenshot_${Date.now()}.png`;
      const stableUrl = copiedImageMemory.dataUrl || copiedImageMemory.previewUrl;
      let fileObj = null;
      if (copiedImageMemory.blob instanceof Blob) {
        fileObj = new File([copiedImageMemory.blob], name, { type: mime });
      } else if (stableUrl.startsWith('data:')) {
        try {
          const comma = stableUrl.indexOf(',');
          const bstr = atob(stableUrl.slice(comma + 1));
          const u8 = new Uint8Array(bstr.length);
          for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
          fileObj = new File([u8], name, { type: mime });
        } catch {}
      }
      if (copiedImageMemory.uri) dismissedAndroidClipUri = copiedImageMemory.uri;
      appState.draftAttachments.push({
        id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name,
        size: `${Math.max(0.1, ((fileObj?.size || 200000) / (1024 * 1024))).toFixed(1)} MB`,
        url: stableUrl,
        file: fileObj,
        mime,
        isImage: true,
        isVideo: false,
      });
      copiedImageMemory = null;
      viaHaptic('medium');
      renderDraftSlot();
      renderDraftThumbs();
      document.querySelector('#v2-compose-input')?.focus();
    }
  } else if (act === 'clear-copied-image') {
    if (copiedImageMemory?.uri) dismissedAndroidClipUri = copiedImageMemory.uri;
    copiedImageMemory = null;
    viaHaptic('light');
    renderDraftSlot();
  } else if (act === 'paste-copied-text') {
    if (copiedTextMemory?.text) {
      const inp = document.querySelector('#v2-compose-input');
      const txt = copiedTextMemory.text;
      dismissedAndroidClipText = txt;
      copiedTextMemory = null;
      if (inp) {
        const start = typeof inp.selectionStart === 'number' ? inp.selectionStart : inp.value.length;
        const end = typeof inp.selectionEnd === 'number' ? inp.selectionEnd : inp.value.length;
        inp.value = inp.value.slice(0, start) + txt + inp.value.slice(end);
        const nextPos = start + txt.length;
        try { inp.setSelectionRange(nextPos, nextPos); } catch {}
        autoGrowCompose(inp);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.focus();
      }
      viaHaptic('light');
      renderDraftSlot();
    }
  } else if (act === 'clear-copied-text') {
    if (copiedTextMemory?.text) dismissedAndroidClipText = copiedTextMemory.text;
    copiedTextMemory = null;
    viaHaptic('light');
    renderDraftSlot();
  } else if (act === 'clear-reply') {
    appState.replyTo = null;
    viaHaptic('light');
    renderDraftSlot();
  } else if (act === 'toggle-emoji') {
    viaHaptic('light');
    // Mutually exclusive with Voice panel
    if (voiceState.open) {
      stopVoiceSession(false);
      document.querySelector('[data-v2-action="toggle-voice"]')?.classList.remove('is-active');
    }
    if (isWideDesktop()) {
      if (appState.emojiTrayOpen && pickerState.mode === 'dock') {
        appState.emojiTrayOpen = false;
        pickerState.mode = 'closed';
      } else {
        appState.emojiTrayOpen = true;
        pickerState.mode = 'dock';
      }
    } else {
      if (appState.emojiTrayOpen) { closePickerSmooth(); return; }
      appState.emojiTrayOpen = true;
      pickerState.mode = 'sheet';
    }
    renderEmojiPickerPanel();
    document.querySelector('[data-v2-action="toggle-emoji"]')?.classList.toggle('is-active', appState.emojiTrayOpen);
    if (appState.emojiTrayOpen && pickerState.tab === 'gif') {
      pickerState.gifScope = defaultGifScope();
      fetchPickerGifs('', pickerState.gifScope);
    }
  } else if (act === 'dock-picker') {
    appState.emojiTrayOpen = true;
    pickerState.mode = 'dock';
    renderEmojiPickerPanel();
  } else if (act === 'close-picker') {
    appState.emojiTrayOpen = false;
    pickerState.mode = 'closed';
    renderEmojiPickerPanel();
    document.querySelector('[data-v2-action="toggle-emoji"]')?.classList.remove('is-active');
  } else if (act === 'import-gifs-dir') {
    importFromLocalTelegramBridge().then(ok => {
      if (!ok) document.querySelector('#v2-import-gifs-dir')?.click();
    });
  } else if (act === 'import-gifs') {
    const tok = (() => { try { return localStorage.getItem('via_owner_token') || ''; } catch { return ''; } })();
    if ((location.hostname === '127.0.0.1' || location.hostname === 'localhost') && tok) {
      fetch('/api/telegram-gifs?limit=255', { headers: { authorization: `Bearer ${tok}` } })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (data?.ok && Array.isArray(data.items) && data.items.length) {
            for (const g of data.items.reverse()) recordRecentGif(g);
            pickerState.gifScope = 'recent';
            fetchPickerGifs('', 'recent');
            showToast(`${data.items.length} GIFs importados desde tu Telegram de Mac`);
          } else {
            document.querySelector('#v2-import-gifs-input')?.click();
          }
        })
        .catch(() => document.querySelector('#v2-import-gifs-input')?.click());
    } else {
      document.querySelector('#v2-import-gifs-input')?.click();
    }
  } else if (act === 'pick-file') {
    document.querySelector('#v2-file-input')?.click();
  } else if (act === 'send-direct-files') {
    executeSendDirect();
  } else if (act === 'send-create-link') {
    executeCreateTempLink();
  } else if (act === 'send-clear-staged') {
    if (sendDeskState.activeShare?.stop) { try { sendDeskState.activeShare.stop(); } catch {} }
    sendDeskState.files = [];
    sendDeskState.activeShare = null;
    renderSend();
  } else if (act === 'send-copy-link') {
    const u = sendDeskState.activeShare?.url;
    if (u) {
      navigator.clipboard?.writeText?.(u).catch(() => {});
      spawnViaSparks(t.closest('button'), { count: 7, spread: 30 });
      showToast('Enlace temporal copiado');
    }
  } else if (act === 'send-revoke-link') {
    const sh = sendDeskState.activeShare;
    if (sh?.stop) { try { sh.stop(); } catch {} }
    if (sh?.mode === 'local' && sh.id && appState.coreConnected && window.ViaCoreApi) {
      window.ViaCoreApi.callCoreAction('share.revoke', { id: sh.id }).catch(() => {});
    }
    sendDeskState.activeShare = null;
    renderSend();
    showToast('Enlace temporal revocado');
  } else if (act === 'toggle-demo') {
    document.querySelector('#v2-user-popover')?.hidePopover?.();
    if (appState.demoMode) {
      window.__viaForceDemo = false;
      tryLoadLiveState().then(ok => {
        showToast(ok ? 'Sesión real conectada' : 'Sin sesión local activa; seguimos en vista previa');
        renderCurrentTab();
        updateChrome();
      });
    } else {
      window.__viaForceDemo = true;
      appState.demoMode = true;
      appState.coreConnected = false;
      appState.user = { ...DEMO_SEED.user };
      appState.peers = structuredClone(DEMO_SEED.peers);
      appState.messages = structuredClone(DEMO_SEED.messages);
      appState.nearby = structuredClone(DEMO_SEED.nearby);
      appState.tab = 'messages';
      appState.activePeerId = window.innerWidth > 720 ? 'demo_channel' : '';
      renderCurrentTab();
      updateChrome();
      showToast('Modo demo activado · Canal Teléfono ↔ Mac listo');
    }
  }
});

function extractFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[),.;!?]+$/, '') : '';
}

// Hold-to-video-call on the Call button (short tap = voice call, hold >= 240ms = video call)
let suppressCallClickUntil = 0;
(() => {
  let callHoldTimer = null;
  let callHolding = false;
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target?.closest?.('[data-v2-action="start-call"]');
    if (!btn || (e.pointerType === 'mouse' && e.button !== 0)) return;
    callHolding = true;
    clearTimeout(callHoldTimer);
    callHoldTimer = setTimeout(() => {
      if (!callHolding) return;
      callHolding = false;
      suppressCallClickUntil = performance.now() + 550;
      triggerHaptic([12, 24, 12]);
      startPeerCall(true);
    }, 240);
  });
  const cancelCallHold = () => {
    callHolding = false;
    clearTimeout(callHoldTimer);
  };
  document.addEventListener('pointerup', cancelCallHold);
  document.addEventListener('pointercancel', cancelCallHold);
})();

async function startDisplayMediaShare(withAudio = false) {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    showToast('Compartir pantalla no está disponible en este dispositivo');
    return;
  }
  try {
    const ss = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: withAudio });
    callState.screenStream = ss;
    const rv = document.getElementById('v2-call-remote-video');
    if (rv) { rv.srcObject = ss; rv.hidden = false; rv.play?.().catch(() => {}); }
    const vTrack = ss.getVideoTracks()[0];
    if (vTrack && callState.pc) syncRtcOutgoingVideoTrack(vTrack);
    syncCallBarUi();
    vTrack?.addEventListener('ended', () => {
      callState.screenStream = null;
      if (rv && !callState.remoteStream) { rv.srcObject = null; rv.hidden = true; }
      if (callState.pc) syncRtcOutgoingVideoTrack(getOutgoingVideoTrack());
      syncCallBarUi();
    });
  } catch (err) {
    if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
      showToast('No se pudo compartir la pantalla');
    }
  }
}

async function openDesktopScreenPicker() {
  const body = document.getElementById('v2-screen-picker-body');
  if (!body) return;
  body.innerHTML = '<p style="padding:18px;text-align:center;color:var(--v2-ink-muted);">Buscando pantallas y ventanas…</p>';
  openDialog('v2-screen-picker-dialog');
  try {
    const sources = await window.viaDesktop.listDisplaySources();
    const screens = (sources || []).filter(s => s.kind === 'screen');
    const windows = (sources || []).filter(s => s.kind === 'window');
    if (!screens.length && !windows.length) {
      body.innerHTML = '<p style="padding:18px;text-align:center;color:var(--v2-ink-muted);">Permití «Grabación de pantalla» en Ajustes del sistema para compartir.</p>';
      return;
    }
    const renderCards = (items) => `<div class="v2-screen-grid">${items.map(s => `
      <button type="button" class="v2-screen-card" data-v2-pick-screen="${esc(s.id)}">
        <div class="v2-screen-thumb">${s.thumbnail ? `<img src="${esc(s.thumbnail)}" alt="${esc(s.name)}">` : ICONS.screenShare}</div>
        <span>${esc(s.name)}</span>
      </button>`).join('')}</div>`;
    body.innerHTML = `
      ${screens.length ? `<div class="v2-contacts-sec-head" style="margin-bottom:8px;"><span>Pantallas completas</span><small>${screens.length}</small></div>${renderCards(screens)}` : ''}
      ${windows.length ? `<div class="v2-contacts-sec-head" style="margin:16px 0 8px;"><span>Ventanas abiertas</span><small>${windows.length}</small></div>${renderCards(windows)}` : ''}
    `;
  } catch {
    body.innerHTML = '<p style="padding:18px;text-align:center;color:var(--v2-ink-muted);">No se pudieron listar las pantallas. Verificá los permisos del sistema.</p>';
  }
}

document.addEventListener('click', (e) => {
  const pick = e.target?.closest?.('[data-v2-pick-screen]');
  if (!pick) return;
  const srcId = pick.dataset.v2PickScreen;
  if (!srcId) return;
  closeDialog('v2-screen-picker-dialog');
  window.viaDesktop?.selectDisplaySource?.(srcId).then(() => startDisplayMediaShare(false)).catch(() => {});
});

// Hold-to-record + swipe-up lock (🔒) + swipe-left cancel on the Mic button and morphed REC button
let suppressVoiceClickUntil = 0;
(() => {
  let holding = false, holdTimer = null, startX = 0, startY = 0, startedByHold = false, activePid = null, activeBtn = null;
  const resetGestureVisuals = () => {
    const row = document.querySelector('#v2-audio-stage .v2-audio-stage-row');
    if (row) { row.style.transform = ''; row.classList.remove('is-cancel-near', 'is-lock-near'); }
  };
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target?.closest?.('[data-v2-action="toggle-capture-mode"], [data-v2-action="toggle-voice"], #v2-send-hybrid-btn.is-rec-btn, #v2-send-hybrid-btn.is-voice-hybrid');
    if (!btn || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    holding = true;
    startedByHold = false;
    startX = e.clientX;
    startY = e.clientY;
    activePid = e.pointerId;
    activeBtn = btn;
    try { btn.setPointerCapture(e.pointerId); } catch {}
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!holding) return;
      startedByHold = true;
      suppressVoiceClickUntil = performance.now() + 550;
      if (appState.emojiTrayOpen) { appState.emojiTrayOpen = false; pickerState.mode = 'closed'; renderEmojiPickerPanel(); syncPickerTriggerBtn(); }
      if (btn.classList.contains('is-video-note') || voiceState.captureMode === 'video') {
        holding = false;
        startedByHold = false;
        try { if (activePid !== null) btn.releasePointerCapture(activePid); } catch {}
        activePid = null;
        activeBtn = null;
        triggerHaptic(12);
        openLiveCamera(false, true);
        return;
      }
      voiceState.open = true;
      voiceState.tab = 'record';
      voiceState.locked = false;
      triggerHaptic(10);
      startVoiceRecording();
    }, 170);
  });
  document.addEventListener('pointermove', (e) => {
    if (!holding || !startedByHold || voiceState.mode !== 'recording') return;
    if (activePid !== null && e.pointerId !== activePid) return;
    const dy = e.clientY - startY;
    const dx = e.clientX - startX;
    const row = document.querySelector('#v2-audio-stage .v2-audio-stage-row');
    const hint = document.getElementById('v2-voice-gesture-hint');
    if (row && !voiceState.locked) {
      const clampedX = Math.max(-84, Math.min(0, dx));
      const clampedY = Math.max(-44, Math.min(0, dy));
      if (Math.abs(dx) > Math.abs(dy) && dx < -10) {
        row.style.transform = `translate3d(${(clampedX * 0.45).toFixed(1)}px, 0, 0)`;
        row.classList.toggle('is-cancel-near', dx < -36);
        row.classList.remove('is-lock-near');
        if (hint) hint.textContent = dx < -36 ? '← Soltá para cancelar' : '← Deslizá para cancelar';
      } else if (dy < -10) {
        row.style.transform = `translate3d(0, ${(clampedY * 0.25).toFixed(1)}px, 0)`;
        row.classList.toggle('is-lock-near', dy < -20);
        row.classList.remove('is-cancel-near');
        if (hint) hint.textContent = '🔒 Subí para fijar';
      } else {
        row.style.transform = '';
        row.classList.remove('is-cancel-near', 'is-lock-near');
        if (hint) hint.textContent = '↑ Fijar · ← Cancelar';
      }
    }
    if (dy < -40 && !voiceState.locked) {
      voiceState.locked = true;
      resetGestureVisuals();
      triggerHaptic([10, 20, 15]);
      renderVoiceBar();
      showToast('🔒 Grabación fijada (manos libres)');
    } else if (dx < -72 && !voiceState.locked) {
      holding = false;
      startedByHold = false;
      suppressVoiceClickUntil = performance.now() + 450;
      resetGestureVisuals();
      triggerHaptic(20);
      stopVoiceSession(false);
      showToast('Grabación cancelada');
    }
  });
  const finishHold = (e) => {
    clearTimeout(holdTimer);
    if (!holding) return;
    if (activeBtn && activePid !== null) {
      try { activeBtn.releasePointerCapture(activePid); } catch {}
    }
    holding = false;
    activePid = null;
    activeBtn = null;
    resetGestureVisuals();
    if (startedByHold) {
      suppressVoiceClickUntil = performance.now() + 450;
      startedByHold = false;
      if (voiceState.mode === 'recording' && !voiceState.locked) {
        stopVoiceSession(appState.voiceInstantSend ? 'send' : 'preview');
      }
    }
  };
  document.addEventListener('pointerup', finishHold);
  document.addEventListener('pointercancel', finishHold);
})();

let suppressCameraClickUntil = 0;

document.addEventListener('submit', ev => {
  if (ev.target.id !== 'v2-compose-form') return;
  ev.preventDefault();
  const input = document.querySelector('#v2-compose-input');
  const text = input?.value.trim() || '';
  const hasAtts = appState.draftAttachments.length > 0;
  if ((!text && !hasAtts) || !appState.activePeerId) return;
  const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
  const blobToDataPayload = (blob, fallbackMime) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const dataUrl = String(fr.result || '');
      const idx = dataUrl.indexOf(',');
      resolve({ base64: idx >= 0 ? dataUrl.slice(idx + 1) : '', mime: blob.type || fallbackMime });
    };
    fr.onerror = () => reject(new Error('No se pudo leer el archivo'));
    fr.readAsDataURL(blob);
  });
  const blobUrlToBase64 = (blobUrl, fallbackMime = 'image/png', fileObj = null) =>
    (fileObj instanceof Blob ? Promise.resolve(fileObj) : fetch(blobUrl).then(r => r.blob()))
      .then(blob => {
        const mime = blob.type || fallbackMime;
        const isCompressibleImg = /^image\/(png|jpeg|jpg|webp|avif)$/i.test(mime);
        if (!isCompressibleImg || blob.size <= 1_200_000) {
          return blobToDataPayload(blob, fallbackMime);
        }
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              const maxDim = 1920;
              let w = img.naturalWidth || img.width || 1280;
              let h = img.naturalHeight || img.height || 720;
              if (w > maxDim || h > maxDim) {
                const scale = Math.min(maxDim / w, maxDim / h);
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));
              }
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (!ctx) return resolve(blobToDataPayload(blob, fallbackMime));
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(compressed => {
                if (compressed && compressed.size < blob.size) {
                  resolve(blobToDataPayload(compressed, 'image/jpeg'));
                } else {
                  resolve(blobToDataPayload(blob, fallbackMime));
                }
              }, 'image/jpeg', 0.85);
            } catch {
              resolve(blobToDataPayload(blob, fallbackMime));
            }
          };
          img.onerror = () => resolve(blobToDataPayload(blob, fallbackMime));
          img.src = blobUrl;
        });
      });

  if (hasAtts && appState.peers.find(p => p.id === appState.activePeerId)?.kind === 'group') {
    showToast('Por ahora los grupos son sólo de texto: mandá el archivo a cada persona desde su chat.');
    return;
  }
  if (hasAtts) {
    const peerForAtts = appState.peers.find(p => p.id === appState.activePeerId);
    const toSend = [...appState.draftAttachments];
    appState.draftAttachments = [];
    renderDraftThumbs();
    if (peerForAtts && (peerForAtts.kind === 'space' || peerForAtts.kind === 'channel')) {
      const firstImg = toSend.find(a => a.isImage && a.url) || null;
      // Every other attachment (any file, more images) goes to the group as a file.
      const groupFiles = toSend.filter((a) => a !== firstImg && (a.file || a.url));
      if (groupFiles.length && appState.coreConnected && window.ViaCoreApi) {
        Promise.all(groupFiles.map((a) => sendAttachmentToGroup(a, peerForAtts)))
          .then(() => { showToast(groupFiles.length === 1 ? `Archivo compartido en ${peerForAtts.name}` : `${groupFiles.length} archivos compartidos en ${peerForAtts.name}`); return tryLoadLiveState().then(() => renderMessages()); })
          .catch((err) => showToast(err?.message || 'No se pudo compartir el archivo en el grupo'));
      }
      if (!firstImg && !text) { input.value = ''; autoGrowCompose(input); return; }
      const optMsg = {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        dir: 'out',
        text,
        time: 'Ahora',
        _pending: true,
        _pendingAt: Date.now(),
        ...(firstImg ? { gif: { src: firstImg.url, title: firstImg.name, isVideo: false } } : {}),
      };
      list.push(optMsg);
      peerForAtts.preview = text || firstImg?.name || 'Imagen adjunta';
      peerForAtts.lastTime = 'Ahora';
      input.value = '';
      autoGrowCompose(input);
      if (peerForAtts.isAgent) {
        agentThinkingByPeer.set(peerForAtts.id, { since: Date.now(), baselineCount: list.length });
      }
      renderMessages();
      if (appState.coreConnected && window.ViaCoreApi) {
        const payloadWork = firstImg
          ? blobUrlToBase64(firstImg.url, firstImg.mime || 'image/png', firstImg.file || null).then(({ base64, mime }) => ({
              channelId: peerForAtts.id,
              text,
              imageBase64: base64,
              imageMime: mime,
              imageName: firstImg.name || 'captura.png',
            }))
          : Promise.resolve({ channelId: peerForAtts.id, text });
        payloadWork
          .then(payload => window.ViaCoreApi.callCoreAction('message.send', { ...payload, ...(composeRoom(peerForAtts) ? { room: composeRoom(peerForAtts) } : {}) }))
          .then(res => {
            delete optMsg._pending;
            delete optMsg._pendingAt;
            if (res?.id) optMsg.id = res.id;
            return tryLoadLiveState().then(() => renderMessages());
          })
          .catch(err => {
            delete optMsg._pending;
            delete optMsg._pendingAt;
            if (peerForAtts.isAgent) agentThinkingByPeer.delete(peerForAtts.id);
            renderMessages();
            showToast(err?.message || 'No se pudo enviar la imagen al canal');
          });
      }
      return;
    }
    for (const att of toSend) {
      if (att.isImage || att.isVideo) {
        list.push({ id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, dir: 'out', text: '', time: 'Ahora', _localOnly: true, gif: { src: att.url, title: att.name, isVideo: att.isVideo } });
      } else {
        list.push({ id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, dir: 'out', text: '', time: 'Ahora', _localOnly: true, file: { name: att.name, size: att.size, speed: '⚡ P2P directo' } });
      }
      if (appState.coreConnected && window.ViaCoreApi && peerForAtts?.kind === 'person' && (att.file || att.url)) {
        sendAttachmentToPerson(att, peerForAtts)
          .then((n) => showToast(n > 1 ? `Archivo enviado a los ${n} equipos de ${peerForAtts.name}` : `Archivo enviado a ${peerForAtts.name}`))
          .catch(err => showToast(err?.message || 'No se pudo enviar el archivo'));
      }
    }
  }
  if (!text) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    if (peer) { peer.preview = 'Imagen adjunta'; peer.lastTime = 'Ahora'; }
    renderMessages();
    return;
  }
  const rawUrl = extractFirstUrl(text);
  const url = rawUrl ? sanitizeUrlClient(rawUrl) : '';
  const onlyLink = Boolean(rawUrl && (text === rawUrl || sanitizeUrlClient(text) === url));
  let link = null;
  if (url) {
    if (appState.draftPreview && sanitizeUrlClient(appState.draftPreview.url) === url) {
      link = structuredClone(appState.draftPreview);
      delete link.loading;
    } else {
      link = normalizePreviewMeta(url, smartClientFallback(url));
    }
  }
  const msg = {
    id: `u_${Date.now()}`,
    dir: 'out',
    text: onlyLink ? '' : text,
    time: 'Ahora',
    _pending: true,
    _pendingAt: Date.now(),
    ...(appState.replyTo ? { replyTo: { ...appState.replyTo } } : {}),
    ...(link ? { link } : {}),
    ...(composeRoom(appState.peers.find(p => p.id === appState.activePeerId)) ? { room: composeRoom(appState.peers.find(p => p.id === appState.activePeerId)) } : {}),
  };
  list.push(msg);
  appState.draftPreview = null;
  appState.draftUrl = '';
  appState.replyTo = null;
  const peer = appState.peers.find(p => p.id === appState.activePeerId);
  if (peer) {
    peer.preview = link?.title || text;
    peer.lastTime = 'Ahora';
  }
  input.value = '';
  autoGrowCompose(input);
  renderMessages();

  if (appState.coreConnected && !peer?.isDemoSandbox && window.ViaCoreApi && peer) {
    const outText = onlyLink ? url : text;
    if (peer.kind === 'person') {
      window.ViaCoreApi.callCoreAction('peer.message', { peerId: peer.id, text: outText })
        .then(res => {
          delete msg._pending;
          delete msg._pendingAt;
          const savedId = res?.id || res?.message?.id;
          if (savedId) msg.id = savedId;
        })
        .catch(err => {
          delete msg._pending;
          delete msg._pendingAt;
          showToast(err?.message || 'No se pudo enviar el mensaje');
        });
    } else if (peer.kind === 'group') {
      window.ViaCoreApi.callCoreAction('group.send', { id: peer.id, text: outText })
        .then(res => { delete msg._pending; delete msg._pendingAt; if (res?.id) msg.id = res.id; return tryLoadLiveState().then(() => renderMessages()); })
        .catch(err => { delete msg._pending; delete msg._pendingAt; msg._failed = true; renderMessages(); showToast(err?.message || 'No se pudo mandar al grupo'); });
    } else if (peer.kind === 'space' || peer.kind === 'channel') {
      if (peer.isAgent) {
        agentThinkingByPeer.set(peer.id, { since: Date.now(), baselineCount: list.length });
        renderMessages();
      }
      window.ViaCoreApi.callCoreAction('message.send', { channelId: peer.id, text: outText, ...(msg.room ? { room: msg.room } : {}) })
        .then(res => {
          delete msg._pending;
          delete msg._pendingAt;
          const savedId = res?.id || res?.message?.id;
          if (savedId) msg.id = savedId;
          return tryLoadLiveState().then(() => renderMessages());
        })
        .catch(err => {
          delete msg._pending;
          delete msg._pendingAt;
          showToast(err?.message || 'No se pudo publicar en el canal');
        });
    }
  } else {
    delete msg._pending;
    delete msg._pendingAt;
    if (peer?.isDemoSandbox) msg._localOnly = true;
  }

  if (url && link && (!link.image && !link.slides?.length)) {
    requestLinkPreview(url)
      .then(meta => {
        if (!meta) return;
        msg.link = normalizePreviewMeta(url, meta);
        renderMessages();
      })
      .catch(() => {});
  }
});

function autoGrowCompose(el) {
  if (!el) return;
  el.style.height = 'auto';
  const next = Math.min(160, Math.max(24, el.scrollHeight));
  el.style.height = `${next}px`;
  el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  syncHybridSendBtn();
}

// Click anywhere inside the composer capsule (including empty space next to toolbar icons) to focus the text input
document.addEventListener('click', (ev) => {
  const capsule = ev.target?.closest?.('.v2-compose-capsule');
  if (!capsule) return;
  if (ev.target.closest('button, a, input, select, textarea, audio, video, [role="button"], .v2-draft-thumb-chip')) return;
  const input = capsule.querySelector('#v2-compose-input');
  if (input && !input.disabled && !capsule.classList.contains('is-audio-mode')) {
    input.focus({ preventScroll: true });
    try {
      const len = input.value.length;
      input.setSelectionRange(len, len);
    } catch {}
  }
});

// Bidirectional GIF/screenshot paste (screenshots stage as thumbnail preview in composer; GIFs save to Recientes)
window.addEventListener('focus', () => { syncAndroidOsClipboardImage(); });
document.addEventListener('focusin', (ev) => {
  if (ev.target?.id === 'v2-compose-input') syncAndroidOsClipboardImage();
});

document.addEventListener('paste', (ev) => {
  if (!appState.activePeerId || appState.tab !== 'messages') return;
  const cd = ev.clipboardData;
  if (!cd) return;
  const mediaFiles = [...(cd.files || [])].filter(f => /^(image\/|video\/mp4)/i.test(f.type || ''));
  if (!mediaFiles.length && cd.items) {
    for (const it of [...cd.items]) {
      if (it.kind === 'file' && /^(image\/|video\/mp4)/i.test(it.type || '')) {
        const f = it.getAsFile?.();
        if (f) mediaFiles.push(f);
      }
    }
  }
  if (mediaFiles.length) {
    ev.preventDefault();
    for (const f of mediaFiles) {
      const url = URL.createObjectURL(f);
      const isVideo = /^video\//i.test(f.type || '');
      const isGif = /gif|webp/i.test(f.type || '');
      if (isGif) recordRecentGif({ gifUrl: url, previewUrl: url, title: f.name || 'GIF pegado', isVideo: false });
      appState.draftAttachments.push({
        id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: f.name || (isVideo ? 'Video pegado' : 'Captura de pantalla'),
        size: `${Math.max(0.1, f.size / (1024 * 1024)).toFixed(1)} MB`,
        url,
        file: f,
        mime: f.type || (isVideo ? 'video/mp4' : 'image/png'),
        isImage: !isVideo,
        isVideo,
      });
    }
    renderDraftThumbs();
    document.querySelector('#v2-compose-input')?.focus();
    showToast('Miniatura lista en el mensaje · Presioná Enter para enviar');
    return;
  }
  const pastedText = cd.getData('text/plain')?.trim() || '';
  const pastedHtml = cd.getData('text/html') || '';
  const htmlImgMatch = pastedHtml.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  const directMediaUrl = /^https?:\/\/\S+\.(?:gif|webp)(?:\?\S*)?$/i.test(pastedText)
    ? pastedText
    : (htmlImgMatch && /\.(?:gif|webp)(?:\?|$)/i.test(htmlImgMatch[1]) ? htmlImgMatch[1] : '');
  if (directMediaUrl) {
    ev.preventDefault();
    recordRecentGif({ gifUrl: directMediaUrl, previewUrl: directMediaUrl, title: 'GIF pegado', isVideo: false });
    const list = appState.messages[appState.activePeerId] || (appState.messages[appState.activePeerId] = []);
    list.push({ id: `pg_${Date.now()}`, dir: 'out', text: '', time: 'Ahora', gif: { src: directMediaUrl, title: 'GIF pegado', isVideo: false } });
    renderMessages();
    showToast('GIF pegado y guardado en Recientes');
    return;
  }
  const pastedUrl = extractFirstUrl(pastedText);
  if (pastedText && ev.target?.id !== 'v2-compose-input' && !ev.target?.closest?.('input, textarea, [contenteditable]')) {
    const inp = document.querySelector('#v2-compose-input');
    if (inp && !inp.disabled) {
      ev.preventDefault();
      const start = typeof inp.selectionStart === 'number' ? inp.selectionStart : inp.value.length;
      const end = typeof inp.selectionEnd === 'number' ? inp.selectionEnd : inp.value.length;
      inp.value = inp.value.slice(0, start) + pastedText + inp.value.slice(end);
      autoGrowCompose(inp);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
      return;
    }
  }
  if (pastedUrl && ev.target?.id === 'v2-compose-input') {
    requestAnimationFrame(() => scheduleDraftLinkPreview(ev.target.value, true));
  }
});

// Drag & Drop files / screenshot crops directly onto the chat feed (V1 parity drop zone)
(() => {
  let dragDepth = 0;
  document.addEventListener('dragenter', (ev) => {
    if (!appState.activePeerId || appState.tab !== 'messages') return;
    if (!ev.dataTransfer?.types?.includes('Files')) return;
    ev.preventDefault();
    dragDepth += 1;
    document.getElementById('v2-thread-pane')?.classList.add('is-drag-over');
  });
  document.addEventListener('dragover', (ev) => {
    if (!appState.activePeerId || appState.tab !== 'messages') return;
    if (!ev.dataTransfer?.types?.includes('Files')) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) document.getElementById('v2-thread-pane')?.classList.remove('is-drag-over');
  });
  document.addEventListener('drop', (ev) => {
    dragDepth = 0;
    const pane = document.getElementById('v2-thread-pane');
    pane?.classList.remove('is-drag-over');
    if (!appState.activePeerId || appState.tab !== 'messages') return;
    const files = [...(ev.dataTransfer?.files || [])];
    if (!files.length) return;
    ev.preventDefault();
    for (const f of files) {
      const isImg = /^image\//i.test(f.type || '') || /\.(png|jpe?g|gif|webp|avif)$/i.test(f.name || '');
      const isVid = /^video\//i.test(f.type || '') || /\.(mp4|webm|mov)$/i.test(f.name || '');
      const url = URL.createObjectURL(f);
      appState.draftAttachments.push({
        id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: f.name || (isVid ? 'Video' : 'Captura de pantalla'),
        size: `${Math.max(0.1, f.size / (1024 * 1024)).toFixed(1)} MB`,
        url,
        file: f,
        mime: f.type || (isImg ? 'image/png' : 'application/octet-stream'),
        isImage: isImg,
        isVideo: isVid,
      });
    }
    renderDraftThumbs();
    document.querySelector('#v2-compose-input')?.focus();
    showToast(files.length > 1 ? `${files.length} adjuntos listos · Escribí o presioná Enter para enviar` : `${files[0].name || 'Adjunto'} listo · Presioná Enter para enviar`);
  });
})();

let draftTimer = null;
function scheduleDraftLinkPreview(value, immediate = false) {
  const rawUrl = extractFirstUrl(value);
  const url = rawUrl ? sanitizeUrlClient(rawUrl) : '';
  clearTimeout(draftTimer);
  if (!url) {
    if (appState.draftPreview) { appState.draftPreview = null; appState.draftUrl = ''; renderDraftSlot(); }
    return;
  }
  if (url === appState.draftUrl && appState.draftPreview && !immediate) return;
  appState.draftUrl = url;
  if (!appState.draftPreview || sanitizeUrlClient(appState.draftPreview.url) !== url) {
    appState.draftPreview = normalizePreviewMeta(url, { ...smartClientFallback(url), loading: true });
    renderDraftSlot();
  }
  const run = () => {
    requestLinkPreview(url)
      .then(meta => {
        if (appState.draftUrl !== url) return;
        appState.draftPreview = normalizePreviewMeta(url, meta || smartClientFallback(url));
        renderDraftSlot();
      })
      .catch(() => {
        if (appState.draftUrl !== url) return;
        appState.draftPreview = normalizePreviewMeta(url, smartClientFallback(url));
        renderDraftSlot();
      });
  };
  if (immediate) run();
  else draftTimer = setTimeout(run, 180);
}

document.addEventListener('input', ev => {
  if (ev.target.id === 'v2-compose-input') {
    autoGrowCompose(ev.target);
    syncHybridSendBtn();
    scheduleDraftLinkPreview(ev.target.value, false);
    return;
  }
  if (ev.target.id === 'v2-contact-search') {
    appState.search = ev.target.value;
    const listEl = document.querySelector('#v2-contact-list');
    const activePeer = appState.peers.find(p => p.id === appState.activePeerId);
    if (listEl) listEl.innerHTML = renderContactListHtml(activePeer);
  } else if (ev.target.id === 'v2-chat-search-input') {
    appState.chatSearchQuery = ev.target.value;
    searchChat(appState.chatSearchQuery);
  } else if (ev.target.id === 'v2-settings-search') {
    appState.settingsQuery = ev.target.value;
    renderSettings();
    const el = document.querySelector('#v2-settings-search');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  } else if (ev.target.id === 'v2-picker-search') {
    pickerState.query = ev.target.value;
    if (pickerState.tab === 'gif') {
      clearTimeout(gifSearchTimer);
      gifSearchTimer = setTimeout(() => fetchPickerGifs(pickerState.query, pickerState.gifScope), 260);
    } else {
      renderEmojiPickerPanel();
      const el = document.querySelector('#v2-picker-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
  } else if (ev.target.id === 'v2-gal-search') {
    galleryState.query = ev.target.value;
    renderSharedGallery();
    const el = document.querySelector('#v2-gal-search');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  } else if (ev.target.id === 'v2-cmd-input') {
    renderCommandResults(ev.target.value);
  }
});

document.addEventListener('change', ev => {
  if (ev.target.matches('[data-v2-member-role]')) {
    const peer = appState.peers.find(p => p.id === appState.activePeerId);
    const mb = peer?.members?.find(x => x.id === ev.target.dataset.v2MemberRole);
    if (mb) {
      mb.role = ev.target.value;
      showToast(`Rol de ${mb.name} actualizado a ${mb.role}`);
    }
    return;
  }
  if (ev.target.id === 'v2-gal-period') {
    galleryState.period = ev.target.value;
    renderSharedGallery();
    return;
  }
  if ((ev.target.id === 'v2-import-gifs-input' || ev.target.id === 'v2-import-gifs-dir') && ev.target.files?.length) {
    const valid = [...ev.target.files].filter(f => {
      const t = f.type || '';
      const n = f.name || '';
      const isExtlessTg = /^telegram-cloud-document-/i.test(n) && f.size >= 12 * 1024 && f.size <= 2.6 * 1024 * 1024;
      return /^(image\/(gif|webp)|video\/mp4)$/i.test(t) || /\.(gif|webp|mp4)$/i.test(n) || isExtlessTg;
    }).sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0)).slice(0, MAX_RECENT_GIFS);
    ev.target.value = '';
    if (!valid.length) { showToast('No se encontraron GIFs/MP4 en esa selección'); return; }
    showToast(`Guardando ${valid.length} GIF(s) en Recientes…`);
    (async () => {
      for (const f of valid.reverse()) {
        const key = `imp_${f.name}_${f.size}`;
        await putGifBlob(key, f);
        gifObjectUrls.set(key, URL.createObjectURL(f));
        const isVideo = f.type?.startsWith('video/') || /\.mp4$/i.test(f.name || '') || /^telegram-cloud-document-/i.test(f.name || '');
        recordRecentGif({ blobKey: key, title: (f.name || 'GIF').replace(/\.[^.]+$/, ''), isVideo });
      }
      pickerState.gifScope = 'recent';
      fetchPickerGifs('', 'recent');
      showToast(`${valid.length} GIF(s) guardados en Recientes (persisten al recargar)`);
    })();
    return;
  }
  if ((ev.target.id === 'v2-camera-input' || ev.target.id === 'v2-quick-attach-input') && ev.target.files?.length && appState.activePeerId) {
    const files = [...ev.target.files];
    for (const f of files) {
      const isImg = /^image\//i.test(f.type || '') || /\.(png|jpe?g|gif|webp|avif)$/i.test(f.name || '');
      const isVid = /^video\//i.test(f.type || '') || /\.(mp4|webm|mov)$/i.test(f.name || '');
      const url = URL.createObjectURL(f);
      const rawName = String(f.name || '').trim();
      const safeFileName = (rawName && !/^blob$/i.test(rawName))
        ? rawName
        : (isVid ? `Video_${Date.now()}.mp4` : (isImg ? `Screenshot_${Date.now()}.png` : `Archivo_${Date.now()}`));
      appState.draftAttachments.push({
        id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: safeFileName,
        size: `${Math.max(0.1, f.size / (1024 * 1024)).toFixed(1)} MB`,
        url,
        file: f,
        mime: f.type || (isImg ? 'image/jpeg' : 'application/octet-stream'),
        isImage: isImg,
        isVideo: isVid,
      });
    }
    ev.target.value = '';
    renderDraftThumbs();
    document.querySelector('#v2-compose-input')?.focus();
    showToast(files.length > 1 ? `${files.length} adjuntos listos · Presioná Enter para enviar` : `${files[0].name || 'Adjunto'} listo · Presioná Enter para enviar`);
    return;
  }
  if (ev.target.id === 'v2-file-input' && ev.target.files?.length) {
    stageSendFiles(ev.target.files);
    ev.target.value = '';
    showToast('Archivo listo — elegí enviar directo o crear enlace y QR');
  }
});

document.addEventListener('click', (ev) => {
  const pickTargetBtn = ev.target?.closest?.('[data-v2-send-pick-target]');
  if (pickTargetBtn) {
    sendDeskState.targetPeerId = pickTargetBtn.dataset.v2SendPickTarget || '';
    renderSend();
    return;
  }
  const ttlBtn = ev.target?.closest?.('[data-v2-send-ttl]');
  if (ttlBtn) {
    const mins = Number(ttlBtn.dataset.v2SendTtl) || 15;
    executeCreateTempLink({ minutes: mins, updateOnly: true });
    return;
  }
  const remBtn = ev.target?.closest?.('[data-v2-remove-staged]');
  if (remBtn) {
    const id = remBtn.dataset.v2RemoveStaged;
    sendDeskState.files = sendDeskState.files.filter(f => f.id !== id);
    if (!sendDeskState.files.length) {
      if (sendDeskState.activeShare?.stop) { try { sendDeskState.activeShare.stop(); } catch {} }
      sendDeskState.activeShare = null;
    }
    renderSend();
    return;
  }
  const copyBtn = ev.target?.closest?.('[data-v2-copy-text]');
  if (copyBtn) {
    const txt = copyBtn.dataset.v2CopyText || '';
    if (txt) {
      navigator.clipboard?.writeText?.(txt).catch(() => {});
      spawnViaSparks(copyBtn, { count: 6, spread: 26 });
      showToast('Enlace copiado');
    }
  }
});

document.addEventListener('error', (ev) => {
  const img = ev.target;
  if (!img || img.tagName !== 'IMG') return;
  if (img.classList.contains('v2-link-cover')) {
    img.classList.add('is-broken');
    const box = img.closest('.v2-card-media');
    if (box && !box.classList.contains('has-video')) {
      const hasOtherGood = Array.from(box.querySelectorAll('img.v2-link-cover')).some(i => i !== img && !i.classList.contains('is-broken') && i.naturalWidth > 0);
      if (!hasOtherGood) {
        box.classList.add('is-no-media');
        const msgId = box.closest('[data-v2-msg-id]')?.dataset?.v2MsgId;
        const m = msgId ? Object.values(appState.messages || {}).flat().find(x => x.id === msgId) : null;
        if (m?.link) m.link._mediaBroken = true;
        const card = box.closest('.v2-single-card');
        if (card) {
          card.classList.remove('has-media');
          card.classList.add('is-link-only-card');
          const ext = card.dataset.v2ReadUrl || m?.link?.url || '';
          card.removeAttribute('data-v2-read-link');
          if (ext) card.setAttribute('data-v2-open-external', ext);
        }
      }
    }
    return;
  }
  if (img.classList.contains('v2-gal-img')) {
    const thumbBox = img.parentElement;
    if (thumbBox) thumbBox.innerHTML = ICONS.external || ICONS.folder;
    return;
  }
  if (img.classList.contains('v2-strip-img') || img.classList.contains('v2-link-peek')) {
    img.hidden = true;
    return;
  }
  const av = img.closest('.v2-card-avatar');
  if (av) {
    const label = (av.closest('.v2-single-card, .v2-ql-details')?.querySelector('strong')?.textContent || '?').trim();
    av.textContent = (label.charAt(0) || '?').toUpperCase();
  }
}, true);

document.addEventListener('pointermove', (ev) => {
  const readerDlg = document.getElementById('v2-reader-dialog');
  if (readerDlg?.open && readerDlg.classList.contains('is-stage-fullscreen')) {
    pulseReaderFullscreenHud(readerDlg);
  }
}, { passive: true });

document.addEventListener('fullscreenchange', () => {
  const fsEl = document.fullscreenElement;
  const feedEmbed = fsEl?.classList?.contains?.('v2-hover-embed')
    ? fsEl
    : fsEl?.querySelector?.('#v2-stream .v2-hover-embed');
  if (feedEmbed && feedEmbed.closest('#v2-stream')) {
    const box = feedEmbed.closest('.v2-card-media');
    const readBtn = feedEmbed.closest('[data-v2-read-link]');
    const rect = (feedEmbed.getBoundingClientRect?.().width > 20 ? feedEmbed : box)?.getBoundingClientRect?.() || null;
    void document.exitFullscreen?.().catch(() => {});
    if (readBtn) {
      requestAnimationFrame(() => {
        openLinkReader(readBtn.dataset.v2ReadLink, readBtn.dataset.v2ReadUrl || '', 0, rect, box, true);
      });
    }
    return;
  }
  const isFs = Boolean(fsEl);
  const readerDlg = document.getElementById('v2-reader-dialog');
  if (!isFs && readerDlg?.open && readerDlg.classList.contains('is-stage-fullscreen')) {
    if (appState.quicklookFullscreen || readerState.directFullscreen) {
      closeReaderToFeedFocus();
      return;
    }
    readerDlg.classList.remove('is-stage-fullscreen');
  }
  const stageFs = isFs || Boolean(readerDlg?.classList?.contains('is-stage-fullscreen'));
  syncReaderFullscreenUi(stageFs);
});

document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') {
    const cmd = document.getElementById('v2-command-dialog');
    if (cmd?.open) {
      ev.preventDefault();
      ev.stopPropagation();
      closeDialog('v2-command-dialog');
      return;
    }
  }
  const readerDlg = document.getElementById('v2-reader-dialog');
  if (readerDlg?.open) {
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); stepReaderSlide(-1); return; }
    if (ev.key === 'ArrowRight') { ev.preventDefault(); stepReaderSlide(1); return; }
    if (ev.key === 'ArrowUp' || ev.key === 'k' || ev.key === 'K') { ev.preventDefault(); stepReaderMessage(-1); return; }
    if (ev.key === 'ArrowDown' || ev.key === 'j' || ev.key === 'J') { ev.preventDefault(); stepReaderMessage(1); return; }
    if (ev.key === ' ') {
      const v = readerDlg.querySelector('.v2-ql-video');
      if (v) { ev.preventDefault(); if (v.paused) void v.play().catch(() => {}); else v.pause(); return; }
    }
    if (ev.key === 'm' || ev.key === 'M') {
      const v = readerDlg.querySelector('.v2-ql-video');
      if (v) { ev.preventDefault(); v.muted = !v.muted; return; }
    }
    if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); setQuickLookZoom(readerState.zoom + 0.35); return; }
    if (ev.key === '-' || ev.key === '_') { ev.preventDefault(); setQuickLookZoom(readerState.zoom - 0.35); return; }
    if (ev.key === '0') { ev.preventDefault(); setQuickLookZoom(1); return; }
  }
  if (ev.key === 'Escape' && !document.querySelector('dialog[open]') && appState.tab === 'settings') {
    ev.preventDefault();
    appState.tab = 'messages';
    renderCurrentTab();
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
    ev.preventDefault();
    renderCommandResults('');
    openDialog('v2-command-dialog');
    setTimeout(() => document.querySelector('#v2-cmd-input')?.focus(), 40);
  } else if (ev.key === 'Enter' && ev.target.id === 'v2-compose-input' && !ev.shiftKey) {
    ev.preventDefault();
    document.querySelector('#v2-compose-form')?.requestSubmit();
  }
});

(async function init() {
  try {
    const savedTheme = localStorage.getItem('via_v2_theme');
    if (savedTheme) setTheme(savedTheme);
    if (localStorage.getItem('via_v2_readable') === '1') setReadable(true);
    const savedPalette = localStorage.getItem('via_v2_palette');
    if (savedPalette) setPalette(savedPalette);
    appState.feedAutoplay = localStorage.getItem('via_v2_autoplay') !== '0';
    appState.videoCcAuto = localStorage.getItem('via_v2_video_cc_auto') !== '0';
    appState.videoLang = localStorage.getItem('via_v2_video_lang') || 'auto';
    appState.videoRelated = localStorage.getItem('via_v2_video_related') !== '0';
    appState.mobileRelated = localStorage.getItem('via_v2_mobile_related') !== '0';
    appState.voiceInstantSend = localStorage.getItem('via_v2_voice_instant_send') === '1';
    appState.speculativePreload = localStorage.getItem('via_v2_preload') === '1';
    const savedFs = localStorage.getItem('via_v2_ql_fs');
    appState.quicklookFullscreen = savedFs === '1';
    // The old "Celular vinculado" and "Quién puede encontrarte" controls kept a phone number and a mode here that
    // nothing used, and earlier builds kept callers saved by name (now a saved caller is a real contact): drop them.
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('via_v2_linked_phone_') || k === 'via_v2_discovery_mode') localStorage.removeItem(k);
    }
    localStorage.removeItem('via_v2_call_allow');
    appState.labs = localStorage.getItem('via_v2_labs') === '1';
    const savedTrustedCalls = localStorage.getItem('via_v2_calls_trusted_only');
    // Off unless the person turned it on: anyone who knows your @nick can call.
    appState.callsFromTrustedOnly = savedTrustedCalls === '1';
    mirrorCallsContactsOnly();
    setTimeout(syncBatteryBanner, 1500);
    const hKey = String(appState.user?.handle || 'local').toLowerCase();
    loadContactInvitesFromStorage();
    const urlInvite = new URLSearchParams(location.search || '').get('invite');
    if (urlInvite) {
      const invHandle = String(urlInvite).trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
      if (invHandle && invHandle !== hKey && !(appState.contactInvitesIn || []).some(x => x.handle === invHandle && x.status === 'pending')) {
        appState.contactInvitesIn.unshift({
          id: `cinv_in_${Date.now().toString(36)}`,
          handle: invHandle,
          name: `@${invHandle}`,
          note: 'Invitación recibida por enlace directo',
          status: 'pending',
          at: Date.now(),
        });
        saveContactInvitesToStorage();
      }
    }
  } catch {}
  const forceDemoParam = new URLSearchParams(location.search || '').get('demo') === '1';
  let liveStateLoaded = false;
  if (window.ViaCoreApi?.setStepUpHandler) {
    window.ViaCoreApi.setStepUpHandler(({ action, needsSetup, error }) => openSecondFactorModal({
      mode: needsSetup ? 'explain' : 'unlock',
      action,
      needsSetup,
      error,
    }));
  }
  if (window.ViaCoreApi?.getNativeAuthStatus) {
    window.ViaCoreApi.getNativeAuthStatus().then(st => {
      if (st) appState.nativeAuth = st;
    }).catch(() => {});
  }
  if (forceDemoParam) {
    window.__viaForceDemo = true;
    appState.demoMode = true;
    appState.coreConnected = false;
    appState.activePeerId = window.innerWidth > 720 ? 'demo_channel' : '';
  } else {
    if (isNativeRuntime()) {
      appState.demoMode = false;
      appState.peers = [];
      appState.nearby = [];
      appState.messages = {};
      appState.user = { name: 'Este equipo', handle: '', device: 'Este equipo' };
      appState.activePeerId = '';
    }
    liveStateLoaded = Boolean(await tryLoadLiveState());
  }
  renderCurrentTab();
  updateChrome();
  requestAnimationFrame(() => {
    try { window.ViaAndroidApp?.notifyAppReady?.(); } catch {}
  });
  // Only judge the missing @nick once the core actually answered; a failed load must not look like a new account.
  if (liveStateLoaded || !hasLocalCore()) maybeShowFirstRunOnboarding();
  if (window.viaDesktop?.takePairInvitation) {
    window.viaDesktop.takePairInvitation().then(u => { if (u) handleViaUri(u); }).catch(() => {});
  }
  if (window.viaDesktop?.onPairInvitation) {
    window.viaDesktop.onPairInvitation(u => { if (u) handleViaUri(u); });
  }
  setTimeout(() => {
    hydrateRecentGifBlobs().catch(() => {});
    if (new URLSearchParams(location.search).get('sync_tg') === '1' || loadRecentGifsRaw().length < 6) {
      importFromLocalTelegramBridge().catch(() => {});
    }
  }, 450);
})();

// Styled New Channel Dialog listeners (live avatar preview, visibility toggle & real/local creation)
(() => {
  const dlg = document.querySelector('#v2-new-channel-dialog');
  const form = document.querySelector('#v2-new-channel-form');
  const nameInput = document.querySelector('#v2-new-ch-name');
  const descInput = document.querySelector('#v2-new-ch-desc');
  const avatarEl = document.querySelector('#v2-new-ch-avatar');
  if (!dlg || !form) return;

  nameInput?.addEventListener('input', () => {
    const ch = (nameInput.value || '').trim().charAt(0).toUpperCase();
    if (avatarEl) avatarEl.textContent = ch || '#';
  });

  dlg.addEventListener('click', (ev) => {
    const visBtn = ev.target.closest('[data-v2-new-ch-vis]');
    if (visBtn) {
      dlg.dataset.visibility = visBtn.dataset.v2NewChVis;
      dlg.querySelectorAll('[data-v2-new-ch-vis]').forEach(b => b.classList.toggle('is-active', b === visBtn));
      return;
    }
    const memBtn = ev.target.closest('[data-v2-new-ch-member]');
    if (memBtn) {
      const next = !memBtn.classList.contains('is-selected');
      memBtn.classList.toggle('is-selected', next);
      memBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      return;
    }
    if (ev.target.closest('[data-v2-new-ch-invite]')) {
      dlg.close();
      openInviteModal();
    }
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const name = (nameInput?.value || '').trim();
    if (!name) { nameInput?.focus(); return; }
    const description = (descInput?.value || '').trim();
    const visibility = dlg.dataset.visibility === 'public' ? 'public' : 'private';
    const isPublic = visibility === 'public';
    const selectedMemberIds = [...dlg.querySelectorAll('[data-v2-new-ch-member].is-selected')].map(b => b.dataset.v2NewChMember).filter(Boolean);
    if (selectedMemberIds.length === 0) {
      showToast('Seleccioná al menos 1 suscriptor para crear el canal');
      dlg.querySelector('[data-v2-new-ch-member]')?.focus();
      return;
    }
    const submitBtn = document.querySelector('#v2-new-ch-submit');
    if (submitBtn) submitBtn.disabled = true;
    try {
      let createdId = `ch_${Date.now()}`;
      if (appState.coreConnected && window.ViaCoreApi) {
        try {
          const res = await window.ViaCoreApi.callCoreAction('channel.create', {
            name,
            description,
            visibility,
            peerIds: selectedMemberIds,
            members: selectedMemberIds,
          });
          const resId = res?.id || res?.channel?.id;
          if (!resId) throw new Error('No se recibió el ID del canal creado');
          createdId = resId;
          await tryLoadLiveState();
        } catch (err) {
          showToast(err?.message || 'No se pudo crear el canal');
          return;
        }
      }
      if (!appState.peers.some(p => p.id === createdId)) {
        const count = 1 + selectedMemberIds.length;
        appState.peers.unshift({
          id: createdId,
          name,
          subtitle: description || `${isPublic ? 'Canal público' : 'Canal privado E2EE'} · ${count} ${count === 1 ? 'miembro' : 'miembros'}`,
          kind: 'space',
          isPublic,
          online: true,
          unread: 0,
          sharePct: 10,
          lastTime: 'Ahora',
          preview: description || 'Canal creado',
        });
        appState.messages[createdId] = [{
          id: `m_${Date.now()}`,
          dir: 'out',
          text: `Canal «${name}» creado (${isPublic ? 'público con enlace' : 'privado E2EE'}) · ${selectedMemberIds.length} ${selectedMemberIds.length === 1 ? 'suscriptor' : 'suscriptores'}.`,
          time: 'Ahora',
        }];
      }
      appState.activePeerId = createdId;
      appState.tab = 'messages';
      dlg.close();
      renderCurrentTab();
      showToast(`Canal «${name}» creado · ${selectedMemberIds.length} ${selectedMemberIds.length === 1 ? 'suscriptor' : 'suscriptores'}`);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
})();

// Touch & desktop autoplay are unified inside feedVideoPlayer.scheduleFocusCheck (debounced on scroll/scrollend)
// so fast feed swiping never spawns video decoders or MutationObserver thrash mid-gesture.

// Media watchdog: a connected call whose incoming audio stopped for 20 s is over (the other side left without a
// hangup reaching us). Called every 5 s by the Android app (timers here freeze with the screen off) and by a timer.
async function viaCallWatch() {
  const pc = callState.pc;
  if (!callState.active || !pc || callState.phase !== 'connected') return 'idle';
  let bytes = 0;
  try { (await pc.getStats()).forEach((s) => { if (s.type === 'inbound-rtp') bytes += s.bytesReceived || 0; }); } catch { return 'nostats'; }
  const seen = callState.mediaSeen || (callState.mediaSeen = { bytes: -1, at: Date.now() });
  if (bytes !== seen.bytes) { seen.bytes = bytes; seen.at = Date.now(); return 'ok'; }
  if (Date.now() - seen.at < 20000 || callState.pc !== pc) return 'waiting';
  const id = callState.callId;
  logCallEnd('watchdog', id);
  stopCallSession();
  closeDialog('v2-call-dialog');
  if (id) sendCallSignal({ type: 'hangup', callId: id });
  showToast('Se cortó la llamada');
  return 'ended';
}
window.__viaCallWatch = viaCallWatch;
setInterval(() => { viaCallWatch().catch(() => {}); }, 5000);
