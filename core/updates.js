import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';

const MAX_APK = 300 * 1024 * 1024;
// The Android package the desktop hosts updates for (android/app/build.gradle); the phone only installs a manifest
// whose applicationId equals its own package name.
export const ANDROID_APPLICATION_ID = 'app.via';
const error = (message, status = 400) => Object.assign(new Error(message), { status });
export class AndroidUpdates {
  constructor(directory) { this.directory = path.join(directory, 'updates'); this.active = 0; this.publishing = false; }
  async current() {
    try {
      const m = JSON.parse(await fsp.readFile(path.join(this.directory, 'android.json'), 'utf8'));
      this.validate(m); const stat = await fsp.stat(path.join(this.directory, `${m.sha256}.apk`));
      if (!stat.isFile() || stat.size !== m.size) return null;
      return m;
    } catch { return null; }
  }
  validate(m) {
    if (m.schema !== 1 || m.platform !== 'android' || m.applicationId !== ANDROID_APPLICATION_ID
      || !Number.isSafeInteger(m.versionCode) || m.versionCode < 1 || m.versionCode > 2100000000
      || typeof m.versionName !== 'string' || !/^[\w.+-]{1,40}$/.test(m.versionName)
      || !/^[a-f0-9]{64}$/.test(m.sha256) || !Number.isSafeInteger(m.size) || m.size < 1 || m.size > MAX_APK)
      throw error('El manifiesto de actualización no es válido.');
  }
  async publish(manifestPath) {
    if (this.publishing) throw error('Ya se está preparando una actualización.', 409);
    this.publishing = true;
    let temporary;
    try {
      if (typeof manifestPath !== 'string' || !path.isAbsolute(manifestPath)) throw error('Elegí update.json generado al compilar Android.');
      const stat = await fsp.stat(manifestPath); if (!stat.isFile() || stat.size > 16384) throw error('Manifiesto inválido.');
      const source = JSON.parse(await fsp.readFile(manifestPath, 'utf8')); this.validate(source);
      if (typeof source.file !== 'string' || !/^[A-Za-z0-9._-]+\.apk$/.test(source.file)) throw error('Nombre de APK inválido.');
      const apk = path.join(path.dirname(manifestPath), source.file);
      const handle = await fsp.open(apk, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
      await fsp.mkdir(this.directory, { recursive: true, mode: 0o700 });
      temporary = path.join(this.directory, `${crypto.randomUUID()}.part`);
      const hash = crypto.createHash('sha256'); let size = 0;
      try {
        const apkStat = await handle.stat(); if (!apkStat.isFile() || apkStat.size !== source.size) throw error('El tamaño del APK no coincide.');
        const output = fs.createWriteStream(temporary, { flags: 'wx', mode: 0o600 });
        const input = handle.createReadStream({ autoClose: false });
        input.on('data', chunk => { hash.update(chunk); size += chunk.length; if (size > MAX_APK) input.destroy(error('APK demasiado grande.')); });
        await pipeline(input, output);
      } finally { await handle.close(); }
      if (size !== source.size || hash.digest('hex') !== source.sha256) throw error('El APK no coincide con su SHA-256. No se publicó.');
      const destination = path.join(this.directory, `${source.sha256}.apk`);
      await fsp.rename(temporary, destination); temporary = null;
      const manifest = { schema: 1, platform: 'android', applicationId: source.applicationId, versionCode: source.versionCode, versionName: source.versionName, sha256: source.sha256, size, publishedAt: Date.now(), notes: String(source.notes || '').slice(0, 800) };
      const staging = path.join(this.directory, 'android.json.tmp');
      await fsp.writeFile(staging, JSON.stringify(manifest), { mode: 0o600 });
      await fsp.rename(staging, path.join(this.directory, 'android.json'));
      // Keep only the current artifact. Existing open streams can finish on supported platforms.
      for (const name of await fsp.readdir(this.directory)) if (/^[a-f0-9]{64}\.apk$/.test(name) && name !== `${manifest.sha256}.apk`) await fsp.rm(path.join(this.directory, name), { force: true }).catch(() => {});
      return manifest;
    } finally { if (temporary) await fsp.rm(temporary, { force: true }).catch(() => {}); this.publishing = false; }
  }
  async withdraw() { await fsp.rm(path.join(this.directory, 'android.json'), { force: true }); }
  async serve(req, res, sha256) {
    const m = await this.current();
    if (!m || m.sha256 !== sha256) throw error('Esta actualización ya no está disponible. Buscá de nuevo.', 404);
    if (this.active >= 2) throw error('Hay otras descargas en curso. Reintentá en un momento.', 429);
    if (req.headers.range) throw error('Esta descarga no admite rangos.', 416);
    this.active++;
    try {
      res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-length': m.size, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      await pipeline(fs.createReadStream(path.join(this.directory, `${m.sha256}.apk`)), res);
    } finally { this.active--; }
  }
}
