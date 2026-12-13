import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MAX_TELEGRAM_GIFS = 255;

async function findTelegramMediaDirs() {
  const dirs = [];
  const home = os.homedir();
  const baseAppStore = path.join(home, 'Library', 'Group Containers', '6N38VWS5BX.ru.keepcoder.Telegram', 'appstore');
  try {
    const entries = await fs.readdir(baseAppStore, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && e.name.startsWith('account-')) {
        dirs.push(path.join(baseAppStore, e.name, 'postbox', 'media'));
      }
    }
  } catch {}
  return dirs;
}

async function isSilentMp4Gif(filePath, size) {
  if (size < 12 * 1024 || size > 2.6 * 1024 * 1024) return false;
  let fh;
  try {
    fh = await fs.open(filePath, 'r');
    const head = Buffer.alloc(16);
    await fh.read(head, 0, 16, 0);
    // MP4 ftyp box check
    if (head.subarray(4, 8).toString('ascii') !== 'ftyp') return false;
    // Check tail/head for 'soun' (audio track) — Telegram GIFs are silent MP4s without 'soun'
    const probeLen = Math.min(size, 65536);
    const tail = Buffer.alloc(probeLen);
    await fh.read(tail, 0, probeLen, Math.max(0, size - probeLen));
    if (tail.includes(Buffer.from('soun'))) return false;
    return true;
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {});
  }
}

export async function listLocalTelegramGifs(limit = MAX_TELEGRAM_GIFS) {
  const max = Math.max(1, Math.min(MAX_TELEGRAM_GIFS, Number(limit) || MAX_TELEGRAM_GIFS));
  const dirs = await findTelegramMediaDirs();
  const candidates = [];
  for (const dir of dirs) {
    let entries = [];
    try { entries = await fs.readdir(dir); } catch { continue; }
    for (const name of entries) {
      if (!name.startsWith('telegram-cloud-document-') || /partial|thumb/i.test(name)) continue;
      const full = path.join(dir, name);
      try {
        const st = await fs.stat(full);
        if (st.isFile() && st.size >= 12 * 1024 && st.size <= 2.6 * 1024 * 1024) {
          candidates.push({ name, full, size: st.size, lastUsedMs: Math.max(st.atimeMs, st.mtimeMs), mtimeMs: st.mtimeMs });
        }
      } catch {}
    }
  }
  candidates.sort((a, b) => (b.lastUsedMs - a.lastUsedMs) || (b.mtimeMs - a.mtimeMs));
  const items = [];
  const seenHashes = new Set();
  for (const c of candidates) {
    if (items.length >= max) break;
    if (!(await isSilentMp4Gif(c.full, c.size))) continue;
    try {
      const buf = await fs.readFile(c.full);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      if (seenHashes.has(hash)) continue;
      seenHashes.add(hash);
      items.push({
        id: c.name,
        hash: hash.slice(0, 16),
        title: 'GIF de Telegram',
        filePath: c.full,
        size: c.size,
        mtimeMs: c.lastUsedMs,
        isVideo: true,
      });
    } catch {}
  }
  return items;
}

export async function resolveLocalTelegramGifPath(fileName) {
  if (!/^telegram-cloud-document-[A-Za-z0-9_-]+$/.test(String(fileName || ''))) return '';
  const dirs = await findTelegramMediaDirs();
  for (const dir of dirs) {
    const full = path.join(dir, fileName);
    try {
      const st = await fs.stat(full);
      if (st.isFile()) return full;
    } catch {}
  }
  return '';
}
