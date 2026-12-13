import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const MAGIC_BACKUP = Buffer.from('VIA-BACKUP-1\0');

export function defaultCloudPaths() {
  const home = os.homedir();
  const icloud = path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'ViaBackup');
  const gdriveMac = path.join(home, 'Google Drive', 'My Drive', 'ViaBackup');
  const gdriveMacCloudStorage = path.join(home, 'Library', 'CloudStorage');
  return {
    icloud,
    gdriveMac,
    gdriveMacCloudStorage,
  };
}

export class BackupVault {
  constructor(core) {
    this.core = core;
    this.timer = null;
  }

  config() {
    this.core.state.preferences ||= {};
    this.core.state.preferences.backup ||= {
      enabled: false,
      provider: 'icloud',
      customPath: '',
      scope: 'text', // 'text' | 'media' | 'all'
      lastBackupAt: null,
      lastBackupBytes: 0,
      lastBackupSummary: '',
    };
    return this.core.state.preferences.backup;
  }

  async resolveDestination() {
    const cfg = this.config();
    if (!cfg.enabled) return null;
    if (cfg.provider === 'custom' && cfg.customPath) {
      await fs.mkdir(cfg.customPath, { recursive: true });
      return cfg.customPath;
    }
    const paths = defaultCloudPaths();
    if (cfg.provider === 'icloud') {
      try {
        await fs.mkdir(paths.icloud, { recursive: true });
        return paths.icloud;
      } catch {
        return null;
      }
    }
    if (cfg.provider === 'gdrive') {
      try {
        await fs.mkdir(paths.gdriveMac, { recursive: true });
        return paths.gdriveMac;
      } catch {
        return null;
      }
    }
    return null;
  }

  // Identity v2: backups are encrypted with the ACCOUNT key, so any device of the account (e.g. one just
  // recovered with phrase + authenticator) can restore them. Older backups used this device's own key.
  encryptionKey() {
    const account = this.core.identity.private.account?.privateKey;
    if (account) {
      const der = crypto.createPrivateKey(account).export({ type: 'pkcs8', format: 'der' });
      return Buffer.from(crypto.hkdfSync('sha256', der, Buffer.alloc(0), 'via-backup-v2', 32));
    }
    return this.legacyKey();
  }

  legacyKey() {
    const pubKey = this.core.identity.public.publicKey;
    const signKey = this.core.identity.private.signingKey;
    return crypto.createHash('sha256').update(`${pubKey}:${signKey}:VIA_BACKUP_ROOT`).digest();
  }

  encrypt(payloadBuffer) {
    const key = this.encryptionKey();
    const nonce = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(MAGIC_BACKUP);
    const encrypted = Buffer.concat([cipher.update(payloadBuffer), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([MAGIC_BACKUP, nonce, tag, encrypted]);
  }

  decrypt(packedBuffer) {
    if (packedBuffer.length < MAGIC_BACKUP.length + 28) throw new Error('Archivo de respaldo dañado o incompleto.');
    if (!packedBuffer.subarray(0, MAGIC_BACKUP.length).equals(MAGIC_BACKUP)) {
      throw new Error('Formato de respaldo no reconocido o incompatible.');
    }
    const key = this.encryptionKey();
    let offset = MAGIC_BACKUP.length;
    const nonce = packedBuffer.subarray(offset, offset + 12);
    offset += 12;
    const tag = packedBuffer.subarray(offset, offset + 16);
    offset += 16;
    const cipherText = packedBuffer.subarray(offset);

    const open = (k) => {
      const decipher = crypto.createDecipheriv('aes-256-gcm', k, nonce);
      decipher.setAAD(MAGIC_BACKUP);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(cipherText), decipher.final()]);
    };
    try { return open(key); } catch (error) {
      const legacy = this.legacyKey();
      if (legacy.equals(key)) throw error;
      return open(legacy);
    }
  }

  async buildSnapshot() {
    const cfg = this.config();
    const scope = cfg.scope || 'text';
    const state = this.core.state;

    // Filter messages
    const messages = (state.messages || []).map(m => ({
      id: m.id,
      text: m.text,
      at: m.at,
      author: m.author,
      peerId: m.peerId,
      channelId: m.channelId,
      status: m.status,
      kind: m.kind,
      direction: m.direction,
    }));

    // Filter files and their payloads according to scope and exclusion
    const candidateFiles = (state.files || []).filter(f => !f.excludeFromBackup);
    const fileEntries = [];

    const isImage = file => /\.(png|jpe?g|gif|webp|avif|heic|bmp)$/i.test(file.name || '');

    for (const f of candidateFiles) {
      let includeBytes = false;
      if (scope === 'all') {
        includeBytes = true;
      } else if (scope === 'media' && isImage(f) && f.size <= 25 * 1024 * 1024) {
        includeBytes = true;
      }

      let dataBase64 = null;
      if (includeBytes) {
        try {
          const filePath = path.join(this.core.directory, 'files', f.id);
          const buf = await fs.readFile(filePath);
          dataBase64 = buf.toString('base64');
        } catch {}
      }

      fileEntries.push({
        id: f.id,
        name: f.name,
        size: f.size,
        sha256: f.sha256,
        createdAt: f.createdAt,
        channelId: f.channelId,
        data: dataBase64,
      });
    }

    const peers = (state.peers || []).map(p => ({
      id: p.id,
      name: p.name,
      chatAlias: p.chatAlias,
      chatIdentity: p.chatIdentity,
      platform: p.platform,
      publicKey: p.publicKey,
      cert: p.cert,
      host: p.host,
      port: p.port,
      fingerprint: p.fingerprint,
      via: p.via,
      relay: p.relay,
      anonymous: Boolean(p.anonymous),
      addedAt: p.addedAt || Date.now(),
    }));

    const payload = {
      version: 2,
      createdAt: Date.now(),
      network: this.core.network === 'canary' ? 'canary' : 'production',
      ownerId: this.core.identity.public.id,
      ownerName: this.core.identity.public.name,
      chatIdentity: state.chatIdentity || {},
      chatPreferences: state.chatPreferences || {},
      peers,
      messages,
      channels: state.channels || [],
      files: fileEntries,
    };

    return JSON.stringify(payload);
  }

  async listBackups(customDir = '') {
    const cfg = this.config();
    const candidates = [];
    if (customDir) {
      candidates.push(path.resolve(String(customDir).trim()));
    } else {
      const configured = await this.resolveDestination();
      if (configured) candidates.push(configured);
      const defaults = defaultCloudPaths();
      for (const fallback of [cfg.customPath, defaults.icloud, defaults.gdriveMac]) {
        if (fallback && !candidates.includes(fallback)) candidates.push(fallback);
      }
    }

    const found = [];
    const seenPaths = new Set();
    for (const dir of candidates) {
      let entries;
      try {
        entries = await fs.readdir(dir);
      } catch {
        continue;
      }
      for (const name of entries) {
        if (!name.endsWith('.viavault')) continue;
        const full = path.join(dir, name);
        if (seenPaths.has(full)) continue;
        try {
          const st = await fs.lstat(full);
          if (!st.isFile() || st.isSymbolicLink()) continue;
          seenPaths.add(full);
          found.push({
            name,
            path: full,
            size: st.size,
            updatedAt: st.mtimeMs,
          });
        } catch {}
      }
    }
    return found.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async restoreLatest(explicitFilePath = '') {
    let target = String(explicitFilePath || '').trim();
    if (target) {
      target = path.resolve(target);
      if (!target.endsWith('.viavault')) {
        throw new Error('Elegí un archivo de respaldo válido (.viavault).');
      }
      const st = await fs.lstat(target).catch(() => null);
      if (!st || !st.isFile() || st.isSymbolicLink()) {
        throw new Error('No se pudo leer el archivo .viavault indicado.');
      }
    } else {
      const backups = await this.listBackups();
      if (!backups.length) {
        throw new Error('No se encontró ningún archivo .viavault en la carpeta de respaldo.');
      }
      target = backups[0].path;
    }
    return this.restoreFromFile(target);
  }

  async runBackup() {
    const destination = await this.resolveDestination();
    if (!destination) return null;

    const snapshotJson = await this.buildSnapshot();
    const rawBuffer = Buffer.from(snapshotJson, 'utf8');
    const encrypted = this.encrypt(rawBuffer);

    const filename = `via-vault-backup-${this.core.identity.public.id.slice(0, 8)}.viavault`;
    const targetFile = path.join(destination, filename);
    const tmpFile = `${targetFile}.tmp`;

    await fs.writeFile(tmpFile, encrypted);
    await fs.rename(tmpFile, targetFile);

    const cfg = this.config();
    cfg.lastBackupAt = Date.now();
    cfg.lastBackupBytes = encrypted.length;
    cfg.lastBackupSummary = `${(encrypted.length / 1024).toFixed(1)} KB cifrados en ${cfg.provider}`;
    await this.core.vault?.save();

    return {
      destination: targetFile,
      bytes: encrypted.length,
      summary: cfg.lastBackupSummary,
    };
  }

  async restoreFromFile(filePath) {
    const encrypted = await fs.readFile(filePath);
    const decryptedBuf = this.decrypt(encrypted);
    const payload = JSON.parse(decryptedBuf.toString('utf8'));
    if ((payload.network === 'canary' ? 'canary' : 'production') !== (this.core.network === 'canary' ? 'canary' : 'production')) {
      throw Object.assign(new Error('Esta copia es de otra red (real o de pruebas): no se restaura acá.'), { status: 403, code: 'NETWORK_MISMATCH' });
    }

    // Restore profile handle/name if missing locally
    if (payload.chatIdentity && typeof payload.chatIdentity === 'object') {
      this.core.state.chatIdentity ||= {};
      if (!this.core.state.chatIdentity.handle && payload.chatIdentity.handle) {
        this.core.state.chatIdentity = {
          ...payload.chatIdentity,
          ...this.core.state.chatIdentity,
          handle: this.core.state.chatIdentity.handle || payload.chatIdentity.handle,
          person: this.core.state.chatIdentity.person || payload.chatIdentity.person || '',
          device: this.core.state.chatIdentity.device || payload.chatIdentity.device || '',
        };
      }
    }

    // Restore paired peers & per-peer preferences (skip self)
    this.core.state.peers ||= [];
    this.core.state.chatPreferences ||= {};
    const selfId = this.core.identity.public.id;
    const selfPub = this.core.identity.public.publicKey;
    const existingPeerIds = new Set(this.core.state.peers.map(p => p.id));
    const existingPeerKeys = new Set(this.core.state.peers.map(p => p.publicKey).filter(Boolean));
    let restoredPeers = 0;

    for (const p of payload.peers || []) {
      if (!p || !p.id || !p.publicKey) continue;
      if (p.id === selfId || p.publicKey === selfPub) continue;
      if (existingPeerIds.has(p.id) || existingPeerKeys.has(p.publicKey)) continue;
      this.core.state.peers.push(p);
      existingPeerIds.add(p.id);
      existingPeerKeys.add(p.publicKey);
      if (payload.chatPreferences?.[p.id]) {
        this.core.state.chatPreferences[p.id] = {
          ...payload.chatPreferences[p.id],
          ...(this.core.state.chatPreferences[p.id] || {}),
        };
      }
      restoredPeers++;
    }

    // Restore channels (remap duplicate system Vía Messenger/General channel ID to avoid duplicates)
    this.core.state.channels ||= [];
    const existingChannelIds = new Set(this.core.state.channels.map(c => c.id));
    const existingGeneral = this.core.state.channels.find(c => c.systemGeneral && !c.remote);
    const channelIdRemap = new Map();
    let restoredChannels = 0;
    for (const ch of payload.channels || []) {
      if (!ch || !ch.id || ch.id === 'personal' || existingChannelIds.has(ch.id)) continue;
      if (ch.systemGeneral && (ch.name === 'Vía Messenger' || ch.name === 'General') && !ch.remote && existingGeneral) {
        channelIdRemap.set(ch.id, existingGeneral.id);
        continue;
      }
      this.core.state.channels.push(ch);
      existingChannelIds.add(ch.id);
      restoredChannels++;
    }

    // Reconstruct state messages
    this.core.state.messages ||= [];
    const existingMsgIds = new Set(this.core.state.messages.map(m => m.id));
    let restoredMessages = 0;
    for (const msg of payload.messages || []) {
      if (msg?.id && !existingMsgIds.has(msg.id)) {
        const mappedChannel = msg.channelId ? (channelIdRemap.get(msg.channelId) || msg.channelId) : msg.channelId;
        this.core.state.messages.push(mappedChannel !== msg.channelId ? { ...msg, channelId: mappedChannel } : msg);
        existingMsgIds.add(msg.id);
        restoredMessages++;
      }
    }
    this.core.state.messages.sort((a, b) => (a.at || 0) - (b.at || 0));

    // Reconstruct files
    this.core.state.files ||= [];
    const existingFileIds = new Set(this.core.state.files.map(f => f.id));
    let restoredFiles = 0;
    const filesDir = path.join(this.core.directory, 'files');
    await fs.mkdir(filesDir, { recursive: true });

    for (const f of payload.files || []) {
      if (f?.id && !existingFileIds.has(f.id)) {
        this.core.state.files.push({
          id: f.id,
          name: f.name,
          size: f.size,
          sha256: f.sha256,
          createdAt: f.createdAt,
          channelId: f.channelId ? (channelIdRemap.get(f.channelId) || f.channelId) : f.channelId,
        });
        existingFileIds.add(f.id);
        if (f.data) {
          try {
            await fs.writeFile(path.join(filesDir, f.id), Buffer.from(f.data, 'base64'));
          } catch {}
        }
        restoredFiles++;
      }
    }

    this.core.save?.();
    await this.core.vault?.save();
    this.core.emit('change');

    return {
      restoredPeers,
      restoredChannels,
      restoredMessages,
      restoredFiles,
    };
  }
}
