import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { readSyndicatedSocialEmbed } from './social-syndication.js';

export function sanitizeUrl(input) {
  try {
    const raw = String(input || '').trim();
    if (!raw) return input;
    const hasScheme = /^[a-z]+:\/\//i.test(raw);
    const u = new URL(hasScheme ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(u.protocol)) return input;

    const hostname = u.hostname.toLowerCase();

    // Universal tracking & referral parameters
    const genericTracking = [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
      'ref', 'ref_', 'ref_src', 'ref_url', 'referrer', 'referral',
      'fbclid', 'fb_action_ids', 'fb_action_types', 'fb_ref', 'fb_source', 'mibextid',
      'gclid', 'gbraid', 'wbraid', 'dclid', 'msclkid', 'twclid', 'yclid',
      'mc_cid', 'mc_eid', '_ga', '_gl', 'source', 'feature',
      'sc_src', 'sc_lid', 'vero_id', 'vero_conv', 'spjobid', 'spuserid',
      'tracking_id', 'spm', 'epik', 'ck_subscriber_id', 'oly_anon_id', 'oly_enc_id', 'rb_clickid', 'wickedid'
    ];

    for (const key of [...u.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (genericTracking.includes(lower) || lower.startsWith('utm_') || lower.startsWith('pf_rd_') || lower.startsWith('pd_rd_')) {
        u.searchParams.delete(key);
      }
    }

    // Platform-specific tracking parameters
    if (hostname.includes('instagram.com')) {
      ['igsh', 'igshid', 'dmpr'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('twitter.com') || hostname.includes('x.com')) {
      ['s', 't', 'ref_src', 'ref_url'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('tiktok.com')) {
      ['_r', '_t', 'checksum', 'u_code', 'preview_pb', 'is_copy_url', 'is_from_webapp', 'sender_device', 'sender_web_id'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
      ['si', 'pp', 'feature'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('spotify.com')) {
      ['si', 'context', 'nd'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('chatgpt.com') || hostname.includes('openai.com')) {
      ['ref', 'source'].forEach(p => u.searchParams.delete(p));
    } else if (hostname.includes('amazon.')) {
      ['ref_', 'tag', 'crid', 'sprefix', 'dib', 'dib_tag', 'qid', 'sr', 'keywords'].forEach(p => u.searchParams.delete(p));
      u.pathname = u.pathname.replace(/\/ref=[^/?#]+/i, '');
    } else if (hostname.includes('mercadolibre.') || hostname.includes('mercadolivre.')) {
      [
        'matt_tool', 'matt_word', 'pdp_filters', 'position', 'search_layout', 'type',
        'tracking_id', 'wid', 'sid', 'polycard_client', 'be_origin', 'overlay_label',
        'overlay_label_capability', 'reco_item_pos', 'reco_backend', 'reco_backend_type',
        'reco_client', 'reco_id', 'c_id', 'c_uid', 'searchvariation', 'origin', 'ua'
      ].forEach(p => u.searchParams.delete(p));
      if (u.hash && /(?:polycard_client|tracking_id|search_layout|be_origin|wid=|sid=|origin=)/i.test(u.hash)) {
        u.hash = '';
      }
    }

    let clean = u.href;
    if (clean.endsWith('?')) clean = clean.slice(0, -1);
    return clean;
  } catch {
    return input;
  }
}

export function sanitizeMessageLinks(text) {
  return String(text || '').replace(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, raw => {
    let trailing = '';
    let candidate = raw;
    const punct = candidate.match(/[.,;!?]+$/);
    if (punct) {
      trailing = punct[0];
      candidate = candidate.slice(0, -trailing.length);
    }
    while (candidate.endsWith(')') && (candidate.match(/\)/g) || []).length > (candidate.match(/\(/g) || []).length) {
      trailing = ')' + trailing;
      candidate = candidate.slice(0, -1);
    }
    const hadScheme = /^https?:\/\//i.test(candidate);
    const cleaned = sanitizeUrl(candidate);
    if (!cleaned || cleaned === candidate) return raw;
    const display = hadScheme ? cleaned : cleaned.replace(/^https?:\/\//i, '');
    return display + trailing;
  });
}

function isEcommerceHost(host) {
  return /(?:^|\.)(?:meli\.la|mercadolibre\.com(?:\.[a-z]{2})?|mercadolivre\.com\.br|amazon\.[a-z.]{2,6}|fravega\.com|megatone\.net|cetrogar\.com\.ar|musimundo\.com|tiendamia\.com|mitiendanube\.com|tiendanube\.com|falabella\.com(?:\.[a-z]{2})?|ebay\.[a-z.]{2,6}|aliexpress\.com)$/i.test(host);
}

function upgradeMeliImage(url) {
  if (typeof url !== 'string' || !/mlstatic\.com/i.test(url)) return url;
  return url.replace(/\/D_Q_NP_/i, '/D_NQ_NP_2X_');
}

function extractMeliCanonicalUrl(html) {
  const m = html.match(/<a\b[^>]*href\s*=\s*["'](https?:\/\/(?:www\.|articulo\.|produto\.)?mercadoli[bv]re\.[^"']+)["']/i);
  return m ? sanitizeUrl(plain(m[1])) : '';
}

function parsePriceNumber(str) {
  const cleaned = String(str || '').replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return NaN;
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator (e.g. "20.950,00" vs "20,950.00")
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.'));
    }
    return Number(cleaned.replace(/,/g, ''));
  }
  if (hasComma) {
    // "20,950" (thousands) vs "20,95" (decimals)
    return /,\d{3}(?:,\d{3})*$/.test(cleaned)
      ? Number(cleaned.replace(/,/g, ''))
      : Number(cleaned.replace(',', '.'));
  }
  if (hasDot) {
    // "219.900" or "1.219.900" (thousands) vs "219.90" (decimals)
    return /\.\d{3}(?:\.\d{3})*$/.test(cleaned)
      ? Number(cleaned.replace(/\./g, ''))
      : Number(cleaned);
  }
  return Number(cleaned);
}

export function formatProductPrice(rawAmount, rawCurrency = '') {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') return '';
  const str = String(rawAmount).trim();
  if (!str) return '';
  let currency = String(rawCurrency || '').trim().toUpperCase();
  if (!currency) {
    const m = str.match(/\b(ARS|USD|EUR|BRL|GBP|MXN|CLP|COP|UYU)\b/i);
    if (m) currency = m[1].toUpperCase();
  }
  const num = parsePriceNumber(str);
  if (!Number.isFinite(num) || num <= 0) {
    return /^[$€£R]|ARS|USD|BRL|EUR|MXN|CLP|COP|UYU/i.test(str) ? str.slice(0, 48) : '';
  }
  const hasDecimals = Math.abs(num - Math.round(num)) > 0.001;
  const formatted = num.toLocaleString('es-AR', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
  const symbols = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', GBP: '£', MXN: 'MX$', CLP: 'CLP $', COP: 'COP $', UYU: '$U' };
  const sym = symbols[currency] || (currency ? currency + ' ' : '$');
  const suffix = currency && currency !== 'USD' && currency !== 'EUR' && currency !== 'BRL' && currency !== 'GBP' ? ` ${currency}` : '';
  return `${sym} ${formatted}${suffix}`.replace(/\s+/g, ' ').trim();
}

export function smartFallback(url) {
  try {
    const raw = sanitizeUrl(url);
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let site = host;
    let title = 'Enlace compartido';
    let description = '';
    let isProduct = false;

    if (host.includes('chatgpt.com') || host.includes('openai.com')) {
      site = 'ChatGPT';
      title = 'Conversación compartida';
      description = 'Chat compartido en ChatGPT';
    } else if (host === 'x.com' || host === 'twitter.com') {
      site = 'X (Twitter)';
      title = 'Publicación en X';
      description = 'Publicación compartida en X';
    } else if (host.includes('instagram.com')) {
      site = 'Instagram';
      title = parsed.pathname.includes('/reel') ? 'Reel de Instagram' : parsed.pathname.includes('/p/') ? 'Publicación de Instagram' : 'Instagram';
      description = 'Contenido compartido en Instagram';
    } else if (host.includes('youtube.com') || host === 'youtu.be') {
      site = 'YouTube';
      title = parsed.pathname.includes('/shorts') ? 'YouTube Short' : 'Video de YouTube';
      description = 'Video compartido en YouTube';
    } else if (host.includes('spotify.com')) {
      site = 'Spotify';
      title = 'Pista o episodio en Spotify';
      description = 'Audio compartido en Spotify';
    } else if (host.includes('github.com')) {
      site = 'GitHub';
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (parts.length >= 2) {
        title = `${parts[0]}/${parts[1]}`;
        description = 'Repositorio en GitHub';
      } else {
        title = 'GitHub';
      }
    } else if (host === 'meli.la' || host.includes('mercadolibre.') || host.includes('mercadolivre.')) {
      site = host.includes('mercadolivre.') ? 'Mercado Livre' : 'Mercado Libre';
      isProduct = host === 'meli.la' || /\/(?:p\/ML[A-Z]\d+|ML[A-Z]-?\d+)/i.test(parsed.pathname);
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
      const slug = host === 'meli.la' ? '' : (parts.find(seg => seg.length > 6 && !/^(?:p|up|jm|ML[A-Z]\d+)$/i.test(seg)) || '');
      if (slug) {
        const cleaned = decodeURIComponent(slug).replace(/^ML[A-Z]-\d+-/i, '').replace(/[-_]+/g, ' ').trim();
        if (cleaned) title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 100);
      } else {
        title = 'Producto en ' + site;
      }
      description = 'Publicación en ' + site;
    } else if (isEcommerceHost(host)) {
      isProduct = /\/(?:dp|gp\/product|product|producto|productos|p|item)\b/i.test(parsed.pathname);
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
      const slug = [...parts].reverse().find(seg => seg.length > 4 && !/^(?:dp|p|product|producto|productos|item|gp|[A-Z0-9]{8,12})$/i.test(seg));
      if (slug) {
        const cleaned = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\.[a-z0-9]+$/i, '').trim();
        if (cleaned) title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 100);
      }
    } else {
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
      if (parts.length > 0) {
        const last = decodeURIComponent(parts[parts.length - 1]).replace(/[-_]/g, ' ').replace(/\.[a-z0-9]+$/i, '');
        if (last && last.length < 60 && !/^[0-9a-f]{20,}$/i.test(last)) {
          title = last.slice(0, 80);
        }
      }
    }

    return {
      url: raw,
      host: parsed.hostname,
      site,
      title,
      description,
      ...(isProduct ? { isProduct: true } : {}),
    };
  } catch {
    return { url, host: '', site: 'Web', title: 'Enlace', description: '' };
  }
}

export function linksIn(text) {
  return [...String(text || '').matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi)].map(m => {
    let raw=m[0].replace(/[.,;!?]+$/,'');
    while(raw.endsWith(')')&&(raw.match(/\)/g)||[]).length>(raw.match(/\(/g)||[]).length)raw=raw.slice(0,-1);
    try {
      const u=new URL(raw.toLowerCase().startsWith('www.')?'https://'+raw:raw);
      if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;
      const clean = sanitizeUrl(u.href);
      return {raw, url: clean};
    } catch { return null; }
  }).filter(Boolean).slice(0,10);
}
function expandIpv6(ip) {
  const bare = ip.split('%')[0];
  if (!bare || bare.includes('.')) return null;
  const halves = bare.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const tail = halves[1] ? halves[1].split(':').filter(Boolean) : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const missing = 8 - (head.length + tail.length);
  if (missing < 0) return null;
  const parts = halves.length === 2 ? [...head, ...Array(missing).fill('0'), ...tail] : head;
  if (parts.length !== 8) return null;
  const nums = parts.map(p => (/^[0-9a-f]{1,4}$/i.test(p) ? parseInt(p, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}
export function publicAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a !== 0 && a !== 10 && a !== 127 && a < 224 &&
      !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && (b === 168 || b === 0)) && !(a === 100 && b >= 64 && b <= 127) && a !== 198;
  }
  if (!net.isIPv6(ip)) return false;
  const groups = expandIpv6(ip);
  if (!groups) return false;
  const [first, second] = groups;
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2002) return false; // 6to4 tunneling
  if (first === 0x2001) {
    if (second === 0x0000 || second === 0x0002 || second === 0x0db8) return false; // Teredo / Benchmarking / Doc
    if (second >= 0x0010 && second <= 0x002f) return false; // ORCHID
  }
  return true;
}
function permitted(value) {
  const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||(u.port&&!['80','443'].includes(u.port))||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|credential|^key$|^code$|^auth$/i.test(k)))throw Error('Vista previa no disponible.');
  const host=u.hostname.replace(/^\[|\]$/g,'');if(host==='localhost'||host.endsWith('.local')||!host.includes('.')&&!net.isIPv6(host)||net.isIP(host)&&!publicAddress(host))throw Error('Solo vistas previas públicas.');
  u.hash='';return u;
}
// Each connection resolves and pins only public addresses, including redirects.
function fetchPublic(value,limit,deadline,extraHeaders={}) {
  const u=permitted(value);
  return new Promise((resolve,reject)=>{
    const request=(u.protocol==='https:'?https:http).get(u,{agent:false,timeout:Math.max(1,deadline-Date.now()),headers:{'user-agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','accept-encoding':'identity','accept':'text/html,application/xhtml+xml,application/json,image/avif,image/webp,image/png,image/jpeg,image/gif','accept-language':'es-AR,es;q=0.9,en;q=0.8','upgrade-insecure-requests':'1', ...extraHeaders},lookup:(host,options,done)=>dns.lookup(host,{all:true},(error,addresses)=>{
      if(error)return done(error);if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))return done(Error('Dirección no pública.'));
      done(null,options.all?addresses:addresses[0].address,addresses[0].family);
    })},res=>{
      const chunks=[];let size=0;
      res.on('data',b=>{const remaining=limit-size;size+=b.length;if(size>limit){if(/html|json|text/i.test(res.headers['content-type']||'')){chunks.push(b.subarray(0,Math.max(0,remaining)));resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)});res.destroy();}else res.destroy(Error('Vista previa demasiado grande.'));}else chunks.push(b);});
      res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
    });const deadlineTimer=setTimeout(()=>request.destroy(Error('Vista previa sin respuesta.')),Math.max(1,deadline-Date.now()));request.once('close',()=>clearTimeout(deadlineTimer));request.on('timeout',()=>request.destroy(Error('Vista previa sin respuesta.')));request.on('error',reject);
  });
}
async function download(url,limit,deadline,extraHeaders={}) {
  // Volatile per-request cookie jar (scoped strictly to this redirect chain, never persisted)
  const volatileCookies = new Map();
  let prevHost = '';
  for(let n=0;n<4;n++){
    if(Date.now()>=deadline)throw Error('Tiempo agotado.');
    const curHost = new URL(url).hostname.toLowerCase();
    const cookieHeader = (prevHost && prevHost === curHost && volatileCookies.size)
      ? [...volatileCookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
      : '';
    const hdrs = cookieHeader ? { ...extraHeaders, cookie: cookieHeader } : extraHeaders;
    const r=await fetchPublic(url,limit,deadline,hdrs);
    const setCookies = r.headers['set-cookie'];
    if (setCookies) {
      const list = Array.isArray(setCookies) ? setCookies : [setCookies];
      for (const sc of list) {
        const pair = String(sc || '').split(';')[0].trim();
        const eq = pair.indexOf('=');
        if (eq > 0) volatileCookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
      prevHost = curHost;
    }
    if([301,302,303,307,308].includes(r.status)&&r.headers.location){url=new URL(r.headers.location,url).href;continue;}
    if(r.status!==200)throw Error('No disponible.');
    return {...r,url};
  }
  throw Error('Demasiadas redirecciones.');
}

export function parseGithubUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '');
    if (host !== 'github.com') return null;
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length < 2) return null;
    const [owner, repo] = parts;
    if (['settings', 'explore', 'notifications', 'marketplace', 'pulls', 'issues', 'sponsors', 'login', 'signup', 'features', 'pricing'].includes(owner.toLowerCase())) return null;
    return {
      owner,
      repo: repo.replace(/\.git$/i, ''),
      branch: (parts[2] === 'tree' || parts[2] === 'blob') ? parts[3] : null,
      filePath: parts[2] === 'blob' ? parts.slice(4).join('/') : null
    };
  } catch {
    return null;
  }
}

async function fetchGithubReadme(gh, deadline = Date.now() + 5000) {
  const { owner, repo, branch, filePath } = gh;
  if (filePath && /\.(md|markdown|mdown|mkdn|txt)$/i.test(filePath)) {
    try {
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch || 'HEAD'}/${filePath}`;
      const res = await download(rawUrl, 512 * 1024, deadline);
      if (res?.body) return res.body.toString('utf8');
    } catch {}
  }
  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/readme`;
    const res = await download(apiUrl, 512 * 1024, deadline, {
      'accept': 'application/vnd.github.raw+json',
      'user-agent': 'Via-LinkPreview/1.0'
    });
    if (res?.body) {
      const text = res.body.toString('utf8');
      if (text && !text.startsWith('{"message":') && text.length > 5) return text;
    }
  } catch {}

  const branches = branch ? [branch, 'main', 'master'] : ['main', 'master'];
  for (const b of branches) {
    for (const name of ['README.md', 'readme.md', 'README', 'Readme.md']) {
      try {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${b}/${name}`;
        const res = await download(rawUrl, 512 * 1024, deadline);
        if (res?.body) {
          const text = res.body.toString('utf8');
          if (text && text.length > 5 && !text.includes('404: Not Found')) return text;
        }
      } catch {}
    }
  }
  return null;
}
const plain=s=>String(s||'').replace(/<[^>]*>/g,'').replace(/&(?:amp|quot|apos|lt|gt|nbsp);|&#(?:x[0-9a-f]+|\d+);/gi,e=>{const named={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '};if(named[e.toLowerCase()])return named[e.toLowerCase()];const n=e[2]?.toLowerCase()==='x'?parseInt(e.slice(3,-1),16):Number(e.slice(2,-1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/\s+/g,' ').trim();
function normalizedPathname(rawUrl) {
  try {
    return new URL(rawUrl).pathname.replace(/\/+$/, '').toLowerCase();
  } catch {
    return '';
  }
}

function cleanProductDescription(text) {
  return String(text || '')
    .replace(/\[\/?(?:DESCRIPCION_CORTA|DESCRIPCION|CARACTERISTICAS|ESPECIFICACIONES|BENEFICIOS)\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractProductData(html, meta, pageUrl = '') {
  let isProduct = /(?:^|:)product$/i.test(meta['og:type'] || '') || meta['twitter:card']?.toLowerCase() === 'product' || Boolean(meta['tiendanube:price']);
  let title = '';
  let description = '';
  let price = '';
  let currency = '';
  let brand = meta['product:brand'] || '';
  let availability = meta['product:availability'] || '';
  let originalPrice = '';
  let discount = '';
  let installments = '';
  let shipping = '';
  let rating = null;
  const sizes = [];
  const colors = [];
  const reviews = [];
  const images = [];
  const pushUnique = (arr, val, max) => {
    const clean = plain(val).replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 36 || arr.length >= max) return;
    if (/^(?:eleg[íi]r|seleccionar|choose|select|ver\s+m[áa]s|todos|--)/i.test(clean)) return;
    if (!arr.some(x => x.toLowerCase() === clean.toLowerCase())) arr.push(clean);
  };

  const canonicalPath = normalizedPathname(meta['og:url'] || meta['twitter:url'] || pageUrl);
  const ldProducts = [];
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try {
      const data = JSON.parse(match[1]);
      const entries = Array.isArray(data) ? data : [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])];
      for (const item of entries) {
        if (!item || typeof item !== 'object') continue;
        const rawType = Array.isArray(item['@type']) ? item['@type'].join(' ') : String(item['@type'] || '');
        if (!/\bProduct\b/i.test(rawType)) continue;
        const offersList = Array.isArray(item.offers) ? item.offers : item.offers ? [item.offers] : [];
        const itemUrl = (typeof item.url === 'string' && item.url)
          || (typeof item.mainEntityOfPage === 'string' && item.mainEntityOfPage)
          || (typeof item.mainEntityOfPage?.['@id'] === 'string' && item.mainEntityOfPage['@id'])
          || (typeof offersList[0]?.url === 'string' && offersList[0].url)
          || '';
        const itemPath = normalizedPathname(itemUrl);
        ldProducts.push({ item, itemPath, offersList });
      }
    } catch {}
  }

  // Pick ONLY the JSON-LD Product belonging to the current page (never header/related products!)
  let matched = null;
  if (canonicalPath && ldProducts.length) {
    matched = ldProducts.find(p => p.itemPath && p.itemPath === canonicalPath) || null;
  }
  if (!matched && ldProducts.length === 1 && !ldProducts[0].itemPath) {
    matched = ldProducts[0];
  } else if (!matched && ldProducts.length) {
    const ogTitleNorm = (meta['og:title'] || meta['twitter:title'] || '').toLowerCase().trim();
    if (ogTitleNorm) {
      matched = ldProducts.find(p => {
        if (p.itemPath && canonicalPath && p.itemPath !== canonicalPath) return false;
        const n = String(p.item.name || '').toLowerCase().trim();
        return n && (n === ogTitleNorm || ogTitleNorm.includes(n) || n.includes(ogTitleNorm));
      }) || null;
    }
  }

  if (matched) {
    const { item, offersList } = matched;
    isProduct = true;
    if (typeof item.name === 'string') title = plain(item.name).slice(0, 180);
    if (typeof item.description === 'string') description = cleanProductDescription(plain(item.description)).slice(0, 12000);
    if (!brand) {
      const b = typeof item.brand === 'string' ? item.brand : item.brand?.name;
      if (typeof b === 'string') brand = plain(b).slice(0, 80);
    }
    const rawImgs = Array.isArray(item.image) ? item.image : item.image ? [item.image] : [];
    for (const im of rawImgs.slice(0, 10)) {
      const u = typeof im === 'string' ? im : (im?.url || im?.contentUrl);
      if (typeof u === 'string' && u.trim()) images.push(plain(u).replace(/^http:\/\/(?=acdn|cdn|http2\.mlstatic)/i, 'https://'));
    }
    for (const offer of offersList) {
      if (!offer || typeof offer !== 'object') continue;
      const amount = offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price;
      const curr = offer.priceCurrency || offer.priceSpecification?.priceCurrency || currency;
      if (!price && amount !== undefined && amount !== null && String(amount).trim()) {
        currency = String(curr || '');
        price = formatProductPrice(amount, currency);
      }
      if (!availability && typeof offer.availability === 'string') {
        availability = offer.availability.replace(/^https?:\/\/schema\.org\//i, '');
      }
      const shipRate = offer.shippingDetails?.shippingRate?.value ?? offer.shippingDetails?.[0]?.shippingRate?.value;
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
    const collectVariant = v => {
      if (!v || typeof v !== 'object') return;
      if (typeof v.size === 'string') pushUnique(sizes, v.size, 12);
      else if (Array.isArray(v.size)) v.size.forEach(s => pushUnique(sizes, s, 12));
      if (typeof v.color === 'string') pushUnique(colors, v.color, 8);
      else if (Array.isArray(v.color)) v.color.forEach(c => pushUnique(colors, c, 8));
    };
    collectVariant(item);
    if (Array.isArray(item.hasVariant)) item.hasVariant.slice(0, 30).forEach(collectVariant);
    const rawReviews = Array.isArray(item.review) ? item.review : Array.isArray(item.reviews) ? item.reviews : item.review ? [item.review] : [];
    for (const rv of rawReviews.slice(0, 5)) {
      const body = plain(rv?.reviewBody || rv?.description || rv?.text || rv?.name || '').slice(0, 500);
      if (body.length < 4) continue;
      const rvAuthor = plain(typeof rv?.author === 'string' ? rv.author : (rv?.author?.name || '')).slice(0, 80);
      const rvScore = Number(rv?.reviewRating?.ratingValue);
      reviews.push({
        author: rvAuthor || 'Comprador',
        text: body,
        ...(Number.isFinite(rvScore) && rvScore > 0 && rvScore <= 5 ? { rating: Math.round(rvScore * 10) / 10 } : {}),
      });
    }
  }

  // Authoritative <head> price metas (always scoped to the current page, never related cards)
  if (!price) {
    const metaAmt = meta['product:price:amount'] || meta['og:price:amount'] || meta['tiendanube:price'] || meta['price'] || '';
    const inferredCurr = meta['product:price:currency'] || meta['og:price:currency'] || meta['pricecurrency']
      || (meta['twitter:data1']?.match(/\b(ARS|USD|EUR|BRL|GBP|MXN|CLP|COP|UYU)\b/i)?.[1])
      || (meta['tiendanube:price'] && /\.ar\b/i.test(pageUrl || meta['og:url'] || '') ? 'ARS' : '')
      || currency || '';
    if (metaAmt) {
      price = formatProductPrice(metaAmt, inferredCurr);
      currency = inferredCurr || currency;
    } else if (meta['twitter:data1'] && /[$€£R]|ARS|USD|BRL|EUR|\d/.test(meta['twitter:data1']) && /price|precio/i.test(meta['twitter:label1'] || '')) {
      price = formatProductPrice(meta['twitter:data1'], inferredCurr) || plain(meta['twitter:data1']).slice(0, 48);
      currency = inferredCurr || currency;
    }
  }
  if (price) isProduct = true;

  if (isProduct && html) {
    const cleanBody = html.replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    const plainBody = plain(cleanBody);
    // 1. Installments / Cuotas (generic ES/PT/EN)
    const instM = plainBody.match(/(?:hasta\s+)?(\d{1,2})\s*(?:cuotas|pagos|parcelas)\s*(sin\s*inter[eé]s|s\/i|fijas)?(?:\s*de\s*((?:US\$|R\$|\$|€)\s*[\d.,]+))?/i)
      || plainBody.match(/(\d{1,2})\s*x\s*((?:US\$|R\$|\$|€)\s*[\d.,]+)\s*(sin\s*inter[eé]s)?/i);
    if (instM) {
      const n = Number(instM[1]);
      if (n >= 2 && n <= 48) {
        if (/x/i.test(instM[0]) && !/cuotas|pagos|parcelas/i.test(instM[0])) {
          const amt = instM[2] ? ` de ${instM[2].replace(/\s+/g, ' ').trim()}` : '';
          const si = instM[3] ? ' sin interés' : '';
          installments = `${n} cuotas${si}${amt}`;
        } else {
          const si = instM[2] ? (/fijas/i.test(instM[2]) ? ' fijas' : ' sin interés') : '';
          const amt = instM[3] ? ` de ${instM[3].replace(/\s+/g, ' ').trim()}` : '';
          installments = `${n} cuotas${si}${amt}`;
        }
      }
    }
    // 2. Compare-at / original price & discount badge
    const origM = cleanBody.match(/<(?:del|s|span|div|p)\b[^>]*(?:compare[-_]?price|old[-_]?price|price[-_]?before|regular[-_]?price|list[-_]?price|was[-_]?price|price[-_]?compare|tachado)[^>]*>([\s\S]{1,80}?)<\/(?:del|s|span|div|p)>/i)
      || cleanBody.match(/<(?:del|s)\b[^>]*>([\s\S]{1,40}?)<\/(?:del|s)>/i);
    if (origM) {
      const origFmt = formatProductPrice(plain(origM[1]), currency);
      if (origFmt && origFmt !== price) originalPrice = origFmt;
    }
    const discM = plainBody.match(/\b(\d{1,2})\s*%\s*(?:OFF|DCTO|DESC\.?|DE\s+DESCUENTO)\b/i);
    if (discM) {
      const pct = Number(discM[1]);
      if (pct >= 5 && pct <= 90) discount = `${pct}% OFF`;
    }
    // 3. Free shipping signal
    if (!shipping && /\b(?:env[íi]o\s+gratis|free\s+shipping|frete\s+gr[áa]tis|retiro\s+gratis)\b/i.test(plainBody)) {
      shipping = 'Envío gratis';
    }
    // 4. Sizes & Colors from <select> elements
    for (const selM of cleanBody.matchAll(/<select\b([^>]{0,512})>([\s\S]{0,6000}?)<\/select>/gi)) {
      const attrs = selM[1];
      const optsHtml = selM[2];
      const isSizeSel = /\b(?:talle|size|talla|medida|n[úu]mero|calce)\b/i.test(attrs);
      const isColorSel = !isSizeSel && /\b(?:color|colour|tono)\b/i.test(attrs);
      if (!isSizeSel && !isColorSel) continue;
      for (const om of optsHtml.matchAll(/<option\b[^>]*>([\s\S]{1,80}?)<\/option>/gi)) {
        if (isSizeSel) pushUnique(sizes, om[1], 12);
        else pushUnique(colors, om[1], 8);
      }
    }
    // 5. Sizes from button/label/swatch groups (data-option / js-insta-variant / variant-btn)
    if (!sizes.length) {
      for (const grpM of cleanBody.matchAll(/<(?:div|ul|fieldset)\b[^>]*(?:talle|size|talla|variant|variation)[^>]*>([\s\S]{10,4000}?)<\/(?:div|ul|fieldset)>/gi)) {
        const chunk = grpM[1];
        for (const itemM of chunk.matchAll(/<(?:button|a|label|span|li)\b[^>]*(?:data-option|data-value|data-variant|variant|swatch|talle|size)[^>]*>([\s\S]{1,40}?)<\/(?:button|a|label|span|li)>/gi)) {
          const val = plain(itemM[1]);
          if (val && val.length <= 16 && /^(?:xx?s|xs|s|m|l|xl|xx?l|3xl|4xl|[úu]nico|\d{1,2}(?:[.,5]|\/\d{1,2}|-\d{1,2})?|\d{2}\s*cm)$/i.test(val)) {
            pushUnique(sizes, val, 12);
          }
        }
        if (sizes.length >= 2) break;
      }
    }
    // 6. Embedded store variant JSON (Tiendanube LS.variants / Shopify variants)
    if (!sizes.length) {
      const varJsonM = html.match(/(?:LS\.variants|variants)\s*[:=]\s*(\[[\s\S]{10,16000}?\])\s*[;,]/);
      if (varJsonM) {
        try {
          const arr = JSON.parse(varJsonM[1]);
          if (Array.isArray(arr)) {
            for (const v of arr.slice(0, 30)) {
              const cand = v?.option0 ?? v?.option1 ?? v?.size ?? v?.talle;
              if (typeof cand === 'string' && cand.length <= 20) {
                if (/^(?:xx?s|xs|s|m|l|xl|xx?l|3xl|4xl|[úu]nico|\d{1,2}(?:[.,5]|\/\d{1,2}|-\d{1,2})?)$/i.test(cand.trim())) {
                  pushUnique(sizes, cand, 12);
                }
              }
            }
          }
        } catch {}
      }
    }
  }

  return {
    isProduct, title, description, price, originalPrice, discount, brand, availability,
    installments, shipping, rating, sizes, colors, reviews, images,
  };
}

function rankIconCandidates(html) {
  const scored = [];
  for (const tag of html.match(/<link\b[^>]{0,4096}>/gi) || []) {
    const a = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      a[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
    }
    const rel = (a.rel || '').toLowerCase();
    if (!/(?:^|\s)(?:icon|shortcut|apple-touch-icon|apple-touch-icon-precomposed)(?:\s|$)/i.test(rel) || !a.href) continue;
    const href = plain(a.href);
    if (!href || /\.svg(?:\?|$)/i.test(href)) continue;
    let score = 0;
    if (rel.includes('apple-touch-icon')) score += 220;
    const sizeMatches = [...String(a.sizes || '').matchAll(/(\d{2,4})x(\d{2,4})/gi)].map(sm => Math.max(Number(sm[1]), Number(sm[2])));
    const maxSize = sizeMatches.length ? Math.max(...sizeMatches) : 0;
    score += Math.min(maxSize, 256);
    if (/\.(?:png|webp)(?:\?|$)/i.test(href)) score += 45;
    else if (/\.jpe?g(?:\?|$)/i.test(href)) score += 30;
    scored.push({ href, score });
  }
  scored.sort((x, y) => y.score - x.score);
  return [...new Set(scored.map(s => s.href))];
}

const NOISE_IMG_URL_RE = /(?:\/(?:profile_images|avatars?|icons?|logos?|sprites?|banners?|ads?|thumbs?|thumbnails?)\/|(?:^|[_/-])(?:logo|favicon|avatar|profile_pic|sprite|badge|emoji|spinner|loader|pixel|spacer|blank|placeholder|thumb(?:nail)?)(?:[_.-]|$)|\.(?:svg|ico)(?:\?|$))/i;
const NOISE_IMG_CLASS_RE = /\b(?:logo|icon|avatar|thumbnail|img-thumbnail|thumb|badge|emoji|spinner|loader|ad|banner|related)\b/i;

function extractBodyContentImages(html, pageUrl = '') {
  if (!html || typeof html !== 'string') return [];
  const cleaned = html
    .replace(/<(script|style|noscript|template|svg|nav|footer|aside|header)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const found = [];
  const seen = new Set();
  for (const tag of cleaned.match(/<img\b[^>]{0,2048}>/gi) || []) {
    const attrs = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
    }
    const cls = `${attrs.class || ''} ${attrs.id || ''}`;
    if (NOISE_IMG_CLASS_RE.test(cls)) continue;
    const w = Number.parseInt(attrs.width || '', 10);
    const h = Number.parseInt(attrs.height || '', 10);
    if ((Number.isFinite(w) && w > 0 && w < 220) || (Number.isFinite(h) && h > 0 && h < 220)) continue;

    let rawSrc = attrs['data-original'] || attrs['data-lazy-src'] || attrs['data-src'] || attrs.src || '';
    if ((!rawSrc || rawSrc.startsWith('data:')) && attrs.srcset) {
      const candidates = String(attrs.srcset).split(',').map(s => s.trim().split(/\s+/)[0]).filter(Boolean);
      rawSrc = candidates[candidates.length - 1] || '';
    }
    rawSrc = plain(rawSrc);
    if (!rawSrc || rawSrc.startsWith('data:') || NOISE_IMG_URL_RE.test(rawSrc)) continue;

    let resolved = rawSrc;
    if (pageUrl) {
      try { resolved = new URL(rawSrc, pageUrl).href; } catch { continue; }
    }
    if (!/^https?:\/\//i.test(resolved)) continue;
    const key = resolved.replace(/^https?:\/\//i, '');
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(resolved);
    if (found.length >= 8) break;
  }
  return found;
}

const isTemplateUrl = s => !s || /(?:\{\{|\}\}|\$\{|<%|%>|%7b|%7d)/i.test(s);

export function extractHeatmapFromHtml(html) {
  if (!html || typeof html !== 'string') return [];
  const normalizeHeatmap = (arr) => {
    const nums = arr.map(Number).filter(n => Number.isFinite(n) && n >= 0);
    if (nums.length < 6) return [];
    const max = Math.max(...nums);
    if (max <= 0) return [];
    const scaled = nums.map(n => Math.round((n / max) * 1000) / 1000);
    if (scaled.length <= 64) return scaled;
    const out = [];
    const step = scaled.length / 64;
    for (let i = 0; i < 64; i++) {
      const slice = scaled.slice(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)));
      out.push(Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 1000) / 1000);
    }
    return out;
  };
  const ytIntensityMatches = [...html.matchAll(/"intensityScoreNormalized"\s*:\s*([0-9.]+)/g)].map(m => Number(m[1]));
  if (ytIntensityMatches.length >= 6) return normalizeHeatmap(ytIntensityMatches);

  const markerObjMatches = [...html.matchAll(/"(?:heat|hotspot|peak|marker|replayed)[^"]{0,32}"\s*:\s*\[\s*\{[\s\S]{0,16000}\}\s*\]/gi)];
  for (const blk of markerObjMatches) {
    const scores = [...blk[0].matchAll(/"(?:score|weight|value|heat|intensity)"\s*:\s*([0-9.]+)/gi)].map(m => Number(m[1]));
    if (scores.length >= 6) return normalizeHeatmap(scores);
  }

  const hmArrM = html.match(/"(?:heatmap|mostReplayed|hotspots|heatMap|timelineHeatmap)"\s*:\s*\[([0-9.,\s]{12,6000})\]/i);
  if (hmArrM) return normalizeHeatmap(hmArrM[1].split(',').map(s => Number(s.trim())));
  return [];
}

function guessSubLangFromUrl(rawUrl) {
  const m = String(rawUrl || '').match(/(?:[._/-])(es|en|pt|fr|de|it|ja|ko|zh)(?:-[a-z0-9]+)?(?:\.vtt|[/?#]|$)/i);
  return m ? m[1].toLowerCase() : 'es';
}

export function extractSubtitlesFromHtml(html) {
  if (!html || typeof html !== 'string') return [];
  const videoSubtitles = [];
  const seenSubUrls = new Set();
  const pushSub = (rawSrc, lang, label) => {
    if (!rawSrc || isTemplateUrl(rawSrc) || seenSubUrls.has(rawSrc)) return;
    seenSubUrls.add(rawSrc);
    const cleanLang = String(lang || guessSubLangFromUrl(rawSrc) || 'es').slice(0, 12);
    const cleanLabel = String(label || cleanLang.toUpperCase()).slice(0, 32);
    videoSubtitles.push({ label: cleanLabel, lang: cleanLang, src: rawSrc });
  };

  for (const tTag of (html.match(/<track\b[^>]{0,1024}>/gi) || [])) {
    const kindM = tTag.match(/\bkind\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const kindVal = (kindM ? (kindM[1] || kindM[2] || kindM[3]) : 'subtitles').toLowerCase();
    if (kindVal !== 'subtitles' && kindVal !== 'captions') continue;
    const srcM = tTag.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const rawSrc = srcM ? plain(srcM[1] || srcM[2] || srcM[3]) : '';
    const langM = tTag.match(/\bsrclang\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const lblM = tTag.match(/\blabel\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const lang = langM ? plain(langM[1] || langM[2] || langM[3]) : '';
    const label = lblM ? plain(lblM[1] || lblM[2] || lblM[3]) : '';
    pushSub(rawSrc, lang, label);
    if (videoSubtitles.length >= 8) return videoSubtitles;
  }

  // Extract JSON/player subtitle configs pointing to .vtt files (Video.js, JWPlayer, HLS/dash sidecars)
  for (const objM of html.matchAll(/\{[^{}]{0,260}"(?:src|file|url)"\s*:\s*"((?:https?:\\?\/\\?\/|\/)(?:[^"\\]|\\\/)+\.vtt(?:\?(?:[^"\\]|\\\/)*)?)"[^{}]{0,260}\}/gi)) {
    const blk = objM[0];
    const kindM = blk.match(/"kind"\s*:\s*"([^"]+)"/i);
    if (kindM && !/^(?:subtitles|captions)$/i.test(kindM[1])) continue;
    const rawSrc = plain(objM[1].replace(/\\\//g, '/'));
    const langM = blk.match(/"(?:srclang|lang|language)"\s*:\s*"([^"]+)"/i);
    const lblM = blk.match(/"label"\s*:\s*"([^"]+)"/i);
    pushSub(rawSrc, langM ? plain(langM[1]) : '', lblM ? plain(lblM[1]) : '');
    if (videoSubtitles.length >= 8) return videoSubtitles;
  }

  for (const vttM of html.matchAll(/(https?:(?:\\\/|\/){2}(?:[^\s"'<>\\]|\\\/)+\.vtt(?:\?(?:[^\s"'<>\\]|\\\/)*)?)/gi)) {
    const rawSrc = plain(vttM[1].replace(/\\\//g, '/'));
    const lang = guessSubLangFromUrl(rawSrc);
    pushSub(rawSrc, lang, lang.toUpperCase());
    if (videoSubtitles.length >= 8) break;
  }
  return videoSubtitles;
}

function metadata(html, pageUrl = '') {
  const meta={}, images=[];for(const tag of html.match(/<meta\b[^>]{0,4096}>/gi)||[]){const a={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))a[m[1].toLowerCase()]=m[2]??m[3]??m[4];const k=(a.property||a.name||'').toLowerCase();if(a.content&&!meta[k])meta[k]=plain(a.content);if(['og:image:secure_url','og:image','og:image:url','twitter:image','twitter:image:src'].includes(k)&&a.content)images.push(plain(a.content));}
  const icons = rankIconCandidates(html);
  const product = extractProductData(html, meta, pageUrl);
  const bodyImages = product.images.length > 1 ? [] : extractBodyContentImages(html, pageUrl);
  const pageTitle = plain(html.match(/<title[^>]*>([\s\S]{0,4096}?)<\/title>/i)?.[1]);
  let title = (meta['og:title'] || meta['twitter:title'] || product.title || pageTitle || '').slice(0, 180);
  if ((!title || title.toLowerCase() === 'mira este chat' || title.toLowerCase().startsWith('shared chat')) && pageTitle) {
    title = pageTitle.slice(0, 180);
  }
  // Canonical og:image FIRST, then matched main product gallery or generic HTML body images
  const seenImgKey = new Set();
  const uniqueImages = [];
  const imageDedupKey = urlStr => {
    try {
      const parsed = new URL(urlStr, pageUrl || undefined);
      const base = (parsed.hostname.replace(/^www\./, '') + parsed.pathname).toLowerCase();
      return /\.(?:jpe?g|png|webp|gif|avif)$/i.test(parsed.pathname) ? base : (base + parsed.search.toLowerCase());
    } catch {
      return String(urlStr || '').replace(/^https?:\/\//i, '').toLowerCase();
    }
  };
  for (const rawImg of [meta['og:image:secure_url'], ...images, ...product.images, ...bodyImages, meta['twitter:image']]) {
    if (!rawImg || /\/profile_images\//i.test(rawImg) || /profile_pic|avatar/i.test(rawImg)) continue;
    let resolved = rawImg;
    if (pageUrl && !/^https?:\/\//i.test(resolved)) {
      try { resolved = new URL(resolved, pageUrl).href; } catch {}
    }
    const normalized = resolved.replace(/^http:\/\/(?=acdn|cdn|http2\.mlstatic)/i, 'https://');
    const dedupKey = imageDedupKey(normalized);
    if (seenImgKey.has(dedupKey)) continue;
    seenImgKey.add(dedupKey);
    uniqueImages.push(normalized);
  }
  const siteName = meta['og:site_name'] || meta['twitter:site'] || '';
  const rawDesc = meta['og:description'] || product.description || meta.description || meta['twitter:description'] || '';
  let directVideo = meta['og:video:secure_url'] || meta['og:video:url'] || meta['og:video'] || meta['twitter:player:stream'] || '';
  if (isTemplateUrl(directVideo)) directVideo = '';
  let directVideoType = directVideo ? (meta['og:video:type'] || '') : '';
  let embedUrl = '';
  const pushEmbed = rawE => {
    if (embedUrl || !rawE || typeof rawE !== 'string' || isTemplateUrl(rawE)) return;
    try {
      const eu = new URL(plain(rawE), pageUrl || undefined);
      if (eu.protocol === 'https:' && !eu.username && !eu.password) embedUrl = eu.href;
    } catch {}
  };
  if (meta['twitter:player']) pushEmbed(meta['twitter:player']);
  if (directVideo && (/text\/html/i.test(directVideoType) || /\/embed\b/i.test(directVideo))) pushEmbed(directVideo);
  for (const ldM of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try {
      const parsedLd = JSON.parse(ldM[1]);
      const nodes = Array.isArray(parsedLd) ? parsedLd : [parsedLd, ...(Array.isArray(parsedLd?.['@graph']) ? parsedLd['@graph'] : [])];
      for (const n of nodes) {
        if (typeof n?.embedUrl === 'string') pushEmbed(n.embedUrl);
        if (typeof n?.video?.embedUrl === 'string') pushEmbed(n.video.embedUrl);
      }
    } catch {}
  }
  if (!embedUrl) {
    const cleanIframeHtml = html.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    const iframeNoiseRe = /(?:doubleclick|googlesyndication|googleads|adservice|adserver|facebook\.com\/plugins|platform\.twitter|disqus|comment|chat|captcha|recaptcha|hcaptcha|turnstile|googletagmanager|analytics|pixel|tracker|widget)/i;
    const scanIframes = sourceHtml => {
      for (const iTag of (sourceHtml.match(/<iframe\b[^>]{0,2048}>/gi) || [])) {
        const srcM = iTag.match(/\b(?:src|data-src|data-lazy-src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
        const rawSrc = srcM ? plain(srcM[1] || srcM[2] || srcM[3]).replace(/\\\//g, '/') : '';
        if (!rawSrc || isTemplateUrl(rawSrc) || iframeNoiseRe.test(rawSrc) || iframeNoiseRe.test(iTag)) continue;
        const hasPlayerSignal = /\b(?:allowfullscreen|player|embed|video|stream|watch|frame|episode|media)\b/i.test(iTag)
          || /(?:\/embed\/|\/player\/|\/video\/|\/e\/|\/v\/|player\.|embed\.)/i.test(rawSrc);
        if (!hasPlayerSignal) continue;
        pushEmbed(rawSrc);
        if (embedUrl) return;
      }
    };
    scanIframes(cleanIframeHtml);
    if (!embedUrl) scanIframes(html);
    if (!embedUrl) {
      const jsEmbedM = html.match(/(?:embedUrl|embed_url|iframe_url|player_url)\s*[:=]\s*["'](https?:(?:\\\/|\/){2}[^"'<>\s]+)["']/i);
      if (jsEmbedM?.[1]) pushEmbed(plain(jsEmbedM[1]).replace(/\\\//g, '/'));
    }
  }
  if (!directVideo || (!directVideoType.startsWith('video/') && !/\.(?:mp4|webm|m4v|ogv)(?:\?|$)/i.test(directVideo))) {
    // Prefer authoritative JSON-LD VideoObject.contentUrl & explicit <video>/<source> tags
    const isHoverNoiseVideo = s => /(?:^|[\/._-])(?:preview|thumb(?:nail)?|sprite|teaser|shorts?|ad)(?:[\/._-]|$)/i.test(s);
    const explicitHits = [];
    const scrapedHits = [];
    for (const ldM of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
      try {
        const parsedLd = JSON.parse(ldM[1]);
        const nodes = Array.isArray(parsedLd) ? parsedLd : [parsedLd, ...(Array.isArray(parsedLd?.['@graph']) ? parsedLd['@graph'] : [])];
        for (const n of nodes) {
          for (const cand of [n?.contentUrl, n?.video?.contentUrl]) {
            if (typeof cand === 'string' && !isTemplateUrl(cand) && /\.(?:mp4|webm|m4v|ogv)(?:\?|$)/i.test(cand)) {
              explicitHits.push(plain(cand));
            }
          }
        }
      } catch {}
    }
    const cleanVideoHtml = html.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    for (const vTag of (cleanVideoHtml.match(/<(?:video|source)\b[^>]{0,2048}>/gi) || [])) {
      const srcM = vTag.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
      const rawSrc = srcM ? plain(srcM[1] || srcM[2] || srcM[3]) : '';
      if (rawSrc && !isTemplateUrl(rawSrc) && /\.(?:mp4|webm|m4v|ogv)(?:\?|$)/i.test(rawSrc)) explicitHits.push(rawSrc);
      const posterM = vTag.match(/\bposter\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
      const rawPoster = posterM ? plain(posterM[1] || posterM[2] || posterM[3]) : '';
      if (rawPoster && !isTemplateUrl(rawPoster) && !uniqueImages.length) uniqueImages.push(rawPoster);
    }
    if (!explicitHits.length) {
      // Generic HTML5 player config assignments (setVideoUrlHigh, video_url, mp4/webm/m3u8 sources)
      const jsPlayerRe = /(?:setVideoUrlHigh|setVideoUrlLow|setVideoHLS|video_url|videoUrl|mp4Url|streamUrl|file)\s*(?:\(|[:=])\s*["'](https?:(?:\\\/|\/){2}[^"'<>\s]+\.(?:mp4|webm|m4v|m3u8)(?:\?[^"'<>\s]*)?)["']/gi;
      for (const jm of html.matchAll(jsPlayerRe)) {
        const cand = plain(jm[1]).replace(/\\\//g, '/');
        if (!isTemplateUrl(cand) && !isHoverNoiseVideo(cand)) explicitHits.push(cand);
        if (explicitHits.length >= 4) break;
      }
    }
    if (!explicitHits.length) {
      for (const m of html.matchAll(/https?:(?:\\\/|\/){2}[^\s"'<>\\]+\.(?:mp4|webm|m4v)(?:\?[^\s"'<>\\]*)?/gi)) {
        const cand = plain(m[0]).replace(/\\\//g, '/');
        if (!isTemplateUrl(cand) && !isHoverNoiseVideo(cand)) scrapedHits.push(cand);
        if (scrapedHits.length >= 6) break;
      }
    }
    const picked = explicitHits.find(v => !isHoverNoiseVideo(v) && !/\.m3u8(?:\?|$)/i.test(v))
      || explicitHits.find(v => !isHoverNoiseVideo(v))
      || explicitHits[0]
      || scrapedHits[0]
      || '';
    if (picked) {
      directVideo = picked;
      directVideoType = /\.m3u8(?:\?|$)/i.test(picked)
        ? 'application/vnd.apple.mpegurl'
        : (/\.webm(?:\?|$)/i.test(picked) ? 'video/webm' : 'video/mp4');
    }
  }
  // Extract real video qualities, subtitles (<track> / .vtt), and heatmap intensity curves when present in source HTML
  const videoQualities = [];
  const seenQualityUrls = new Set();
  const seenQualityLabels = new Set();
  const detectQualityLabel = (u, hint = '') => {
    const srcHint = `${hint} ${u}`;
    const pM = srcHint.match(/\b(2160|1440|1080|720|540|480|360|240)p\b/i);
    if (pM) return `${pM[1]}p`;
    const dimM = srcHint.match(/(?:\/|_|-)(\d{3,4})x(\d{3,4})(?:\/|_|-|\.)/i);
    if (dimM) {
      const h = Math.min(Number(dimM[1]), Number(dimM[2]));
      if (h >= 240 && h <= 2160) return `${h}p`;
    }
    if (/\b4k\b/i.test(srcHint)) return '2160p';
    return '';
  };
  const pushQuality = (rawUrl, hint = '') => {
    if (!rawUrl || isTemplateUrl(rawUrl) || seenQualityUrls.has(rawUrl)) return;
    if (!/\.(?:mp4|webm|m4v)(?:\?|$)/i.test(rawUrl)) return;
    if (/(?:^|[\/._-])(?:preview|thumb(?:nail)?|sprite|teaser|ad)(?:[\/._-]|$)/i.test(rawUrl)) return;
    const label = detectQualityLabel(rawUrl, hint);
    if (!label || seenQualityLabels.has(label)) return;
    seenQualityUrls.add(rawUrl);
    seenQualityLabels.add(label);
    videoQualities.push({ label, src: rawUrl, _rank: parseInt(label, 10) || 0 });
  };
  for (const sTag of (html.match(/<source\b[^>]{0,1024}>/gi) || [])) {
    const srcM = sTag.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const lblM = sTag.match(/\b(?:label|title|size|data-res|data-quality)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (srcM) pushQuality(plain(srcM[1] || srcM[2] || srcM[3]), lblM ? plain(lblM[1] || lblM[2] || lblM[3]) : '');
  }
  if (videoQualities.length < 2) {
    let scanned = 0;
    for (const m of html.matchAll(/https?:(?:\\\/|\/){2}[^\s"'<>\\]+\.(?:mp4|webm|m4v)(?:\?[^\s"'<>\\]*)?/gi)) {
      pushQuality(plain(m[0]).replace(/\\\//g, '/'));
      if (++scanned >= 24 || videoQualities.length >= 6) break;
    }
  }
  videoQualities.sort((a, b) => b._rank - a._rank);
  const cleanQualities = videoQualities.length >= 2 ? videoQualities.map(({ label, src }) => ({ label, src })) : [];
  const videoSubtitles = extractSubtitlesFromHtml(html);
  const videoHeatmap = extractHeatmapFromHtml(html);
  return {
    icons,
    site: siteName,
    title,
    description: (product.isProduct ? cleanProductDescription(rawDesc) : rawDesc).slice(0, 12000),
    images: uniqueImages,
    video: directVideo,
    videoType: directVideoType,
    embedUrl,
    ...(cleanQualities.length ? { videoQualities: cleanQualities } : {}),
    ...(videoSubtitles.length ? { videoSubtitles } : {}),
    ...(videoHeatmap.length ? { videoHeatmap } : {}),
    publishedDate: meta['article:published_time'] || meta['og:published_time'] || meta['date'] || meta['dc.date.issued'] || null,
    isProduct: product.isProduct,
    price: product.price || '',
    originalPrice: product.originalPrice || '',
    discount: product.discount || '',
    brand: product.brand || '',
    availability: product.availability || '',
    installments: product.installments || '',
    shipping: product.shipping || '',
    rating: product.rating || null,
    sizes: product.sizes || [],
    colors: product.colors || [],
    reviews: product.reviews || [],
  };
}
function extractHtmlComments(html, limit = 5) {
  if (!html || typeof html !== 'string') return [];
  const stripped = html.replace(/<(script|style|noscript|form|template|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const results = [];
  const seen = new Set();
  const blockRe = /<(?:div|li|article|section)\b[^>]*(?:(?:class|id)\s*=\s*["'][^"']*\b(?:comment(?:[-_]?(?:item|body|text|content|msg|message|box|entry|card))?|comentario|user[-_]?comment|(?:product[-_]?|customer[-_]?|user[-_]?|ui[-_]?|pdp[-_]?)?review(?:[-_]?(?:item|card|body|content|box))?|rese[ñn]a|opini[óo]n(?:[-_]?(?:item|card))?|question[-_]?(?:item|card)|pregunta[-_]?(?:item|card))\b[^"']*["']|itemprop\s*=\s*["'](?:comment|review)["']|data-(?:comment|review)(?:-id)?=)[^>]*>([\s\S]{10,2400}?)<\/(?:div|li|article|section)>/gi;
  for (const m of stripped.matchAll(blockRe)) {
    const inner = m[1];
    if (/<(?:div|li|article)\b[^>]*(?:comment[-_]?list|comments[-_]?wrapper|comments[-_]?section|review[-_]?list|reviews[-_]?wrapper)/i.test(inner)) continue;
    const authorMatch = inner.match(/<(?:span|a|strong|b|h[3-6]|div)\b[^>]*(?:author|user|name|nick|byline|reviewer)[^>]*>([\s\S]{1,120}?)<\/(?:span|a|strong|b|h[3-6]|div)>/i);
    const author = authorMatch ? plain(authorMatch[1]).slice(0, 80) : '';
    const bodyInner = authorMatch ? inner.replace(authorMatch[0], ' ') : inner;
    const textMatch = bodyInner.match(/<(?:p|div|span)\b[^>]*(?:text|body|content|msg|message|desc|review[-_]?body|opinion)[^>]*>([\s\S]{4,1200}?)<\/(?:p|div|span)>/i)
      || bodyInner.match(/<p\b[^>]*>([\s\S]{4,1200}?)<\/p>/i);
    let text = textMatch ? plain(textMatch[1]) : plain(bodyInner);
    text = text.replace(/\s+/g, ' ').trim().slice(0, 500);
    if (text.length < 4 || /^(?:responder|reply|like|me gusta|iniciar sesión|sign in|login|cargar más|load more|escrib[íi] un comentario|add a comment|escrib[íi] una rese[ñn]a|write a review|calificaciones|opiniones del producto)/i.test(text)) continue;
    const key = text.toLowerCase().slice(0, 100);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ author: author || 'Comentario', text });
    if (results.length >= limit) break;
  }
  return results;
}

const RELATED_EXCLUDE_PATH_RE = /\/(?:shorts?|reels?|stories|clips?|live|cams?|ads?|promo|sponsor|out|click|go|redirect|login|signin|signup|register|account|privacy|terms|contact|about|tags?|categor(?:y|ies)|search|page\/\d+|users?|profiles?|channels?|models?)\b/i;
const RELATED_NOISE_CONTAINER_RE = /<(?:section|div|aside|ul)\b[^>]*(?:class|id)\s*=\s*["'][^"']*\b(?:shorts?|reels?|stories|promo|sponsor|banner|ad[-_]|advert|sidebar[-_]?ad|live[-_]?cam)\b[^"']*["'][^>]*>[\s\S]{0,20000}?<\/(?:section|div|aside|ul)>/gi;

function extractRelatedVideos(html, pageUrl = '', limit = 5) {
  if (!html || typeof html !== 'string' || !pageUrl) return [];
  let base;
  try { base = new URL(pageUrl); } catch { return []; }
  const currentKey = (base.origin + base.pathname + base.search).replace(/\/+$/, '').toLowerCase();
  const baseFirstSeg = base.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '';
  const baseQueryKeys = [...base.searchParams.keys()].map(k => k.toLowerCase());
  const cleaned = html
    .replace(/<(script|style|noscript|nav|header|footer|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');

  const collectFrom = (chunk, seen, baseScore = 0) => {
    const found = [];
    const cardRe = /<a\b([^>]{0,1024})>([\s\S]{0,1800}?)<\/a>/gi;
    for (const m of chunk.matchAll(cardRe)) {
      const attrsStr = m[1];
      const inner = m[2];
      if (!/<img\b/i.test(inner)) continue;
      if (/\b(?:shorts?|reels?|stories|promo|sponsor|banner|advert)\b/i.test(attrsStr)) continue;
      const hrefM = attrsStr.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
      const rawHref = hrefM ? plain(hrefM[1] || hrefM[2] || hrefM[3]) : '';
      if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
      let absUrl;
      let ru;
      try {
        ru = new URL(rawHref, base);
        if (ru.protocol !== 'https:' && ru.protocol !== 'http:') continue;
        if (ru.hostname.replace(/^www\./, '') !== base.hostname.replace(/^www\./, '')) continue;
        if (RELATED_EXCLUDE_PATH_RE.test(ru.pathname)) continue;
        absUrl = ru.toString();
      } catch { continue; }
      const normUrl = absUrl.replace(/\/+$/, '').toLowerCase();
      if (seen.has(normUrl)) continue;

      const imgM = inner.match(/<img\b([^>]{0,1024})>/i);
      if (!imgM) continue;
      const imgAttrs = {};
      for (const am of imgM[1].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        imgAttrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4];
      }
      const firstFromSrcset = (val) => {
        const s = plain(val || '').trim();
        if (!s) return '';
        return s.split(/\s+(?:\d+(?:\.\d+)?[wx])(?:\s*,\s*|$)/i)[0].trim().split(/\s+/)[0] || '';
      };
      const rawSrcset = firstFromSrcset(imgAttrs['data-srcset'] || imgAttrs.srcset || '');
      let picSrcset = '';
      if (!rawSrcset && /<source\b/i.test(inner)) {
        const sM = inner.match(/<source\b[^>]*\b(?:data-srcset|srcset)\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
        if (sM) picSrcset = firstFromSrcset(sM[1] || sM[2]);
      }
      const pickReal = (...vals) => vals.find(v => v && !v.startsWith('data:') && !/(?:blank|spacer|placeholder|transparent|1x1)\.(?:gif|png|jpg)/i.test(v)) || '';
      const rawThumb = pickReal(
        plain(imgAttrs['data-original'] || ''),
        plain(imgAttrs['data-lazy-src'] || ''),
        plain(imgAttrs['data-src'] || ''),
        plain(imgAttrs['data-thumb'] || ''),
        plain(imgAttrs['data-poster'] || ''),
        plain(imgAttrs['data-bg'] || ''),
        plain(imgAttrs.src || ''),
        rawSrcset,
        picSrcset,
      );
      if (!rawThumb || rawThumb.startsWith('data:') || /\.(?:svg|ico)(?:\?|$)/i.test(rawThumb) || /(?:logo|avatar|icon|sprite|badge|banner|pixel|shorts?|stories)/i.test(rawThumb)) continue;
      let thumbUrl = '';
      try { thumbUrl = new URL(rawThumb, base).toString(); } catch { continue; }

      const titleAttr = attrsStr.match(/\btitle\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
      let title = plain(titleAttr?.[1] || titleAttr?.[2] || imgAttrs.alt || imgAttrs.title || inner).slice(0, 120);
      if (!title || title.length < 3) {
        // Fallback 1: look for a sibling <a href="sameHref">Text</a> right after the thumbnail link
        const tailIdx = (m.index || 0) + m[0].length;
        const nearAfter = chunk.slice(tailIdx, tailIdx + 600);
        for (const sm of nearAfter.matchAll(/<a\b([^>]{0,512})>([\s\S]{1,240}?)<\/a>/gi)) {
          const sHrefM = sm[1].match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
          const sRaw = sHrefM ? plain(sHrefM[1] || sHrefM[2] || sHrefM[3]) : '';
          if (sRaw === rawHref) {
            const sTxt = plain(sm[2]).slice(0, 120);
            if (sTxt.length >= 3) { title = sTxt; break; }
          }
        }
      }
      if (!title || title.length < 3) {
        // Fallback 2: humanize the last readable URL path segment (zero hardcoded domains)
        const lastSeg = ru.pathname.split('/').filter(Boolean).pop() || '';
        const humanized = decodeURIComponent(lastSeg).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_+]+/g, ' ').trim();
        if (humanized.length >= 3 && !/^\d+$/.test(humanized)) {
          title = humanized.charAt(0).toUpperCase() + humanized.slice(1, 110);
        }
      }
      if (!title || title.length < 3) continue;

      let score = baseScore;
      const seg = ru.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '';
      if (baseFirstSeg && seg === baseFirstSeg) score += 50;
      else if (baseQueryKeys.length && [...ru.searchParams.keys()].some(k => baseQueryKeys.includes(k.toLowerCase()))) score += 45;
      if (/(?:duration|time|video|thumb|views|\d{1,2}:\d{2})/i.test(inner)) score += 20;

      seen.add(normUrl);
      found.push({ title, url: absUrl, thumb: thumbUrl, score, idx: found.length });
    }
    return found;
  };

  const seen = new Set([currentKey]);
  const targeted = [];
  const relSectionRe = /<(?:section|div|aside|ul)\b[^>]*(?:class|id)\s*=\s*["'][^"']*\b(?:related|recommend(?:ed|ations)?|similar|more[-_]?videos?|more[-_]?from|other[-_]?videos?|up[-_]?next|watch[-_]?next|next[-_]?ep|suggest(?:ed|ions)?|also[-_]?watch|playlist|episodes?|chapters?|gallery|albums?|tracks?)\b[^"']*["'][^>]*>([\s\S]{40,80000}?)(?:<\/(?:section|aside)>|$)/gi;
  for (const sm of cleaned.matchAll(relSectionRe)) {
    targeted.push(...collectFrom(sm[1], seen, 100));
    if (targeted.length >= limit * 2) break;
  }
  const combined = [...targeted];
  if (combined.length < limit) {
    combined.push(...collectFrom(cleaned, seen, 0));
  }
  combined.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));
  return combined.slice(0, limit).map(({ title, url, thumb }) => ({ title, url, thumb }));
}

function readerContent(html, pageUrl = '') {
  let result = null;
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try {
      const data = JSON.parse(match[1]);
      const entries = Array.isArray(data) ? data : [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])];
      for (const item of entries) {
        const rawType = Array.isArray(item?.['@type']) ? item['@type'].join(' ') : String(item?.['@type'] || '');
        if (/\bProduct\b/i.test(rawType)) continue;
        const post = item?.articleBody || item?.text || item?.video?.description;
        const rawComments = item?.comment;
        const comments = (Array.isArray(rawComments) ? rawComments : rawComments ? [rawComments] : [])
          .slice(0, 16).flatMap(comment => {
            const text = comment?.text || comment?.description;
            if (typeof text !== 'string' || !text.trim()) return [];
            const author = comment.author?.name;
            return [{ author: typeof author === 'string' ? plain(author).slice(0, 120) : '', text: plain(text).slice(0, 1200) }];
          });
        const rawImages = item?.image;
        const images = (Array.isArray(rawImages) ? rawImages : rawImages ? [rawImages] : [])
          .slice(0, 12).map(image => typeof image === 'string' ? image : image?.contentUrl || image?.url)
          .filter(value => typeof value === 'string');
        const paragraphs = typeof post === 'string'
          ? post.slice(0, 12000).split(/\n+/).map(plain).filter(Boolean).slice(0, 30) : [];
        if (!paragraphs.length && !comments.length && !images.length && !item?.video?.contentUrl) continue;
        const author = item.author?.name || item.author?.[0]?.name;
        result = { author: typeof author === 'string' ? plain(author).slice(0, 120) : '', paragraphs, comments, images, video: item?.video?.contentUrl };
        break;
      }
      if (result) break;
    } catch {}
  }
  if (!result) {
    const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article\s*>/i)?.[1];
    if (article) {
      const body = article.replace(/<(script|style|nav|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
      const paragraphs = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)]
        .map(match => plain(match[1]).slice(0, 1600)).filter(Boolean).slice(0, 24);
      if (paragraphs.length) result = { paragraphs };
    }
  }
  const htmlComments = (!result?.comments?.length) ? extractHtmlComments(html, 5) : [];
  const related = extractRelatedVideos(html, pageUrl, 10);
  if (!result && !htmlComments.length && !related.length) return null;
  return {
    ...(result || {}),
    ...(htmlComments.length ? { comments: htmlComments } : {}),
    ...(related.length ? { related } : {}),
  };
}
function publicInstagramData(html, url) {
  const page = new URL(url);
  const shortcode = ['instagram.com', 'www.instagram.com'].includes(page.hostname)
    && page.pathname.match(/^\/(?:p|reels?)\/([\w-]+)\/?$/)?.[1];
  if (!shortcode) return null;
  for (const script of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    let root;
    try { root = JSON.parse(script[1]); } catch { continue; }
    const nodes = [root];
    for (let i = 0; i < nodes.length && i < 5000; i++) {
      const node = nodes[i];
      if (!node || typeof node !== 'object') continue;
      if (node.shortcode !== shortcode && node.code !== shortcode) {
        for (const value of Object.values(node)) if (value && typeof value === 'object') nodes.push(value);
        continue;
      }
      const caption = node.caption?.text || node.edge_media_to_caption?.edges?.[0]?.node?.text;
      const children = node.carousel_media || node.edge_sidecar_to_children?.edges?.map(edge => edge.node);
      const media = (Array.isArray(children) ? children : [node]).slice(0, 24).flatMap(item => {
        const image = item?.display_url || item?.image_versions2?.candidates?.[0]?.url;
        const video = item?.video_url || item?.video_versions?.[0]?.url;
        return typeof image === 'string' || typeof video === 'string' ? [{ image, video }] : [];
      });
      const images = media.map(item => item.image).filter(value => typeof value === 'string');
      const rawComments = node.edge_media_to_parent_comment?.edges?.map(edge => edge.node)
        || node.edge_media_to_comment?.edges?.map(edge => edge.node) || node.comments;
      const comments = (Array.isArray(rawComments) ? rawComments : []).slice(0, 16).flatMap(comment => {
        if (typeof comment?.text !== 'string' || !comment.text.trim()) return [];
        return [{ author: plain(comment.owner?.username || comment.user?.username).slice(0, 120), text: plain(comment.text).slice(0, 1200) }];
      });
      const video = node.video_url || node.video_versions?.[0]?.url;
      if (typeof caption !== 'string' && !images.length && !comments.length && typeof video !== 'string') continue;
      return {
        author: plain(node.owner?.username || node.user?.username).slice(0, 120),
        paragraphs: typeof caption === 'string' ? caption.slice(0, 12000).split(/\n+/).map(plain).filter(Boolean).slice(0, 30) : [],
        images, comments, video, media,
      };
    }
  }
  return null;
}
async function publicXPost(url, fetcher = download) {
  const parsed = permitted(url);
  const post = parsed.pathname.match(/^(\/(?:[\w]+|i\/web)\/status\/\d+)(?:\/(?:photo|video)\/\d+)?\/?$/);
  if (!post || !['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'].includes(parsed.hostname)) return null;

  const endpoint = new URL('https://publish.x.com/oembed');
  endpoint.search = new URLSearchParams({ url: 'https://x.com' + post[1], omit_script: '1', dnt: 'true' });
  const result = await fetcher(endpoint.href, 64 * 1024, Date.now() + 3000);
  const data = JSON.parse(result.body.toString('utf8'));
  const block = typeof data.html === 'string' ? data.html.match(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/i)?.[1] : '';
  const paragraphs = [...(block || '').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .flatMap(match => match[1].split(/<br\s*\/?>/gi))
    .map(plain).filter(Boolean).slice(0, 30);
  if (!paragraphs.length) return null;
  const dateMatch = (block || '').match(/<a\b[^>]*>([^<]+)<\/a>\s*$/i);
  const date = dateMatch ? plain(dateMatch[1]) : undefined;
  return { author: typeof data.author_name === 'string' ? plain(data.author_name).slice(0, 120) : '', paragraphs, date };
}

function extractYouTubeId(rawUrl) {
  try {
    const parsed = permitted(rawUrl);
    const host = parsed.hostname.replace(/^(?:www|m)\./, '').toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0];
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      videoId = parsed.searchParams.get('v')
        || parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)(?:\/|$)/)?.[1]
        || '';
    }
    return /^[\w-]{11}$/.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

async function publicYouTubePost(url, fetcher = download) {
  const ytId = extractYouTubeId(url);
  if (!ytId) return null;
  const fallbackThumb = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  try {
    const endpoint = new URL('https://www.youtube.com/oembed');
    endpoint.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${ytId}`, format: 'json' });
    const result = await fetcher(endpoint.href, 64 * 1024, Date.now() + 3000);
    const data = JSON.parse(result.body.toString('utf8'));
    return {
      id: ytId,
      title: typeof data.title === 'string' ? plain(data.title).slice(0, 180) : '',
      author: typeof data.author_name === 'string' ? plain(data.author_name).slice(0, 120) : '',
      thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : fallbackThumb,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      hasVideo: true,
    };
  } catch {
    return { id: ytId, title: '', author: '', thumbnail: fallbackThumb, embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`, hasVideo: true };
  }
}

async function publicTikTokPost(url, fetcher = download) {
  try {
    const parsed = permitted(url);
    const host = parsed.hostname.replace(/^(?:www|m)\./, '').toLowerCase();
    if (!['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'].includes(host)) return null;
    const endpoint = new URL('https://www.tiktok.com/oembed');
    endpoint.search = new URLSearchParams({ url: parsed.href });
    const result = await fetcher(endpoint.href, 64 * 1024, Date.now() + 3000);
    const data = JSON.parse(result.body.toString('utf8'));
    const title = typeof data.title === 'string' ? plain(data.title).slice(0, 600) : '';
    const author = typeof data.author_name === 'string' ? plain(data.author_name).slice(0, 120) : '';
    const thumbnail = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : undefined;
    if (!title && !author && !thumbnail) return null;
    return { title, author, thumbnail, hasVideo: true };
  } catch {
    return null;
  }
}
function imageType(b,icon=false) {
  const MAX_PIXELS = 16777216; // 16 MP (4096x4096) safe against decompression bombs while supporting HD photos
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16);
    let width, height;
    if (chunk === 'VP8X') {
      width = 1 + b.readUIntLE(24, 3);
      height = 1 + b.readUIntLE(27, 3);
    } else if (chunk === 'VP8L' && b[20] === 0x2f) {
      const dimensions = b.readUInt32LE(21);
      width = 1 + (dimensions & 0x3fff);
      height = 1 + ((dimensions >>> 14) & 0x3fff);
    } else if (chunk === 'VP8 ' && b[23] === 0x9d && b[24] === 1 && b[25] === 0x2a) {
      width = b.readUInt16LE(26) & 0x3fff;
      height = b.readUInt16LE(28) & 0x3fff;
    }
    return width > 0 && height > 0 && width * height <= MAX_PIXELS ? 'image/webp' : null;
  }
  if (b.length >= 10 && (b.toString('ascii', 0, 6) === 'GIF89a' || b.toString('ascii', 0, 6) === 'GIF87a')) {
    const w = b.readUInt16LE(6), h = b.readUInt16LE(8);
    return w > 0 && h > 0 && w * h <= MAX_PIXELS ? 'image/gif' : null;
  }
  if (b.length >= 16 && b.toString('ascii', 4, 8) === 'ftyp' && /^(?:avif|avis|mif1)$/.test(b.toString('ascii', 8, 12))) {
    return 'image/avif';
  }

  if(icon&&b.length>=22&&b.readUInt16LE(0)===0&&b.readUInt16LE(2)===1){const count=b.readUInt16LE(4);if(!count||count>64||6+count*16>b.length)return null;for(let n=0;n<count;n++){const entry=6+n*16,size=b.readUInt32LE(entry+8),offset=b.readUInt32LE(entry+12);if(size<24||offset<6+count*16||offset+size>b.length)return null;const data=b.subarray(offset,offset+size);if(data[0]===137){if(!imageType(data)||data.readUInt32BE(16)>512||data.readUInt32BE(20)>512)return null;}else if(data.length<40||data.readUInt32LE(0)<40||data.readInt32LE(4)<=0||data.readInt32LE(4)>512||Math.abs(data.readInt32LE(8))>1024)return null;}return 'image/x-icon';}
  if(b.length>24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){const w=b.readUInt32BE(16),h=b.readUInt32BE(20);return w>0&&h>0&&w*h<=MAX_PIXELS?'image/png':null;}
  if(b[0]===255&&b[1]===216){for(let i=2;i+9<b.length;){if(b[i]!==255)return null;while(i+1<b.length&&b[i+1]===255)i++;if(i+9>=b.length)return null;const marker=b[i+1];if(marker===217||marker===218)return null;const size=b.readUInt16BE(i+2);if(size<2)return null;if([192,193,194].includes(marker)){const h=b.readUInt16BE(i+5),w=b.readUInt16BE(i+7);return w>0&&h>0&&w*h<=MAX_PIXELS?'image/jpeg':null;}i+=2+size;}}return null;
}
export function buildYouTubeEmbedUrl(videoId, { autoplay = false, lang = '', ccAuto = false } = {}) {
  const cleanId = String(videoId || '').trim();
  if (!/^[\w-]{11}$/.test(cleanId)) return '';
  const url = new URL(`https://www.youtube-nocookie.com/embed/${cleanId}`);
  url.searchParams.set('enablejsapi', '1');
  url.searchParams.set('rel', '0');
  url.searchParams.set('playsinline', '1');
  if (autoplay) url.searchParams.set('autoplay', '1');
  const cleanLang = String(lang || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 12);
  if (cleanLang && cleanLang !== 'auto') {
    url.searchParams.set('hl', cleanLang);
    url.searchParams.set('cc_lang_pref', cleanLang);
  }
  if (ccAuto) url.searchParams.set('cc_load_policy', '1');
  return url.href;
}
function originalPlayer(url, video, type) {
  const parsed = permitted(url);
  const host = parsed.hostname.replace(/^www\./, '');
  const tiktok = host === 'tiktok.com' && parsed.pathname.match(/^\/@[^/]+\/(?:video|photo)\/(\d{10,25})\/?$/);
  if (tiktok) return { kind: 'embed', url: `https://www.tiktok.com/player/v1/${tiktok[1]}?rel=0&description=0` };
  const youtube = extractYouTubeId(url);
  if (youtube) return { kind: 'embed', url: `https://www.youtube-nocookie.com/embed/${youtube}` };
  if (typeof video !== 'string' || !video.trim()) return null;
  const media = new URL(video, parsed);
  const cdn = media.hostname;
  if (cdn === 'video.twimg.com' && /\/aud\//i.test(media.pathname)) return null;
  const isDirectVideo = (
    (typeof type === 'string' && /^video\/(?:mp4|webm|ogg)$/i.test(type))
    || /\.(?:mp4|webm|m4v|ogv)$/i.test(media.pathname)
  );
  if (media.protocol === 'https:' && !media.port && !media.username && !media.password && isDirectVideo) {
    try { permitted(media.href); } catch { return null; }
    const isStripQueryCdn = (cdn === 'video.twimg.com');
    const cleanUrl = isStripQueryCdn ? (media.origin + media.pathname) : media.href;
    return { kind: 'video', url: cleanUrl };
  }
  return null;
}

function xPlayer(url) {
  const parsed = permitted(url);
  const id = ['x.com', 'twitter.com', 'mobile.twitter.com'].includes(parsed.hostname.replace(/^www\./, '')) &&
    parsed.pathname.match(/\/status\/(\d{1,24})(?:\/|$)/)?.[1];
  return id ? { kind: 'embed', url: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true` } : null;
}

function instagramPlayer(url) {
  const parsed = permitted(url);
  const host = parsed.hostname.replace(/^www\./, '');
  const m = host === 'instagram.com' && parsed.pathname.match(/^\/(?:[^/]+\/)?(p|reel|reels)\/([\w-]{1,40})(?:\/|$)/i);
  return m ? { kind: 'embed', url: `https://www.instagram.com/${m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase()}/${m[2]}/embed/`, title: 'Instagram' } : null;
}

export function parseEpisodePattern(rawUrl) {
  if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) return null;
  let u;
  try { u = new URL(rawUrl); } catch { return null; }
  const full = u.pathname + u.search;
  const hash = u.hash || '';
  const padFmt = (n, sample) => (sample.length > 1 && sample.startsWith('0') ? String(n).padStart(sample.length, '0') : String(n));

  // 1. Season + Episode (e.g. /season-1/episode-12, /temporada-2/episodio-04, /s01/e12)
  const seRe = /(season|temporada|temp|s)([-_ /]?)(\d{1,3})([^a-z0-9]+)(episode|episodio|capitulo|cap|chapter|ep|e)([-_ /]?)(\d{1,4})(?=$|[/?#&._-])/i;
  const seM = seRe.exec(full);
  if (seM) {
    const sNum = parseInt(seM[3], 10), eNum = parseInt(seM[7], 10);
    if (sNum >= 1 && sNum <= 99 && eNum >= 1 && eNum <= 5000) {
      const build = (s, e) => {
        const rep = `${seM[1]}${seM[2]}${padFmt(s, seM[3])}${seM[4]}${seM[5]}${seM[6]}${padFmt(e, seM[7])}`;
        return `${u.origin}${full.slice(0, seM.index)}${rep}${full.slice(seM.index + seM[0].length)}${hash}`;
      };
      return {
        kind: 'season-episode',
        season: sNum,
        episode: eNum,
        parentPath: u.pathname.replace(/\/[^/]+\/?$/, '/'),
        label: (s, e) => `T${s} · Ep. ${padFmt(e, seM[7])}`,
        build,
      };
    }
  }

  // 2. Explicit chapter/episode keyword (e.g. /capitulo-12, /ep-04, /chapter-5)
  const kwRe = /(capitulo|cap|chapter|ch|episodio|ep|parte|part|tomo|volumen|vol|issue)([-_ /=]?)(\d{1,4})(?=$|[/?#&._-])/i;
  const kwM = kwRe.exec(full);
  if (kwM) {
    const eNum = parseInt(kwM[3], 10);
    if (eNum >= 1 && eNum <= 5000) {
      const pretty = /^ep/i.test(kwM[1]) ? 'Ep.' : /^part/i.test(kwM[1]) ? 'Parte' : /^vol|^tomo/i.test(kwM[1]) ? 'Vol.' : 'Cap.';
      const build = (_s, e) => {
        const rep = `${kwM[1]}${kwM[2]}${padFmt(e, kwM[3])}`;
        return `${u.origin}${full.slice(0, kwM.index)}${rep}${full.slice(kwM.index + kwM[0].length)}${hash}`;
      };
      return {
        kind: 'episode',
        season: null,
        episode: eNum,
        parentPath: u.pathname.replace(/\/[^/]+\/?$/, '/'),
        label: (_s, e) => `${pretty} ${padFmt(e, kwM[3])}`,
        build,
      };
    }
  }

  // 3. Trailing numeric episode after a slug (e.g. https://example.org/series-demo/7/)
  const trRe = /^(\/[a-z0-9][a-z0-9._-]{2,}(?:\/[a-z0-9._-]+)*\/)(\d{1,4})(\/?)$/i;
  const trM = trRe.exec(u.pathname);
  if (trM) {
    const eNum = parseInt(trM[2], 10);
    if (eNum >= 1 && eNum <= 2500 && !(eNum >= 1900 && eNum <= 2099)) {
      const build = (_s, e) => `${u.origin}${trM[1]}${padFmt(e, trM[2])}${trM[3]}${u.search || ''}${hash}`;
      return {
        kind: 'trailing',
        season: null,
        episode: eNum,
        parentPath: trM[1],
        label: (_s, e) => `Ep. ${padFmt(e, trM[2])}`,
        build,
      };
    }
  }
  return null;
}

async function probeEpisodeNeighbors(pageUrl) {
  const pat = parseEpisodePattern(pageUrl);
  if (!pat) return [];
  const headOk = async (candidateUrl) => {
    try {
      permitted(candidateUrl);
      const res = await fetch(candidateUrl, {
        method: 'HEAD',
        redirect: 'follow',
        headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15' },
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return false;
      const finalPath = new URL(res.url || candidateUrl).pathname;
      if (finalPath === '/' || finalPath === pat.parentPath || /\/404(?:\/|$)|\/error(?:\/|$)|\/not-found/i.test(finalPath)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const candidates = [];
  for (let delta of [-2, -1, 1, 2]) {
    const n = pat.episode + delta;
    if (n >= 1) candidates.push({ season: pat.season, num: n, label: pat.label(pat.season, n), url: pat.build(pat.season, n), current: false });
  }
  const results = await Promise.all(candidates.map(async c => ({ ...c, ok: await headOk(c.url) })));
  const verified = results.filter(r => r.ok).map(({ num, label, url, current }) => ({ num, label, url, current }));

  // If next episode (n+1) does NOT exist and URI has an explicit season, try 1 HEAD probe for Season+1 / Ep. 1
  const hasNextInSeason = results.some(r => r.num === pat.episode + 1 && r.ok);
  if (!hasNextInSeason && pat.season != null) {
    const nextSeasonUrl = pat.build(pat.season + 1, 1);
    if (await headOk(nextSeasonUrl)) {
      verified.push({ num: pat.episode + 1, label: pat.label(pat.season + 1, 1), url: nextSeasonUrl, current: false });
    }
  }
  if (!verified.length) return [];
  verified.push({ num: pat.episode, label: pat.label(pat.season, pat.episode), url: pageUrl, current: true });
  verified.sort((a, b) => a.num - b.num);
  return verified;
}

export class LinkPreviews {
  /**
   * Create a link preview resolver with public-address SSRF protection and bounded caches.
   * @param {object} [options={}]
   */
  constructor({ socialEmbed, syndicatedSocialEmbed, fetcher, mediaCache, igRelatedEnabled = false } = {}) {
    this.socialEmbed = socialEmbed;
    this.syndicatedSocialEmbed = syndicatedSocialEmbed || readSyndicatedSocialEmbed;
    this.fetcher = fetcher || download;
    this.mediaCache = mediaCache || null;
    this.igRelatedEnabled = Boolean(igRelatedEnabled);
    this.cache = new Map();
    this.pending = new Map();
    this.media = new Map();
    this.active = 0;
  }

  /** Forgets every resolved preview held in memory (see MediaCache.clearAll for the saved ones). */
  clear() {
    this.cache.clear();
    this.media.clear();
  }

  setIgRelatedEnabled(enabled) {
    this.igRelatedEnabled = Boolean(enabled);
    for (const [k] of this.cache) {
      if (/instagram\.com|instagr\.am/i.test(k)) this.cache.delete(k);
    }
  }

  async image(url, maxBytes, ms, allowIcon = false) {
    const cached = this.media.get(url);
    if (cached) return cached;
    const response = await this.fetcher(url, maxBytes, Date.now() + ms);
    const mime = imageType(response.body, allowIcon);
    if (!mime) return undefined;
    const image = `data:${mime};base64,${response.body.toString('base64')}`;
    this.media.set(url, image);
    while (this.media.size > 24) this.media.delete(this.media.keys().next().value);
    return image;
  }

  async bestFavicon(icons, baseUrl) {
    const candidates = [...new Set([...(Array.isArray(icons) ? icons : []), '/apple-touch-icon.png', '/favicon.ico'])];
    for (const cand of candidates.slice(0, 4)) {
      try {
        const abs = new URL(cand, baseUrl).href;
        const dataUri = await this.image(abs, 256 * 1024, 1500, true);
        if (dataUri) return dataUri;
      } catch {}
    }
    return undefined;
  }

  async get(text, detail = false, cover = false, progress = false, force = false) {
    const key = linksIn(text)[0]?.url;
    if (!key) return null;
    const fallback = smartFallback(key);
    if (force) this.cache.delete(key);
    let entry = this.cache.get(key);
    // Invalidate incomplete in-memory cache if a video post has no resolved videoUrl yet (retry after 15s)
    if (entry && detail && entry.quick?.hasVideo && !entry.quick?.videoUrl && !(entry.syndicated?.videos?.length)) {
      const lastTry = Number(entry._lastVideoRetryAt || 0);
      if (Date.now() - lastTry > 15_000) {
        entry._lastVideoRetryAt = Date.now();
        entry.embed = null;
      }
    }
    if (!entry && !force && this.mediaCache) {
      const diskHit = this.mediaCache.getPreview(key);
      if (diskHit) {
        const incompleteVideo = Boolean(diskHit.hasVideo && !diskHit.videoUrl);
        if (!detail && (diskHit.image || (!cover && !incompleteVideo))) return diskHit;
        if (detail && !incompleteVideo && diskHit.image && (diskHit.videoUrl || (Array.isArray(diskHit.media) && diskHit.media.length) || diskHit.reader) && !diskHit.hasVideo) {
          return diskHit;
        }
      }
    }
    if (!entry) {
      if (!this.pending.has(key)) {
        if (this.active >= 4) return { ...fallback, deferred: true };
        this.pending.set(key, this.loadQuick(key, fallback));
      }
      const work = this.pending.get(key);
      try { entry = await work; } finally { if (this.pending.get(key) === work) this.pending.delete(key); }
    }
    if (progress) return entry.progress || { ...entry.quick, reader: entry.reader, revision: 0 };
    if (!detail) return cover && !entry.quick.image ? this.loadCover(entry) : entry.quick;
    if (!entry.detail) {
      const retained = [...this.cache.values()].filter(value => value.detail);
      if (retained.length >= 10) delete retained[0].detail;
      entry.detail = this.loadDetail(key, entry);
    }
    return entry.detail;
  }

  async loadQuick(key, fallback) {
    this.active++;
    let entry = { quick: fallback, pageUrl: key, data: {}, reader: null };
    let fallbackCover = null;
    try {
      const hostname = new URL(key).hostname.toLowerCase();
      const isXHost = /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i.test(hostname);
      if (isXHost) {
        const [xRes, synRes] = await Promise.allSettled([
          publicXPost(key, this.fetcher),
          this.syndicatedSocialEmbed(key),
        ]);
        const xPost = xRes.status === 'fulfilled' ? xRes.value : null;
        const syndicated = synRes.status === 'fulfilled' ? synRes.value : null;
        if (xPost || syndicated) {
          const paragraphs = (syndicated?.paragraphs?.length ? syndicated.paragraphs : xPost?.paragraphs) || [];
          const authorName = syndicated?.author || xPost?.author || '';
          const title = authorName ? `${authorName} on X` : 'Publicación en X';
          const fullText = paragraphs.join('\n');
          const desc = fullText.slice(0, 8000);
          const hasVideo = Boolean(syndicated?.hasVideo || syndicated?.videos?.length);
          const resolvedDate = syndicated?.date || xPost?.date;
          const reader = {
            ...(xPost || {}),
            ...(authorName ? { author: authorName } : {}),
            ...(syndicated?.handle ? { handle: syndicated.handle } : {}),
            ...(resolvedDate ? { date: resolvedDate } : {}),
            ...(syndicated?.comments?.length ? { comments: syndicated.comments } : {}),
            paragraphs,
          };
          entry = {
            pageUrl: key,
            isGithub: false,
            syndicated: syndicated || null,
            data: {
              title,
              site: 'X',
              description: fullText.slice(0, 12000),
              images: syndicated?.pictures || [],
              publishedDate: resolvedDate || null,
            },
            reader,
            coverUrl: syndicated?.pictures?.[0] || undefined,
            quick: {
              ...fallback,
              site: 'X',
              title,
              ...(authorName ? { author: authorName } : {}),
              ...(syndicated?.handle ? { handle: syndicated.handle } : {}),
              ...(resolvedDate ? { date: resolvedDate } : {}),
              description: desc,
              ...(hasVideo ? { hasVideo: true } : {}),
              ...(syndicated?.videos?.[0] ? { videoUrl: syndicated.videos[0] } : {}),
              ...(syndicated?.slides?.length ? { slides: syndicated.slides } : {}),
            },
          };
          const quickPics = (syndicated?.pictures || []).slice(0, 6);
          const avatarUrl = syndicated?.avatar || '';
          const [picResults, avatarRes] = await Promise.all([
            quickPics.length
              ? Promise.allSettled(quickPics.map(u => this.image(u, 1.5 * 1024 * 1024, 2400)))
              : Promise.resolve([]),
            avatarUrl
              ? this.image(avatarUrl, 256 * 1024, 1600).catch(() => undefined)
              : Promise.resolve(undefined),
          ]);
          const loaded = picResults.map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean);
          if (loaded.length) {
            entry.quick.image = loaded[0];
            if (loaded.length > 1) entry.quick.images = loaded;
          }
          if (avatarRes) {
            entry.quick.avatar = avatarRes;
            entry.reader.avatar = avatarRes;
          }
          return entry;
        }
      }

      const ytPost = await publicYouTubePost(key, this.fetcher);
      if (ytPost) {
        fallbackCover = ytPost.thumbnail || null;
        if (ytPost.title || ytPost.author) {
          const title = ytPost.title || fallback.title;
          const desc = ytPost.author ? `Por ${ytPost.author} · YouTube` : fallback.description;
          entry = {
            pageUrl: key,
            isGithub: false,
            data: { title, site: 'YouTube', description: desc, embedUrl: ytPost.embedUrl, images: ytPost.thumbnail ? [ytPost.thumbnail] : [] },
            reader: {
              ...(ytPost.author ? { author: ytPost.author } : {}),
              paragraphs: title && title !== fallback.title ? [title] : [],
            },
            coverUrl: ytPost.thumbnail || undefined,
            quick: { ...fallback, site: 'YouTube', title, ...(ytPost.author ? { author: ytPost.author } : {}), description: desc, ...(ytPost.embedUrl ? { embedUrl: ytPost.embedUrl } : {}), hasVideo: true },
          };
          if (entry.coverUrl) {
            try {
              entry.quick.image = await this.image(entry.coverUrl, 1.5 * 1024 * 1024, 2200);
            } catch {}
          }
          return entry;
        }
      }

      const ttPost = await publicTikTokPost(key, this.fetcher);
      if (ttPost && (ttPost.title || ttPost.thumbnail)) {
        const title = ttPost.author ? `${ttPost.author} en TikTok` : (ttPost.title || 'Video de TikTok');
        const desc = (ttPost.title || fallback.description || '').slice(0, 600);
        entry = {
          pageUrl: key,
          isGithub: false,
          data: { title, site: 'TikTok', description: desc, images: ttPost.thumbnail ? [ttPost.thumbnail] : [] },
          reader: {
            ...(ttPost.author ? { author: ttPost.author } : {}),
            paragraphs: ttPost.title ? [ttPost.title] : [],
          },
          coverUrl: ttPost.thumbnail || undefined,
          quick: { ...fallback, site: 'TikTok', title, description: desc, hasVideo: true },
        };
        if (entry.coverUrl) {
          try {
            entry.quick.image = await this.image(entry.coverUrl, 1.5 * 1024 * 1024, 2200);
          } catch {}
        }
        return entry;
      }

      const isInstagramHost = /^(?:www\.)?instagram\.com$/i.test(hostname);
      const igPath = isInstagramHost ? new URL(key).pathname : '';
      const igReserved = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'direct', 'tv', 'legal', 'about', 'developer', 'directory']);
      const igPathMatch = isInstagramHost ? igPath.match(/^\/(?:([^/]+)\/)?(p|reel|reels)\/[\w-]{1,40}(?:\/|$)/i) : null;
      const igProfileMatch = (!igPathMatch && isInstagramHost) ? igPath.match(/^\/([A-Za-z0-9._]{1,40})\/?$/i) : null;
      const isIgProfile = Boolean(igProfileMatch && !igReserved.has(igProfileMatch[1].toLowerCase()));
      if (igPathMatch || isIgProfile) {
        const syndicated = await this.syndicatedSocialEmbed(key, { includeIgRelated: this.igRelatedEnabled }).catch(() => null);
        if (syndicated && (syndicated.pictures?.length || syndicated.videos?.length || syndicated.author || syndicated.paragraphs?.length || syndicated.related?.length)) {
          const isReel = igPathMatch ? /^reels?$/i.test(igPathMatch[2]) : false;
          const pathUser = igPathMatch?.[1] && !igReserved.has(igPathMatch[1].toLowerCase()) ? igPathMatch[1] : (isIgProfile ? igProfileMatch[1] : '');
          const authorName = syndicated.author || pathUser;
          const igHandle = syndicated.handle || (pathUser ? `@${pathUser}` : '');
          const formattedAuthor = authorName ? (authorName.startsWith('@') || /\s/.test(authorName) ? authorName : `@${authorName}`) : '';
          const title = formattedAuthor
            ? `${formattedAuthor}${igHandle && !formattedAuthor.includes(igHandle) ? ` (${igHandle})` : ''} en Instagram`
            : (isReel ? 'Reel de Instagram' : 'Publicación de Instagram');
          const fullText = (syndicated.paragraphs || []).join('\n');
          const desc = fullText.slice(0, 600) || 'Contenido compartido en Instagram';
          const hasVideo = Boolean(isReel || syndicated.hasVideo || syndicated.videos?.length);
          const entry = {
            pageUrl: key,
            isGithub: false,
            syndicated,
            data: { title, site: 'Instagram', description: fullText.slice(0, 12000), images: syndicated.pictures || [] },
            reader: {
              ...(authorName ? { author: authorName } : {}),
              ...(igHandle ? { handle: igHandle } : {}),
              paragraphs: syndicated.paragraphs || [],
              ...(syndicated.comments?.length ? { comments: syndicated.comments } : {}),
              ...(syndicated.related?.length ? { related: syndicated.related } : {}),
            },
            coverUrl: syndicated.pictures?.[0] || undefined,
            quick: {
              ...fallback,
              site: 'Instagram',
              title,
              ...(authorName ? { author: authorName } : {}),
              ...(igHandle ? { handle: igHandle } : {}),
              description: desc,
              ...(hasVideo ? { hasVideo: true } : {}),
              ...(syndicated?.videos?.[0] ? { videoUrl: syndicated.videos[0] } : {}),
              ...(syndicated?.related?.length ? { related: syndicated.related.slice(0, 8) } : {}),
            },
          };
          const [coverRes, avatarRes] = await Promise.allSettled([
            entry.coverUrl ? this.image(entry.coverUrl, 1.5 * 1024 * 1024, 2500) : Promise.resolve(undefined),
            syndicated.avatar ? this.image(syndicated.avatar, 256 * 1024, 2000, true) : Promise.resolve(undefined),
          ]);
          if (coverRes.status === 'fulfilled' && coverRes.value) entry.quick.image = coverRes.value;
          if (avatarRes.status === 'fulfilled' && avatarRes.value) entry.quick.favicon = avatarRes.value;
          return entry;
        }
      }
      const isMeliShort = /^(?:www\.)?meli\.la$/i.test(hostname);
      const isMeliHost = isMeliShort || /(?:^|\.)(?:mercadolibre\.com(?:\.[a-z]{2})?|mercadolivre\.com\.br)$/i.test(hostname);
      try {
        const firstHeaders = isMeliHost ? { 'user-agent': 'WhatsApp/2.24.10.76 A' } : {};
        let page = null;
        try {
          page = await this.fetcher(key, 768 * 1024, Date.now() + 3500, firstHeaders);
        } catch {
          if (!isMeliHost && !isInstagramHost) {
            page = await this.fetcher(key, 768 * 1024, Date.now() + 3000, { 'user-agent': 'WhatsApp/2.24.10.76 A' });
          }
        }
        let html = page && /text\/html|application\/xhtml/i.test(page.headers['content-type'] || '') ? page.body.toString('utf8') : '';
        let data = html ? metadata(html, page.url || key) : null;
        if (isMeliShort && html) {
          const canonicalMeli = extractMeliCanonicalUrl(html);
          if (canonicalMeli) {
            try {
              const fullPage = await this.fetcher(canonicalMeli, 768 * 1024, Date.now() + 3500, { 'user-agent': 'WhatsApp/2.24.10.76 A' });
              if (/text\/html|application\/xhtml/i.test(fullPage.headers['content-type'] || '')) {
                const fullHtml = fullPage.body.toString('utf8');
                const fullData = metadata(fullHtml, fullPage.url || canonicalMeli);
                if (fullData.title || fullData.images.length) {
                  page = fullPage;
                  html = fullHtml;
                  data = {
                    ...fullData,
                    title: fullData.title || data?.title || '',
                    description: fullData.description || data?.description || '',
                    images: fullData.images.length ? fullData.images : (data?.images || []).map(upgradeMeliImage),
                    isProduct: true,
                  };
                }
              }
            } catch {}
          }
          if (data && data.images?.length) {
            data.images = data.images.map(upgradeMeliImage);
          }
          if (data) data.isProduct = true;
        }
        if (html && !isMeliHost && !isInstagramHost && !data.title && !data.images.length) {
          try {
            const retry = await this.fetcher(key, 768 * 1024, Date.now() + 3000, { 'user-agent': 'WhatsApp/2.24.10.76 A' });
            if (/text\/html|application\/xhtml/i.test(retry.headers['content-type'] || '')) {
              const retryHtml = retry.body.toString('utf8');
              const retryData = metadata(retryHtml, retry.url || key);
              if (retryData.title || retryData.images.length) {
                page = retry;
                html = retryHtml;
                data = retryData;
              }
            }
          } catch {}
        }
        if (html && data) {
          const gh = parseGithubUrl(key) || parseGithubUrl(page.url);
          if (gh) {
            entry.isGithub = true;
            fallback.isGithub = true;
            fallback.site = 'GitHub';
          }
          const igLoginWall = isInstagramHost && /\/accounts\/login/i.test(page.url);
          const resolvedPageUrl = igLoginWall ? key : page.url;
          const parsedReader = igLoginWall ? null : (publicInstagramData(html, resolvedPageUrl) || readerContent(html, resolvedPageUrl));
          const mergedComments = (parsedReader?.comments?.length ? parsedReader.comments : (data.reviews?.length ? data.reviews : []));
          const finalReader = (parsedReader || mergedComments.length)
            ? { ...(parsedReader || {}), ...(mergedComments.length ? { comments: mergedComments } : {}) }
            : null;
          const isProduct = Boolean(!gh && !igLoginWall && (data.isProduct || fallback.isProduct));
          entry = {
            pageUrl: resolvedPageUrl,
            isGithub: Boolean(gh),
            data: igLoginWall ? { images: [] } : data,
            reader: finalReader,
            quick: {
              ...fallback,
              isGithub: Boolean(gh),
              ...(isProduct ? { isProduct: true } : {}),
              ...(!igLoginWall && data.price ? { price: data.price } : {}),
              ...(!igLoginWall && data.originalPrice ? { originalPrice: data.originalPrice } : {}),
              ...(!igLoginWall && data.discount ? { discount: data.discount } : {}),
              ...(!igLoginWall && data.brand ? { brand: data.brand } : {}),
              ...(!igLoginWall && data.availability ? { availability: data.availability } : {}),
              ...(!igLoginWall && data.installments ? { installments: data.installments } : {}),
              ...(!igLoginWall && data.shipping ? { shipping: data.shipping } : {}),
              ...(!igLoginWall && data.rating ? { rating: data.rating } : {}),
              ...(!igLoginWall && data.sizes?.length ? { sizes: data.sizes } : {}),
              ...(!igLoginWall && data.colors?.length ? { colors: data.colors } : {}),
              title: gh ? `${gh.owner}/${gh.repo}` : (!igLoginWall && data.title ? data.title : fallback.title),
              site: gh ? 'GitHub' : (!igLoginWall && data.site ? data.site : fallback.site),
              ...(!igLoginWall && parsedReader?.author ? { author: parsedReader.author } : {}),
              ...(!igLoginWall && data.publishedDate ? { date: data.publishedDate } : {}),
              description: (!igLoginWall && data.description ? data.description : fallback.description || '').slice(0, 600),
              ...(ytPost || data.video || data.embedUrl || parsedReader?.video ? { hasVideo: true } : {}),
              ...(!igLoginWall && (data.video || parsedReader?.video) ? { videoUrl: data.video || parsedReader?.video } : {}),
              ...(!igLoginWall && data.embedUrl ? { embedUrl: data.embedUrl } : {}),
            },
          };
          const cover = gh ? null : (entry.reader?.media?.[0]?.image || (!igLoginWall ? data.images[0] : null) || entry.reader?.images?.[0] || fallbackCover);
          if (cover) entry.coverUrl = new URL(cover, resolvedPageUrl).href;
        }
      } catch {}

      if (isInstagramHost && (!entry.coverUrl || !entry.reader?.paragraphs?.length)) {
        try {
          const syndicated = await this.syndicatedSocialEmbed(key, { includeIgRelated: this.igRelatedEnabled });
          if (syndicated) {
            entry.syndicated = syndicated;
            if (!entry.coverUrl && syndicated.pictures?.[0]) entry.coverUrl = syndicated.pictures[0];
            if (syndicated.hasVideo) entry.quick.hasVideo = true;
            if (syndicated.author && (!entry.reader?.author || entry.quick.title === fallback.title)) {
              entry.reader = { ...(entry.reader || {}), author: syndicated.author };
              entry.quick.author = syndicated.author;
              if (entry.quick.title === fallback.title || entry.quick.title === 'Instagram') {
                entry.quick.title = `@${syndicated.author} en Instagram`;
              }
            }
            if (syndicated.date && !entry.quick.date) entry.quick.date = syndicated.date;
            if (syndicated.avatar && !entry.quick.avatar) {
              try {
                const igAv = await this.image(syndicated.avatar, 256 * 1024, 1500);
                if (igAv) {
                  entry.quick.avatar = igAv;
                  entry.reader = { ...(entry.reader || {}), avatar: igAv };
                }
              } catch {}
            }
            if (!entry.reader?.paragraphs?.length && syndicated.paragraphs?.length) {
              entry.reader = { ...(entry.reader || {}), paragraphs: syndicated.paragraphs };
              const desc = syndicated.paragraphs.join('\n');
              if (!entry.quick.description || entry.quick.description === fallback.description) {
                entry.quick.description = desc.slice(0, 600);
              }
              if (!entry.data.description) entry.data.description = desc.slice(0, 12000);
            }
          }
        } catch {}
      }

      const rawPagePics = [
        ...(Array.isArray(entry.data?.images) ? entry.data.images : []),
        ...(Array.isArray(entry.reader?.images) ? entry.reader.images : []),
      ];
      const pagePics = (!entry.isGithub && rawPagePics.length > 1)
        ? [...new Set(rawPagePics.map(u => { try { return new URL(u, entry.pageUrl).href; } catch { return ''; } }).filter(Boolean))].slice(0, 6)
        : [];
      const multiPics = (entry.syndicated?.pictures?.length > 1 ? entry.syndicated.pictures : pagePics).slice(0, 6);
      if (multiPics.length > 1 && !entry.quick.images) {
        const loaded = [...new Set((await Promise.allSettled(
          multiPics.map(u => this.image(u, 3 * 1024 * 1024, 4000))
        )).map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean))];
        if (loaded.length) {
          entry.quick.image = loaded[0];
          if (loaded.length > 1) entry.quick.images = loaded;
        }
      } else if (entry.coverUrl && !entry.quick.image) {
        try {
          entry.quick.image = await this.image(entry.coverUrl, 3 * 1024 * 1024, 3500);
        } catch {}
      }
      if (!entry.quick.favicon && entry.pageUrl && !isInstagramHost) {
        try {
          const fav = await this.bestFavicon(entry.data?.icons, entry.pageUrl);
          if (fav) entry.quick.favicon = fav;
        } catch {}
      }
    } catch {} finally {
      this.active--;
      this.cache.set(key, entry);
      while (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value);
      if (this.mediaCache && entry.quick) {
        const bestCoverUrl = entry.coverUrl || entry.syndicated?.pictures?.[0] || entry.data?.images?.[0] || '';
        this.mediaCache.savePreview(key, {
          ...entry.quick,
          ...(bestCoverUrl ? { coverUrl: bestCoverUrl } : {}),
          ...(entry.syndicated?.videos?.[0] ? { videoUrl: entry.syndicated.videos[0] } : {}),
          ...(entry.syndicated?.videoQualities?.length ? { qualities: entry.syndicated.videoQualities } : {}),
          ...(entry.syndicated?.subtitles?.length ? { subtitles: entry.syndicated.subtitles } : {}),
          ...(entry.syndicated?.duration ? { duration: entry.syndicated.duration } : {}),
          ...(entry.reader ? { reader: entry.reader } : {}),
        });
      }
    }
    return entry;
  }

  embedMedia(entry) {
    if (!entry.embed) {
      entry.embed = Promise.resolve().then(async () => {
        let res = entry.syndicated || null;
        if (!res || (!res.pictures?.length && !res.videos?.length)) {
          try {
            const syndicated = await this.syndicatedSocialEmbed(entry.pageUrl, { includeIgRelated: this.igRelatedEnabled });
            if (syndicated) {
              res = res ? {
                ...res,
                ...syndicated,
                pictures: syndicated.pictures?.length ? syndicated.pictures : res.pictures,
                videos: syndicated.videos?.length ? syndicated.videos : res.videos,
                paragraphs: syndicated.paragraphs?.length ? syndicated.paragraphs : res.paragraphs,
              } : syndicated;
            }
          } catch {}
        }
        const needsBrowserVideo = Boolean(res?.hasVideo && !res?.videos?.length && /instagram\.com|instagr\.am/i.test(entry.pageUrl || ''));
        if (this.socialEmbed && (!res || (!res.pictures?.length && !res.videos?.length) || needsBrowserVideo)) {
          try {
            const browserRes = await this.socialEmbed(entry.pageUrl);
            if (browserRes) {
              res = res ? {
                ...res,
                pictures: res.pictures?.length ? res.pictures : browserRes.pictures,
                videos: res.videos?.length ? res.videos : browserRes.videos,
                hasVideo: res.hasVideo || browserRes.hasVideo,
                avatar: res.avatar || browserRes.avatar,
              } : browserRes;
              if (res.videos?.length && entry.quick && !entry.quick.videoUrl) {
                entry.quick.videoUrl = res.videos[0];
                entry.quick.hasVideo = true;
              }
            }
          } catch {}
        }
        return res;
      }).catch(() => null);
    }
    return entry.embed;
  }

  async loadCover(entry) {
    if (entry.cover && !entry.quick.image && Date.now() >= entry.retryCoverAt) {
      entry.cover = null;
      entry.embed = null;
    }
    if (!entry.cover) entry.cover = (async () => {
      entry.retryCoverAt = Date.now() + 300000;
      const embed = entry.coverUrl ? null : await this.embedMedia(entry);
      const cover = entry.coverUrl || entry.data?.images?.[0] || embed?.pictures?.[0];
      if (cover) {
        try {
          const image = await this.image(cover, 3 * 1024 * 1024, 2500);
          if (image) {
            entry.coverUrl = cover;
            entry.quick = {
              ...entry.quick,
              image,
              ...(embed?.hasVideo ? { hasVideo: true } : {}),
            };
          }
        } catch {}
      }
      if ((!entry.quick.description || entry.quick.description.startsWith('Publicación compartida')) && embed?.paragraphs?.length) {
        entry.quick = { ...entry.quick, description: embed.paragraphs.join('\n').slice(0, 600) };
      }
      if (this.mediaCache && entry.quick) {
        this.mediaCache.savePreview(entry.quick.url || entry.pageUrl, {
          ...entry.quick,
          ...(entry.coverUrl ? { coverUrl: entry.coverUrl } : {}),
        });
      }
      return entry.quick;
    })();
    return entry.cover;
  }

  async loadDetail(key, entry) {
    const { pageUrl, data } = entry;
    let reader = entry.reader;
    const quick = entry.quick;
    let revision = 0;
    const gh = parseGithubUrl(key) || parseGithubUrl(pageUrl);
    if (gh) {
      entry.isGithub = true;
      quick.isGithub = true;
    }
    const publish = (media = []) => {
      const { paragraphs, author, comments, related, markdown, avatar, date, handle } = reader || {};
      const resolvedDate = date || data.publishedDate || quick.date;
      const resolvedAvatar = avatar || quick.avatar;
      const firstImageAsset = media.find(item => item.kind === 'image')?.src;
      if (!quick.image && firstImageAsset) quick.image = firstImageAsset;
      if (!quick.image) {
        const cachedImg = this.mediaCache?.getPreview(key)?.image;
        if (cachedImg) quick.image = cachedImg;
        else if (entry.coverUrl) quick.image = entry.coverUrl;
        else if (entry.syndicated?.pictures?.[0]) quick.image = entry.syndicated.pictures[0];
      }
      const hasVideo = Boolean(quick.hasVideo || media.some(item => item.kind === 'player'));
      if (hasVideo && !quick.hasVideo) quick.hasVideo = true;
      const qualities = (Array.isArray(entry.syndicated?.videoQualities) && entry.syndicated.videoQualities.length > 1)
        ? entry.syndicated.videoQualities
        : (Array.isArray(data.videoQualities) && data.videoQualities.length > 1 ? data.videoQualities : []);
      const rawSubtitles = (Array.isArray(entry.syndicated?.subtitles) && entry.syndicated.subtitles.length)
        ? entry.syndicated.subtitles
        : (Array.isArray(data.videoSubtitles) ? data.videoSubtitles : []);
      const subtitles = rawSubtitles.map(sub => {
        try { return { ...sub, src: new URL(sub.src, pageUrl).href }; } catch { return sub; }
      });
      const duration = Number(entry.syndicated?.duration || data.duration || 0) || 0;
      const heatmap = Array.isArray(data.videoHeatmap) && data.videoHeatmap.length >= 6 ? data.videoHeatmap : [];
      const episodes = Array.isArray(entry.episodes) && entry.episodes.length > 1 ? entry.episodes : [];
      entry.progress = {
        ...quick,
        url: key,
        isGithub: Boolean(gh || entry.isGithub),
        description: data.description || quick.description,
        avatar: resolvedAvatar,
        date: resolvedDate,
        ...(hasVideo ? { hasVideo: true } : {}),
        ...(duration > 0 ? { duration } : {}),
        ...(qualities.length ? { qualities } : {}),
        ...(subtitles.length ? { subtitles } : {}),
        ...(heatmap.length ? { heatmap } : {}),
        ...(episodes.length ? { episodes } : {}),
        reader: {
          paragraphs,
          author,
          comments,
          ...(Array.isArray(related) && related.length ? { related: related.slice(0, 8) } : {}),
          markdown,
          avatar: resolvedAvatar,
          date: resolvedDate,
          handle,
          resourceUrl: reader?.resourceUrl || entry.syndicated?.resourceUrl,
        },
        markdown: markdown || entry.markdown,
        media: media.slice(),
        revision: ++revision,
      };
      if (this.mediaCache) {
        this.mediaCache.savePreview(key, entry.progress);
      }
      return entry.progress;
    };
    const relatedWork = (!gh && Array.isArray(reader?.related) && reader.related.length) ? (async () => {
      try {
        let changed = false;
        const hydrated = await Promise.all(reader.related.slice(0, 8).map(async item => {
          if (!item?.thumb || item.thumb.startsWith('data:')) return item;
          try {
            const dataUri = await this.image(item.thumb, 320 * 1024, 4500);
            if (dataUri) { changed = true; return { ...item, thumb: dataUri }; }
            return item;
          } catch { return item; }
        }));
        reader = { ...reader, related: hydrated };
        if (changed) publish(entry.progress?.media);
      } catch {}
    })() : null;
    const embedWork = gh ? null : this.embedMedia(entry);
    const episodeWork = gh ? null : probeEpisodeNeighbors(pageUrl).then(eps => {
      if (eps.length > 1) entry.episodes = eps;
    }).catch(() => {});
    const githubWork = gh ? (async () => {
      try {
        const readme = await fetchGithubReadme(gh);
        if (readme) {
          if (!reader) reader = {};
          reader.markdown = readme;
          reader.author = gh.owner;
          entry.markdown = readme;
          publish(entry.progress?.media);
        }
      } catch {}
    })() : null;
    const textWork = (async () => {
      if (gh || reader?.paragraphs?.length) return;
      try {
        const post = await publicXPost(pageUrl, this.fetcher);
        if (post) {
          reader = { ...reader, ...post };
          publish(entry.progress?.media);
        }
      } catch {}
    })();
    const ytId = gh ? null : extractYouTubeId(pageUrl);
    const ytMetaWork = (ytId && !data.videoHeatmap?.length) ? (async () => {
      try {
        const ytWatch = await this.fetcher(`https://www.youtube.com/watch?v=${ytId}`, 2560 * 1024, Date.now() + 4500, {
          'accept-language': 'en-US,en;q=0.9',
        });
        if (!ytWatch?.body || !/text\/html/i.test(ytWatch.headers?.['content-type'] || 'text/html')) return;
        const ytHtml = ytWatch.body.toString('utf8');
        const hm = extractHeatmapFromHtml(ytHtml);
        const durM = ytHtml.match(/"lengthSeconds"\s*:\s*"(\d{1,6})"/) || ytHtml.match(/"approxDurationMs"\s*:\s*"(\d{3,10})"/);
        const durSec = durM ? (durM[0].includes('Ms') ? Math.round(Number(durM[1]) / 1000) : Number(durM[1])) : 0;
        let changed = false;
        if (hm.length >= 6) {
          data.videoHeatmap = hm;
          changed = true;
        }
        if (durSec > 0 && !data.duration) {
          data.duration = durSec;
          changed = true;
        }
        if (changed) publish(entry.progress?.media);
      } catch {}
    })() : null;
    publish();
    await Promise.all([githubWork, textWork].filter(Boolean));
    const embed = await embedWork;
    let safeAvatar = reader?.avatar;
    if (!safeAvatar && typeof embed?.avatar === 'string') {
      if (embed.avatar.startsWith('data:')) {
        safeAvatar = embed.avatar;
      } else {
        try {
          safeAvatar = await this.image(embed.avatar, 256 * 1024, 1500);
        } catch {}
      }
    }
    if (embed?.author || embed?.handle || embed?.date || safeAvatar || embed?.paragraphs?.length || embed?.related?.length) {
      const existingLen = (reader?.paragraphs || []).join('\n').length;
      const embedLen = (embed?.paragraphs || []).join('\n').length;
      const paragraphs = (embed?.paragraphs?.length && (!existingLen || embedLen > existingLen))
        ? embed.paragraphs
        : reader?.paragraphs;
      reader = {
        ...reader,
        avatar: safeAvatar || reader?.avatar,
        date: embed?.date || reader?.date || data.publishedDate,
        author: embed?.author || reader?.author,
        handle: embed?.handle || reader?.handle,
        ...(embed?.related?.length && !reader?.related?.length ? { related: embed.related.slice(0, 8) } : {}),
        ...(embed?.resourceUrl ? { resourceUrl: embed.resourceUrl } : {}),
        ...(paragraphs?.length ? { paragraphs } : {}),
      };
      const richDesc = paragraphs?.length ? paragraphs.join('\n') : '';
      if (richDesc && (!data.description || richDesc.length > data.description.length)) {
        data.description = richDesc.slice(0, 12000);
        if (!quick.description || richDesc.slice(0, 600).length > quick.description.length) {
          quick.description = richDesc.slice(0, 600);
        }
      }
      publish(entry.progress?.media);
    } else if (data.publishedDate && !reader?.date) {
      reader = { ...reader, date: data.publishedDate };
      publish(entry.progress?.media);
    }
    const makePlayer = (url, type) => {
      try { return originalPlayer(pageUrl, url, type); } catch { return null; }
    };
    // X's adaptive player fetches independent audio and video tracks. Keep those in the official player.
    const directXVideo = (embed?.videos || []).find(url => {
      try {
        const path = new URL(url).pathname;
        return /\.mp4$/i.test(path) && !/\/aud\//i.test(path);
      } catch { return false; }
    });
    const xVideo = data.video || reader?.video || directXVideo || embed?.hasVideo ||
      (embed?.pictures || []).some(url => /\/(ext_tw_video_thumb|amplify_video_thumb)\//.test(url));
    const isInstagram = /(^|\.)instagram\.com$/i.test(new URL(pageUrl).hostname);
    let fallback;
    if (xVideo) { try { fallback = xPlayer(pageUrl); } catch {} }
    if (!fallback && isInstagram && (embed?.hasVideo || /\/(?:reel|reels)\//i.test(pageUrl))) {
      try { fallback = instagramPlayer(pageUrl); } catch {}
    }
    if (!fallback && data.embedUrl) {
      try {
        permitted(data.embedUrl);
        fallback = { kind: 'embed', url: data.embedUrl, title: data.title || quick.title || 'Reproductor' };
      } catch {}
    }
    const embeddedPhotos = embed?.pictures || [];
    // The Instagram Open Graph card can be a square crop of the actual embedded picture.
    const rawPhotos = isInstagram && embeddedPhotos.length ? embeddedPhotos
      : [...embeddedPhotos, ...(reader?.images || []), ...(data.images || [])];
    const photos = rawPhotos.filter(url => typeof url === 'string' && !/\/profile_images\//i.test(url) && !/profile_pic|avatar/i.test(url));
    const primaryVideo = directXVideo || embed?.videos?.[0] || data.video || reader?.video;
    const candidates = reader?.media?.length ? [...reader.media] : [
      { video: primaryVideo, type: data.videoType, fallback },
      ...photos.map(image => ({ image })),
    ];
    if (reader?.media?.length) for (const image of embed?.pictures || []) candidates.push({ image });
    for (const video of embed?.videos || []) {
      if (video !== primaryVideo) candidates.push({ video, fallback });
    }
    const seen = new Set(), seenSources = new Set(), media = [];
    let mediaBytes = 0;
    const identify = url => {
      if (typeof url !== 'string') return '';
      try {
        const resolved = new URL(url, pageUrl);
        if (resolved.hostname.endsWith('twimg.com') || resolved.hostname.endsWith('cdninstagram.com') || resolved.hostname.endsWith('fbcdn.net') || /\.(?:jpe?g|png|webp|gif|avif)$/i.test(resolved.pathname)) {
          return (resolved.hostname.replace(/^www\./, '') + resolved.pathname).toLowerCase();
        }
        return resolved.href;
      } catch { return ''; }
    };
    for (let index = 0; index < Math.min(candidates.length, 32); index += 4) {
      const group = new Array(Math.min(4, candidates.length - index));
      const pending = candidates.slice(index, index + 4).map(async ({ image, video, type, fallback }) => {
        const direct = video || index === 0 && !image ? makePlayer(video, type) : null;
        const player = direct && fallback ? { ...direct, fallback } : direct || fallback;
        const key = player?.url || identify(image);
        if (!key || seen.has(key)) return null;
        seen.add(key);
        if (player) return { kind: 'player', player };
        try {
          const url = new URL(image, pageUrl).href;
          const source = quick.image && identify(url) === identify(entry.coverUrl) ? quick.image
            : await this.image(url, 3 * 1024 * 1024, 2500);
          if (!source || seenSources.has(source)) return null;
          seenSources.add(source);
          return { kind: 'image', src: source };
        } catch { return null; }
      }).map((work, offset) => work.then(asset => {
        const bytes = asset?.src?.length || 0;
        if (asset && mediaBytes + bytes <= 24 * 1024 * 1024) {
          mediaBytes += bytes;
          group[offset] = asset;
        }
      }));
      await Promise.all(pending);
      media.push(...group.filter(Boolean));
      publish(media);
    }
    if (quick.image && !media.some(item => item.kind === 'image')) media.push({ kind: 'image', src: quick.image });
    await Promise.all([textWork, ytMetaWork, relatedWork, episodeWork].filter(Boolean));
    return { ...publish(media), complete: true };
  }
}
