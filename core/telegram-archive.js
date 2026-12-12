import { setTimeout as delay } from 'node:timers/promises';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { Readable } from 'node:stream';
import { archiveKeys, sealArchive, openArchive } from './archive-crypto.js';
import { digest, signature } from './identity.js';

const CHUNK = 1024 * 1024;
const MAX_BACKUP = 64 * 1024 * 1024;
const fail = message => { throw Object.assign(Error(message), { status: 400 }); };
export class TelegramArchive {
  constructor(core) {
    this.core = core; this.progress = new Map(); this.pending = new Map(); this.running = new Map(); this.errors = new Map();
    this.abort = new AbortController(); this.active = false;
    this.changed = () => this.schedule();
  }
  start() { this.active = true; this.core.on('change', this.changed); this.schedule(); }
  async stop() {
    this.active = false; this.core.off('change', this.changed);
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear(); this.abort.abort();
    await Promise.allSettled([...this.running.values()]);
  }
  schedule() {
    if (!this.active || this.core.stopping) return;
    for (const status of this.snapshot()) {
      if (!status.automatic || !status.hasChanges || this.pending.has(status.channelId) || this.progress.has(status.channelId) || this.running.has(status.channelId)) continue;
      const wait = Math.max(1500, (this.errors.get(status.channelId)?.retryAt || 0) - Date.now());
      const timer = setTimeout(() => {
        this.pending.delete(status.channelId);
        if (!this.active || this.core.stopping) return;
        const current = this.snapshot().find(x => x.channelId === status.channelId);
        if (!current?.automatic || !current.hasChanges || this.progress.has(status.channelId)) return;
        const task = this.backup(status.channelId).catch(error => {
          if (!this.active || this.core.stopping) return;
          const attempts = (this.errors.get(status.channelId)?.attempts || 0) + 1;
          this.errors.set(status.channelId, { message: error.message, attempts, retryAt: Date.now() + Math.min(300000, 15000 * 2 ** Math.min(attempts - 1, 5)) });
        }).finally(() => { this.running.delete(status.channelId); if (this.active) { this.core.emit('change'); this.schedule(); } });
        this.running.set(status.channelId, task);
      }, wait);
      timer.unref?.(); this.pending.set(status.channelId, timer);
    }
  }
  configs() { return this.core.identity.private.telegramArchives ||= {}; }
  contentHash(channelId, files = this.core.state.files.filter(file => file.channelId === channelId), messages = this.core.state.messages.filter(message => !message.direct && message.channelId === channelId)) {
    return digest(JSON.stringify({ name: this.core.channel(channelId).name,
      files: files.map(file => [file.id, file.name, file.sha256]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      messages: messages.map(message => [message.id, message.text, message.author]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) }));
  }
  snapshot() {
    return Object.entries(this.configs()).filter(([channelId]) => this.core.state.channels.some(channel => channel.id === channelId))
      .map(([channelId, config]) => ({ channelId, archiveId: config.id, chatId: config.chatId,
        automatic: config.automatic !== false, error: this.errors.get(channelId)?.message || null, retryAt: this.errors.get(channelId)?.retryAt || null,
        configured: true, lastBackup: config.lastBackup || null, lastBackupSummary: config.lastBackupSummary || null,
        included: { files: this.core.state.files.filter(f=>f.channelId===channelId).length, messages: this.core.state.messages.filter(m=>!m.direct&&m.channelId===channelId).length, bytes: this.core.state.files.filter(f=>f.channelId===channelId).reduce((n,f)=>n+f.size,0) },
        hasChanges: !config.lastContentHash || config.lastContentHash !== this.contentHash(channelId),
        progress: this.progress.get(channelId) || null }));
  }
  async request(config, route, body, method = body ? 'POST' : 'GET', retries = 0) {
    const settings = this.core.remoteChat.settings();
    if (!settings.endpoint || !settings.accessKey) fail('Configurá primero la conexión remota de Vía.');
    const url = new URL(`/v1/telegram/${config.id}/${route}`, settings.endpoint);
    const data = body ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
    const at = String(Date.now()), nonce = crypto.randomUUID();
    const publicKey = crypto.createPublicKey(config.signingKey).export({ type: 'spki', format: 'der' }).toString('base64url');
    const headers = { authorization: `Bearer ${settings.accessKey}`, 'content-type': 'application/json',
      'content-length': String(data.length), 'x-via-public-key': publicKey, 'x-via-time': at, 'x-via-nonce': nonce,
      'x-via-signature': signature(config.signingKey, `via-telegram-v1\n${method}\n${url.pathname}\n${at}\n${nonce}\n${digest(data)}`) };
    const result = await fetch(url, { method, headers, body: method === 'GET' ? undefined : data, signal: AbortSignal.any([AbortSignal.timeout(120000), this.abort.signal]) });
    const value = await result.json();
    if (result.status === 429 && retries < 4 && Number.isInteger(value.retryAfter) && value.retryAfter > 0 && value.retryAfter <= 60) {
      await delay(value.retryAfter * 1000, undefined, { signal: this.abort.signal });
      return this.request(config, route, body, method, retries + 1);
    }
    if (!result.ok) throw Object.assign(Error(value.error || 'No se pudo contactar al archivo.'), { status: result.status });
    return value;
  }
  async configure(channelId, chatId) {
    this.core.channels.owned(channelId);
    let config = this.configs()[channelId];
    if (!config) {
      const signing = crypto.generateKeyPairSync('ed25519');
      config = { id: crypto.randomBytes(32).toString('hex'), ...archiveKeys(),
        signingKey: signing.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
    }
    await this.request(config, 'configure', { chatId: String(chatId) });
    this.configs()[channelId] = { ...config, chatId: String(chatId), automatic: true };
    await this.core.vault.save();
    this.core.emit('change');
    return { ready: true };
  }
  config(channelId) {
    const config = this.configs()[channelId];
    if (!config) fail('Activá el archivo de Telegram para este canal.');
    return config;
  }
  exportKey(channelId) {
    this.core.channels.owned(channelId);
    const config = this.config(channelId);
    return { format: 'via-archive-recovery-v1', archiveId: config.id, publicKey: config.publicKey,
      privateKey: config.privateKey, signingKey: config.signingKey };
  }
  async put(config, bytes) {
    const id = crypto.randomUUID();
    await this.request(config, 'records/' + id, sealArchive(config.publicKey, bytes, id));
    return id;
  }
  async get(config, id) {
    if (!/^[a-f0-9-]{36}$/.test(id)) fail('Referencia de bloque inválida.');
    return openArchive(config, await this.request(config, 'records/' + id), id);
  }
  async backup(channelId) {
    this.core.channels.owned(channelId);
    const config = this.config(channelId);
    if (this.progress.has(channelId)) fail('Ya hay una copia en curso.');
    const files = this.core.state.files.filter(file => file.channelId === channelId).map(file => ({ ...file }));
    if (files.length > 200) fail('Esta primera versión admite hasta 200 archivos por copia.');
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_BACKUP) fail('Esta primera versión admite hasta 64 MB por copia de canal.');
    const messages = JSON.parse(JSON.stringify(this.core.state.messages.filter(message => !message.direct && message.channelId === channelId)));
    const contentHash = this.contentHash(channelId, files, messages);
    const progress = { phase: 'files', completed: 0, total: files.reduce((sum, file) => sum + Math.ceil(file.size / CHUNK), 0) + 1 };
    this.progress.set(channelId, progress);
    this.core.emit('change');
    try {
      const chunkCache = {};
      const manifest = { version: 1, channel: { name: this.core.channel(channelId).name }, messages, files: [] };
      for (const file of files) {
        const cached = config.chunkCache?.[file.id];
        if (cached?.sha256 === file.sha256 && cached.size === file.size && Array.isArray(cached.chunks)) {
          chunkCache[file.id] = cached;
          manifest.files.push({ name: file.name, size: file.size, sha256: file.sha256, author: file.author, createdAt: file.createdAt, chunks: cached.chunks });
          progress.completed += Math.ceil(file.size / CHUNK); this.core.emit('change'); continue;
        }
        const handle = await fs.open(this.core.storedPath(file), 'r');
        const chunks = [], hash = crypto.createHash('sha256');
        try {
          let offset = 0;
          while (offset < file.size) {
            const buffer = Buffer.alloc(Math.min(CHUNK, file.size - offset));
            const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
            if (bytesRead !== buffer.length) fail('El archivo cambió durante la copia.');
            hash.update(buffer);
            chunks.push(await this.put(config, buffer));
            offset += bytesRead;
            progress.completed++;
            this.core.emit('change');
          }
        } finally { await handle.close(); }
        if (hash.digest('hex') !== file.sha256) fail('El archivo cambió durante la copia.');
        chunkCache[file.id] = { sha256: file.sha256, size: file.size, chunks };
        manifest.files.push({ name: file.name, size: file.size, sha256: file.sha256,
          author: file.author, createdAt: file.createdAt, chunks });
      }
      progress.phase = 'manifest';
      const manifestBytes = Buffer.from(JSON.stringify(manifest));
      if (manifestBytes.length > CHUNK) fail('El historial es demasiado grande para esta copia.');
      const manifestId = await this.put(config, manifestBytes);
      const snapshotId = crypto.randomUUID();
      await this.request(config, 'snapshots', { id: snapshotId, manifestId });
      const previous = { lastBackup: config.lastBackup, lastContentHash: config.lastContentHash, chunkCache: config.chunkCache, lastBackupSummary: config.lastBackupSummary };
      config.lastBackup = Date.now();
      config.lastBackupSummary = { id:snapshotId, files:files.length, messages:messages.length, bytes:files.reduce((n,f)=>n+f.size,0) };
      config.lastContentHash = contentHash;
      config.chunkCache = chunkCache;
      try { await this.core.vault.save(); }
      catch (error) { Object.assign(config, previous); throw error; }
      this.errors.delete(channelId);
      this.core.audit('Copia cifrada guardada en Telegram', this.core.channel(channelId).name);
      return { id: snapshotId, files: files.length, messages: messages.length };
    } finally { this.progress.delete(channelId); this.core.emit('change'); }
  }
  async versions(channelId) {
    this.core.channels.owned(channelId);
    return this.request(this.config(channelId),'snapshots');
  }
  async inspectVersion(channelId,snapshotId) {
    this.core.channels.owned(channelId);
    const config=this.config(channelId), snapshots=await this.versions(channelId);
    const snapshot=snapshots.find(s=>s.id===snapshotId);if(!snapshot)fail('No se encontró esa copia.');
    const manifest=JSON.parse((await this.get(config,snapshot.manifestId)).toString('utf8'));
    if(manifest.version!==1||!Array.isArray(manifest.files)||manifest.files.length>200||!Array.isArray(manifest.messages)||manifest.messages.length>10000)fail('Manifiesto inválido.');
    return { id:snapshot.id, at:snapshot.at, files:manifest.files.map(f=>({name:String(f.name),size:f.size,sha256:f.sha256})), messages:manifest.messages.length };
  }
  async restoreVersion(channelId,snapshotId) {
    return this.restore(this.exportKey(channelId),snapshotId);
  }
  recovery(value) {
    if (value?.format !== 'via-archive-recovery-v1' || !/^[a-f0-9]{64}$/.test(value.archiveId)) fail('Llave de recuperación inválida.');
    const privateKey = crypto.createPrivateKey(value.privateKey);
    const signing = crypto.createPrivateKey(value.signingKey);
    if (privateKey.asymmetricKeyType !== 'x25519' || signing.asymmetricKeyType !== 'ed25519' ||
      crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }) !== value.publicKey) fail('Las llaves de recuperación no coinciden.');
    return { id: value.archiveId, publicKey: value.publicKey, privateKey: value.privateKey, signingKey: value.signingKey };
  }
  async list(value) {
    return this.request(this.recovery(value), 'snapshots');
  }
  async restore(value, snapshotId) {
    const config = this.recovery(value);
    const snapshots = await this.request(config, 'snapshots');
    const snapshot = snapshots.find(item => item.id === snapshotId);
    if (!snapshot) fail('No se encontró esa copia.');
    const manifest = JSON.parse((await this.get(config, snapshot.manifestId)).toString('utf8'));
    if (manifest.version !== 1 || !Array.isArray(manifest.files) || manifest.files.length > 200 ||
        !Array.isArray(manifest.messages) || manifest.messages.length > 10000 ||
        manifest.files.reduce((sum, file) => sum + file.size, 0) > MAX_BACKUP) fail('Manifiesto inválido.');
    // Build a new private channel and roll it back if any file fails verification.
    const channel = await this.core.action('channel.create', { name: String(manifest.channel?.name || 'Canal') + ' (recuperado)' });
    try {
    for (const file of manifest.files) {
      if (!Number.isSafeInteger(file.size) || file.size < 0 || !Array.isArray(file.chunks) ||
          file.chunks.length !== Math.ceil(file.size / CHUNK) || !/^[a-f0-9]{64}$/.test(file.sha256)) fail('Archivo de la copia inválido.');
      const archive = this;
      async function* content() {
        for (const recordId of file.chunks) yield await archive.get(config, recordId);
      }
      await this.core.ingest(Readable.from(content()), { channelId: channel.id, name: file.name,
        size: file.size, sha256: file.sha256, author: String(file.author || 'Copia recuperada').slice(0, 60) });
    }
    for (const message of manifest.messages) {
      if (typeof message.text !== 'string' || !message.text.trim() || message.text.length > 4000 || !Number.isSafeInteger(message.at)) continue;
      this.core.state.messages.push({ id: crypto.randomUUID(), channelId: channel.id, text: message.text,
        author: String(message.author || 'Copia recuperada').slice(0, 60), at: message.at });
    }
    this.core.audit('Canal recuperado desde Telegram', channel.name);
    return { channelId: channel.id };
    } catch (error) {
      for (const file of this.core.state.files.filter(file => file.channelId === channel.id)) {
        await this.core.action('file.remove', { id: file.id });
      }
      this.core.state.channels = this.core.state.channels.filter(item => item.id !== channel.id);
      this.core.state.messages = this.core.state.messages.filter(message => message.channelId !== channel.id);
      this.core.save();
      this.core.emit('change');
      throw error;
    }
  }
}
