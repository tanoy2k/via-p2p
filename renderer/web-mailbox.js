// Encrypted relay mailbox for the browser (docs/mailbox.md), byte-compatible with core/mailbox-crypto.js.
// X25519 comes from WebCrypto, ML-KEM-768 from the vendored noble build.
import { utf8, b64uEncode, b64uDecode, pemToDer, sha256Hex } from './web-relay.js';

export const MAILBOX_TTL_MS = 7 * 86400000;
export const MAILBOX_MAX_ENVELOPE = 56000;
export const MAILBOX_OPS = new Set(['chat.message', 'chat.delete', 'chat.react', 'chat.pin', 'chat.receipts', 'chat.delivered', 'account.sync']);

let kemLib = null;
const kem = async () => (kemLib ||= (await import('./vendor/ml-kem.js')).ml_kem768);
const sha = async (bytes) => b64uEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

export const keyText = async (k) => `via-mailbox-key-v1\n${k.addr}\n${k.x}\n${await sha(b64uDecode(k.ek))}\n${k.at}`;
export const envContext = async (e) => `via-mailbox-v1\n${e.from}\n${e.to}\n${e.id}\n${e.at}\n${e.epk}\n${await sha(b64uDecode(e.ct))}`;
export const envText = async (e) => `via-mailbox-env-v1\n${await envContext(e)}\n${e.iv}\n${await sha(b64uDecode(e.data))}`;

export async function mailboxSupported() {
  try { await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits']); await kem(); return true; } catch { return false; }
}

// Long-term keys: the X25519 private key stays a non-extractable CryptoKey (IndexedDB keeps it as is).
export async function createMailboxKeys() {
  const x = await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits']);
  const k = (await kem()).keygen();
  return { xPriv: x.privateKey, xPub: b64uEncode(new Uint8Array(await crypto.subtle.exportKey('raw', x.publicKey))), kemSk: b64uEncode(k.secretKey), kemPk: b64uEncode(k.publicKey) };
}

export async function publicMailboxKey(stored, { addr, privateKey, at = Date.now() }) {
  const rec = { v: 1, addr, x: stored.xPub, ek: stored.kemPk, at };
  const sig = await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, utf8(await keyText(rec)));
  return { ...rec, sig: b64uEncode(new Uint8Array(sig)) };
}

async function verifyEd25519(spkiBytes, text, sig) {
  try {
    const key = await crypto.subtle.importKey('spki', spkiBytes, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, b64uDecode(sig), utf8(text));
  } catch { return false; }
}

export async function verifyMailboxKey(rec, { addr, publicKeyPem }) {
  if (!rec || rec.v !== 1 || rec.addr !== addr || typeof rec.x !== 'string' || typeof rec.ek !== 'string' || typeof rec.sig !== 'string') return false;
  if (b64uDecode(rec.x).length !== 32 || b64uDecode(rec.ek).length !== 1184 || !Number.isFinite(rec.at)) return false;
  return verifyEd25519(pemToDer(publicKeyPem), await keyText(rec), rec.sig);
}

async function deriveAes(shared, kemSecret, context, usage) {
  const ikm = await crypto.subtle.importKey('raw', concat(shared, kemSecret), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(context) }, ikm, 256);
  return crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, [usage]);
}

export async function sealMailbox({ from, to, spki, privateKey, key, op, body, id = crypto.randomUUID(), at = Date.now() }) {
  if (!MAILBOX_OPS.has(op)) throw new Error('Esa operación no puede esperar en el buzón.');
  const eph = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const peerX = await crypto.subtle.importKey('raw', b64uDecode(key.x), { name: 'X25519' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: peerX }, eph.privateKey, 256));
  const { cipherText, sharedSecret } = (await kem()).encapsulate(b64uDecode(key.ek));
  const env = { v: 1, id, from, to, at, pk: b64uEncode(spki), epk: b64uEncode(new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey))), ct: b64uEncode(cipherText) };
  const context = await envContext(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await deriveAes(shared, sharedSecret, context, 'encrypt');
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(context) }, aes, utf8(JSON.stringify({ op, body }))));
  Object.assign(env, { iv: b64uEncode(iv), data: b64uEncode(data) });
  env.sig = b64uEncode(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, utf8(await envText(env)))));
  if (JSON.stringify(env).length > MAILBOX_MAX_ENVELOPE) throw new Error('Demasiado grande para el buzón.');
  return env;
}

export async function openMailbox(env, { me, stored, maxAgeMs = MAILBOX_TTL_MS + 86400000 }) {
  if (!env || env.v !== 1 || env.to !== me || typeof env.id !== 'string' || env.id.length > 64) throw new Error('Sobre inválido.');
  if (!Number.isFinite(env.at) || Math.abs(Date.now() - env.at) > maxAgeMs) throw new Error('Sobre vencido.');
  const der = b64uDecode(env.pk);
  if (await sha256Hex(der) !== env.from) throw new Error('Remitente inválido.');
  if (!(await verifyEd25519(der, await envText(env), env.sig))) throw new Error('Firma inválida.');
  const epk = await crypto.subtle.importKey('raw', b64uDecode(env.epk), { name: 'X25519' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: epk }, stored.xPriv, 256));
  const kemSecret = (await kem()).decapsulate(b64uDecode(env.ct), b64uDecode(stored.kemSk));
  const context = await envContext(env);
  const aes = await deriveAes(shared, kemSecret, context, 'decrypt');
  const plain = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64uDecode(env.iv), additionalData: utf8(context) }, aes, b64uDecode(env.data))));
  if (!MAILBOX_OPS.has(plain?.op)) throw new Error('Operación no permitida en el buzón.');
  return { op: plain.op, body: plain.body || {}, from: env.from };
}

// Client side, same behaviour as core/mailbox.js. `relay` is a WebRelayClient; `findPeer(address)` returns a known peer.
export class WebMailbox {
  constructor({ relay, identity, loadKeys, findPeer }) {
    Object.assign(this, { relay, identity, loadKeys, findPeer });
    this.keys = new Map(); this.waiting = new Map(); this.seen = new Map(); this.acks = []; this.pulling = false;
  }
  async onReady() {
    try {
      const stored = await this.loadKeys();
      if (!stored) return;
      this.relay.sendFrame({ type: 'mailbox.key', key: await publicMailboxKey(stored, { addr: this.identity.address, privateKey: this.identity.privateKey }) });
      this.pull();
    } catch {}
  }
  pull() { if (this.pulling) return; this.pulling = true; try { this.relay.sendFrame({ type: 'mailbox.pull' }); } catch { this.pulling = false; } }
  async frame(f) {
    if (f.type === 'mailbox.new') return this.pull();
    if (f.type === 'mailbox.stored') {
      const w = this.waiting.get(f.id); if (!w) return;
      this.waiting.delete(f.id); clearTimeout(w.timer);
      return f.ok ? w.resolve(true) : w.reject(new Error(f.reason === 'no_mailbox' ? 'El destinatario todavía no tiene buzón.' : 'El buzón no aceptó el mensaje.'));
    }
    if (f.type === 'mailbox.item') {
      if (typeof f.key === 'string') this.acks.push(f.key);
      await this.deliverLocally(f.env).catch(() => {});
      return;
    }
    if (f.type === 'mailbox.end') {
      this.pulling = false;
      while (this.acks.length) { try { this.relay.sendFrame({ type: 'mailbox.ack', keys: this.acks.splice(0, 100) }); } catch { break; } }
      if (f.more) this.pull();
    }
  }
  async deliverLocally(env) {
    if (!env?.id || this.seen.has(env.id)) return;
    const stored = await this.loadKeys();
    if (!stored) return;
    const opened = await openMailbox(env, { me: this.identity.address, stored });
    this.seen.set(env.id, Date.now());
    const peer = await this.findPeer(opened.from);
    if (!peer) return;
    await this.relay.dispatch(peer, opened.op, opened.body);
    if (opened.op === 'chat.message' && typeof opened.body?.id === 'string') void this.send(peer, 'chat.delivered', { ids: [opened.body.id] }).catch(() => {});
  }
  async keyOf(peer) {
    const addr = await sha256Hex(pemToDer(peer.publicKey)), hit = this.keys.get(addr);
    if (hit && Date.now() - hit.at < (hit.key ? 600000 : 120000)) return hit.key;
    let key = null;
    try {
      const res = await fetch(`${this.relay.endpoint.replace(/\/+$/, '')}/v1/mailbox/key/${addr}`, { headers: { authorization: `Bearer ${this.relay.accessKey}` } });
      const rec = res.ok ? (await res.json().catch(() => ({})))?.key : null;
      if (rec && await verifyMailboxKey(rec, { addr, publicKeyPem: peer.publicKey })) key = rec;
    } catch {}
    this.keys.set(addr, { key, at: Date.now() });
    return key;
  }
  async deposit(peer, op, body) {
    if (this.relay.status !== 'online') throw new Error('El puente remoto no está disponible.');
    if (!this.relay.caps?.includes('mailbox1')) throw new Error('Este puente no tiene buzón.'); // older relays close the connection on mailbox frames
    const key = await this.keyOf(peer);
    if (!key) throw new Error('El destinatario todavía no tiene buzón.');
    const env = await sealMailbox({ from: this.identity.address, to: key.addr, spki: this.identity.spki, privateKey: this.identity.privateKey, key, op, body });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting.delete(env.id); reject(new Error('El buzón no respondió.')); }, 10000);
      this.waiting.set(env.id, { resolve, reject, timer });
      try { this.relay.sendFrame({ type: 'mailbox.put', to: key.addr, env }); } catch (e) { clearTimeout(timer); this.waiting.delete(env.id); reject(e); }
    });
  }
  async send(peer, op, body) {
    try { return await this.relay.request(peer, op, body); }
    catch { await this.deposit(peer, op, body); return { boxed: true }; }
  }
  stop() { for (const w of this.waiting.values()) { clearTimeout(w.timer); w.reject(new Error('Conexión remota cerrada.')); } this.waiting.clear(); this.pulling = false; this.acks = []; }
}
