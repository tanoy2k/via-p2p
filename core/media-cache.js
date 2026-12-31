import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { sanitizeUrl } from './link-preview.js';

export const MEDIA_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days for heavy video/media blobs
export const MAX_MEDIA_FILE_BYTES = 120 * 1024 * 1024; // 120 MiB per cached video
export const MAX_MEDIA_TOTAL_BYTES = 1536 * 1024 * 1024; // 1.5 GiB total heavy media cap
export const MAX_THUMB_BYTES = 4 * 1024 * 1024; // 4 MiB per thumbnail
export const MAX_PREVIEW_ENTRIES = 600;
const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;

const GENERIC_TITLES = new Set([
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

export function canonicalPreviewKey(rawUrl) {
  try {
    const clean = sanitizeUrl(String(rawUrl || '').trim());
    const u = new URL(clean);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    let href = u.href;
    if (href.endsWith('?')) href = href.slice(0, -1);
    return href;
  } catch {
    return '';
  }
}

export function isRichPreview(meta) {
  if (!meta || typeof meta !== 'object') return false;
  const title = String(meta.title || '').trim();
  const desc = String(meta.description || meta.desc || '').trim();
  const site = String(meta.site || '').trim();
  const url = String(meta.url || '').trim();
  if (
    meta.image
    || meta.localThumb
    || meta.videoUrl
    || meta.video
    || (Array.isArray(meta.media) && meta.media.length)
    || (Array.isArray(meta.slides) && meta.slides.length)
    || (Array.isArray(meta.related) && meta.related.length)
    || (Array.isArray(meta.episodes) && meta.episodes.length)
  ) {
    return true;
  }
  if (!title || title === url || title === site || GENERIC_TITLES.has(title)) return false;
  if (!desc && title.length < 6) return false;
  return true;
}

function hashKey(input) {
  return crypto.createHash('sha256').update(String(input || '')).digest('hex').slice(0, 16);
}

function extFromContentType(ct = '', url = '') {
  const lct = String(ct || '').toLowerCase();
  if (lct.includes('image/webp')) return 'webp';
  if (lct.includes('image/png')) return 'png';
  if (lct.includes('image/gif')) return 'gif';
  if (lct.includes('image/avif')) return 'avif';
  if (lct.includes('image/jpeg') || lct.includes('image/jpg')) return 'jpg';
  const m = String(url || '').match(/\.(jpg|jpeg|png|webp|gif|avif)(?:\?|$)/i);
  if (m) return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  return 'jpg';
}

function isSignedCdnExpired(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  const m = rawUrl.match(/[?&]oe=([0-9a-f]{7,10})(?:&|$)/i);
  if (!m) return false;
  const expSec = parseInt(m[1], 16);
  if (!Number.isFinite(expSec) || expSec <= 0) return false;
  return expSec * 1000 < Date.now() + 60_000;
}

function cleanCachedThumbUrl(rawUrl) {
  return String(rawUrl || '')
    .replace(/\\+u0026/gi, '&')
    .replace(/\\+u0025/gi, '%')
    .replace(/\\+%/g, '%')
    .replace(/&amp;/g, '&');
}

const imageFields = new Set(['thumb','src','image','poster','avatar','coverUrl']);
function storeImage(dir, value) {
  if (typeof value !== 'string' || !value.startsWith('data:image/') ||
      value.length > 4 * Math.ceil(MAX_THUMB_BYTES / 3) + 64) return value;
  const match = /^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) return value;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_THUMB_BYTES) return value;
  const name = crypto.createHash('sha256').update(bytes).digest('hex') + '.' + extFromContentType(match[1] === 'jpg' ? 'image/jpeg' : 'image/'+match[1]);
  const file = path.join(dir,name);
  if (!fs.existsSync(file)) {
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp,bytes,{mode:0o600});
    fs.renameSync(tmp,file);
  }
  return '/api/cache/thumb/' + name;
}

function compactImages(dir, object) {
  if (!object || typeof object !== 'object') return object;
  if (Array.isArray(object)) return object.map(item=>compactImages(dir,item));
  return Object.fromEntries(Object.entries(object).map(([key,value])=>{
    if (imageFields.has(key) && typeof value === 'string') {
      try { return [key,storeImage(dir,value)]; } catch { return [key,value]; }
    }
    return [key,compactImages(dir,value)];
  }));
}

// Scan the compact JSON written by flushSync in bounded chunks. latin1 is
// reversible byte-for-byte, even when a UTF-8 character straddles two reads.
function readIndex(file,dir) {
  const fd=fs.openSync(file,'r');
  const chunk=Buffer.allocUnsafe(512*1024);
  const pieces=[];
  const pattern=/"(thumb|src|image|poster|avatar|coverUrl)":"data:image\//g;
  let carry='', changed=false;
  try {
    for (;;) {
      const n=fs.readSync(fd,chunk);
      const data=carry+chunk.toString('latin1',0,n);
      let start=0, end=n ? Math.max(0,data.length-48) : data.length;
      pattern.lastIndex=0;
      for (let m; (m=pattern.exec(data)) && m.index<end;) {
        const finish=data.indexOf('"',pattern.lastIndex);
        if (finish<0 && n && data.length-m.index < 6*1024*1024) {end=m.index;break;}
        if (finish<0) break;
        const offset=m.index+m[1].length+4;
        const value=data.slice(offset,finish);
        let src;
        try { src=storeImage(dir,value); } catch { continue; }
        if (src===value) continue;
        changed=true;
        pieces.push(Buffer.from(data.slice(start,offset)+src,'latin1'));
        start=finish;
        end=Math.max(start,end);
        pattern.lastIndex=finish;
      }
      pieces.push(Buffer.from(data.slice(start,end),'latin1'));
      if (!n) break;
      carry=data.slice(end);
    }
  } finally { fs.closeSync(fd); }
  return {parsed:JSON.parse(Buffer.concat(pieces).toString('utf8')),changed};
}

export class MediaCache {
  constructor(dataDir, options = {}) {
    this.root = path.join(dataDir, 'cache');
    this.thumbsDir = path.join(this.root, 'thumbs');
    this.mediaDir = path.join(this.root, 'media');
    this.indexFile = path.join(this.root, 'previews.json');
    this.mediaTtlMs = Number(options.mediaTtlMs || MEDIA_TTL_MS);
    this.maxMediaFileBytes = Number(options.maxMediaFileBytes || MAX_MEDIA_FILE_BYTES);
    this.maxMediaTotalBytes = Number(options.maxMediaTotalBytes || MAX_MEDIA_TOTAL_BYTES);
    if (options.deferPreviews) {
      // Keep the index on disk until something actually needs preview metadata.
      Object.defineProperty(this, 'previews', { configurable:true, get: () => {
        Object.defineProperty(this, 'previews', {value:new Map(),writable:true,configurable:true});
        this._loadIndex();
        return this.previews;
      }});
    } else this.previews = new Map();
    this.thumbInFlight = new Set();
    this.mediaInFlight = new Set();
    this.saveTimer = null;

    fs.mkdirSync(this.thumbsDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(this.mediaDir, { recursive: true, mode: 0o700 });
    if (!options.deferPreviews) this._loadIndex();
    this.purgeExpiredMedia();
    this._purgeTimer = setInterval(() => this.purgeExpiredMedia(), PURGE_INTERVAL_MS);
    this._purgeTimer.unref?.();
  }

  close() {
    if (this._purgeTimer) clearInterval(this._purgeTimer);
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.flushSync();
    }
  }

  _loadIndex() {
    try {
      if (!fs.existsSync(this.indexFile)) return;
      const {parsed,changed} = readIndex(this.indexFile,this.thumbsDir);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [k, v] of Object.entries(parsed)) {
        if (!v || typeof v !== 'object') continue;
        this.previews.set(k, v);
      }
      if (changed) this.flushSync();
    } catch {}
  }

  _scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSync();
    }, 350);
    this.saveTimer.unref?.();
  }

  flushSync() {
    try {
      const entries = [...this.previews.entries()]
        .sort((a, b) => Number(b[1].accessedAt || b[1].updatedAt || 0) - Number(a[1].accessedAt || a[1].updatedAt || 0))
        .slice(0, MAX_PREVIEW_ENTRIES);
      this.previews = new Map(entries);
      const tmp = `${this.indexFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(entries)), { mode: 0o600 });
      fs.renameSync(tmp, this.indexFile);
    } catch {}
  }

  getPreview(rawUrl) {
    const key = canonicalPreviewKey(rawUrl);
    if (!key) return null;
    const hit = this.previews.get(key);
    if (!hit) return null;
    // Invalidate cached social entries whose signed IG/FB CDN video or related thumbs have expired (&oe=<hex>)
    const firstVid = hit.videoUrl || (Array.isArray(hit.media) ? hit.media.find(m => m && (m.kind === 'video' || m.kind === 'player') && m.src)?.src : '');
    if (firstVid && isSignedCdnExpired(firstVid)) {
      const cachedVideoPath = this.getMediaPath?.(firstVid);
      if (!cachedVideoPath) return null;
    }
    const relList = Array.isArray(hit.related) ? hit.related : (Array.isArray(hit.reader?.related) ? hit.reader.related : []);
    if (relList.length && relList.some(r => r?.thumb && (isSignedCdnExpired(r.thumb) || /\([^)]*$/.test(String(r.thumb))))) {
      return null;
    }
    hit.accessedAt = Date.now();
    // Prefer local persisted thumbnail if file exists on disk
    let image = hit.image || '';
    if (hit.thumbFile && fs.existsSync(path.join(this.thumbsDir, hit.thumbFile))) {
      image = `/api/cache/thumb/${hit.thumbFile}`;
    } else if (image && isSignedCdnExpired(image)) {
      return null;
    }
    const cleanedRelated = relList.length
      ? relList.map(r => (r?.thumb ? { ...r, thumb: cleanCachedThumbUrl(r.thumb) } : r))
      : hit.related;
    return {
      ...hit,
      image,
      ...(cleanedRelated ? { related: cleanedRelated } : {}),
      _fromDiskCache: true,
    };
  }

  savePreview(rawUrl, payload) {
    const key = canonicalPreviewKey(rawUrl || payload?.url);
    if (!key || !isRichPreview(payload)) return null;
    const prev = this.previews.get(key) || {};
    const now = Date.now();
    const firstMediaVideo = Array.isArray(payload.media)
      ? payload.media.find(m => m && (m.kind === 'video' || m.kind === 'player') && m.src)?.src || ''
      : '';
    const firstMediaImg = Array.isArray(payload.media)
      ? payload.media.find(m => m && (m.poster || (m.kind === 'image' && m.src)))?.poster
        || payload.media.find(m => m && m.kind === 'image' && m.src)?.src
        || ''
      : '';
    const remoteImage = (typeof payload.coverUrl === 'string' && /^https?:\/\//i.test(payload.coverUrl))
      ? payload.coverUrl
      : ((typeof payload.image === 'string' && /^https?:\/\//i.test(payload.image))
        ? payload.image
        : (firstMediaImg && /^https?:\/\//i.test(firstMediaImg) ? firstMediaImg : (prev.remoteImage || '')));
    // If payload.image (or first media image) is a data:image/*;base64,... URI, persist it straight to cache/thumbs/
    let thumbFile = prev.thumbFile || '';
    const dataImgSrc = (typeof payload.image === 'string' && payload.image.startsWith('data:image/'))
      ? payload.image
      : (typeof firstMediaImg === 'string' && firstMediaImg.startsWith('data:image/') ? firstMediaImg : '');
    if (dataImgSrc && (!thumbFile || !fs.existsSync(path.join(this.thumbsDir, thumbFile)))) {
      const dm = /^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/=]+)$/i.exec(dataImgSrc);
      if (dm) {
        try {
          const buf = Buffer.from(dm[2], 'base64');
          if (buf.length > 0 && buf.length <= MAX_THUMB_BYTES) {
            const ext = dm[1].toLowerCase() === 'jpeg' ? 'jpg' : dm[1].toLowerCase();
            const fileName = `${hashKey(key)}.${ext}`;
            const fullPath = path.join(this.thumbsDir, fileName);
            const tmp = `${fullPath}.${process.pid}.tmp`;
            fs.writeFileSync(tmp, buf, { mode: 0o600 });
            fs.renameSync(tmp, fullPath);
            thumbFile = fileName;
          }
        } catch {}
      }
    }
    const nextImage = thumbFile
      ? `/api/cache/thumb/${thumbFile}`
      : (payload.image && !String(payload.image).startsWith('data:')
        ? payload.image
        : (remoteImage || prev.image || ''));
    const nextVideo = payload.videoUrl || payload.video || firstMediaVideo || prev.videoUrl || '';

    const merged = compactImages(this.thumbsDir,{
      url: key,
      site: payload.site || prev.site || '',
      author: payload.author || payload.reader?.author || prev.author || '',
      handle: payload.handle || payload.reader?.handle || prev.handle || '',
      title: payload.title || prev.title || '',
      description: payload.description || payload.desc || prev.description || '',
      image: nextImage,
      remoteImage,
      thumbFile,
      avatar: (payload.avatar && !String(payload.avatar).startsWith('data:')) ? payload.avatar : (prev.avatar || ''),
      hasVideo: Boolean(payload.hasVideo || nextVideo || prev.hasVideo),
      duration: Number(payload.duration || prev.duration || 0) || 0,
      videoUrl: nextVideo,
      embedUrl: payload.embedUrl || prev.embedUrl || '',
      qualities: Array.isArray(payload.qualities) && payload.qualities.length ? payload.qualities.slice(0, 6) : (prev.qualities || []),
      subtitles: Array.isArray(payload.subtitles) && payload.subtitles.length ? payload.subtitles.slice(0, 6) : (prev.subtitles || []),
      heatmap: Array.isArray(payload.heatmap) && payload.heatmap.length >= 6 ? payload.heatmap : (prev.heatmap || []),
      episodes: Array.isArray(payload.episodes) && payload.episodes.length ? payload.episodes.slice(0, 12) : (prev.episodes || []),
      media: Array.isArray(payload.media) && payload.media.length ? payload.media.slice(0, 12) : (prev.media || []),
      related: Array.isArray(payload.related) && payload.related.length
        ? payload.related.slice(0, 12).map(r => (r?.thumb ? { ...r, thumb: cleanCachedThumbUrl(r.thumb) } : r))
        : (prev.related || []),
      reader: payload.reader || prev.reader || null,
      date: payload.date || prev.date || null,
      updatedAt: now,
      accessedAt: now,
    });
    this.previews.set(key, merged);
    this._scheduleSave();

    // Persist thumbnail locally so it survives CDN token expiry & 3-day video purges
    if (remoteImage && (!merged.thumbFile || !fs.existsSync(path.join(this.thumbsDir, merged.thumbFile)))) {
      void this._cacheThumbnail(key, remoteImage);
    }
    return merged;
  }

  async _cacheThumbnail(previewKey, imgUrl) {
    if (!imgUrl || !/^https?:\/\//i.test(imgUrl) || this.thumbInFlight.has(previewKey)) return;
    this.thumbInFlight.add(previewKey);
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 8000);
    try {
      const res = await fetch(imgUrl, {
        redirect: 'follow',
        signal: ac.signal,
        headers: {
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
          accept: 'image/avif,image/webp,image/png,image/jpeg,*/*',
        },
      });
      if (!res.ok) return;
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.startsWith('image/')) return;
      const cl = Number(res.headers.get('content-length') || 0);
      if (cl > MAX_THUMB_BYTES) return;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || buf.length > MAX_THUMB_BYTES) return;
      const ext = extFromContentType(ct, imgUrl);
      const fileName = `${hashKey(previewKey)}.${ext}`;
      const fullPath = path.join(this.thumbsDir, fileName);
      const tmp = `${fullPath}.${process.pid}.tmp`;
      await fsp.writeFile(tmp, buf, { mode: 0o600 });
      await fsp.rename(tmp, fullPath);
      const entry = this.previews.get(previewKey);
      if (entry) {
        entry.thumbFile = fileName;
        this._scheduleSave();
      }
    } catch {} finally {
      clearTimeout(t);
      this.thumbInFlight.delete(previewKey);
    }
  }

  getThumbPath(fileName) {
    if (typeof fileName !== 'string' || !/^(?:(?:ag|usr)_[a-z0-9]{16}|[a-f0-9]{16}|[a-f0-9]{64})\.(?:jpg|jpeg|png|webp|gif|avif)$/i.test(fileName)) return null;
    const full = path.join(this.thumbsDir, fileName);
    return fs.existsSync(full) ? full : null;
  }

  _mediaPaths(mediaUrl) {
    const h = hashKey(mediaUrl);
    return {
      hash: h,
      filePath: path.join(this.mediaDir, `${h}.mp4`),
      metaPath: path.join(this.mediaDir, `${h}.meta.json`),
    };
  }

  getMediaEntry(mediaUrl, now = Date.now()) {
    const { filePath, metaPath } = this._mediaPaths(mediaUrl);
    if (!fs.existsSync(filePath) || !fs.existsSync(metaPath)) return null;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const createdAt = Number(meta.createdAt || 0);
      if (!createdAt || now - createdAt > this.mediaTtlMs) {
        fs.rmSync(filePath, { force: true });
        fs.rmSync(metaPath, { force: true });
        return null;
      }
      const stat = fs.statSync(filePath);
      if (!stat.size) return null;
      return {
        filePath,
        size: stat.size,
        contentType: meta.contentType || 'video/mp4',
        createdAt,
      };
    } catch {
      return null;
    }
  }

  saveMediaBufferSync(mediaUrl, buffer, contentType = 'video/mp4', createdAt = Date.now()) {
    if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > this.maxMediaFileBytes) return false;
    const { filePath, metaPath } = this._mediaPaths(mediaUrl);
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, buffer, { mode: 0o600 });
    fs.renameSync(tmp, filePath);
    fs.writeFileSync(metaPath, JSON.stringify({
      url: mediaUrl,
      contentType,
      size: buffer.length,
      createdAt,
      accessedAt: createdAt,
    }), { mode: 0o600 });
    return true;
  }

  warmMedia(mediaUrl, headers = {}) {
    if (!mediaUrl || !/^https:\/\//i.test(mediaUrl)) return;
    if (this.mediaInFlight.has(mediaUrl) || this.getMediaEntry(mediaUrl)) return;
    this.mediaInFlight.add(mediaUrl);
    (async () => {
      const { filePath, metaPath } = this._mediaPaths(mediaUrl);
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      const ac = new AbortController();
      const connectTimer = setTimeout(() => ac.abort(), 15000);
      let ws = null;
      try {
        const res = await fetch(mediaUrl, {
          redirect: 'follow',
          signal: ac.signal,
          headers: {
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
            accept: '*/*',
            ...headers,
          },
        });
        clearTimeout(connectTimer);
        if (!res.ok || !res.body) return;
        const cl = Number(res.headers.get('content-length') || 0);
        if (cl > this.maxMediaFileBytes) return;
        const ct = res.headers.get('content-type') || 'video/mp4';
        ws = fs.createWriteStream(tmp, { mode: 0o600 });
        let written = 0;
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          written += value.length;
          if (written > this.maxMediaFileBytes) {
            try { reader.cancel(); } catch {}
            ws.destroy();
            fs.rmSync(tmp, { force: true });
            return;
          }
          if (!ws.write(value)) await new Promise(r => ws.once('drain', r));
        }
        await new Promise((resolve, reject) => { ws.end(err => (err ? reject(err) : resolve())); });
        if (written > 0) {
          fs.renameSync(tmp, filePath);
          const now = Date.now();
          fs.writeFileSync(metaPath, JSON.stringify({
            url: mediaUrl,
            contentType: ct,
            size: written,
            createdAt: now,
            accessedAt: now,
          }), { mode: 0o600 });
        } else {
          fs.rmSync(tmp, { force: true });
        }
      } catch {
        try { ws?.destroy(); } catch {}
        fs.rmSync(tmp, { force: true });
      } finally {
        clearTimeout(connectTimer);
        this.mediaInFlight.delete(mediaUrl);
      }
    })();
  }

  /**
   * Settings → "Limpiar caché de vistas previas": drops every saved link preview, thumbnail and cached video.
   * Returns how many files were removed.
   */
  clearAll() {
    let removed = 0;
    this.previews.clear();
    for (const dir of [this.thumbsDir, this.mediaDir]) {
      let names = [];
      try { names = fs.readdirSync(dir); } catch {}
      for (const name of names) {
        try { fs.rmSync(path.join(dir, name), { force: true, recursive: true }); removed++; } catch {}
      }
    }
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    this.flushSync();
    return { removed };
  }

  /**
   * Purges heavy media blobs older than 3 days (or exceeding maxMediaTotalBytes).
   * NEVER deletes thumbnails (thumbsDir) or preview metadata (previews.json).
   */
  purgeExpiredMedia(now = Date.now()) {
    let purgedCount = 0;
    try {
      const files = fs.readdirSync(this.mediaDir);
      const active = [];
      for (const f of files) {
        const full = path.join(this.mediaDir, f);
        if (f.endsWith('.tmp')) {
          try {
            const st = fs.statSync(full);
            if (now - st.mtimeMs > 60 * 60 * 1000) fs.rmSync(full, { force: true });
          } catch {}
          continue;
        }
        if (!f.endsWith('.meta.json')) continue;
        const base = f.slice(0, -'.meta.json'.length);
        const mp4Path = path.join(this.mediaDir, `${base}.mp4`);
        try {
          const meta = JSON.parse(fs.readFileSync(full, 'utf8'));
          const createdAt = Number(meta.createdAt || 0);
          if (!createdAt || now - createdAt > this.mediaTtlMs || !fs.existsSync(mp4Path)) {
            fs.rmSync(mp4Path, { force: true });
            fs.rmSync(full, { force: true });
            purgedCount++;
          } else {
            const st = fs.statSync(mp4Path);
            active.push({ mp4Path, metaPath: full, size: st.size, accessedAt: Number(meta.accessedAt || createdAt) });
          }
        } catch {
          fs.rmSync(mp4Path, { force: true });
          fs.rmSync(full, { force: true });
          purgedCount++;
        }
      }
      // Enforce total disk cap (LRU)
      let total = active.reduce((acc, it) => acc + it.size, 0);
      if (total > this.maxMediaTotalBytes) {
        active.sort((a, b) => a.accessedAt - b.accessedAt);
        for (const it of active) {
          if (total <= this.maxMediaTotalBytes) break;
          fs.rmSync(it.mp4Path, { force: true });
          fs.rmSync(it.metaPath, { force: true });
          total -= it.size;
          purgedCount++;
        }
      }
    } catch {}
    return purgedCount;
  }
}
