import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const rendererDir = path.join(rootDir, 'renderer');
const stagingRequested = process.env.VIA_PAGES_ENV === 'staging';
const outDir = path.join(rootDir, process.env.VIA_PAGES_OUT || (stagingRequested ? 'dist-pages-staging' : 'dist-pages'));
// Staging builds point the web app at another relay: VIA_PAGES_ENV=staging (or VIA_PAGES_RELAY_ENDPOINT) + VIA_PAGES_RELAY_TOKEN.
const relayEndpoint = process.env.VIA_PAGES_RELAY_ENDPOINT
  || (stagingRequested ? 'https://via-relay-staging.fitaliano.workers.dev' : 'https://via-relay.fitaliano.workers.dev');
const isStagingBuild = stagingRequested || relayEndpoint.includes('via-relay-staging');
if (isStagingBuild && !process.env.VIA_PAGES_RELAY_TOKEN) {
  console.error('[build-pages] Falta VIA_PAGES_RELAY_TOKEN para compilar el sitio de staging (nunca se usa el token de producción).');
  process.exit(1);
}
const relayToken = process.env.VIA_PAGES_RELAY_TOKEN || 'tWju0w9azAGBFfhLp6h54D8Tj3efJYuHfInOyth_ECE';
const siteOrigin = process.env.VIA_PAGES_SITE_ORIGIN || (isStagingBuild ? 'https://via-p2p-staging.pages.dev' : 'https://via-p2p.pages.dev');

console.log('[build-pages] Preparando paquete Cloudflare Pages...');

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
fs.mkdirSync(outDir, { recursive: true });

// Copy the renderer files
fs.cpSync(rendererDir, outDir, { recursive: true });
// Identity v2: the browser verifies device maps with the same code as Vía and the relay.
fs.copyFileSync(path.join(rootDir, 'core/account-map.js'), path.join(outDir, 'v2/modules/account-map.js'));
fs.copyFileSync(path.join(rootDir, 'core/account-sync.js'), path.join(outDir, 'v2/modules/account-sync.js'));

// Crear _worker.js
const workerContent = `import QRCode from 'qrcode';

const RELAY_ENDPOINT = ${JSON.stringify(relayEndpoint)};
const RELAY_TOKEN = ${JSON.stringify(relayToken)};
const SITE_ORIGIN = ${JSON.stringify(siteOrigin)};

const ALLOWED_ORIGIN_RE = /^https:\\/\\/(?:(?:[a-z0-9-]+\\.)?via-p2p(?:-staging)?\\.pages\\.dev|(?:www\\.)?viah\\.app)$|^http:\\/\\/(?:localhost|127\\.0\\.0\\.1)(?::\\d{1,5})?$/i;

function corsOriginFor(request) {
  const origin = request.headers.get('origin') || '';
  if (!origin) return SITE_ORIGIN;
  return ALLOWED_ORIGIN_RE.test(origin) ? origin : SITE_ORIGIN;
}

function apiHeaders(request, extra = {}) {
  return {
    'content-type': 'application/json',
    'access-control-allow-origin': corsOriginFor(request),
    'vary': 'Origin',
    'cache-control': 'no-store',
    ...extra
  };
}

const previewRateMap = new Map();
function allowPreviewRate(ip) {
  const key = ip || 'unknown';
  const now = Date.now();
  const entry = previewRateMap.get(key) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count++;
  previewRateMap.set(key, entry);
  if (previewRateMap.size > 512) {
    const first = previewRateMap.keys().next().value;
    if (first !== key) previewRateMap.delete(first);
  }
  return entry.count <= 40;
}

function isPublicWebTarget(u) {
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return false;
  if (u.port && !['80', '443'].includes(u.port)) return false;
  const host = u.hostname.replace(/^\\[|\\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return false;
  if (!host.includes('.') && !host.includes(':')) return false;
  if (/^\\d{1,3}(?:\\.\\d{1,3}){3}$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224 || a === 198) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0)) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  if (host.includes(':')) {
    if (/^(?:::1|::|fe[89ab]|fc|fd|::ffff:)/i.test(host)) return false;
  }
  for (const key of u.searchParams.keys()) {
    if (/token|secret|password|signature|credential|^key$|^code$|^auth$/i.test(key)) return false;
  }
  return true;
}

async function relayWeb(path, { method = 'GET', body, clientIp = '' } = {}) {
  return fetch(\`\${RELAY_ENDPOINT}/v1/web\${path}\`, {
    method,
    headers: {
      authorization: \`Bearer \${RELAY_TOKEN}\`,
      ...(clientIp ? { 'x-via-client-ip': clientIp } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'access-control-allow-origin': corsOriginFor(request),
          'vary': 'Origin',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, authorization'
        }
      });
    }

    // Session check endpoint (401 without a token -> shows the login/onboarding screen)
    if (url.pathname === '/api/system-auth/status') {
      const auth = request.headers.get('authorization') || '';
      if (!auth || !auth.startsWith('Bearer ')) {
        return new Response(JSON.stringify({ ok: false, error: 'Sesión no iniciada' }), {
          status: 401,
          headers: {
            'content-type': 'application/json',
            'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
            'cache-control': 'no-store'
          }
        });
      }
      const token = auth.replace(/^Bearer\\s+/i, '').trim();
      const sRes = await relayWeb('/session?token=' + encodeURIComponent(token));
      const sess = sRes.ok ? await sRes.json().catch(() => null) : null;
      return new Response(JSON.stringify({
        authenticated: true,
        user: { name: sess?.identity?.person || 'Vía Web', handle: sess?.identity?.handle || 'web' },
        device: sess?.identity?.device || 'Cloudflare Pages'
      }), {
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // Persistent QR sign-in challenge in a Durable Object
    if (url.pathname === '/api/auth/challenge') {
      const r = await relayWeb('/challenge' + url.search);
      const data = await r.json();
      // The approving device answers to the site that showed the QR (staging, a preview or production).
      if (data.qrUri) data.qrUri = data.qrUri.replace(/([?&]host=)[^&]*/, '$1' + encodeURIComponent(url.host));
      let qr = '';
      try {
        const svg = await QRCode.toString(data.qrUri, {
          type: 'svg',
          margin: 1,
          color: { dark: '#0c0f0c', light: '#ffffff' }
        });
        qr = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
      } catch (err) {
        qr = '';
      }
      return new Response(JSON.stringify({ ...data, qr }), {
        status: r.status,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // Clean SVG QR generator for temporary links from the web
    if (url.pathname === '/api/qr' && request.method === 'GET') {
      const text = String(url.searchParams.get('text') || '').trim().slice(0, 1200);
      if (!text) return new Response(JSON.stringify({ error: 'text requerido' }), { status: 400, headers: apiHeaders(request) });
      try {
        const svg = await QRCode.toString(text, {
          type: 'svg',
          margin: 1,
          color: { dark: '#0c0f0c', light: '#ffffff' }
        });
        return new Response(JSON.stringify({ qr: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg) }), {
          status: 200,
          headers: apiHeaders(request)
        });
      } catch {
        return new Response(JSON.stringify({ error: 'No se pudo generar el QR' }), { status: 500, headers: apiHeaders(request) });
      }
    }

    // Remote approval from a phone / Android
    if (url.pathname === '/api/auth/approve' && request.method === 'POST') {
      const bodyText = await request.text();
      const r = await relayWeb('/approve', { method: 'POST', body: bodyText });
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // QR status polling
    if (url.pathname === '/api/auth/poll') {
      const r = await relayWeb('/poll' + url.search);
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // Identity v2: account claim (create / add this browser) and gated recovery copy.
    if ((url.pathname === '/api/auth/account' || url.pathname === '/api/auth/account-recovery') && request.method === 'POST') {
      const r = await relayWeb(url.pathname === '/api/auth/account' ? '/account' : '/account-recovery', { method: 'POST', body: await request.text(), clientIp: request.headers.get('cf-connecting-ip') || '' });
      return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin', 'cache-control': 'no-store' } });
    }

    // Self-sovereign sign-up on the web
    if (url.pathname === '/api/auth/register') {
      const bodyText = await request.text();
      const r = await relayWeb('/register', { method: 'POST', body: bodyText, clientIp: request.headers.get('cf-connecting-ip') || '' });
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // @nick directory to connect Web <-> Web or Web <-> Android
    if (url.pathname === '/api/directory/lookup') {
      const r = await relayWeb('/directory' + url.search);
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // No nearby discovery here: behind this proxy the relay would see this Worker's address and location, not the
    // browser's, and group every web visitor together. Desktop and Android talk to the relay directly.

    // 2FA login: requires @user + 2FA code (disabled on the zero-knowledge web relay)
    if (url.pathname === '/api/auth/totp-login') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'Método no permitido.' }), {
          status: 405,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin', 'cache-control': 'no-store' }
        });
      }
      const body = await request.json().catch(() => ({}));
      const rawNick = String(body.nick || body.handle || '').trim().replace(/^@+/, '');
      const code = String(body.code || '').replace(/\\s+/g, '');
      if (rawNick.length < 2 || !/^\\d{6}$/.test(code)) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'Ingresá tu @usuario junto con el código de 6 dígitos del autenticador.'
        }), {
          status: 400,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin', 'cache-control': 'no-store' }
        });
      }
      return new Response(JSON.stringify({
        ok: false,
        error: 'El acceso por @usuario + código 2FA solo funciona conectado a tu equipo local (Vía Escritorio). En la web ingresá con Escanear QR o con tu @usuario + Frase de respaldo.'
      }), {
        status: 401,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin', 'cache-control': 'no-store' }
      });
    }

    // Initial web state (synced in a Durable Object)
    // The browser core (renderer/v2/modules/browser-core.js) talks to the relay itself: sealed packets only.
    if (url.pathname === '/api/relay-config') {
      return new Response(JSON.stringify({ endpoint: RELAY_ENDPOINT, accessKey: RELAY_TOKEN }), {
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin', 'cache-control': 'no-store' }
      });
    }
    if (url.pathname === '/api/state') {
      // The relay keeps no account copy any more (its /v1/web/state answers 410): this is the signed-out shape.
      const synced = null;
      const identity = synced?.identity || { person: 'Usuario Vía', handle: 'usuario', device: 'Vía Web' };
      const currentPeers = Array.isArray(synced?.peers) ? synced.peers : [];
      const currentChannels = (Array.isArray(synced?.channels) && synced.channels.length) ? synced.channels : [
        { id: 'personal', name: 'Mis dispositivos', type: 'direct', color: 'teal' },
        { id: 'general', name: 'Vía Messenger', description: 'Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.', type: 'group', color: 'lime', broadcastMode: true, systemGeneral: true }
      ];
      const currentMessages = Array.isArray(synced?.messages) ? synced.messages : [];
      return new Response(JSON.stringify({
        appVersion: '0.15.3',
        identity: {
          public: { name: identity.person, id: 'web-' + identity.handle }
        },
        device: {
          name: 'Vía Web (' + identity.person + ')',
          platform: 'web',
          addresses: [],
          via: { nick: identity.handle }
        },
        devices: currentPeers,
        peers: currentPeers,
        nearby: [],
        discovery: { enabled: true, status: 'Visible en tu red · Buscando usuarios cercanos' },
        chat: {
          identity: { person: identity.person, handle: identity.handle }
        },
        channels: currentChannels,
        channelInvites: [],
        messages: currentMessages,
        transfers: [],
        pairings: [],
        approvals: [],
        files: [],
        shares: [],
        outgoingPairs: [],
        agents: [],
        agentReviewGroups: [],
        telegramArchives: [],
        remoteChat: {
          enabled: true,
          status: 'connecting',
          endpoint: RELAY_ENDPOINT,
          accessKey: RELAY_TOKEN,
          peers: []
        },
        remoteSetup: { status: 'idle', incoming: [], outgoing: [] },
        security: { biometricAvailable: false, lockOnSleep: false },
        preferences: { appearance: { theme: 'dark', detail: 'detailed' }, nearbyDiscovery: true },
        capabilities: { directFileTransfer: true }
      }), {
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin',
          'cache-control': 'no-store'
        }
      });
    }

    // Ephemeral / web file upload
    if (url.pathname.startsWith('/api/upload') && request.method === 'POST') {
      const filename = decodeURIComponent(request.headers.get('x-filename') || 'archivo.bin');
      const fileId = 'file_' + crypto.randomUUID();
      return new Response(JSON.stringify({
        id: fileId,
        name: filename,
        status: 'completed'
      }), {
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin'
        }
      });
    }

    // Link previews for the web (parity with macOS: X/Syndication+FxTwitter, YouTube, TikTok, Instagram, GitHub, OpenGraph + favicons + reader)
    async function fetchWebLinkPreview(rawUrl, wantCover = true, wantDetail = false, clientReq = null) {
      const m = String(rawUrl || '').match(/https?:\\/\\/[^\\s<>"']+/i);
      const rawTarget = m ? m[0].replace(/[),.;!?]+$/, '') : '';
      if (!rawTarget) return null;
      let u;
      try { u = new URL(rawTarget); } catch { return null; }
      if (!isPublicWebTarget(u)) return null;
      const lowerHost = u.hostname.toLowerCase();
      for (const k of [...u.searchParams.keys()]) {
        const lk = k.toLowerCase();
        if (lk.startsWith('utm_') || lk.startsWith('pf_rd_') || lk.startsWith('pd_rd_') || ['ref','ref_','ref_src','ref_url','referrer','fbclid','gclid','gbraid','wbraid','msclkid','twclid','yclid','mc_cid','mc_eid','_ga','_gl','igshid','igsh','dmpr','si','tracking_id','matt_tool','matt_word','pdp_filters','position','search_layout','type','wid','sid','polycard_client','be_origin','overlay_label','overlay_label_capability','origin'].includes(lk)) {
          u.searchParams.delete(k);
        }
      }
      if ((lowerHost.includes('mercadolibre.') || lowerHost.includes('mercadolivre.')) && u.hash && /(?:polycard_client|tracking_id|search_layout|be_origin|wid=|sid=|origin=)/i.test(u.hash)) {
        u.hash = '';
      }
      const target = u.href.replace(/\\?$/, '');

      const reqUa = String(clientReq?.headers?.get('user-agent') || '').trim();
      const safeClientUa = (reqUa.length >= 20 && reqUa.length <= 260 && /Mozilla\\/5\\.0/i.test(reqUa) && !/(?:bot|crawler|spider|curl|wget|python|cloudflare|preview)/i.test(reqUa)) ? reqUa : '';
      const UA = safeClientUa || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
      const reqLang = String(clientReq?.headers?.get('accept-language') || '').trim();
      const ACCEPT_LANG = (reqLang && reqLang.length <= 96 && /^[a-zA-Z0-9,;=.\\s_-]+$/.test(reqLang)) ? reqLang : 'es-AR,es;q=0.9,en;q=0.8';
      const CRAWLER_UA = 'WhatsApp/2.24.10.76 A';
      const host = u.hostname.replace(/^www\\./, '').toLowerCase();
      const out = { url: target, host, site: host, title: '', description: '', image: '', favicon: '', hasVideo: false };

      function parsePriceNumber(str) {
        const cleaned = String(str || '').replace(/[^\\d.,]/g, '').trim();
        if (!cleaned) return NaN;
        const hasDot = cleaned.includes('.');
        const hasComma = cleaned.includes(',');
        if (hasDot && hasComma) {
          return cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
            ? Number(cleaned.replace(/\\./g, '').replace(',', '.'))
            : Number(cleaned.replace(/,/g, ''));
        }
        if (hasComma) {
          return /,(\\d{3})(?:,\\d{3})*$/.test(cleaned)
            ? Number(cleaned.replace(/,/g, ''))
            : Number(cleaned.replace(',', '.'));
        }
        if (hasDot) {
          return /\\.\\d{3}(?:\\.\\d{3})*$/.test(cleaned)
            ? Number(cleaned.replace(/\\./g, ''))
            : Number(cleaned);
        }
        return Number(cleaned);
      }

      function formatPrice(rawAmount, rawCurrency = '') {
        if (rawAmount === undefined || rawAmount === null || rawAmount === '') return '';
        const str = String(rawAmount).trim();
        if (!str) return '';
        let currency = String(rawCurrency || '').trim().toUpperCase();
        if (!currency) {
          const cm = str.match(/\\b(ARS|USD|EUR|BRL|GBP|MXN|CLP|COP|UYU)\\b/i);
          if (cm) currency = cm[1].toUpperCase();
        }
        const num = parsePriceNumber(str);
        if (!Number.isFinite(num) || num <= 0) return /^[$€£R]|ARS|USD|BRL|EUR/i.test(str) ? str.slice(0, 48) : '';
        const hasDecimals = Math.abs(num - Math.round(num)) > 0.001;
        const formatted = num.toLocaleString('es-AR', { minimumFractionDigits: hasDecimals ? 2 : 0, maximumFractionDigits: hasDecimals ? 2 : 0 });
        const symbols = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', GBP: '£', MXN: 'MX$', CLP: 'CLP $', COP: 'COP $', UYU: '$U' };
        const sym = symbols[currency] || (currency ? currency + ' ' : '$');
        const suffix = currency && !['USD', 'EUR', 'BRL', 'GBP'].includes(currency) ? (' ' + currency) : '';
        return (sym + ' ' + formatted + suffix).replace(/\\s+/g, ' ').trim();
      }

      function decodeHtml(s) {
        return String(s || '')
          .replace(/<[^>]*>/g, '')
          .replace(/&(?:amp|quot|apos|lt|gt|nbsp);|&#(?:x[0-9a-f]+|\\d+);/gi, function(e) {
            const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
            const low = e.toLowerCase();
            if (named[low]) return named[low];
            const n = e[2] && e[2].toLowerCase() === 'x' ? parseInt(e.slice(3, -1), 16) : Number(e.slice(2, -1));
            return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
          })
          .replace(/\\s+/g, ' ')
          .trim();
      }

      async function toDataUri(imgUrl, maxBytes = 2 * 1024 * 1024, timeoutMs = 4500) {
        if (!imgUrl) return '';
        try {
          const r = await fetch(imgUrl, {
            headers: { 'user-agent': UA, 'accept': 'image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,*/*' },
            signal: AbortSignal.timeout(timeoutMs)
          });
          if (!r.ok) return '';
          const ct = (r.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
          if (!ct.startsWith('image/')) return '';
          const buf = await r.arrayBuffer();
          if (buf.byteLength === 0 || buf.byteLength > maxBytes) return '';
          const bytes = new Uint8Array(buf);
          let bin = '';
          for (let i = 0; i < bytes.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          }
          return 'data:' + ct + ';base64,' + btoa(bin);
        } catch { return ''; }
      }

      function syndicationToken(id) {
        return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\\.)/g, '');
      }

      // 1. X / Twitter (Syndication + FxTwitter in parallel)
      const xMatch = target.match(/^https?:\\/\\/(?:mobile\\.|www\\.)?(?:x\\.com|twitter\\.com|fxtwitter\\.com|vxtwitter\\.com)\\/([^\\/?#]+)\\/status\\/(\\d+)/i);
      if (xMatch) {
        const handle = xMatch[1];
        const statusId = xMatch[2];
        out.site = 'X';

        const fetchFx = async () => {
          const r = await fetch('https://api.fxtwitter.com/' + encodeURIComponent(handle) + '/status/' + statusId, {
            headers: { 'user-agent': UA },
            signal: AbortSignal.timeout(4000)
          });
          if (!r.ok) return null;
          const j = await r.json();
          const tw = j && j.tweet;
          if (!tw) return null;
          const pics = (tw.media?.photos || []).map(p => p.url).filter(Boolean);
          const vids = (tw.media?.videos || []).map(v => v.url).filter(Boolean);
          const thumbs = (tw.media?.videos || []).map(v => v.thumbnail_url).filter(Boolean);
          return {
            author: tw.author?.name || handle,
            handle: tw.author?.screen_name ? '@' + tw.author.screen_name : '@' + handle,
            date: tw.created_at || null,
            text: String(tw.text || ''),
            pictures: pics.length ? pics : thumbs,
            videos: vids,
            hasVideo: Boolean(tw.media?.videos?.length),
            avatar: tw.author?.avatar_url || ''
          };
        };

        const fetchSyn = async () => {
          const synUrl = 'https://cdn.syndication.twimg.com/tweet-result?id=' + statusId + '&token=' + encodeURIComponent(syndicationToken(statusId)) + '&lang=es';
          const r = await fetch(synUrl, {
            headers: { 'user-agent': UA },
            signal: AbortSignal.timeout(4000)
          });
          if (!r.ok) return null;
          const data = await r.json();
          if (!data || (!data.text && !data.user && !data.mediaDetails)) return null;
          const pictures = [], videos = [];
          let hasVideo = false;
          for (const media of (data.mediaDetails || [])) {
            if (media.type === 'photo' && media.media_url_https) pictures.push(media.media_url_https);
            if (media.type === 'video' || media.type === 'animated_gif') {
              hasVideo = true;
              const mp4 = (media.video_info?.variants || [])
                .filter(v => v.content_type === 'video/mp4' && v.url)
                .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
              if (mp4[0]) videos.push(mp4[0].url.split('?')[0]);
              if (media.media_url_https) pictures.push(media.media_url_https);
            }
          }
          const rawText = String(data.text || '').replace(/https?:\\/\\/t\\.co\\/\\w+/g, '').trim();
          return {
            author: data.user?.name ? decodeHtml(data.user.name) : handle,
            handle: data.user?.screen_name ? '@' + data.user.screen_name : '@' + handle,
            date: data.created_at || null,
            text: rawText,
            pictures: pictures.filter(u => !/\\/profile_images\\//i.test(u)),
            videos,
            hasVideo,
            avatar: data.user?.profile_image_url_https || ''
          };
        };

        const [synRes, fxRes] = await Promise.allSettled([fetchSyn(), fetchFx()]);
        const syn = synRes.status === 'fulfilled' ? synRes.value : null;
        const fx = fxRes.status === 'fulfilled' ? fxRes.value : null;
        const merged = syn || fx;
        if (merged) {
          const authorName = syn?.author || fx?.author || handle;
          const resolvedHandle = syn?.handle || fx?.handle || '@' + handle;
          const resolvedDate = syn?.date || fx?.date || null;
          const textBody = (syn?.text && syn.text.length >= (fx?.text || '').length) ? syn.text : (fx?.text || syn?.text || '');
          const pics = (syn?.pictures?.length ? syn.pictures : fx?.pictures) || [];
          const vids = (syn?.videos?.length ? syn.videos : fx?.videos) || [];
          out.title = authorName + ' on X';
          out.author = authorName;
          out.handle = resolvedHandle;
          if (resolvedDate) out.date = resolvedDate;
          out.description = textBody.slice(0, 600);
          out.hasVideo = Boolean(syn?.hasVideo || fx?.hasVideo);
          const rawAvatar = syn?.avatar || fx?.avatar || '';
          const [loadedPics, safeAvatar] = await Promise.all([
            (wantCover && pics.length)
              ? Promise.all(pics.slice(0, 6).map(async pUrl => (await toDataUri(pUrl)) || pUrl))
              : Promise.resolve([]),
            rawAvatar ? toDataUri(rawAvatar, 256 * 1024, 2000) : Promise.resolve(''),
          ]);
          const cleanPics = loadedPics.filter(Boolean);
          if (cleanPics.length) {
            out.image = cleanPics[0];
            if (cleanPics.length > 1) out.images = cleanPics;
          }
          if (safeAvatar) out.avatar = safeAvatar;
          if (wantDetail) {
            const mediaList = [];
            for (const vUrl of vids.slice(0, 4)) mediaList.push({ kind: 'player', player: { kind: 'video', url: vUrl } });
            for (const pUrl of pics.slice(0, 8)) {
              const src = (pUrl === pics[0] && out.image) ? out.image : (await toDataUri(pUrl) || pUrl);
              if (src) mediaList.push({ kind: 'image', src });
            }
            out.reader = {
              author: authorName,
              handle: resolvedHandle,
              date: resolvedDate,
              avatar: safeAvatar,
              paragraphs: textBody ? textBody.split(/\\n+/).filter(Boolean) : []
            };
            out.media = mediaList;
            out.complete = true;
          }
          return out;
        }
      }

      // 2. YouTube (oEmbed + thumbnail + embed player)
      const ytHost = host.replace(/^m\\./, '');
      let ytId = '';
      if (ytHost === 'youtu.be') {
        ytId = u.pathname.slice(1).split('/')[0];
      } else if (ytHost === 'youtube.com' || ytHost === 'youtube-nocookie.com') {
        ytId = u.searchParams.get('v') || (u.pathname.match(/^\\/(?:shorts|embed|live|v)\\/([\\w-]+)(?:\\/|$)/) || [])[1] || '';
      }
      if (/^[\\w-]{11}$/.test(ytId)) {
        out.site = 'YouTube';
        out.hasVideo = true;
        const fallbackThumb = 'https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg';
        let thumbUrl = fallbackThumb;
        let author = '';
        try {
          const oe = await fetch('https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + ytId) + '&format=json', {
            headers: { 'user-agent': UA },
            signal: AbortSignal.timeout(3500)
          });
          if (oe.ok) {
            const d = await oe.json();
            if (d.title) out.title = decodeHtml(d.title).slice(0, 180);
            if (d.author_name) author = decodeHtml(d.author_name).slice(0, 120);
            if (d.thumbnail_url) thumbUrl = d.thumbnail_url;
          }
        } catch {}
        if (!out.title) out.title = 'Video de YouTube';
        out.description = author ? ('Por ' + author + ' · YouTube') : 'Video compartido en YouTube';
        if (wantCover) out.image = await toDataUri(thumbUrl) || thumbUrl;
        if (wantDetail) {
          out.reader = { author, paragraphs: out.title ? [out.title] : [] };
          out.media = [
            { kind: 'player', player: { kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/' + ytId + '?autoplay=1&rel=0&modestbranding=1&playsinline=1', title: out.title } },
            ...(out.image ? [{ kind: 'image', src: out.image }] : [])
          ];
          out.complete = true;
        }
        return out;
      }

      // 3. TikTok (oEmbed)
      if (['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'].includes(host.replace(/^m\\./, ''))) {
        out.site = 'TikTok';
        out.hasVideo = true;
        try {
          const oe = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(target), {
            headers: { 'user-agent': UA },
            signal: AbortSignal.timeout(3500)
          });
          if (oe.ok) {
            const d = await oe.json();
            const author = d.author_name ? decodeHtml(d.author_name).slice(0, 120) : '';
            const caption = d.title ? decodeHtml(d.title).slice(0, 600) : '';
            out.title = author ? (author + ' en TikTok') : (caption || 'Video de TikTok');
            out.description = caption || 'Video compartido en TikTok';
            if (wantCover && d.thumbnail_url) out.image = await toDataUri(d.thumbnail_url) || d.thumbnail_url;
            if (wantDetail) {
              out.reader = { author, paragraphs: caption ? [caption] : [] };
              out.media = out.image ? [{ kind: 'image', src: out.image }] : [];
              out.complete = true;
            }
            return out;
          }
        } catch {}
      }

      // 4. Instagram (embed/captioned to avoid the login wall)
      if (host === 'instagram.com') {
        out.site = 'Instagram';
        const igMatch = u.pathname.match(/^\\/(p|reel|reels)\\/([\\w-]{1,40})(?:\\/|$)/);
        if (igMatch) {
          const kind = igMatch[1] === 'reels' ? 'reel' : igMatch[1];
          const code = igMatch[2];
          try {
            const igRes = await fetch('https://www.instagram.com/' + kind + '/' + code + '/embed/captioned/', {
              headers: { 'user-agent': UA, 'accept': 'text/html,application/xhtml+xml' },
              signal: AbortSignal.timeout(4000)
            });
            if (igRes.ok) {
              const html = (await igRes.text()).slice(0, 500000);
              const cleanHtml = html
                .replace(/\\\\\\\\\\//g, '/')
                .replace(/\\\\\\//g, '/')
                .replace(/\\\\"/g, '"')
                .replace(/\\\\u0026/g, '&')
                .replace(/\\\\u0025/g, '%')
                .replace(/&amp;/g, '&');
              const pics = [], vids = [];
              for (const mm of cleanHtml.matchAll(/class="EmbeddedMediaImage"[^>]*?src="(https?:\\/\\/[^"]+)"/g)) pics.push(mm[1]);
              for (const mm of cleanHtml.matchAll(/"display_url"\\s*:\\s*"(https?:\\/\\/[^"]+)"/g)) pics.push(mm[1]);
              for (const mm of cleanHtml.matchAll(/"video_url"\\s*:\\s*"(https?:\\/\\/[^"]+)"/g)) vids.push(mm[1]);
              const uMatch = html.match(/class="UsernameText"[^>]*>([^<]+)</i) || html.match(/class="CaptionUsername"[^>]*>([^<]+)</i);
              const author = uMatch ? decodeHtml(uMatch[1]).replace(/^@+/, '') : '';
              const capMatch = html.match(/class="Caption"[^>]*>([\\s\\S]*?)<(?:div\\b[^>]*class="CaptionComments"|footer\\b)/i);
              const caption = capMatch ? decodeHtml(capMatch[1].replace(/<a\\b[^>]*class="CaptionUsername"[^>]*>[\\s\\S]*?<\\/a>/i, '')) : '';
              out.hasVideo = kind === 'reel' || vids.length > 0 || /"is_video":true/.test(cleanHtml);
              out.title = author ? ('@' + author + ' en Instagram') : (kind === 'reel' ? 'Reel de Instagram' : 'Publicación de Instagram');
              out.description = caption ? caption.slice(0, 600) : 'Contenido compartido en Instagram';
              if (wantCover && pics.length) {
                const loaded = (await Promise.all(pics.slice(0, 6).map(async pUrl => (await toDataUri(pUrl)) || pUrl))).filter(Boolean);
                if (loaded.length) {
                  out.image = loaded[0];
                  if (loaded.length > 1) out.images = loaded;
                }
              }
              if (wantDetail) {
                const mediaList = [];
                if (vids.length) {
                  for (const vUrl of vids.slice(0, 2)) mediaList.push({ kind: 'player', player: { kind: 'video', url: vUrl } });
                } else if (kind === 'reel') {
                  mediaList.push({ kind: 'player', player: { kind: 'embed', url: 'https://www.instagram.com/' + kind + '/' + code + '/embed/' } });
                }
                for (const pUrl of pics.slice(0, 6)) {
                  const src = (pUrl === pics[0] && out.image) ? out.image : (await toDataUri(pUrl) || pUrl);
                  if (src) mediaList.push({ kind: 'image', src });
                }
                const igComments = [];
                const seenIgCmt = new Set();
                for (const cm of html.matchAll(/<li\\b[^>]*class="[^"]*CaptionComment[^"]*"[^>]*>([\\s\\S]{4,1200}?)<\\/li>/gi)) {
                  const inner = cm[1];
                  const auM = inner.match(/<a\\b[^>]*class="[^"]*CaptionUsername[^"]*"[^>]*>([^<]+)<\\/a>/i);
                  const au = auM ? decodeHtml(auM[1]).replace(/^@+/, '').slice(0, 80) : '';
                  const txt = decodeHtml(auM ? inner.replace(auM[0], ' ') : inner).trim().slice(0, 500);
                  if (txt.length >= 2 && !seenIgCmt.has(txt.toLowerCase())) {
                    seenIgCmt.add(txt.toLowerCase());
                    igComments.push({ author: au || 'Instagram', text: txt });
                    if (igComments.length >= 5) break;
                  }
                }
                out.reader = {
                  author,
                  paragraphs: caption ? caption.split(/\\n+/).filter(Boolean) : [],
                  ...(igComments.length ? { comments: igComments } : {}),
                };
                out.media = mediaList;
                out.complete = true;
              }
              if (!pics.length && !vids.length && !author && !caption) {
                throw new Error('empty-ig-embed');
              }
              return out;
            }
          } catch {}
          // Fallback to Instagram crawler OpenGraph tags (works on Reels where /embed/captioned/ 404s)
          try {
            const ogRes = await fetch('https://www.instagram.com/' + kind + '/' + code + '/', {
              headers: { 'user-agent': 'Twitterbot/1.0', 'accept': 'text/html,application/xhtml+xml' },
              signal: AbortSignal.timeout(4000)
            });
            if (ogRes.ok) {
              const ogHtml = (await ogRes.text()).slice(0, 260000);
              const ogImg = metaValue(ogHtml, 'og:image');
              const ogTitle = metaValue(ogHtml, 'og:title');
              const ogDesc = metaValue(ogHtml, 'og:description') || metaValue(ogHtml, 'description');
              const ogUrl = metaValue(ogHtml, 'og:url');
              let handle = '';
              if (ogUrl) {
                try {
                  const pm = new URL(ogUrl).pathname.match(/^\\/([^\\/]+)\\/(?:p|reel|reels)\\/[\\w-]+/i);
                  if (pm && !['p', 'reel', 'reels', 'stories', 'explore'].includes(pm[1].toLowerCase())) handle = '@' + pm[1];
                } catch {}
              }
              const qm = ogTitle.match(/^(.+?)\\s+on\\s+Instagram:\\s*"([\\s\\S]*)"$/i);
              const authorLabel = qm ? qm[1].trim() : (handle || '');
              const caption = qm ? qm[2].trim() : ogDesc;
              if (ogImg || caption || authorLabel) {
                out.hasVideo = kind === 'reel';
                if (authorLabel) out.author = authorLabel;
                if (handle) out.handle = handle;
                out.title = qm ? (authorLabel + ' en Instagram') : (ogTitle || (kind === 'reel' ? 'Reel de Instagram' : 'Publicación de Instagram'));
                out.description = (caption || 'Contenido compartido en Instagram').slice(0, 600);
                if (wantCover && ogImg) out.image = (await toDataUri(ogImg)) || ogImg;
                if (wantDetail) {
                  const mediaList = [];
                  if (kind === 'reel') mediaList.push({ kind: 'player', player: { kind: 'embed', url: 'https://www.instagram.com/' + kind + '/' + code + '/embed/' } });
                  if (out.image) mediaList.push({ kind: 'image', src: out.image });
                  out.reader = { author: authorLabel || handle, paragraphs: caption ? caption.split(/\\n+/).filter(Boolean) : [] };
                  out.media = mediaList;
                  out.complete = true;
                }
                return out;
              }
            }
          } catch {}
          out.hasVideo = kind === 'reel';
          out.title = kind === 'reel' ? 'Reel de Instagram' : 'Publicación de Instagram';
          out.description = 'Contenido compartido en Instagram';
          if (wantDetail && kind === 'reel') {
            out.media = [{ kind: 'player', player: { kind: 'embed', url: 'https://www.instagram.com/' + kind + '/' + code + '/embed/' } }];
            out.complete = true;
          }
          return out;
        }
      }

      // 5. GitHub repos
      let ghOwner = '', ghRepo = '';
      if (host === 'github.com') {
        const parts = u.pathname.replace(/^\\/+|\\/+$/g, '').split('/');
        if (parts.length >= 2 && !['settings', 'explore', 'notifications', 'marketplace', 'pulls', 'issues', 'sponsors', 'login', 'signup', 'features', 'pricing'].includes(parts[0].toLowerCase())) {
          ghOwner = parts[0];
          ghRepo = parts[1].replace(/\\.git$/i, '');
          out.isGithub = true;
          out.site = 'GitHub';
          out.title = ghOwner + '/' + ghRepo;
        }
      }

      // 6. General HTML OpenGraph + E-Commerce Product (JSON-LD / OG) + Favicon + Reader
      try {
        const isMeliShort = host === 'meli.la';
        const isMeli = isMeliShort || /(?:^|\\.)(?:mercadolibre\\.com(?:\\.[a-z]{2})?|mercadolivre\\.com\\.br)$/i.test(host);
        const upgradeMeliImg = imgUrl => /mlstatic\\.com/i.test(imgUrl || '') ? imgUrl.replace(/\\/D_Q_NP_/i, '/D_NQ_NP_2X_') : imgUrl;
        const fetchHtml = async (ua, targetUrl = target) => {
          // Volatile per-request cookie jar (isolated to this single preview fetch, never persisted)
          const cookieJar = new Map();
          let currentUrl = targetUrl;
          let jarHost = '';
          for (let hop = 0; hop < 4; hop++) {
            let curU;
            try { curU = new URL(currentUrl); } catch { return null; }
            if (!isPublicWebTarget(curU)) return null;
            const curHost = curU.hostname.toLowerCase();
            const hdrs = {
              'user-agent': ua,
              'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'accept-language': ACCEPT_LANG
            };
            if (jarHost && jarHost === curHost && cookieJar.size) {
              hdrs['cookie'] = [...cookieJar.entries()].map(([k, v]) => k + '=' + v).join('; ');
            }
            const res = await fetch(currentUrl, {
              headers: hdrs,
              redirect: 'manual',
              signal: AbortSignal.timeout(4500)
            });
            const scList = typeof res.headers.getSetCookie === 'function'
              ? res.headers.getSetCookie()
              : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
            if (scList.length) {
              for (const sc of scList) {
                const pair = String(sc || '').split(';')[0].trim();
                const eq = pair.indexOf('=');
                if (eq > 0) cookieJar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
              }
              jarHost = curHost;
            }
            if ([301, 302, 303, 307, 308].includes(res.status)) {
              const loc = res.headers.get('location');
              if (!loc) return null;
              try { currentUrl = new URL(loc, currentUrl).toString(); } catch { return null; }
              continue;
            }
            if (!res.ok || !/html|xhtml/i.test(res.headers.get('content-type') || '')) return null;
            return { url: res.url || currentUrl, html: (await res.text()).slice(0, 768000) };
          }
          return null;
        };
        const normPath = raw => { try { return new URL(raw).pathname.replace(/\\/+$/, '').toLowerCase(); } catch { return ''; } };
        const cleanProdDesc = s => String(s || '').replace(/\\[\\/?(?:DESCRIPCION_CORTA|DESCRIPCION|CARACTERISTICAS|ESPECIFICACIONES|BENEFICIOS)\\]/gi, ' ').replace(/\\s+/g, ' ').trim();
        const parseHtmlMeta = (html, pageUrl = target) => {
          const metaMap = {};
          const metaImages = [];
          for (const tag of (html.match(/<meta\\b[^>]{0,4096}>/gi) || [])) {
            const attrs = {};
            for (const am of tag.matchAll(/([\\w:-]+)\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/g)) {
              attrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4];
            }
            const k = (attrs.property || attrs.name || '').toLowerCase();
            if (attrs.content && !metaMap[k]) metaMap[k] = decodeHtml(attrs.content);
            if (['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'].includes(k) && attrs.content) {
              metaImages.push(decodeHtml(attrs.content));
            }
          }
          let isProduct = isMeliShort || /(?:^|:)product$/i.test(metaMap['og:type'] || '') || metaMap['twitter:card']?.toLowerCase() === 'product' || Boolean(metaMap['tiendanube:price']) || (isMeli && /\\/(?:p\\/ML[A-Z]\\d+|ML[A-Z]-?\\d+)/i.test(u.pathname));
          let price = '';
          let currency = '';
          let originalPrice = '';
          let discount = '';
          let brand = metaMap['product:brand'] || '';
          let availability = metaMap['product:availability'] || '';
          let installments = '';
          let shipping = '';
          let rating = null;
          const sizes = [];
          const colors = [];
          const prodReviews = [];
          const pushOpt = (arr, val, max) => {
            const clean = decodeHtml(val).replace(/\\s+/g, ' ').trim();
            if (!clean || clean.length > 36 || arr.length >= max) return;
            if (/^(?:eleg[íi]r|seleccionar|choose|select|ver\\s+m[áa]s|todos|--)/i.test(clean)) return;
            if (!arr.some(x => x.toLowerCase() === clean.toLowerCase())) arr.push(clean);
          };
          const prodImages = [];
          let prodTitle = '';
          let prodDesc = '';
          const canonicalPath = normPath(metaMap['og:url'] || metaMap['twitter:url'] || pageUrl);
          const ldProducts = [];
          for (const ldm of html.matchAll(/<script\\b[^>]*\\btype\\s*=\\s*["']application\\/ld\\+json["'][^>]*>([\\s\\S]*?)<\\/script\\s*>/gi)) {
            try {
              const data = JSON.parse(ldm[1]);
              const entries = Array.isArray(data) ? data : [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])];
              for (const item of entries) {
                if (!item || typeof item !== 'object') continue;
                const rt = Array.isArray(item['@type']) ? item['@type'].join(' ') : String(item['@type'] || '');
                if (!/\\bProduct\\b/i.test(rt)) continue;
                const offers = Array.isArray(item.offers) ? item.offers : item.offers ? [item.offers] : [];
                const itemUrl = (typeof item.url === 'string' && item.url)
                  || (typeof item.mainEntityOfPage === 'string' && item.mainEntityOfPage)
                  || (typeof item.mainEntityOfPage?.['@id'] === 'string' && item.mainEntityOfPage['@id'])
                  || (typeof offers[0]?.url === 'string' && offers[0].url)
                  || '';
                ldProducts.push({ item, itemPath: normPath(itemUrl), offers });
              }
            } catch {}
          }
          let matchedProd = canonicalPath && ldProducts.length ? (ldProducts.find(p => p.itemPath && p.itemPath === canonicalPath) || null) : null;
          if (!matchedProd && ldProducts.length === 1 && !ldProducts[0].itemPath) {
            matchedProd = ldProducts[0];
          } else if (!matchedProd && ldProducts.length) {
            const ogTitleNorm = (metaMap['og:title'] || metaMap['twitter:title'] || '').toLowerCase().trim();
            if (ogTitleNorm) {
              matchedProd = ldProducts.find(p => {
                if (p.itemPath && canonicalPath && p.itemPath !== canonicalPath) return false;
                const n = String(p.item.name || '').toLowerCase().trim();
                return n && (n === ogTitleNorm || ogTitleNorm.includes(n) || n.includes(ogTitleNorm));
              }) || null;
            }
          }
          if (matchedProd) {
            const { item, offers } = matchedProd;
            isProduct = true;
            if (typeof item.name === 'string') prodTitle = decodeHtml(item.name).slice(0, 180);
            if (typeof item.description === 'string') prodDesc = cleanProdDesc(decodeHtml(item.description)).slice(0, 600);
            if (!brand) {
              const b = typeof item.brand === 'string' ? item.brand : item.brand?.name;
              if (typeof b === 'string') brand = decodeHtml(b).slice(0, 80);
            }
            const rawImgs = Array.isArray(item.image) ? item.image : item.image ? [item.image] : [];
            for (const im of rawImgs.slice(0, 10)) {
              const iu = typeof im === 'string' ? im : (im?.url || im?.contentUrl);
              if (typeof iu === 'string' && iu.trim()) prodImages.push(decodeHtml(iu));
            }
            for (const ofr of offers) {
              if (!ofr || typeof ofr !== 'object') continue;
              const amt = ofr.price ?? ofr.lowPrice ?? ofr.priceSpecification?.price;
              const curr = ofr.priceCurrency || ofr.priceSpecification?.priceCurrency || currency;
              if (!price && amt !== undefined && amt !== null && String(amt).trim()) {
                currency = String(curr || '');
                price = formatPrice(amt, currency);
              }
              if (!availability && typeof ofr.availability === 'string') {
                availability = ofr.availability.replace(/^https?:\\/\\/schema\\.org\\//i, '');
              }
              const shipRate = ofr.shippingDetails?.shippingRate?.value ?? ofr.shippingDetails?.[0]?.shippingRate?.value;
              if (!shipping && (shipRate === 0 || shipRate === '0' || shipRate === '0.00')) {
                shipping = 'Envío gratis';
              }
            }
            const agg = item.aggregateRating;
            if (agg && typeof agg === 'object') {
              const rv = Number(agg.ratingValue);
              const rc = Number(agg.reviewCount ?? agg.ratingCount ?? 0);
              if (Number.isFinite(rv) && rv > 0 && rv <= 5) {
                rating = { value: Math.round(rv * 10) / 10, count: Number.isFinite(rc) && rc > 0 ? Math.round(rc) : 0 };
              }
            }
            const collectVar = v => {
              if (!v || typeof v !== 'object') return;
              if (typeof v.size === 'string') pushOpt(sizes, v.size, 12);
              else if (Array.isArray(v.size)) v.size.forEach(s => pushOpt(sizes, s, 12));
              if (typeof v.color === 'string') pushOpt(colors, v.color, 8);
              else if (Array.isArray(v.color)) v.color.forEach(c => pushOpt(colors, c, 8));
            };
            collectVar(item);
            if (Array.isArray(item.hasVariant)) item.hasVariant.slice(0, 30).forEach(collectVar);
            const rawRevs = Array.isArray(item.review) ? item.review : Array.isArray(item.reviews) ? item.reviews : item.review ? [item.review] : [];
            for (const rv of rawRevs.slice(0, 5)) {
              const body = decodeHtml(rv?.reviewBody || rv?.description || rv?.text || rv?.name || '').slice(0, 500);
              if (body.length < 4) continue;
              const rvAu = decodeHtml(typeof rv?.author === 'string' ? rv.author : (rv?.author?.name || '')).slice(0, 80);
              const rvSc = Number(rv?.reviewRating?.ratingValue);
              prodReviews.push({
                author: rvAu || 'Comprador',
                text: body,
                ...(Number.isFinite(rvSc) && rvSc > 0 && rvSc <= 5 ? { rating: Math.round(rvSc * 10) / 10 } : {}),
              });
            }
          }
          if (!price) {
            const amt = metaMap['product:price:amount'] || metaMap['og:price:amount'] || metaMap['tiendanube:price'] || '';
            const curr = metaMap['product:price:currency'] || metaMap['og:price:currency']
              || (metaMap['twitter:data1']?.match(/\\b(ARS|USD|EUR|BRL|GBP|MXN|CLP|COP|UYU)\\b/i)?.[1])
              || (metaMap['tiendanube:price'] && /\\.ar\\b/i.test(pageUrl || metaMap['og:url'] || '') ? 'ARS' : '')
              || currency || '';
            if (amt) { price = formatPrice(amt, curr); currency = curr || currency; }
            else if (metaMap['twitter:data1'] && /price|precio/i.test(metaMap['twitter:label1'] || '')) {
              price = formatPrice(metaMap['twitter:data1'], curr) || metaMap['twitter:data1'].slice(0, 48);
              currency = curr || currency;
            }
          }
          if (price) isProduct = true;
          if (isProduct && html) {
            const cleanBody = html.replace(/<(script|style|noscript|template|svg)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, ' ');
            const plainBody = decodeHtml(cleanBody);
            const instM = plainBody.match(/(?:hasta\\s+)?(\\d{1,2})\\s*(?:cuotas|pagos|parcelas)\\s*(sin\\s*inter[eé]s|s\\/i|fijas)?(?:\\s*de\\s*((?:US\\$|R\\$|\\$|€)\\s*[\\d.,]+))?/i)
              || plainBody.match(/(\\d{1,2})\\s*x\\s*((?:US\\$|R\\$|\\$|€)\\s*[\\d.,]+)\\s*(sin\\s*inter[eé]s)?/i);
            if (instM) {
              const n = Number(instM[1]);
              if (n >= 2 && n <= 48) {
                if (/x/i.test(instM[0]) && !/cuotas|pagos|parcelas/i.test(instM[0])) {
                  const amtTxt = instM[2] ? (' de ' + instM[2].replace(/\\s+/g, ' ').trim()) : '';
                  const siTxt = instM[3] ? ' sin interés' : '';
                  installments = n + ' cuotas' + siTxt + amtTxt;
                } else {
                  const siTxt = instM[2] ? (/fijas/i.test(instM[2]) ? ' fijas' : ' sin interés') : '';
                  const amtTxt = instM[3] ? (' de ' + instM[3].replace(/\\s+/g, ' ').trim()) : '';
                  installments = n + ' cuotas' + siTxt + amtTxt;
                }
              }
            }
            const origM = cleanBody.match(/<(?:del|s|span|div|p)\\b[^>]*(?:compare[-_]?price|old[-_]?price|price[-_]?before|regular[-_]?price|list[-_]?price|was[-_]?price|price[-_]?compare|tachado)[^>]*>([\\s\\S]{1,80}?)<\\/(?:del|s|span|div|p)>/i)
              || cleanBody.match(/<(?:del|s)\\b[^>]*>([\\s\\S]{1,40}?)<\\/(?:del|s)>/i);
            if (origM) {
              const origFmt = formatPrice(decodeHtml(origM[1]), currency);
              if (origFmt && origFmt !== price) originalPrice = origFmt;
            }
            const discM = plainBody.match(/\\b(\\d{1,2})\\s*%\\s*(?:OFF|DCTO|DESC\\.?|DE\\s+DESCUENTO)\\b/i);
            if (discM) {
              const pct = Number(discM[1]);
              if (pct >= 5 && pct <= 90) discount = pct + '% OFF';
            }
            if (!shipping && /\\b(?:env[íi]o\\s+gratis|free\\s+shipping|frete\\s+gr[áa]tis|retiro\\s+gratis)\\b/i.test(plainBody)) {
              shipping = 'Envío gratis';
            }
            for (const selM of cleanBody.matchAll(/<select\\b([^>]{0,512})>([\\s\\S]{0,6000}?)<\\/select>/gi)) {
              const sAttrs = selM[1], optsHtml = selM[2];
              const isSizeSel = /\\b(?:talle|size|talla|medida|n[úu]mero|calce)\\b/i.test(sAttrs);
              const isColorSel = !isSizeSel && /\\b(?:color|colour|tono)\\b/i.test(sAttrs);
              if (!isSizeSel && !isColorSel) continue;
              for (const om of optsHtml.matchAll(/<option\\b[^>]*>([\\s\\S]{1,80}?)<\\/option>/gi)) {
                if (isSizeSel) pushOpt(sizes, om[1], 12);
                else pushOpt(colors, om[1], 8);
              }
            }
            if (!sizes.length) {
              for (const grpM of cleanBody.matchAll(/<(?:div|ul|fieldset)\\b[^>]*(?:talle|size|talla|variant|variation)[^>]*>([\\s\\S]{10,4000}?)<\\/(?:div|ul|fieldset)>/gi)) {
                for (const itemM of grpM[1].matchAll(/<(?:button|a|label|span|li)\\b[^>]*(?:data-option|data-value|data-variant|variant|swatch|talle|size)[^>]*>([\\s\\S]{1,40}?)<\\/(?:button|a|label|span|li)>/gi)) {
                  const val = decodeHtml(itemM[1]);
                  if (val && val.length <= 16 && /^(?:xx?s|xs|s|m|l|xl|xx?l|3xl|4xl|[úu]nico|\\d{1,2}(?:[.,5]|\\/\\d{1,2}|-\\d{1,2})?|\\d{2}\\s*cm)$/i.test(val)) {
                    pushOpt(sizes, val, 12);
                  }
                }
                if (sizes.length >= 2) break;
              }
            }
            if (!sizes.length) {
              const varJsonM = html.match(/(?:LS\\.variants|variants)\\s*[:=]\\s*(\\[[\\s\\S]{10,16000}?\\])\\s*[;,]/);
              if (varJsonM) {
                try {
                  const arr = JSON.parse(varJsonM[1]);
                  if (Array.isArray(arr)) {
                    for (const v of arr.slice(0, 30)) {
                      const cand = v?.option0 ?? v?.option1 ?? v?.size ?? v?.talle;
                      if (typeof cand === 'string' && cand.length <= 20 && /^(?:xx?s|xs|s|m|l|xl|xx?l|3xl|4xl|[úu]nico|\\d{1,2}(?:[.,5]|\\/\\d{1,2}|-\\d{1,2})?)$/i.test(cand.trim())) {
                        pushOpt(sizes, cand, 12);
                      }
                    }
                  }
                } catch {}
              }
            }
          }
          const bodyImages = [];
          if (prodImages.length <= 1) {
            const cleanedHtml = html.replace(/<(script|style|noscript|template|svg|nav|footer|aside|header)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, ' ');
            const noiseUrlRe = /(?:\\/(?:profile_images|avatars?|icons?|logos?|sprites?|banners?|ads?|thumbs?|thumbnails?)\\/|(?:^|[_\\/-])(?:logo|favicon|avatar|profile_pic|sprite|badge|emoji|spinner|loader|pixel|spacer|blank|placeholder|thumb(?:nail)?)(?:[_.-]|$)|\\.(?:svg|ico)(?:\\?|$))/i;
            const noiseClsRe = /\\b(?:logo|icon|avatar|thumbnail|img-thumbnail|thumb|badge|emoji|spinner|loader|ad|banner|related)\\b/i;
            for (const tag of (cleanedHtml.match(/<img\\b[^>]{0,2048}>/gi) || [])) {
              const a = {};
              for (const m of tag.matchAll(/([\\w:-]+)\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/g)) {
                a[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
              }
              if (noiseClsRe.test((a.class || '') + ' ' + (a.id || ''))) continue;
              const w = Number.parseInt(a.width || '', 10);
              const h = Number.parseInt(a.height || '', 10);
              if ((Number.isFinite(w) && w > 0 && w < 220) || (Number.isFinite(h) && h > 0 && h < 220)) continue;
              let rawSrc = a['data-original'] || a['data-lazy-src'] || a['data-src'] || a.src || '';
              if ((!rawSrc || rawSrc.startsWith('data:')) && a.srcset) {
                const cands = String(a.srcset).split(',').map(s => s.trim().split(/\\s+/)[0]).filter(Boolean);
                rawSrc = cands[cands.length - 1] || '';
              }
              rawSrc = decodeHtml(rawSrc);
              if (!rawSrc || rawSrc.startsWith('data:') || noiseUrlRe.test(rawSrc)) continue;
              try {
                const abs = new URL(rawSrc, pageUrl || target).toString();
                if (/^https?:\\/\\//i.test(abs)) bodyImages.push(abs);
              } catch {}
              if (bodyImages.length >= 8) break;
            }
          }
          const seenImgKey = new Set();
          const allImgs = [];
          for (const rawImg of [metaMap['og:image:secure_url'], ...metaImages, ...prodImages, ...bodyImages]) {
            if (!rawImg || /\\/profile_images\\//i.test(rawImg) || /profile_pic|avatar/i.test(rawImg)) continue;
            let resolved = rawImg;
            if (pageUrl && !/^https?:\\/\\//i.test(resolved)) {
              try { resolved = new URL(resolved, pageUrl).toString(); } catch {}
            }
            const normImg = upgradeMeliImg(resolved.replace(/^http:\\/\\/(?=acdn|cdn|http2\\.mlstatic)/i, 'https://'));
            const dedupKey = normImg.replace(/^https?:\\/\\//i, '');
            if (seenImgKey.has(dedupKey)) continue;
            seenImgKey.add(dedupKey);
            allImgs.push(normImg);
          }
          if (isProduct && metaMap['og:description']) metaMap['og:description'] = cleanProdDesc(metaMap['og:description']);
          const pageTitle = decodeHtml((html.match(/<title[^>]*>([\\s\\S]{0,4096}?)<\\/title>/i) || [])[1] || '');
          return { metaMap, allImgs, pageTitle, isProduct, price, originalPrice, discount, brand, availability, installments, shipping, rating, sizes, colors, prodReviews, prodTitle, prodDesc };
        };

        let fetched = await fetchHtml(isMeli ? CRAWLER_UA : UA);
        let parsedMeta = fetched ? parseHtmlMeta(fetched.html, fetched.url) : null;
        if (isMeliShort && fetched) {
          const canonMatch = fetched.html.match(/<a\\b[^>]*href\\s*=\\s*["'](https?:\\/\\/(?:www\\.|articulo\\.|produto\\.)?mercadoli[bv]re\\.[^"']+)["']/i);
          if (canonMatch) {
            const canonUrl = decodeHtml(canonMatch[1]).split('#')[0];
            try {
              const cu = new URL(canonUrl);
              if (isPublicWebTarget(cu)) {
                const fullFetched = await fetchHtml(CRAWLER_UA, cu.origin + cu.pathname);
                if (fullFetched) {
                  const fullMeta = parseHtmlMeta(fullFetched.html, fullFetched.url);
                  if (fullMeta.allImgs.length || (fullMeta.metaMap['og:description'] && fullMeta.metaMap['og:description'].length > (parsedMeta.metaMap['og:description'] || '').length)) {
                    fetched = fullFetched;
                    parsedMeta = {
                      ...fullMeta,
                      metaMap: { ...parsedMeta.metaMap, ...fullMeta.metaMap },
                      allImgs: fullMeta.allImgs.length ? fullMeta.allImgs : parsedMeta.allImgs,
                      isProduct: true,
                    };
                  }
                }
              }
            } catch {}
          }
        }
        if (!fetched || (!parsedMeta.metaMap['og:title'] && !parsedMeta.allImgs.length)) {
          const retry = await fetchHtml(isMeli ? 'facebookexternalhit/1.1' : CRAWLER_UA);
          if (retry) {
            const retryMeta = parseHtmlMeta(retry.html, retry.url);
            if (!fetched || retryMeta.metaMap['og:title'] || retryMeta.allImgs.length || retryMeta.isProduct) {
              fetched = retry;
              parsedMeta = retryMeta;
            }
          }
        }
        if (fetched && parsedMeta) {
          const { metaMap, allImgs, pageTitle, isProduct, price, originalPrice, discount, brand, availability, installments, shipping, rating, sizes, colors, prodReviews, prodTitle, prodDesc } = parsedMeta;
          const html = fetched.html;
          if (!out.isGithub) {
            out.site = metaMap['og:site_name'] || metaMap['twitter:site'] || (isMeli ? 'Mercado Libre' : out.site);
            let resolvedTitle = (metaMap['og:title'] || metaMap['twitter:title'] || prodTitle || pageTitle || '').slice(0, 180);
            if (isMeli && (!resolvedTitle || resolvedTitle.toLowerCase() === 'mercado libre' || resolvedTitle.toLowerCase() === 'mercado livre')) {
              const slug = u.pathname.replace(/^\\/+|\\/+$/g, '').split('/').find(seg => seg.length > 6 && !/^(?:p|up|jm|ML[A-Z]\\d+)$/i.test(seg)) || '';
              if (slug) {
                const cleaned = decodeURIComponent(slug).replace(/^ML[A-Z]-\\d+-/i, '').replace(/[-_]+/g, ' ').trim();
                if (cleaned) resolvedTitle = cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 100);
              }
            }
            out.title = resolvedTitle || host;
            if (out.title.length <= 2 || /^(?:just a moment|attention required|access denied|403|blocked|cloudflare|error)/i.test(out.title)) {
              const slugSeg = [...u.pathname.replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean)].reverse().find(s => s.length > 4 && !/^(?:video|watch|v|p|item|index\\.php)$/i.test(s)) || '';
              if (slugSeg) {
                const nice = decodeURIComponent(slugSeg).replace(/[-_]+/g, ' ').replace(/\\.[a-z0-9]+$/i, '').trim();
                if (nice.length > 2) out.title = nice.charAt(0).toUpperCase() + nice.slice(1, 100);
              } else {
                out.title = host;
              }
            }
            if (isProduct) out.isProduct = true;
            if (price) out.price = price;
            if (originalPrice) out.originalPrice = originalPrice;
            if (discount) out.discount = discount;
            if (brand) out.brand = brand;
            if (availability) out.availability = availability;
            if (installments) out.installments = installments;
            if (shipping) out.shipping = shipping;
            if (rating) out.rating = rating;
            if (sizes?.length) out.sizes = sizes;
            if (colors?.length) out.colors = colors;
          }
          out.description = (metaMap['og:description'] || prodDesc || metaMap.description || metaMap['twitter:description'] || '').slice(0, 600);
          if (!out.description && isMeli && out.isProduct) {
            out.description = 'Publicación en Mercado Libre · Tocá para ver precio y cuotas';
          }
          // Generic video extraction: OG/Twitter meta, JSON-LD VideoObject, <video>/<source>, and direct MP4/WebM player URLs
          const explicitVideos = [];
          const scrapedVideos = [];
          let embedUrl = '';
          const isTplUrl = s => !s || /(?:\\{\\{|\\}\\}|\\$\\{|<%|%>|%7b|%7d)/i.test(s);
          const isHoverNoiseVideo = s => /(?:^|[\\/._-])(?:preview|thumb(?:nail)?|sprite|teaser|shorts?|ad)(?:[\\/._-]|$)/i.test(s);
          const pushEmbed = rawE => {
            if (embedUrl || !rawE || typeof rawE !== 'string' || isTplUrl(rawE)) return;
            try {
              const eu = new URL(decodeHtml(rawE), fetched.url);
              if (eu.protocol === 'https:' && !eu.username && !eu.password && isPublicWebTarget(eu)) embedUrl = eu.toString();
            } catch {}
          };
          const pushVideo = (rawV, targetArr) => {
            if (!rawV || typeof rawV !== 'string') return;
            const cleaned = decodeHtml(rawV).replace(/\\\\\\//g, '/').trim();
            if (!cleaned || isTplUrl(cleaned)) return;
            if (!/\\.(?:mp4|webm|m4v|ogv)(?:\\?|$)/i.test(cleaned)) return;
            try {
              const abs = new URL(cleaned, fetched.url);
              if (abs.protocol === 'https:' && !abs.username && !abs.password) {
                const href = abs.toString();
                if (!targetArr.includes(href)) targetArr.push(href);
              }
            } catch {}
          };
          const ogVideo = metaMap['og:video:secure_url'] || metaMap['og:video:url'] || metaMap['og:video'] || metaMap['twitter:player:stream'] || '';
          const ogVideoType = (metaMap['og:video:type'] || '').toLowerCase();
          if (metaMap['twitter:player']) pushEmbed(metaMap['twitter:player']);
          if (ogVideo && !isTplUrl(ogVideo) && (/text\\/html/i.test(ogVideoType) || /\\/embed\\b/i.test(ogVideo))) {
            pushEmbed(ogVideo);
          }
          if (ogVideo && !isTplUrl(ogVideo) && (ogVideoType.startsWith('video/') || /\\.(?:mp4|webm|m4v|ogv)(?:\\?|$)/i.test(ogVideo))) {
            pushVideo(ogVideo, explicitVideos);
          }
          // Authoritative JSON-LD VideoObject.contentUrl & embedUrl BEFORE generic <video>/<source> tags
          for (const ldM of html.matchAll(/<script\\b[^>]*application\\/ld\\+json[^>]*>([\\s\\S]*?)<\\/script>/gi)) {
            try {
              const parsedLd = JSON.parse(ldM[1]);
              const nodes = Array.isArray(parsedLd) ? parsedLd : [parsedLd, ...(Array.isArray(parsedLd?.['@graph']) ? parsedLd['@graph'] : [])];
              for (const n of nodes) {
                if (typeof n?.contentUrl === 'string') pushVideo(n.contentUrl, explicitVideos);
                if (typeof n?.video?.contentUrl === 'string') pushVideo(n.video.contentUrl, explicitVideos);
                if (typeof n?.embedUrl === 'string') pushEmbed(n.embedUrl);
                if (typeof n?.video?.embedUrl === 'string') pushEmbed(n.video.embedUrl);
                if (!allImgs.length && typeof n?.thumbnailUrl === 'string') allImgs.push(n.thumbnailUrl);
              }
            } catch {}
          }
          const cleanVideoHtml = html.replace(/<(script|style|template|noscript)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, ' ');
          if (!embedUrl) {
            const iframeNoiseRe = /(?:doubleclick|googlesyndication|googleads|adservice|adserver|facebook\\.com\\/plugins|platform\\.twitter|disqus|comment|chat|captcha|recaptcha|hcaptcha|turnstile|googletagmanager|analytics|pixel|tracker|widget)/i;
            const scanIframes = srcHtml => {
              for (const iTag of (srcHtml.match(/<iframe\\b[^>]{0,2048}>/gi) || [])) {
                if (!/\\b(?:allowfullscreen|player|embed|video|stream)\\b/i.test(iTag)) continue;
                const srcM = iTag.match(/\\b(?:src|data-src)\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
                const rawSrc = srcM ? decodeHtml(srcM[1] || srcM[2] || srcM[3]).replace(/\\\\\\//g, '/') : '';
                if (!rawSrc || isTplUrl(rawSrc) || iframeNoiseRe.test(rawSrc) || iframeNoiseRe.test(iTag)) continue;
                pushEmbed(rawSrc);
                if (embedUrl) return;
              }
            };
            scanIframes(cleanVideoHtml);
            if (!embedUrl) scanIframes(html);
          }
          for (const vTag of (cleanVideoHtml.match(/<(?:video|source)\\b[^>]{0,2048}>/gi) || [])) {
            const srcM = vTag.match(/\\bsrc\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
            if (srcM) pushVideo(srcM[1] || srcM[2] || srcM[3], explicitVideos);
            const posterM = vTag.match(/\\bposter\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
            const rawPoster = posterM ? decodeHtml(posterM[1] || posterM[2] || posterM[3]) : '';
            if (rawPoster && !isTplUrl(rawPoster) && !allImgs.length) allImgs.push(rawPoster);
          }
          if (!explicitVideos.length) {
            for (const m of html.matchAll(/https?:(?:\\\\\\/|\\/){2}[^\\s"'<>\\\\]+\\.(?:mp4|webm|m4v)(?:\\?[^\\s"'<>\\\\]*)?/gi)) {
              const cand = decodeHtml(m[0]).replace(/\\\\\\//g, '/');
              if (!isHoverNoiseVideo(cand)) pushVideo(cand, scrapedVideos);
              if (scrapedVideos.length >= 6) break;
            }
          }
          // Always honor explicit videos (preferring non-preview); only filter hover-noise on raw regex scans
          const directVideoUrl = explicitVideos.find(v => !isHoverNoiseVideo(v)) || explicitVideos[0] || scrapedVideos[0] || '';
          out.hasVideo = Boolean(directVideoUrl || embedUrl || ogVideo);
          if (directVideoUrl) out.videoUrl = directVideoUrl;
          if (embedUrl) out.embedUrl = embedUrl;

          if (wantCover && !out.isGithub && allImgs.length) {
            const targetImgs = allImgs.slice(0, 6);
            const loaded = [...new Set((await Promise.all(targetImgs.map(async img => {
              try {
                const absImg = new URL(img, fetched.url).toString();
                return (await toDataUri(absImg)) || absImg;
              } catch { return ''; }
            }))).filter(Boolean))];
            if (loaded.length) {
              out.image = loaded[0];
              if (loaded.length > 1) out.images = loaded;
            }
          }

          // High-res Favicon (prioritize apple-touch-icon, largest sizes=, SVG/PNG over 16px ICO)
          const scoredIcons = [];
          for (const tag of (html.match(/<link\\b[^>]{0,4096}>/gi) || [])) {
            const attrs = {};
            for (const am of tag.matchAll(/([\\w:-]+)\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/g)) {
              attrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4];
            }
            const rel = (attrs.rel || '').toLowerCase();
            if (/(?:^|\\s)(?:icon|shortcut|apple-touch-icon|apple-touch-icon-precomposed)(?:\\s|$)/i.test(rel) && attrs.href) {
              const href = decodeHtml(attrs.href);
              let score = 0;
              if (rel.includes('apple-touch-icon')) score += 220;
              const sizeMatches = [...String(attrs.sizes || '').matchAll(/(\\d{2,4})x(\\d{2,4})/gi)].map(sm => Math.max(Number(sm[1]), Number(sm[2])));
              score += Math.min(sizeMatches.length ? Math.max(...sizeMatches) : 0, 256);
              if (/\\.svg(?:\\?|$)/i.test(href)) score += 60;
              else if (/\\.(?:png|webp)(?:\\?|$)/i.test(href)) score += 45;
              else if (/\\.jpe?g(?:\\?|$)/i.test(href)) score += 30;
              scoredIcons.push({ href, score });
            }
          }
          scoredIcons.sort((a, b) => b.score - a.score);
          const iconCandidates = [...new Set([...scoredIcons.map(i => i.href), '/apple-touch-icon.png', '/favicon.ico'])];
          for (const cand of iconCandidates.slice(0, 4)) {
            try {
              const iconAbs = new URL(cand, fetched.url).toString();
              const iconData = await toDataUri(iconAbs, 256 * 1024, 2000);
              if (iconData) { out.favicon = iconData; break; }
            } catch {}
          }

          if (wantDetail) {
            if (out.isGithub && ghOwner && ghRepo) {
              try {
                const ghRes = await fetch('https://api.github.com/repos/' + ghOwner + '/' + ghRepo + '/readme', {
                  headers: { 'user-agent': UA, 'accept': 'application/vnd.github.raw+json' },
                  signal: AbortSignal.timeout(4000)
                });
                if (ghRes.ok) {
                  const md = await ghRes.text();
                  if (md && !md.startsWith('{"message":')) {
                    out.markdown = md;
                    out.reader = { author: ghOwner, markdown: md };
                  }
                }
              } catch {}
            } else {
              const articleHtml = (html.match(/<article\\b[^>]*>([\\s\\S]*?)<\\/article\\s*>/i) || [])[1] || '';
              const paragraphs = articleHtml
                ? [...articleHtml.replace(/<(script|style|nav|aside)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, '').matchAll(/<p\\b[^>]*>([\\s\\S]*?)<\\/p\\s*>/gi)]
                    .map(pm => decodeHtml(pm[1]).slice(0, 1600)).filter(Boolean).slice(0, 24)
                : (out.description ? [out.description] : []);
              // Generic comments & reviews extraction (JSON-LD reviews/comments + HTML comment/review blocks, first 5)
              const scrapedComments = [];
              const seenCmt = new Set();
              if (Array.isArray(prodReviews)) {
                for (const rv of prodReviews) {
                  const ck = String(rv.text || '').toLowerCase().slice(0, 100);
                  if (!ck || seenCmt.has(ck)) continue;
                  seenCmt.add(ck);
                  scrapedComments.push(rv);
                  if (scrapedComments.length >= 5) break;
                }
              }
              for (const ldM of html.matchAll(/<script\\b[^>]*application\\/ld\\+json[^>]*>([\\s\\S]*?)<\\/script>/gi)) {
                if (scrapedComments.length >= 5) break;
                try {
                  const ld = JSON.parse(ldM[1]);
                  const nodes = Array.isArray(ld) ? ld : [ld, ...(Array.isArray(ld?.['@graph']) ? ld['@graph'] : [])];
                  for (const n of nodes) {
                    const cList = [
                      ...(Array.isArray(n?.comment) ? n.comment : (n?.comment ? [n.comment] : [])),
                      ...(Array.isArray(n?.review) ? n.review : (n?.review ? [n.review] : [])),
                    ];
                    for (const c of cList) {
                      const txt = decodeHtml(c?.reviewBody || c?.text || c?.description || '').trim().slice(0, 500);
                      if (txt.length < 4 || seenCmt.has(txt.toLowerCase().slice(0, 100))) continue;
                      seenCmt.add(txt.toLowerCase().slice(0, 100));
                      const au = decodeHtml(typeof c?.author === 'string' ? c.author : (c?.author?.name || '')).slice(0, 80);
                      const rVal = Number(c?.reviewRating?.ratingValue);
                      scrapedComments.push({
                        author: au || 'Comentario',
                        text: txt,
                        ...(Number.isFinite(rVal) && rVal > 0 && rVal <= 5 ? { rating: Math.round(rVal * 10) / 10 } : {}),
                      });
                      if (scrapedComments.length >= 5) break;
                    }
                    if (scrapedComments.length >= 5) break;
                  }
                } catch {}
              }
              if (scrapedComments.length < 5) {
                const cHtml = html.replace(/<(script|style|noscript|form|template|svg)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, ' ');
                const cBlockRe = /<(?:div|li|article|section)\\b[^>]*(?:(?:class|id)\\s*=\\s*["'][^"']*\\b(?:comment(?:[-_]?(?:item|body|text|content|msg|message|box|entry|card))?|comentario|user[-_]?comment|(?:product[-_]?|customer[-_]?|user[-_]?|ui[-_]?|pdp[-_]?)?review(?:[-_]?(?:item|card|body|content|box))?|rese[ñn]a|opini[óo]n(?:[-_]?(?:item|card))?|question[-_]?(?:item|card)|pregunta[-_]?(?:item|card))\\b[^"']*["']|itemprop\\s*=\\s*["'](?:comment|review)["']|data-(?:comment|review)(?:-id)?=)[^>]*>([\\s\\S]{10,2400}?)<\\/(?:div|li|article|section)>/gi;
                for (const cm of cHtml.matchAll(cBlockRe)) {
                  const inner = cm[1];
                  if (/<(?:div|li|article)\\b[^>]*(?:comment[-_]?list|comments[-_]?wrapper|comments[-_]?section|review[-_]?list|reviews[-_]?wrapper)/i.test(inner)) continue;
                  const auM = inner.match(/<(?:span|a|strong|b|h[3-6]|div)\\b[^>]*(?:author|user|name|nick|byline|reviewer)[^>]*>([\\s\\S]{1,120}?)<\\/(?:span|a|strong|b|h[3-6]|div)>/i);
                  const author = auM ? decodeHtml(auM[1]).slice(0, 80) : '';
                  const bodyInner = auM ? inner.replace(auM[0], ' ') : inner;
                  const txM = bodyInner.match(/<(?:p|div|span)\\b[^>]*(?:text|body|content|msg|message|desc|review[-_]?body|opinion)[^>]*>([\\s\\S]{4,1200}?)<\\/(?:p|div|span)>/i)
                    || bodyInner.match(/<p\\b[^>]*>([\\s\\S]{4,1200}?)<\\/p>/i);
                  const txt = decodeHtml(txM ? txM[1] : bodyInner).replace(/\\s+/g, ' ').trim().slice(0, 500);
                  if (txt.length < 4 || /^(?:responder|reply|like|me gusta|iniciar sesión|sign in|login|cargar más|load more|add a comment|escrib[íi] una rese[ñn]a|write a review|calificaciones|opiniones del producto)/i.test(txt)) continue;
                  const ck = txt.toLowerCase().slice(0, 100);
                  if (seenCmt.has(ck)) continue;
                  seenCmt.add(ck);
                  scrapedComments.push({ author: author || 'Comentario', text: txt });
                  if (scrapedComments.length >= 5) break;
                }
              }
              // Generic related video cards (first 5 when page has video; excludes shorts/reels/stories/ads, prioritizes related containers + path affinity)
              let relatedVideos = [];
              if (out.hasVideo) {
                try {
                  const baseU = new URL(fetched.url);
                  const curKey = (baseU.origin + baseU.pathname + baseU.search).replace(/\\/+$/, '').toLowerCase();
                  const baseFirstSeg = (baseU.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
                  const baseQueryKeys = [...baseU.searchParams.keys()].map(k => k.toLowerCase());
                  const relExclPath = /\\/(?:shorts?|reels?|stories|clips?|live|cams?|ads?|promo|sponsor|out|click|go|redirect|login|signin|signup|register|account|privacy|terms|contact|about|tags?|categor(?:y|ies)|search|page\\/\\d+|users?|profiles?|channels?|models?)\\b/i;
                  const rHtml = html
                    .replace(/<(script|style|noscript|nav|header|footer|template)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, ' ');
                  const seenRel = new Set([curKey]);
                  const collectRel = (chunk, baseScore) => {
                    const list = [];
                    for (const rm of chunk.matchAll(/<a\\b([^>]{0,1024})>([\\s\\S]{0,1800}?)<\\/a>/gi)) {
                      const aStr = rm[1], inner = rm[2];
                      if (!/<img\\b/i.test(inner)) continue;
                      if (/\\b(?:shorts?|reels?|stories|promo|sponsor|banner|advert)\\b/i.test(aStr)) continue;
                      const hM = aStr.match(/\\bhref\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
                      const rawHref = hM ? decodeHtml(hM[1] || hM[2] || hM[3]) : '';
                      if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
                      let absUrl = '', ru = null;
                      try {
                        ru = new URL(rawHref, baseU);
                        if (ru.protocol !== 'https:' && ru.protocol !== 'http:') continue;
                        if (ru.hostname.replace(/^www\\./, '') !== baseU.hostname.replace(/^www\\./, '')) continue;
                        if (relExclPath.test(ru.pathname)) continue;
                        absUrl = ru.toString();
                      } catch { continue; }
                      const nk = absUrl.replace(/\\/+$/, '').toLowerCase();
                      if (seenRel.has(nk)) continue;
                      const iM = inner.match(/<img\\b([^>]{0,1024})>/i);
                      if (!iM) continue;
                      const ia = {};
                      for (const am of iM[1].matchAll(/([\\w:-]+)\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/g)) ia[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4];
                      const rawTh = decodeHtml(ia['data-original'] || ia['data-lazy-src'] || ia['data-src'] || ia.src || '');
                      if (!rawTh || rawTh.startsWith('data:') || /\\.(?:svg|ico)(?:\\?|$)/i.test(rawTh) || /(?:logo|avatar|icon|sprite|badge|banner|pixel|shorts?|stories)/i.test(rawTh)) continue;
                      let thumbUrl = '';
                      try { thumbUrl = new URL(rawTh, baseU).toString(); } catch { continue; }
                      const tAttr = aStr.match(/\\btitle\\s*=\\s*(?:"([^"]+)"|'([^']+)')/i);
                      const rTitle = decodeHtml(tAttr?.[1] || tAttr?.[2] || ia.alt || ia.title || inner).slice(0, 120);
                      if (!rTitle || rTitle.length < 3) continue;
                      let score = baseScore;
                      const seg = (ru.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
                      if (baseFirstSeg && seg === baseFirstSeg) score += 50;
                      else if (baseQueryKeys.length && [...ru.searchParams.keys()].some(k => baseQueryKeys.includes(k.toLowerCase()))) score += 45;
                      if (/(?:duration|time|video|thumb|views|\\d{1,2}:\\d{2})/i.test(inner)) score += 20;
                      seenRel.add(nk);
                      list.push({ title: rTitle, url: absUrl, thumb: thumbUrl, score, idx: list.length });
                    }
                    return list;
                  };
                  const targeted = [];
                  for (const sm of rHtml.matchAll(/<(?:section|div|aside|ul)\\b[^>]*(?:class|id)\\s*=\\s*["'][^"']*\\b(?:related|recommend(?:ed|ations)?|similar|more[-_]?videos?|up[-_]?next|watch[-_]?next|suggest(?:ed|ions)?|also[-_]?watch)\\b[^"']*["'][^>]*>([\\s\\S]{40,80000}?)(?:<\\/(?:section|aside)>|$)/gi)) {
                    targeted.push(...collectRel(sm[1], 100));
                    if (targeted.length >= 10) break;
                  }
                  const combined = [...targeted];
                  if (combined.length < 5) combined.push(...collectRel(rHtml, 0));
                  combined.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));
                  const topRel = combined.slice(0, 5);
                  relatedVideos = await Promise.all(topRel.map(async item => {
                    const dataThumb = await toDataUri(item.thumb, 256 * 1024, 1500);
                    return { title: item.title, url: item.url, thumb: dataThumb || item.thumb };
                  }));
                } catch {}
              }
              const cleanRedirectNoise = (s) => String(s || '')
                .replace(/\\b(?:logo\\s+)?redirect\\s+url\\b/gi, '')
                .replace(/\\b(?:you\\s+are\\s+being\\s+redirected|please\\s+wait\\s+while\\s+we\\s+redirect)[^.\\n]*\\.?/gi, '')
                .replace(/[ \\t]{2,}/g, ' ')
                .trim();
              out.title = cleanRedirectNoise(out.title) || parsedUrl.hostname.replace(/^www\\./, '');
              out.description = cleanRedirectNoise(out.description);
              out.site = cleanRedirectNoise(out.site) || parsedUrl.hostname.replace(/^www\\./, '');
              const cleanParagraphs = paragraphs.map(cleanRedirectNoise).filter(Boolean);
              out.reader = {
                date: metaMap['article:published_time'] || metaMap['og:published_time'] || null,
                paragraphs: cleanParagraphs,
                ...(scrapedComments.length ? { comments: scrapedComments } : {}),
                ...(relatedVideos.length ? { related: relatedVideos } : {}),
              };
              const detailImgs = (out.images && out.images.length) ? out.images : (out.image ? [out.image] : []);
              const embedFallback = out.embedUrl ? { kind: 'embed', url: out.embedUrl, title: out.title } : null;
              const proxyFallback = out.videoUrl
                ? { kind: 'video', url: '/api/media-proxy?url=' + encodeURIComponent(out.videoUrl), title: out.title, ...(embedFallback ? { fallback: embedFallback } : {}) }
                : null;
              const primaryPlayer = out.videoUrl
                ? { kind: 'video', url: out.videoUrl, title: out.title, fallback: proxyFallback }
                : embedFallback;
              out.media = [
                ...(primaryPlayer ? [{ kind: 'player', player: primaryPlayer, ...(out.image ? { poster: out.image } : {}) }] : []),
                ...detailImgs.map(src => ({ kind: 'image', src }))
              ];
            }
            out.complete = true;
          }
        }
      } catch {}

      if (!out.title) {
        if (host === 'x.com' || host === 'twitter.com') out.title = 'Publicación en X';
        else if (host.includes('instagram.com')) out.title = 'Publicación de Instagram';
        else {
          const segs = u.pathname.replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean);
          const readable = segs.filter(s => !/^(?:video|watch|v|p|item|index\\.php)$/i.test(s) && !/^[0-9a-f]{16,}$/i.test(s)).slice(-2);
          if (readable.length) {
            const nice = readable.map(s => { try { return decodeURIComponent(s); } catch { return s; } }).join(' ').replace(/[-_]+/g, ' ').replace(/\\.[a-z0-9]+$/i, '').trim();
            out.title = nice.length > 2 ? (nice.charAt(0).toUpperCase() + nice.slice(1, 100)) : host;
          } else {
            out.title = host;
          }
        }
      }
      return out;
    }

    if (url.pathname === '/api/gifs' && request.method === 'GET') {
      const clientIp = request.headers.get('cf-connecting-ip') || '';
      if (!allowPreviewRate(clientIp)) {
        return new Response(JSON.stringify({ error: 'Demasiadas búsquedas de GIFs. Probá en unos segundos.' }), {
          status: 429,
          headers: apiHeaders(request)
        });
      }
      const q = (url.searchParams.get('q') || '').trim().slice(0, 64);
      const limit = Math.min(30, Math.max(6, Number(url.searchParams.get('limit')) || 20));
      const GIPHY_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';
      const scope = ['trending', 'global', 'regional'].includes(url.searchParams.get('scope')) ? url.searchParams.get('scope') : 'trending';
      const ccRaw = String(url.searchParams.get('country') || (request.cf && request.cf.country) || '').toUpperCase();
      const cc = /^[A-Z]{2}$/.test(ccRaw) ? ccRaw : '';
      const COUNTRY_MEME_TERMS = {
        AR: ['argentina', 'es'], MX: ['mexico', 'es'], ES: ['españa', 'es'], CL: ['chile', 'es'],
        UY: ['uruguay', 'es'], CO: ['colombia', 'es'], PE: ['peru', 'es'], VE: ['venezuela', 'es'],
        PY: ['paraguay', 'es'], BO: ['bolivia', 'es'], EC: ['ecuador', 'es'], BR: ['brasil', 'pt'],
        US: ['usa', 'en'], GB: ['uk', 'en'], IT: ['italia', 'it'], FR: ['france', 'fr']
      };
      try {
        const common = 'api_key=' + GIPHY_KEY + '&limit=' + limit + '&rating=pg-13';
        let giphyUrl;
        if (scope === 'regional') {
          const pair = COUNTRY_MEME_TERMS[cc] || [cc ? cc.toLowerCase() : 'latino', 'es'];
          giphyUrl = 'https://api.giphy.com/v1/gifs/search?' + common + '&q=' + encodeURIComponent(q || ('memes ' + pair[0])) + '&lang=' + pair[1] + (cc ? '&country_code=' + cc : '');
        } else if (scope === 'global') {
          giphyUrl = 'https://api.giphy.com/v1/gifs/search?' + common + '&q=' + encodeURIComponent(q || 'meme') + '&lang=en';
        } else {
          giphyUrl = q
            ? 'https://api.giphy.com/v1/gifs/search?' + common + '&q=' + encodeURIComponent(q) + '&lang=es'
            : 'https://api.giphy.com/v1/gifs/trending?' + common;
        }
        const gRes = await fetch(giphyUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4500) });
        if (gRes.ok) {
          const gJson = await gRes.json().catch(() => null);
          const items = (gJson?.data || [])
            .filter(it => it && /^[A-Za-z0-9_-]{6,40}$/.test(String(it.id || '')))
            .map(it => {
              const cid = String(it.id);
              return {
                id: cid,
                title: String(it.title || 'GIF').replace(/\\s*GIF.*$/i, '').trim() || 'GIF',
                previewUrl: 'https://media1.giphy.com/media/' + cid + '/100w.webp',
                fallbackPreviewUrl: 'https://media1.giphy.com/media/' + cid + '/100w.gif',
                gifUrl: 'https://media1.giphy.com/media/' + cid + '/200.gif',
                source: 'GIPHY'
              };
            });
          if (items.length) {
            return new Response(JSON.stringify({ ok: true, provider: 'GIPHY', scope, region: scope === 'regional' ? cc : '', items }), { headers: apiHeaders(request) });
          }
        }
      } catch {}

      try {
        const wTerm = q || 'funny reaction';
        const wUrl = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=' + encodeURIComponent('filemime:image/gif ' + wTerm) + '&gsrlimit=' + limit + '&prop=imageinfo&iiprop=url|dimensions&iiurlwidth=240&format=json';
        const wRes = await fetch(wUrl, {
          headers: { 'user-agent': 'ViaP2P/1.0 (https://via-p2p.pages.dev)', accept: 'application/json' },
          signal: AbortSignal.timeout(4500)
        });
        if (wRes.ok) {
          const wJson = await wRes.json().catch(() => null);
          const items = Object.values(wJson?.query?.pages || {})
            .map(p => {
              const info = p?.imageinfo?.[0];
              const fullUrl = String(info?.url || '');
              const thumbUrl = String(info?.thumburl || fullUrl);
              if (!/^https:\\/\\/(?:upload|thumb)\\.wikimedia\\.org\\/.+\\.gif(?:\\?.*)?$/i.test(fullUrl)) return null;
              return {
                id: 'wiki_' + p.pageid,
                title: String(p.title || 'GIF').replace(/^File:/i, '').replace(/\\.gif$/i, '').replace(/[_-]+/g, ' '),
                previewUrl: thumbUrl.split('?')[0],
                gifUrl: fullUrl.split('?')[0],
                source: 'Wikimedia Commons'
              };
            })
            .filter(Boolean);
          if (items.length) {
            return new Response(JSON.stringify({ ok: true, provider: 'Wikimedia Commons', items }), { headers: apiHeaders(request) });
          }
        }
      } catch {}

      return new Response(JSON.stringify({
        ok: true,
        provider: 'Catálogo público',
        items: [
          { id: 'fb1', title: 'Pulgar arriba', previewUrl: 'https://media1.giphy.com/media/111ebonMs90YLu/100w.gif', gifUrl: 'https://media1.giphy.com/media/111ebonMs90YLu/200.gif', source: 'GIPHY' },
          { id: 'fb2', title: 'Festejo', previewUrl: 'https://media1.giphy.com/media/g9582DNuQppxC/100w.gif', gifUrl: 'https://media1.giphy.com/media/g9582DNuQppxC/200.gif', source: 'GIPHY' },
          { id: 'fb3', title: 'Risa', previewUrl: 'https://media1.giphy.com/media/ZqlvCTNHpqrio/100w.gif', gifUrl: 'https://media1.giphy.com/media/ZqlvCTNHpqrio/200.gif', source: 'GIPHY' }
        ]
      }), { headers: apiHeaders(request) });
    }

    if (url.pathname === '/api/media-proxy' && (request.method === 'GET' || request.method === 'HEAD')) {
      const rawTarget = url.searchParams.get('url') || '';
      let targetU;
      try { targetU = new URL(rawTarget); } catch { return new Response('URL inválida', { status: 400 }); }
      if (targetU.protocol !== 'https:' || !isPublicWebTarget(targetU)) {
        return new Response('Destino no permitido', { status: 403 });
      }
      if (!/\\.(?:mp4|webm|m4v|ogv)(?:\\?|$)/i.test(targetU.pathname + targetU.search)) {
        return new Response('Solo streaming de video soportado', { status: 400 });
      }
      const fwdHeaders = {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'accept': '*/*'
      };
      const rangeHdr = request.headers.get('range');
      if (rangeHdr) fwdHeaders['range'] = rangeHdr;
      try {
        const upRes = await fetch(targetU.toString(), {
          method: request.method,
          headers: fwdHeaders,
          redirect: 'follow',
          signal: AbortSignal.timeout(15000)
        });
        if (!upRes.ok && upRes.status !== 206) {
          return new Response('Stream no disponible', { status: upRes.status >= 400 ? upRes.status : 502 });
        }
        const ct = (upRes.headers.get('content-type') || 'video/mp4').split(';')[0].trim().toLowerCase();
        if (!ct.startsWith('video/') && ct !== 'application/octet-stream') {
          return new Response('Tipo de contenido no permitido', { status: 415 });
        }
        const outHeaders = new Headers({
          'content-type': ct.startsWith('video/') ? ct : 'video/mp4',
          'accept-ranges': upRes.headers.get('accept-ranges') || 'bytes',
          'cache-control': 'no-store',
          'access-control-allow-origin': corsOriginFor(request),
          'vary': 'Origin'
        });
        for (const h of ['content-length', 'content-range']) {
          const v = upRes.headers.get(h);
          if (v) outHeaders.set(h, v);
        }
        return new Response(request.method === 'HEAD' ? null : upRes.body, {
          status: upRes.status,
          headers: outHeaders
        });
      } catch {
        return new Response('Error al transmitir video', { status: 502 });
      }
    }

    if (url.pathname === '/api/link-preview' && request.method === 'GET') {
      const clientIp = request.headers.get('cf-connecting-ip') || '';
      if (!allowPreviewRate(clientIp)) {
        return new Response(JSON.stringify({ error: 'Demasiadas consultas de vista previa. Reintentá en un minuto.' }), {
          status: 429,
          headers: apiHeaders(request)
        });
      }
      const target = url.searchParams.get('url') || '';
      const cover = url.searchParams.get('cover') !== '0';
      const detail = url.searchParams.get('detail') === '1';
      const preview = await fetchWebLinkPreview(target, cover, detail, request);
      return new Response(JSON.stringify(preview || { error: 'Sin vista previa' }), {
        status: preview ? 200 : 404,
        headers: apiHeaders(request)
      });
    }

    // General actions: only link previews are served here (the browser core handles everything else itself).
    if (url.pathname === '/api/action' && request.method === 'POST') {
      const bodyText = await request.text();
      let parsed = null;
      try { parsed = JSON.parse(bodyText); } catch {}
      if (parsed && (parsed.action === 'link.preview' || parsed.action === 'link.preview-draft' || parsed.action === 'link.preview-progress')) {
        const p = parsed.payload || {};
        const preview = await fetchWebLinkPreview(p.url || p.text || '', p.cover !== false, p.detail === true, request);
        return new Response(JSON.stringify(preview || { deferred: false }), {
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin' }
        });
      }
      // Nothing else is forwarded: the relay keeps no account copy (its /v1/web/action answers 410), and an action can
      // carry message text.
      return new Response(JSON.stringify({ ok: true }), {
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': corsOriginFor(request), 'vary': 'Origin'
        }
      });
    }

    // Invite links: /@nick is a page that opens the app if installed, or offers to talk from the browser / download.
    if (/^\\/@[A-Za-z0-9._-]{1,32}\\/?$/.test(url.pathname)) {
      const page = await env.ASSETS.fetch(new Request(new URL('/invite/', url.origin), request));
      const h = new Headers(page.headers);
      h.set('cache-control', 'no-cache');
      return new Response(page.body, { status: 200, headers: h });
    }

    // The web app lives at /v2/: the root and the old /index.html redirect there, keeping the query.
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const target = new URL('/v2/', url.origin);
      target.search = url.search;
      return Response.redirect(target.toString(), 302);
    }
    const assetRes = await env.ASSETS.fetch(request);
    if (url.pathname.startsWith('/v2') || url.pathname.startsWith('/landing')) {
      const h = new Headers(assetRes.headers);
      if (url.pathname === '/v2' || url.pathname === '/v2/' || url.pathname === '/landing' || url.pathname === '/landing/' || url.pathname.endsWith('.html')) {
        h.set('cache-control', 'no-cache, no-store, must-revalidate');
      } else if (url.pathname.endsWith('.css') || url.pathname.endsWith('.js')) {
        h.set('cache-control', 'no-cache, must-revalidate');
      }
      return new Response(assetRes.body, { status: assetRes.status, statusText: assetRes.statusText, headers: h });
    }
    return assetRes;
  }
};
`;

// Automatic cache-busting in dist-pages/v2/index.html and dist-pages/landing/index.html
const buildStamp = Date.now().toString(36);
const v2HtmlPath = path.join(outDir, 'v2', 'index.html');
if (fs.existsSync(v2HtmlPath)) {
  const html = fs.readFileSync(v2HtmlPath, 'utf8')
    .replace(/\/v2\/v2\.css(?:\?v=[^"']+)?/g, `/v2/v2.css?v=${buildStamp}`)
    .replace(/\/v2\/v2\.js(?:\?v=[^"']+)?/g, `/v2/v2.js?v=${buildStamp}`)
    .replace(/\/v2\/modules\/core-api\.js(?:\?v=[^"']+)?/g, `/v2/modules/core-api.js?v=${buildStamp}`);
  fs.writeFileSync(v2HtmlPath, html, 'utf8');
}
const landingHtmlPath = path.join(outDir, 'landing', 'index.html');
if (fs.existsSync(landingHtmlPath)) {
  const lhtml = fs.readFileSync(landingHtmlPath, 'utf8')
    .replace(/\/landing\/landing\.css(?:\?v=[^"']+)?/g, `/landing/landing.css?v=${buildStamp}`)
    .replace(/\/landing\/landing\.js(?:\?v=[^"']+)?/g, `/landing/landing.js?v=${buildStamp}`);
  fs.writeFileSync(landingHtmlPath, lhtml, 'utf8');
}

const installScriptSrc = path.join(rootDir, 'scripts', 'install.sh');
if (fs.existsSync(installScriptSrc)) {
  fs.copyFileSync(installScriptSrc, path.join(outDir, 'install.sh'));
}

fs.writeFileSync(path.join(outDir, '_worker.js'), workerContent, 'utf8');
console.log(`[build-pages] Paquete dist-pages listo con _worker.js (cache-bust v=${buildStamp}).`);
