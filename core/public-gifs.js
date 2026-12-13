/**
 * Public GIF search helper with zero private credentials required.
 * Primary source: GIPHY public web feed (tracker-free canonical media URLs).
 * Automatic fallback: Wikimedia Commons open MediaWiki GIF search API.
 */

const GIPHY_PUBLIC_WEB_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';

const CURATED_FALLBACK_GIFS = [
  {
    id: 'fallback-thumbs',
    title: 'Pulgar arriba',
    previewUrl: 'https://media1.giphy.com/media/111ebonMs90YLu/100w.gif',
    gifUrl: 'https://media1.giphy.com/media/111ebonMs90YLu/200.gif',
    source: 'GIPHY',
  },
  {
    id: 'fallback-party',
    title: 'Festejo',
    previewUrl: 'https://media1.giphy.com/media/g9582DNuQppxC/100w.gif',
    gifUrl: 'https://media1.giphy.com/media/g9582DNuQppxC/200.gif',
    source: 'GIPHY',
  },
  {
    id: 'fallback-laugh',
    title: 'Risa',
    previewUrl: 'https://media1.giphy.com/media/ZqlvCTNHpqrio/100w.gif',
    gifUrl: 'https://media1.giphy.com/media/ZqlvCTNHpqrio/200.gif',
    source: 'GIPHY',
  },
  {
    id: 'fallback-mindblown',
    title: 'Increíble',
    previewUrl: 'https://media1.giphy.com/media/xT0xeJpnrWC4XWblEk/100w.gif',
    gifUrl: 'https://media1.giphy.com/media/xT0xeJpnrWC4XWblEk/200.gif',
    source: 'GIPHY',
  },
];

const COUNTRY_MEME_TERMS = {
  AR: ['argentina', 'es'], MX: ['mexico', 'es'], ES: ['españa', 'es'], CL: ['chile', 'es'],
  UY: ['uruguay', 'es'], CO: ['colombia', 'es'], PE: ['peru', 'es'], VE: ['venezuela', 'es'],
  PY: ['paraguay', 'es'], BO: ['bolivia', 'es'], EC: ['ecuador', 'es'], BR: ['brasil', 'pt'],
  US: ['usa', 'en'], GB: ['uk', 'en'], IT: ['italia', 'it'], FR: ['france', 'fr'],
};

/**
 * Build the GIPHY request for a scope: trending (current memes), global memes, or regional (country-aware) memes.
 */
export function buildGiphyGifUrl(q, limit, { scope = 'trending', country = '' } = {}) {
  const cc = /^[A-Z]{2}$/.test(String(country).toUpperCase()) ? String(country).toUpperCase() : '';
  const base = 'https://api.giphy.com/v1/gifs';
  const common = `api_key=${GIPHY_PUBLIC_WEB_KEY}&limit=${limit}&rating=pg-13`;
  if (scope === 'regional') {
    const [term, lang] = COUNTRY_MEME_TERMS[cc] || [cc ? cc.toLowerCase() : 'latino', 'es'];
    const query = q || `memes ${term}`;
    return { url: `${base}/search?${common}&q=${encodeURIComponent(query)}&lang=${lang}${cc ? `&country_code=${cc}` : ''}`, region: cc };
  }
  if (scope === 'global') {
    return { url: `${base}/search?${common}&q=${encodeURIComponent(q || 'meme')}&lang=en`, region: '' };
  }
  return q
    ? { url: `${base}/search?${common}&q=${encodeURIComponent(q)}&lang=es`, region: '' }
    : { url: `${base}/trending?${common}`, region: '' };
}

export async function fetchPublicGifs(rawQuery = '', rawLimit = 20, options = {}) {
  const q = String(rawQuery || '').trim().slice(0, 64);
  const limit = Math.min(30, Math.max(6, Number(rawLimit) || 20));
  const scope = ['trending', 'global', 'regional'].includes(options.scope) ? options.scope : 'trending';

  // 1. Primary Public Feed: GIPHY (trending / global memes / regional memes)
  try {
    const { url: endpoint } = buildGiphyGifUrl(q, limit, { scope, country: options.country });
    const res = await fetch(endpoint, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      const items = (json?.data || [])
        .filter(item => item && /^[A-Za-z0-9_-]{6,40}$/.test(String(item.id || '')))
        .map(item => {
          const cleanId = String(item.id);
          return {
            id: cleanId,
            title: String(item.title || 'GIF').replace(/\s*GIF.*$/i, '').trim() || 'GIF',
            previewUrl: `https://media1.giphy.com/media/${cleanId}/100w.webp`,
            fallbackPreviewUrl: `https://media1.giphy.com/media/${cleanId}/100w.gif`,
            gifUrl: `https://media1.giphy.com/media/${cleanId}/200.gif`,
            source: 'GIPHY',
          };
        });
      if (items.length) {
        return { ok: true, provider: 'GIPHY', items };
      }
    }
  } catch {}

  // 2. Open Public Fallback: Wikimedia Commons Animated GIF Search
  try {
    const searchTerm = q || 'funny reaction';
    const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`filemime:image/gif ${searchTerm}`)}&gsrlimit=${limit}&prop=imageinfo&iiprop=url|dimensions&iiurlwidth=240&format=json`;
    const wRes = await fetch(wikiUrl, {
      headers: { 'user-agent': 'ViaP2P/1.0 (https://via-p2p.pages.dev)', accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (wRes.ok) {
      const wJson = await wRes.json().catch(() => null);
      const pages = Object.values(wJson?.query?.pages || {});
      const items = pages
        .map(p => {
          const info = p?.imageinfo?.[0];
          const fullUrl = String(info?.url || '');
          const thumbUrl = String(info?.thumburl || fullUrl);
          if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/.+\.gif(?:\?.*)?$/i.test(fullUrl)) return null;
          return {
            id: `wiki_${p.pageid}`,
            title: String(p.title || 'GIF').replace(/^File:/i, '').replace(/\.gif$/i, '').replace(/[_-]+/g, ' '),
            previewUrl: thumbUrl.split('?')[0],
            gifUrl: fullUrl.split('?')[0],
            source: 'Wikimedia Commons',
          };
        })
        .filter(Boolean);
      if (items.length) {
        return { ok: true, provider: 'Wikimedia Commons', items };
      }
    }
  } catch {}

  return { ok: true, provider: 'Catálogo público', items: CURATED_FALLBACK_GIFS };
}
