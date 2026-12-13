import {
  WebRtcPeerManager,
  RTC_CHUNK_BYTES,
  RTC_CONNECT_TIMEOUT_MS,
  DEFAULT_ICE_SERVERS,
} from './webrtc-p2p.js';

export {
  WebRtcPeerManager,
  RTC_CHUNK_BYTES,
  RTC_CONNECT_TIMEOUT_MS,
  DEFAULT_ICE_SERVERS,
};

const enc = new TextEncoder();
const dec = new TextDecoder();

export function utf8(str) {
  return enc.encode(String(str ?? ''));
}

export function b64Encode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

export function b64Decode(str) {
  let clean = String(str || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4) clean += '=';
  try {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (err) {
    return new Uint8Array(0);
  }
}

export function b64uEncode(bytes) {
  return b64Encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function b64uDecode(str) {
  return b64Decode(str);
}

export function derToPem(der, label = 'PUBLIC KEY') {
  const b64 = b64Encode(der).replace(/(.{64})/g, '$1\n').replace(/\n$/, '');
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----\n`;
}

export function pemToDer(pem) {
  const body = String(pem || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return b64Decode(body);
}

const ED25519_SPKI_PREFIX = new Uint8Array([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);

/**
 * Extract the 43-character raw Ed25519 public key in base64url from a web keypair object.
 * @param {{ spkiB64Url?: string, publicKeyPem?: string } | null} kp
 * @returns {string}
 */
export function rawPubKeyB64UrlFromKeypair(kp) {
  if (!kp) return '';
  const bytes = kp.spkiB64Url ? b64uDecode(kp.spkiB64Url) : pemToDer(kp.publicKeyPem || '');
  if (!bytes || !bytes.length) return '';
  if (bytes.length === 44 && ED25519_SPKI_PREFIX.every((v, i) => bytes[i] === v)) {
    return b64uEncode(bytes.subarray(12));
  }
  if (bytes.length === 32) {
    return b64uEncode(bytes);
  }
  return '';
}

/**
 * Normalize a public key parameter (PEM, 43-char raw Ed25519 base64url, or 59-char SPKI base64url)
 * into a standard SPKI PEM string. Returns `''` if invalid.
 * @param {string} pk
 * @returns {string}
 */
export function publicKeyPemFromParam(pk) {
  const raw = String(pk || '').trim();
  if (!raw) return '';
  if (raw.includes('BEGIN PUBLIC KEY')) {
    const der = pemToDer(raw);
    return der.length === 44 ? raw : '';
  }
  if (!/^[A-Za-z0-9_-]{42,64}={0,2}$/.test(raw)) return '';
  const bytes = b64uDecode(raw);
  if (bytes.length === 32) {
    const der = new Uint8Array(44);
    der.set(ED25519_SPKI_PREFIX, 0);
    der.set(bytes, 12);
    return derToPem(der, 'PUBLIC KEY');
  }
  if (bytes.length === 44 && ED25519_SPKI_PREFIX.every((v, i) => bytes[i] === v)) {
    return derToPem(bytes, 'PUBLIC KEY');
  }
  return '';
}

/**
 * Parse a Magic Invite URL, hash fragment, `via://` URI, or `@nick#tag` string into normalized fields.
 * @param {string} input
 * @returns {{ nick: string, tag: string, pk: string, name: string, fullHandle: string } | null}
 */
export function parseMagicInviteInput(input) {
  const text = String(input || '').trim();
  if (!text) return null;

  let queryPart = '';
  let directRef = '';

  if (/^https?:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      queryPart = (u.hash || '').replace(/^#/, '') || (u.search || '').replace(/^\?/, '');
    } catch {
      return null;
    }
  } else if (text.includes('invite=')) {
    queryPart = text.replace(/^[#?]/, '');
  } else {
    directRef = text;
  }

  let nickRaw = '';
  let tag = '';
  let pk = '';
  let name = '';

  if (queryPart && queryPart.includes('invite=')) {
    const params = new URLSearchParams(queryPart);
    const inv = String(params.get('invite') || '').trim();
    pk = String(params.get('pk') || '').trim();
    name = String(params.get('n') || params.get('name') || '').trim().slice(0, 48);
    directRef = inv;
  }

  if (directRef) {
    const clean = directRef.replace(/^via:\/\//i, '').split('?')[0].trim();
    const hashIdx = clean.indexOf('#');
    const nickPart = hashIdx >= 0 ? clean.slice(0, hashIdx) : clean;
    const fragPart = hashIdx >= 0 ? clean.slice(hashIdx + 1).trim() : '';
    nickRaw = nickPart.replace(/^@+/, '');
    if (fragPart) {
      if (!pk && /^[A-Za-z0-9_-]{43}$/.test(fragPart) && publicKeyPemFromParam(fragPart)) {
        pk = fragPart;
        tag = fragPart.slice(0, 6);
      } else {
        tag = fragPart;
      }
    }
  }

  const nick = nickRaw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);

  if (!nick || nick.length < 2) return null;
  const effectiveTag = tag || (pk ? pk.slice(0, 6) : '');
  const fullHandle = `@${nick}${effectiveTag ? '#' + effectiveTag : ''}`;
  return { nick, tag: effectiveTag, pk, name, fullHandle };
}

export function hex(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
  return out;
}

export async function sha256Hex(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return hex(digest);
}

export async function addressFromPem(pemOrKey) {
  if (!pemOrKey) return '';
  if (typeof pemOrKey === 'object' && pemOrKey !== null) {
    if (pemOrKey instanceof Uint8Array || pemOrKey instanceof ArrayBuffer) {
      return sha256Hex(pemOrKey);
    }
    if (typeof pemOrKey.type === 'string' && typeof crypto !== 'undefined' && crypto?.subtle) {
      try {
        const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pemOrKey));
        return sha256Hex(spki);
      } catch {}
    }
  }
  const str = String(pemOrKey || '');
  if (!str.includes('-----') && /^[0-9a-fA-F]{64}$/.test(str)) {
    return str.toLowerCase();
  }
  const der = pemToDer(str);
  if (!der || !der.length) return '';
  return sha256Hex(der);
}

async function importPeerEd25519(pem) {
  const der = pemToDer(pem);
  return crypto.subtle.importKey('spki', der, { name: 'Ed25519' }, true, ['verify']);
}

export function resetWebKeypair(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const store = (storage && typeof storage.removeItem === 'function')
    ? storage
    : (typeof localStorage !== 'undefined' ? localStorage : null);
  try {
    store?.removeItem('via_web_keypair');
    store?.removeItem('via_web_keypair_v1');
  } catch {}
}

export async function ensureWebKeypair(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const store = (storage && typeof storage.getItem === 'function')
    ? storage
    : (typeof localStorage !== 'undefined' ? localStorage : null);
  let stored = null;
  try {
    const raw = store?.getItem('via_web_keypair') || store?.getItem('via_web_keypair_v1');
    if (raw) stored = JSON.parse(raw);
  } catch {}

  if (stored?.id && stored?.pkcs8B64 && stored?.spkiB64) {
    try {
      const pkcs8 = b64Decode(stored.pkcs8B64);
      const spki = b64Decode(stored.spkiB64);
      const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign']);
      const publicKey = await crypto.subtle.importKey('spki', spki, { name: 'Ed25519' }, true, ['verify']);
      const address = stored.address || await sha256Hex(spki);
      return {
        id: stored.id,
        publicKeyPem: stored.publicKeyPem || derToPem(spki, 'PUBLIC KEY'),
        spkiB64Url: stored.spkiB64Url || b64uEncode(spki),
        address,
        privateKey,
        publicKey
      };
    } catch {}
  }

  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  const id = crypto.randomUUID();
  const publicKeyPem = derToPem(spki, 'PUBLIC KEY');
  const spkiB64Url = b64uEncode(spki);
  const address = await sha256Hex(spki);

  const record = {
    id,
    pkcs8B64: b64Encode(pkcs8),
    spkiB64: b64Encode(spki),
    publicKeyPem,
    spkiB64Url,
    address
  };
  try {
    store?.setItem('via_web_keypair', JSON.stringify(record));
  } catch {}

  return {
    id,
    publicKeyPem,
    spkiB64Url,
    address,
    privateKey: pair.privateKey,
    publicKey: pair.publicKey
  };
}

const PQ_CAP = 'pq1';
const sha256B64u = async (text) => b64uEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text))));

// Peers that already completed a post-quantum handshake, kept in localStorage (no downgrade after that).
export function webPqPins(storage = typeof localStorage !== 'undefined' ? localStorage : null, key = 'via-pq-peers') {
  let list = [];
  try { list = JSON.parse(storage?.getItem(key) || '[]'); if (!Array.isArray(list)) list = []; } catch { list = []; }
  return {
    has: id => list.includes(id),
    add: id => { if (list.includes(id)) return; list.push(id); try { storage?.setItem(key, JSON.stringify(list.slice(-500))); } catch {} },
  };
}

/**
 * Same wire as core/remote-crypto.js: P-256 ECDH, plus ML-KEM-768 (FIPS 203) when both sides support it.
 * ML-KEM comes from a vendored @noble/post-quantum bundle; if it cannot load, the session stays classical.
 */
export class WebRemoteCrypto {
  constructor(identity, { pinned = null, pq = true } = {}) {
    this.identity = identity;
    this.sid = crypto.randomUUID();
    this.sessions = new Map();
    this.seen = new Map();
    this.pinned = pinned || { has: () => false, add: () => {} };
    this.ready = this.#init(pq);
  }

  async #init(pq) {
    this.ecPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', this.ecPair.publicKey));
    this.ecPubB64Url = b64uEncode(raw);
    if (pq) {
      try {
        const { ml_kem768 } = await import('./vendor/ml-kem.js');
        const kp = ml_kem768.keygen();
        this.kem = { lib: ml_kem768, secretKey: kp.secretKey, ek: b64uEncode(kp.publicKey) };
      } catch { this.kem = null; }
    }
  }

  async helloText(h) {
    if (!h.pq) return `via-remote-hello-v1\n${h.from}\n${h.to}\n${h.sid}\n${h.key}\n${h.at}`;
    const ct = h.pq.ct ? `${h.pq.target}\n${await sha256B64u(h.pq.ct)}` : '-';
    return `via-remote-hello-v2\n${h.from}\n${h.to}\n${h.sid}\n${h.key}\n${h.at}\n${await sha256B64u(h.pq.ek)}\n${ct}\n${h.pq.ok ? 'ok' : '-'}`;
  }

  wantsPq(peer) { return Boolean(this.kem && (this.pinned.has(peer.id) || this.sessions.get(peer.id)?.peerPq)); }

  isPostQuantum(peerId) { return Boolean(this.sessions.get(peerId)?.pqSend); }

  async #myAddress() {
    if (this.identity?.address) return this.identity.address;
    if (!this._addrPromise) {
      this._addrPromise = addressFromPem(this.identity?.publicKeyPem || this.identity?.publicKey || '');
    }
    return this._addrPromise;
  }

  async hello(peer) {
    await this.ready;
    const existing = this.sessions.get(peer.id);
    const myAddr = await this.#myAddress();
    const peerAddr = peer.relayAddress || await addressFromPem(peer.publicKey);
    const useAddr = !existing && peerAddr && (
      peer.id === peerAddr || peer.id.startsWith('peer_') || peer.id.startsWith('anon_')
    );
    const from = existing ? existing.localId : (useAddr ? myAddr : this.identity.id);
    const to = existing ? existing.remoteId : (useAddr ? peerAddr : peer.id);
    const h = {
      type: 'hello',
      from,
      to,
      sid: this.sid,
      key: this.ecPubB64Url,
      at: Date.now(),
      fromPublicKey: this.identity.publicKeyPem,
      fromName: this.identity.name || 'Vía Web',
      fromAlias: this.identity.alias || this.identity.name || 'Vía Web',
      fromPlatform: 'web'
    };
    if (this.kem) h.caps = [PQ_CAP];
    if (this.wantsPq(peer)) {
      h.pq = { ek: this.kem.ek };
      if (existing?.pqOutCt) Object.assign(h.pq, { target: existing.sid, ct: existing.pqOutCt });
      if (existing?.pqKey) h.pq.ok = true;
    }
    const sig = await crypto.subtle.sign({ name: 'Ed25519' }, this.identity.privateKey, utf8(await this.helloText(h)));
    h.signature = b64uEncode(sig);
    return h;
  }

  async accept(peer, h) {
    await this.ready;
    const myAddr = await this.#myAddress();
    const peerAddr = peer.relayAddress || await addressFromPem(peer.publicKey);
    const localId = typeof h?.to === 'string' ? h.to : '';
    const remoteId = typeof h?.from === 'string' ? h.from : '';
    const toValid = Boolean(localId && (localId === this.identity.id || (myAddr && localId === myAddr)));
    const fromValid = Boolean(remoteId && remoteId.length <= 128 && (
      remoteId === peer.id || remoteId === peerAddr || peer.id === peerAddr || peer.id.startsWith('peer_') || peer.id.startsWith('anon_')
    ));
    const pqShape = !h?.pq || (typeof h.pq.ek === 'string' && h.pq.ek.length === 1579 &&
      (!h.pq.ct || (typeof h.pq.ct === 'string' && h.pq.ct.length === 1451 && /^[a-zA-Z0-9-]{36}$/.test(String(h.pq.target || '')))));
    if (!h || !toValid || !fromValid || !pqShape ||
        !/^[a-zA-Z0-9-]{36}$/.test(String(h.sid || '')) ||
        typeof h.key !== 'string' || h.key.length !== 87 ||
        !Number.isSafeInteger(h.at) || Math.abs(Date.now() - h.at) > 120000) {
      throw new Error('Identidad remota inválida.');
    }
    const peerEdKey = await importPeerEd25519(peer.publicKey);
    const sigValid = await crypto.subtle.verify(
      { name: 'Ed25519' },
      peerEdKey,
      b64uDecode(h.signature),
      utf8(await this.helloText(h))
    );
    if (!sigValid) throw new Error('Firma de identidad remota inválida.');
    if (!h.pq && this.kem && this.pinned.has(peer.id)) throw new Error('El equipo remoto ya usaba cifrado post-cuántico: se rechaza la versión clásica.');
    const peerPq = Boolean(this.kem && (h.pq || (Array.isArray(h.caps) && h.caps.includes(PQ_CAP))));

    const prev = this.sessions.get(peer.id);
    if (prev && prev.sid === h.sid) {
      if (prev.localId === localId && prev.remoteId === remoteId) {
        return this.#acceptPq(peer, prev, h, peerPq);
      }
      const nextPairKey = [localId, remoteId].sort().join('|');
      const prevPairKey = [prev.localId, prev.remoteId].sort().join('|');
      if (nextPairKey >= prevPairKey) {
        return false;
      }
    }

    const raw = b64uDecode(h.key);
    if (raw.length !== 65 || raw[0] !== 4) throw new Error('Clave remota inválida.');

    const remoteEcKey = await crypto.subtle.importKey(
      'raw',
      raw,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: remoteEcKey }, this.ecPair.privateKey, 256));
    const hkdfKey = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    const context = [`${localId}:${this.sid}`, `${remoteId}:${h.sid}`].sort().join('\n');
    const aesKey = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(`via-remote-v1\n${context}`) },
      hkdfKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    const changed = !prev || prev.sid !== h.sid || prev.localId !== localId || prev.remoteId !== remoteId;
    const session = { sid: h.sid, key: aesKey, localId, remoteId, shared, context, peerPq };
    this.sessions.set(peer.id, session);
    await this.#acceptPq(peer, session, h, peerPq);
    return changed || peerPq;
  }

  // The side with the larger sid encapsulates; the other decapsulates and switches at once; the encapsulator switches on `ok`.
  async #acceptPq(peer, s, h, peerPq) {
    if (!this.kem || !peerPq) return false;
    const state = () => `${Boolean(s.pqKey)}|${Boolean(s.pqOutCt)}|${Boolean(s.pqSend)}|${Boolean(s.peerPq)}`;
    const before = state();
    s.peerPq = true;
    const encapsulator = this.sid > s.sid;
    if (h.pq) {
      this.pinned.add(peer.id);
      if (encapsulator && !s.pqOutCt) {
        const { cipherText, sharedSecret } = this.kem.lib.encapsulate(b64uDecode(h.pq.ek));
        s.pqOutCt = b64uEncode(cipherText);
        s.pqKey = await this.#hybridKey(s, sharedSecret);
      }
      if (!encapsulator && h.pq.ct && h.pq.target === this.sid && !s.pqKey) {
        s.pqKey = await this.#hybridKey(s, this.kem.lib.decapsulate(b64uDecode(h.pq.ct), this.kem.secretKey));
        s.pqSend = true;
      }
      if (encapsulator && h.pq.ok && s.pqKey) s.pqSend = true;
    }
    return before !== state();
  }

  async #hybridKey(s, kemSecret) {
    const ikm = new Uint8Array(s.shared.length + kemSecret.length);
    ikm.set(s.shared, 0); ikm.set(kemSecret, s.shared.length);
    const base = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(`via-remote-v2-pq\n${s.context}`) },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  aad(p) {
    return `via-remote-packet-v1\n${p.from}\n${p.to}\n${p.sid}\n${p.target}\n${p.id}\n${p.at}${p.pq ? '\npq' : ''}`;
  }

  has(peerId) {
    return this.sessions.has(peerId);
  }

  async seal(peer, value) {
    const session = this.sessions.get(peer.id);
    if (!session) throw new Error('El equipo remoto todavía no está conectado.');
    const p = {
      type: 'sealed',
      from: session.localId || this.identity.id,
      to: session.remoteId || peer.id,
      sid: this.sid,
      target: session.sid,
      id: crypto.randomUUID(),
      at: Date.now()
    };
    if (session.pqSend) p.pq = 1;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: utf8(this.aad(p)), tagLength: 128 },
      p.pq ? session.pqKey : session.key,
      utf8(JSON.stringify(value))
    );
    p.iv = b64uEncode(iv);
    p.data = b64uEncode(encrypted);
    return p;
  }

  async open(peer, p) {
    const session = this.sessions.get(peer.id);
    const expectedLocal = session?.localId || this.identity.id;
    const expectedRemote = session?.remoteId || peer.id;
    if (!session || !p || p.from !== expectedRemote || p.to !== expectedLocal ||
        p.sid !== session.sid || p.target !== this.sid ||
        typeof p.id !== 'string' || p.id.length !== 36 ||
        !Number.isSafeInteger(p.at) || Math.abs(Date.now() - p.at) > 120000 ||
        this.seen.has(p.id) || typeof p.data !== 'string' || p.data.length > 58000 ||
        typeof p.iv !== 'string' || p.iv.length !== 16) {
      throw new Error('Paquete remoto inválido o repetido.');
    }
    if (p.pq && !session.pqKey) throw new Error('Paquete post-cuántico antes de completar el intercambio.');
    if (!p.pq && session.pqSend && session.pqConfirmed) throw new Error('Se esperaba un paquete post-cuántico.');
    const rawData = b64uDecode(p.data);
    if (rawData.length < 16) throw new Error('Paquete remoto inválido.');
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64uDecode(p.iv), additionalData: utf8(this.aad(p)), tagLength: 128 },
      p.pq ? session.pqKey : session.key,
      rawData
    );
    const value = JSON.parse(dec.decode(decrypted));
    if (p.pq) { session.pqConfirmed = true; session.pqSend = true; }
    const now = Date.now();
    this.seen.set(p.id, now);
    for (const [id, at] of this.seen) {
      if (at < now - 120000 || this.seen.size > 2048) this.seen.delete(id);
    }
    return value;
  }
}

/**
 * Browser / WebCrypto client for the encrypted Vía relay.
 * Speaks the exact same wire protocol as core/remote.js and Android RemoteChat.java.
 */
export class WebRelayClient {
  constructor({ identity, endpoint, accessKey, getPeers, getAllowAnonymous, onUnknownPeer, onMessage, onReceipts, onDelete, onBackfillRequest, onStateChange, pqPins, onSync, onReact, onPin, onDelivered, onReady, onClose, onMailboxFrame }) {
    // Optional hooks: device sync, reactions/pins, delivery receipts and the relay mailbox (docs/mailbox.md).
    Object.assign(this, { onSync, onReact, onPin, onDelivered, onReady, onClose, onMailboxFrame });
    this.identity = identity;
    this.pqPins = pqPins || null;
    this.endpoint = endpoint || '';
    this.accessKey = accessKey || '';
    this.getPeers = getPeers;
    this.getAllowAnonymous = getAllowAnonymous || (() => true);
    this.onUnknownPeer = onUnknownPeer;
    this.onMessage = onMessage;
    this.onReceipts = onReceipts;
    this.onDelete = onDelete;
    this.onBackfillRequest = onBackfillRequest;
    this.onStateChange = onStateChange;

    this.status = this.endpoint && this.accessKey ? 'connecting' : 'disabled';
    this.error = '';
    this.socket = null;
    this.crypto = null;
    this.routes = new Map();
    this.pending = new Map();
    this.cache = new Map();
    this.generation = 0;
    this.retry = 0;
    this.next = 0;
    this.blocked = false;
    this.blockedUntil = 0;
    this.closed = false;
    this.peersSignature = '';
    this.helloAt = 0;
    this.pingAt = 0;
    this.pongAt = Date.now();

    this._timer = setInterval(() => { void this.tick(); }, 20000);
    if (this._timer?.unref) this._timer.unref();
    void this.tick();
  }

  change(status, error = '') {
    if (this.status === status && this.error === error) return;
    this.status = status;
    this.error = error;
    try { this.onStateChange?.(this.snapshot()); } catch {}
  }

  snapshot() {
    const peers = (this.getPeers?.() || []);
    const now = Date.now();
    return {
      enabled: Boolean(this.endpoint && this.accessKey),
      endpoint: this.endpoint,
      status: this.status,
      message: this.error || '',
      peers: [...this.routes.entries()]
        .filter(([id, at]) => at > now - 90000 && peers.some(p => p.id === id))
        .map(([id]) => ({ id, route: 'relay' }))
    };
  }

  async #peerEntries() {
    const rawPeers = (this.getPeers?.() || []).filter(p => p && p.publicKey);
    const out = [];
    for (const p of rawPeers) {
      try {
        const addr = p.relayAddress || await addressFromPem(p.publicKey);
        if (addr) out.push({ peer: p, addr });
      } catch {}
    }
    return out;
  }

  async #peersSig() {
    const entries = await this.#peerEntries();
    return entries.map(e => e.addr).sort().join(',');
  }

  sendFrame(obj) {
    if (!this.socket || this.socket.readyState !== 1) {
      throw new Error('Puente remoto desconectado.');
    }
    this.socket.send(JSON.stringify(obj));
  }

  async relayToPeer(peer, payload) {
    const to = peer.relayAddress || await addressFromPem(peer.publicKey);
    if (!to) throw new Error('Clave pública del equipo ausente.');
    this.sendFrame({ type: 'relay', to, payload });
  }

  stopSocket(nextStatus = 'disabled', msg = '') {
    this.generation++;
    const ws = this.socket;
    this.socket = null;
    if (ws) {
      try { ws.close(); } catch {}
    }
    this.crypto = null;
    this.routes.clear();
    for (const p of this.pending.values()) {
      p.reject(new Error('Conexión remota cerrada.'));
    }
    this.pending.clear();
    this.change(nextStatus, msg);
  }

  close() {
    this.closed = true;
    clearInterval(this._timer);
    this.stopSocket('disabled', '');
  }

  async syncPeers() {
    if (this.closed) return;
    await this.tick();
  }

  reconnectNow() {
    if (this.closed) return;
    this.blocked = false;
    this.retry = 0;
    this.next = 0;
    if (!this.endpoint || !this.accessKey) return;
    if (this.socket && this.status !== 'online') {
      this.stopSocket('connecting', '');
    }
    void this.tick();
  }

  async tick() {
    if (this.closed || !this.endpoint || !this.accessKey) return;
    if (this.blocked && Date.now() >= this.blockedUntil) this.blocked = false;
    const now = Date.now();
    for (const [k, v] of this.cache) {
      if (v.at < now - 120000) this.cache.delete(k);
    }
    const sig = await this.#peersSig();
    if (this.socket && sig !== this.peersSignature) {
      this.peersSignature = sig;
      if (!this.getAllowAnonymous()) {
        this.stopSocket('connecting', '');
        this.next = 0;
      } else if (this.status === 'online' && this.crypto) {
        const entries = await this.#peerEntries();
        for (const { peer } of entries) {
          if (!this.crypto.has(peer.id)) {
            try {
              await this.relayToPeer(peer, await this.crypto.hello(peer));
            } catch {}
          }
        }
      }
    }
    if (!this.socket && !this.blocked && now >= this.next) {
      await this.connect();
      return;
    }
    if (this.socket && this.status === 'online' && now - this.helloAt > 60000 && this.crypto) {
      this.helloAt = now;
      const entries = await this.#peerEntries();
      for (const { peer } of entries) {
        try {
          await this.relayToPeer(peer, await this.crypto.hello(peer));
        } catch {}
      }
    }
    if (this.socket && this.status === 'online') {
      const idleMs = Math.max(0, now - (this.lastTrafficAt || this.pongAt || now));
      const pingInterval = idleMs >= 30 * 60000 ? 300000 : idleMs >= 5 * 60000 ? 120000 : 30000;
      const lastRef = Math.max(this.pingAt || 0, this.lastTrafficAt || 0);
      if (this.pingAt && (now - Math.max(this.pongAt || 0, this.lastTrafficAt || 0)) > Math.max(90000, pingInterval * 2)) {
        try { this.socket.close(); } catch {}
        return;
      }
      if (now - lastRef >= pingInterval) {
        this.pingAt = now;
        try { this.socket.send('ping'); } catch {}
      }
    }
  }

  async connect() {
    if (this.closed || !this.endpoint || !this.accessKey) return;
    const generation = ++this.generation;
    const sig = await this.#peersSig();
    this.peersSignature = sig;
    this.crypto = new WebRemoteCrypto(this.identity, { pinned: this.pqPins || webPqPins() });
    await this.crypto.ready;
    if (this.generation !== generation || this.closed) return;

    this.change('connecting', '');
    const wsUrl = `${this.endpoint.replace(/^https?:/, 'wss:')}/v1/connect/${this.identity.address}`;
    const ws = new WebSocket(wsUrl, ['via.v1', `token.${this.accessKey}`]);
    this.socket = ws;
    this.helloAt = Date.now();
    this.pingAt = 0;
    this.pongAt = Date.now();
    this.lastTrafficAt = Date.now();

    const connectTimer = setTimeout(() => {
      if (this.socket === ws && this.status !== 'online') {
        try { ws.close(); } catch {}
      }
    }, 15000);

    ws.addEventListener('message', (e) => {
      if (this.generation !== generation || this.socket !== ws) return;
      if (typeof e.data !== 'string') return;
      if (e.data === 'pong') {
        this.pongAt = Date.now();
        return;
      }
      if (e.data.length > 61440) return;
      try {
        const frame = JSON.parse(e.data);
        void this.receive(frame).catch(() => {});
      } catch {}
    });

    ws.addEventListener('error', () => {});

    ws.addEventListener('close', () => {
      clearTimeout(connectTimer);
      if (this.generation !== generation) return;
      this.socket = null;
      this.crypto = null;
      this.routes.clear();
      try { this.onClose?.(); } catch {}
      this.next = Date.now() + Math.min(60000, 1000 * 2 ** Math.min(this.retry++, 6)) + Math.random() * 1000;
      for (const p of this.pending.values()) {
        p.reject(new Error('El puente se desconectó. El envío sigue pendiente.'));
      }
      this.pending.clear();
      this.change(
        this.blocked ? 'limited' : 'offline',
        this.blocked ? 'Se alcanzó el límite del puente.' : `Sin conexión con el puente (${this.endpoint}). Reintentando…`
      );
    });
  }

  async receive(frame) {
    if (!frame || typeof frame !== 'object') return;
    if (frame.type === 'challenge') {
      const authMsg = `via-relay-auth-v1\n${this.identity.address}\n${frame.nonce}`;
      const sigBytes = await crypto.subtle.sign({ name: 'Ed25519' }, this.identity.privateKey, utf8(authMsg));
      const allowed = (await this.#peerEntries()).map(e => e.addr);
      this.sendFrame({
        type: 'auth',
        publicKey: this.identity.spkiB64Url,
        signature: b64uEncode(sigBytes),
        allowed,
        allowAnonymous: Boolean(this.getAllowAnonymous())
      });
      return;
    }
    if (frame.type === 'limited') {
      this.blocked = true;
      this.blockedUntil = (Math.floor(Date.now() / 86400000) + 1) * 86400000;
      return;
    }
    if (typeof frame.type === 'string' && frame.type.startsWith('mailbox.')) { await this.onMailboxFrame?.(frame); return; }
    if (frame.type === 'ready') {
      this.retry = 0;
      this.caps = Array.isArray(frame.caps) ? frame.caps : [];
      this.change('online', '');
      try { if (this.caps.includes('mailbox1')) void this.onReady?.(); } catch {}
      const entries = await this.#peerEntries();
      for (const { peer } of entries) {
        try {
          if (this.crypto) await this.relayToPeer(peer, await this.crypto.hello(peer));
        } catch {}
      }
      return;
    }
    if (frame.type !== 'relay' || !this.crypto) return;

    const entries = await this.#peerEntries();
    let match = entries.find(e => e.addr === frame.from);
    if (!match && this.getAllowAnonymous()) {
      const fp = frame.payload?.fromPublicKey;
      if (typeof fp === 'string' && fp.includes('BEGIN PUBLIC KEY')) {
        try {
          if ((await addressFromPem(fp)) === frame.from) {
            const added = await this.onUnknownPeer?.({
              from: frame.from,
              id: frame.payload?.from || frame.from,
              publicKey: fp,
              name: frame.payload.fromName || '@anonimo',
              alias: frame.payload.fromAlias || frame.payload.fromName || '@anonimo',
              platform: frame.payload.fromPlatform || 'web'
            });
            if (added) match = { peer: added, addr: frame.from };
          }
        } catch {}
      }
    }
    if (!match || !this.crypto) return;
    const peer = match.peer;

    if (frame.payload?.type === 'hello') {
      const changed = await this.crypto.accept(peer, frame.payload);
      const isNewRoute = !this.routes.has(peer.id);
      this.routes.set(peer.id, Date.now());
      if (changed) {
        await this.relayToPeer(peer, await this.crypto.hello(peer));
      }
      if (changed || isNewRoute) {
        try { this.onStateChange?.(this.snapshot()); } catch {}
      }
      return;
    }

    const value = await this.crypto.open(peer, frame.payload);
    const isNewRoute = !this.routes.has(peer.id);
    this.routes.set(peer.id, Date.now());
    if (isNewRoute) {
      try { this.onStateChange?.(this.snapshot()); } catch {}
    }

    if (value.kind === 'response') {
      const p = this.pending.get(value.id);
      if (!p || p.peerId !== peer.id) return;
      if (value.error) p.reject(new Error(value.error));
      else p.resolve(value.body);
      return;
    }

    if (value.kind !== 'request' || typeof value.id !== 'string' || value.id.length !== 36 || typeof value.op !== 'string') {
      return;
    }

    const cacheKey = `${peer.id}:${value.id}`;
    let entry = this.cache.get(cacheKey);
    if (!entry) {
      if (this.cache.size >= 256) return;
      const promise = Promise.resolve()
        .then(() => this.dispatch(peer, value.op, value.body || {}))
        .then(
          body => ({ kind: 'response', id: value.id, body }),
          () => ({ kind: 'response', id: value.id, error: 'El equipo rechazó la operación o no está disponible.' })
        );
      entry = { at: Date.now(), promise };
      this.cache.set(cacheKey, entry);
    }

    const response = await entry.promise;
    if (!this.crypto || !this.socket) return;
    await this.relayToPeer(peer, await this.crypto.seal(peer, response));
  }

  async dispatch(peer, op, body) {
    if (op === 'chat.message') {
      if (this.onMessage) return await this.onMessage(peer, body);
      return { ok: true, id: body.id || '', chat: true };
    }
    if (op === 'chat.receipts') {
      if (this.onReceipts) await this.onReceipts(peer, body.receipts || []);
      return { ok: true };
    }
    if (op === 'chat.delete') {
      if (this.onDelete) await this.onDelete(peer, body);
      return { ok: true, deleted: true };
    }
    if (op === 'chat.react') {
      if (this.onReact) await this.onReact(peer, body);
      return { ok: true };
    }
    if (op === 'account.sync' && this.onSync) return await this.onSync(peer, body);
    if (op === 'chat.delivered') { if (this.onDelivered) await this.onDelivered(peer, body?.ids || []); return { ok: true }; }
    if (op === 'chat.pin') { if (this.onPin) await this.onPin(peer, body); return { ok: true }; }
    if (op === 'chat.backfill') {
      if (this.onBackfillRequest) return await this.onBackfillRequest(peer, body);
      return { ok: true, messages: [] };
    }
    if (op === 'rtc.offer' || op === 'rtc.answer' || op === 'rtc.ice') {
      if (this.rtcTransport) {
        return await this.rtcTransport.handleSignal(peer.id, {
          kind: op,
          sid: body.sid,
          at: body.at,
          payload: body.payload || body,
        });
      }
      return { ok: true, handled: false };
    }
    throw new Error('Operación no permitida.');
  }

  async request(peer, op, body = {}) {
    if (!peer?.publicKey) {
      throw new Error('Falta clave criptográfica del destinatario.');
    }
    if ((this.status !== 'online' || !this.crypto) && !this.closed && this.endpoint && this.accessKey) {
      void this.tick();
      for (let i = 0; i < 50 && (this.status !== 'online' || !this.crypto) && !this.closed; i++) {
        await new Promise(r => setTimeout(r, 100));
      }
    }
    if (this.status !== 'online' || !this.crypto) {
      throw new Error('El puente remoto no está disponible.');
    }
    if (!this.crypto.has(peer.id)) {
      await this.relayToPeer(peer, await this.crypto.hello(peer));
      for (let i = 0; i < 50 && !this.crypto?.has(peer.id) && !this.closed; i++) {
        await new Promise(r => setTimeout(r, 100));
      }
    }
    if (!this.crypto?.has(peer.id) || this.pending.size >= 8) {
      throw new Error('El destinatario está desconectado.');
    }
    const id = crypto.randomUUID();
    const sealed = await this.crypto.seal(peer, { kind: 'request', id, op, body });
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        this.pending.set(id, { peerId: peer.id, resolve, reject });
        timer = setTimeout(() => reject(new Error('El destinatario no respondió.')), 12000);
        this.relayToPeer(peer, sealed).catch(reject);
      });
    } finally {
      clearTimeout(timer);
      this.pending.delete(id);
    }
  }
}

/**
 * Wires `WebRtcPeerManager` over the E2EE web relay (`rtc.offer`, `rtc.answer`, `rtc.ice`),
 * enabling direct P2P DataChannel chat and >5 MiB chunked file transfers between web/desktop
 * peers with automatic 5-second fallback to the blind relay (`blind_relay`).
 *
 * @param {object} options
 * @param {(peerId: string, signal: { kind: string, sid: string, at: number, payload: object }) => (void | Promise<any>)} options.sendRelayFrame
 * @param {(peerId: string, payload: any) => void} [options.onDirectMessage]
 * @param {(peerId: string, fileInfo: { id: string, name: string, size: number, mime: string, bytesReceived: number, buffer: Uint8Array }) => void} [options.onDirectFile]
 * @param {(peerId: string, chunkInfo: object) => void} [options.onDirectFileChunk]
 * @param {(peerId: string, route: 'webrtc_direct' | 'blind_relay', detail?: object) => void} [options.onRouteChange]
 * @param {(config: RTCConfiguration) => RTCPeerConnection} [options.createPeerConnection]
 * @param {Array<RTCIceServer>} [options.iceServers]
 * @param {number} [options.connectTimeoutMs]
 */
export function createWebRtcDirectTransport({
  sendRelayFrame,
  onDirectMessage = null,
  onDirectFile = null,
  onDirectFileChunk = null,
  onRouteChange = null,
  createPeerConnection,
  iceServers = DEFAULT_ICE_SERVERS,
  connectTimeoutMs = RTC_CONNECT_TIMEOUT_MS,
} = {}) {
  if (typeof sendRelayFrame !== 'function') {
    throw new TypeError('createWebRtcDirectTransport requires a sendRelayFrame(peerId, signal) function.');
  }

  const routes = new Map();

  const updateRoute = (peerId, nextRoute, detail = {}) => {
    const prev = routes.get(peerId);
    routes.set(peerId, nextRoute);
    if (prev !== nextRoute && typeof onRouteChange === 'function') {
      try {
        onRouteChange(peerId, nextRoute, detail);
      } catch {}
    }
  };

  const manager = new WebRtcPeerManager({
    sendSignal: async (peerId, signal) => {
      await sendRelayFrame(peerId, signal);
    },
    onMessage: (peerId, payload) => {
      if (typeof onDirectMessage === 'function') {
        onDirectMessage(peerId, payload);
      }
    },
    onFileChunk: (peerId, chunkInfo) => {
      if (typeof onDirectFileChunk === 'function') {
        onDirectFileChunk(peerId, chunkInfo);
      }
    },
    onFileComplete: (peerId, fileInfo) => {
      if (typeof onDirectFile === 'function') {
        onDirectFile(peerId, fileInfo);
      }
    },
    onStateChange: (peerId, state, detail) => {
      if (state === 'open') {
        updateRoute(peerId, 'webrtc_direct', { state, ...detail });
      } else if (state === 'closed') {
        updateRoute(peerId, 'blind_relay', { state, ...detail });
      }
    },
    iceServers,
    connectTimeoutMs,
    ...(typeof createPeerConnection === 'function' ? { createPeerConnection } : {}),
  });

  return {
    manager,
    chunkBytes: RTC_CHUNK_BYTES,
    connectTimeoutMs,

    isOpen(peerId) {
      return manager.isOpen(peerId);
    },

    getRoute(peerId) {
      if (manager.isOpen(peerId)) return 'webrtc_direct';
      return routes.get(peerId) || 'blind_relay';
    },

    async connect(peerId) {
      if (manager.isOpen(peerId)) {
        updateRoute(peerId, 'webrtc_direct', { reused: true });
        return { connected: true, route: 'webrtc_direct', reused: true };
      }
      const res = await manager.connect(peerId);
      if (res.connected) {
        updateRoute(peerId, 'webrtc_direct', { sid: res.sid });
        return { connected: true, route: 'webrtc_direct', sid: res.sid, reused: Boolean(res.reused) };
      }
      updateRoute(peerId, 'blind_relay', { reason: res.reason || 'ice_timeout' });
      return {
        connected: false,
        route: 'blind_relay',
        reason: res.reason || 'ice_timeout',
      };
    },

    async handleSignal(peerId, signal) {
      return manager.handleSignal(peerId, signal);
    },

    async sendChat(peerId, message, { autoConnect = true, fallbackSend = null } = {}) {
      if (!manager.isOpen(peerId) && autoConnect) {
        await this.connect(peerId);
      }
      if (manager.isOpen(peerId)) {
        manager.sendJson(peerId, message);
        return { ok: true, route: 'webrtc_direct', fallback: false };
      }
      updateRoute(peerId, 'blind_relay', { reason: 'chat_fallback' });
      if (typeof fallbackSend === 'function') {
        const result = await fallbackSend(peerId, message);
        return { ok: true, route: 'blind_relay', fallback: true, result };
      }
      const result = await sendRelayFrame(peerId, {
        kind: 'chat.message',
        at: Date.now(),
        payload: message,
      });
      return { ok: true, route: 'blind_relay', fallback: true, result };
    },

    async sendFile(peerId, file, { onProgress = null, chunkBytes = RTC_CHUNK_BYTES, autoConnect = true, fallbackSend = null } = {}) {
      if (!manager.isOpen(peerId) && autoConnect) {
        await this.connect(peerId);
      }
      if (manager.isOpen(peerId)) {
        const res = await manager.sendFile(peerId, file, { onProgress, chunkBytes });
        return { ok: true, route: 'webrtc_direct', fallback: false, ...res };
      }
      updateRoute(peerId, 'blind_relay', { reason: 'file_fallback' });
      if (typeof fallbackSend === 'function') {
        const result = await fallbackSend(peerId, file);
        return { ok: true, route: 'blind_relay', fallback: true, result };
      }
      throw new Error('No se pudo abrir el canal directo WebRTC P2P para transferir el archivo.');
    },

    close(peerId, reason = 'closed') {
      manager.close(peerId, reason);
      updateRoute(peerId, 'blind_relay', { reason });
    },

    closeAll() {
      manager.closeAll();
      for (const peerId of routes.keys()) {
        updateRoute(peerId, 'blind_relay', { reason: 'close_all' });
      }
    },
  };
}
