import { addressOf } from './remote-crypto.js';
import { createMailboxKeys, publicMailboxKey, verifyMailboxKey, sealMailbox, openMailbox, MAILBOX_TTL_MS } from './mailbox-crypto.js';

// The relay mailbox (docs/mailbox.md): what a contact or one of my devices could not receive live waits on the relay,
// sealed to that device's mailbox key, and the device pulls it as soon as it connects. The relay sees only who
// sent an envelope to whom, its size and time; never the content.
export class Mailbox {
  constructor(core) {
    this.core = core;
    this.keys = new Map();   // address -> { key|null, at }
    this.waiting = new Map(); // envelope id -> { resolve, reject, timer }
    this.seen = new Map();    // envelope id -> at (dedupe within the TTL)
    this.acks = [];
    this.pulling = false;
  }
  get rc() { return this.core.remoteChat; }
  me() { return addressOf(this.core.identity.public.publicKey); }

  async ensureKeys() {
    const priv = this.core.identity.private;
    if (!priv.mailbox?.x || !priv.mailbox?.kem) { priv.mailbox = createMailboxKeys(); await this.core.vault?.save?.(); }
    return priv.mailbox;
  }

  // Relay said "ready": publish my mailbox key and drain what waited for me.
  async onReady() {
    try {
      const keys = await this.ensureKeys();
      this.rc.send({ type: 'mailbox.key', key: publicMailboxKey(keys, { addr: this.me(), signingKey: this.core.identity.private.signingKey }) });
      this.pull();
    } catch {}
  }
  // A notice that arrives while a pull runs is remembered: that envelope may have landed after the batch was read.
  pull() { if (this.pulling) { this.pullAgain = true; return; } this.pulling = true; this.pullAgain = false; try { this.rc.send({ type: 'mailbox.pull' }); } catch { this.pulling = false; } }

  async frame(f) {
    if (f.type === 'mailbox.new') return this.pull();
    if (f.type === 'mailbox.stored') {
      const w = this.waiting.get(f.id); if (!w) return;
      this.waiting.delete(f.id); clearTimeout(w.timer);
      return f.ok ? w.resolve(true) : w.reject(Error(f.reason === 'full' ? 'El buzón del destinatario está lleno.' : f.reason === 'no_mailbox' ? 'El destinatario todavía no tiene buzón.' : 'El buzón no aceptó el mensaje.'));
    }
    if (f.type === 'mailbox.item') {
      if (typeof f.key === 'string') this.acks.push(f.key);
      await this.deliverLocally(f.env).catch(() => {});
      return;
    }
    if (f.type === 'mailbox.end') {
      this.pulling = false;
      while (this.acks.length) { try { this.rc.send({ type: 'mailbox.ack', keys: this.acks.splice(0, 100) }); } catch { break; } }
      if (f.more || this.pullAgain) this.pull();
    }
  }

  async deliverLocally(env) {
    const now = Date.now();
    for (const [id, at] of this.seen) if (now - at > MAILBOX_TTL_MS + 86400000) this.seen.delete(id);
    if (!env?.id || this.seen.has(env.id)) return;
    const opened = openMailbox(env, { me: this.me(), stored: await this.ensureKeys() });
    this.seen.set(env.id, now);
    // Only devices I already know (my own, contacts) can leave mail: the key in the envelope must be theirs.
    const peer = this.core.state.peers.find(p => { try { return addressOf(p.publicKey) === opened.from; } catch { return false; } });
    // Group members need not be contacts: the groups module checks the sealing device against the member's map.
    if (opened.op.startsWith('group.')) return this.core.groups?.receive({ peer: peer || null, pk: opened.pk, from: opened.from }, opened.op, opened.body);
    if (!peer) return;
    await this.rc.dispatch(peer, opened.op, opened.body);
    if (opened.op === 'chat.message' && typeof opened.body?.id === 'string') void this.send(peer, 'chat.delivered', { ids: [opened.body.id] }).catch(() => {});
  }

  // A device's mailbox key, checked against the device key I already have for it.
  async keyOf(peer) {
    const addr = addressOf(peer.publicKey), hit = this.keys.get(addr);
    if (hit && Date.now() - hit.at < (hit.key ? 600000 : 120000)) return hit.key;
    const cfg = this.rc.settings?.() || {};
    let key = null;
    try {
      const res = await fetch(`${String(cfg.endpoint || '').replace(/\/+$/, '')}/v1/mailbox/key/${addr}`, { headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(6000) });
      const rec = res.ok ? (await res.json().catch(() => ({})))?.key : null;
      if (rec && verifyMailboxKey(rec, { addr, publicKey: peer.publicKey })) key = rec;
    } catch {}
    this.keys.set(addr, { key, at: Date.now() });
    return key;
  }

  // Leaves `op` for `peer` in its mailbox. Resolves when the relay stored it.
  async deposit(peer, op, body) {
    if (this.rc.status !== 'online') throw Error('El puente remoto no está disponible.');
    if (!this.rc.relayCaps?.includes('mailbox1')) throw Error('Este puente no tiene buzón.'); // older relays close the connection on mailbox frames
    const key = await this.keyOf(peer);
    if (!key) throw Error('El destinatario todavía no tiene buzón.');
    const env = sealMailbox({ from: this.me(), to: key.addr, fromPublicKey: this.core.identity.public.publicKey, signingKey: this.core.identity.private.signingKey, key, op, body });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting.delete(env.id); reject(Error('El buzón no respondió.')); }, 10000);
      timer.unref?.();
      this.waiting.set(env.id, { resolve, reject, timer });
      try { this.rc.send({ type: 'mailbox.put', to: key.addr, env, ...(op.startsWith('group.') ? { kind: 'group' } : {}) }); } catch (e) { clearTimeout(timer); this.waiting.delete(env.id); reject(e); }
    });
  }

  // Live first; if the device is not reachable, its mailbox.
  async send(peer, op, body) {
    try { return await this.rc.request(peer, op, body); }
    catch { await this.deposit(peer, op, body); return { boxed: true }; }
  }

  stop() { for (const w of this.waiting.values()) { clearTimeout(w.timer); w.reject(Error('Conexión remota cerrada.')); } this.waiting.clear(); this.pulling = false; this.pullAgain = false; this.acks = []; }
}
