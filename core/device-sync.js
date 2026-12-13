import { randomUUID } from 'node:crypto';
import { SyncLog, emptySync, gidOf, messageData, reactFp } from './account-sync.js';
import { canonical } from './account-map.js';
import { addressOf } from './remote-crypto.js';
import { cleanRooms } from './rooms.js';

// Group conversations (docs/groups.md §8) mirror like chats: their messages are keyed by the id all copies share.
const GROUP_CONV = /^group:[a-f0-9]{64}$/;
const isGroupMsg = (m) => Boolean(m.groupId) && m.peerId === `group:${m.groupId}`;
const HEX64 = /^[a-f0-9]{64}$/;
const CHANNEL_ID = /^[A-Za-z0-9_-]{1,100}$/;
const RESEND_MS = 10 * 60000; // a device that still lacks a group gets it again at most this often
const WANT_MAX = 200, WANT_ASK = 20;
const LIVE = ['invited', 'joined'];

// Groups mirror by reference only (docs/sync.md §4): id, version, status, blocked. The chain and the keys never enter
// the log (it is plaintext at rest and other devices pass it on); they travel sealed as group.state/group.key.
const groupFp = (g) => `${Number(g.head?.version) || 0}|${String(g.status || '')}|${g.blocked ? 1 : 0}`;
// The channels a device hosts that its other devices mirror: not Privado, not the per-device Vía Messenger.
const hosted = (c) => Boolean(c?.id) && !c.remote && c.id !== 'personal' && !c.systemGeneral && CHANNEL_ID.test(c.id);
// What the other devices of my account learn about a channel this device hosts. Never its public link token, hooks
// (webhook URLs), bridges, members, permissions, recent actions or agents: they ask the host, which checks them.
export function channelDescriptor(host, c) {
  return {
    host, channelId: c.id, name: String(c.name || '').slice(0, 60), description: String(c.description || '').slice(0, 200),
    color: ['teal', 'blue', 'amber', 'rose'].includes(c.color) ? c.color : 'blue', visibility: c.visibility === 'public' ? 'public' : 'private',
    broadcastMode: c.broadcastMode !== false, rooms: cleanRooms(c.rooms), at: Number(c.updatedAt || c.createdAt) || 0,
  };
}
const channelFp = (d) => canonical({ ...d, at: 0 });

// Mirror between the devices of my account (docs/sync.md §4). Local changes are noticed by comparing the state with
// what was already logged (new/removed messages, reactions, reads, contacts), so every code path that edits chats
// is covered without hooks, and the history that existed before sync goes out the first time (bootstrap).
export class DeviceSync {
  constructor(core) {
    this.core = core;
    core.state.sync = { ...emptySync(), ...(core.state.sync || {}) };
    this.peerSeen = new Map(); this.busy = new Set(); this.lastRound = new Map(); this.lastScan = 0;
    this.askReemit = new Set(); // devices whose trimmed log made me skip ahead: they log their state again for me
  }
  get me() { return addressOf(this.core.me.publicKey); }
  get log() { return new SyncLog(this.core.state.sync, this.me); }
  ownDevices() { return this.core.state.peers.filter(p => this.core.chat.isOwn(p)); }
  devOf(peer) { try { return addressOf(peer.publicKey); } catch { return ''; } }
  // The peer that is that device of my account here (an old LAN pairing keeps its own id), else the device id.
  ownerOf(dev) { return this.ownDevices().find((p) => this.devOf(p) === dev)?.id || dev; }
  // Contacts compare by who they are, never by display name (names differ per device and would echo forever).
  contactFp(c) { return c.conv.startsWith('@') ? c.conv : `${c.conv}|${String(c.publicKey || '').replace(/\s+/g, '')}`; }

  scan() {
    const s = this.core.state.sync, log = this.log, chat = this.core.chat;
    // A device that had to skip ahead of my trimmed log asked: log what I hold again, so it still gets it.
    const force = Boolean(this.reemit); this.reemit = false;
    const own = new Set(this.ownDevices().map(p => p.id));
    const present = new Set();
    let n = 0;
    for (const m of this.core.state.messages) {
      if (!m?.peerId || !(m.direct || isGroupMsg(m)) || own.has(m.peerId) || m.kind === 'clipboard') continue;
      const gid = gidOf(m), key = `${m.peerId}|${gid}`;
      present.add(key);
      const k = s.known[key];
      if (!k) { log.append('msg.put', messageData(m.peerId, m)); s.known[key] = { r: reactFp(m), read: m.readAt ? 1 : 0 }; n++; continue; }
      const fp = reactFp(m);
      if (k.r !== fp) { k.r = fp; log.append('msg.react', { conv: m.peerId, gid, reactions: m.reactions || {} }); n++; }
      if (m.direction !== 'out' && m.readAt && !k.read) { k.read = 1; log.append('msg.read', { conv: m.peerId, gid }); n++; }
    }
    for (const key of Object.keys(s.known)) {
      if (present.has(key)) continue;
      const i = key.indexOf('|');
      log.append('msg.del', { conv: key.slice(0, i), gid: key.slice(i + 1) });
      delete s.known[key]; n++;
    }
    const contacts = {};
    for (const p of this.core.state.peers) {
      if (own.has(p.id) || p.anonymous) continue;
      const conv = chat.convOf(p);
      if (contacts[conv]) continue;
      contacts[conv] = conv.startsWith('@')
        ? { conv, nick: conv.slice(1), name: String(p.chatAlias || p.name || conv).split('@')[0].trim().slice(0, 60) }
        : { conv, name: String(p.chatAlias || p.name || 'Contacto').slice(0, 60), publicKey: p.publicKey };
    }
    for (const c of Object.values(contacts)) {
      const fp = this.contactFp(c);
      if (s.contacts[c.conv] !== fp || force) { s.contacts[c.conv] = fp; log.append('contact.put', c); n++; }
    }
    // Only a contact this device actually had can be deleted from here. One learned through sync whose devices are
    // not resolved yet (relay down, lookup throttled) is not a deletion: keep it and retry the lookup.
    s.held ||= {};
    for (const conv of Object.keys(contacts)) s.held[conv] = 1;
    for (const conv of Object.keys(s.contacts)) {
      if (contacts[conv]) continue;
      if (s.held[conv]) { delete s.contacts[conv]; delete s.held[conv]; log.append('contact.del', { conv }); n++; }
      else if (conv.startsWith('@')) void this.core.addPersonFromDirectory?.(conv.slice(1)).catch(() => {});
    }
    n += this.scanGroups(force) + this.scanChannels(force);
    if (n) this.core.save();
    return n;
  }

  // Same rules as contacts: a group that changed (version, status, blocked) is logged as group.ref; only a group this
  // device actually had can be logged as deleted, with the version it was deleted at (its groupGone tombstone).
  scanGroups(force) {
    const s = this.core.state.sync, log = this.log, present = new Set();
    s.groups ||= {}; s.heldGroups ||= {};
    let n = 0;
    for (const g of this.core.state.groups || []) {
      if (!HEX64.test(g?.id || '') || !g.head) continue;
      present.add(g.id); s.heldGroups[g.id] = 1;
      const fp = groupFp(g);
      if (s.groups[g.id] !== fp || force) { s.groups[g.id] = fp; log.append('group.ref', { gid: g.id, version: Number(g.head.version) || 0, status: String(g.status || ''), blocked: Boolean(g.blocked) }); n++; }
      const w = s.groupWant?.[g.id];
      if (w && (g.blocked || !LIVE.includes(g.status) || (g.secrets?.[g.head.epoch] && g.head.version >= w.v))) delete s.groupWant[g.id];
    }
    for (const gid of Object.keys(s.groups)) {
      if (present.has(gid) || !s.heldGroups[gid]) continue;
      const version = Math.max(Number(String(s.groups[gid]).split('|')[0]) || 0, ...(this.core.state.groupGone || []).filter((x) => x.id === gid).map((x) => Number(x.version) || 0));
      log.append('group.del', { gid, version });
      delete s.groups[gid]; delete s.heldGroups[gid]; n++;
    }
    return n;
  }

  // Only the device that hosts a channel logs it (channel.put / channel.del); the others keep a stub that asks the host.
  scanChannels(force) {
    const s = this.core.state.sync, log = this.log, me = this.me, present = new Set();
    s.channels ||= {}; s.heldChannels ||= {};
    let n = 0;
    for (const c of this.core.state.channels || []) {
      if (!hosted(c)) continue;
      const key = `${me}|${c.id}`, d = channelDescriptor(me, c), fp = channelFp(d);
      present.add(key); s.heldChannels[key] = 1;
      if (s.channels[key] !== fp || force) { s.channels[key] = fp; log.append('channel.put', d); n++; }
    }
    for (const key of Object.keys(s.channels)) {
      if (!key.startsWith(`${me}|`) || present.has(key)) continue;
      if (s.heldChannels[key]) { log.append('channel.del', { host: me, channelId: key.slice(me.length + 1) }); n++; }
      delete s.channels[key]; delete s.heldChannels[key];
    }
    return n;
  }

  apply(entry) {
    if (entry.op.startsWith('group.')) return this.applyGroup(entry, entry.data || {});
    if (entry.op.startsWith('channel.')) return this.applyChannel(entry, entry.data || {});
    const s = this.core.state.sync, d = entry.data || {}, msgs = this.core.state.messages;
    const conv = String(d.conv || '');
    if (!conv) return;
    const group = GROUP_CONV.test(conv) ? conv.slice(6) : '';
    const mine = (m) => (group ? m.groupId === group : m.direct) && m.peerId === conv && gidOf(m) === d.gid;
    const find = () => msgs.find(mine);
    switch (entry.op) {
      case 'msg.put': {
        if (typeof d.gid !== 'string' || find()) return;
        const out = d.dir === 'out';
        if (conv.startsWith('group:') && !group) return;
        const m = {
          ...(group ? { id: randomUUID(), remoteId: d.gid, groupId: group, direct: false } : { id: out ? d.gid : randomUUID(), ...(out ? {} : { remoteId: d.gid }), direct: true }),
          peerId: conv, channelId: 'personal',
          direction: out ? 'out' : 'in', text: String(d.text || '').slice(0, 20000), kind: ['decision', 'sticky'].includes(d.kind) ? d.kind : 'chat',
          author: String(d.author || '').slice(0, 120), at: Number(d.at) || entry.at, ...(out ? { status: 'delivered' } : {}),
          ...(d.replyTo && typeof d.replyTo === 'object' ? { replyTo: d.replyTo } : {}), ...(d.readAt ? { readAt: d.readAt, receiptSent: true } : {}), synced: true,
        };
        msgs.push(m);
        msgs.sort((a, b) => (a.at || 0) - (b.at || 0));
        s.known[`${conv}|${d.gid}`] = { r: reactFp(m), read: m.readAt ? 1 : 0 };
        return;
      }
      case 'msg.del': {
        const i = msgs.findIndex(mine);
        if (i >= 0) msgs.splice(i, 1);
        delete s.known[`${conv}|${d.gid}`];
        return;
      }
      case 'msg.react': {
        const m = find(); if (!m) return;
        const r = d.reactions && typeof d.reactions === 'object' ? d.reactions : {};
        if (Object.keys(r).length) m.reactions = { ...r }; else delete m.reactions;
        const k = s.known[`${conv}|${d.gid}`]; if (k) k.r = reactFp(m);
        return;
      }
      case 'msg.read': {
        const m = find(); if (!m || m.readAt) return;
        m.readAt = entry.at; m.receiptSent = true; // the device that read it sends the receipt
        const k = s.known[`${conv}|${d.gid}`]; if (k) k.read = 1;
        return;
      }
      case 'contact.put': {
        s.contacts[conv] = this.contactFp(d);
        if (conv.startsWith('@')) { if (!this.core.chat.devicesOf(conv).length) void this.core.addPersonFromDirectory?.(conv.slice(1)).catch(() => {}); }
        else if (d.publicKey && !this.core.state.peers.some(p => p.id === conv)) {
          this.core.state.peers.push({ id: conv, name: String(d.name || 'Contacto').slice(0, 60), chatAlias: String(d.name || '').slice(0, 60), publicKey: d.publicKey, fingerprint: '', host: '', port: 0, addedAt: Date.now() });
        }
        return;
      }
      case 'contact.del': {
        delete s.contacts[conv]; if (s.held) delete s.held[conv];
        const drop = new Set(this.core.chat.devicesOf(conv).filter(p => !this.core.chat.isOwn(p)).map(p => p.id));
        if (drop.size) this.core.state.peers = this.core.state.peers.filter(p => !drop.has(p.id));
        return;
      }
    }
  }

  // group.ref: a group one of my devices holds. If I do not hold it (its first envelope was lost, or dropped here) or
  // lack its key, I ask that device to send it again (want → resend()). The signed chain is what counts: a ref never
  // moves my copy, and a group.del older than the version I hold loses, like a groupGone tombstone.
  applyGroup(entry, d) {
    const s = this.core.state.sync, gid = String(d.gid || '');
    if (!HEX64.test(gid) || !Number.isSafeInteger(d.version) || d.version < 0) return;
    s.groups ||= {};
    const list = (this.core.state.groups ||= []), g = list.find((x) => x.id === gid);
    if (entry.op === 'group.del') {
      if (g && (Number(g.head?.version) || 0) > d.version) return;
      if (g) list.splice(list.indexOf(g), 1);
      const gone = (this.core.state.groupGone ||= []);
      if (!gone.some((x) => x.id === gid && x.version >= d.version)) { gone.push({ id: gid, version: d.version }); if (gone.length > 200) gone.splice(0, gone.length - 200); }
      delete s.groups[gid]; if (s.heldGroups) delete s.heldGroups[gid]; if (s.groupWant) delete s.groupWant[gid];
      return;
    }
    if (entry.op !== 'group.ref') return;
    const status = String(d.status || ''), blocked = d.blocked === true;
    if (g) {
      const clean = s.groups[gid] === groupFp(g); // nothing of mine waiting to be logged
      if (blocked) g.blocked = true;
      if (status === 'left' && g.status === 'removed' && g.head?.version === d.version) g.status = 'left';
      if (!g.blocked && LIVE.includes(g.status) && !g.secrets?.[g.head?.epoch]) this.want(gid, d.version, entry.dev);
      if (clean) s.groups[gid] = groupFp(g); // what I hold: a different version here is not an echo
      return;
    }
    const gone = (this.core.state.groupGone || []).some((x) => x.id === gid && x.version >= d.version);
    if (!gone && !blocked && LIVE.includes(status)) this.want(gid, d.version, entry.dev);
    s.groups[gid] = `${d.version}|${status}|${blocked ? 1 : 0}`;
  }

  want(gid, version, dev) {
    const w = (this.core.state.sync.groupWant ||= {});
    if (!w[gid] && Object.keys(w).length >= WANT_MAX) return;
    const x = (w[gid] ||= { v: 0, devs: [] });
    x.v = Math.max(x.v, version);
    if (HEX64.test(dev) && !x.devs.includes(dev)) x.devs = [...x.devs, dev].slice(-5);
  }

  // The groups to ask this device for: those it announced. Only while I can take them in (no @nick = no groups).
  wantFrom(peer) {
    const w = this.core.state.sync.groupWant || {}, dev = this.devOf(peer);
    if (!dev || !String(this.core.state.chatIdentity?.handle || '').trim()) return [];
    return Object.keys(w).filter((gid) => w[gid]?.devs?.includes(dev)).slice(0, WANT_ASK);
  }

  // Another device of mine lacks these groups (or their key): forget that syncOwn() sent them to it, so the whole chain
  // and the current key go again, sealed (docs/groups.md §8). At most every RESEND_MS per group and device.
  resend(peer, gids) {
    const dev = this.devOf(peer);
    if (!dev || !Array.isArray(gids)) return 0;
    let n = 0;
    for (const gid of gids.slice(0, WANT_ASK)) {
      const g = typeof gid === 'string' && HEX64.test(gid) ? (this.core.state.groups || []).find((x) => x.id === gid) : null;
      if (!g || g.blocked || !LIVE.includes(g.status)) continue;
      const sent = g.ownSent?.[dev];
      if (sent && Date.now() - sent < RESEND_MS) continue;
      if (sent) delete g.ownSent[dev];
      n++;
    }
    if (n && this.core.groups) { this.core.groups.nextOwnSync = 0; this.core.save(); }
    return n;
  }

  // channel.put / channel.del: only from the device that hosts the channel, about its own channel.
  applyChannel(entry, d) {
    const s = this.core.state.sync, host = String(d.host || ''), channelId = String(d.channelId || '');
    if (!HEX64.test(host) || entry.dev !== host || host === this.me || !CHANNEL_ID.test(channelId)) return;
    // A host I know as someone else's device is not mine: no stub that would ask a contact for a channel.
    if (this.core.state.peers.some((p) => (p.id === host || this.devOf(p) === host) && !this.core.chat.isOwn(p))) return;
    const key = `${host}|${channelId}`, owner = this.ownerOf(host);
    s.channels ||= {};
    if (entry.op === 'channel.del') { this.core.channels?.unmirror(owner, channelId, host); delete s.channels[key]; return; }
    if (entry.op === 'channel.put' && this.core.channels?.mirror(owner, d)) s.channels[key] = channelFp(d);
  }

  // `from`: the device these entries came from. If its log was trimmed and I had to skip ahead (floor), it is asked
  // to log its contacts, groups and channels again: what it logged before the trim would never reach me otherwise.
  ingest(entries, floor, from = null) {
    const seen = { ...this.core.state.sync.seen };
    const fresh = this.log.ingest(entries, floor);
    if (from && fresh.some((e, i) => (!i || fresh[i - 1].dev !== e.dev) && e.seq > (seen[e.dev] || 0) + 1)) this.askReemit.add(from.id);
    for (const e of fresh) { try { this.apply(e); } catch {} }
    if (fresh.length) { this.core.save(); this.core.emit('change'); }
    return fresh.length;
  }

  // Served to my own devices only: take what they pushed, answer with what they lack.
  serve(peer, p) {
    if (!this.core.chat.isOwn(peer)) throw Error('Operación no permitida.');
    if (p?.reemit === true) this.reemit = true; // it skipped ahead of my trimmed log (older messages do not return)
    this.scan();
    this.ingest(p?.entries, p?.floor, peer);
    if (Array.isArray(p?.want)) this.resend(peer, p.want);
    if (p?.have && typeof p.have === 'object') this.peerSeen.set(peer.id, p.have);
    return this.log.since(p?.have || {}, Number(p?.limit) || undefined);
  }

  async roundWith(peer) {
    if (this.busy.has(peer.id)) return;
    this.busy.add(peer.id); this.lastRound.set(peer.id, Date.now());
    try {
      for (let i = 0; i < 50; i++) {
        const out = this.log.since(this.peerSeen.get(peer.id) || {}), push = out.entries, want = i ? [] : this.wantFrom(peer), reemit = this.askReemit.has(peer.id);
        const r = await this.core.remoteChat.request(peer, 'account.sync', { have: { ...this.core.state.sync.seen }, entries: push, ...(out.floor ? { floor: out.floor } : {}), ...(want.length ? { want } : {}), ...(reemit ? { reemit } : {}) });
        if (reemit) this.askReemit.delete(peer.id);
        if (r?.seen) this.peerSeen.set(peer.id, r.seen);
        this.ingest(r?.entries, r?.floor, peer);
        if (!r?.more && !(push.length && this.log.since(this.peerSeen.get(peer.id) || {}).entries.length)) break;
      }
      this.boxedSeen?.delete(peer.id);
    } catch { await this.boxFor(peer).catch(() => {}); } finally { this.busy.delete(peer.id); }
  }

  // My other device is off: leave what it lacks in its relay mailbox (one envelope per round, ~30 KB of log), so it
  // catches up when it connects even if this device is off by then. `boxedSeen` assumes earlier envelopes arrive.
  async boxFor(peer) {
    if (!this.core.mailbox || this.core.remoteChat?.status !== 'online') return;
    this.boxedSeen ||= new Map();
    const base = { ...(this.peerSeen.get(peer.id) || {}) };
    for (const [dev, seq] of Object.entries(this.boxedSeen.get(peer.id) || {})) base[dev] = Math.max(Number(base[dev]) || 0, seq);
    const { entries, floor } = this.log.since(base);
    if (!entries.length) return;
    await this.core.mailbox.deposit(peer, 'account.sync', { have: { ...this.core.state.sync.seen }, entries, ...(floor ? { floor } : {}) });
    for (const e of entries) base[e.dev] = Math.max(Number(base[e.dev]) || 0, e.seq);
    this.boxedSeen.set(peer.id, base);
  }

  tick() {
    if (!this.core.chat || Date.now() - this.lastScan < 2000) return;
    this.lastScan = Date.now();
    const changed = this.scan();
    if (this.core.remoteChat?.status !== 'online') return;
    for (const peer of this.ownDevices()) {
      const reachable = (this.core.remoteChat.routes?.get?.(peer.id)?.at || 0) > Date.now() - 90000;
      const due = Date.now() - (this.lastRound.get(peer.id) || 0) > (changed ? 0 : 30000);
      if (due && (reachable || Date.now() - (this.lastRound.get(peer.id) || 0) > 120000)) void this.roundWith(peer);
    }
  }
}
