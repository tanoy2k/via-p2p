// Headless public-media reader for runtimes without a hidden browser (Tauri sidecar).
// Returns the same shape as app/social-embed.js: { pictures, videos, hasVideo }.

const MAX_BYTES = 2 * 1024 * 1024;

function decodeHtmlEntities(input) {
  return String(input || '').replace(/&(?:amp|quot|apos|lt|gt|nbsp);|&#(?:x[0-9a-f]+|\d+);/gi, entity => {
    const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
    const lower = entity.toLowerCase();
    if (named[lower]) return named[lower];
    const code = entity[2]?.toLowerCase() === 'x' ? parseInt(entity.slice(3, -1), 16) : Number(entity.slice(2, -1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

function stripTags(input) {
  return decodeHtmlEntities(String(input || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' '));
}

function extractXParagraphs(tweet) {
  let text = typeof tweet?.text === 'string' ? tweet.text : '';
  if (!text) return [];
  for (const media of tweet.entities?.media || []) {
    if (media?.url) text = text.split(media.url).join('');
  }
  for (const entityUrl of tweet.entities?.urls || []) {
    if (!entityUrl?.url) continue;
    const replacement = entityUrl.expanded_url || entityUrl.display_url || '';
    text = text.split(entityUrl.url).join(replacement);
  }
  return decodeHtmlEntities(text)
    .split(/\r?\n+/)
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 80);
}

async function fetchFxTwitterFullText(id) {
  const body = await fetchText(`https://api.fxtwitter.com/status/${encodeURIComponent(id)}`, 10000, 'Via/1.0');
  if (!body) return null;
  try {
    const parsed = JSON.parse(body);
    const tweet = parsed?.tweet;
    let text = typeof tweet?.text === 'string' ? tweet.text : '';
    if (!tweet) return null;
    const facets = Array.isArray(tweet?.raw_text?.facets) ? tweet.raw_text.facets : [];
    const urls = [];
    for (const f of facets) {
      if (f?.type === 'url' && f.replacement) {
        urls.push(f.replacement);
        if (f.original && text.includes(f.original)) {
          text = text.split(f.original).join(f.replacement);
        }
      }
    }
    const paragraphs = decodeHtmlEntities(text)
      .replace(/\r\n/g, '\n')
      .split(/\n+/)
      .map(line => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 80);
    return { paragraphs, urls, tweet };
  } catch {
    return null;
  }
}

async function fetchText(url, ms = 7000, userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'user-agent': userAgent, accept: '*/*' },
    });
    if (!response.ok) return null;
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { controller.abort(); return null; }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  } catch { return null; } finally { clearTimeout(timer); }
}

function safeX(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return (url.hostname === 'pbs.twimg.com' && /^\/(media|card_img|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(url.pathname))
      || url.hostname === 'video.twimg.com';
  } catch { return false; }
}

function syndicationToken(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

function largePhoto(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/')) {
      const format = parsed.searchParams.get('format') || parsed.pathname.match(/\.(jpe?g|png|webp)$/i)?.[1] || 'jpg';
      parsed.pathname = parsed.pathname.replace(/\.(jpe?g|png|webp)$/i, '');
      parsed.search = `?format=${format.toLowerCase()}&name=large`;
    }
    return parsed.href;
  } catch { return url; }
}

function collectXCardPictures(card, pictures) {
  const bv = card?.binding_values;
  if (!bv || typeof bv !== 'object') return;
  const keys = [
    'photo_image_full_size_large',
    'photo_image_full_size',
    'summary_photo_image_large',
    'summary_photo_image_original',
    'thumbnail_image_large',
    'thumbnail_image_original',
    'player_image_large',
    'player_image_original',
  ];
  for (const key of keys) {
    const raw = bv[key]?.image_value?.url || bv[key]?.string_value;
    if (typeof raw === 'string' && safeX(raw)) {
      pictures.push(largePhoto(raw));
      break;
    }
  }
}

async function xMedia(id) {
  const endpoint = new URL('https://cdn.syndication.twimg.com/tweet-result');
  endpoint.search = new URLSearchParams({ id, token: syndicationToken(id), lang: 'es' });
  const body = await fetchText(endpoint.href);
  let data;
  try { data = JSON.parse(body); } catch {}
  // Syndication can deny public posts. Send only the numeric status ID to our existing reader.
  if (!data || data.error || data.__typename === 'TweetUnavailable') {
    const fx = await fetchFxTwitterFullText(id);
    if (!fx) return null;
    const { tweet, paragraphs } = fx;
    const media = tweet.media?.all || [...(tweet.media?.photos || []), ...(tweet.media?.videos || [])];
    const slides = [];
    for (const item of media.slice(0, 24)) {
      if (item?.type === 'photo' && safeX(item.url)) slides.push({ kind: 'image', src: largePhoto(item.url) });
      if (['video', 'gif', 'animated_gif'].includes(item?.type) && safeX(item.url)) {
        slides.push({ kind: 'video', src: item.url, poster: safeX(item.thumbnail_url) ? item.thumbnail_url : '' });
      }
    }
    const pictures = slides.map(s => s.kind === 'image' ? s.src : s.poster).filter(Boolean);
    const videos = slides.filter(s => s.kind === 'video').map(s => s.src);
    return { pictures, videos, slides, hasVideo: Boolean(videos.length), paragraphs, text: paragraphs.join('\n'),
      author: tweet.author?.name, handle: tweet.author?.screen_name ? '@' + tweet.author.screen_name : undefined,
      date: tweet.created_at };
  }
  const pictures = [], videos = [], videoQualities = [], videoSubtitles = [], orderedSlots = [];
  let hasVideo = false;
  let durationSec = 0;
  let hlsUrl = '';
  const rawMp4Candidates = [];
  const labelXVariant = (v, idx) => {
    const dim = String(v.url || '').match(/\/(\d{3,4})x(\d{3,4})\//);
    if (dim) return `${Math.min(Number(dim[1]), Number(dim[2]))}p`;
    if (v.bitrate) return `${Math.round(v.bitrate / 1000)}k`;
    return idx === 0 ? 'HD' : `SD ${idx}`;
  };
  const collect = tweet => {
    const items = [tweet?.mediaDetails, tweet?.extended_entities?.media, tweet?.entities?.media]
      .find(list => Array.isArray(list) && list.length);
    if (!items && Array.isArray(tweet?.photos)) {
      for (const photo of tweet.photos) if (safeX(photo?.url)) {
        const src = largePhoto(photo.url);
        pictures.push(src);
        orderedSlots.push({ kind: 'image', src });
      }
    }
    if (!items && safeX(tweet?.video?.poster)) {
      pictures.push(tweet.video.poster);
      hasVideo = true;
    }
    for (const media of items || []) {
      if (media.type === 'photo') {
        if (safeX(media.media_url_https)) {
          const picUrl = largePhoto(media.media_url_https);
          pictures.push(picUrl);
          orderedSlots.push({ kind: 'image', src: picUrl });
        }
        continue;
      }
      if (media.type === 'video' || media.type === 'animated_gif') {
        hasVideo = true;
        if (!durationSec && Number(media.video_info?.duration_millis) > 0) {
          durationSec = Math.round(Number(media.video_info.duration_millis) / 1000);
        }
        const variants = media.video_info?.variants || [];
        if (!hlsUrl) {
          const hls = variants.find(v => /mpegurl/i.test(String(v.content_type || '')) && safeX(v.url));
          if (hls) hlsUrl = hls.url;
        }
        const mp4 = variants
          .filter(variant => variant.content_type === 'video/mp4' && safeX(variant.url))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
        if (mp4[0]) {
          const mp4Index = rawMp4Candidates.length;
          rawMp4Candidates.push(mp4);
          orderedSlots.push({ kind: 'video', mp4Index, poster: safeX(media.media_url_https) ? media.media_url_https : '' });
        }
        if (safeX(media.media_url_https)) pictures.push(media.media_url_https);
      }
    }
  };
  collect(data);
  if (!pictures.length && !rawMp4Candidates.length) collect(data.quoted_tweet);
  if (!pictures.length) collectXCardPictures(data.card || data.quoted_tweet?.card, pictures);

  // Verify top X MP4 variant with HEAD (long X videos often return 503 on 1080p MP4 while 720p/360p/270p are 200)
  const headOk = async (u) => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 1600);
    try {
      const r = await fetch(u, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
      return r.ok;
    } catch {
      return true; // Network timeout: do not falsely discard
    } finally {
      clearTimeout(t);
    }
  };
  for (let mi = 0; mi < rawMp4Candidates.length; mi++) {
    const mp4 = rawMp4Candidates[mi];
    let working = mp4;
    if (mp4.length > 1) {
      const topOk = await headOk(mp4[0].url.split('?')[0]);
      if (!topOk) {
        const checks = await Promise.all(mp4.slice(1).map(v => headOk(v.url.split('?')[0])));
        const filtered = mp4.slice(1).filter((_, idx) => checks[idx]);
        if (filtered.length) working = filtered;
      }
    }
    videos.push(working[0].url.split('?')[0]);
    if (!videoQualities.length && working.length > 1) {
      const seenLabels = new Set();
      working.forEach((v, idx) => {
        const label = labelXVariant(v, idx);
        const cleanSrc = v.url.split('?')[0];
        if (!seenLabels.has(label)) {
          seenLabels.add(label);
          videoQualities.push({ label, src: cleanSrc });
        }
      });
    }
  }
  // Extract WebVTT subtitles from X HLS master playlist when present (resolve .m3u8 -> .vtt)
  if (hlsUrl) {
    try {
      const m3u8 = await fetchText(hlsUrl, 1600);
      if (m3u8 && /TYPE=SUBTITLES/i.test(m3u8)) {
        for (const line of m3u8.split(/\r?\n/)) {
          if (!/^#EXT-X-MEDIA:/i.test(line) || !/TYPE=SUBTITLES/i.test(line)) continue;
          const uriM = line.match(/URI="([^"]+)"/i);
          if (!uriM) continue;
          const nameM = line.match(/NAME="([^"]+)"/i);
          const langM = line.match(/LANGUAGE="([^"]+)"/i);
          try {
            let subUrl = new URL(uriM[1], hlsUrl).href;
            if (!safeX(subUrl)) continue;
            if (/\.m3u8(?:\?|$)/i.test(subUrl)) {
              const subPl = await fetchText(subUrl, 1600);
              const vttLine = subPl?.split(/\r?\n/).map(s => s.trim()).find(s => s && !s.startsWith('#') && /\.vtt(?:\?|$)/i.test(s));
              if (vttLine) {
                const resolvedVtt = new URL(vttLine, subUrl).href;
                if (safeX(resolvedVtt)) subUrl = resolvedVtt;
              }
            }
            if (/\.vtt(?:\?|$)/i.test(subUrl)) {
              videoSubtitles.push({
                label: (nameM?.[1] || langM?.[1] || 'CC').slice(0, 32),
                lang: (langM?.[1] || 'und').slice(0, 12),
                src: subUrl,
              });
            }
          } catch {}
        }
      }
    } catch {}
  }

  let paragraphs = extractXParagraphs(data);
  let fxUrls = [];
  if (data.note_tweet) {
    const fx = await fetchFxTwitterFullText(id);
    if (fx?.paragraphs?.length) {
      paragraphs = fx.paragraphs;
      fxUrls = fx.urls || [];
    }
  }
  if (data.quoted_tweet) {
    const quotedParagraphs = extractXParagraphs(data.quoted_tweet);
    if (quotedParagraphs.length) {
      const qHandle = data.quoted_tweet.user?.screen_name ? `@${data.quoted_tweet.user.screen_name}` : (data.quoted_tweet.user?.name || '');
      const prefix = qHandle ? `Cita de ${qHandle}: ` : 'Cita: ';
      paragraphs.push(`${prefix}${quotedParagraphs[0]}`, ...quotedParagraphs.slice(1));
    }
  }
  const trimmedParagraphs = paragraphs.slice(0, 80);
  const avatar = data.user?.profile_image_url_https ? largePhoto(data.user.profile_image_url_https) : undefined;
  const author = typeof data.user?.name === 'string' ? decodeHtmlEntities(data.user.name).trim() : undefined;
  const handle = data.user?.screen_name ? `@${data.user.screen_name}` : undefined;
  const date = data.created_at;
  const cardUrl = data.card?.binding_values?.card_url?.string_value
    || data.card?.url
    || data.entities?.urls?.[0]?.expanded_url
    || fxUrls.find(u => /^https?:\/\//i.test(u) && !/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(u))
    || '';
  const resourceUrl = /^https?:\/\//i.test(cardUrl) && !/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(cardUrl) ? cardUrl : '';
  const comments = [];
  if (data.parent && typeof data.parent.text === 'string') {
    const pText = extractXParagraphs(data.parent).join(' ').trim();
    if (pText) {
      const pAuthor = data.parent.user?.screen_name ? `@${data.parent.user.screen_name}` : (data.parent.user?.name || 'Hilo');
      comments.push({ author: `En respuesta a ${pAuthor}`, text: pText.slice(0, 400) });
    }
  }
  const orderedSlides = orderedSlots
    .map(slot => {
      if (slot.kind === 'video') {
        const vSrc = videos[slot.mp4Index];
        return vSrc ? { kind: 'video', src: vSrc, ...(slot.poster ? { poster: slot.poster } : {}) } : null;
      }
      return slot.src ? { kind: 'image', src: slot.src } : null;
    })
    .filter(Boolean);
  return {
    pictures: [...new Set(pictures.filter(url => !/\/profile_images\//i.test(url)))].slice(0, 24),
    videos: [...new Set(videos)].slice(0, 12),
    ...(orderedSlides.length ? { slides: orderedSlides } : {}),
    ...(videoQualities.length > 1 ? { videoQualities } : {}),
    ...(videoSubtitles.length ? { subtitles: videoSubtitles } : {}),
    ...(durationSec > 0 ? { duration: durationSec } : {}),
    hasVideo,
    avatar,
    author,
    handle,
    date,
    ...(comments.length ? { comments } : {}),
    ...(resourceUrl ? { resourceUrl } : {}),
    paragraphs: trimmedParagraphs,
    text: trimmedParagraphs.join('\n'),
  };
}

function extractOgAttr(html, key) {
  const m = html.match(new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${key}["'][^>]*content\\s*=\\s*["']([^"']*)["'][^>]*>`, 'i'))
    || html.match(new RegExp(`<meta\\b[^>]*content\\s*=\\s*["']([^"']*)["'][^>]*(?:property|name)\\s*=\\s*["']${key}["'][^>]*>`, 'i'));
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

const IG_RESERVED_PATHS = new Set(['p', 'reel', 'reels', 'share', 'stories', 'explore', 'accounts', 'direct', 'tv', 'legal', 'about', 'developer', 'directory']);
const igProfilePostsCache = new Map();

function unescapeIgHtml(html) {
  return String(html || '')
    .replace(/\\\\\//g, '/')
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/\\+u0026/gi, '&')
    .replace(/\\+u0025/gi, '%')
    .replace(/\\+u003d/gi, '=')
    .replace(/\\+%/g, '%')
    .replace(/&amp;/g, '&');
}

function safeIgCdn(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && (url.hostname.endsWith('.cdninstagram.com') || url.hostname.endsWith('.fbcdn.net'));
  } catch { return false; }
}

async function fetchInstagramProfilePosts(username, excludeCode = '') {
  const cleanUser = String(username || '').replace(/^@+/, '').trim();
  if (!cleanUser || !/^[A-Za-z0-9._]{1,40}$/.test(cleanUser) || IG_RESERVED_PATHS.has(cleanUser.toLowerCase())) return [];
  const cacheKey = cleanUser.toLowerCase();
  const cached = igProfilePostsCache.get(cacheKey);
  let items = null;
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
    items = cached.items;
  } else {
    const html = await fetchText(`https://www.instagram.com/${cleanUser}/embed/`, 2200);
    if (!html) return [];
    const cleanHtml = unescapeIgHtml(html);
    items = [];
    const seen = new Set();
    for (const m of cleanHtml.matchAll(/"__typename"\s*:\s*"(Graph\w+)"\s*,\s*"id"\s*:\s*"\d+"\s*,\s*"shortcode"\s*:\s*"([\w-]{5,40})"\s*,\s*"is_video"\s*:\s*(true|false)[\s\S]{0,600}?"display_url"\s*:\s*"(https?:\/\/[^"]+)"/g)) {
      const code = m[2], isVideo = m[3] === 'true', thumb = m[4];
      if (seen.has(code) || !safeIgCdn(thumb)) continue;
      seen.add(code);
      items.push({
        url: `https://www.instagram.com/${isVideo ? 'reel' : 'p'}/${code}/`,
        title: `@${cleanUser}`,
        author: `@${cleanUser}`,
        isVideo,
        thumb,
      });
      if (items.length >= 9) break;
    }
    igProfilePostsCache.set(cacheKey, { at: Date.now(), items });
    while (igProfilePostsCache.size > 60) igProfilePostsCache.delete(igProfilePostsCache.keys().next().value);
  }
  return items.filter(it => !excludeCode || !it.url.includes(`/${excludeCode}/`)).slice(0, 9);
}

async function resolveInstagramShareUrl(rawUrl) {
  let current = rawUrl;
  const isSafeIgHost = (h) => {
    const clean = String(h || '').toLowerCase().replace(/^(www|m|mobile)\./, '');
    return clean === 'instagram.com' || clean === 'instagr.am';
  };
  const extractLoginNext = (u) => {
    if (!/^\/accounts\/login\/?/i.test(u.pathname)) return null;
    const next = u.searchParams.get('next') || '';
    if (!next || !next.startsWith('/')) return null;
    try {
      const resolved = new URL(next, 'https://www.instagram.com');
      return isSafeIgHost(resolved.hostname) ? resolved : null;
    } catch { return null; }
  };
  for (let hop = 0; hop < 5; hop++) {
    let parsed;
    try { parsed = new URL(current); } catch { return null; }
    if (parsed.protocol !== 'https:' || !isSafeIgHost(parsed.hostname)) return null;
    const fromNext = extractLoginNext(parsed);
    if (fromNext) return fromNext;
    const host = parsed.hostname.replace(/^(www|m|mobile)\./, '');
    if (host === 'instagram.com' && !/^\/share\//i.test(parsed.pathname)) return parsed;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          accept: 'text/html,application/xhtml+xml',
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
      });
      res.body?.cancel?.().catch(() => {});
      const loc = res.headers.get('location');
      if (!loc || res.status < 300 || res.status >= 400) break;
      const nextUrl = new URL(loc, current);
      if (nextUrl.protocol !== 'https:' || !isSafeIgHost(nextUrl.hostname)) return null;
      const loginTarget = extractLoginNext(nextUrl);
      if (loginTarget) return loginTarget;
      current = nextUrl.href;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  try {
    const finalUrl = new URL(current);
    return isSafeIgHost(finalUrl.hostname) ? finalUrl : null;
  } catch { return null; }
}

async function fetchInstagramProfileOg(username) {
  const cleanUser = String(username || '').replace(/^@+/, '').trim();
  if (!cleanUser || !/^[A-Za-z0-9._]{1,40}$/.test(cleanUser) || IG_RESERVED_PATHS.has(cleanUser.toLowerCase())) return null;
  const html = await fetchText(`https://www.instagram.com/${cleanUser}/`, 3500, 'Twitterbot/1.0');
  if (!html) return null;
  const ogImg = extractOgAttr(html, 'og:image');
  const ogTitle = extractOgAttr(html, 'og:title');
  const ogDesc = extractOgAttr(html, 'og:description') || extractOgAttr(html, 'description');
  if (!ogImg && !ogTitle && !ogDesc) return null;
  const nameMatch = ogTitle.match(/^(.+?)\s*\(@([A-Za-z0-9._]+)\)/);
  const author = nameMatch ? nameMatch[1].trim() : cleanUser;
  const handle = nameMatch ? `@${nameMatch[2]}` : `@${cleanUser}`;
  return { ogImg, author, handle, description: ogDesc || ogTitle };
}

async function instagramProfileMedia(username) {
  const cleanUser = String(username || '').replace(/^@+/, '').trim();
  const [og, posts] = await Promise.all([
    fetchInstagramProfileOg(cleanUser),
    fetchInstagramProfilePosts(cleanUser),
  ]);
  if (!og && !posts.length) return null;
  const pics = [];
  if (og?.ogImg && safeIgCdn(og.ogImg)) pics.push(og.ogImg);
  for (const p of posts) {
    if (p.thumb && !pics.includes(p.thumb)) pics.push(p.thumb);
  }
  return {
    pictures: pics.slice(0, 12),
    videos: [],
    hasVideo: false,
    ...(og?.ogImg && safeIgCdn(og.ogImg) ? { avatar: og.ogImg } : {}),
    author: og?.author || cleanUser,
    handle: og?.handle || `@${cleanUser}`,
    ...(og?.description ? { paragraphs: [og.description] } : {}),
    ...(posts.length ? { related: posts } : {}),
  };
}

async function instagramCrawlerFallback(kind, code, profileHint = '', includeRelated = true) {
  const html = await fetchText(`https://www.instagram.com/${kind}/${code}/`, 4000, 'Twitterbot/1.0');
  if (html) {
    const ogImg = extractOgAttr(html, 'og:image');
    const ogTitle = extractOgAttr(html, 'og:title');
    const ogDesc = extractOgAttr(html, 'og:description') || extractOgAttr(html, 'description');
    const ogUrl = extractOgAttr(html, 'og:url');
    let author = '';
    let handle = '';
    if (ogUrl) {
      try {
        const u = new URL(ogUrl);
        const pm = u.pathname.match(/^\/([^/]+)\/(?:p|reel|reels)\/[\w-]+/i);
        if (pm && !IG_RESERVED_PATHS.has(pm[1].toLowerCase())) {
          handle = `@${pm[1]}`;
          author = pm[1];
        }
      } catch {}
    }
    const quotedTitle = ogTitle.match(/^(.+?)\s+on\s+Instagram:\s*"([\s\S]*)"$/i);
    let caption = '';
    if (quotedTitle) {
      if (quotedTitle[1].trim()) author = quotedTitle[1].replace(/^@+/, '').trim();
      caption = quotedTitle[2].trim();
    } else if (ogDesc) {
      const dm = ogDesc.match(/:\s*"([\s\S]*)"\.?\s*$/);
      caption = (dm ? dm[1] : ogDesc).trim();
    }
    if (ogImg || caption || author) {
      const posts = (includeRelated && (author || profileHint)) ? await fetchInstagramProfilePosts(handle || author || profileHint, code).catch(() => []) : [];
      return {
        pictures: ogImg ? [ogImg] : [],
        videos: [],
        hasVideo: kind === 'reel',
        ...(author ? { author } : {}),
        ...(handle ? { handle } : {}),
        ...(caption ? { paragraphs: [caption] } : {}),
        ...(includeRelated && posts.length ? { related: posts } : {}),
      };
    }
  }
  if (profileHint && !IG_RESERVED_PATHS.has(profileHint.toLowerCase())) {
    const [profOg, profPosts] = await Promise.all([
      fetchInstagramProfileOg(profileHint),
      includeRelated ? fetchInstagramProfilePosts(profileHint, code) : Promise.resolve([]),
    ]);
    if (profOg || profPosts.length) {
      const cleanUser = profOg?.handle || `@${profileHint}`;
      const note = profOg?.description
        ? `${profOg.description}\nPublicación privada o con restricción de edad de ${cleanUser} en Instagram (abrila en tu navegador para ver el contenido completo).`
        : `Publicación de ${cleanUser} en Instagram (requiere abrirla en tu navegador).`;
      const fallbackPic = profOg?.ogImg || profPosts[0]?.thumb || '';
      return {
        pictures: fallbackPic ? [fallbackPic] : [],
        videos: [],
        hasVideo: kind === 'reel',
        ...(profOg?.ogImg ? { avatar: profOg.ogImg } : {}),
        author: profOg?.author || profileHint,
        handle: cleanUser,
        paragraphs: [note],
        ...(includeRelated && profPosts.length ? { related: profPosts } : {}),
      };
    }
  }
  return null;
}

async function instagramMedia(kind, code, profileHint = '', includeRelated = true) {
  const html = await fetchText(`https://www.instagram.com/${kind}/${code}/embed/captioned/`);
  if (!html) return instagramCrawlerFallback(kind, code, profileHint);
  const pictures = [], videos = [];
  const cleanHtml = unescapeIgHtml(html);
  for (const match of cleanHtml.matchAll(/class="EmbeddedMediaImage"[^>]*?src="(https?:\/\/[^"]+)"/g)) pictures.push(match[1]);
  for (const match of cleanHtml.matchAll(/"display_url"\s*:\s*"(https?:\/\/[^"]+)"/g)) pictures.push(match[1]);
  for (const match of cleanHtml.matchAll(/"video_url"\s*:\s*"(https?:\/\/[^"]+)"/g)) videos.push(match[1]);
  const safe = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.port && (url.hostname.endsWith('.cdninstagram.com') || url.hostname.endsWith('.fbcdn.net'));
    } catch { return false; }
  };
  const dedupByPath = list => {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (!safe(item) || /\/s(?:150|240|320)x\d+\//i.test(item)) continue;
      try {
        const key = new URL(item).pathname;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      } catch {}
    }
    return out;
  };
  const usernameMatch = html.match(/class="UsernameText"[^>]*>([^<]+)</i)
    || html.match(/data-username="([^"]+)"/i)
    || html.match(/class="CaptionUsername"[^>]*>([^<]+)</i);
  const author = usernameMatch ? decodeHtmlEntities(usernameMatch[1]).replace(/^@+/, '').trim() : undefined;
  const avatarMatch = cleanHtml.match(/"profile_pic_url"\s*:\s*"(https?:\/\/[^"]+)"/)
    || cleanHtml.match(/class="Avatar"[^>]*>[\s\S]{0,300}?src="(https?:\/\/[^"]+)"/i);
  const avatar = avatarMatch && safe(avatarMatch[1]) ? avatarMatch[1] : undefined;

  let captionRaw = '';
  const captionMatch = html.match(/class="Caption"[^>]*>([\s\S]*?)<(?:div\b[^>]*class="CaptionComments"|footer\b)/i)
    || html.match(/<div\b[^>]*class="Caption"[^>]*>([\s\S]{0,8000}?)<\/div>/i);
  if (captionMatch) {
    captionRaw = stripTags(captionMatch[1].replace(/<a\b[^>]*class="CaptionUsername"[^>]*>[\s\S]*?<\/a>/i, ''));
  } else {
    const jsonCaption = html.match(/\\?"caption\\?":\s*\\?"([^"\\]{2,4000})\\?"/);
    if (jsonCaption) {
      captionRaw = jsonCaption[1].replace(/\\n/g, '\n').replace(/\\u0026/g, '&').replace(/\\\//g, '/');
    }
  }
  const paragraphs = captionRaw
    .split(/\n+/)
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 30);

  const comments = [];
  const seenComments = new Set();
  for (const cm of html.matchAll(/<li\b[^>]*class="[^"]*CaptionComment[^"]*"[^>]*>([\s\S]{4,1200}?)<\/li>/gi)) {
    const inner = cm[1];
    const auM = inner.match(/<a\b[^>]*class="[^"]*CaptionUsername[^"]*"[^>]*>([^<]+)<\/a>/i);
    const au = auM ? decodeHtmlEntities(auM[1]).replace(/^@+/, '').trim().slice(0, 80) : '';
    const txt = stripTags(auM ? inner.replace(auM[0], ' ') : inner).trim().slice(0, 420);
    if (txt.length >= 2 && !seenComments.has(txt.toLowerCase())) {
      seenComments.add(txt.toLowerCase());
      comments.push({ author: au ? `@${au}` : 'Instagram', text: txt });
      if (comments.length >= 5) break;
    }
  }
  if (comments.length < 5) {
    for (const jm of cleanHtml.matchAll(/"text"\s*:\s*"([^"]{2,420})"\s*,\s*"created_at"\s*:\s*\d+[\s\S]{0,220}?"username"\s*:\s*"([^"]{1,60})"/g)) {
      const txt = decodeHtmlEntities(jm[1].replace(/\\n/g, ' ')).trim();
      const au = jm[2].trim();
      if (txt.length >= 2 && !seenComments.has(txt.toLowerCase()) && !paragraphs.includes(txt)) {
        seenComments.add(txt.toLowerCase());
        comments.push({ author: `@${au}`, text: txt });
        if (comments.length >= 5) break;
      }
    }
  }

  const related = [];
  const seenCodes = new Set([code]);
  for (const rm of cleanHtml.matchAll(/"shortcode"\s*:\s*"([\w-]{5,40})"[\s\S]{0,600}?"(?:display_url|thumbnail_src)"\s*:\s*"(https?:\/\/[^"]+)"/g)) {
    const sc = rm[1], thumb = rm[2];
    if (seenCodes.has(sc) || !safe(thumb)) continue;
    seenCodes.add(sc);
    related.push({ url: `https://www.instagram.com/p/${sc}/`, title: author ? `@${author}` : 'Publicación relacionada', thumb });
    if (related.length >= 8) break;
  }

  const dedupPics = dedupByPath(pictures).slice(0, 24);
  const dedupVids = [...new Set(videos.filter(safe))].slice(0, 12);
  if (!dedupPics.length && !dedupVids.length && !author && !paragraphs.length) {
    const fallback = await instagramCrawlerFallback(kind, code, profileHint, includeRelated);
    if (fallback) return fallback;
  }
  const resolvedUser = author || (profileHint && !IG_RESERVED_PATHS.has(profileHint.toLowerCase()) ? profileHint : '');
  if (includeRelated && !related.length && resolvedUser) {
    const profPosts = await fetchInstagramProfilePosts(resolvedUser, code).catch(() => []);
    for (const p of profPosts) related.push(p);
  }
  const finalPics = dedupPics.length ? dedupPics : (related[0]?.thumb ? [related[0].thumb] : []);
  return {
    pictures: finalPics,
    videos: dedupVids,
    hasVideo: dedupVids.length > 0 || /"is_video":true/.test(cleanHtml),
    ...(avatar ? { avatar } : {}),
    ...(resolvedUser ? { author: resolvedUser, handle: `@${resolvedUser}` } : {}),
    ...(paragraphs.length ? { paragraphs } : {}),
    ...(comments.length ? { comments } : {}),
    ...(includeRelated && related.length ? { related: related.slice(0, 9) } : {}),
  };
}

export async function readSyndicatedSocialEmbed(value, options = {}) {
  const includeIgRelated = options?.includeIgRelated !== false;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  let host = url.hostname.replace(/^(www|m|mobile)\./, '');
  if (['x.com', 'twitter.com'].includes(host)) {
    const id = url.pathname.match(/\/status\/(\d{1,24})(?:\/|$)/)?.[1];
    return id ? xMedia(id) : null;
  }
  if ((host === 'instagram.com' && /^\/share\//i.test(url.pathname)) || host === 'instagr.am') {
    const resolved = await resolveInstagramShareUrl(url.href);
    if (!resolved) return null;
    url = resolved;
    host = url.hostname.replace(/^(www|m|mobile)\./, '');
  }
  if (host === 'instagram.com') {
    const post = url.pathname.match(/^\/(?:([^/]+)\/)?(p|reel|reels)\/([\w-]{1,40})(?:\/|$)/i);
    if (post) {
      const hint = post[1] && !IG_RESERVED_PATHS.has(post[1].toLowerCase()) ? post[1] : '';
      return instagramMedia(post[2].toLowerCase() === 'reels' ? 'reel' : post[2].toLowerCase(), post[3], hint, includeIgRelated);
    }
    const prof = url.pathname.match(/^\/([A-Za-z0-9._]{1,40})\/?$/);
    if (prof && !IG_RESERVED_PATHS.has(prof[1].toLowerCase())) {
      return instagramProfileMedia(prof[1]);
    }
    return null;
  }
  return null;
}
