import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { signature, verifySignature } from './identity.js';
import { fail } from './http-utils.js';
import { requestPeer } from './transport.js';
import { normalizeNick } from './via-uri.js';
import { spkiB64 } from './account-map.js';
const clean = (value, max = 4000) => String(value ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);
const SAFE_REACTIONS = new Set(['👍', '❤️', '🔥', '😂', '👀', '✅']);
const VALID_REACTION_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation})(?:\uFE0F|\u20E3|[\u{1F3FB}-\u{1F3FF}]|\u200D(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}))*$/u;
const isValidReactionEmoji = value => {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (!s || s.length > 24) return false;
  return SAFE_REACTIONS.has(s) || VALID_REACTION_RE.test(s);
};
function cleanPreview(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = typeof raw.url === 'string' && /^https?:\/\/.{4,512}$/i.test(raw.url.trim()) ? raw.url.trim() : '';
  if (!url) return null;
  const title = clean(raw.title, 180);
  const description = clean(raw.description, 320);
  const site = clean(raw.site, 80);
  const host = clean(raw.host, 128);
  const image = typeof raw.image === 'string' && /^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,[A-Za-z0-9+/=]{16,32768}$/i.test(raw.image) ? raw.image : '';
  const favicon = typeof raw.favicon === 'string' && /^data:image\/(?:x-icon|vnd\.microsoft\.icon|png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]{8,12288}$/i.test(raw.favicon) ? raw.favicon : '';
  const embedUrl = typeof raw.embedUrl === 'string' && /^https:\/\/.{6,512}$/i.test(raw.embedUrl.trim()) ? raw.embedUrl.trim() : '';
  if (!title && !image && !embedUrl) return null;
  return {
    url,
    ...(host ? { host } : {}),
    ...(site ? { site } : {}),
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(image ? { image } : {}),
    ...(favicon ? { favicon } : {}),
    ...(raw.hasVideo ? { hasVideo: true } : {}),
    ...(embedUrl ? { embedUrl } : {}),
    ...(raw.isProduct ? { isProduct: true } : {}),
    ...(raw.price ? { price: clean(raw.price, 48) } : {}),
    ...(raw.brand ? { brand: clean(raw.brand, 80) } : {}),
  };
}
function cleanReply(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const id = clean(raw.id, 80);
  if (!id) return undefined;
  return {
    id,
    author: clean(raw.author, 80) || 'Mensaje',
    text: clean(raw.text, 220),
  };
}
function messageText(value) { if (typeof value !== 'string' || !value.trim()) throw Error('Escribí un mensaje.'); if (value.length > 4000) throw Error('El texto supera los 4000 caracteres. Acortalo antes de enviar.'); return value; }
function decisionAnswerSignPayload(targetId, optionId, note, answeredAt, deviceId) {
  return `via.decision.v1|${targetId}|${optionId}|${note || ''}|${answeredAt}|${deviceId}`;
}

function cleanDecision(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = clean(raw.title, 140);
  const context = clean(raw.context, 500);
  const rawOpts = Array.isArray(raw.options) ? raw.options.slice(0, 4) : [];
  const options = rawOpts.map((o, idx) => {
    if (typeof o === 'string') {
      const label = clean(o, 64);
      return label ? { id: `opt_${idx + 1}`, label } : null;
    }
    if (o && typeof o === 'object') {
      const label = clean(o.label || o.text, 64);
      const id = clean(o.id, 40) || `opt_${idx + 1}`;
      return label ? { id, label } : null;
    }
    return null;
  }).filter(Boolean);
  if (!title || options.length < 2) return null;
  const proposalId = clean(raw.proposalId, 80);
  return {
    title,
    ...(context ? { context } : {}),
    options,
    allowFreeText: Boolean(raw.allowFreeText),
    requireStepup: Boolean(raw.requireStepup),
    status: raw.status === 'answered' ? 'answered' : 'pending',
    ...(proposalId ? { proposalId } : {}),
    ...(raw.answer && typeof raw.answer === 'object' ? { answer: raw.answer } : {}),
  };
}

export class Chat {
  constructor(core) {
    this.core = core; this.sending = new Set(); this.activePeers = new Set(); this.attempts = new Map();
    core.state.chatPreferences ||= {}; core.state.chatIdentity ||= {}; core.state.chatEvents ||= []; core.state.pendingDeletes ||= [];
    // Policy v2: linking establishes trusted automatic receipt by default.
    // Legacy false values were also written implicitly by older preference forms.
    for (const peer of core.state.peers) {
      const previous=core.state.chatPreferences[peer.id]||{};
      if(previous.receivePolicyVersion!==2)core.state.chatPreferences[peer.id]={...previous,autoReceiveFiles:true,receivePolicyVersion:2};
    }
    for (const e of core.state.chatEvents) if (!['completed','failed','cancelled','expired'].includes(e.status)) e.status = 'failed';
  }
  alias() { const { person = '', device = '' } = this.core.state.chatIdentity; return person ? `${person}@${device || this.core.identity.public.name}` : device || this.core.identity.public.name; }
  profile(p) {
    const handle = p.handle !== undefined
      ? normalizeNick(p.handle, p.person || this.core.identity.public.name)
      : (this.core.state.chatIdentity?.handle || normalizeNick(p.person || this.core.identity.public.name));
    this.core.state.chatIdentity = { person: clean(p.person, 40), device: clean(p.device, 60), handle };
    this.changed();
    if (this.core.storage === 'os' && this.core.remoteChat && !this.core.remoteChat.settings().endpoint && !this.core.identity?.private?.remoteChatDisabled && !this.core.remoteChat.paused) {
      void (this.core.useDefaultRelay ? this.core.useDefaultRelay() : this.core.remoteChat.useDefault().catch(() => {}));
    }
    return this.core.state.chatIdentity;
  }
  peer(id) { const p = String(id || '').startsWith('@') ? this.devicesOf(id)[0] : this.core.state.peers.find(p => p.id === id); if (!p) throw Object.assign(Error('El equipo ya no está vinculado.'), { status: 404 }); return p; }
  // Conversation = person (docs/sync.md): a contact with @nick is ONE chat ('@nick') whatever device it writes from;
  // my own devices (same account / same @nick as me) and contacts without @nick stay one chat per device.
  myNick() { return String(this.core.state.chatIdentity?.handle || '').trim().toLowerCase().replace(/^@+/, ''); }
  nickOf(peer) { return String(peer?.via?.nick || '').trim().toLowerCase().replace(/^@+/, ''); }
  // One of my devices = its key is in my signed device map (verified against my account key). Nothing a peer says
  // about itself (ownDevice, via.nick) counts: security review C1/C2.
  ownKeys() {
    const signed = this.core.state.account?.signed;
    const v = signed?.map?.version || 0;
    if (this._ownKeys?.v !== v || this._ownKeys?.signed !== signed) {
      const mine = (() => { try { return spkiB64(this.core.me.publicKey); } catch { return ''; } })();
      this._ownKeys = { v, signed, keys: new Set((signed?.map?.devices || []).filter(d => d.alg === 'ed25519' && d.key !== mine).map(d => d.key)) };
    }
    return this._ownKeys.keys;
  }
  isOwn(peer) { if (!peer?.publicKey) return false; try { return this.ownKeys().has(spkiB64(peer.publicKey)); } catch { return false; } }
  convOf(peer) { if (!peer) return ''; const n = this.nickOf(peer); return n && n !== this.myNick() && !this.isOwn(peer) ? `@${n}` : peer.id; }
  convOfId(id) { if (String(id || '').startsWith('@')) return String(id).toLowerCase(); const p = this.core.state.peers.find(p => p.id === id); return p ? this.convOf(p) : id; }
  devicesOf(conv) {
    if (String(conv || '').startsWith('@')) { const n = String(conv).slice(1).toLowerCase(); return this.core.state.peers.filter(p => !this.isOwn(p) && this.nickOf(p) === n); }
    const p = this.core.state.peers.find(p => p.id === conv); return p ? [p] : [];
  }
  // The UI sees one entry per person ('@nick') with their devices inside, plus my own devices and nick-less contacts.
  people(devices) {
    const out = [], byNick = new Map();
    for (const d of devices) {
      const peer = this.core.state.peers.find(p => p.id === d.id) || d;
      const conv = this.convOf(peer);
      if (!conv.startsWith('@')) { out.push(this.isOwn(peer) ? { ...d, ownDevice: true } : d); continue; }
      let person = byNick.get(conv);
      if (!person) {
        const name = String(peer.chatAlias || d.name || conv).split('@')[0].trim() || conv;
        person = { ...d, id: conv, name, alias: name, handle: conv.slice(1), viaHandle: conv.slice(1), person: true, devices: [] };
        byNick.set(conv, person); out.push(person);
      }
      person.devices.push({ id: d.id, name: d.name, platform: d.platform, online: Boolean(d.online), transport: d.transport });
      if (d.online && !person.online) Object.assign(person, { online: true, transport: d.transport, connection: d.connection });
    }
    return out;
  }
  bestDevice(conv) {
    const list = this.devicesOf(conv);
    const online = p => this.core.presence?.get?.(p.id)?.status === 'online' || (this.core.remoteChat?.routes?.get?.(p.id)?.at || 0) > Date.now() - 90000;
    return list.find(online) || list[0] || null;
  }
  deliveryPeer(m) { const list = this.devicesOf(m.peerId); return list.find(p => p.id === m.via) || list[0] || null; }
  // Messages stored per device before conversations were per person move to their '@nick' chat (and back if a
  // device turns out to be mine). Cheap: only runs when the set of peers changes.
  normalizeConvs() {
    const sig = this.core.state.peers.map(p => `${p.id}:${this.nickOf(p)}:${this.isOwn(p) ? 1 : 0}`).join('|') + `#${this.myNick()}`;
    if (sig === this.convSig) return; this.convSig = sig;
    let dirty = false;
    for (const m of this.core.state.messages) {
      if (!m?.direct || !m.peerId) continue;
      const viaPeer = this.core.state.peers.find(p => p.id === (m.via || m.peerId));
      if (!viaPeer) continue;
      const conv = this.convOf(viaPeer);
      if (m.peerId !== conv) { if (!m.via) m.via = m.peerId; m.peerId = conv; dirty = true; }
    }
    for (const [id, pref] of Object.entries(this.core.state.chatPreferences || {})) {
      const conv = this.convOfId(id);
      if (conv !== id && !this.core.state.chatPreferences[conv]) { this.core.state.chatPreferences[conv] = pref; dirty = true; }
    }
    if (dirty) this.changed();
  }
  // Fan-out: a message to a person goes to each of their devices; it counts as delivered when one accepted it,
  // and the rest keep being tried for 24 h.
  // A copy left in the device's relay mailbox counts as handed over until it expires there (docs/mailbox.md).
  boxed(m, peer) { return Date.now() - (m.boxed?.[peer.id] || 0) < 7 * 86400000; }
  // A message sent to some devices of a conversation only (m.to: their peer ids) never goes to another one: not on a
  // retry, not when a device pulls what is pending for it (docs/agent-host.md: a reply goes to the device that wrote).
  targets(m, peer) { return !Array.isArray(m.to) || m.to.includes(peer.id); }
  needs(m, peer) { return this.targets(m, peer) && this.agentLive(m) && !this.boxed(m, peer) && (m.status === 'pending' || (m.fan && !m.fan[peer.id] && Date.now() - (m.at || 0) < 86400000 && m.status !== 'cancelled')); }
  changed() { this.core.save(); this.core.emit('change'); }
  prefs(peerId) {
    const previous = this.core.state.chatPreferences[peerId] || {};
    const circle = ['own', 'family', 'friends'].includes(previous.circle) ? previous.circle : 'own';
    return {
      ...previous,
      circle,
      autoReceiveFiles: this.devicesOf(peerId).length > 0 && previous.autoReceiveFiles !== false,
    };
  }
  receivesAutomatically(peerId) { return this.core.autoAcceptFiles !== false && this.prefs(peerId).autoReceiveFiles; }
  preferences(peerId, p) {
    this.peer(peerId);
    const previous = this.prefs(peerId);
    const circle = ['own', 'family', 'friends'].includes(p.circle) ? p.circle : previous.circle;
    const autoReceiveFiles = typeof p.autoReceiveFiles === 'boolean'
      ? p.autoReceiveFiles
      : (p.circle !== undefined ? circle !== 'friends' : previous.autoReceiveFiles);
    this.core.state.chatPreferences[peerId] = {
      circle,
      allowSticky: typeof p.allowSticky === 'boolean' ? p.allowSticky : (p.circle !== undefined ? circle !== 'friends' : Boolean(previous.allowSticky)),
      muted: typeof p.muted === 'boolean' ? p.muted : Boolean(previous.muted),
      autoReceiveFiles,
      receivePolicyVersion: 2,
    };
    this.changed();
    return this.core.state.chatPreferences[peerId];
  }
  // extra.to: only these devices of the conversation (peer ids), never the whole @nick fan-out.
  send(peerId, text, kind = 'chat', agentId, extra = {}) {
    peerId = this.convOfId(peerId); this.peer(peerId); text = messageText(text);
    const to = Array.isArray(extra?.to) ? extra.to.filter(id => typeof id === 'string') : null;
    const devices = this.devicesOf(peerId).filter(d => !to || to.includes(d.id));
    if (to && !devices.length) throw Object.assign(Error('El equipo ya no está vinculado.'), { status: 404 });
    if (this.core.state.messages.filter(m => m.direct && m.direction === 'out' && m.status === 'pending').length >= 200) throw Error('Hay demasiados mensajes pendientes.');
    const decision = kind === 'decision' ? cleanDecision(extra?.decision) : null;
    const resolvedKind = decision ? 'decision' : kind === 'sticky' ? 'sticky' : kind === 'clipboard' ? 'clipboard' : 'chat';
    const replyTo = cleanReply(extra?.replyTo);
    const preview = cleanPreview(extra?.preview);
    const agentGrant = agentId ? this.core.state.agents.find(a => a.id === agentId) : null;
    const agentMeta = agentId ? { name: clean(agentGrant?.name, 60) || 'Agente' } : null;
    const m = {
      id: randomUUID(),
      peerId,
      channelId: 'personal',
      direct: true,
      direction: 'out',
      text,
      kind: resolvedKind,
      author: this.alias(),
      at: Date.now(),
      status: 'pending',
      ...(decision ? { decision } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(preview ? { preview } : {}),
      ...(agentId ? { agentId } : {}),
      ...(agentMeta ? { agent: agentMeta } : {}),
      ...(to ? { to: devices.map(d => d.id) } : {}),
    };
    if (devices.length > 1) m.fan = Object.fromEntries(devices.map(d => [d.id, 0]));
    this.core.state.messages.push(m); this.changed(); for (const d of devices) void this.deliver(m, d); return m;
  }
  postChannelDecision(channelId, rawDecision, agentId, authorName) {
    const decision = cleanDecision(rawDecision);
    if (!decision) throw Error('La tarjeta de decisión requiere título y entre 2 y 4 opciones.');
    const m = {
      id: randomUUID(),
      channelId: channelId || 'personal',
      direct: false,
      direction: 'in',
      text: decision.title + (decision.context ? `\n${decision.context}` : ''),
      kind: 'decision',
      decision,
      author: clean(authorName, 80) || 'Agente',
      at: Date.now(),
      status: 'delivered',
      ...(agentId ? { agentId } : {}),
    };
    this.core.state.messages.push(m);
    this.changed();
    this.core.emit('incoming', { kind: 'message', id: m.id, channelId: m.channelId, title: m.author, body: decision.title });
    return m;
  }
  answerDecision(id, { optionId, note = '' } = {}, auth) {
    const m = this.core.state.messages.find(x => x.id === id && x.kind === 'decision' && x.decision);
    if (!m) throw Error('Tarjeta de decisión no encontrada.');
    if (m.decision.status === 'answered') return { ok: true, id: m.id, decision: m.decision };
    if (m.decision.requireStepup) {
      this.core.requireStepup(auth);
    }
    const opt = (m.decision.options || []).find(o => o.id === optionId);
    if (!opt) throw Error('Elegí una opción válida.');
    const cleanNote = m.decision.allowFreeText ? clean(note, 500) : '';
    const answeredAt = Date.now();
    const deviceId = this.core.me?.id || '';
    const wireTargetId = m.direction === 'out' ? m.id : (m.remoteId || m.id);
    const sig = this.core.identity?.private?.signingKey
      ? signature(this.core.identity.private.signingKey, decisionAnswerSignPayload(wireTargetId, opt.id, cleanNote, answeredAt, deviceId))
      : '';
    const answer = {
      optionId: opt.id,
      optionLabel: opt.label,
      ...(cleanNote ? { note: cleanNote } : {}),
      answeredBy: this.alias(),
      deviceId,
      answeredAt,
      ...(sig ? { signature: sig, verified: true } : {}),
    };
    m.decision = {
      ...m.decision,
      status: 'answered',
      answer,
    };
    this.core.recordHitl?.({
      kind: 'decision', approvalId: m.id, agentId: m.agentId || '', agentName: m.author || m.agent?.name || '', channelId: m.channelId || '',
      action: 'decision.answer', decision: 'answered', required2fa: Boolean(m.decision.requireStepup), verified2fa: Boolean(m.decision.requireStepup),
      detail: `${m.decision.title || ''} → ${opt.label}`, peerId: m.peerId || '', answerSig: sig,
    });
    this.syncProposalFromDecision(m, answer);
    this.changed();
    this.core.coordination?.emitOpenEvent?.({
      type: 'decision.answered',
      channelId: m.channelId || 'personal',
      peerId: m.peerId || null,
      messageId: m.id,
      agentId: m.agentId || null,
      payload: { decisionId: m.id, title: m.decision.title, answer },
    });
    if (m.direct && m.peerId && m.direction === 'in') {
      const peer = this.deliveryPeer(m);
      if (peer && wireTargetId) {
        const entry = {
          peerId: peer.id,
          id: wireTargetId,
          optionId: opt.id,
          note: cleanNote,
          answeredBy: answer.answeredBy,
          deviceId,
          answeredAt,
          signature: sig,
          at: answeredAt,
        };
        this.core.state.pendingDecisionAnswers ||= [];
        if (!this.core.state.pendingDecisionAnswers.some(d => d.peerId === entry.peerId && d.id === entry.id)) {
          this.core.state.pendingDecisionAnswers.push(entry);
          if (this.core.state.pendingDecisionAnswers.length > 200) {
            this.core.state.pendingDecisionAnswers = this.core.state.pendingDecisionAnswers.slice(-200);
          }
          this.changed();
        }
        void this.deliverDecisionAnswer(entry, peer);
      }
    }
    return { ok: true, id: m.id, decision: m.decision };
  }
  async deliverDecisionAnswer(entry, peer) {
    const key = `dec:${entry.peerId}:${entry.id}`;
    if (this.sending.has(key)) return;
    this.sending.add(key);
    this.attempts.set(key, Date.now());
    try {
      await this.core.remoteChat.paired(peer, '/peer/chat/decision-answer', {
        identity: this.core.identity,
        method: 'POST',
        body: {
          id: entry.id,
          optionId: entry.optionId,
          note: entry.note || '',
          answeredBy: entry.answeredBy || '',
          deviceId: entry.deviceId || '',
          answeredAt: entry.answeredAt,
          signature: entry.signature || '',
        },
      });
      this.core.state.pendingDecisionAnswers = (this.core.state.pendingDecisionAnswers || [])
        .filter(d => !(d.peerId === entry.peerId && d.id === entry.id));
      this.changed();
    } catch {
      /* Retried by tick() until peer is reachable */
    } finally {
      this.sending.delete(key);
    }
  }
  applyRemoteDecisionAnswer(peer, p) {
    const targetId = typeof p?.id === 'string' ? p.id.trim().slice(0, 80) : '';
    const optionId = typeof p?.optionId === 'string' ? p.optionId.trim().slice(0, 40) : '';
    const answeredAt = Number(p?.answeredAt);
    const deviceId = typeof p?.deviceId === 'string' ? p.deviceId.trim().slice(0, 80) : '';
    const sig = typeof p?.signature === 'string' ? p.signature.trim() : '';
    if (!targetId || !optionId || !Number.isSafeInteger(answeredAt) || answeredAt <= 0 || !sig) {
      fail('Respuesta de decisión inválida o sin firma.', 400);
    }
    if (deviceId && peer.id && deviceId !== peer.id) {
      fail('Identidad del dispositivo no coincide con el par.', 403);
    }
    const m = this.core.state.messages.find(v => v.direct && v.peerId === this.convOf(peer) && v.kind === 'decision' && v.decision && (v.id === targetId || v.remoteId === targetId));
    if (!m) fail('Tarjeta de decisión no encontrada.', 404);
    const opt = (m.decision.options || []).find(o => o.id === optionId);
    if (!opt) fail('Opción inválida para esta tarjeta.', 400);
    const cleanNote = m.decision.allowFreeText ? clean(p?.note, 500) : '';
    const expectedPayload = decisionAnswerSignPayload(targetId, opt.id, cleanNote, answeredAt, deviceId || peer.id);
    const peerPubKey = peer.publicKey || peer.signingKey;
    if (!peerPubKey || !verifySignature(peerPubKey, expectedPayload, sig)) {
      fail('Firma Ed25519 inválida en respuesta de decisión.', 403);
    }
    if (m.decision.status === 'answered') {
      return { ok: true, id: m.id, alreadyAnswered: true };
    }
    const answer = {
      optionId: opt.id,
      optionLabel: opt.label,
      ...(cleanNote ? { note: cleanNote } : {}),
      answeredBy: clean(p?.answeredBy, 101) || peer.chatAlias || peer.name,
      deviceId: peer.id,
      answeredAt,
      signature: sig,
      verified: true,
    };
    m.decision = {
      ...m.decision,
      status: 'answered',
      answer,
    };
    // Answered on the other device, which signed it (verified above) and checked its own second factor.
    this.core.recordHitl?.({
      kind: 'decision', approvalId: m.id, agentId: m.agentId || '', agentName: m.author || m.agent?.name || '', channelId: m.channelId || '',
      action: 'decision.answer', decision: 'answered', required2fa: Boolean(m.decision.requireStepup),
      detail: `${m.decision.title || ''} → ${opt.label}`, peerId: peer.id, answerSig: sig,
    });
    this.syncProposalFromDecision(m, answer);
    this.changed();
    this.core.coordination?.emitOpenEvent?.({
      type: 'decision.answered',
      channelId: m.channelId || 'personal',
      peerId: peer.id,
      messageId: m.id,
      agentId: m.agentId || null,
      payload: { decisionId: m.id, title: m.decision.title, answer },
    });
    return { ok: true, id: m.id, decision: m.decision };
  }
  syncProposalFromDecision(m, answer) {
    const proposalId = clean(m?.decision?.proposalId, 80);
    if (!proposalId || !Array.isArray(this.core.state.proposals)) return null;
    const prop = this.core.state.proposals.find(p => p.id === proposalId);
    if (!prop) return null;
    const statusMap = { approve: 'approved', defer: 'deferred', reject: 'rejected' };
    prop.status = statusMap[answer?.optionId] || 'reviewed';
    prop.decisionId = m.id;
    prop.review = {
      optionId: answer?.optionId || '',
      optionLabel: answer?.optionLabel || '',
      ...(answer?.note ? { note: answer.note } : {}),
      answeredBy: answer?.answeredBy || '',
      answeredAt: answer?.answeredAt || Date.now(),
      ...(answer?.signature ? { signature: answer.signature, verified: Boolean(answer.verified) } : {}),
    };
    this.core.coordination?.emitOpenEvent?.({
      type: 'proposal.reviewed',
      channelId: m.channelId || prop.channelId || 'personal',
      peerId: m.peerId || prop.peerId || null,
      messageId: m.id,
      agentId: prop.agentId || m.agentId || null,
      payload: { proposalId: prop.id, title: prop.title, status: prop.status, review: prop.review },
    });
    return prop;
  }
  dismissHistory(id) { for (const m of this.core.state.messages) if (m.direct && (!id || m.id === id)) m.historyDismissed = true; this.changed(); return {}; }
  deleteMessage(id, { forEveryone = false } = {}) {
    if (typeof id !== 'string' || !id.trim()) throw Error('Mensaje no encontrado.');
    let removedOther = false;
    if (this.core.transfers?.has(id)) {
      this.core.controllers?.get(id)?.abort();
      this.core.controllers?.delete(id);
      this.core.transfers.delete(id);
      removedOther = true;
    }
    if (Array.isArray(this.core.state.chatEvents)) {
      const before = this.core.state.chatEvents.length;
      this.core.state.chatEvents = this.core.state.chatEvents.filter(e => e && e.id !== id);
      if (this.core.state.chatEvents.length !== before) removedOther = true;
    }
    const index = this.core.state.messages.findIndex(m => m.id === id);
    if (index < 0) {
      if (removedOther) this.changed();
      return { ok: true, deleted: removedOther, forEveryone: false };
    }
    const [m] = this.core.state.messages.splice(index, 1);
    let remoteQueued = false;
    if (forEveryone && m.direct && m.direction === 'out' && m.peerId) {
      for (const peer of this.devicesOf(m.peerId)) {
        const entry = { peerId: peer.id, id: m.id, at: Date.now() };
        this.core.state.pendingDeletes ||= [];
        if (!this.core.state.pendingDeletes.some(d => d.peerId === entry.peerId && d.id === entry.id)) {
          this.core.state.pendingDeletes.push(entry);
          if (this.core.state.pendingDeletes.length > 200) this.core.state.pendingDeletes = this.core.state.pendingDeletes.slice(-200);
        }
        remoteQueued = true;
        void this.deliverDelete(entry, peer);
      }
    }
    this.changed();
    return { ok: true, deleted: true, forEveryone: Boolean(forEveryone && remoteQueued) };
  }
  async clearFeed({ peerId = '', channelId = '', forEveryone = false } = {}) {
    const cleanChan = typeof channelId === 'string' ? channelId.trim() : '';
    const cleanPeer = typeof peerId === 'string' ? peerId.trim() : '';
    let deletedMessages = 0;
    let deletedFiles = 0;
    let scope = 'self';

    if (cleanChan) {
      const ch = (this.core.state.channels || []).find(c => c && c.id === cleanChan);
      const isOwner = Boolean(!ch?.remote);
      scope = isOwner ? 'owner' : 'self';
      const beforeMsgs = this.core.state.messages.length;
      this.core.state.messages = this.core.state.messages.filter(m => !(m && !m.direct && m.channelId === cleanChan));
      deletedMessages = beforeMsgs - this.core.state.messages.length;
      if (ch?.remote && ch.catalog) {
        deletedMessages += (ch.catalog.messages || []).length;
        deletedFiles += (ch.catalog.files || []).length;
        ch.catalog.messages = [];
        ch.catalog.files = [];
      }
      if (isOwner && Array.isArray(this.core.state.files)) {
        const toRemove = this.core.state.files.filter(f => f && f.channelId === cleanChan);
        deletedFiles = toRemove.length;
        const removeIds = new Set(toRemove.map(f => f.id));
        this.core.state.files = this.core.state.files.filter(f => !removeIds.has(f?.id));
        for (const file of toRemove) {
          try { this.core.channels?.cancelFile?.(file.id); } catch {}
          try { this.core.filePreviews?.revoke?.(file.id); } catch {}
          for (const transfer of (this.core.transfers?.values?.() || [])) {
            if (transfer.fileId === file.id) try { this.core.cancelTransfer?.(transfer.id); } catch {}
          }
          try {
            const p = this.core.storedPath?.(file);
            if (p) await fsp.rm(path.dirname(p), { force: true, recursive: true });
          } catch {}
        }
      }
      this.changed();
      return { ok: true, deletedMessages, deletedFiles, scope };
    }

    if (cleanPeer) {
      const peer = (this.core.state.peers || []).find(p => p && p.id === cleanPeer);
      const outgoingIds = [];
      const kept = [];
      for (const m of this.core.state.messages) {
        if (m && m.direct && m.peerId === cleanPeer) {
          deletedMessages++;
          if (forEveryone && m.direction === 'out' && m.id) outgoingIds.push(m.id);
        } else {
          kept.push(m);
        }
      }
      this.core.state.messages = kept;
      if (Array.isArray(this.core.state.chatEvents)) {
        const beforeEv = this.core.state.chatEvents.length;
        this.core.state.chatEvents = this.core.state.chatEvents.filter(e => !(e && e.peerId === cleanPeer));
        deletedFiles += beforeEv - this.core.state.chatEvents.length;
      }
      if (this.core.transfers) {
        for (const [tid, t] of [...this.core.transfers.entries()]) {
          if (t && t.peerId === cleanPeer) {
            try { this.core.controllers?.get(tid)?.abort(); } catch {}
            this.core.controllers?.delete(tid);
            this.core.transfers.delete(tid);
            deletedFiles++;
          }
        }
      }
      if (forEveryone && peer && outgoingIds.length) {
        scope = 'everyone';
        this.core.state.pendingDeletes ||= [];
        for (const id of outgoingIds.slice(-200)) {
          const entry = { peerId: peer.id, id, at: Date.now() };
          if (!this.core.state.pendingDeletes.some(d => d.peerId === entry.peerId && d.id === entry.id)) {
            this.core.state.pendingDeletes.push(entry);
          }
          void this.deliverDelete(entry, peer);
        }
        if (this.core.state.pendingDeletes.length > 200) {
          this.core.state.pendingDeletes = this.core.state.pendingDeletes.slice(-200);
        }
      }
      this.changed();
      return { ok: true, deletedMessages, deletedFiles, scope };
    }

    throw Error('Indicá un chat o canal para vaciar.');
  }
  applyRemoteDelete(peer, p) {
    const targetId = typeof p?.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id.replaceAll('-', '_')) ? p.id : '';
    if (!targetId || !peer?.id) return { ok: true, deleted: false };
    const before = this.core.state.messages.length;
    // Only what this sender sent, in its own conversation (review M8): knowing an id is not enough.
    const conv = this.convOf(peer);
    this.core.state.messages = this.core.state.messages.filter(m =>
      !(m.direct && m.direction !== 'out' && (m.remoteId === targetId || m.id === targetId) && m.peerId === conv)
    );
    let deletedEv = false;
    if (Array.isArray(this.core.state.chatEvents)) {
      const beforeEv = this.core.state.chatEvents.length;
      this.core.state.chatEvents = this.core.state.chatEvents.filter(e =>
        !(e && e.id === targetId && e.direction !== 'out' && (e.peerId === peer.id || e.peerId === conv))
      );
      deletedEv = this.core.state.chatEvents.length !== beforeEv;
    }
    const deleted = this.core.state.messages.length !== before || deletedEv;
    if (deleted) this.changed();
    return { ok: true, deleted, id: targetId };
  }
  async deliverDelete(entry, peer) {
    const key = `del:${entry.peerId}:${entry.id}`;
    if (!peer || this.sending.has(key)) return;
    this.sending.add(key); this.attempts.set(key, Date.now());
    try {
      await this.core.remoteChat.paired(peer, '/peer/chat/delete', { identity: this.core.identity, method: 'POST', body: { id: entry.id } });
      this.core.state.pendingDeletes = (this.core.state.pendingDeletes || []).filter(d => !(d.peerId === entry.peerId && d.id === entry.id));
      this.changed();
    } catch { /* Retried in tick() when peer comes online. */ }
    finally { this.sending.delete(key); }
  }
  wire(m) {
    return {
      id: m.id,
      text: m.text,
      kind: m.kind || 'chat',
      alias: m.author,
      at: m.at,
      ...(m.decision ? { decision: m.decision } : {}),
      ...(m.replyTo ? { replyTo: m.replyTo } : {}),
      ...(m.preview ? { preview: m.preview } : {}),
      ...(m.agent?.name ? { agent: { name: m.agent.name } } : {}),
    };
  }
  reactMessage(id, emoji) {
    const m = this.core.state.messages.find(v => v.id === id);
    if (!m) throw Error('Mensaje no encontrado.');
    const nextEmoji = isValidReactionEmoji(emoji) ? emoji.trim() : '';
    m.reactions = { ...(m.reactions || {}) };
    if (!nextEmoji || m.reactions.self === nextEmoji) delete m.reactions.self;
    else m.reactions.self = nextEmoji;
    const finalSelf = m.reactions.self || '';
    if (!m.reactions.self && !m.reactions.peer) delete m.reactions;
    this.changed();
    if (m.direct && m.peerId) {
      const wireTargetId = m.direction === 'out' ? m.id : (m.remoteId || m.id);
      for (const peer of (wireTargetId ? this.devicesOf(m.peerId) : [])) {
        void this.core.remoteChat.paired(peer, '/peer/chat/react', {
          identity: this.core.identity,
          method: 'POST',
          body: { id: wireTargetId, emoji: finalSelf },
        }).catch(() => {});
      }
    }
    return { ok: true, id: m.id, reactions: m.reactions || null };
  }
  applyRemoteReaction(peer, p) {
    const targetId = typeof p?.id === 'string' ? p.id.trim().slice(0, 80) : '';
    if (!targetId) return { ok: true };
    const emoji = isValidReactionEmoji(p?.emoji) ? p.emoji.trim() : '';
    const m = this.core.state.messages.find(v => v.direct && v.peerId === this.convOf(peer) && (v.id === targetId || v.remoteId === targetId));
    if (!m) return { ok: true };
    m.reactions = { ...(m.reactions || {}) };
    if (emoji) m.reactions.peer = emoji;
    else delete m.reactions.peer;
    if (!m.reactions.self && !m.reactions.peer) delete m.reactions;
    this.changed();
    return { ok: true };
  }
  pinMessage(id, { pinned } = {}) {
    if (typeof id !== 'string' || !id.trim()) throw Error('Mensaje no encontrado.');
    const m = this.core.state.messages.find(v => v.id === id);
    if (!m) throw Error('Mensaje no encontrado.');
    const nextPinned = typeof pinned === 'boolean' ? pinned : !Boolean(m.pinned);
    if (nextPinned && !m.pinned) {
      const sameThreadCount = this.core.state.messages.filter(v =>
        v.pinned && (m.direct ? (v.direct && v.peerId === m.peerId) : (!v.direct && v.channelId === m.channelId))
      ).length;
      if (sameThreadCount >= 25) {
        throw Error('Límite de 25 mensajes fijados en esta conversación. Desfijá alguno primero.');
      }
    }
    if (nextPinned) {
      m.pinned = true;
      if (!m.pinnedAt) m.pinnedAt = Date.now();
      m.pinnedBy = this.alias();
    } else {
      delete m.pinned;
      delete m.pinnedAt;
      delete m.pinnedBy;
    }
    this.changed();
    if (m.direct && m.peerId) {
      const wireTargetId = m.direction === 'out' ? m.id : (m.remoteId || m.id);
      for (const peer of (wireTargetId ? this.devicesOf(m.peerId) : [])) {
        void this.core.remoteChat.paired(peer, '/peer/chat/pin', {
          identity: this.core.identity,
          method: 'POST',
          body: { id: wireTargetId, pinned: Boolean(m.pinned), pinnedAt: m.pinnedAt || null },
        }).catch(() => {});
      }
    }
    return { ok: true, id: m.id, pinned: Boolean(m.pinned), pinnedAt: m.pinnedAt || null };
  }
  applyRemotePin(peer, p) {
    const targetId = typeof p?.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id.replaceAll('-', '_')) ? p.id : '';
    if (!targetId || !peer?.id) return { ok: true };
    const m = this.core.state.messages.find(v => v.direct && v.peerId === this.convOf(peer) && (v.id === targetId || v.remoteId === targetId));
    if (!m) return { ok: true };
    const nextPinned = Boolean(p?.pinned);
    if (nextPinned) {
      m.pinned = true;
      m.pinnedAt = Number.isFinite(Number(p?.pinnedAt)) ? Number(p.pinnedAt) : Date.now();
      m.pinnedBy = clean(peer.chatAlias || peer.name || 'Contacto', 101);
    } else {
      delete m.pinned;
      delete m.pinnedAt;
      delete m.pinnedBy;
    }
    this.changed();
    return { ok: true, id: m.id, pinned: Boolean(m.pinned) };
  }
  receive(peer, p) {
    const text = messageText(p.text);
    const remoteId = typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id.replaceAll('-', '_')) ? p.id : null;
    const conv = this.convOf(peer);
    const prior = remoteId && this.core.state.messages.find(m => m.peerId === conv && m.remoteId === remoteId && m.direction !== 'out');
    if (prior) return { ok: true, id: remoteId, alias: this.alias(), readAt: prior.readAt || null, chat: true };
    const alias = clean(p.alias, 101); if (alias) peer.chatAlias = alias;
    const prefs = this.core.state.chatPreferences[peer.id] || {};
    const sticky = p.kind === 'sticky' && prefs.allowSticky === true;
    const decision = p.kind === 'decision' ? cleanDecision(p.decision) : null;
    const resolvedKind = decision ? 'decision' : sticky ? 'sticky' : p.kind === 'clipboard' ? 'clipboard' : 'chat';
    const replyTo = cleanReply(p.replyTo);
    const preview = cleanPreview(p.preview);
    const agentName = p.agent && typeof p.agent === 'object' ? clean(p.agent.name, 60) : '';
    const ownerLabel = alias || peer.name;
    const displayAuthor = agentName ? `${agentName} · agente de ${ownerLabel}` : ownerLabel;
    const m = {
      id: randomUUID(),
      ...(remoteId ? { remoteId } : {}),
      peerId: conv,
      ...(conv !== peer.id ? { via: peer.id } : {}),
      channelId: 'personal',
      direct: true,
      direction: 'in',
      text,
      author: displayAuthor,
      at: Date.now(),
      kind: resolvedKind,
      ...(agentName ? { agent: { name: agentName } } : {}),
      ...(decision ? { decision } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(preview ? { preview } : {}),
      ...(sticky ? { stickyState: 'pending' } : {}),
    };
    this.core.state.messages.push(m); this.changed();
    this.core.coordination?.emitOpenEvent?.({
      type: 'message.received',
      channelId: m.channelId || 'personal',
      peerId: peer.id,
      messageId: m.id,
      payload: { author: m.author, kind: m.kind, text: m.text.slice(0, 500) },
    });
    if (!prefs.muted) this.core.emit('incoming', { kind: 'message', id: m.id, peerId: conv, title: m.author, body: text.slice(0, 120) });
    return { ok: true, id: remoteId, alias: this.alias(), chat: true };
  }
  read(id) {
    const m = this.core.state.messages.find(m => m.id === id && m.direct && m.direction !== 'out');
    if (!m) return {};
    if (!m.readAt) { m.readAt = Date.now(); this.changed(); }
    void this.sendReceipt(m); return {};
  }
  readPeer(peerId) {
    peerId = this.convOfId(peerId); this.peer(peerId); let dirty=false;
    for (const m of this.core.state.messages) if (m.direct && m.peerId===peerId && m.direction!=='out' && !m.readAt) {m.readAt=Date.now();dirty=true;}
    if(dirty){this.changed();const first=this.core.state.messages.find(m=>m.peerId===peerId&&m.remoteId&&m.readAt&&!m.receiptSent);if(first)void this.sendReceipt(first);} return {};
  }
  sticky(id, state) {
    const m = this.core.state.messages.find(m => m.id === id && m.direct && m.direction !== 'out' && m.kind === 'sticky');
    if (!m || !['pending', 'resolved', 'snoozed'].includes(state)) throw Error('Nota no disponible.');
    m.stickyState = state; m.snoozedUntil = state === 'snoozed' ? Date.now() + 3600000 : 0; this.changed(); return {};
  }
  receipts(peerId) { const conv = this.convOfId(peerId); return this.core.state.messages.filter(m => m.peerId === conv && (!m.via || m.via === peerId) && m.direction !== 'out' && m.remoteId && m.readAt).slice(-200).map(m => ({ id: m.remoteId, readAt: m.readAt })); }
  receipt(peerId, p) {
    if (!Array.isArray(p.receipts)) return {};
    let dirty = false;
    for (const r of p.receipts.slice(0, 200)) { const m = this.core.state.messages.find(m => m.id === r.id && m.peerId === this.convOfId(peerId) && m.direction === 'out'); if (m && !m.readAt && Number.isSafeInteger(r.readAt) && r.readAt > 0) { m.readAt = Date.now(); m.status = 'read'; dirty = true; } }
    if (dirty) this.changed(); return { ok: true };
  }
  pending(peerId) { const conv = this.convOfId(peerId), peer = this.core.state.peers.find(p => p.id === peerId); return this.core.state.messages.filter(m => m.peerId === conv && m.direction === 'out' && (peer ? this.needs(m, peer) : m.status === 'pending' && !m.to && this.agentLive(m))).slice(0, 2).map(m => this.wire(m)); }
  delivered(peerId, ids) {
    let dirty = false;
    for (const id of (Array.isArray(ids) ? ids : []).slice(0, 50)) {
      const m = this.core.state.messages.find(m => m.id === id && m.peerId === this.convOfId(peerId) && m.direction === 'out');
      if (m?.fan && !m.fan[peerId]) { m.fan[peerId] = Date.now(); dirty = true; }
      if (m && m.status === 'pending') {
        m.status = 'delivered';
        m.deliveredAt = Date.now();
        dirty = true;
        this.core.coordination?.emitOpenEvent?.({
          type: 'message.delivered',
          channelId: m.channelId || 'personal',
          peerId,
          messageId: m.id,
          agentId: m.agentId || null,
          payload: { status: m.status, deliveredAt: m.deliveredAt, kind: m.kind || 'chat' },
        });
      }
    }
    if (dirty) this.changed();
    return { ok: true };
  }
  agentLive(m) { if (!m.agentId) return true; const a = this.core.state.agents.find(a => a.id === m.agentId); return a && !a.revokedAt && (!a.expiresAt || a.expiresAt > Date.now()); }
  async deliver(m, peer) {
    if (this.core.state.messages.some(v => v.peerId === m.peerId && v.direction === 'out' && v.status === 'pending' && v.at < m.at && !this.boxed(v, peer) && this.targets(v, peer))) return;
    const key = `${m.id}:${peer.id}`;
    if (this.activePeers.has(peer.id) || this.sending.has(key) || !this.needs(m, peer)) return;
    this.activePeers.add(peer.id); this.sending.add(key); this.attempts.set(key, Date.now());
    try {
      const r = await this.core.remoteChat.paired(peer, '/peer/message', { identity: this.core.identity, method: 'POST', body: this.wire(m), guard: () => this.needs(m, peer) });
      if (m.fan) m.fan[peer.id] = Date.now();
      if (m.status === 'pending') {
        m.status = r.readAt ? 'read' : 'delivered';
        m.deliveredAt = Date.now();
        if (r.readAt) m.readAt = Date.now();
        this.core.coordination?.emitOpenEvent?.({
          type: 'message.delivered',
          channelId: m.channelId || 'personal',
          peerId: peer.id,
          messageId: m.id,
          agentId: m.agentId || null,
          payload: { status: m.status, deliveredAt: m.deliveredAt, kind: m.kind || 'chat' },
        });
      }
      if (r.alias) peer.chatAlias = clean(r.alias, 101);
      this.changed();
    }
    catch {
      // Not reachable live: leave it sealed in the device's relay mailbox; it pulls it when it connects. Without a
      // mailbox (older Vía, relay off) the persistent queue retries when the peer becomes reachable.
      try {
        if (this.needs(m, peer) && this.core.mailbox && this.core.remoteChat?.status === 'online') {
          await this.core.mailbox.deposit(peer, 'chat.message', this.wire(m));
          (m.boxed ||= {})[peer.id] = Date.now();
          this.changed();
        }
      } catch {}
    }
    finally { this.sending.delete(key); this.activePeers.delete(peer.id); }
  }
  async sendReceipt(m) {
    const peer=this.deliveryPeer(m),key=`read:${peer?.id}`;
    if(!peer||this.sending.has(key))return;
    const batch=this.core.state.messages.filter(v=>v.peerId===m.peerId&&(!v.via||v.via===peer.id)&&v.remoteId&&v.readAt&&!v.receiptSent).slice(0,200);if(!batch.length)return;
    this.sending.add(key);this.attempts.set(key,Date.now());
    try{await this.core.remoteChat.paired(peer,'/peer/chat/receipts',{identity:this.core.identity,method:'POST',body:{receipts:batch.map(v=>({id:v.remoteId,readAt:v.readAt}))}});for(const v of batch)v.receiptSent=true;this.changed();}catch{}finally{this.sending.delete(key);}
  }
  event(t) {
    if(t.receiptPreparing)return;
    let e = this.core.state.chatEvents.find(e => e.id === t.id);
    if (!e) { e = { id: t.id, type: 'file', peerId: t.peerId, direction: t.direction, name: t.name, size: t.size, at: t.createdAt || Date.now(), status: t.status, fileId: t.fileId, error: t.error }; this.core.state.chatEvents.push(e); this.changed(); }
    else if (e.status !== t.status || e.fileId !== t.fileId || e.error !== t.error) { e.status = t.status; e.fileId = t.fileId; e.error = t.error; e.updatedAt = Date.now(); this.changed(); }
    return e;
  }
  exportHistory(peerId, { since = 0, limit = 100 } = {}) {
    if (this.core.state.preferences?.allowHistoryBackfill === false) {
      return { ok: true, disabled: true, alias: this.alias(), messages: [] };
    }
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const safeSince = Math.max(0, Number(since) || 0);
    const messages = this.core.state.messages
      .filter(m => m.direct && m.peerId === peerId && m.status !== 'cancelled' && Number(m.at || 0) > safeSince)
      .sort((a, b) => (a.at || 0) - (b.at || 0))
      .slice(-safeLimit)
      .map(m => ({
        id: m.direction === 'out' ? m.id : (m.remoteId || m.id),
        from: m.direction === 'out' ? 'sender' : 'requester',
        text: m.text,
        kind: m.kind || 'chat',
        alias: m.author || '',
        at: Number(m.at) || 0,
      }));
    return { ok: true, alias: this.alias(), messages };
  }
  importHistory(peer, items = []) {
    if (!peer || !Array.isArray(items) || !items.length) return { imported: 0, total: 0 };
    const conv = this.convOf(peer);
    const existing = this.core.state.messages.filter(m => m.direct && m.peerId === conv);
    let imported = 0;
    for (const item of items.slice(0, 200)) {
      if (!item || typeof item.text !== 'string' || !item.text.trim() || item.text.length > 4000) continue;
      const at = Number(item.at);
      if (!Number.isFinite(at) || at <= 0) continue;
      const direction = item.from === 'requester' ? 'out' : 'in';
      const validId = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(item.id.replaceAll('-', '_')) ? item.id : null;
      const dup = existing.some(m =>
        (validId && (m.id === validId || m.remoteId === validId)) ||
        (m.direction === direction && m.text === item.text && Math.abs((m.at || 0) - at) < 2000)
      );
      if (dup) continue;
      const entry = direction === 'out'
        ? {
            id: validId || randomUUID(),
            peerId: conv,
            channelId: 'personal',
            direct: true,
            direction: 'out',
            text: item.text,
            kind: item.kind === 'sticky' ? 'sticky' : 'chat',
            author: this.alias(),
            at,
            status: 'delivered',
            deliveredAt: at,
          }
        : {
            id: randomUUID(),
            ...(validId ? { remoteId: validId } : {}),
            peerId: conv,
            ...(conv !== peer.id ? { via: peer.id } : {}),
            channelId: 'personal',
            direct: true,
            direction: 'in',
            text: item.text,
            kind: item.kind === 'sticky' ? 'sticky' : 'chat',
            author: clean(item.alias, 101) || peer.chatAlias || peer.name,
            at,
            readAt: at,
            receiptSent: true,
          };
      this.core.state.messages.push(entry);
      existing.push(entry);
      imported++;
    }
    if (imported > 0) {
      this.core.state.messages.sort((a, b) => (a.at || 0) - (b.at || 0));
      this.changed();
    }
    return { imported, total: items.length };
  }
  async requestBackfill(peerId, { since = 0, limit = 100 } = {}) {
    const peer = this.peer(peerId);
    const res = await this.core.remoteChat.paired(peer, '/peer/chat/backfill', {
      identity: this.core.identity,
      method: 'POST',
      body: { since, limit },
    });
    if (res?.disabled) return { imported: 0, disabled: true, via: res.via || 'local' };
    const merged = this.importHistory(peer, Array.isArray(res?.messages) ? res.messages : []);
    return { ...merged, via: res?.via || 'local', alias: res?.alias || peer.chatAlias || peer.name };
  }
  tick() {
    this.normalizeConvs();
    for (const t of this.core.transfers.values()) this.event(t);
    for (const m of this.core.state.messages) {
      if (!m.direct) continue;
      if (m.fan && (Date.now() - (m.at || 0) > 86400000 || Object.values(m.fan).every(Boolean))) { delete m.fan; this.changed(); }
      if (m.direction === 'out' && (m.status === 'pending' || m.fan)) {
        const devices = this.devicesOf(m.peerId).filter(p => this.targets(m, p));
        if (m.status === 'pending' && (!devices.length || !this.agentLive(m))) { m.status = 'cancelled'; this.changed(); }
        else for (const peer of devices) if (this.needs(m, peer) && Date.now() - (this.attempts.get(`${m.id}:${peer.id}`) || 0) > 10000) void this.deliver(m, peer);
      } else if (m.readAt && !m.receiptSent && m.remoteId && Date.now() - (this.attempts.get(`read:${m.via || m.peerId}`) || 0) > 10000) { this.attempts.set(`read:${m.via || m.peerId}`, Date.now()); void this.sendReceipt(m); }
      if (m.kind === 'sticky' && m.stickyState === 'snoozed' && m.snoozedUntil <= Date.now()) { m.stickyState = 'pending'; this.changed(); }
    }
    const now = Date.now();
    for (const d of (this.core.state.pendingDeletes || []).slice()) {
      const peer = this.core.state.peers.find(p => p.id === d.peerId);
      if (!peer || now - (d.at || 0) > 7 * 86400000) {
        this.core.state.pendingDeletes = this.core.state.pendingDeletes.filter(x => !(x.peerId === d.peerId && x.id === d.id));
        this.changed();
      } else if (now - (this.attempts.get(`del:${d.peerId}:${d.id}`) || 0) > 10000) {
        void this.deliverDelete(d, peer);
      }
    }
    for (const d of (this.core.state.pendingDecisionAnswers || []).slice()) {
      const peer = this.core.state.peers.find(p => p.id === d.peerId);
      if (!peer || now - (d.at || 0) > 7 * 86400000) {
        this.core.state.pendingDecisionAnswers = this.core.state.pendingDecisionAnswers.filter(x => !(x.peerId === d.peerId && x.id === d.id));
        this.changed();
      } else if (now - (this.attempts.get(`dec:${d.peerId}:${d.id}`) || 0) > 10000) {
        void this.deliverDecisionAnswer(d, peer);
      }
    }
  }
}
