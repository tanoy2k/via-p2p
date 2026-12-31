import { requireOpenSession } from './session-lock.js';
import { Coordination } from './coordination.js';
import { TelegramArchive } from './telegram-archive.js';
import { ChannelBridges } from './channel-bridges.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import dgram from 'node:dgram';
import net from 'node:net';
import { EventEmitter } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { fileURLToPath } from 'node:url';
import { createAccount, deviceEntry, signDeviceMap, signClaim, signMigration, wrapAccountKey, unwrapAccountKey } from './account.js';
import { verifyDeviceMap } from './account-map.js';
import { cleanNick, deviceIn, ringMessage, spkiB64, verifyRing } from './account-map.js';
import { DeviceSync } from './device-sync.js';
import { Mailbox } from './mailbox.js';
import { Groups } from './groups.js';
import { id, token, digest, equal, hashFile, loadVault, createTotp, verifyTotp, totp, pairCode, keyPairCode, signature, verifySignature, deriveIdentityFromPhraseAndTotp } from './identity.js';
import { addressOf } from './remote-crypto.js';
import { safeName, fail, json, readJson, cleanText, publicPeer } from './http-utils.js';
import { EphemeralSecretVault, generateX25519Keypair } from './ephemeral-secrets.js';
import { BackupVault } from './backup-vault.js';
import { requestPeer } from './transport.js';
import { formatViaUri, parseViaUri, discoverStunEndpoint } from './via-uri.js';
import { Channels } from './channels.js';
import { Chat } from './chat.js';
import { RemoteChat, relayAllowed } from './remote.js';
import { RemoteSetup } from './remote-setup.js';
import { LinkPreviews } from './link-preview.js';
import { MessageHistory } from './history.js';
import { MediaCache, canonicalPreviewKey } from './media-cache.js';
import { Diagnostics } from './diagnostics.js';
import { HitlLedger } from './hitl-ledger.js';
import { PairingEmail } from './pairing-email.js';
import { FilePreviews } from './file-preview.js';
import { AndroidUpdates } from './updates.js';
import { REVIEW_GROUPS, EVERYDAY_ACTIONS, assertLive, channelScope, validateReview, publicResult, describeReview } from './agent-policy.js';
import { renderGuestPage, serveManagedFile, handlePeerRequest } from './peer-routes.js';
import { importApprovedAgentFile, realAgentPath, executeAgentAction } from './agent-runtime.js';
import { handleLocalRequest } from './local-http.js';
import { executeOwnerAction } from './owner-actions.js';
import { AccountLink, keyFingerprint } from './account-link.js';

const APP_VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const RENDERER = fileURLToPath(new URL('../renderer/', import.meta.url));
const VIA_WORDMARK = fs.readFileSync(path.join(RENDERER, 'brand', 'wordmark.svg'), 'utf8');
const EMAIL_PAIRING_APPROVAL = Symbol('email pairing approval');
const MAX_FILE = 5 * 1024 ** 3;
const GROUP = '239.255.47.37';
const UDP_PORT = 47438;
const DISCOVERY_APP = 'via-v1';
export { safeName } from './http-utils.js';

// One running core per profile folder; runtime.json names it (pid and local port). A second process on the same folder
// is the same device twice: both sign in to the relay with one identity and take the connection from each other, each
// pulls (and deletes) part of the mailbox, both number this device's sync log entries, and both rewrite state.json.
// Returns the pid of another live core that has this folder open, else 0. A pid can be reused after a crash, so it only
// counts while that process still answers on the port it wrote.
export async function profileHolder(directory) {
  let runtime;
  try { runtime = JSON.parse(fs.readFileSync(path.join(directory, 'runtime.json'), 'utf8')); } catch { return 0; }
  const { pid, port } = runtime || {};
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid || !Number.isInteger(port) || port < 1 || port > 65535) return 0;
  try { process.kill(pid, 0); } catch (error) { if (error.code !== 'EPERM') return 0; }
  const answers = await new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (value) => { socket.destroy(); resolve(value); };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(1500, () => done(false));
  });
  return answers ? pid : 0;
}

const REMOTE_EVERYDAY_APPROVAL = Symbol('remote everyday approval');
const REMOTE_STEPUP_APPROVAL = Symbol('remote stepup approval');

export class ViaCore extends EventEmitter {
  constructor({ directory, protect, unprotect, storage = 'development', discovery = true, peerPort = 47437, localPort = 0, tunnel, socialEmbed, network = 'production', joinedAccount = false, autoAcceptFiles = true, deferPreviews = false } = {}) {
    super();
    requireOpenSession(directory);
    this.network = network === 'canary' ? 'canary' : 'production';
    this.directory = directory;
    // joinedAccount: this device joined an account whose key lives elsewhere (a headless agent host, docs/agent-host.md).
    // It never mints an account key and never publishes the directory: both need that key.
    this.joinedAccount = joinedAccount === true;
    // autoAcceptFiles false: every file offer waits for an explicit accept, whatever the contact's preference says.
    this.autoAcceptFiles = autoAcceptFiles !== false;
    this.updates = new AndroidUpdates(directory); this.updateRelease = null;
    this.storage = storage;
    this.discoveryAllowed = discovery;
    this.peerPort = peerPort; this.tunnel = tunnel;
    this.localPortConfigured = Number(localPort) || 0;
    this.ready = loadVault(directory, protect, unprotect, os.hostname().replace(/\.local$/, ''), this.network).then(vault => {
      this.vault = vault; this.identity = vault.value;
      // A device that joined an account through easy linking stays joined: read before anything can mint or publish.
      if (this.identity.private?.joined === true) this.joinedAccount = true;
    });
    // Boot repair for a join cut short between the vault and the state file (core/account-link.js adopt).
    this.ready = this.ready.then(() => {
      const jm = this.identity.private?.joinedMap;
      if (this.joinedAccount && jm?.signed && !this.state?.account?.signed) {
        this.state.account = { signed: jm.signed, publishedVersion: jm.signed.map?.version || 0 };
        this.state.chatIdentity = { ...(this.state.chatIdentity || {}), handle: jm.nick };
        this.save();
      }
    });
    this.ownerToken = token(); this.agentResults = new Map(); this.remoteApprovals = new Map();
    this.x25519 = generateX25519Keypair();
    this.secretVault = new EphemeralSecretVault();
    this.sharePreparations = new Map();
    this.webLoginChallenges = new Map();
    this.accountLink = new AccountLink(this);
    this.pairingEmail = new PairingEmail();
    this.stepups = new Map(); this.trusted = new Map(); this.nonces = new Map(); this.rates = new Map(); this.scopeGrants = new Map();
    this.pairInvites = new Map(); this.discoveryStatus = "Iniciando descubrimiento"; this.nearby = new Map(); this.relayNearby = new Map(); this.lastRelayNearbyAt = 0; this.relayNearbyPending = false; this.outgoingPair = new Map(); this.incomingPair = new Map();
    this.presence = new Map(); this.probingPeers = new Set(); this.stopping = false;
    this.stunEndpoint = null; this.lastStunAt = 0; this.probingStun = false;
    this.transfers = new Map(); this.controllers = new Map(); this.activeDownloads = new Map();
    this.file = path.join(directory, 'state.json');
    this.feedPreviewKeys = new WeakMap();
    this.state = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : {
      version: 1, channels: [{ id: 'personal', name: 'Mis dispositivos', description: 'Archivos y notas entre tus equipos.', color: 'teal', createdAt: Date.now() }],
      files: [], messages: [], peers: [], shares: [], agents: [], activity: [], approvals: [],
    };
    // Requests and approvals from an earlier process cannot be resumed with stale authorization.
    this.state.approvals = [];
    // Agent settings an earlier version stored but never enforced (role, 2FA, rate limit and breaker per agent).
    for (const agent of this.state.agents || []) for (const key of ['rbacRole', 'require2fa', 'rateLimitRpm', 'circuitBreaker']) delete agent[key];
    const now = Date.now();
    if (Array.isArray(this.state.incomingPair)) {
      for (const p of this.state.incomingPair) {
        if (p?.id && p.expiresAt > now) this.incomingPair.set(p.id, p);
      }
    }
    if (Array.isArray(this.state.outgoingPair)) {
      for (const p of this.state.outgoingPair) {
        if (p?.id && p.expiresAt > now) this.outgoingPair.set(p.id, p);
      }
    }
    this.coordination = new Coordination(this);
    this.telegramArchive = new TelegramArchive(this);
    this.bridges = new ChannelBridges(this);
    this.backupVault = new BackupVault(this);
    this.mediaCache = new MediaCache(directory, { deferPreviews });
    this.diagnostics = new Diagnostics(directory);
    // Read lazily: the identity loads after this (this.ready) and changes on account recovery.
    this.hitlLedger = new HitlLedger(directory, () => this.identity);
    this.chat = new Chat(this); this.deviceSync = new DeviceSync(this); this.mailbox = new Mailbox(this); this.groups = new Groups(this); this.remoteChat = new RemoteChat(this); this.remoteSetup = new RemoteSetup(this); this.linkPreviews = new LinkPreviews({ socialEmbed, mediaCache: this.mediaCache, igRelatedEnabled: this.state.preferences?.igRelated === true }); this.filePreviews = new FilePreviews(this);
    // A temporary public hostname is tied to this app process.
    for (const share of this.state.shares) if (share.access === 'internet' && !share.revokedAt) share.revokedAt = Date.now();
    this.tunnel?.on('disconnect', () => {
      for (const share of this.state.shares) if (share.access === 'internet' && !share.revokedAt) { share.revokedAt = Date.now(); this.abortDownloads(share.id); }
      this.save(); this.emit('change');
    });
    fs.mkdirSync(path.join(directory, 'files'), { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.join(directory, 'tmp'), { recursive: true, mode: 0o700 });
    for (const entry of fs.readdirSync(path.join(directory, 'tmp'))) fs.rmSync(path.join(directory, 'tmp', entry), { force: true });
    this.save();
    if (process.versions.electron && storage === 'os') {
      try {
        this.messageHistory = new MessageHistory(path.join(directory, 'history.sqlite'));
        this.syncHistory();
      } catch (error) { console.warn('Búsqueda local no disponible', error.code); }
    }
  }
  persistPairs() {
    const now = Date.now();
    this.state.incomingPair = [...this.incomingPair.values()].filter(p => p && p.expiresAt > now).slice(0, 30);
    this.state.outgoingPair = [...this.outgoingPair.values()].filter(p => p && p.expiresAt > now).slice(0, 30);
    this.save();
  }
  syncHistory() {
    clearTimeout(this.historyTimer);
    this.historyTimer = null;
    if (!this.messageHistory) return;
    try {
      this.messageHistory.sync(this.state.messages);
    } catch (error) {
      console.warn('Historial SQLite no disponible', error.code);
      this.messageHistory.close();
      this.messageHistory = null;
    }
  }
  save() {
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(`${this.file}.tmp`, this.file);
    // Coalesce bursts of acknowledgements and activity updates.
    if (this.messageHistory && !this.historyTimer) {
      this.historyTimer = setTimeout(() => this.syncHistory(), 750);
      this.historyTimer.unref();
    }
  }
  audit(action, detail, actor = 'Vos') {
    this.state.activity.unshift({ id: id(), action, detail: cleanText(detail, 300), actor, at: Date.now() });
    this.state.activity = this.state.activity.slice(0, 300); this.save(); this.emit('change');
  }
  get addresses() {
    return [...new Set(Object.values(os.networkInterfaces()).flat().filter(x => x && !x.internal && x.family === 'IPv4').map(x => x.address))];
  }
  get me() { 
    return { 
      ...this.identity.public, 
      port: this.peerPort,
      chatAlias: this.chat ? this.chat.alias() : this.identity.public.name,
      chatIdentity: this.state.chatIdentity || {},
      viaHandle: this.state.chatIdentity?.handle || '',
      secured: this.hasSecondFactor(),
      // Only test-network devices say so; a device that says nothing is production (older apps, Android).
      ...(this.network === 'canary' ? { network: 'canary' } : {}),
    }; 
  }
  // A device of the other network is never listed, paired or accepted (docs/test-network.md).
  sameNetwork(peer) { return (peer?.network === 'canary' ? 'canary' : 'production') === this.network; }
  // The person's chosen name, falling back to the device name.
  get displayName() { return cleanText(this.state.chatIdentity?.person || '', 60) || this.me.name; }
  hasSecondFactor() { return Boolean(this.identity.private.totp || this.identity.private.systemApprovalEnabled); }
  // Contact and pairing flows stay open without a second factor: the shared code is the
  // protection, and the account is simply shown as unverified (no reserved @nick, no badge).
  requireStepupIfSecured(auth) { if (this.hasSecondFactor()) this.requireStepup(auth); }
  requireTrustedIfSecured(auth) { if (this.hasSecondFactor()) this.requireTrusted(auth); }
  isDiscoveryActive() {
    return Boolean(this.discoveryAllowed && this.state.preferences?.nearbyDiscovery !== false);
  }
  get discoveryEnabled() {
    return this.isDiscoveryActive();
  }
  collectNearbyPeers() {
    const now = Date.now();
    const normKey = s => String(s || '').replace(/\s+/g, '');
    const selfNorm = normKey(this.me.publicKey);
    const pairedIds = new Set(this.state.peers.map(p => p.id).filter(Boolean));
    const pairedKeys = new Set(this.state.peers.map(p => normKey(p.publicKey)).filter(Boolean));
    const isSelfOrPaired = entry => !entry || !entry.id
      || entry.id === this.me.id
      || (entry.publicKey && normKey(entry.publicKey) === selfNorm)
      || pairedIds.has(entry.id)
      || (entry.publicKey && pairedKeys.has(normKey(entry.publicKey)));
    const byKey = new Map();
    const networkById = new Map();
    for (const item of this.relayNearby.values()) {
      if (item.seenAt > now - 65000 && !isSelfOrPaired(item)) {
        networkById.set(item.id, item);
      }
    }
    for (const item of this.nearby.values()) {
      if (item.seenAt <= now - 20000 || isSelfOrPaired(item)) continue;
      const net = networkById.get(item.id);
      const { publicKey, cert, ...lanRest } = item;
      const merged = net
        ? {
            ...net,
            ...lanRest,
            handle: lanRest.handle || net.handle || '',
            person: lanRest.person || net.person || '',
            ...(net.publicKey ? { publicKey: net.publicKey } : {}),
            ...(net.relay ? { relay: net.relay } : {}),
            source: 'lan'
          }
        : { ...lanRest, source: lanRest.source || 'lan' };
      byKey.set(merged.id, merged);
    }
    for (const item of networkById.values()) {
      if (byKey.has(item.id)) continue;
      if (item.publicKey && [...byKey.values()].some(x => x.publicKey === item.publicKey)) continue;
      const { cert, ...netRest } = item;
      byKey.set(item.id, { ...netRest, source: 'network' });
    }
    return [...byKey.values()];
  }
  snapshot() {
    return {
      coordination: this.coordination.snapshot(),
      chat: { identity: this.state.chatIdentity, alias: this.chat.alias(), preferences: Object.fromEntries(this.state.peers.map(peer=>[peer.id,this.chat.prefs(peer.id)])), events: this.state.chatEvents },
      remoteChat: this.remoteChat.snapshot(), remoteSetup: this.remoteSetup.snapshot(),
      telegramArchives: this.telegramArchive.snapshot(),
      bridges: this.bridges.list(),
      appVersion: APP_VERSION,
      androidUpdate: this.updateRelease,
      preferences: {
        priorityIncoming: this.state.priorityIncoming !== false,
        lastChatPeer: this.state.lastChatPeer || '',
        nearbyDiscovery: this.state.preferences?.nearbyDiscovery !== false,
        nearbyArea: this.state.preferences?.nearbyArea === true,
        allowAnonymousMessages: this.state.preferences?.allowAnonymousMessages !== false,
        igRelated: this.state.preferences?.igRelated === true
      },
      device: {
        ...publicPeer(this.me),
        addresses: this.addresses,
        storage: this.storage,
        stun: this.stunEndpoint,
        via: formatViaUri({
          nick: this.state.chatIdentity?.handle || this.state.chatIdentity?.person || this.me.name,
          publicKey: this.me.publicKey,
          id: this.me.id,
          host: this.addresses[0] || '',
          port: this.peerPort,
          stun: this.stunEndpoint ? `${this.stunEndpoint.ip}:${this.stunEndpoint.port}` : '',
        }),
      },
      agentReviewGroups: REVIEW_GROUPS,
      group: this.channels?.group(), channelInvites: this.state.channelInvites || [], groups: this.groups?.view() || [],
      channels: this.state.channels, files: this.state.files.map(({ path: _path, ...file }) => file),
      messages: this.state.messages.map((m, index, messages) => {
        // Older previews are requested by the feed when they approach the viewport.
        if (index < messages.length - 12) {
          if (!m?.text || typeof m.text !== 'string' || !this.mediaCache) return m;
          let memo = this.feedPreviewKeys.get(m);
          if (memo?.text !== m.text) {
            const url = m.text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;!?]+$/, '');
            const key = /^https?:\/\/(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com\//i.test(url) ? canonicalPreviewKey(url) : '';
            this.feedPreviewKeys.set(m, memo = { text: m.text, key });
          }
          if (!memo.key) return m;
          const hit = this.mediaCache.previews.get(memo.key);
          if (!hit) return m;
          const { title, description, site, author, handle, hasVideo } = hit;
          return { ...m, preview: { ...m.preview, title, description, site, author, handle, hasVideo } };
        }
        if (!m || typeof m.text !== 'string' || !this.mediaCache) return m;
        const urlM = m.text.match(/https?:\/\/[^\s<>"']+/i);
        if (!urlM) return m;
        const rawUrl = urlM[0].replace(/[),.;!?]+$/, '');
        const cached = this.mediaCache.getPreview(rawUrl);
        if (!cached) return m;
        return { ...m, preview: { ...(m.preview && typeof m.preview === 'object' ? m.preview : {}), ...cached } };
      }),
      devices: this.chat.people(this.state.peers.map(peer => {
        const lanOnline = this.presence.get(peer.id)?.status === 'online' && (this.presence.get(peer.id)?.seenAt || 0) > Date.now() - 20000;
        const relayRoute = this.remoteChat?.routes?.get(peer.id);
        const relayOnline = Boolean(this.remoteChat?.status === 'online' && relayRoute && relayRoute.at > Date.now() - 90000);
        const online = lanOnline || relayOnline;
        const transport = lanOnline ? 'lan' : (relayOnline ? 'relay' : 'offline');
        const prefs = this.chat?.prefs?.(peer.id) || {};
        return {
          ...publicPeer(peer),
          circle: peer.circle || prefs.circle || 'own',
          publicKey: peer.publicKey,
          canApproveRemote: Boolean(peer.canApproveRemote),
          online,
          transport,
          connection: online ? 'online' : (this.presence.get(peer.id)?.status || 'checking'),
          connectionError: online ? undefined : this.presence.get(peer.id)?.error,
        };
      })),
      discovery: { enabled: this.isDiscoveryActive(), status: this.discoveryStatus },
      directory: this.directoryStatus || null,
      nearby: this.collectNearbyPeers(),
      pairings: [...this.incomingPair.values()].filter(p => p.expiresAt > Date.now() && p.status === 'pending').map(p => ({ id: p.id, peer: publicPeer(p.peer), code: p.code, expiresAt: p.expiresAt })),
      outgoingPairs: [...this.outgoingPair.values()].map(({ peer, ...p }) => ({ ...p, peer: publicPeer(peer) })),
      shares: this.state.shares.map(({ tokenHash, ...share }) => ({ ...share, expired: share.expiresAt < Date.now() })),
      agents: this.state.agents.map(({ tokenHash, ...agent }) => agent), activity: this.state.activity,
      approvals: this.state.approvals.filter(a => !a.status || a.status === 'pending').map(a => a.kind === 'operation' ? { ...a, details: describeReview(this, a) } : a),
      remoteApprovals: [...this.remoteApprovals.values()].filter(a => a.expiresAt > Date.now()),
      transfers: [...this.transfers.values()].filter(t=>!t.receiptPreparing).map(({ controller, ...t }) => t),
      security: {
        pairingEmailAvailable: this.pairingEmail.available,
        enabled: Boolean(this.identity.private.totp || this.identity.private.systemApprovalEnabled),
        totpEnabled: Boolean(this.identity.private.totp),
        recoveryConfigured: Boolean(this.identity.private.recoveryConfigured),
        recoveryPhraseHint: this.identity.private.recoveryPhraseHint || null,
        systemApprovalEnabled: Boolean(this.identity.private.systemApprovalEnabled),
        unlocked: [...this.stepups.values()].some(t => t > Date.now()),
        trusted: [...this.trusted.values()].some(t => t > Date.now()) || [...this.stepups.values()].some(t => t > Date.now()),
        trustMinutes: this.trustMinutes(),
        backup: this.backupVault ? this.backupVault.config() : null,
      },
      mcp: { enabled: this.state.mcpEnabled !== false, port: this.localPort, endpoint: `http://127.0.0.1:${this.localPort}/api/mcp`, activeAgents: this.state.agents.filter(a => !a.revokedAt && (!a.expiresAt || a.expiresAt > Date.now())).length, totalAgents: this.state.agents.length },
      capabilities: { local: true, guest: true, mcp: true, remote: Boolean(this.tunnel), virtualDrive: false, members: true, channels: true },
    };
  }
  trustMinutes() {
    const value = Number(this.identity?.private?.trustMinutes);
    return [5, 15, 60, 480].includes(value) ? value : 15;
  }
  // Adding a channel to an agent integration widens what it can read and write: only the native process may do it,
  // after system authentication, with a one-shot grant bound to {agent, channel} (60 s). Removing needs none.
  issueAgentChannelGrant(agentId, channelId) {
    const grant = crypto.randomBytes(24).toString('base64url');
    this.scopeGrants.set(grant, { agentId: String(agentId), channelId: String(channelId), until: Date.now() + 60000 });
    return grant;
  }
  agentChannelTarget(agentId, channelId) {
    const grant = this.state.agents.find(a => a.id === agentId);
    if (!grant || grant.revokedAt) fail('La integración no existe o está revocada.');
    const channel = this.state.channels.find(c => c.id === channelId);
    if (!channel) fail('Ese canal no existe.');
    return { grant, channel };
  }
  setAgentChannel({ id, channelId, enabled, grant: token = '' }) {
    const { grant, channel } = this.agentChannelTarget(String(id || ''), String(channelId || ''));
    const list = Array.isArray(grant.channelIds) ? grant.channelIds : [];
    if (enabled === true) {
      const g = this.scopeGrants.get(String(token));
      this.scopeGrants.delete(String(token));
      if (!g || g.until < Date.now() || g.agentId !== grant.id || g.channelId !== channel.id) fail('Confirmá tu identidad en este equipo para dar acceso a un canal.', 403);
      if (!list.includes(channel.id)) grant.channelIds = [...list, channel.id];
      this.audit('Canal agregado a una integración', `${grant.name} · ${channel.name || channel.id}`);
    } else {
      grant.channelIds = list.filter(c => c !== channel.id);
      this.audit('Canal quitado de una integración', `${grant.name} · ${channel.name || channel.id}`);
    }
    this.save(); this.emit('change');
    return { id: grant.id, channelIds: grant.channelIds };
  }
  issueApproval() {
    const approval = token();
    const now = Date.now();
    const stepupUntil = now + 5 * 60000;
    const minutes = this.trustMinutes();
    const trustedUntil = minutes > 5 ? now + minutes * 60000 : stepupUntil;
    this.stepups.set(approval, stepupUntil);
    if (minutes > 5) this.trusted.set(approval, trustedUntil);
    return { approval, stepupUntil, trustedUntil, trustMinutes: minutes };
  }
  clearApprovals() {
    this.stepups.clear();
    this.trusted.clear();
  }
  // Native process only: there is deliberately no HTTP/MCP action for this.
  issueSystemApproval() {
    if (!this.identity.private.systemApprovalEnabled) fail('La aprobación del sistema no está activada.', 403);
    return this.issueApproval();
  }
  // Appends a human decision to the signed ledger; a ledger failure never blocks the decision itself.
  recordHitl(entry) {
    try { this.hitlLedger.recordDecision(entry); } catch (error) { console.warn('[hitl-ledger]', error.message); }
  }
  recordApprovalResult(approvalId, entry) {
    const record = { id: approvalId, ...entry, resolvedAt: Date.now() };
    this.agentResults.set(approvalId, record);
    this.state.approvalHistory ||= [];
    this.state.approvalHistory = this.state.approvalHistory.filter(h => h.id !== approvalId);
    this.state.approvalHistory.push(record);
    if (this.state.approvalHistory.length > 200) {
      this.state.approvalHistory = this.state.approvalHistory.slice(-200);
    }
    this.save();
  }
  broadcastApprovalOffer(pending) {
    if (!pending) return;
    const offer = {
      id: pending.id,
      agentName: pending.agentName || 'Agente',
      kind: pending.kind || 'operation',
      action: pending.action || 'share.create',
      label: pending.label || 'Crear enlace',
      details: pending.kind === 'operation' ? describeReview(this, pending) : (pending.filenames || []),
      expiresAt: pending.expiresAt,
    };
    for (const peer of (this.state.peers || [])) {
      if (!peer?.canApproveRemote) continue;
      void this.remoteChat.paired(peer, '/peer/approval/offer', {
        identity: this.identity,
        method: 'POST',
        body: offer,
      }).catch(() => {});
    }
  }
  receiveRemoteApprovalOffer(peer, p) {
    if (!peer || !p || typeof p.id !== 'string' || !p.id.trim()) fail('Oferta de aprobación inválida.');
    const expiresAt = Number(p.expiresAt);
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return { ok: true, expired: true };
    const entry = {
      id: p.id.trim().slice(0, 80),
      originPeerId: peer.id,
      originPeerName: peer.name || 'Equipo vinculado',
      agentName: cleanText(p.agentName, 60) || 'Agente',
      kind: p.kind === 'share' ? 'share' : 'operation',
      action: typeof p.action === 'string' ? p.action.slice(0, 60) : '',
      label: cleanText(p.label, 140) || 'Operación de agente',
      details: Array.isArray(p.details) ? p.details.slice(0, 8).map(d => cleanText(String(d), 140)).filter(Boolean) : [],
      expiresAt,
    };
    this.remoteApprovals.set(`${peer.id}:${entry.id}`, entry);
    this.emit('incoming', { kind: 'agent-review', title: `Aprobación desde ${entry.originPeerName}`, body: `${entry.agentName}: ${entry.label}` });
    this.emit('change');
    return { ok: true, id: entry.id };
  }
  async applyRemoteApprovalResolution(peer, p) {
    if (!peer?.canApproveRemote) {
      fail('Este equipo no está autorizado como aprobador remoto.', 403);
    }
    const idVal = typeof p?.id === 'string' ? p.id.trim().slice(0, 80) : '';
    const decision = p?.decision === 'accept' ? 'accept' : p?.decision === 'reject' ? 'reject' : '';
    const resolvedAt = Number(p?.resolvedAt);
    const deviceId = typeof p?.deviceId === 'string' ? p.deviceId.trim().slice(0, 80) : '';
    const sig = typeof p?.signature === 'string' ? p.signature.trim() : '';
    if (!idVal || !decision || !Number.isSafeInteger(resolvedAt) || resolvedAt <= 0 || !sig) {
      fail('Resolución remota inválida o sin firma.', 400);
    }
    if (deviceId && peer.id && deviceId !== peer.id) fail('Identidad del dispositivo no coincide con el par.', 403);
    const payload = `via.approval.v1|${idVal}|${decision}|${resolvedAt}|${deviceId || peer.id}`;
    if (!peer.publicKey || !verifySignature(peer.publicKey, payload, sig)) {
      fail('Firma Ed25519 inválida en aprobación remota.', 403);
    }
    const now = Date.now();
    const pending = this.state.approvals.find(a => a.id === idVal);
    if (!pending) fail('La solicitud venció o ya fue procesada.', 404);
    if (pending.expiresAt <= now) fail('La solicitud venció.', 410);
    if (resolvedAt < now - 120_000 || resolvedAt > now + 60_000 || resolvedAt > pending.expiresAt || (pending.createdAt && resolvedAt < pending.createdAt - 30_000)) {
      fail('La resolución remota expiró o tiene fecha fuera de vigencia.', 403);
    }
    let remoteAuth = REMOTE_EVERYDAY_APPROVAL;
    if (decision === 'accept') {
      const isEveryday = pending.kind !== 'operation' || EVERYDAY_ACTIONS.has(pending.action);
      if (!isEveryday) {
        const totpCode = typeof p?.totpCode === 'string' ? p.totpCode.trim() : '';
        if (!totpCode || !this.identity.private.totp) {
          fail('Las operaciones sensibles requieren código TOTP verificado en el equipo origen o aprobación local.', 403);
        }
        const step = verifyTotp(this.identity.private.totp, totpCode, this.identity.private.lastTotpStep);
        if (step === null) {
          fail('Código TOTP inválido o vencido en el equipo origen.', 403);
        }
        this.identity.private.lastTotpStep = step;
        await this.vault.save();
        remoteAuth = REMOTE_STEPUP_APPROVAL;
      }
    }
    const action = decision === 'accept' ? 'approval.accept' : 'approval.reject';
    return await executeOwnerAction(this, action, { id: idVal, remotePeerId: peer.id, remotePeerName: peer.name, remoteSignature: sig }, remoteAuth);
  }
  requireStepup(auth) {
    if (auth === REMOTE_STEPUP_APPROVAL) return;
    if (!this.identity.private.totp && !this.identity.private.systemApprovalEnabled) fail('Activá el segundo factor en Seguridad para esta operación.', 403);
    if ((this.stepups.get(auth) || 0) >= Date.now()) return;
    if ((this.trusted.get(auth) || 0) >= Date.now()) {
      const err = Object.assign(new Error('Esta operación sensible requiere una verificación reciente (5 min).'), { status: 403, code: 'FRESH_VERIFICATION' });
      throw err;
    }
    fail('Confirmá esta operación con tu autenticador o biometría.', 403);
  }
  requireTrusted(auth) {
    if (auth === REMOTE_EVERYDAY_APPROVAL || auth === REMOTE_STEPUP_APPROVAL) return;
    if (!this.identity.private.totp && !this.identity.private.systemApprovalEnabled) fail('Activá el segundo factor en Seguridad para esta operación.', 403);
    if ((this.stepups.get(auth) || 0) >= Date.now() || (this.trusted.get(auth) || 0) >= Date.now()) return;
    fail('Confirmá esta operación con tu autenticador o biometría.', 403);
  }
  channel(channelId) { const value = this.state.channels.find(c => c.id === channelId); if (!value) fail('El canal no existe.', 404); return value; }
  resource(fileId) {
    let value = this.state.files.find(f => f.id === fileId);
    if (!value) {
      for (const c of this.state.channels) {
        const found = (c.files || []).find(f => f.id === fileId);
        if (found) { value = found; break; }
      }
    }
    if (!value) fail('El archivo no existe.', 404);
    return value;
  }
  storedPath(file) { return path.join(this.directory, 'files', file.id, safeName(file.name)); }
  async start() {
    requireOpenSession(this.directory);
    await this.ready;
    const holder = await profileHolder(this.directory);
    if (holder) throw Object.assign(Error(`Esta carpeta de Vía ya está abierta en otro proceso (pid ${holder}). Cerralo antes de abrirla de nuevo.`), { code: 'PROFILE_IN_USE', status: 409 });
    this.updateRelease = await this.updates.current();
    this.channels = new Channels(this);
    this.local = http.createServer((req, res) => this.handleLocal(req, res).catch(error => json(res, error.status || 500, { error: error.message || 'No se pudo completar la operación.', ...(error.code && error.status ? { code: error.code } : {}), ...(error.details && error.status ? { details: error.details } : {}) })));
    await new Promise((resolve, reject) => { this.local.once('error', reject); this.local.listen(this.localPortConfigured || 0, '127.0.0.1', resolve); });
    this.localPort = this.local.address().port;
    this.origin = `http://127.0.0.1:${this.localPort}`;
    this.peerServer = https.createServer({ key: this.identity.private.tlsKey, cert: this.identity.public.cert }, (req, res) => this.handlePeer(req, res).catch(error => json(res, error.status || 500, { error: error.status ? error.message : 'No se pudo completar la operación.' })));
    this.peerServer.requestTimeout = 30 * 60000;
    this.peerServer.headersTimeout = 15000;
    try { await new Promise((resolve, reject) => { this.peerServer.once('error', reject); this.peerServer.listen(this.peerPort, '0.0.0.0', resolve); }); }
    catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      await new Promise((resolve, reject) => { this.peerServer.once('error', reject); this.peerServer.listen(0, '0.0.0.0', resolve); });
    }
    this.peerPort = this.peerServer.address().port;
    this.guestServer = http.createServer((req, res) => {
      // Explicit allowlist: no owner UI, MCP, peer identities or pairing over the tunnel.
      const pathname = new URL(req.url, 'http://localhost').pathname;
      if (!/^\/(?:s|c)\/[A-Za-z0-9_-]{32,64}(?:\/[a-zA-Z0-9-]+)?$/.test(pathname)) return json(res, 404, { error: 'No disponible.' });
      this.handlePeer(req, res).catch(error => json(res, error.status || 500, { error: error.status ? error.message : 'No disponible.' }));
    });
    await new Promise(resolve => this.guestServer.listen(0, '127.0.0.1', resolve));
    this.guestOrigin = `http://127.0.0.1:${this.guestServer.address().port}`;
    fs.writeFileSync(path.join(this.directory, 'runtime.json'), JSON.stringify({ port: this.localPort, pid: process.pid }), { mode: 0o600 });
    // A relay outside this profile's network (the old same-vault 'test servers' switch left some) is dropped.
    const relayNow = this.remoteChat.settings();
    if ((relayNow.endpoint || relayNow.relays?.length) && !relayAllowed(this.network, relayNow)) { this.identity.private.remoteChat = {}; await this.vault.save(); }
    if ((this.storage === 'os' || this.state.chatIdentity?.handle) && !this.remoteChat.settings().endpoint && !this.identity?.private?.remoteChatDisabled && !this.remoteChat.paused) {
      await this.useDefaultRelay();
    }
    if (this.isDiscoveryActive()) {
      this.startDiscovery();
      void this.syncRelayNearby(true);
    } else if (this.state.preferences?.nearbyDiscovery === false) {
      this.discoveryStatus = 'Descubrimiento por cercanía pausado';
    }
    void this.refreshStun();
    this.timer = setInterval(() => this.tick(), 2000); this.timer.unref();
    this.telegramArchive.start();
    return this;
  }
  async refreshStun() {
    if (this.stopping || this.probingStun) return;
    this.probingStun = true;
    try {
      const endpoint = await discoverStunEndpoint({ timeout: 2500 });
      this.lastStunAt = Date.now();
      if (endpoint && (!this.stunEndpoint || this.stunEndpoint.ip !== endpoint.ip || this.stunEndpoint.port !== endpoint.port)) {
        this.stunEndpoint = endpoint;
        this.emit('change');
      }
    } catch {} finally {
      this.probingStun = false;
    }
  }
  startDiscovery() {
    if (this.udp || !this.isDiscoveryActive()) return;
    this.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.udp.on('error', () => { this.discoveryStatus = 'Descubrimiento no disponible. Usá el QR o la dirección.'; });
    this.udp.on('message', (buf, rinfo) => {
      if (buf.length > 1024) return;
      try {
        const p = JSON.parse(buf.toString());
        if (p.app !== DISCOVERY_APP || p.id === this.me.id || typeof p.id !== 'string' || !Number.isInteger(p.port) || p.port < 1 || p.port > 65535) return;
        if (!this.sameNetwork(p)) return;
        if (this.nearby.size > 200 && !this.nearby.has(p.id)) return;
        this.nearby.set(p.id, {
          id: p.id,
          name: cleanText(p.name, 60),
          platform: cleanText(p.platform, 20),
          handle: cleanText(p.handle || '', 32),
          person: cleanText(p.person || '', 60),
          host: rinfo.address,
          port: p.port,
          source: 'lan',
          seenAt: Date.now()
        });
        const peer = this.state.peers.find(x => x.id === p.id);
        // Discovery provides a candidate address; TLS pinning and signatures still verify identity.
        if (peer) void this.probePeer(peer.id);
      } catch {}
    });
    this.udp.bind(UDP_PORT, '0.0.0.0', () => {
      let joined = 0;
      for (const address of this.addresses) { try { this.udp.addMembership(GROUP, address); joined++; } catch {} }
      if (!joined) { try { this.udp.addMembership(GROUP); joined++; } catch {} }
      this.discoveryStatus = joined ? 'Visible en tu red · Anuncio cada 2 segundos' : 'La red bloquea el descubrimiento. Usá el QR o la dirección.';
      this.udp.setMulticastTTL(1); this.udp.setBroadcast(true); this.announce();
    });
  }
  async stopDiscovery() {
    if (this.udp) {
      try { this.udp.close(); } catch {}
      this.udp = null;
    }
    this.nearby.clear();
    this.relayNearby.clear();
    this.discoveryStatus = 'Descubrimiento por cercanía pausado';
    if (this.discoveryAllowed) {
      const cfg = this.remoteChat?.settings?.();
      const endpoint = (cfg?.endpoint || this.remoteChat.defaultsNow().endpoint).replace(/\/+$/, '');
      const accessKey = cfg?.accessKey || this.remoteChat.defaultsNow().accessKey;
      try {
        await fetch(`${endpoint}/v1/web/nearby`, {
          method: 'POST',
          headers: { authorization: `Bearer ${accessKey}`, 'content-type': 'application/json' },
          // The public key lets the relay drop this device from its area list too (infra/relay/nearby.js).
          body: JSON.stringify({ id: this.me.id, publicKey: this.me.publicKey, discoverable: false }),
          signal: AbortSignal.timeout(3000)
        });
        this.areaLeavePending = false;
      } catch {}
    }
  }
  async setDiscoveryEnabled(enabled) {
    const next = Boolean(enabled);
    this.state.preferences = { ...(this.state.preferences || {}), nearbyDiscovery: next };
    this.save();
    if (next) {
      if (this.discoveryAllowed) {
        this.discoveryStatus = 'Iniciando descubrimiento';
        if (!this.udp) this.startDiscovery();
        void this.syncRelayNearby(true);
      } else {
        this.discoveryStatus = 'Descubrimiento no disponible en este entorno';
      }
      this.audit('Descubrimiento por cercanía activado', 'Visible en tu red');
    } else {
      await this.stopDiscovery();
      this.audit('Descubrimiento por cercanía pausado', 'No visible para nuevos usuarios');
    }
    this.emit('change');
    return { enabled: this.isDiscoveryActive(), status: this.discoveryStatus };
  }
  // Area mode (opt-in, off by default): while nearby discovery is on, the relay also lists this device's display name,
  // @nick and public key to people within about 70 km who turned it on too (infra/relay/nearby.js).
  isAreaDiscoveryOn() { return this.isDiscoveryActive() && this.state.preferences?.nearbyArea === true; }
  async setAreaDiscovery(enabled) {
    if (typeof enabled !== 'boolean') fail('Preferencia inválida.');
    const was = this.state.preferences?.nearbyArea === true;
    this.state.preferences = { ...(this.state.preferences || {}), nearbyArea: enabled };
    this.save();
    if (was && !enabled) this.areaLeavePending = true;
    if (was !== enabled) this.audit(enabled ? 'Visible a menos de 70 km' : 'Ya no visible a menos de 70 km', enabled ? 'Nombre, @nick y clave pública' : 'Solo tu misma red');
    await this.syncRelayNearby(true);
    this.emit('change');
    return { nearbyArea: enabled, active: this.isAreaDiscoveryOn() };
  }
  announce() {
    if (!this.isDiscoveryActive() || !this.udp || this.announcing || this.stopping) return;
    this.announcing = true;
    const packet = Buffer.from(JSON.stringify({
      app: DISCOVERY_APP,
      id: this.me.id,
      name: this.me.name,
      platform: this.me.platform,
      handle: cleanText(this.state.chatIdentity?.handle || '', 32),
      person: cleanText(this.state.chatIdentity?.person || '', 60),
      port: this.peerPort,
      ...(this.network === 'canary' ? { network: 'canary' } : {}),
    }));
    void (async () => {
      let sent = false;
      for (const entry of Object.values(os.networkInterfaces()).flat().filter(x => x && !x.internal && x.family === 'IPv4')) {
        try {
          this.udp.setMulticastInterface(entry.address);
          await new Promise((resolve, reject) => this.udp.send(packet, UDP_PORT, GROUP, error => error ? reject(error) : resolve())); sent = true;
          const ip = entry.address.split('.').map(Number), mask = entry.netmask.split('.').map(Number);
          const broadcast = ip.map((octet, i) => octet | (255 ^ mask[i])).join('.');
          if (broadcast !== entry.address) await new Promise(resolve => this.udp.send(packet, UDP_PORT, broadcast, () => resolve()));
        } catch {}
      }
      this.discoveryStatus = sent ? 'Buscando equipos en tu red · Cada 2 segundos' : 'No se pudo anunciar en la red. Revisá el permiso de red local y el firewall.';
    })().finally(() => { this.announcing = false; });
  }
  async probePeer(peerId, force = false) {
    const stored = this.state.peers.find(peer => peer.id === peerId);
    if (!stored || this.stopping || this.probingPeers.has(peerId) || this.probingPeers.size >= 4) return;
    const previous = this.presence.get(peerId);
    if (!force && previous?.checkedAt > Date.now() - 6000) return;
    this.probingPeers.add(peerId);
    const initialCert = stored.cert;
    const nearby = this.nearby.get(peerId);
    const candidate = nearby && nearby.seenAt > Date.now() - 20000 ? { ...stored, host: nearby.host, port: nearby.port } : { ...stored };
    try {
      let info;
      if (!stored.cert && candidate.host && candidate.port) {
        const probeInfo = await requestPeer(candidate, '/peer/info', { trusted: false, timeout: 3000 });
        this.validatePeer(probeInfo);
        const expectedDer = crypto.createPublicKey(stored.publicKey).export({ type: 'spki', format: 'der' });
        const actualDer = crypto.createPublicKey(probeInfo.publicKey).export({ type: 'spki', format: 'der' });
        if (!actualDer.equals(expectedDer)) throw new Error('La clave pública del equipo no coincide.');
        candidate.cert = probeInfo.cert;
        info = probeInfo;
      } else {
        try { info = await requestPeer(candidate, '/peer/info', { timeout: 3000 }); }
        catch (error) {
          // Bootstrap can only renew a certificate when the stored signing identity proves
          // a transition from the exact pinned old certificate to the presented new one.
          const renewal = await requestPeer(candidate, '/peer/info', { trusted: false, timeout: 3000 });
          this.validatePeer(renewal);
          const previous = digest(new crypto.X509Certificate(stored.cert).raw);
          const current = digest(new crypto.X509Certificate(renewal.cert).raw);
          const proof = renewal.tlsRotation;
          if (renewal.id !== stored.id || renewal.publicKey !== stored.publicKey || proof?.previous !== previous || !verifySignature(stored.publicKey, `fyu-tls-rotation-v1\n${stored.id}\n${previous}\n${current}`, proof.signature)) throw error;
          await requestPeer({ ...candidate, cert: renewal.cert }, '/peer/info', { timeout: 3000 });
          candidate.cert = renewal.cert; info = renewal;
        }
        if (info.id !== stored.id || info.publicKey !== stored.publicKey) throw new Error('La identidad no coincide con el equipo vinculado.');
      }
      if (this.state.peers.includes(stored)) {
        if (stored.cert !== initialCert && candidate.cert !== stored.cert) return this.presence.get(peerId);
        if (stored.cert !== candidate.cert) { stored.cert = candidate.cert; this.audit(initialCert ? 'Certificado del equipo renovado' : 'Conexión directa LAN verificada', stored.name); }
        stored.host = candidate.host; stored.port = candidate.port;
        if (info.name && stored.name !== info.name) stored.name = info.name;
        if (info.chatAlias && stored.chatAlias !== info.chatAlias) { stored.chatAlias = info.chatAlias; this.save(); }
        if (info.chatIdentity && JSON.stringify(stored.chatIdentity) !== JSON.stringify(info.chatIdentity)) { stored.chatIdentity = info.chatIdentity; this.save(); }
        if (typeof info.secured === 'boolean' && stored.secured !== info.secured) { stored.secured = info.secured; this.save(); }
        this.presence.set(peerId, { ...this.presence.get(peerId), status: 'online', seenAt: Date.now(), checkedAt: Date.now() });
      }
    } catch (error) {
      this.presence.set(peerId, { ...this.presence.get(peerId), status: (this.presence.get(peerId)?.inboundSeenAt || 0) > Date.now() - 20000 ? 'online' : 'offline', checkedAt: Date.now(), error: `Sin respuesta en ${candidate.host}:${candidate.port}. Abrí Vía en ese equipo y revisá Wi-Fi, permiso de red local y firewall.` });
    } finally { this.probingPeers.delete(peerId); }
    return this.presence.get(peerId);
  }
  // "@nick" for a contact is set only when the directory's signed map for that nick lists this peer's key
  // (security review C2): a device saying "I am @bob" is a hint, never an identity.
  async bindVerifiedNick(peer, handle = peer?.chatIdentity?.handle) {
    const nick = String(handle || '').trim().toLowerCase().replace(/^@+/, '');
    const cfg = this.remoteChat?.settings?.();
    if (!peer?.publicKey || !nick || nick === String(this.state.chatIdentity?.handle || '').toLowerCase() || !cfg?.endpoint || !cfg?.accessKey) return false;
    try {
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`, { headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(8000) });
      const user = res.ok ? (await res.json().catch(() => ({})))?.user : null;
      if (!user?.signed) return false;
      const check = await verifyDeviceMap(user.signed, { nick, account: user.account });
      if (!check.ok || !deviceIn(check.map, peer.publicKey)) return false;
      peer.via = { nick, shortHandle: `@${nick}` };
      this.save(); this.emit('change');
      return true;
    } catch { return false; }
  }

  // Call rings (docs/identity.md): this device's key signs who calls whom, so the callee can show a verified @nick.
  signRing({ callId, calleeNick, withVideo } = {}) {
    const nick = cleanNick(this.state.chatIdentity?.handle), callee = cleanNick(calleeNick);
    if (!nick) fail('Elegí tu @apodo antes de llamar.');
    if (!callee || typeof callId !== 'string' || !callId || callId.length > 128) fail('Llamada inválida.');
    const ts = Date.now();
    const sig = crypto.sign(null, Buffer.from(ringMessage({ callId, calleeNick: callee, callerNick: nick, ts, withVideo })), this.identity.private.signingKey).toString('base64');
    const account = this.identity.private.account?.account;
    return { v: 1, nick, ...(account ? { account: spkiB64(account) } : {}), key: spkiB64(this.me.publicKey), alg: 'ed25519', ts, sig };
  }
  // The callee's side: the ring's @nick counts only when its signature checks against a stored contact of that @nick
  // or the directory's signed map (cached 10 minutes; fetched again once when the key is not in the cached copy).
  async verifyRing({ auth, callId, withVideo } = {}) {
    const me = cleanNick(this.state.chatIdentity?.handle), nick = cleanNick(auth?.nick);
    if (!me || !nick || typeof callId !== 'string' || !callId) return { verified: false };
    const opts = { callId, calleeNick: me, withVideo: Boolean(withVideo) };
    const verified = () => ({ verified: true, nick, ...(this.chat.devicesOf(`@${nick}`).length ? { peerId: `@${nick}` } : {}) });
    const sameKey = p => { try { return spkiB64(p.publicKey) === spkiB64(auth.key); } catch { return false; } };
    const stored = this.state.peers.find(p => p.via?.nick === nick && sameKey(p));
    if (stored && (await verifyRing(auth, { ...opts, entry: { nick, publicKey: stored.publicKey } })).ok) return verified();
    let { entry, cached } = await this.ringDirectoryEntry(nick);
    let r = await verifyRing(auth, { ...opts, entry });
    if (!r.ok && r.reason === 'unknown-key' && cached) {
      ({ entry } = await this.ringDirectoryEntry(nick, true));
      r = await verifyRing(auth, { ...opts, entry });
    }
    return r.ok ? verified() : { verified: false };
  }
  async ringDirectoryEntry(nick, refresh = false) {
    this.ringEntries ||= new Map();
    const hit = this.ringEntries.get(nick);
    if (!refresh && hit && Date.now() - hit.at < 10 * 60000) return { entry: hit.entry, cached: true };
    const cfg = this.remoteChat?.settings?.();
    if (!cfg?.endpoint || !cfg?.accessKey) return { entry: null };
    try {
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`, { headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(8000) });
      const entry = res.ok ? (await res.json().catch(() => ({})))?.user || null : null;
      if (entry) { this.ringEntries.set(nick, { entry, at: Date.now() }); if (this.ringEntries.size > 200) this.ringEntries.delete(this.ringEntries.keys().next().value); }
      return { entry };
    } catch { return { entry: null }; }
  }
  // A contact by @nick: every device of their signed map that can hold sessions (Ed25519), or the single key of an
  // older unverified entry. Used when another of my devices tells me about a contact (docs/sync.md contact.put).
  async addPersonFromDirectory(nick) {
    const clean = String(nick || '').trim().toLowerCase().replace(/^@+/, '');
    const cfg = this.remoteChat?.settings?.();
    if (!clean || !cfg?.endpoint || !cfg?.accessKey) return [];
    this.personLookups ||= new Map();
    if (Date.now() - (this.personLookups.get(clean) || 0) < 60000) return [];
    this.personLookups.set(clean, Date.now());
    const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(clean)}`, { headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const user = (await res.json().catch(() => ({})))?.user;
    if (!user) return [];
    let devices = [];
    if (user.signed) {
      const check = await verifyDeviceMap(user.signed, { nick: clean, account: user.account });
      if (!check.ok) return [];
      devices = check.map.devices.filter(d => d.alg === 'ed25519').map(d => ({ id: d.id, name: d.name, platform: d.platform, key: d.key }));
    } else if (user.publicKey) devices = [{ id: addressOf(user.publicKey), name: user.device || 'Vía', platform: user.platform || '', key: spkiB64(user.publicKey) }];
    const added = [];
    for (const d of devices) {
      if (d.key === spkiB64(this.me.publicKey)) continue;
      const known = this.state.peers.find(p => { try { return spkiB64(p.publicKey) === d.key; } catch { return false; } });
      if (known) {
        // Already a contact (say, it wrote first): the verified map is what proves it is @nick.
        if (user.signed && known.via?.nick !== clean) { known.via = { nick: clean, shortHandle: `@${clean}` }; added.push(known); }
        continue;
      }
      if (this.state.peers.some(p => p.id === d.id)) continue;
      const peer = { id: d.id, name: d.name || 'Vía', chatAlias: user.person || `@${clean}`, platform: d.platform || '', publicKey: `-----BEGIN PUBLIC KEY-----\n${d.key.replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----\n`, fingerprint: '', host: '', port: 0, via: { nick: clean, shortHandle: `@${clean}` }, addedAt: Date.now() };
      this.state.peers.push(peer); added.push(peer);
    }
    if (added.length) { this.save(); this.emit('change'); this.remoteChat.tick(); }
    return added;
  }
  // "My devices" come from the account's signed device map, not from what the relay says: every Ed25519 device in a
  // map signed by this account key becomes a peer (it can open E2EE sessions), and one dropped from the map stops being one.
  async syncAccountDevices() {
    const a = this.identity.private.account;
    const nick = String(this.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, '');
    const cfg = this.remoteChat?.settings?.();
    if (!a?.account || !nick || !cfg?.endpoint || !cfg?.accessKey || this.accountDevicesPending) return;
    this.accountDevicesPending = true;
    this.lastAccountDevicesAt = Date.now();
    try {
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`, {
        headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return;
      const user = (await res.json().catch(() => ({})))?.user;
      if (!user?.signed || user.accountId !== a.accountId) return;
      const known = this.state.account?.signed?.map?.version || 0;
      const check = await verifyDeviceMap(user.signed, { nick, account: a.account, minVersion: known });
      if (!check.ok) return;
      let changed = false;
      if (check.map.version > known) { this.state.account = { ...(this.state.account || {}), signed: user.signed }; changed = true; }
      const mine = spkiB64(this.me.publicKey);
      const inMap = new Set();
      for (const d of check.map.devices) {
        if (d.alg !== 'ed25519' || d.key === mine) continue;
        inMap.add(d.key);
        const pem = `-----BEGIN PUBLIC KEY-----\n${d.key.replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----\n`;
        const existing = this.state.peers.find(p => { try { return spkiB64(p.publicKey) === d.key; } catch { return false; } });
        if (existing) { if (!existing.ownDevice) { existing.ownDevice = true; changed = true; } continue; }
        this.state.peers.push({
          id: d.id, name: d.name || 'Vía', chatAlias: d.name || 'Vía', platform: d.platform || 'web', publicKey: pem,
          fingerprint: '', host: '', port: 0, via: { nick, shortHandle: `@${nick}` }, ownDevice: true, addedAt: Date.now(),
        });
        // Every device of the account hears about a new one (should-fix 6), except on its very first map.
        if (known) this.emit('incoming', { kind: 'device', title: 'Se sumó un equipo a tu cuenta', body: `${String(d.name || 'Un equipo').slice(0, 40)} · si no fuiste vos, quitalo desde Ajustes → Mis equipos.` });
        changed = true;
      }
      const before = this.state.peers.length;
      this.state.peers = this.state.peers.filter(p => { if (!p.ownDevice) return true; try { return inMap.has(spkiB64(p.publicKey)); } catch { return false; } });
      if (this.state.peers.length !== before) changed = true;
      if (changed) { this.save(); this.emit('change'); this.remoteChat.tick(); }
    } catch {}
    finally { this.accountDevicesPending = false; }
  }
  // Identity v2 (docs/identity.md): the account key exists from the first minute, kept in the encrypted vault.
  async ensureAccount() {
    if (this.joinedAccount) throw Object.assign(new Error('La clave de la cuenta no vive en este equipo.'), { status: 409 });
    if (this.identity.private.account?.privateKey) return this.identity.private.account;
    this.identity.private.account = await createAccount();
    await this.vault.save();
    return this.identity.private.account;
  }
  accountSummary() {
    const a = this.identity.private.account;
    const signed = this.state.account?.signed || null;
    return a ? { accountId: a.accountId, version: signed?.map?.version || 0, devices: (signed?.map?.devices || []).map(d => ({ ...d, self: d.key === spkiB64(this.me.publicKey), fingerprint: keyFingerprint(d.key) })), protected: Boolean(this.state.account?.recovery), published: this.state.account?.publishedVersion || 0 } : null;
  }
  // A fresh authenticator code (one use per 30 s step), for approvals that ask for it next to the native prompt.
  verifyStepupCode(code) {
    if (!this.identity.private.totp) return false;
    const step = verifyTotp(this.identity.private.totp, String(code || '').trim(), this.identity.private.lastTotpStep ?? -1);
    if (step === null) return false;
    this.identity.private.lastTotpStep = step;
    void this.vault.save().catch(() => {});
    return true;
  }
  // Takes a device out of the account (map version + 1, signed by the account key, published). Not this device.
  async removeAccountDevice(deviceId) {
    if (this.joinedAccount || !this.identity.private.account?.privateKey) throw Object.assign(new Error('Solo el equipo con la llave de la cuenta puede quitar equipos.'), { status: 409 });
    const nick = String(this.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, '');
    const cur = this.state.account?.signed;
    if (!nick || !cur?.map) throw Object.assign(new Error('Tu cuenta todavía no tiene equipos publicados.'), { status: 400 });
    const target = cur.map.devices.find(d => d.id === deviceId);
    if (!target) throw Object.assign(new Error('Ese equipo no está en tu cuenta.'), { status: 404 });
    if (deviceIn(cur.map, this.me.publicKey)?.id === deviceId) throw Object.assign(new Error('No podés quitar este mismo equipo.'), { status: 400 });
    const a = this.identity.private.account;
    const signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick, version: cur.map.version + 1, devices: cur.map.devices.filter(d => d.id !== deviceId) });
    this.state.account = { ...(this.state.account || {}), signed };
    this.save();
    await this.publishDirectory(true);
    if (!this.directoryStatus?.ok) throw Object.assign(new Error(`Quitamos «${target.name}» en este equipo, pero no se pudo publicar en el relay (${this.directoryStatus?.error || 'sin conexión'}). Se reintenta solo; revisá tu conexión.`), { status: 502 });
    await this.syncAccountDevices().catch(() => {});
    this.audit('Equipo quitado de la cuenta', target.name);
    return { removed: deviceId, version: signed.map.version };
  }
  // This device signs the next map version when it is not in the current one (first run or migration).
  async accountMap(nick) {
    const a = await this.ensureAccount();
    const cur = this.state.account?.signed;
    if (cur?.map?.nick === nick && deviceIn(cur.map, this.me.publicKey)) return cur;
    const self = await deviceEntry({ key: this.me.publicKey, alg: 'ed25519', name: this.me.name, platform: this.me.platform, protection: 'software' });
    const others = cur?.map?.nick === nick ? cur.map.devices.filter(d => d.id !== self.id) : [];
    const signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick, version: (cur?.map?.version || 0) + 1, devices: [...others, self] });
    this.state.account = { ...(this.state.account || {}), signed };
    this.save();
    return signed;
  }
  // QR linking (docs/sync.md §5): the account key adds a new device to the signed map (version + 1), publishes it
  // and takes the device as one of mine. The new device checks the published map itself before adopting the account,
  // so whoever relays the approval cannot make a browser join an account that did not sign it in.
  async linkDevice({ publicKey, name, platform = 'web' }) {
    const nick = String(this.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, '');
    if (!nick) throw Object.assign(new Error('Primero elegí tu @nick en este equipo.'), { status: 400 });
    if (crypto.createPublicKey(publicKey).asymmetricKeyType !== 'ed25519') throw Object.assign(new Error('Ese equipo no puede tener sesiones cifradas (clave no Ed25519).'), { status: 400 });
    const a = await this.ensureAccount();
    const cur = await this.accountMap(nick);
    const entry = await deviceEntry({ key: publicKey, alg: 'ed25519', name: name || 'Vía Web', platform, protection: 'software' });
    if (!cur.map.devices.some(d => d.id === entry.id)) {
      const signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick, version: cur.map.version + 1, devices: [...cur.map.devices, entry] });
      this.state.account = { ...(this.state.account || {}), signed };
      this.save();
    }
    await this.publishDirectory(true);
    if (!this.directoryStatus?.ok) throw Object.assign(new Error(`No se pudo publicar el equipo nuevo: ${this.directoryStatus?.error || 'relay fuera de línea'}`), { status: 502 });
    await this.syncAccountDevices().catch(() => {});
    this.audit('Equipo vinculado a la cuenta', `${entry.name} · @${nick}`);
    return { id: entry.id, name: entry.name, nick, person: this.state.chatIdentity?.person || nick };
  }
  // "Proteger mi cuenta": wraps the same account key with phrase + the authenticator secret, for recovery.
  async protectAccount(phrase) {
    const a = await this.ensureAccount();
    if (!this.identity.private.totp) throw Object.assign(new Error('Primero configurá el autenticador (2FA).'), { status: 400 });
    this.state.account = { ...(this.state.account || {}), recovery: wrapAccountKey({ privateKey: a.privateKey, accountId: a.accountId, phrase, totpSecret: this.identity.private.totp }), recoveryGatePending: true };
    this.save();
    await this.publishDirectory(true);
    if (!this.directoryStatus?.ok) throw Object.assign(new Error(this.directoryStatus?.error || 'No se pudo publicar la copia en el relay.'), { status: 502 });
    return this.accountSummary();
  }
  // "Ya tengo cuenta": @nick + phrase + a code from the authenticator bring the same account to this device.
  async recoverAccount({ nick, phrase, code }) {
    const cfg = this.remoteChat?.settings?.();
    const clean = String(nick || '').trim().toLowerCase().replace(/^@+/, '');
    if (!cfg?.endpoint || !cfg?.accessKey) throw Object.assign(new Error('Conectá el relay para recuperar la cuenta.'), { status: 400 });
    const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/account-recovery`, {
      method: 'POST', headers: { authorization: `Bearer ${cfg.accessKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ nick: clean, code: String(code || '') }), signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    const check = await verifyDeviceMap(data.signed, { nick: clean, account: data.account });
    if (!check.ok) throw Object.assign(new Error(check.error), { status: 502 });
    const { privateKey, totpSecret } = unwrapAccountKey(data.recovery, { phrase });
    // Recovering puts the account key here: this device is no longer a joined one (core/account-link.js).
    if (this.identity.private.account?.privateKey && this.identity.private.account.accountId !== check.accountId)
      this.identity.private.retiredAccounts = [...(this.identity.private.retiredAccounts || []), { ...this.identity.private.account, retiredAt: Date.now() }];
    delete this.identity.private.joined; delete this.identity.private.joinedMap;
    this.joinedAccount = false;
    this.identity.private.account = { account: check.map.account, accountId: check.accountId, privateKey };
    this.identity.private.totp = totpSecret; // the 2FA belongs to the account: this device uses the same one
    this.identity.private.lastTotpStep = -1;
    await this.vault.save();
    this.state.account = { signed: data.signed, recovery: data.recovery };
    this.state.chatIdentity = { ...(this.state.chatIdentity || {}), handle: clean };
    this.save();
    if (check.map.devices.length >= 5 && !deviceIn(check.map, this.me.publicKey)) {
      throw Object.assign(new Error('Tu cuenta ya tiene 5 equipos. Quitá uno desde Ajustes → Tus equipos.'), { status: 409 });
    }
    await this.publishDirectory(true);
    this.audit('Cuenta recuperada', `@${clean} en este equipo`);
    this.emit('change');
    return this.accountSummary();
  }
  relayProof(message) {
    const ts = Date.now();
    return { key: this.me.publicKey, ts, sig: signature(this.identity.private.signingKey, message(ts)).replace(/-/g, '+').replace(/_/g, '/') };
  }
  // Publishes the @nick in the relay directory, signed by the account (v2), with this device's handover for
  // nicks it had published before accounts existed. Falls back to the device-signed v1 route on older relays.
  async publishDirectory(force = false) {
    if (this.joinedAccount) return;
    const nick = String(this.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, '');
    const cfg = this.remoteChat?.settings?.();
    if (!nick || !cfg?.endpoint || !cfg?.accessKey || this.stopping || this.directoryPending) return;
    const signedNow = this.state.account?.signed;
    const fingerprint = `${nick}|${this.state.chatIdentity?.person || ''}|${signedNow?.map?.version || 0}|${Boolean(this.state.account?.recovery)}`;
    if (!force && this.directoryPublished === fingerprint && Date.now() - (this.lastDirectoryAt || 0) < 6 * 3600000) return;
    this.directoryPending = true;
    try {
      const a = await this.ensureAccount();
      const signed = await this.accountMap(nick);
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/account`, {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.accessKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          nick,
          person: this.state.chatIdentity?.person || '',
          address: this.me.id,
          signed,
          ...signClaim({ privateKey: a.privateKey, nick, version: signed.map.version }),
          migration: signMigration({ devicePrivateKey: this.identity.private.signingKey, nick, accountId: a.accountId }),
          ...(this.state.account?.recovery ? { recovery: this.state.account.recovery } : {}),
          ...(this.state.account?.recoveryGatePending && this.identity.private.totp ? { recoveryGate: { totp: this.identity.private.totp } } : {}),
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 404) { this.directoryPending = false; return this.publishDirectoryV1(nick, cfg); }
      const data = await res.json().catch(() => ({}));
      this.directoryStatus = res.ok ? { ok: true, nick, verified: true, secured: true } : { ok: false, nick, error: data.error || `HTTP ${res.status}` };
      if (res.ok) {
        this.directoryPublished = `${nick}|${this.state.chatIdentity?.person || ''}|${signed.map.version}|${Boolean(this.state.account?.recovery)}`;
        this.lastDirectoryAt = Date.now();
        this.state.account = { ...this.state.account, publishedVersion: signed.map.version, recoveryGatePending: false };
        this.save();
      }
    } catch (error) {
      this.directoryStatus = { ok: false, nick, error: error.message };
    } finally { this.directoryPending = false; }
  }
  async publishDirectoryV1(nick, cfg) {
    const fingerprint = `${nick}|${this.state.chatIdentity?.person || ''}|v1`;
    this.directoryPending = true;
    try {
      const ts = Date.now();
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory`, {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.accessKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          nick,
          person: this.state.chatIdentity?.person || '',
          device: this.me.name,
          platform: this.me.platform,
          publicKey: this.me.publicKey,
          address: this.me.id,
          ts,
          signature: signature(this.identity.private.signingKey, `via-directory-v1\n${nick}\n${ts}`).replace(/-/g, '+').replace(/_/g, '/'),
        }),
        signal: AbortSignal.timeout(6000),
      });
      const data = await res.json().catch(() => ({}));
      this.directoryStatus = res.ok ? { ok: true, nick, secured: Boolean(data.secured) } : { ok: false, nick, error: data.error || `HTTP ${res.status}` };
      if (res.ok) { this.directoryPublished = fingerprint; this.lastDirectoryAt = Date.now(); }
    } catch (error) {
      this.directoryStatus = { ok: false, nick, error: error.message };
    } finally { this.directoryPending = false; }
  }
  async syncRelayNearby(force = false) {
    if (!this.isDiscoveryActive() || this.stopping || this.remoteChat?.paused || this.relayNearbyPending) return;
    if (!force && Date.now() - this.lastRelayNearbyAt < 15000) return;
    const cfg = this.remoteChat?.settings?.();
    const endpoint = (cfg?.endpoint || this.remoteChat.defaultsNow().endpoint).replace(/\/+$/, '');
    const accessKey = cfg?.accessKey || this.remoteChat.defaultsNow().accessKey;
    if (!endpoint || !accessKey) return;
    this.relayNearbyPending = true;
    this.lastRelayNearbyAt = Date.now();
    try {
      const nick = String(this.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, '');
      const person = String(this.state.chatIdentity?.person || '').trim();
      const res = await fetch(`${endpoint}/v1/web/nearby`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessKey}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          id: this.me.id,
          nick,
          handle: nick,
          person,
          name: this.me.name,
          device: this.me.name,
          platform: this.me.platform,
          publicKey: this.me.publicKey,
          host: this.addresses[0] || '',
          port: this.peerPort,
          secured: this.hasSecondFactor(),
          discoverable: true,
          // Sent only while area mode is on; once after it is turned off, so the relay drops the area entry now.
          ...(this.isAreaDiscoveryOn() ? { area: true } : this.areaLeavePending ? { leaveArea: true } : {})
        }),
        signal: AbortSignal.timeout(3000)
      });
      if (!res.ok) return;
      if (!this.isAreaDiscoveryOn()) this.areaLeavePending = false;
      const data = await res.json().catch(() => null);
      const prevSig = [...this.relayNearby.values()].map(x => `${x.id}:${x.handle}:${x.name}`).sort().join('|');
      this.relayNearby.clear();
      const now = Date.now();
      for (const p of (Array.isArray(data?.nearby) ? data.nearby : [])) {
        if (!p?.id || p.id === this.me.id) continue;
        if (p.publicKey && p.publicKey === this.me.publicKey) continue;
        this.relayNearby.set(p.id, {
          id: cleanText(p.id, 80),
          nick: cleanText(p.nick || p.handle || '', 32),
          handle: cleanText(p.handle || p.nick || '', 32),
          person: cleanText(p.person || '', 60),
          name: cleanText(p.name || p.device || p.person || 'Usuario Vía', 60),
          device: cleanText(p.device || p.name || '', 60),
          platform: cleanText(p.platform || 'web', 20),
          publicKey: typeof p.publicKey === 'string' && p.publicKey.length <= 1024 ? p.publicKey.trim() : '',
          address: cleanText(p.address || '', 80),
          host: cleanText(p.host || '', 64),
          port: Number.isInteger(Number(p.port)) ? Number(p.port) : 0,
          relay: p.relay || { endpoint, accessKey },
          source: 'network',
          proximity: p.proximity === 'area' ? 'area' : 'same_network',
          seenAt: now
        });
      }
      const nextSig = [...this.relayNearby.values()].map(x => `${x.id}:${x.handle}:${x.name}`).sort().join('|');
      if (prevSig !== nextSig) this.emit('change');
    } catch {}
    finally { this.relayNearbyPending = false; }
  }
  tick() {
    if (this.isDiscoveryActive()) {
      this.announce();
      if (Date.now() - this.lastRelayNearbyAt > 15000) void this.syncRelayNearby();
    }
    void this.coordination.tick().catch(() => { this.coordinationError = 'No se pudo persistir la coordinación. Revisá el espacio disponible y reiniciá Vía.'; });
    this.remoteChat.tick();
    this.groups?.tick();
    if (Date.now() - (this.lastAccountDevicesAt || 0) > 30000) void this.syncAccountDevices();
    this.chat.tick();
    this.deviceSync.tick();
    void this.channels?.tick();
    if (this.remoteChat?.status === 'online') void this.publishDirectory();
    if (Date.now() - this.lastStunAt > 300000) void this.refreshStun();
    for (const peer of this.state.peers) void this.probePeer(peer.id);
    for (const [key, expires] of this.pairInvites) if (expires < Date.now()) this.pairInvites.delete(key);
    for (const [key, progress] of this.sharePreparations) if (progress.updatedAt < Date.now() - 120000) this.sharePreparations.delete(key);
    for (const transfer of this.transfers.values()) if (transfer.expiresAt < Date.now() && ['pending', 'accepted', 'verifying'].includes(transfer.status)) { transfer.status = 'cancelled'; this.controllers.get(transfer.id)?.abort(); this.controllers.delete(transfer.id); }
    for (const [key, time] of this.nonces) if (time < Date.now() - 120000) this.nonces.delete(key);
    for (const [key, result] of this.agentResults) if (result.expiresAt < Date.now()) this.agentResults.delete(key);
    for (const t of this.transfers.values()) if (t.agentId && !['completed', 'failed', 'cancelled'].includes(t.status)) { const agent = this.state.agents.find(a => a.id === t.agentId); if (!agent || agent.revokedAt || agent.expiresAt && agent.expiresAt <= Date.now()) this.cancelTransfer(t.id); }
    for (const [key, time] of this.stepups) if (time < Date.now()) this.stepups.delete(key);
    for (const [key, time] of this.trusted) if (time < Date.now()) this.trusted.delete(key);
    for (const [key, rate] of this.rates) if (rate.until < Date.now()) this.rates.delete(key);
    for (const [key, peer] of this.nearby) if (peer.seenAt < Date.now() - 60000) this.nearby.delete(key);
    for (const [key, peer] of this.relayNearby) if (peer.seenAt < Date.now() - 65000) this.relayNearby.delete(key);
    for (const [key, pair] of this.incomingPair) if (pair.expiresAt < Date.now()) this.incomingPair.delete(key);
    for (const share of this.state.shares) if (share.revokedAt || share.expiresAt < Date.now()) this.abortDownloads(share.id);
    if (this.tunnel?.url && !this.state.shares.some(s => s.access === 'internet' && !s.revokedAt && s.expiresAt > Date.now())) this.tunnel.stop();
  }
  // The network's relay; a test profile fetches its key from the staging site, so offline at start it retries
  // every 30 s until it has one (or the core stops, or someone configured a relay meanwhile).
  async useDefaultRelay() {
    clearTimeout(this.defaultRelayTimer);
    try { await this.remoteChat.useDefault(); } catch {
      if (this.stopping) return;
      this.defaultRelayTimer = setTimeout(() => {
        if (!this.stopping && !this.remoteChat.settings().endpoint && !this.remoteChat.paused) void this.useDefaultRelay();
      }, 30000);
      this.defaultRelayTimer.unref?.();
    }
  }
  async stop() {
    clearTimeout(this.defaultRelayTimer);
    if (this.historyTimer) this.syncHistory();
    this.messageHistory?.close();
    this.messageHistory = null;
    this.stopping = true; this.coordination.stop();
    await this.telegramArchive.stop();
    await this.vault?.flush();
    this.remoteChat.close();
    clearInterval(this.timer); this.channels?.stop(); this.tunnel?.stop();
    for (const controller of this.controllers.values()) controller.abort();
    for (const downloads of this.activeDownloads.values()) for (const res of downloads) res.destroy();
    if (this.udp) { try { this.udp.close(); } catch {} }
    await Promise.all([this.local, this.peerServer, this.guestServer].filter(Boolean).map(server => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); })));
    try { const current = JSON.parse(fs.readFileSync(path.join(this.directory, 'runtime.json'))); if (current.pid === process.pid && current.port === this.localPort) fs.rmSync(path.join(this.directory, 'runtime.json')); } catch {}
  }
  rate(key, max = 10, period = 60000) {
    let value = this.rates.get(key);
    if (!value || value.until < Date.now()) { value = { count: 0, until: Date.now() + period }; this.rates.set(key, value); }
    if (++value.count > max) fail('Demasiados intentos. Volvé a intentar en un minuto.', 429);
  }
  async handleLocal(req, res) {
    return handleLocalRequest(this, req, res, { rendererDir: RENDERER });
  }
  async action(action, p, auth) {
    if (action === 'history.search') {
      if (this.historyTimer) this.syncHistory();
      return { ids: this.messageHistory?.search(String(p?.peer || ''), p?.query) || [] };
    }
    if (action === 'discovery.area') return this.setAreaDiscovery(p?.enabled);
    return executeOwnerAction(this, action, p, auth);
  }
  async ingest(stream, { channelId, name, size, sha256, author = 'Vos', onProgress }) {
    if (this.channel(channelId).remote) fail('Importá primero en Privado y elegí Publicar en canal.');
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FILE) fail('El archivo debe pesar como máximo 5 GB.', 413);
    const space = await fsp.statfs(this.directory); if (space.bavail * space.bsize < size + 50 * 1024 ** 2) fail('No hay suficiente espacio disponible.', 507);
    const fileId = id(); const temporary = path.join(this.directory, 'tmp', fileId); const hash = crypto.createHash('sha256'); let written = 0;
    const folder = path.join(this.directory, 'files', fileId);
    let created = false, moved = false, destination;
    try {
      await pipeline(stream, new Transform({ transform(chunk, _enc, done) {
        written += chunk.length;
        if (written > size || written > MAX_FILE) return done(new Error('Tamaño de archivo inválido.'));
        hash.update(chunk); onProgress?.(written); done(null, chunk);
      } }), fs.createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
      const actual = hash.digest('hex');
      if (written !== size || (sha256 && !equal(actual, sha256))) fail('La integridad del archivo no coincide.');
      await fsp.mkdir(folder, { mode: 0o700 });
      created = true;
      destination = this.storedPath({ id: fileId, name });
      await fsp.rename(temporary, destination);
      moved = true;
      const file = { id: fileId, channelId, name: safeName(name), size, sha256: actual, createdAt: Date.now(), author };
      // Keep the mutation and rollback synchronous so overlapping ingests cannot interleave.
      const activity = this.state.activity;
      this.state.files.unshift(file);
      try {
        this.state.activity = [{ id: id(), action: 'Archivo publicado', detail: cleanText(file.name, 300), actor: author, at: Date.now() }, ...activity.slice(0, 299)];
        this.save();
      } catch (error) {
        this.state.files.shift();
        this.state.activity = activity;
        throw error;
      }
      try { this.emit('change'); } catch { console.warn('Archivo guardado. Falló la notificación local.'); }
      return file;
    } catch (error) {
      try {
        if (moved) await fsp.rm(destination, { force: true });
        else if (created || error.code !== 'EEXIST') await fsp.rm(temporary, { force: true });
        if (created) await fsp.rmdir(folder);
      } catch { console.warn('No se pudo completar la limpieza de la importación.'); }
      throw error;
    }
  }
  async createShare(p, actor = 'Vos') {
    // Browser links default to a publicly trusted HTTPS origin, including MCP calls.
    // Keep LAN-only access explicit; paired app transfers still use pinned LAN TLS.
    p = { ...p, access: p.access ?? (this.tunnel ? 'internet' : 'local') };
    const requestId = p.requestId;
    if (requestId && (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId))) fail('Identificador de preparación inválido.');
    if (requestId && this.sharePreparations.size >= 200) fail('Hay demasiadas preparaciones recientes. Esperá un momento.', 429);
    const progress = { index: 0, total: p.access === 'internet' ? 4 : 3, updatedAt: Date.now(), failed: false };
    const report = index => {
      progress.index = Math.max(progress.index, index); progress.updatedAt = Date.now();
      if (requestId) this.sharePreparations.set(requestId, { ...progress });
    };
    report(0);
    try { const result = await this.prepareShare(p, actor, report); report(progress.total); return result; }
    catch (error) { progress.failed = true; report(progress.index); throw error; }
  }
  async prepareShare(p, actor, report) {
    if (p.permission && p.permission !== 'read') fail('Los invitados solo pueden descargar archivos.', 403);
    const fileIds = [...new Set(p.fileIds || [])]; if (!fileIds.length || fileIds.length > 100) fail('Seleccioná entre 1 y 100 archivos.');
    fileIds.forEach(fileId => this.resource(fileId));
    const minutes = Number(p.minutes ?? 15); if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) fail('El vencimiento debe estar entre 1 minuto y 24 horas.');
    if (p.access && !['local', 'internet'].includes(p.access)) fail('Alcance de enlace inválido.');
    const remote = p.access === 'internet';
    if (remote && !this.tunnel) fail('Acceso externo no disponible en esta instalación.', 503);
    report(1);
    const publicOrigin = remote ? await this.tunnel.start(this.guestOrigin, phase => { if (phase === 'connecting') report(2); if (phase === 'ready') report(3); }) : null;
    if (remote && !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(publicOrigin || '')) fail('No se obtuvo una dirección HTTPS válida. Reintentá crear el enlace.', 503);
    const host = this.addresses.includes(p.host) ? p.host : this.addresses[0]; if (!remote && !host) fail('Conectate a una red para compartir un enlace local.');
    const secret = token(); const createdAt = Date.now(); const share = { id: id(), tokenHash: digest(secret), fileIds, label: fileIds.length === 1 ? this.resource(fileIds[0]).name : `${fileIds.length} archivos`, createdAt, expiresAt: createdAt + minutes * 60000, downloads: 0, actor, permission: 'read', access: remote ? 'internet' : 'local' };
    this.state.shares.unshift(share); this.audit(remote ? 'Enlace externo creado' : 'Enlace local creado', share.label, actor);
    const url = `${publicOrigin || `https://${host}:${this.peerPort}`}/s/${secret}`;
    report(remote ? 3 : 2);
    const qr = await QRCode.toDataURL(url, { margin: 2, width: 280 });
    return { id: share.id, fileIds, access: share.access, source: { name: this.me.name, localAddress: `${host || 'Sin red local'}:${this.peerPort}` }, permission: 'read', url, qr, expiresAt: share.expiresAt };
  }
  abortDownloads(shareId) { for (const res of this.activeDownloads.get(shareId) || []) res.destroy(); this.activeDownloads.delete(shareId); }
  serveFile(req, res, file, share) { return serveManagedFile(this, req, res, file, share); }
  handlePeer(req, res) { return handlePeerRequest(this, req, res); }
  validatePeer(peer) {
    if (!peer || typeof peer.id !== 'string' || peer.id.length > 60 || typeof peer.name !== 'string' || typeof peer.publicKey !== 'string' || peer.publicKey.length > 1024 || typeof peer.cert !== 'string' || peer.cert.length > 8192 || !Number.isInteger(peer.port) || peer.port < 1 || peer.port > 65535) fail('Identidad de dispositivo inválida.');
    try { if (crypto.createPublicKey(peer.publicKey).asymmetricKeyType !== 'ed25519') fail('Clave inválida.'); new crypto.X509Certificate(peer.cert); } catch { fail('Identidad criptográfica inválida.'); }
  }
  authenticatePeer(req) {
    this.rate(`peer:${req.socket.remoteAddress}`, 240);
    const h = req.headers; const peer = this.state.peers.find(p => p.id === h['x-via-device']); if (!peer) fail('Dispositivo no aprobado.', 401);
    const time = h['x-via-time']; const nonce = h['x-via-nonce']; const hash = h['x-via-hash'];
    if (!/^\d{13}$/.test(time || '') || Math.abs(Date.now() - Number(time)) > 60000 || typeof nonce !== 'string' || nonce.length > 60 || this.nonces.has(nonce) || !/^[a-f0-9]{64}$/.test(hash || '')) fail('Solicitud vencida o repetida.', 401);
    if (!verifySignature(peer.publicKey, `${req.method}\n${req.url}\n${time}\n${nonce}\n${hash}`, h['x-via-signature'])) fail('Firma inválida.', 401);
    this.nonces.set(nonce, Date.now());
    this.presence.set(peer.id, { ...this.presence.get(peer.id), status: 'online', seenAt: Date.now(), inboundSeenAt: Date.now(), error: undefined, ...(req.url === '/peer/inbox' ? { canPull: true } : {}) }); return peer;
  }
  async startPair(p) {
    const circle = ['own', 'family', 'friends'].includes(p.circle) ? p.circle : 'own';
    let expectedPublicKeyPem = '';
    let expectedNick = '';
    const candidateUri = String(p.url || '').trim() || (/^(?:via:\/\/|@[a-z0-9])/i.test(String(p.host || '').trim()) ? String(p.host).trim() : '');
    const isPairInviteUri = /^via:\/\/pair(?:\?|$)/i.test(candidateUri);
    if (candidateUri && !isPairInviteUri && /^(?:via:\/\/|@[a-z0-9])/i.test(candidateUri)) {
      const via = parseViaUri(candidateUri);
      expectedPublicKeyPem = via.publicKeyPem;
      expectedNick = via.nick;
      const manualHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(p.host || '') ? p.host : '';
      let resolvedHost = manualHost || via.host;
      let resolvedPort = Number(manualHost ? p.port : (via.port || p.port || 47437));
      if (!resolvedHost && via.id && this.nearby.has(via.id)) {
        const hit = this.nearby.get(via.id);
        resolvedHost = hit.host;
        resolvedPort = hit.port;
      }
      if (!resolvedHost && this.nearby.size) {
        const expectedDer = crypto.createPublicKey(expectedPublicKeyPem).export({ type: 'spki', format: 'der' });
        for (const cand of this.nearby.values()) {
          try {
            const info = await requestPeer({ host: cand.host, port: cand.port }, '/peer/info', { trusted: false, timeout: 1500 });
            if (info?.publicKey && crypto.createPublicKey(info.publicKey).export({ type: 'spki', format: 'der' }).equals(expectedDer)) {
              resolvedHost = cand.host;
              resolvedPort = cand.port;
              break;
            }
          } catch {}
        }
      }
      if (!resolvedHost && !expectedPublicKeyPem) {
        fail('No encontramos ese equipo en tu red local. Pedile que use «Copiar con red» o ingresá su dirección IPv4 y puerto.', 404);
      }
      p = { ...p, host: resolvedHost || '', port: resolvedPort || 0 };
    } else if (isPairInviteUri || p.url) {
      const u = new URL(isPairInviteUri ? candidateUri : p.url);
      if (u.protocol !== 'via:' || !['pair', 'link'].includes(u.hostname) || u.searchParams.get('v') !== '1' || !Number.isFinite(Number(u.searchParams.get('expires'))) || Number(u.searchParams.get('expires')) <= Date.now() || Number(u.searchParams.get('expires')) > Date.now() + 600000) fail('Invitación inválida o vencida.');
      p = Object.fromEntries(u.searchParams);
      if (!/^[a-f0-9]{64}$/.test(p.pin || '') || !/^[A-Za-z0-9_-]{40,50}$/.test(p.invitation || '')) fail('Invitación incompleta.');
      if (p.pub && !expectedPublicKeyPem) expectedPublicKeyPem = p.pub;
    }
    const targetPublicKeyPem = expectedPublicKeyPem || (typeof p.publicKey === 'string' ? p.publicKey.trim() : '');
    const hasValidLan = /^(\d{1,3}\.){3}\d{1,3}$/.test(p.host || '') && Number.isInteger(Number(p.port)) && Number(p.port) >= 1 && Number(p.port) <= 65535;
    const tryRelayPair = async (reason = '') => {
      if (!targetPublicKeyPem || this.remoteChat?.status !== 'online') {
        fail(reason || 'No encontramos ese equipo en tu red local y el Relay no está conectado.', 404);
      }
      const targetAddr = addressOf(targetPublicKeyPem);
      if (targetAddr === addressOf(this.me.publicKey)) fail('Esta dirección pertenece a tu propio equipo.');
      const pairId = token();
      const nonce = token();
      const expiresAt = Date.now() + 10 * 60000;
      const stubPeer = {
        id: p.id || `relay_${targetAddr.slice(0, 12)}`,
        name: cleanText(p.name || (expectedNick ? `@${expectedNick}` : 'Equipo Vía'), 60),
        platform: cleanText(p.platform || 'via', 20),
        publicKey: targetPublicKeyPem,
        host: '',
        port: 0,
        ...(expectedNick ? { viaHandle: `@${expectedNick}` } : {}),
      };
      const pairing = { id: pairId, peer: stubPeer, code: keyPairCode(this.me.publicKey, targetPublicKeyPem, nonce), status: 'pending', via: 'relay', circle, expiresAt };
      this.outgoingPair.set(pairing.id, pairing);
      this.persistPairs();
      const offerSig = signature(this.identity.private.signingKey, `via-pair-offer-v1\n${pairId}\n${nonce}\n${targetAddr}`);
      this.remoteChat.send({
        type: 'relay',
        to: targetAddr,
        payload: {
          type: 'pair.offer',
          id: pairId,
          nonce,
          circle,
          expiresAt,
          peer: this.me,
          invitation: p.invitation || undefined,
          sig: offerSig,
        },
      });
      this.emit('change');
      return { id: pairing.id, code: pairing.code, peer: publicPeer(stubPeer), via: 'relay' };
    };
    if (!hasValidLan) {
      if (targetPublicKeyPem) return tryRelayPair();
      fail('Ingresá una dirección IPv4 y un puerto válido.');
    }
    let peer;
    try {
      peer = await requestPeer({ host: p.host, port: Number(p.port) }, '/peer/info', { trusted: false, timeout: 3500 });
    } catch (err) {
      if (targetPublicKeyPem && this.remoteChat?.status === 'online') {
        return tryRelayPair(err?.message);
      }
      throw err;
    }
    this.validatePeer(peer);
    if (!this.sameNetwork(peer)) fail(this.network === 'canary' ? 'Ese equipo es de la red real: la red de pruebas no se vincula con él.' : 'Ese equipo es de la red de pruebas: no se vincula con tu cuenta real.', 403);
    if (expectedPublicKeyPem) {
      const actualDer = crypto.createPublicKey(peer.publicKey).export({ type: 'spki', format: 'der' });
      const expectedDer = crypto.createPublicKey(expectedPublicKeyPem).export({ type: 'spki', format: 'der' });
      if (!actualDer.equals(expectedDer)) fail('La clave pública del equipo no coincide con el identificador via://.', 403);
      if (expectedNick) peer.viaHandle = `@${expectedNick}`;
    }
    if (p.invitation && (peer.id !== p.id || digest(new crypto.X509Certificate(peer.cert).raw) !== p.pin)) fail('La identidad no coincide con el QR. No se vinculó el equipo.', 403);
    if (peer.id === this.me.id) fail('Esta dirección pertenece a tu propio equipo.');
    peer.host = p.host; peer.port = Number(p.port);
    const nonce = token();
    let result;
    try {
      result = await requestPeer(peer, '/peer/pair', { method: 'POST', body: { peer: this.me, nonce, ...(p.invitation ? { invitation: p.invitation } : {}) }, timeout: 4000 });
    } catch (err) {
      if (this.remoteChat?.status === 'online' && peer.publicKey) {
        p.id = peer.id; p.name = peer.name; p.platform = peer.platform; p.publicKey = peer.publicKey;
        return tryRelayPair(err?.message);
      }
      throw err;
    }
    const pairing = { id: result.id, peer, code: pairCode(this.me, peer, nonce), status: 'pending', expiresAt: result.expiresAt };
    this.outgoingPair.set(pairing.id, pairing);
    this.persistPairs();
    void (async () => {
      try {
        while (Date.now() < pairing.expiresAt) {
          const status = await requestPeer(peer, `/peer/pair/${pairing.id}`);
          if (status.status === 'accepted') {
            this.state.peers = this.state.peers.filter(x => x.id !== peer.id);
            this.state.peers.push(peer);
            this.state.chatPreferences[peer.id] = {
              circle,
              autoReceiveFiles: circle !== 'friends',
              allowSticky: circle !== 'friends',
              muted: false,
              receivePolicyVersion: 2,
            };
            this.persistPairs();
            this.emit('change');
            pairing.status = 'accepted';
            this.audit('Dispositivo vinculado', peer.name);
            return;
          }
          if (status.status === 'rejected') { pairing.status = 'rejected'; this.persistPairs(); return; }
          await new Promise(resolve => { const timer = setTimeout(resolve, 1500); timer.unref(); });
        }
        pairing.status = 'expired';
      } catch (error) { pairing.status = 'failed'; pairing.error = error.message; }
    })();
    return { id: pairing.id, code: pairing.code, peer: publicPeer(peer) };
  }
  async incomingFile(transfer) {
    transfer.receiptPreparing=true;
    // Only the receiver's explicit preference for the authenticated peer can opt in.
    if (this.chat.receivesAutomatically(transfer.peerId)) {
      try {
        const space = await fsp.statfs(this.directory);
        const reserved = [...this.transfers.values()].filter(t=>t!==transfer&&t.direction==='in'&&['accepted','transferring','verifying'].includes(t.status)).reduce((n,t)=>n+Math.max(0,t.size-(t.bytes||0)),0);
        if (this.chat.receivesAutomatically(transfer.peerId) && this.state.peers.some(p=>p.id===transfer.peerId) && transfer.status==='pending' && transfer.expiresAt>Date.now() && space.bavail*space.bsize >= reserved+transfer.size+50*1024**2) {
          transfer.autoReceived=true; transfer.status='accepted';
        }
      } catch { /* Leave the offer pending if storage cannot be reserved safely. */ }
    }
    delete transfer.receiptPreparing;
    this.chat.event(transfer);
    if (transfer.status==='pending') this.emit('incoming',{kind:'file',id:transfer.id,title:'Archivo entrante',body:`${transfer.peerName} quiere enviarte ${transfer.name}.`});
    this.emit('change');
  }
  cancelTransfer(transferId) {
    const transfer = this.transfers.get(transferId); if (!transfer || ['completed', 'failed', 'cancelled'].includes(transfer.status)) return;
    transfer.status = 'cancelled'; this.controllers.get(transferId)?.abort(); this.controllers.delete(transferId);
    this.changed?.();
  }
  deleteTransfer(transferId, { forEveryone = false } = {}) {
    if (typeof transferId !== 'string' || !transferId.trim()) fail('Transferencia no encontrada.');
    const transfer = this.transfers.get(transferId);
    const ev = (this.state.chatEvents || []).find(e => e && e.id === transferId);
    if (transfer) {
      this.controllers.get(transferId)?.abort();
      this.controllers.delete(transferId);
      this.transfers.delete(transferId);
    }
    if (Array.isArray(this.state.chatEvents)) {
      this.state.chatEvents = this.state.chatEvents.filter(e => e && e.id !== transferId);
    }
    const msgIdx = (this.state.messages || []).findIndex(m => m && (m.id === transferId || m.transferId === transferId));
    if (msgIdx >= 0) {
      return this.chat.deleteMessage(this.state.messages[msgIdx].id, { forEveryone });
    }
    let remoteQueued = false;
    const ref = transfer || ev;
    if (forEveryone && ref?.direction === 'out' && ref.peerId) {
      const peer = this.state.peers.find(p => p.id === ref.peerId);
      if (peer) {
        const entry = { peerId: peer.id, id: ref.id, at: Date.now() };
        this.state.pendingDeletes ||= [];
        if (!this.state.pendingDeletes.some(d => d.peerId === entry.peerId && d.id === entry.id)) {
          this.state.pendingDeletes.push(entry);
        }
        remoteQueued = true;
        void this.chat.deliverDelete(entry, peer);
      }
    }
    this.chat.changed();
    return { ok: true, deleted: Boolean(transfer || ev), forEveryone: Boolean(forEveryone && remoteQueued) };
  }
  async sendFile(p) {
    const file = this.resource(p.fileId); const peer = this.state.peers.find(x => x.id === p.peerId); if (!peer) fail('Elegí un equipo aprobado.');
    const transfer = { id: id(), fileId: file.id, name: file.name, size: file.size, peerId: peer.id, peerName: peer.name, direction: 'out', status: 'pending', bytes: 0, createdAt: Date.now() };
    this.transfers.set(transfer.id, transfer); this.chat.event(transfer); const controller = new AbortController(); this.controllers.set(transfer.id, controller);
    if (this.presence.get(peer.id)?.canPull && (this.presence.get(peer.id)?.inboundSeenAt || 0) > Date.now() - 20000) {
      transfer.mode = 'pull'; transfer.phase = 'waiting-acceptance'; transfer.expiresAt = Date.now() + 5 * 60000;
      return { id: transfer.id };
    }
    void (async () => {
      try {
        transfer.phase = 'connecting';
        await this.probePeer(peer.id, true);
        const offer = await this.remoteChat.paired(peer, '/peer/offer', { identity: this.identity, method: 'POST', body: { name: file.name, size: file.size, sha256: file.sha256 }, signal: controller.signal });
        transfer.route = offer.via || 'local'; transfer.phase = 'waiting-acceptance';
        const deadline = Date.now() + 5 * 60000;
        while (Date.now() < deadline) {
          if (controller.signal.aborted) throw new Error('Transferencia cancelada.');
          const result = await this.remoteChat.paired(peer, `/peer/offer/${offer.id}`, { identity: this.identity, signal: controller.signal, remoteOnly: offer.via === 'relay' });
          if (result.status === 'accepted') {
            transfer.status = 'transferring';
            const uploadOptions = { signal: controller.signal, onProgress: bytes => { transfer.bytes = bytes; } };
            if (offer.via === 'relay') await this.remoteChat.upload(peer, offer.id, { ...file, path: this.storedPath(file) }, uploadOptions);
            else await requestPeer(peer, `/peer/upload/${offer.id}`, { identity: this.identity, method: 'POST', file: { ...file, path: this.storedPath(file) }, signal: controller.signal, onProgress: bytes => { transfer.bytes = bytes; } });
            this.presence.set(peer.id, { status: 'online', seenAt: Date.now(), checkedAt: Date.now() }); transfer.status = 'completed'; file.lastSent = { peerName: peer.name, at: Date.now() }; this.audit('Archivo enviado', `${file.name} → ${peer.name}`); return;
          }
          if (['cancelled', 'failed', 'expired'].includes(result.status)) throw new Error('El destinatario canceló la transferencia o el permiso venció.');
          await new Promise(resolve => { const timer = setTimeout(resolve, 1000); timer.unref(); });
        }
        throw new Error('El destinatario no aceptó a tiempo.');
      } catch (error) {
        transfer.status = controller.signal.aborted ? 'cancelled' : 'failed';
        transfer.error = ['EHOSTUNREACH', 'ENETUNREACH', 'ECONNREFUSED', 'ETIMEDOUT'].includes(error.code)
          ? 'El equipo está sin conexión. Abrí Vía en ese dispositivo para recibir.'
          : (error.message || '').includes('Firma inválida')
            ? 'Las claves no coinciden con este equipo. Volvé a vincularlo desde Mis equipos para autorizar envíos directos.'
            : error.message;
        this.chat.event(transfer);
        this.emit('change');
      }
      finally { this.controllers.delete(transfer.id); }
    })();
    return { id: transfer.id };
  }
  importApprovedAgentFile(pending, agent, auth) { return importApprovedAgentFile(this, pending, agent, auth); }
  realAgentPath(agent, value) { return realAgentPath(this, agent, value); }
  agentAction(agent, action, p, context = {}) { return executeAgentAction(this, agent, action, p, context); }
  within(root, file) { const relative = path.relative(root, file); return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); }
  guestPage(title, body) { return renderGuestPage(VIA_WORDMARK, title, body); }
}
