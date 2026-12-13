// Groups (docs/groups.md): people-based groups that live without their creator. The membership is a signed hash chain
// (core/group-state.js); every device of every member gets what it needs sealed through the relay mailbox, and the
// relay keeps the last encrypted versions of each epoch in its own slot. Each receiver enforces membership and roles.
import crypto from 'node:crypto';
import { canonical, cleanNick, deviceIn, keyId, spkiB64, verifyDeviceMap } from './account-map.js';
import * as G from './group-state.js';
import { fail } from './http-utils.js';

const PAGE_BYTES = 40000;          // a group.state page fits in one envelope (≤ 56 000 B sealed)
const MAP_TTL_MS = 10 * 60000;     // refresh a member's device map at most every 10 minutes [F8]
const GRACE_MS = 7 * 86400000;     // a message may cite a version replaced up to 7 days ago (my receipt time) [F7][F-2]
const SEEN_MAX = 5000;             // message ids kept per group [F-7]
const CTR_WINDOW = 1000;           // a device's counter may arrive out of order, but not this far behind
const RELAY_SYNC_MS = 5 * 60000;
const MAX_TEXT = 4000;
const MAX_GROUPS = 200;

const pemOf = (spki) => `-----BEGIN PUBLIC KEY-----\n${spkiB64(spki).replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----\n`;
const cleanName = (v) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);
const convOf = (gid) => `group:${gid}`;
// Relay answers that mean the version was not stored (anything else, like no answer, might have been).
const NOT_STORED = new Set(['conflict', 'auth', 'rate', 'size', 'offline', 'quota']);

export class Groups {
  constructor(core) {
    this.core = core;
    this.maps = new Map();     // nick -> { at, accountId, map }
    this.latest = new Map(Object.entries(core.state.groupMaps || {})); // accountId -> newest verified inner map [F-1]
    this.inbox = new Map();    // group id -> { at, items: Map(version -> signed) } for invitations still arriving
    this.held = new Map();     // group id -> [ { src, body, at } ] messages waiting for a newer state
    this.earlyKeys = new Map(); // group id -> [ { src, body, at } ] keys that arrived before the invitation
    this.nextRelaySync = 0;
    this.rekeying = new Set();
  }

  get list() { return (this.core.state.groups ||= []); }
  find(id) { return this.list.find((g) => g.id === id) || null; }
  need(id) { const g = this.find(String(id || '').replace(/^group:/, '')); if (!g) fail('Ese grupo no existe.', 404); return g; }
  latestMapOf = (a) => this.latest.get(a) || null;
  changed() { this.core.save(); this.core.emit('change'); }

  // ---- who I am -------------------------------------------------------------------------------------------------
  async me() {
    const nick = cleanNick(this.core.state.chatIdentity?.handle);
    if (!nick) fail('Elegí tu @apodo antes de usar grupos.');
    const signed = await this.core.accountMap(nick);
    const account = await keyId(signed.map.account);
    this.noteMap(account, signed.map);
    return { nick, account, signed, key: spkiB64(this.core.me.publicKey) };
  }

  sign(state, me) {
    const sig = crypto.sign(null, Buffer.from(G.stateMessage(state)), this.core.identity.private.signingKey).toString('base64');
    return { state, by: { key: me.key, map: me.signed }, sig };
  }

  // ---- device maps ----------------------------------------------------------------------------------------------
  // The newest map seen per account is kept across restarts, so an older map served later cannot bring back a
  // device that was removed [Fable M3].
  noteMap(accountId, map) {
    const cur = this.latest.get(accountId);
    if (cur && map.version <= cur.version) return;
    this.latest.set(accountId, map);
    const floor = (this.core.state.groupMaps ||= {});
    floor[accountId] = map;
    const keys = Object.keys(floor);
    if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete floor[k];
  }

  async fetchDirectory(nick) {
    const cfg = this.core.remoteChat?.settings?.();
    try {
      const res = await fetch(`${String(cfg?.endpoint || '').replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`, { headers: { authorization: `Bearer ${cfg?.accessKey}` }, signal: AbortSignal.timeout(8000) });
      const user = res.ok ? (await res.json().catch(() => ({})))?.user : null;
      if (!user?.signed) return null;
      const accountId = await keyId(user.signed.map?.account);
      const check = await verifyDeviceMap(user.signed, { nick, minVersion: this.latest.get(accountId)?.version || 0 });
      if (!check.ok) return null;
      this.noteMap(accountId, check.map);
      return { accountId, map: check.map };
    } catch { return null; }
  }

  // My own newest map: this device's copy may be behind one that another of my devices published (a device removed
  // from there must not get groups or keys from here) [Fable M4].
  async ownMap(me, { fresh = false } = {}) {
    if (fresh) await this.fetchDirectory(me.nick);
    const l = this.latest.get(me.account);
    return l && l.version > me.signed.map.version ? l : me.signed.map;
  }

  // The verified device map of @nick, or null. The account must be the one the group pinned [F-5].
  async mapOf(nick, { fresh = false } = {}) {
    nick = cleanNick(nick);
    if (!nick) return null;
    if (nick === cleanNick(this.core.state.chatIdentity?.handle) && this.core.state.account?.signed) {
      const m = this.core.state.account.signed.map;
      const accountId = await keyId(m.account);
      this.noteMap(accountId, m);
      return { accountId, map: this.latest.get(accountId) || m };
    }
    const hit = this.maps.get(nick);
    if (hit && !fresh && Date.now() - hit.at < MAP_TTL_MS) return hit.accountId ? hit : null;
    const r = await this.fetchDirectory(nick);
    const out = r ? { at: Date.now(), ...r } : { at: Date.now(), accountId: '', map: null };
    this.maps.set(nick, out);
    return r ? out : null;
  }

  // Devices of a member as mailbox targets, excluding this device. Empty if the directory does not confirm the account.
  async devicesOf(member, opts) {
    const r = await this.mapOf(member.nick, opts);
    if (!r || r.accountId !== member.account) return [];
    const mine = spkiB64(this.core.me.publicKey);
    return r.map.devices.filter((d) => d.alg === 'ed25519' && spkiB64(d.key) !== mine).map((d) => ({ id: d.id, name: d.name, publicKey: pemOf(d.key) }));
  }

  // Which member account sealed this envelope (its device is in that member's verified map), or ''.
  async accountOfDevice(g, pk, members = g.head.members) {
    const key = spkiB64(pk);
    for (const m of members) {
      for (const fresh of [false, true]) {
        const r = await this.mapOf(m.nick, { fresh });
        if (r && r.accountId === m.account && deviceIn(r.map, key)) return m.account;
        if (!r || r.accountId !== m.account) break;
      }
    }
    return '';
  }

  // ---- sending --------------------------------------------------------------------------------------------------
  async deposit(targets, op, body) {
    const out = { ok: 0, failed: 0 };
    await Promise.all(targets.map(async (peer) => {
      try { await this.core.mailbox.deposit(peer, op, body); out.ok++; } catch { out.failed++; }
    }));
    return out;
  }

  async targetsFor(members) {
    const seen = new Set(), out = [];
    for (const m of members) for (const d of await this.devicesOf(m)) if (!seen.has(d.id)) { seen.add(d.id); out.push(d); }
    return out;
  }

  pages(chain) {
    const out = [];
    let cur = [], size = 0;
    for (const s of chain) {
      const n = canonical(s).length;
      if (cur.length && size + n > PAGE_BYTES) { out.push(cur); cur = []; size = 0; }
      cur.push(s); size += n;
    }
    if (cur.length) out.push(cur);
    return out;
  }

  async sendChain(g, chain, targets) {
    const pages = this.pages(chain);
    let failed = 0;
    for (const [i, page] of pages.entries()) failed += (await this.deposit(targets, 'group.state', { group: g.id, chain: page, more: i < pages.length - 1 })).failed;
    return failed === 0;
  }

  async sendKey(g, epoch, targets) {
    const secret = g.secrets[epoch];
    return secret ? (await this.deposit(targets, 'group.key', { group: g.id, epoch, secret })).failed === 0 : false;
  }

  // My other devices [F13]: each gets the whole chain and the current key of every group once, so a device linked
  // after a group was made knows it too (later versions reach it with everyone's). The conversation itself travels
  // through the account sync (core/device-sync.js).
  async syncOwn() {
    const groups = this.list.filter((g) => !g.blocked && (g.status === 'invited' || g.status === 'joined'));
    if (!groups.length) return 0;
    const me = await this.me();
    const devices = (await this.ownMap(me, { fresh: true })).devices.filter((d) => d.alg === 'ed25519' && spkiB64(d.key) !== me.key);
    let n = 0;
    for (const g of groups) {
      g.ownSent ||= {};
      for (const d of devices) {
        if (g.ownSent[d.id]) continue;
        const to = [{ id: d.id, name: d.name, publicKey: pemOf(d.key) }];
        if ((await this.sendChain(g, g.chain, to)) && (await this.sendKey(g, g.head.epoch, to))) { g.ownSent[d.id] = Date.now(); n++; }
      }
    }
    if (n) this.core.save();
    return n;
  }

  // ---- relay slot -----------------------------------------------------------------------------------------------
  async putRelay(g, signed, secret = g.secrets[signed.state.epoch], epoch = signed.state.epoch) {
    if (!secret || this.core.remoteChat?.status !== 'online') return { ok: false, reason: 'offline' };
    try {
      const k = await G.epochKeys(secret, g.id, epoch);
      const blob = await G.sealBlob(signed, k.stateKey, k.slot, signed.state.version);
      const sig = await G.signWithSeed(k.writeSeed, await G.putMessage(k.slot, signed.state.version, blob, k.writeKey));
      return await this.core.remoteChat.groupCall({ type: 'group.put', slot: k.slot, version: signed.state.version, blob, writeKey: k.writeKey, sig });
    } catch (err) { return { ok: false, reason: err.message }; }
  }

  // A version is committed only once the relay stored it in the slot of the key it was built on: that slot's
  // compare-and-swap is the single point where two members' changes are ordered. A version that moves to a new key
  // goes first to the old slot (it reveals nothing: the people removed are sent that state anyway) and then opens
  // the new slot. `skipOld` only when the old slot is jammed by someone holding the old key [Fable H1/H2/M1].
  async putStep(g, signed, newSecret, { skipOld = false } = {}) {
    const st = signed.state;
    if (st.epoch === g.head.epoch) return this.putRelay(g, signed);
    if (!skipOld) {
      const old = await this.putRelay(g, signed, g.secrets[g.head.epoch], g.head.epoch);
      if (!old.ok) return old;
    }
    const fresh = await this.putRelay(g, signed, newSecret, st.epoch);
    return skipOld ? fresh : { ok: true, head: st.version };
  }

  // The relay can fall behind my chain (a member changed the group before holding the key, or was offline): fill in
  // the versions of my head's key that it lacks, oldest first. The relay still checks every put.
  async fillRelay(g, relayHead) {
    const epoch = g.head.epoch;
    const mine = g.chain.filter((s) => s.state.epoch === epoch && s.state.version > relayHead).sort((a, b) => a.state.version - b.state.version);
    if (!mine.length || (relayHead && mine[0].state.version !== relayHead + 1)) return false;
    for (const s of mine) { const r = await this.putRelay(g, s); if (!r.ok) return false; }
    return true;
  }

  // Reads what the relay has after my head, for my head's epoch and the next one if I hold its secret. Returns
  // { jammed } when the version right after my head is there but does not verify (someone with the key wrote junk).
  async pullRelay(g) {
    let jammed = false;
    for (const epoch of [g.head.epoch, g.head.epoch + 1]) {
      const secret = g.secrets[epoch];
      if (!secret) continue;
      try {
        const k = await G.epochKeys(secret, g.id, epoch);
        const r = await this.core.remoteChat.groupCall({ type: 'group.get', slot: k.slot, from: g.head.version });
        const chain = [];
        for (const it of r.items || []) { try { chain.push(await G.openBlob(it.blob, k.stateKey, k.slot, it.version)); } catch {} }
        const before = g.head.version;
        if (chain.length) await this.applyChain(g, chain, null);
        if (epoch === g.head.epoch && (r.head || 0) < g.head.version) await this.fillRelay(g, r.head || 0);
        if (g.head.version === before && (r.head || 0) > before) {
          const items = r.items || [];
          if (items.some((it) => it.version === before + 1) && epoch === g.head.epoch) jammed = true;
          void this.askMembers(g); // also when jammed: the version past the junk reaches me from a member [Fable N4] // the relay keeps only the last versions: ask the people instead
        }
      } catch {}
    }
    return { jammed };
  }

  // group.fetch to a few joined members (owner and admins first).
  async askMembers(g) {
    if (Date.now() - (g.askedAt || 0) < 60000) return;
    g.askedAt = Date.now();
    const me = await this.me().catch(() => null);
    const rank = { owner: 0, admin: 1, writer: 2, reader: 3 };
    const who = g.head.members.filter((m) => m.status === 'joined' && m.account !== me?.account).sort((a, b) => rank[a.role] - rank[b.role]).slice(0, 3);
    await this.deposit(await this.targetsFor(who), 'group.fetch', { group: g.id, from: g.head.version });
  }

  // ---- local state ----------------------------------------------------------------------------------------------
  // Applies verified steps on top of my head; returns how many were new. Never moves back or sideways [F3][F5].
  async applyChain(g, chain, src) {
    const items = chain.filter((s) => Number.isSafeInteger(s?.state?.version) && s.state.version > g.head.version).sort((a, b) => a.state.version - b.state.version);
    if (!items.length) return 0;
    if (items[0].state.version !== g.head.version + 1) {
      if (src) void this.deposit(src.targets || [], 'group.fetch', { group: g.id, from: g.head.version });
      return 0;
    }
    const r = await G.verifyChain(items, { from: g.head, latestMapOf: this.latestMapOf });
    if (!r.ok) return 0;
    const me = await this.me().catch(() => null);
    for (const st of r.steps) {
      g.chain.push(items[r.steps.indexOf(st)]);
      g.replacedAt[g.head.version] = Date.now();
      g.head = st.state; g.hash = st.hash;
    }
    const mine = me && g.head.members.find((m) => m.account === me.account);
    g.status = !mine ? 'removed' : mine.status === 'invited' ? 'invited' : 'joined';
    for (const [epoch, list] of Object.entries(g.pendingSecrets || {})) for (const secret of [].concat(list)) if (!g.secrets[epoch]) await this.takeSecret(g, Number(epoch), secret);
    this.changed();
    this.maybeRekey(g, me);
    void this.retryHeld(g);
    return r.steps.length;
  }

  async takeSecret(g, epoch, secret) {
    const st = g.chain.map((s) => s.state).find((s) => s.epoch === epoch);
    if (!st) {
      // A key for a version I do not have yet: keep a few candidates per key, for the next few keys only.
      const p = (g.pendingSecrets ||= {});
      if (epoch <= g.head.epoch || epoch > g.head.epoch + 3 || (!p[epoch] && Object.keys(p).length >= 3)) return false;
      const list = (p[epoch] = [].concat(p[epoch] || []));
      if (list.length < 3 && !list.includes(secret)) list.push(secret);
      return false;
    }
    try {
      const k = await G.epochKeys(secret, g.id, epoch);
      if (k.writeKey !== st.writeKey) return false;
      g.secrets[epoch] = secret;
      if (g.pendingSecrets) delete g.pendingSecrets[epoch];
      return true;
    } catch { return false; }
  }

  // After a leave, the first owner/admin that sees it moves the group to a new epoch [F-4].
  maybeRekey(g, me) {
    if (!me || !g.head.rekey || this.rekeying.has(g.id)) return;
    const mine = g.head.members.find((m) => m.account === me.account);
    if (!mine || mine.status !== 'joined' || !['owner', 'admin'].includes(mine.role)) return;
    this.rekeying.add(g.id);
    setTimeout(() => { this.edit(g.id, {}, { rekey: true, auto: true }).catch(() => {}).finally(() => this.rekeying.delete(g.id)); }, 300 + Math.floor(Math.random() * 1500)).unref?.();
  }

  // ---- changes I sign -------------------------------------------------------------------------------------------
  // build(head, ctx) → the next state; a build that moves to a new key puts its secret in ctx.secret. The change
  // counts only when the relay stored it [Fable H1]. If another member got the next version first, the relay says
  // 'conflict': I pull what it has and rebuild on top (twice more at most) [F3]. If the next version on the relay is
  // junk written by someone holding the key, an owner or admin moves the group to a new key past it [Fable M1].
  async commit(g, build, me, { fullTo = [], keyTo = null, skipOld = false } = {}) {
    let next, signed, r, ctx, head, moved = 0;
    for (let attempt = 0; ; attempt++) {
      // A newer version may arrive by mailbox (or a relay pull) while I build and put: build, verify and put on this
      // one head, and if it moved before the put, build again on the new one.
      head = g.head;
      const base = head.version;
      ctx = {};
      next = await build(head, ctx);
      if (g.head !== head) { if (++moved > 3) fail('Otra persona cambió el grupo recién. Probá de nuevo.', 409); attempt--; continue; }
      signed = this.sign(next, me);
      r = await G.verifyStep(head, signed, { latestMapOf: this.latestMapOf });
      if (!r.ok) fail(r.error);
      // A new key is saved as a candidate before the first put: if the app dies between the two puts, the version
      // in the old slot still finds its key here after a restart [Fable N1].
      if (ctx.secret) {
        const p = (g.pendingSecrets ||= {});
        p[next.epoch] = [...[].concat(p[next.epoch] || []).filter((x) => x !== ctx.secret), ctx.secret].slice(-3);
        this.core.save();
      }
      const put = await this.putStep(g, signed, ctx.secret, { skipOld });
      if (put.ok) break;
      // Drop the candidate only when the relay surely did not store the version. A reply that never came (timeout,
      // dropped connection) may hide a stored version: keep the key for it [Fable N1].
      if (ctx.secret && g.pendingSecrets && NOT_STORED.has(put.reason)) {
        const left = [].concat(g.pendingSecrets[next.epoch] || []).filter((x) => x !== ctx.secret);
        if (left.length) g.pendingSecrets[next.epoch] = left; else delete g.pendingSecrets[next.epoch];
        this.core.save();
      }
      if (put.reason !== 'conflict') {
        if (!g.secrets[g.head.epoch]) { void this.askMembers(g); fail('Todavía no llegó la clave del grupo. Probá de nuevo en un momento.', 503); }
        fail(put.reason === 'offline' ? 'Sin conexión con el servidor de Vía. Probá de nuevo en un momento.' : 'El servidor de Vía no aceptó el cambio. Probá de nuevo en un momento.', 503);
      }
      // Behind me (its versions expired): complete the relay and put again on the same head.
      if (Number.isSafeInteger(put.head) && put.head < g.head.version && next.epoch === g.head.epoch && await this.fillRelay(g, put.head)) {
        const again = await this.putStep(g, signed, ctx.secret);
        if (again.ok) break;
      }
      const { jammed } = await this.pullRelay(g);
      if (g.head.version === base && jammed && attempt < 2) {
        const mine = g.head.members.find((m) => m.account === me.account);
        if (!mine || mine.status !== 'joined' || !['owner', 'admin'].includes(mine.role)) fail('El grupo está trabado: pedile a quien lo administra que cambie la clave del grupo.', 409);
        if (next.epoch > g.head.epoch) { skipOld = true; continue; } // my change already moves to a new key
        await this.edit(g.id, {}, { rekey: true, skipOld: true });   // first move past the junk, then redo mine
        continue;
      }
      if (attempt >= 2 || g.head.version === base) fail('Otra persona cambió el grupo recién. Probá de nuevo.', 409);
    }
    // The relay stored my version, so it is the one at that number. A pull that ran meanwhile may already have applied
    // mine (read back from the relay): do not add it twice. But a member can also mail me a validly signed version at
    // the same number that never reached the relay, while my put was in flight: that one is a fork, so it and anything
    // built on it go, and mine takes its place. Compared synchronously (the hash preimage), so nothing moves meanwhile.
    const prevMembers = head.members, prevEpoch = head.epoch;
    const at = g.chain.find((s) => s.state.version === next.version);
    if (!(at && G.stateMessage(at.state) === G.stateMessage(next))) {
      if (g.head.version >= next.version) {
        g.chain = g.chain.filter((s) => s.state.version < next.version);
        for (const v of Object.keys(g.replacedAt)) if (Number(v) >= next.version) delete g.replacedAt[v];
        // Keys taken for versions of the fork that moved past my epoch belong to the fork: drop them.
        for (const e of Object.keys(g.secrets)) if (Number(e) > next.epoch) delete g.secrets[e];
      }
      g.chain.push(signed); g.replacedAt[head.version] = Date.now(); g.head = next; g.hash = r.hash;
    }
    // Only now, with my version surely the one applied, its key is the key of that epoch.
    if (ctx.secret) { g.secrets[next.epoch] = ctx.secret; if (g.pendingSecrets) delete g.pendingSecrets[next.epoch]; }
    const mine = g.head.members.find((m) => m.account === me.account);
    g.status = !mine ? 'removed' : mine.status;
    this.changed();
    // Everybody who was or is a member hears about the change (so a removed member learns it), plus my other devices.
    const everyone = [...new Map([...prevMembers, ...next.members, { account: me.account, nick: me.nick }].map((m) => [m.account, m])).values()];
    const targets = await this.targetsFor(everyone.filter((m) => !fullTo.includes(m.account)));
    await this.sendChain(g, [signed], targets);
    if (fullTo.length) await this.sendChain(g, g.chain, await this.targetsFor(next.members.filter((m) => fullTo.includes(m.account))));
    const keyPeople = typeof keyTo === 'function' ? keyTo(next, prevEpoch) : keyTo;
    if (keyPeople?.length) await this.sendKey(g, next.epoch, await this.targetsFor(keyPeople));
    return this.summary(g);
  }

  async create({ name, members = [] } = {}) {
    const me = await this.me();
    if (this.list.length >= MAX_GROUPS) fail('Llegaste al máximo de grupos.');
    name = cleanName(name);
    if (!name) fail('El grupo necesita un nombre.');
    const people = await this.resolvePeople(members, me);
    const secret = G.newSecret();
    const state = await G.genesis({ owner: me.account, nick: me.nick, name, secret, members: people.map((p) => ({ account: p.account, nick: p.nick, role: p.role || 'writer' })) });
    const signed = this.sign(state, me);
    const r = await G.verifyStep(null, signed, { latestMapOf: this.latestMapOf });
    if (!r.ok) fail(r.error);
    const g = { id: state.group, chain: [signed], head: state, hash: r.hash, secrets: { 1: secret }, pendingSecrets: {}, status: 'joined', ctr: 0, seen: {}, replacedAt: {}, createdAt: Date.now() };
    const put = await this.putRelay(g, signed);
    if (!put.ok) fail('Sin conexión con el servidor de Vía: no pude crear el grupo. Probá de nuevo en un momento.', 503);
    this.list.push(g); this.changed();
    const targets = await this.targetsFor([...state.members]);
    await this.sendChain(g, g.chain, targets);
    await this.sendKey(g, 1, targets);
    return this.summary(g);
  }

  // Nicks → verified accounts. Only people whose directory map verifies can be added.
  async resolvePeople(list, me) {
    const out = [];
    for (const raw of (Array.isArray(list) ? list : []).slice(0, G.MAX_MEMBERS)) {
      const nick = cleanNick(typeof raw === 'string' ? raw : raw?.nick);
      const role = typeof raw === 'object' && ['admin', 'writer', 'reader'].includes(raw?.role) ? raw.role : 'writer';
      if (!nick || nick === me.nick || out.some((p) => p.nick === nick)) continue;
      const r = await this.mapOf(nick, { fresh: true });
      if (!r) fail(`No encontré a @${nick} en el directorio.`, 404);
      out.push({ nick, account: r.accountId, role });
    }
    return out;
  }

  async invite({ id, members = [] } = {}) {
    const g = this.need(id), me = await this.me();
    const people = (await this.resolvePeople(members, me)).filter((p) => !g.head.members.some((m) => m.account === p.account));
    if (!people.length) fail('Esas personas ya están en el grupo.');
    const build = (h) => G.nextState(h, { members: [...h.members, ...people.filter((p) => !h.members.some((m) => m.account === p.account)).map((p) => ({ account: p.account, nick: p.nick, role: p.role, status: 'invited' }))] });
    return this.commit(g, build, me, { fullTo: people.map((p) => p.account), keyTo: people });
  }

  async accept({ id } = {}) {
    const g = this.need(id), me = await this.me();
    return this.commit(g, (h) => G.nextState(h, { members: h.members.map((m) => (m.account === me.account ? { ...m, status: 'joined' } : m)) }), me);
  }

  async leave({ id } = {}) {
    const g = this.need(id), me = await this.me();
    if (g.status === 'removed') {
      const gone = (this.core.state.groupGone ||= []);
      gone.push({ id: g.id, version: g.head.version });
      if (gone.length > 200) gone.splice(0, gone.length - 200);
      this.list.splice(this.list.indexOf(g), 1); this.changed(); return { ok: true };
    }
    await this.commit(g, (h) => G.nextState(h, { rekey: true, members: h.members.filter((m) => m.account !== me.account) }), me);
    g.status = 'left'; this.changed();
    return { ok: true };
  }

  // Admin edits: rename, roles, remove (with a new epoch). opts.rekey: only move to a new epoch.
  async edit(id, { name, remove = [], roles = {} } = {}, opts = {}) {
    const g = this.need(id), me = await this.me();
    // Who to remove is fixed now, by account (two members may share a nick across versions).
    const names = new Set(remove.map((n) => cleanNick(n)).filter(Boolean));
    const gone = new Set(g.head.members.filter((m) => names.has(m.nick)).map((m) => m.account));
    const build = async (h, ctx) => {
      const members = h.members.filter((m) => !gone.has(m.account)).map((m) => (roles[m.nick] && ['admin', 'writer', 'reader'].includes(roles[m.nick]) ? { ...m, role: roles[m.nick] } : m));
      const patch = { members };
      if (name !== undefined) patch.name = cleanName(name) || h.name;
      if (members.length !== h.members.length || opts.rekey || h.rekey) {
        if (opts.auto && !h.rekey) throw Object.assign(Error('Otro admin ya cambió la clave del grupo.'), { skip: true });
        const secret = G.newSecret(), epoch = h.epoch + 1;
        const k = await G.epochKeys(secret, g.id, epoch);
        Object.assign(patch, { epoch, writeKey: k.writeKey, rekey: false });
        ctx.secret = secret;
      }
      return G.nextState(h, patch);
    };
    return this.commit(g, build, me, { keyTo: (next, prevEpoch) => (next.epoch > prevEpoch ? [...next.members, { account: me.account, nick: me.nick }] : null), skipOld: opts.skipOld });
  }

  block({ id } = {}) {
    const g = this.need(id);
    g.blocked = true; this.changed();
    return { ok: true };
  }

  // ---- messages -------------------------------------------------------------------------------------------------
  async send({ id, text } = {}) {
    const g = this.need(id), me = await this.me();
    text = String(text || '').slice(0, MAX_TEXT);
    if (!text.trim()) fail('Escribí un mensaje.');
    if (g.status !== 'joined') fail(g.status === 'invited' ? 'Aceptá la invitación para escribir.' : 'Ya no estás en este grupo.');
    if (!G.canWrite(g.head, me.account)) fail('En este grupo sólo podés leer.', 403);
    const body = { group: g.id, version: g.head.version, hash: g.hash, account: me.account, id: crypto.randomUUID(), ctr: (g.ctr = (g.ctr || 0) + 1), text, ts: Date.now() };
    const m = { id: crypto.randomUUID(), remoteId: body.id, peerId: convOf(g.id), groupId: g.id, channelId: 'personal', direct: false, direction: 'out', text, author: this.core.chat?.alias?.() || me.nick, at: body.ts, kind: 'chat', status: 'pending' };
    this.core.state.messages.push(m); this.changed();
    const joined = g.head.members.filter((x) => x.status === 'joined');
    const targets = await this.targetsFor(joined.concat(joined.some((x) => x.account === me.account) ? [] : [{ account: me.account, nick: me.nick }]));
    const r = await this.deposit(targets, 'group.message', body);
    m.status = !targets.length || r.ok ? 'sent' : 'failed';
    m.groupDelivery = r;
    this.changed();
    return { ok: true, id: m.id, delivered: r.ok, failed: r.failed };
  }

  // ---- receiving ------------------------------------------------------------------------------------------------
  async receive(src, op, body) {
    try {
      if (!body || typeof body !== 'object' || !/^[a-f0-9]{64}$/.test(body.group || '')) return;
      const g = this.find(body.group);
      if (g?.blocked) return;
      if (op === 'group.state') return await this.onState(src, g, body);
      if (!g) {
        // The mailbox does not keep order: a key may arrive before its invitation.
        if (op === 'group.key' && this.earlyKeys.size < 100) { const l = this.earlyKeys.get(body.group) || []; if (l.length < 4) l.push({ src, body, at: Date.now() }); this.earlyKeys.set(body.group, l); }
        return;
      }
      if (op === 'group.key') return await this.onKey(src, g, body);
      if (op === 'group.message') return await this.onMessage(src, g, body);
      if (op === 'group.fetch') return await this.onFetch(src, g, body);
    } catch {}
  }

  replyTargets(src) { return [{ id: src.from, name: '', publicKey: src.pk }]; }

  async onState(src, g, body) {
    if (!Array.isArray(body.chain) || !body.chain.length || body.chain.length > 64) return;
    if (g) {
      if (!(await this.accountOfDevice(g, src.pk, [...g.head.members]))) return;
      await this.applyChain(g, body.chain, { targets: this.replyTargets(src) });
      return;
    }
    // A group I do not know: an invitation, maybe in several pages.
    if (this.list.length >= MAX_GROUPS) return;
    // One box per group and sending device, capped, first copy of each version wins: someone else who knows the
    // group id cannot spoil an invitation by sending a stray version [Fable M6].
    const boxKey = `${body.group}|${src.from}`;
    for (const [k, v] of this.inbox) if (Date.now() - v.at > 86400000) this.inbox.delete(k);
    if (!this.inbox.has(boxKey) && this.inbox.size >= 50) {
      // Full: drop the oldest box rather than every new invitation [Fable N3].
      let oldest = null;
      for (const [k, v] of this.inbox) if (!oldest || v.at < this.inbox.get(oldest).at) oldest = k;
      this.inbox.delete(oldest);
    }
    const box = this.inbox.get(boxKey) || { at: Date.now(), items: new Map() };
    for (const s of body.chain) if (Number.isSafeInteger(s?.state?.version) && s.state.version >= 1 && box.items.size < 2000 && !box.items.has(s.state.version)) box.items.set(s.state.version, s);
    this.inbox.set(boxKey, box);
    const chain = [];
    for (const s of [...box.items.values()].sort((a, b) => a.state.version - b.state.version)) { if (s.state.version !== chain.length + 1) break; chain.push(s); }
    if (!chain.length) return;
    const r = await G.verifyChain(chain, { latestMapOf: this.latestMapOf });
    if (!r.ok || r.head.group !== body.group) { this.inbox.delete(boxKey); return; }
    // A group I deleted after being removed comes back only with a newer version (someone added me again).
    const gone = (this.core.state.groupGone || []).find((x) => x.id === body.group);
    if (gone && r.head.version <= gone.version) return;
    const me = await this.me().catch(() => null);
    if (!me) return;
    const mine = r.head.members.find((m) => m.account === me.account);
    if (!mine) return;
    // Invitations only from contacts: the signer of the step that added me must be someone I already talk to [F10][F-7].
    const addedAt = r.steps.findIndex((st) => st.state.members.some((m) => m.account === me.account));
    const adder = chain[addedAt];
    // Also trusted: one of my own devices passing on a group I am already in.
    const myOwn = r.steps[addedAt].signer === me.account || Boolean(deviceIn(await this.ownMap(me), spkiB64(src.pk)));
    const contact = myOwn || this.core.state.peers.some((p) => { try { return Boolean(deviceIn(adder.by.map.map, spkiB64(p.publicKey))) && !this.core.chat?.isOwn?.(p); } catch { return false; } });
    if (!contact) return;
    this.inbox.delete(boxKey);
    const ng = { id: r.head.group, chain, head: r.head, hash: r.steps.at(-1).hash, secrets: {}, pendingSecrets: {}, status: mine.status, ctr: 0, seen: {}, replacedAt: {}, createdAt: Date.now(), invitedBy: adder.by.map.map.nick };
    this.list.push(ng); this.changed();
    for (const k of this.earlyKeys.get(ng.id) || []) await this.onKey(k.src, ng, k.body);
    this.earlyKeys.delete(ng.id);
    if (mine.status === 'invited') this.core.emit('incoming', { kind: 'group', id: ng.id, peerId: convOf(ng.id), title: ng.head.name, body: `@${ng.invitedBy} te invitó al grupo.` });
  }

  async onKey(src, g, body) {
    if (!Number.isSafeInteger(body.epoch) || body.epoch < 1 || typeof body.secret !== 'string') return;
    const sender = await this.accountOfDevice(g, src.pk);
    const sm = g.head.members.find((m) => m.account === sender);
    const own = sender && sender === (await this.me().catch(() => null))?.account; // my other device, maybe still invited
    if (!sm || (sm.status !== 'joined' && !own)) return;
    if (await this.takeSecret(g, body.epoch, body.secret)) {
      this.changed();
      if (body.epoch > g.head.epoch || g.head.version === 1) void this.pullRelay(g);
    }
  }

  async onFetch(src, g, body) {
    const sender = await this.accountOfDevice(g, src.pk);
    if (!sender) return;
    const from = Number.isSafeInteger(body.from) && body.from >= 0 ? body.from : 0;
    const chain = g.chain.filter((s) => s.state.version > from);
    if (chain.length) await this.sendChain(g, chain, this.replyTargets(src));
    // A member (still in my head) whose copy of the key got lost asks this way too: the current key, at most every
    // 30 s per device [Fable N2].
    // The device is checked against a fresh map: one revoked in the last minutes gets nothing.
    const kk = `${g.id}|${src.from}`, last = (this.keyAnswered ||= new Map()).get(kk) || 0;
    if (!g.secrets[g.head.epoch] || Date.now() - last <= 30000) return;
    this.keyAnswered.set(kk, Date.now());
    if (this.keyAnswered.size > 2000) this.keyAnswered.delete(this.keyAnswered.keys().next().value);
    const m = g.head.members.find((x) => x.account === sender);
    const fresh = m && (await this.mapOf(m.nick, { fresh: true }));
    if (!fresh || fresh.accountId !== sender || !deviceIn(fresh.map, spkiB64(src.pk))) return;
    await this.sendKey(g, g.head.epoch, this.replyTargets(src));
  }

  async onMessage(src, g, body, retry = false) {
    if (typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(body.id) || typeof body.text !== 'string' || body.text.length > MAX_TEXT
      || !Number.isSafeInteger(body.version) || !Number.isSafeInteger(body.ctr) || body.ctr < 1 || !/^[a-f0-9]{64}$/.test(body.account || '')) return;
    if (g.status !== 'joined') return;
    if (body.version > g.head.version) {
      // Cites a version I do not have yet: keep it and ask for the chain [F5].
      if (retry) return;
      const held = this.held.get(g.id) || [];
      if (held.length < 50) held.push({ src, body, at: Date.now() });
      this.held.set(g.id, held);
      void this.pullRelay(g);
      void this.deposit(this.replyTargets(src), 'group.fetch', { group: g.id, from: g.head.version });
      return;
    }
    const cited = g.chain.find((s) => s.state.version === body.version)?.state;
    if (!cited || (await G.stateHash(cited)) !== body.hash) return;
    if (body.version < g.head.version && Date.now() - (g.replacedAt[body.version] || 0) > GRACE_MS) return;
    // The sealing device belongs to the account the message names, and that account may write [F9][F-2].
    const sender = await this.accountOfDevice(g, src.pk, cited.members);
    if (sender !== body.account || !G.canPost(cited, g.head, sender)) return;
    const seen = (g.seen[src.from] ||= { max: 0, ids: [] });
    if (seen.ids.includes(body.id) || body.ctr <= seen.max - CTR_WINDOW) return;
    seen.ids.push(body.id); if (seen.ids.length > SEEN_MAX) seen.ids.splice(0, seen.ids.length - SEEN_MAX);
    seen.max = Math.max(seen.max, body.ctr);
    const me = await this.me().catch(() => null);
    const fromMe = me && sender === me.account;
    if (this.core.state.messages.some((m) => m.groupId === g.id && m.remoteId === body.id)) return;
    const nick = cited.members.find((m) => m.account === sender)?.nick || '';
    const m = { id: crypto.randomUUID(), remoteId: body.id, peerId: convOf(g.id), groupId: g.id, channelId: 'personal', direct: false, direction: fromMe ? 'out' : 'in', text: body.text, author: fromMe ? (this.core.chat?.alias?.() || nick) : `@${nick}`, authorAccount: sender, at: Date.now(), sentAt: Number.isSafeInteger(body.ts) ? body.ts : Date.now(), kind: 'chat', ...(fromMe ? { status: 'sent' } : {}) };
    this.core.state.messages.push(m); this.changed();
    if (!fromMe) this.core.emit('incoming', { kind: 'message', id: m.id, peerId: m.peerId, title: `${g.head.name} · @${nick}`, body: body.text.slice(0, 120) });
  }

  async retryHeld(g) {
    const held = this.held.get(g.id);
    if (!held?.length) return;
    this.held.delete(g.id);
    for (const h of held) if (Date.now() - h.at < 3600000) await this.onMessage(h.src, g, h.body, h.body.version > g.head.version);
  }

  // ---- loop and views -------------------------------------------------------------------------------------------
  tick() {
    if (Date.now() >= (this.nextOwnSync || 0) && this.core.remoteChat?.status === 'online' && this.core.mailbox) {
      this.nextOwnSync = Date.now() + 60000;
      void this.syncOwn().catch(() => {});
    }
    if (Date.now() < this.nextRelaySync || this.core.remoteChat?.status !== 'online' || !this.core.remoteChat?.relayCaps?.includes('groups1')) return;
    this.nextRelaySync = Date.now() + RELAY_SYNC_MS;
    for (const g of this.list) {
      if (g.blocked || g.status === 'left' || g.status === 'removed') continue;
      void this.pullRelay(g);
      if (!g.secrets[g.head.epoch]) void this.askMembers(g); // my key never arrived: ask for it [Fable N2]
    }
  }

  summary(g) {
    const unread = this.core.state.messages.filter((m) => m.groupId === g.id && m.direction === 'in' && !m.readAt).length;
    return {
      id: convOf(g.id), groupId: g.id, name: g.head.name, status: g.status, version: g.head.version, epoch: g.head.epoch,
      owner: g.head.members.find((m) => m.role === 'owner')?.nick || '', invitedBy: g.invitedBy || '', blocked: Boolean(g.blocked), unread,
      members: g.head.members.map((m) => ({ nick: m.nick, role: m.role, status: m.status })),
    };
  }
  view() { return this.list.filter((g) => !g.blocked && g.status !== 'left').map((g) => this.summary(g)); }
}

export { convOf as groupConv };
