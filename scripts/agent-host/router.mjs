// Chat routing for the agent host: a message that reaches the core becomes, after the policy, one whole reply sent
// through the core's own send path (docs/agent-host.md).
//
// - In-process: core.on('incoming') with kind 'message' (a direct message) and kind 'file' (a file offer).
// - One FIFO queue per sending device; a reply is a whole message (no streaming).
// - A reply goes to the device that wrote, and only to it (core/chat.js send with `to`), never to every device bound
//   to a @nick. A reply to the owner goes out only if that device is still the owner's when it is sent.
// - An answer that takes longer than holdMs is preceded by the policy's "hold" text.
// - File offers are cancelled, never received, and answered with the policy's "attachments" text.
// - Strangers leave nothing behind (forget): what they wrote goes at once; the canned reply, their conversation and
//   the peer the core made for their key go once the reply has been handed over (or forgetAfterMs passed).
// - A stranger that only says hello (no message) makes the core keep a peer with no 'incoming' event: once more than
//   maxAnonymous such peers pile up, a sweep runs at once instead of waiting for the next housekeeping.
// - Nothing here logs or prints what anyone wrote: the policy's audit log carries sizes and outcomes only.
// - Subclasses can act on a brain result after the reply is sent (followUp) and name its outcome (outcomeOf).
export const HOLD_MS = 8000;
export const FORGET_AFTER_MS = 20_000;
export const MAX_ANONYMOUS = 20;
const MAX_QUEUED = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Router {
  // brain: { handle({ channel, senderKeyId, text, memory, budgetUsd }) -> { text, cost, failed? }, fold? }
  constructor({ core, policy, brain, memory, holdMs = HOLD_MS, maxQueued = MAX_QUEUED, maxReplyChars = 4000, forgetAfterMs = FORGET_AFTER_MS, maxAnonymous = MAX_ANONYMOUS, now = Date.now }) {
    Object.assign(this, { core, policy, brain, memory, holdMs, maxQueued, maxReplyChars, forgetAfterMs, maxAnonymous, now });
    this.queues = new Map();      // sending device -> { tail: Promise, size }
    this.forgetting = new Map();  // stranger peer id -> the purge waiting for its canned reply to be handed over
    this.listener = (ev) => { void this.incoming(ev); };
    this.sweeping = null;         // the running sweep, if any
    this.sweepAgain = false;      // more peers came while it ran
    this.anonFloor = 0;           // anonymous peers a sweep could not prove strangers (directory unreachable)
    this.onChange = () => { this.bound(); };
  }

  get texts() { return this.policy.texts; }

  attach() { this.core.on('incoming', this.listener); this.core.on('change', this.onChange); return this; }
  detach() { this.core.off?.('incoming', this.listener); this.core.off?.('change', this.onChange); }

  // Peers the core made for unknown keys that are not one of the agent's own devices.
  anonymous() {
    return (this.core.state.peers || []).filter((p) => p?.anonymous === true && !this.core.chat.isOwn?.(p));
  }
  // The count bound: past maxAnonymous (and past what an earlier sweep had to keep), sweep now. One sweep at a time;
  // peers that come while it runs start one more when it ends.
  bound() {
    const n = this.anonymous().length;
    if (n <= Math.max(this.maxAnonymous, this.anonFloor)) return null;
    if (this.sweeping) { this.sweepAgain = true; return this.sweeping; }
    this.sweeping = (async () => {
      do {
        this.sweepAgain = false;
        try { await this.sweep(); } catch {}
      } while (this.sweepAgain && this.anonymous().length > Math.max(this.maxAnonymous, this.anonFloor));
    })().finally(() => { this.sweeping = null; });
    return this.sweeping;
  }

  incoming(ev) {
    if (!ev || typeof ev.id !== 'string') return null;
    if (ev.kind === 'message' && typeof ev.peerId === 'string' && !ev.peerId.startsWith('group:')) {
      const m = this.core.state.messages.find((x) => x.id === ev.id);
      const job = this.enqueue(m?.via || ev.peerId, () => this.message(ev));
      if (!job) this.forget({ ids: [ev.id] });   // not handled, so not kept either
      return job;
    }
    if (ev.kind === 'file') return this.file(ev);
    return null;   // groups, pairings, downloads: not for the agent
  }

  // Jobs of one device run one after the other; different devices do not wait for each other.
  enqueue(key, job) {
    const q = this.queues.get(key) || { tail: Promise.resolve(), size: 0 };
    if (q.size >= this.maxQueued) { this.policy.log({ outcome: 'queue-full' }); return null; }
    q.size++;
    const run = q.tail.then(job).catch(() => {}).finally(() => {
      q.size--;
      if (!q.size && this.queues.get(key) === q) this.queues.delete(key);
    });
    q.tail = run;
    this.queues.set(key, q);
    return run;
  }
  async idle() {
    for (;;) {
      const all = [...[...this.queues.values()].map((q) => q.tail), ...this.forgetting.values(), ...(this.sweeping ? [this.sweeping] : [])];
      if (!all.length) return;
      await Promise.all(all);
    }
  }

  // A reply to one device: `to` is { conv, peerId, key }. Checked right before it goes out: the kill switch and, for
  // the owner, that this device is still in the owner's map. -> { m, chars } or null when nothing was sent.
  async post(to, text, { owner = true } = {}) {
    if (this.policy.stopped()) return null;
    const t = this.policy.scrub(text).trim().slice(0, this.maxReplyChars);
    if (!t) return null;
    if (owner && !(await this.policy.isOwner(to.key))) return null;
    if (this.policy.stopped()) return null;
    try { return { m: this.core.chat.send(to.conv, t, 'chat', undefined, { to: [to.peerId] }), chars: t.length }; } catch { return null; }
  }
  // A reply to the owner's device; -> the characters sent (0 when nothing was).
  async send(to, text) { return (await this.post(to, text))?.chars || 0; }

  sender(m) { return this.core.state.peers.find((p) => p.id === (m.via || m.peerId)) || null; }
  target(conv, peer) { return { conv, peerId: peer.id, key: peer.publicKey }; }

  outcomeOf(r) { return r?.failed || !r?.text ? 'brain-failed' : 'answer'; }
  followUp() { return null; }

  async message(ev) {
    const t0 = this.now();
    const m = this.core.state.messages.find((x) => x.id === ev.id);
    if (!m || !m.direct || m.direction !== 'in' || m.groupId) return;
    const peer = this.sender(m);
    if (!peer?.publicKey) { this.forget({ ids: [m.id] }); return; }   // its sender is gone: a stranger already forgotten
    const to = this.target(ev.peerId, peer), text = String(m.text || '');
    const d = await this.policy.decide({ deviceKey: peer.publicKey, text });
    const log = (extra) => this.policy.log({ senderKeyId: d.senderKeyId, inChars: text.length, ms: this.now() - t0, ...extra });
    if (!d.owner) return this.stranger(d, to, peer, [m.id], log);
    if (d.action === 'silence') return log({ outcome: d.outcome });
    try { this.core.chat.read?.(m.id); } catch {}
    if (d.action === 'reply') return log({ outcome: d.outcome, outChars: await this.send(to, d.text) });

    // The brain: one whole answer; the hold text first if it is slow.
    let held = Promise.resolve(0);
    const hold = setTimeout(() => { held = this.send(to, this.texts.hold); }, this.holdMs);
    let r;
    try { r = await this.brain.handle({ channel: 'chat', senderKeyId: d.senderKeyId, text, memory: this.memory, budgetUsd: d.budgetLeft }); }
    catch { r = { text: '', cost: 0, failed: true }; }
    finally { clearTimeout(hold); }
    const cost = Number(r?.cost) || 0;
    this.policy.addCost(cost);
    const answer = r?.text && !r.failed ? r.text : this.texts.failed;
    const outChars = (await held) + (await this.send(to, answer));
    try {
      this.memory.append({ channel: 'chat', who: 'owner', text });
      if (r?.text && !r.failed) this.memory.append({ channel: 'chat', who: 'assistant', text: this.policy.scrub(r.text) });
    } catch {}
    log({ outcome: this.outcomeOf(r), outChars, costUsd: cost });
    this.followUp(to, r, d);
    void this.maintain();
  }

  // A file offer: cancelled (the host's core never auto-accepts one), with one short reply under the same policy.
  file(ev) {
    const t = this.core.transfers?.get?.(ev.id);
    if (!t || t.direction !== 'in') return null;
    try { this.core.cancelTransfer(t.id); } catch {}
    const peer = this.core.state.peers.find((p) => p.id === t.peerId);
    if (!peer?.publicKey) return null;
    const to = this.target(this.core.chat.convOf?.(peer) || peer.id, peer);
    const job = this.enqueue(peer.id, async () => {
      const d = await this.policy.decide({ deviceKey: peer.publicKey, attachment: true });
      const log = (extra) => this.policy.log({ senderKeyId: d.senderKeyId, ...extra });
      if (!d.owner) return this.stranger(d, to, peer, [t.id], log);
      log({ outcome: d.outcome, outChars: d.action === 'reply' ? await this.send(to, d.text) : 0 });
    });
    if (!job) this.forget({ ids: [t.id] });
    return job;
  }

  // Not the owner: at most the canned reply, to that device only, and then nothing of it is kept. What it wrote goes
  // at once. The device itself (with its conversation and the canned reply) goes only when the directory proved it is
  // not the owner's: with the directory unreachable it may be the owner's, so it stays. With STOP on (not looked up
  // yet), the owner's messages stay as they are.
  async stranger(d, to, peer, ids, log) {
    const sent = d.action === 'reply' ? await this.post(to, d.text, { owner: false }) : null;
    log({ outcome: d.outcome, outChars: sent?.chars || 0 });
    const status = d.status || (await this.policy.ownerStatus(peer.publicKey));
    if (status === 'owner') return;
    this.forget({ ids });
    const replyId = sent?.m?.id;
    if (status !== 'stranger') { if (replyId) this.later(null, sent, replyId); return; }
    this.later(peer, sent, replyId);
  }

  // The purge of a stranger device after its canned reply has been handed over. One per device: messages that come
  // meanwhile are forgotten at once and the pending purge takes the device with it.
  later(peer, sent, replyId) {
    const key = peer?.id || `reply:${replyId}`;
    if (this.forgetting.has(key)) return;
    const job = (async () => {
      if (sent?.m) await this.handedOver(sent.m, peer?.id || sent.m.to?.[0]);
      this.forget({ peer, ids: replyId ? [replyId] : [] });
    })().catch(() => {}).finally(() => { if (this.forgetting.get(key) === job) this.forgetting.delete(key); });
    this.forgetting.set(key, job);
  }
  async handedOver(m, peerId) {
    const end = Date.now() + this.forgetAfterMs;
    while (m.status === 'pending' && !m.boxed?.[peerId] && Date.now() < end) await sleep(100);
  }

  // Removes from the core's state: these messages and file offers (by id) and, for a stranger's peer, its
  // conversation when it is that device's alone (not a @nick shared with other devices) and the peer the core made
  // for its unknown key (anonymous), unless it is a device of the agent's own account. What that device wrote into a
  // shared conversation (m.via, e.g. a @nick before the router attached) goes with it. Copies the core keeps in its
  // own bounded logs (open events, the account sync log) lose the text.
  forget({ peer = null, ids = [] } = {}) {
    const core = this.core, st = core.state, chat = core.chat;
    const drop = new Set(ids.filter((id) => typeof id === 'string'));
    const own = Boolean(peer && chat.isOwn?.(peer));
    const conv = peer ? (chat.convOf?.(peer) || peer.id) : '';
    const alone = Boolean(peer && !own && conv === peer.id);
    const mine = Boolean(peer && !own && peer.id);
    const gone = (m) => drop.has(m?.id) || (alone && m?.peerId === conv) || (mine && m?.via === peer.id);
    const removed = (st.messages || []).filter(gone);
    for (const m of removed) drop.add(m.id);
    let dirty = removed.length > 0;
    if (dirty) st.messages = st.messages.filter((m) => !gone(m));
    for (const id of drop) {
      if (core.transfers?.has?.(id)) { core.controllers?.get?.(id)?.abort?.(); core.controllers?.delete?.(id); core.transfers.delete(id); dirty = true; }
    }
    if (Array.isArray(st.chatEvents) && st.chatEvents.some((e) => drop.has(e?.id))) { st.chatEvents = st.chatEvents.filter((e) => !drop.has(e?.id)); dirty = true; }
    if (peer && !own && peer.anonymous === true && st.peers.includes(peer)) {
      // In place: the core keeps references to these arrays (core/remote.js pqPins holds st.pqPeers), so a new
      // array would stop later changes from being saved.
      for (let i = st.peers.length - 1; i >= 0; i--) if (st.peers[i] === peer) st.peers.splice(i, 1);
      if (st.chatPreferences) { delete st.chatPreferences[peer.id]; if (alone) delete st.chatPreferences[conv]; }
      if (Array.isArray(st.pqPeers)) for (let i = st.pqPeers.length - 1; i >= 0; i--) if (st.pqPeers[i] === peer.id) st.pqPeers.splice(i, 1);
      core.presence?.delete?.(peer.id);
      core.remoteChat?.routes?.delete?.(peer.id);
      core.remoteChat?.crypto?.sessions?.delete?.(peer.id);
      for (const k of [...(chat.attempts?.keys?.() || [])]) if (k.endsWith(`:${peer.id}`)) chat.attempts.delete(k);
      dirty = true;
    }
    if (!dirty) return false;
    this.scrubCopies(removed);
    try { core.save?.(); core.emit?.('change'); } catch {}
    return true;
  }

  // The core's open-event log (coordination.json) keeps the first characters of each message it received, and the
  // account sync log keeps messages for the account's other devices: a forgotten message's text leaves both.
  scrubCopies(messages) {
    if (!messages.length) return;
    const ids = new Set(messages.map((m) => m.id));
    const co = this.core.coordination;
    try { if (co?.data?.events?.some((e) => ids.has(e.messageId))) co.commit((d) => { d.events = d.events.filter((e) => !ids.has(e.messageId)); }); } catch {}
    const log = this.core.state.sync?.log;
    if (!Array.isArray(log)) return;
    const keys = new Set(messages.map((m) => `${m.peerId}|${m.direction === 'out' ? m.id : (m.remoteId || m.id)}`));
    for (const e of log) if (e?.op === 'msg.put' && keys.has(`${e.data?.conv}|${e.data?.gid}`)) e.data.text = '';
  }

  // Strangers an earlier run left behind (or that wrote while the host was down): every peer the core made for an
  // unknown key that the directory now proves is not the owner's goes, with its conversation and what it wrote into
  // a shared one. With the directory unreachable nobody can be proven a stranger, so the sweep stops there.
  async sweep() {
    let n = 0, unknown = false;
    const busy = (peer) => peer?.anonymous !== true || !peer.publicKey || this.queues.has(peer.id) || this.forgetting.has(peer.id) || this.core.chat.isOwn?.(peer);
    for (const peer of [...this.core.state.peers]) {
      if (busy(peer)) continue;
      const status = await this.policy.ownerStatus(peer.publicKey);
      if (status === 'unknown') { unknown = true; break; }
      // Checked again after the lookup: a message of that device may have been queued meanwhile, and the router
      // handles it (and forgets the device after its reply) itself.
      if (status === 'stranger' && this.core.state.peers.includes(peer) && !busy(peer) && this.forget({ peer })) n++;
    }
    this.anonFloor = unknown ? this.anonymous().length : 0;
    return n;
  }

  // Folds old turns into notes.md now and then; its cost counts against the day's budget.
  async maintain() {
    if (!this.brain.fold || this.policy.overBudget()) return;
    try {
      const r = await this.memory.maintain({ fold: (input) => this.brain.fold({ ...input, maxUsd: Math.min(0.5, this.policy.budgetLeft()) }) });
      this.policy.addCost(r?.cost);
      if (r?.folded) this.policy.log({ outcome: 'memory-fold', costUsd: r.cost });
    } catch {}
  }
}
