// Sync log between the devices of one account (docs/sync.md §4). Pure ESM, no Node APIs: shared by the desktop core,
// the browser core (copied to /v2/modules by scripts/build-pages.mjs) and mirrored by Android.
// An op a build does not know stops it at that author (runs must stay contiguous): new ops ship in every core at once.
export const SYNC_OPS = ['msg.put', 'msg.del', 'msg.react', 'msg.read', 'contact.put', 'contact.del', 'group.ref', 'group.del', 'channel.put', 'channel.del'];
export const SYNC_LIMIT = 200;
// A sealed relay packet carries at most ~43 KB of JSON; keep responses well under it.
export const SYNC_MAX_BYTES = 30000;
export const SYNC_MAX_LOG = 20000;

// A group message keeps the id every member's copy shares (its remoteId), whichever device sent or received it.
export const gidOf = (m) => (m.groupId ? (m.remoteId || m.id) : m.direction === 'out' ? m.id : (m.remoteId || m.id));

export function emptySync() {
  return { seq: 0, log: [], seen: {}, known: {}, contacts: {} };
}

const validEntry = (e) => e && typeof e.dev === 'string' && /^[a-f0-9]{64}$/.test(e.dev) && Number.isSafeInteger(e.seq) && e.seq > 0
  && SYNC_OPS.includes(e.op) && e.data && typeof e.data === 'object' && Number.isSafeInteger(e.at);

export class SyncLog {
  // state: the mutable object persisted by the owner ({ seq, log, seen, ... }); me: this device id (sha256 SPKI hex).
  constructor(state, me) { this.state = state; this.me = me; }

  append(op, data, at = Date.now()) {
    const s = this.state;
    s.seq = (s.seq || 0) + 1;
    const entry = { dev: this.me, seq: s.seq, at, op, data };
    s.log.push(entry);
    s.seen[this.me] = s.seq;
    if (s.log.length > SYNC_MAX_LOG) s.log.splice(0, s.log.length - SYNC_MAX_LOG);
    return entry;
  }

  // Entries the asker does not have yet, ordered per author so each author's run stays contiguous.
  // `floor` names the authors whose oldest entry kept here is past what the asker has: the ones in between were
  // trimmed (SYNC_MAX_LOG), so the asker may start from there instead of waiting forever for them.
  since(have = {}, limit = SYNC_LIMIT, maxBytes = SYNC_MAX_BYTES) {
    const want = this.state.log.filter((e) => e.seq > (Number(have?.[e.dev]) || 0))
      .sort((a, b) => (a.dev === b.dev ? a.seq - b.seq : a.dev < b.dev ? -1 : 1));
    const floor = {};
    want.forEach((e, i) => { if ((i === 0 || want[i - 1].dev !== e.dev) && e.seq > (Number(have?.[e.dev]) || 0) + 1) floor[e.dev] = e.seq; });
    const entries = [];
    let bytes = 0;
    for (const e of want) {
      const size = JSON.stringify(e).length + 1;
      if (entries.length >= Math.min(limit, SYNC_LIMIT) || (entries.length && bytes + size > maxBytes)) break;
      entries.push(e); bytes += size;
    }
    return { entries, more: entries.length < want.length, seen: { ...this.state.seen }, ...(Object.keys(floor).length ? { floor } : {}) };
  }

  // Keeps entries that extend what we have from each author without gaps; returns the new ones, in order. An author
  // may jump ahead only to the exact `floor` the sender gave for it (see since()).
  ingest(entries, floor = null) {
    const fresh = [];
    const s = this.state;
    const list = (Array.isArray(entries) ? entries : []).filter(validEntry)
      .sort((a, b) => (a.dev === b.dev ? a.seq - b.seq : a.dev < b.dev ? -1 : 1));
    for (const e of list) {
      if (e.dev === this.me) continue;
      const have = s.seen[e.dev] || 0;
      const jump = Boolean(floor) && typeof floor === 'object' && Number(floor[e.dev]) === e.seq && e.seq > have + 1;
      if (e.seq !== have + 1 && !jump) continue;
      const clean = { dev: e.dev, seq: e.seq, at: e.at, op: e.op, data: e.data };
      s.log.push(clean);
      s.seen[e.dev] = e.seq;
      fresh.push(clean);
    }
    if (s.log.length > SYNC_MAX_LOG) s.log.splice(0, s.log.length - SYNC_MAX_LOG);
    return fresh;
  }
}

// What a message looks like on the wire of the log (no local-only fields).
export function messageData(conv, m) {
  return {
    conv, gid: gidOf(m), dir: m.direction === 'out' ? 'out' : 'in', text: String(m.text || '').slice(0, 20000),
    kind: m.kind || 'chat', at: Number(m.at) || Date.now(), author: String(m.author || '').slice(0, 120),
    ...(m.replyTo ? { replyTo: m.replyTo } : {}),
    ...(m.readAt ? { readAt: m.readAt } : {}),
  };
}

// Group conversations ('group:<id>', docs/groups.md §8) mirror only between the devices that have groups (desktop and
// Android). The web app has none: it skips their entries, and forgets any copy an older version of it made as a direct
// chat without logging a delete for it (that delete would erase the group's messages on the other devices).
export const isGroupConv = (conv) => String(conv || '').startsWith('group:');
export function forgetGroupConvs(state) {
  const keep = (state.messages || []).filter((m) => !(m?.direct && isGroupConv(m.peerId)));
  let n = (state.messages || []).length - keep.length;
  if (n) state.messages = keep;
  for (const key of Object.keys(state.sync?.known || {})) if (isGroupConv(key)) { delete state.sync.known[key]; n++; }
  return n;
}

// Fingerprints used to notice local changes without hooking every code path.
export const reactFp = (m) => JSON.stringify(m.reactions || {});
