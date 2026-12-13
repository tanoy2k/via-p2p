import crypto from 'node:crypto';
import { signature, verifySignature } from './identity.js';
export const addressOf = pem => crypto.createHash('sha256').update(crypto.createPublicKey(pem).export({ type: 'spki', format: 'der' })).digest('hex');

// Hybrid post-quantum session (P-256 ECDH + ML-KEM-768, FIPS 203). Both secrets feed the session key, so reading
// the traffic needs breaking both. Negotiated per peer: older Vía keeps the classical v1 handshake until it
// updates, and once a peer has spoken PQ it is pinned (a later classical hello from it is refused: no downgrade).
export const PQ_CAP = 'pq1';
const sha = b => crypto.createHash('sha256').update(b).digest('base64url');
const helloText = h => h.pq
  ? `via-remote-hello-v2\n${h.from}\n${h.to}\n${h.sid}\n${h.key}\n${h.at}\n${sha(h.pq.ek)}\n${h.pq.ct ? `${h.pq.target}\n${sha(h.pq.ct)}` : '-'}\n${h.pq.ok ? 'ok' : '-'}`
  : `via-remote-hello-v1\n${h.from}\n${h.to}\n${h.sid}\n${h.key}\n${h.at}`;

// ML-KEM keys travel raw (FIPS 203 encoding, 1184 B) so Node, BouncyCastle and browsers interoperate.
// Node only speaks SPKI DER for ML-KEM, which is this fixed 22-byte prefix plus the raw key.
const MLKEM768_SPKI_PREFIX = Buffer.from('308204b2300b0609608648016503040402038204a100', 'hex');
export const MLKEM768_EK_BYTES = 1184, MLKEM768_CT_BYTES = 1088;
const rawEk = spki => { if (spki.length !== MLKEM768_SPKI_PREFIX.length + MLKEM768_EK_BYTES || !spki.subarray(0, 22).equals(MLKEM768_SPKI_PREFIX)) throw Error('ML-KEM inesperado.'); return spki.subarray(22); };
const ekKey = raw => crypto.createPublicKey({ key: Buffer.concat([MLKEM768_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });

let pqSupported = null;
export function mlKemSupported() {
  if (pqSupported === null) {
    try { pqSupported = typeof crypto.encapsulate === 'function' && Boolean(crypto.generateKeyPairSync('ml-kem-768').publicKey); } catch { pqSupported = false; }
  }
  return pqSupported;
}

export class RemoteCrypto {
  constructor(identity, { pq = mlKemSupported(), pinned = null } = {}) {
    this.identity = identity; this.sid = crypto.randomUUID(); this.ec = crypto.createECDH('prime256v1'); this.ec.generateKeys(); this.sessions = new Map(); this.seen = new Map();
    // pinned: Set-like of peer ids that already spoke PQ (persisted by the caller).
    this.pinned = pinned || new Set();
    if (pq) {
      const kp = crypto.generateKeyPairSync('ml-kem-768');
      this.kem = { privateKey: kp.privateKey, ek: rawEk(kp.publicKey.export({ type: 'spki', format: 'der' })).toString('base64url') };
    }
  }
  // A peer gets the signed PQ hello only once it advertised (or was pinned to) PQ: older Vía verifies v1 only.
  wantsPq(peer) { return Boolean(this.kem && (this.pinned.has(peer.id) || this.sessions.get(peer.id)?.peerPq)); }
  hello(peer) {
    const existing = this.sessions.get(peer.id);
    const myAddr = addressOf(this.identity.public.publicKey);
    const peerAddr = addressOf(peer.publicKey);
    const useAddr = !existing && peerAddr && (
      peer.id === peerAddr || String(peer.id || '').startsWith('peer_') || String(peer.id || '').startsWith('anon_')
    );
    const from = existing ? existing.localId : (useAddr ? myAddr : this.identity.public.id);
    const to = existing ? existing.remoteId : (useAddr ? peerAddr : peer.id);
    const h = { type: 'hello', from, to, sid: this.sid, key: this.ec.getPublicKey().toString('base64url'), at: Date.now() };
    if (this.kem) h.caps = [PQ_CAP]; // unsigned hint; the binding part is the signed pq block below
    if (this.wantsPq(peer)) {
      h.pq = { ek: this.kem.ek };
      if (existing?.pqOut && existing.sid) Object.assign(h.pq, { target: existing.sid, ct: existing.pqOut.ct });
      if (existing?.pqKey) h.pq.ok = true; // tells the encapsulating side it can switch to the hybrid key
    }
    h.signature = signature(this.identity.private.signingKey, helloText(h));
    return h;
  }
  accept(peer, h) {
    const myId = this.identity.public.id;
    const myAddr = addressOf(this.identity.public.publicKey);
    const peerAddr = addressOf(peer.publicKey);
    const localId = typeof h?.to === 'string' ? h.to : '';
    const remoteId = typeof h?.from === 'string' ? h.from : '';
    const toValid = Boolean(localId && (localId === myId || localId === myAddr));
    const fromValid = Boolean(remoteId && remoteId.length <= 128 && (
      remoteId === peer.id || remoteId === peerAddr || peer.id === peerAddr || String(peer.id || '').startsWith('peer_') || String(peer.id || '').startsWith('anon_')
    ));
    const pqShape = !h?.pq || (typeof h.pq.ek === 'string' && h.pq.ek.length === 1579 && (!h.pq.ct || (typeof h.pq.ct === 'string' && h.pq.ct.length === 1451 && /^[a-zA-Z0-9-]{36}$/.test(h.pq.target))));
    if (!h || !toValid || !fromValid || !pqShape || !/^[a-zA-Z0-9-]{36}$/.test(h.sid) || typeof h.key !== 'string' || h.key.length !== 87 || !Number.isSafeInteger(h.at) || Math.abs(Date.now() - h.at) > 120000 || !verifySignature(peer.publicKey, helloText(h), h.signature)) throw Error('Identidad remota inválida.');
    if (!h.pq && this.kem && this.pinned.has(peer.id)) throw Error('El equipo remoto ya usaba cifrado post-cuántico: se rechaza la versión clásica.');
    const peerPq = Boolean(this.kem && (h.pq || (Array.isArray(h.caps) && h.caps.includes(PQ_CAP))));
    const prev = this.sessions.get(peer.id);
    if (prev && prev.sid === h.sid) {
      const sameIds = prev.localId === localId && prev.remoteId === remoteId;
      if (!sameIds) {
        const nextPairKey = [localId, remoteId].sort().join('|');
        const prevPairKey = [prev.localId, prev.remoteId].sort().join('|');
        if (nextPairKey >= prevPairKey) return false;
      } else {
        return this.acceptPq(peer, prev, h, peerPq);
      }
    }
    const raw = Buffer.from(h.key, 'base64url'); if (raw.length !== 65 || raw[0] !== 4) throw Error('Clave remota inválida.');
    const changed = !prev || prev.sid !== h.sid || prev.localId !== localId || prev.remoteId !== remoteId;
    const context = [ `${localId}:${this.sid}`, `${remoteId}:${h.sid}` ].sort().join('\n');
    const shared = this.ec.computeSecret(raw);
    const key = Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.alloc(32), Buffer.from(`via-remote-v1\n${context}`), 32));
    const session = { sid: h.sid, key, localId, remoteId, shared, context, peerPq };
    this.sessions.set(peer.id, session);
    this.acceptPq(peer, session, h, peerPq);
    return changed || peerPq;
  }
  // The side with the larger sid encapsulates to the other's ML-KEM key; the other decapsulates. The decapsulating
  // side seals with the hybrid key at once; the encapsulating side switches when the peer's hello says `ok`.
  acceptPq(peer, s, h, peerPq) {
    if (!this.kem || !peerPq) return false;
    const before = `${Boolean(s.pqKey)}|${Boolean(s.pqOut)}|${Boolean(s.pqSend)}|${Boolean(s.peerPq)}`;
    s.peerPq = true;
    const encapsulator = this.sid > s.sid;
    if (h.pq) {
      this.pinned.add(peer.id);
      if (encapsulator && !s.pqOut) {
        const { sharedKey, ciphertext } = crypto.encapsulate(ekKey(Buffer.from(h.pq.ek, 'base64url')));
        s.pqOut = { ct: ciphertext.toString('base64url') };
        s.pqKey = this.hybridKey(s, sharedKey);
      }
      if (!encapsulator && h.pq.ct && h.pq.target === this.sid && !s.pqKey) {
        const ss = crypto.decapsulate(this.kem.privateKey, Buffer.from(h.pq.ct, 'base64url'));
        s.pqKey = this.hybridKey(s, ss);
        s.pqSend = true;
      }
      if (encapsulator && h.pq.ok && s.pqKey) s.pqSend = true;
    }
    return before !== `${Boolean(s.pqKey)}|${Boolean(s.pqOut)}|${Boolean(s.pqSend)}|${Boolean(s.peerPq)}`;
  }
  hybridKey(s, kemSecret) {
    return Buffer.from(crypto.hkdfSync('sha256', Buffer.concat([s.shared, Buffer.from(kemSecret)]), Buffer.alloc(32), Buffer.from(`via-remote-v2-pq\n${s.context}`), 32));
  }
  isPostQuantum(peerId) { return Boolean(this.sessions.get(peerId)?.pqSend); }
  aad(p) { return `via-remote-packet-v1\n${p.from}\n${p.to}\n${p.sid}\n${p.target}\n${p.id}\n${p.at}${p.pq ? '\npq' : ''}`; }
  seal(peer, value) {
    const session = this.sessions.get(peer.id); if (!session) throw Error('El equipo remoto todavía no está conectado.');
    const p = { type: 'sealed', from: session.localId || this.identity.public.id, to: session.remoteId || peer.id, sid: this.sid, target: session.sid, id: crypto.randomUUID(), at: Date.now() };
    if (session.pqSend) p.pq = 1;
    const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', p.pq ? session.pqKey : session.key, iv); cipher.setAAD(Buffer.from(this.aad(p)));
    p.iv = iv.toString('base64url'); p.data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final(), cipher.getAuthTag()]).toString('base64url'); return p;
  }
  open(peer, p) {
    const session = this.sessions.get(peer.id);
    const expectedLocal = session?.localId || this.identity.public.id;
    const expectedRemote = session?.remoteId || peer.id;
    if (!session || p.from !== expectedRemote || p.to !== expectedLocal || p.sid !== session.sid || p.target !== this.sid || typeof p.id !== 'string' || p.id.length !== 36 || !Number.isSafeInteger(p.at) || Math.abs(Date.now() - p.at) > 120000 || this.seen.has(p.id) || typeof p.data !== 'string' || p.data.length > 58000 || typeof p.iv !== 'string' || p.iv.length !== 16) throw Error('Paquete remoto inválido o repetido.');
    if (p.pq && !session.pqKey) throw Error('Paquete post-cuántico antes de completar el intercambio.');
    // Once both sides hold the hybrid key, classical packets from that session are refused.
    if (!p.pq && session.pqSend && session.pqConfirmed) throw Error('Se esperaba un paquete post-cuántico.');
    const data = Buffer.from(p.data, 'base64url'); if(data.length < 16) throw Error('Paquete remoto inválido.');
    const cipher = crypto.createDecipheriv('aes-256-gcm', p.pq ? session.pqKey : session.key, Buffer.from(p.iv, 'base64url')); cipher.setAAD(Buffer.from(this.aad(p))); cipher.setAuthTag(data.subarray(-16));
    const value = JSON.parse(Buffer.concat([cipher.update(data.subarray(0,-16)), cipher.final()]).toString());
    if (p.pq) { session.pqConfirmed = true; if (session.pqKey) session.pqSend = true; }
    this.seen.set(p.id, Date.now()); for (const [id, at] of this.seen) if (at < Date.now() - 120000 || this.seen.size > 2048) this.seen.delete(id); return value;
  }
}
