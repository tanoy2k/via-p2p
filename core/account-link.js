// Easy device linking (docs/account-link.md): a new phone or computer joins the SAME account, never a new empty one.
// The phone camera always scans the computer screen:
//  A) the account device (it holds the account key) shows an offer QR; the new device scans it, asks "¿Es TU cuenta
//     @nick?", shows a PIN it never sends; the owner types that PIN on the account device and confirms with the
//     system (Touch ID / password); the account key signs the device into the map; the new device adopts the account
//     only after verifying that signed map against the account id pinned in the offer.
//  B) a new computer shows a QR with its own key; the phone (account device) scans it, shows name + fingerprint,
//     confirms with the fingerprint, signs it into the map and sends the signed map back; the computer asks "¿Es TU
//     cuenta @nick?" and adopts after the same checks.
// Approvals never travel over HTTP/MCP: the core accepts them only with a one-shot grant the native process issues
// after its own system prompt (app/main.js), bound to the link id and the device key.
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { addressOf } from './remote-crypto.js';
import { canonical, cleanNick, deviceIn, keyId, MAX_DEVICES, spkiB64, verifyDeviceMap } from './account-map.js';

export const OFFER_TTL_MS = 5 * 60_000;
export const JOIN_TTL_MS = 5 * 60_000;
export const MAX_PENDING = 3;
export const MAX_PIN_TRIES = 3;
const GRANT_TTL_MS = 60_000;

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const sha256hex = (v) => crypto.createHash('sha256').update(v).digest('hex');
const hmac = (key, msg) => crypto.createHmac('sha256', key).update(msg).digest('base64url');
const sameStr = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const fail = (message, status = 400, code) => { throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) }); };
const pemOf = (b64) => `-----BEGIN PUBLIC KEY-----\n${spkiB64(b64).replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----\n`;
const isEd25519 = (pem) => { try { return crypto.createPublicKey(pem).asymmetricKeyType === 'ed25519'; } catch { return false; } };

// A device name is attacker-controlled: one line, no controls or bidi overrides, short.
export function cleanDeviceName(raw, fallback = 'Equipo') {
  const s = String(raw ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim();
  return s || fallback;
}
// Short fingerprint of a device key, shown on both screens: 12 hex in groups of 4.
export function keyFingerprint(key) {
  return sha256hex(Buffer.from(spkiB64(key), 'base64')).slice(0, 12).toUpperCase().match(/.{4}/g).join(' ');
}

// --- wire format (shared vectors with Android: test/account-link.vectors.json) -------------------------------------
export const requestTranscript = ({ id, acct, targetAddr, devicePub, sid, exp, net }) =>
  `via-link-req-v1\n${id}\n${acct}\n${targetAddr}\n${spkiB64(devicePub)}\n${sha256hex(String(sid))}\n${Number(exp)}\n${net}`;
// Possession of the offer secret (the QR): lets the account device drop noise before any notification.
export const offerProof = (sid, transcript) => hmac(Buffer.from(String(sid)), transcript);
// The PIN shown on the new device and typed by the owner; never transmitted.
export const pinProof = (sid, pin, transcript) => hmac(crypto.createHash('sha256').update(`${sid}\n${pin}`).digest(), transcript);
export const mapHash = (signed) => sha256hex(canonical(signed));
export const acceptMessage = ({ id, requesterAddr, signed }) => `via-link-accept-v1\n${id}\n${requesterAddr}\n${mapHash(signed)}`;
export const joinAcceptMessage = ({ n, joinerAddr, signed }) => `via-join-accept-v1\n${n}\n${joinerAddr}\n${mapHash(signed)}`;

export function parseOffer(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { fail('Ese código no es de Vía.'); }
  if (u.protocol !== 'via:' || u.hostname !== 'account-link' || u.searchParams.get('v') !== '1') fail('Ese código no es para vincular un equipo.');
  const q = Object.fromEntries(u.searchParams);
  const nick = cleanNick(q.nick);
  if (!nick || !/^[a-f0-9]{64}$/.test(q.acct || '') || !/^[a-f0-9]{64}$/.test(q.addr || '') || !/^[A-Za-z0-9_-]{20,40}$/.test(q.sid || '')) fail('Código de vinculación incompleto.');
  const exp = Number(q.exp);
  if (!Number.isSafeInteger(exp)) fail('Código de vinculación incompleto.');
  if (!['production', 'canary'].includes(q.net)) fail('Código de vinculación incompleto.');
  const pem = pemOf(q.pub || '');
  if (!isEd25519(pem) || addressOf(pem) !== q.addr) fail('Código de vinculación inválido.');
  return { nick, acct: q.acct, addr: q.addr, pub: pem, sid: q.sid, exp, net: q.net };
}

export function parseJoin(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { fail('Ese código no es de Vía.'); }
  if (u.protocol !== 'via:' || u.hostname !== 'account-join' || u.searchParams.get('v') !== '1') fail('Ese código no es de una computadora nueva.');
  const q = Object.fromEntries(u.searchParams);
  if (!/^[a-f0-9]{64}$/.test(q.addr || '') || !/^[A-Za-z0-9_-]{16,40}$/.test(q.n || '') || !['production', 'canary'].includes(q.net)) fail('Código incompleto.');
  const exp = Number(q.exp);
  if (!Number.isSafeInteger(exp)) fail('Código incompleto.');
  const pem = pemOf(q.pub || '');
  if (!isEd25519(pem) || addressOf(pem) !== q.addr) fail('Código inválido.');
  return { pub: pem, addr: q.addr, n: q.n, exp, net: q.net, name: cleanDeviceName(q.name, 'Computadora') };
}

export class AccountLink {
  constructor(core) {
    this.core = core;
    this.offer = null;          // A, account device: { id, sid, exp, tries, pending: Map }
    this.outgoing = null;       // A, new device: { id, offer, transcript, pin, at }
    this.join = null;           // B, new computer: { n, exp }
    this.pendingAdopt = null;   // A/B, new device: a verified accept waiting for "¿Es TU cuenta?"
    this.grants = new Map();    // one-shot native approvals
    this.allowedTargets = new Map(); // relay addresses this device may write to while linking (B)
    this.seenMapVersion = 0;
  }

  get net() { return this.core.network === 'canary' ? 'canary' : 'production'; }
  myAddr() { return addressOf(this.core.identity.public.publicKey); }
  nick() { return cleanNick(this.core.state.chatIdentity?.handle || ''); }
  holdsKey() { return Boolean(this.core.identity.private.account?.privateKey) && !this.core.joinedAccount; }
  async waitOnline(ms) { const until = Date.now() + ms; while (!this.relayOnline() && Date.now() < until) await new Promise(r => setTimeout(r, 200)); }
  relayOnline() { return this.core.remoteChat?.status === 'online'; }

  // Relay (should-fix 3): with "only my contacts can write" on, strangers are dropped by the relay. While an offer is
  // live the device opens delivery (its own receive() still drops every stranger frame that is not a link request),
  // and while it answers a computer it lists that address. Both end with the offer.
  relayWindowOpen() { return Boolean(this.offer && this.offer.exp > Date.now()); }
  relayAllowed() { const now = Date.now(); for (const [a, until] of this.allowedTargets) if (until < now) this.allowedTargets.delete(a); return [...this.allowedTargets.keys()]; }
  onlyContacts() { return this.core.state.preferences?.allowAnonymousMessages === false; }
  // The relay learns allowAnonymous/allowed only in the auth frame, so a live socket must be replaced (reconnectNow
  // keeps an online socket). Same as the peers-changed path in RemoteChat.tick().
  async refreshRelay({ wait = false } = {}) {
    if (!this.onlyContacts()) return true;
    const rc = this.core.remoteChat;
    if (!rc) return false;
    rc.stop(); rc.next = 0; rc.tick();
    if (!wait) return true;
    await this.waitOnline(10_000);
    return this.relayOnline();
  }

  // The @nick on a code is chosen by whoever made it (device maps are self-signed): it counts only when the relay
  // directory says that @nick belongs to that same account (security review BL1).
  async directoryAccountId(nick) {
    const cfg = this.core.remoteChat?.settings?.();
    if (!cfg?.endpoint || !cfg?.accessKey) return '';
    try {
      const res = await fetch(`${cfg.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`, { headers: { authorization: `Bearer ${cfg.accessKey}` }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return '';
      const user = (await res.json().catch(() => ({})))?.user;
      if (!user?.signed) return '';
      const check = await verifyDeviceMap(user.signed, { nick, ...(user.account ? { account: user.account } : {}) });
      return check.ok ? check.accountId : '';
    } catch { return ''; }
  }
  async requireDirectoryAccount(nick, accountId) {
    const found = await this.directoryAccountId(nick);
    if (!found || found !== accountId) fail(`Ese código no es de la cuenta @${nick}. No sigas: puede ser un intento de robarte la cuenta.`, 409, 'NICK_MISMATCH');
  }

  // Strict "this device is empty" check (B5): joining never merges or replaces an account in use.
  freshProblem() {
    const c = this.core, st = c.state;
    if (c.joinedAccount) return 'Este equipo ya es parte de una cuenta.';
    if (this.nick()) return 'Este equipo ya tiene su propia cuenta (@' + this.nick() + ').';
    if (st.account?.signed || (st.account?.publishedVersion || 0) > 0 || st.account?.recovery) return 'Este equipo ya tiene su propia cuenta.';
    if ((st.peers || []).some(p => !p.anonymous)) return 'Este equipo ya tiene contactos: no se puede sumar a otra cuenta.';
    if ((st.messages || []).length) return 'Este equipo ya tiene mensajes: no se puede sumar a otra cuenta.';
    if ((st.groups || []).length || (st.channels || []).some(ch => ch.id !== 'personal' && !ch.systemGeneral && !ch.official)) return 'Este equipo ya tiene grupos o canales: no se puede sumar a otra cuenta.';
    return '';
  }

  // ---- A: account device ---------------------------------------------------------------------------------------
  async createOffer() {
    if (this.core.joinedAccount || !this.core.identity.private.account?.privateKey) {
      fail('La llave de tu cuenta no está en este equipo. Vinculá desde el equipo donde creaste la cuenta, o usá tu llave de recuperación en el equipo nuevo.', 409, 'NOT_KEY_HOLDER');
    }
    const nick = this.nick();
    if (!nick) fail('Primero elegí tu @apodo en este equipo.');
    const devices = this.core.state.account?.signed?.map?.devices || [];
    if (devices.length >= MAX_DEVICES) fail(`Tu cuenta ya tiene ${MAX_DEVICES} equipos. Quitá uno antes de sumar otro.`, 409, 'MAP_FULL');
    if (!this.relayOnline()) fail('Sin conexión: conectate a internet y volvé a intentar.', 503);
    const a = this.core.identity.private.account;
    const sid = b64url(crypto.randomBytes(16));
    const exp = Date.now() + OFFER_TTL_MS;
    this.offer = { id: b64url(crypto.randomBytes(9)), sid, exp, tries: 0, pending: new Map(), nick, acct: a.accountId };
    const q = new URLSearchParams({ v: '1', nick, acct: a.accountId, addr: this.myAddr(), pub: Buffer.from(spkiB64(this.core.identity.public.publicKey), 'base64').toString('base64url'), sid, exp: String(exp), net: this.net });
    const url = `via://account-link?${q}`;
    if (!(await this.refreshRelay({ wait: true }))) { this.offer = null; fail('Sin conexión con el puente: volvé a intentar en un momento.', 503); }
    return { url, exp, nick, qr: await QRCode.toDataURL(url, { width: 360, margin: 3, errorCorrectionLevel: 'M' }) };
  }
  cancelOffer() { const had = Boolean(this.offer); this.offer = null; if (had) void this.refreshRelay(); return {}; }
  liveOffer() { if (this.offer && this.offer.exp <= Date.now()) this.offer = null; return this.offer; }
  // What the account device shows: the device names waiting for a PIN. Never the PIN, never a code to compare.
  requests() {
    const o = this.liveOffer();
    return { offer: o ? { exp: o.exp, nick: o.nick } : null, requests: o ? [...o.pending.values()].map(r => ({ id: r.id, name: r.name, platform: r.platform, fingerprint: keyFingerprint(r.publicKey), at: r.at })) : [] };
  }

  // A relay frame { type: 'link.request' } from an unknown device. Anything that does not prove the live offer's
  // secret is dropped without a notification (DoS, should-fix 4).
  onRequest(frame) {
    const o = this.liveOffer(), p = frame?.payload;
    if (!o || !p || typeof p !== 'object') return false;
    const rl = (key, max) => { try { this.core.rate(key, max); return true; } catch { return false; } };
    if (!rl(`link-req:${frame.from}`, 10) || !rl('link-req', 30)) return false;
    const pub = typeof p.peer?.publicKey === 'string' ? p.peer.publicKey : '';
    if (!pub.includes('BEGIN PUBLIC KEY') || !isEd25519(pub)) return false;
    try { if (addressOf(pub) !== frame.from) return false; } catch { return false; }
    if (p.net !== this.net || Number(p.exp) !== o.exp || typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(p.id)) return false;
    const transcript = requestTranscript({ id: p.id, acct: o.acct, targetAddr: this.myAddr(), devicePub: pub, sid: o.sid, exp: o.exp, net: this.net });
    if (!sameStr(p.proof, offerProof(o.sid, transcript))) return false;
    let sigOk = false;
    try { sigOk = crypto.verify(null, Buffer.from(transcript), pub, Buffer.from(String(p.sig || ''), 'base64url')); } catch {}
    if (!sigOk || typeof p.pinProof !== 'string') return false;
    if (o.pending.has(p.id)) return false; // replay
    for (const [k, r] of o.pending) if (r.from === frame.from) o.pending.delete(k); // a re-scan replaces its earlier request
    if (o.pending.size >= MAX_PENDING) return false;
    const req = { id: p.id, from: frame.from, publicKey: pub, name: cleanDeviceName(p.peer?.name, 'Equipo nuevo'), platform: cleanDeviceName(p.peer?.platform, 'android').slice(0, 24), transcript, pinProof: p.pinProof, at: Date.now() };
    o.pending.set(req.id, req);
    this.core.emit('incoming', { kind: 'account-link', id: req.id, title: 'Un equipo quiere sumarse a tu cuenta', body: `${req.name} · escribí el código que muestra para aprobarlo.` });
    this.core.emit('change');
    return true;
  }
  rejectRequest(id) { const o = this.liveOffer(); o?.pending.delete(String(id)); this.core.emit('change'); return {}; }

  // Native process only (app/main.js, after systemAuth.prompt): a one-shot grant bound to the request and its key.
  issueGrant(kind, linkId, devicePub) {
    const g = b64url(crypto.randomBytes(18));
    this.grants.set(g, { kind, linkId: String(linkId), key: spkiB64(devicePub), until: Date.now() + GRANT_TTL_MS });
    return g;
  }
  takeGrant(g, kind, linkId, devicePub) {
    const v = this.grants.get(String(g || ''));
    this.grants.delete(String(g || ''));
    return Boolean(v) && v.kind === kind && v.linkId === String(linkId) && v.until >= Date.now() && v.key === spkiB64(devicePub);
  }
  pendingKey(id) { return this.liveOffer()?.pending.get(String(id))?.publicKey || ''; }

  // The owner typed the PIN the new device shows. 3 wrong PINs burn the offer (and every pending request).
  async approve({ id, pin, grant, totpCode } = {}) {
    const o = this.liveOffer();
    const req = o?.pending.get(String(id));
    if (!o || !req) fail('La solicitud venció. Generá un código nuevo.', 410);
    if (!this.takeGrant(grant, 'offer', req.id, req.publicKey)) fail('Confirmá con tu huella o la contraseña del equipo para aprobar.', 403, 'NATIVE_APPROVAL');
    if (this.core.identity.private.totp) this.checkTotp(totpCode);
    const clean = String(pin || '').replace(/\D/g, '');
    if (!sameStr(req.pinProof, pinProof(o.sid, clean, req.transcript))) {
      o.tries++;
      if (o.tries >= MAX_PIN_TRIES) { this.offer = null; void this.refreshRelay(); this.core.audit('Vinculación cancelada', 'Tres códigos incorrectos'); fail('Código incorrecto tres veces: cancelamos la vinculación. Generá un código nuevo.', 403, 'OFFER_BURNED'); }
      fail(`Ese código no coincide con el del otro equipo. Te quedan ${MAX_PIN_TRIES - o.tries} intento(s).`, 403, 'BAD_PIN');
    }
    // linkDevice gets the key stored with the request, never one from the caller.
    const linked = await this.core.linkDevice({ publicKey: req.publicKey, name: req.name, platform: req.platform });
    const signed = this.core.state.account.signed;
    const sig = crypto.sign(null, Buffer.from(acceptMessage({ id: req.id, requesterAddr: req.from, signed })), this.core.identity.private.signingKey).toString('base64url');
    // Linking adds the device as an own peer, which can renew the relay socket (only-contacts): wait for it.
    await this.waitOnline(10_000);
    // Answer before closing the delivery window (closing it reconnects the relay socket).
    let sent = true;
    try { this.core.remoteChat.send({ type: 'relay', to: req.from, payload: { type: 'link.accept', id: req.id, signed, sig } }); } catch { sent = false; }
    this.offer = null; // single use
    void this.refreshRelay();
    this.core.emit('change');
    if (!sent) fail('El equipo quedó sumado a tu cuenta, pero el relay se desconectó antes de avisarle. Quitalo en Mis equipos y volvé a vincularlo.', 503);
    return { linked };
  }
  checkTotp(code) {
    if (!this.core.verifyStepupCode?.(code)) fail('Ingresá un código válido del autenticador.', 403, 'TOTP_REQUIRED');
  }

  // ---- A: new device -------------------------------------------------------------------------------------------
  // Step 1 (no network): what the screen asks before anything is sent. Step 2 (confirm: true): sends the request.
  async requestJoin({ url, confirm = false } = {}) {
    const o = parseOffer(url);
    if (o.net !== this.net) fail(o.net === 'canary' ? 'Ese código es de la red de pruebas.' : 'Ese código es de la red principal: este perfil es de pruebas.');
    if (o.exp <= Date.now()) fail('Ese código venció. Pedí uno nuevo en la computadora.', 410);
    const problem = this.freshProblem();
    if (problem) fail(problem, 409, 'NOT_FRESH');
    await this.requireDirectoryAccount(o.nick, o.acct);
    if (confirm !== true) return { needsConfirm: true, nick: o.nick };
    if (!this.relayOnline()) fail('Sin conexión: conectate a internet y volvé a intentar.', 503);
    const id = b64url(crypto.randomBytes(12));
    const pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const me = this.core.identity.public.publicKey;
    const transcript = requestTranscript({ id, acct: o.acct, targetAddr: o.addr, devicePub: me, sid: o.sid, exp: o.exp, net: o.net });
    const payload = {
      type: 'link.request', id, exp: o.exp, net: o.net,
      peer: { name: cleanDeviceName(this.core.identity.public.name, 'Equipo nuevo'), platform: process.platform === 'darwin' ? 'mac' : process.platform, publicKey: me },
      proof: offerProof(o.sid, transcript), pinProof: pinProof(o.sid, pin, transcript),
      sig: crypto.sign(null, Buffer.from(transcript), this.core.identity.private.signingKey).toString('base64url'),
    };
    this.outgoing = { id, offer: o, pin, at: Date.now() };
    this.pendingAdopt = null;
    this.core.remoteChat.send({ type: 'relay', to: o.addr, payload });
    return { id, pin, nick: o.nick, exp: o.exp };
  }
  // { type: 'link.accept' } — only from the offer's device, verified with the offer's key, for my live request.
  async onAccept(frame) {
    const out = this.outgoing, p = frame?.payload;
    if (!out || !p || p.id !== out.id || frame.from !== out.offer.addr) return false;
    const signed = p.signed;
    let ok = false;
    try { ok = crypto.verify(null, Buffer.from(acceptMessage({ id: out.id, requesterAddr: this.myAddr(), signed })), out.offer.pub, Buffer.from(String(p.sig || ''), 'base64url')); } catch {}
    if (!ok) return false;
    const check = await this.verifyMap(signed, out.offer.nick, out.offer.pub);
    if (!check || check.accountId !== out.offer.acct) return false;
    this.outgoing = null;
    // The owner already said "es mi cuenta" before the request left (requestJoin confirm): adopt now.
    await this.adopt({ signed, nick: out.offer.nick, accountId: check.accountId });
    return true;
  }
  async verifyMap(signed, nick, holderPub) {
    let check;
    try { check = await verifyDeviceMap(signed, { nick, minVersion: this.seenMapVersion }); } catch { return null; }
    if (!check.ok || !deviceIn(check.map, this.core.identity.public.publicKey) || !deviceIn(check.map, holderPub)) return null;
    return check;
  }

  // ---- B: new computer -----------------------------------------------------------------------------------------
  async joinQr() {
    const problem = this.freshProblem();
    if (problem) fail(problem, 409, 'NOT_FRESH');
    if (!this.join || this.join.exp - Date.now() < 60_000) this.join = { n: b64url(crypto.randomBytes(12)), exp: Date.now() + JOIN_TTL_MS };
    const me = this.core.identity.public.publicKey;
    const name = cleanDeviceName(this.core.identity.public.name, 'Computadora');
    const q = new URLSearchParams({ v: '1', pub: Buffer.from(spkiB64(me), 'base64').toString('base64url'), addr: this.myAddr(), name, n: this.join.n, exp: String(this.join.exp), net: this.net });
    const url = `via://account-join?${q}`;
    return { url, exp: this.join.exp, name, fingerprint: keyFingerprint(me), qr: await QRCode.toDataURL(url, { width: 360, margin: 3, errorCorrectionLevel: 'M' }) };
  }
  // { type: 'join.accept' } from the phone that scanned my QR: verified, then held until "¿Es TU cuenta @nick?".
  async onJoinAccept(frame) {
    const j = this.join, p = frame?.payload;
    if (!j || j.exp <= Date.now() || !p || p.n !== j.n || p.net !== this.net) return false;
    const holder = typeof p.from === 'string' ? p.from : '';
    if (!holder.includes('BEGIN PUBLIC KEY') || !isEd25519(holder)) return false;
    try { if (addressOf(holder) !== frame.from) return false; } catch { return false; }
    const nick = cleanNick(p.nick);
    if (!nick) return false;
    let ok = false;
    try { ok = crypto.verify(null, Buffer.from(joinAcceptMessage({ n: j.n, joinerAddr: this.myAddr(), signed: p.signed })), holder, Buffer.from(String(p.sig || ''), 'base64url')); } catch {}
    if (!ok) return false;
    const check = await this.verifyMap(p.signed, nick, holder);
    if (!check) return false;
    if (this.freshProblem()) return false;
    if ((await this.directoryAccountId(nick)) !== check.accountId) return false;
    this.join = null;
    this.pendingAdopt = { signed: p.signed, nick, accountId: check.accountId, holderName: cleanDeviceName(deviceIn(check.map, holder)?.name, 'tu celular'), at: Date.now() };
    this.core.emit('incoming', { kind: 'account-join', title: '¿Es tu cuenta?', body: `Para terminar, confirmá que @${nick} es tu cuenta.` });
    this.core.emit('change');
    return true;
  }
  async confirmJoin({ confirm } = {}) {
    const pa = this.pendingAdopt;
    if (!pa || Date.now() - pa.at > JOIN_TTL_MS) { this.pendingAdopt = null; fail('No hay ninguna vinculación esperando. Volvé a mostrar el código.', 410); }
    if (confirm !== true) { this.pendingAdopt = null; this.core.emit('change'); return { joined: false }; }
    await this.adopt(pa);
    return { joined: true, nick: pa.nick };
  }

  // ---- B: account device (the phone in practice; the desktop can do it from a pasted code) ----------------------
  inspectJoin(url) {
    const j = parseJoin(url);
    if (j.net !== this.net) fail('Ese código es de otra red de Vía.');
    if (j.exp <= Date.now()) fail('Ese código venció. Mostrá uno nuevo en la computadora.', 410);
    if (!this.holdsKey()) fail('La llave de tu cuenta no está en este equipo. Vinculá desde el equipo donde creaste la cuenta.', 409, 'NOT_KEY_HOLDER');
    if ((this.core.state.account?.signed?.map?.devices || []).length >= MAX_DEVICES) fail(`Tu cuenta ya tiene ${MAX_DEVICES} equipos. Quitá uno antes de sumar otro.`, 409, 'MAP_FULL');
    return { name: j.name, fingerprint: keyFingerprint(j.pub), n: j.n, pub: j.pub };
  }
  async approveJoin({ url, grant, totpCode } = {}) {
    const j = parseJoin(url);
    this.inspectJoin(url);
    if (!this.takeGrant(grant, 'join', j.n, j.pub)) fail('Confirmá con tu huella o la contraseña del equipo para aprobar.', 403, 'NATIVE_APPROVAL');
    if (this.core.identity.private.totp) this.checkTotp(totpCode);
    // The relay must know the computer's address before anything is signed (else the answer would close the socket).
    this.allowedTargets.set(j.addr, Date.now() + JOIN_TTL_MS);
    if (!(await this.refreshRelay({ wait: true }))) fail('Sin conexión con el puente: volvé a intentar en un momento.', 503);
    if (!this.relayOnline()) fail('Sin conexión: conectate a internet y volvé a intentar.', 503);
    const linked = await this.core.linkDevice({ publicKey: j.pub, name: j.name, platform: 'desktop' });
    const signed = this.core.state.account.signed;
    const sig = crypto.sign(null, Buffer.from(joinAcceptMessage({ n: j.n, joinerAddr: j.addr, signed })), this.core.identity.private.signingKey).toString('base64url');
    await this.waitOnline(10_000); // the new own peer can renew the relay socket (only-contacts)
    const payload = { type: 'join.accept', n: j.n, net: this.net, nick: this.nick(), from: this.core.identity.public.publicKey, signed, sig };
    try { this.core.remoteChat.send({ type: 'relay', to: j.addr, payload }); }
    catch { fail('El equipo quedó sumado, pero el relay se desconectó antes de avisarle. Volvé a escanear el código.', 503); }
    return { linked };
  }

  // ---- adoption (both flows) -----------------------------------------------------------------------------------
  // Never deletes key material: a key this profile minted is moved to retiredAccounts in the vault (B5).
  async adopt({ signed, nick, accountId }) {
    const c = this.core;
    const problem = this.freshProblem();
    if (problem) fail(problem, 409, 'NOT_FRESH');
    const priv = c.identity.private;
    if (priv.account?.privateKey) priv.retiredAccounts = [...(priv.retiredAccounts || []), { ...priv.account, retiredAt: Date.now() }];
    priv.account = { account: spkiB64(signed.map.account), accountId: accountId || await keyId(signed.map.account) };
    priv.joined = true;
    priv.joinedMap = { signed, nick }; // boot repair: state is restored from here if the app stops before saving it
    c.joinedAccount = true;
    await c.vault.save();
    c.state.account = { signed, publishedVersion: signed.map.version };
    c.state.chatIdentity = { ...(c.state.chatIdentity || {}), handle: nick };
    this.seenMapVersion = signed.map.version;
    this.pendingAdopt = null;
    c.save();
    c.audit('Este equipo se sumó a tu cuenta', `@${nick}`);
    c.emit('change');
    void c.syncAccountDevices?.().catch?.(() => {});
    c.remoteChat?.tick?.();
    return { nick };
  }

  // "No es mía → salir": undo a join on this device only. The previous own key (if any) comes back from the vault.
  async leave() {
    const c = this.core, priv = c.identity.private;
    if (!c.joinedAccount) fail('Este equipo no está unido a otra cuenta.', 409);
    const retired = [...(priv.retiredAccounts || [])];
    const back = retired.pop();
    priv.retiredAccounts = retired;
    if (back) { const { retiredAt, ...k } = back; priv.account = k; } else delete priv.account;
    delete priv.joined; delete priv.joinedMap;
    c.joinedAccount = false;
    await c.vault.save();
    c.state.account = {};
    c.state.chatIdentity = { ...(c.state.chatIdentity || {}), handle: '' };
    const own = c.state.peers.filter(p => p.ownDevice).map(p => p.id);
    c.state.peers = c.state.peers.filter(p => !p.ownDevice);
    c.save();
    c.audit('Este equipo salió de la cuenta', `${own.length} equipo(s) dejaron de ser tuyos acá`);
    c.emit('change');
    c.remoteChat?.tick?.();
    return { left: true };
  }

  status() {
    return {
      holdsKey: this.holdsKey(),
      joined: Boolean(this.core.joinedAccount),
      fresh: !this.freshProblem(),
      waiting: this.outgoing ? { id: this.outgoing.id, pin: this.outgoing.pin, nick: this.outgoing.offer.nick, exp: this.outgoing.offer.exp } : null,
      confirm: this.pendingAdopt ? { nick: this.pendingAdopt.nick, holderName: this.pendingAdopt.holderName } : null,
      nick: this.nick(),
    };
  }
}
