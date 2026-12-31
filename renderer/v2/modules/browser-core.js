// Vía Web as a real device (docs/identity.md): the browser keeps its own state in IndexedDB and talks to other
// devices through the relay with sealed, end-to-end encrypted packets (P-256 + ML-KEM-768 when both sides can).
// The relay only routes; it never stores or reads messages. core-api.js uses this instead of /api/state and
// /api/action whenever the page runs in a browser (not the desktop app's local server, not the Android app).
(function () {
  const DB = 'via-browser-core', STORE = 'state', KEY = 'v1', MAX_MESSAGES = 50000;
  const listeners = new Set();
  let state = null, relay = null, relayLib = null, saving = null, started = null, cfg = null, me = null;

  let disconnecting = false, deletion = null;
  const timers = [];
  const channel = eligible() && window.BroadcastChannel ? new window.BroadcastChannel('via-browser-session') : null;
  function disconnect() {
    disconnecting = true;
    timers.splice(0).forEach(clearInterval);
    try { mailbox?.stop(); } catch {}
    try { relay?.close(); } catch {}
    relay = null;
    listeners.clear();
  }
  if (channel) channel.onmessage = event => {
    if (event.data === 'disconnect') disconnect();
    if (event.data === 'forgotten') { disconnect(); sessionStorage.clear(); location.replace('/v2/'); }
  };

  const idb = (mode, fn) => new Promise((resolve, reject) => {
    if (disconnecting) return reject(new Error('Sesión cerrada.'));
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      open.result.onversionchange = () => { disconnect(); open.result.close(); };
      if (disconnecting) { open.result.close(); reject(new Error('Sesión cerrada.')); return; }
      const tx = open.result.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { open.result.close(); resolve(req?.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
  const clean = (v, n = 200) => String(v ?? '').trim().slice(0, n);
  const cleanNick = (v) => String(v || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  const uuid = () => crypto.randomUUID();
  const emptyState = () => ({
    profile: null, // { nick, person, account, accountId }
    peers: [],
    channels: [
      { id: 'personal', name: 'Mis dispositivos', type: 'direct', color: 'teal' },
      { id: 'general', name: 'Vía Messenger', description: 'Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.', type: 'group', color: 'lime', broadcastMode: true, systemGenerated: true },
    ],
    messages: [],
    pqPeers: [],
    sync: null, // docs/sync.md log, created on first use
  });

  function emit() { for (const fn of listeners) { try { fn(); } catch {} } }
  function save() {
    if (saving) return saving;
    saving = Promise.resolve().then(() => idb('readwrite', (st) => st.put(state, KEY))).catch(() => {}).finally(() => { saving = null; });
    return saving;
  }
  function changed() {
    if (state.messages.length > MAX_MESSAGES) {
      // Trimming local storage is not a deletion: forget those messages in the sync bookkeeping so scan() does not
      // log msg.del for them and erase them on my other devices (security review H4).
      const dropped = state.messages.slice(0, state.messages.length - MAX_MESSAGES);
      state.messages = state.messages.slice(-MAX_MESSAGES);
      if (state.sync?.known) for (const m of dropped) if (m?.direct && m.peerId) delete state.sync.known[`${m.peerId}|${m.direction === 'out' ? m.id : (m.remoteId || m.id)}`];
    }
    void save(); emit();
  }

  // Only a browser page (not the desktop app's local core, not the Android app) and one whose device key can hold sessions.
  function eligible() {
    if (window.viaAndroidCore || window.viaDesktop) return false;
    const host = String(location.hostname || '').toLowerCase();
    if (host === '127.0.0.1' || host === 'localhost' || host === '::1' || /\.local$/.test(host)) return false;
    return Boolean(window.indexedDB && crypto?.subtle && window.ViaWebKey);
  }

  async function load() {
    if (state) return state;
    state = (await idb('readonly', (st) => st.get(KEY)).catch(() => null)) || emptyState();
    for (const [k, v] of Object.entries(emptyState())) if (state[k] === undefined) state[k] = v;
    return state;
  }

  async function relayConfig() {
    if (cfg) return cfg;
    const r = await fetch('/api/relay-config', { cache: 'no-store' }).catch(() => null);
    const data = r?.ok ? await r.json().catch(() => null) : null;
    if (data?.endpoint && data?.accessKey) cfg = { endpoint: String(data.endpoint).replace(/\/+$/, ''), accessKey: String(data.accessKey) };
    return cfg;
  }

  async function relayFetch(path, init = {}) {
    const c = await relayConfig();
    if (!c) throw new Error('No se pudo leer la configuración del puente.');
    return fetch(`${c.endpoint}${path}`, { ...init, headers: { authorization: `Bearer ${c.accessKey}`, ...(init.headers || {}) } });
  }

  const pemOf = (b64) => `-----BEGIN PUBLIC KEY-----\n${String(b64).replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----\n`;
  const spkiOf = (pem) => String(pem || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');

  // Devices of a verified account (only Ed25519 ones can hold sessions). Unverified (older) entries carry one key.
  // account/minVersion: when given, the map must be signed by that account and not older (no swap, no rollback).
  async function directoryDevices(nick, { account = '', minVersion = 0 } = {}) {
    const res = await relayFetch(`/v1/web/directory?nick=${encodeURIComponent(nick)}`);
    if (!res.ok) throw new Error(res.status === 404 ? `No existe @${nick}.` : 'No se pudo consultar el directorio.');
    const user = (await res.json().catch(() => ({})))?.user;
    if (!user) throw new Error(`No existe @${nick}.`);
    if (user.signed) {
      const lib = await import('/v2/modules/account-map.js');
      const check = await lib.verifyDeviceMap(user.signed, { nick, account: account || user.account, minVersion });
      if (!check.ok) throw new Error('El mapa de equipos de esa cuenta no es válido.');
      return { user, verified: true, version: check.map.version, devices: check.map.devices.filter((d) => d.alg === 'ed25519').map((d) => ({ id: d.id, name: d.name || 'Vía', platform: d.platform || '', publicKey: pemOf(d.key) })) };
    }
    if (!user.publicKey) return { user, verified: false, devices: [] };
    const lib = await import('/v2/modules/account-map.js');
    return { user, verified: false, devices: [{ id: await lib.keyId(lib.spkiB64(user.publicKey)), name: user.device || 'Vía', platform: user.platform || '', publicKey: user.publicKey }] };
  }

  function upsertPeer(p) {
    const key = spkiOf(p.publicKey);
    const existing = state.peers.find((x) => spkiOf(x.publicKey) === key);
    if (existing) { Object.assign(existing, { ...p, id: existing.id }); return existing; }
    const peer = { addedAt: Date.now(), ...p };
    state.peers.push(peer);
    return peer;
  }

  // Conversation = person (docs/sync.md §1): '@nick' for contacts with a nick, device id for my devices and nick-less ones.
  const myNick = () => state.profile?.nick || '';
  const nickOf = (p) => String(p?.via?.nick || '').toLowerCase();
  // Mine = its key is in my account's signed map as last verified (security review C1/C2/H2); never what a peer says.
  const isOwn = (p) => Boolean(p?.publicKey && (state.ownMap?.keys || []).includes(spkiOf(p.publicKey)));
  const convOf = (p) => (nickOf(p) && nickOf(p) !== myNick() && !isOwn(p) ? `@${nickOf(p)}` : p.id);
  const convOfId = (id) => { if (String(id || '').startsWith('@')) return String(id).toLowerCase(); const p = state.peers.find((x) => x.id === id); return p ? convOf(p) : id; };
  const devicesOf = (conv) => (String(conv).startsWith('@') ? state.peers.filter((p) => !isOwn(p) && nickOf(p) === conv.slice(1)) : state.peers.filter((p) => p.id === conv));

  // My own devices = the account's signed map. Anything dropped from the map stops being a peer here too.
  async function syncOwnDevices() {
    const prof = state.profile;
    if (!prof?.nick) return;
    try {
      if (!prof.account) {
        // Older profile without the account key: anchor it once, only to a verified map that lists this browser.
        const first = await directoryDevices(prof.nick);
        if (!first.verified || !first.devices.some((d) => d.id === me.address)) return;
        prof.account = first.user.account;
      }
      const { devices, version } = await directoryDevices(prof.nick, { account: prof.account, minVersion: state.ownMap?.version || 0 });
      const mine = spkiOf(me.publicKey);
      const keep = new Set();
      for (const d of devices) {
        const k = spkiOf(d.publicKey);
        if (k === mine) continue;
        keep.add(k);
        upsertPeer({ id: d.id, name: d.name, chatAlias: d.name, platform: d.platform, publicKey: d.publicKey, ownDevice: true });
      }
      state.ownMap = { version, keys: [...keep] };
      state.peers = state.peers.filter((p) => !p.ownDevice || keep.has(spkiOf(p.publicKey)));
      changed();
      void relay?.syncPeers?.();
    } catch {}
  }

  function addMessage(m) { state.messages.push(m); changed(); return m; }

  async function deliver(m, peer) {
    if (!peer || !relay) return;
    if (m.fan?.[peer.id] || (m.status !== 'pending' && !m.fan) || boxed(m, peer)) return;
    try {
      const r = await relay.request(peer, 'chat.message', {
        id: m.id, text: m.text, alias: state.profile?.person || state.profile?.nick || 'Vía Web', kind: m.kind || 'chat',
        ...(m.replyTo ? { replyTo: m.replyTo } : {}),
      });
      if (m.fan) m.fan[peer.id] = Date.now();
      m.status = 'delivered';
      if (r?.readAt) m.readAt = r.readAt;
    } catch {
      if (!m.fan || !Object.values(m.fan).some(Boolean)) m.status = 'pending';
      // Not reachable live: seal it into that device's relay mailbox (docs/mailbox.md).
      if (mailbox && relay?.status === 'online') {
        try {
          await mailbox.deposit(peer, 'chat.message', { id: m.id, text: m.text, alias: state.profile?.person || state.profile?.nick || 'Vía Web', kind: m.kind || 'chat', ...(m.replyTo ? { replyTo: m.replyTo } : {}) });
          (m.boxed ||= {})[peer.id] = Date.now();
        } catch {}
      }
    }
    changed();
  }
  const boxed = (m, peer) => Date.now() - (m.boxed?.[peer.id] || 0) < 7 * 86400000;

  let flushing = false;
  async function flushPending() {
    if (flushing || relay?.status !== 'online') return;
    flushing = true;
    try {
      for (const m of state.messages.filter((x) => x.direction === 'out' && x.peerId && (x.status === 'pending' || (x.fan && Date.now() - x.at < 86400000))).slice(-20)) {
        for (const peer of devicesOf(m.peerId)) await deliver(m, peer);
        if (m.fan && (Date.now() - m.at > 86400000 || Object.values(m.fan).every(Boolean))) { delete m.fan; changed(); }
      }
    } finally { flushing = false; }
  }

  let mailbox = null, mbLib = null;
  async function startRelay() {
    const c = await relayConfig();
    if (!c || relay) return;
    relayLib = relayLib || await import('/web-relay.js');
    if (disconnecting || relay) return;
    const identity = {
      id: me.address, address: me.address, privateKey: me.privateKey, publicKeyPem: me.publicKey,
      spkiB64Url: relayLib.b64uEncode(me.spki), name: state.profile?.person || 'Vía Web', alias: state.profile?.nick ? `@${state.profile.nick}` : 'Vía Web',
    };
    const pins = { has: (id) => state.pqPeers.includes(id), add: (id) => { if (!state.pqPeers.includes(id)) { state.pqPeers.push(id); changed(); } } };
    relay = new relayLib.WebRelayClient({
      identity, endpoint: c.endpoint, accessKey: c.accessKey,
      getPeers: () => state.peers,
      getAllowAnonymous: () => true,
      onUnknownPeer: async (p) => upsertPeer({ id: p.from, name: p.name, chatAlias: p.alias, platform: p.platform, publicKey: p.publicKey, anonymous: true }),
      onMessage: async (peer, body) => {
        const remoteId = clean(body?.id, 80);
        const conv = convOf(peer);
        const prior = remoteId && state.messages.find((m) => m.peerId === conv && m.remoteId === remoteId && m.direction === 'in');
        if (!prior) {
          if (body?.alias) peer.chatAlias = clean(body.alias, 101);
          addMessage({
            id: uuid(), ...(remoteId ? { remoteId } : {}), peerId: conv, ...(conv !== peer.id ? { via: peer.id } : {}), channelId: 'personal', direct: true, direction: 'in',
            text: clean(body?.text, 20000), author: peer.chatAlias || peer.name || 'Vía', at: Date.now(), time: new Date().toISOString(),
            kind: body?.kind === 'decision' || body?.kind === 'clipboard' ? body.kind : 'chat',
            ...(body?.replyTo && typeof body.replyTo === 'object' ? { replyTo: { id: clean(body.replyTo.id, 80), author: clean(body.replyTo.author, 80), text: clean(body.replyTo.text, 220) } } : {}),
            status: 'delivered',
          });
        }
        return { ok: true, id: remoteId, alias: state.profile?.person || 'Vía Web', chat: true };
      },
      onReceipts: async (peer, receipts) => {
        for (const r of (receipts || []).slice(0, 200)) {
          const m = state.messages.find((x) => x.id === r.id && x.peerId === convOf(peer) && x.direction === 'out');
          if (m && !m.readAt && Number.isSafeInteger(r.readAt)) m.readAt = r.readAt;
        }
        changed();
      },
      onDelete: async (peer, body) => {
        const id = clean(body?.id, 80);
        state.messages = state.messages.filter((m) => !(m.peerId === convOf(peer) && m.direction === 'in' && (m.remoteId === id || m.id === id)));
        changed();
      },
      onBackfillRequest: async () => ({ ok: true, messages: [] }),
      onSync: async (peer, body) => serveSync(peer, body),
      onStateChange: () => { emit(); void flushPending(); void syncTick(true); },
      pqPins: pins,
    });
    // Relay mailbox: publish my mailbox key and pull on connect; delivered receipts for what waited there.
    mbLib = mbLib || await import('/web-mailbox.js').catch(() => null);
    if (mbLib && await mbLib.mailboxSupported()) {
      if (disconnecting) return;
      const addrCache = new Map();
      const addrOf = async (p) => { if (!addrCache.has(p.publicKey)) addrCache.set(p.publicKey, await relayLib.sha256Hex(relayLib.pemToDer(p.publicKey))); return addrCache.get(p.publicKey); };
      mailbox = new mbLib.WebMailbox({
        relay,
        identity: { address: me.address, privateKey: me.privateKey, spki: me.spki },
        loadKeys: async () => { if (!state.mailbox?.xPriv) { state.mailbox = await mbLib.createMailboxKeys(); await save(); } return state.mailbox; },
        findPeer: async (addr) => { for (const p of state.peers) { try { if (await addrOf(p) === addr) return p; } catch {} } return null; },
      });
      relay.onReady = () => mailbox.onReady();
      relay.onMailboxFrame = (f) => mailbox.frame(f);
      relay.onClose = () => mailbox.stop();
    }
    if (disconnecting) return;
    relay.onDelivered = async (peer, ids) => {
      for (const id of (Array.isArray(ids) ? ids : []).slice(0, 50)) {
        const m = state.messages.find((x) => x.id === id && x.peerId === convOf(peer) && x.direction === 'out');
        if (!m) continue;
        if (m.fan && !m.fan[peer.id]) m.fan[peer.id] = Date.now();
        if (m.status === 'pending') m.status = 'delivered';
      }
      changed();
    };
    relay.onReact = async (peer, body) => {
      const id = clean(body?.id, 80);
      const m = state.messages.find((x) => x.peerId === convOf(peer) && (x.id === id || x.remoteId === id));
      if (!m) return;
      m.reactions = { ...(m.reactions || {}) };
      if (body?.emoji) m.reactions.peer = String(body.emoji).slice(0, 8); else delete m.reactions.peer;
      if (!m.reactions.self && !m.reactions.peer) delete m.reactions;
      changed();
    };
    timers.push(setInterval(() => { void flushPending(); }, 15000));
    timers.push(setInterval(() => { void syncTick(false); }, 5000));
    timers.push(setInterval(() => { void syncOwnDevices(); }, 60000));
  }

  // --- Mirror with my other devices (docs/sync.md §4; same log as core/device-sync.js) --------------------------
  let syncLib = null; const peerSeen = new Map(), busy = new Set(), lastRound = new Map(), boxedSeen = new Map(); let lastScan = 0;
  async function syncLog() {
    syncLib = syncLib || await import('/v2/modules/account-sync.js');
    state.sync = { ...syncLib.emptySync(), ...(state.sync || {}) };
    return new syncLib.SyncLog(state.sync, me.address);
  }
  const contactFp = (c) => (c.conv.startsWith('@') ? c.conv : `${c.conv}|${String(c.publicKey || '').replace(/\s+/g, '')}`);
  async function scan() {
    const log = await syncLog(), sy = state.sync, { gidOf, messageData, reactFp } = syncLib;
    if (syncLib.forgetGroupConvs(state)) changed(); // no groups in the web app (core/account-sync.js)
    const own = new Set(state.peers.filter(isOwn).map((p) => p.id));
    const present = new Set(); let n = 0;
    for (const m of state.messages) {
      if (!m?.direct || !m.peerId || own.has(m.peerId) || m.kind === 'clipboard') continue;
      const gid = gidOf(m), key = `${m.peerId}|${gid}`; present.add(key);
      const k = sy.known[key];
      if (!k) { log.append('msg.put', messageData(m.peerId, m)); sy.known[key] = { r: reactFp(m), read: m.readAt ? 1 : 0 }; n++; continue; }
      const fp = reactFp(m);
      if (k.r !== fp) { k.r = fp; log.append('msg.react', { conv: m.peerId, gid, reactions: m.reactions || {} }); n++; }
      if (m.direction !== 'out' && m.readAt && !k.read) { k.read = 1; log.append('msg.read', { conv: m.peerId, gid }); n++; }
    }
    for (const key of Object.keys(sy.known)) {
      if (present.has(key)) continue;
      const i = key.indexOf('|'); log.append('msg.del', { conv: key.slice(0, i), gid: key.slice(i + 1) }); delete sy.known[key]; n++;
    }
    const contacts = {};
    for (const p of state.peers) {
      if (own.has(p.id) || p.anonymous) continue;
      const conv = convOf(p); if (contacts[conv]) continue;
      contacts[conv] = conv.startsWith('@') ? { conv, nick: conv.slice(1), name: String(p.chatAlias || p.name || conv).slice(0, 60) } : { conv, name: String(p.chatAlias || p.name || 'Contacto').slice(0, 60), publicKey: p.publicKey };
    }
    for (const c of Object.values(contacts)) { const fp = contactFp(c); if (sy.contacts[c.conv] !== fp) { sy.contacts[c.conv] = fp; log.append('contact.put', c); n++; } }
    // Only a contact this browser actually had can be deleted from here (see core/device-sync.js).
    sy.held ||= {};
    for (const conv of Object.keys(contacts)) sy.held[conv] = 1;
    for (const conv of Object.keys(sy.contacts)) {
      if (contacts[conv]) continue;
      if (sy.held[conv]) { delete sy.contacts[conv]; delete sy.held[conv]; log.append('contact.del', { conv }); n++; }
      else if (conv.startsWith('@')) lookupPerson(conv.slice(1));
    }
    if (n) void save();
    return n;
  }
  function applyEntry(e) {
    const sy = state.sync, d = e.data || {}, { gidOf, reactFp } = syncLib, conv = String(d.conv || '');
    if (!conv || syncLib.isGroupConv(conv)) return; // group conversations mirror only between desktop and Android
    const find = () => state.messages.find((m) => m.direct && m.peerId === conv && gidOf(m) === d.gid);
    if (e.op === 'msg.put') {
      if (typeof d.gid !== 'string' || find()) return;
      const out = d.dir === 'out';
      const m = { id: out ? d.gid : uuid(), ...(out ? {} : { remoteId: d.gid }), peerId: conv, channelId: 'personal', direct: true, direction: out ? 'out' : 'in',
        text: clean(d.text, 20000), kind: d.kind === 'decision' ? 'decision' : 'chat', author: clean(d.author, 120), at: Number(d.at) || e.at,
        time: new Date(Number(d.at) || e.at).toISOString(), ...(out ? { status: 'delivered' } : {}), ...(d.replyTo ? { replyTo: d.replyTo } : {}), ...(d.readAt ? { readAt: d.readAt } : {}), synced: true };
      state.messages.push(m); state.messages.sort((a, b) => (a.at || 0) - (b.at || 0));
      sy.known[`${conv}|${d.gid}`] = { r: reactFp(m), read: m.readAt ? 1 : 0 };
    } else if (e.op === 'msg.del') {
      state.messages = state.messages.filter((m) => !(m.direct && m.peerId === conv && gidOf(m) === d.gid)); delete sy.known[`${conv}|${d.gid}`];
    } else if (e.op === 'msg.react') {
      const m = find(); if (!m) return;
      const r = d.reactions && typeof d.reactions === 'object' ? d.reactions : {};
      if (Object.keys(r).length) m.reactions = { ...r }; else delete m.reactions;
      const k = sy.known[`${conv}|${d.gid}`]; if (k) k.r = reactFp(m);
    } else if (e.op === 'msg.read') {
      const m = find(); if (!m || m.readAt) return; m.readAt = e.at;
      const k = sy.known[`${conv}|${d.gid}`]; if (k) k.read = 1;
    } else if (e.op === 'contact.put') {
      sy.contacts[conv] = contactFp(d);
      if (conv.startsWith('@')) { if (!devicesOf(conv).length) lookupPerson(conv.slice(1)); }
      else if (d.publicKey && !state.peers.some((p) => p.id === conv)) upsertPeer({ id: conv, name: clean(d.name, 60) || 'Contacto', chatAlias: clean(d.name, 60), publicKey: d.publicKey });
    } else if (e.op === 'contact.del') {
      delete sy.contacts[conv]; if (sy.held) delete sy.held[conv];
      const drop = new Set(devicesOf(conv).filter((p) => !isOwn(p)).map((p) => p.id));
      if (drop.size) state.peers = state.peers.filter((p) => !drop.has(p.id));
    }
  }
  const lookups = new Map();
  function lookupPerson(nick) {
    if (Date.now() - (lookups.get(nick) || 0) < 60000) return;
    lookups.set(nick, Date.now());
    void addContact({ nick }).catch(() => {});
  }
  // `floor`: the sender trimmed its log past what I have from that author, so I may start there (core/account-sync.js).
  async function ingest(entries, floor) {
    const fresh = (await syncLog()).ingest(entries, floor);
    for (const e of fresh) { try { applyEntry(e); } catch {} }
    if (fresh.length) changed();
    return fresh.length;
  }
  async function serveSync(peer, p) {
    if (!isOwn(peer)) throw new Error('Operación no permitida.');
    await scan();
    await ingest(p?.entries, p?.floor);
    if (p?.have && typeof p.have === 'object') peerSeen.set(peer.id, p.have);
    return (await syncLog()).since(p?.have || {}, Number(p?.limit) || undefined);
  }
  async function roundWith(peer) {
    if (busy.has(peer.id) || !relay) return;
    busy.add(peer.id); lastRound.set(peer.id, Date.now());
    try {
      for (let i = 0; i < 50; i++) {
        const log = await syncLog();
        const out = log.since(peerSeen.get(peer.id) || {}), push = out.entries;
        const r = await relay.request(peer, 'account.sync', { have: { ...state.sync.seen }, entries: push, ...(out.floor ? { floor: out.floor } : {}) });
        if (r?.seen) peerSeen.set(peer.id, r.seen);
        await ingest(r?.entries, r?.floor);
        if (!r?.more && !(push.length && log.since(peerSeen.get(peer.id) || {}).entries.length)) break;
      }
      boxedSeen.delete(peer.id);
    } catch {
      // My other device is off: leave what it lacks in its mailbox (same as core/device-sync.js boxFor).
      try {
        if (mailbox && relay?.status === 'online') {
          const log = await syncLog(), base = { ...(peerSeen.get(peer.id) || {}) };
          for (const [dev, seq] of Object.entries(boxedSeen.get(peer.id) || {})) base[dev] = Math.max(Number(base[dev]) || 0, seq);
          const { entries, floor } = log.since(base);
          if (entries.length) {
            await mailbox.deposit(peer, 'account.sync', { have: { ...state.sync.seen }, entries, ...(floor ? { floor } : {}) });
            for (const e of entries) base[e.dev] = Math.max(Number(base[e.dev]) || 0, e.seq);
            boxedSeen.set(peer.id, base);
          }
        }
      } catch {}
    } finally { busy.delete(peer.id); }
  }
  async function syncTick(force) {
    if (!state?.profile?.nick || !me?.sessions || (!force && Date.now() - lastScan < 2000)) return;
    lastScan = Date.now();
    const changedNow = await scan().catch(() => 0);
    if (relay?.status !== 'online') return;
    for (const peer of state.peers.filter(isOwn)) {
      const since = Date.now() - (lastRound.get(peer.id) || 0);
      if (since > (changedNow ? 0 : 30000)) void roundWith(peer);
    }
  }

  // The UI sees one entry per person ('@nick') with their devices inside, plus my devices and nick-less contacts.
  function people() {
    const out = [], byNick = new Map(), routes = relay?.snapshot?.()?.peers || [];
    const online = (id) => routes.some((r) => r.id === id);
    for (const p of state.peers) {
      const conv = convOf(p);
      if (!conv.startsWith('@')) { out.push({ ...p, ownDevice: isOwn(p), online: online(p.id) }); continue; }
      let person = byNick.get(conv);
      if (!person) {
        person = { ...p, id: conv, name: String(p.chatAlias || conv).split('@')[0].trim() || conv, handle: conv.slice(1), viaHandle: conv.slice(1), person: true, devices: [], online: false };
        byNick.set(conv, person); out.push(person);
      }
      person.devices.push({ id: p.id, name: p.name, platform: p.platform, online: online(p.id) });
      if (online(p.id)) person.online = true;
    }
    return out;
  }

  // --- The state the v2 UI reads (same shape /api/state had) -----------------------------------------------
  function snapshot() {
    const prof = state.profile || {};
    const nick = prof.nick || 'usuario', person = prof.person || nick;
    const routes = relay?.snapshot?.() || { status: 'connecting', peers: [] };
    return {
      appVersion: '0.15.6',
      identity: { public: { name: person, id: me?.address || `web-${nick}` } },
      device: { name: `Vía Web (${person})`, platform: 'web', addresses: [], via: { nick } },
      devices: people(),
      peers: people(),
      nearby: [],
      discovery: { enabled: false, status: 'En el navegador no hay búsqueda en tu red.' },
      chat: { identity: { person, handle: nick } },
      account: prof.accountId ? { accountId: prof.accountId } : null,
      channels: state.channels,
      channelInvites: [],
      messages: state.messages,
      transfers: [], pairings: [], approvals: [], files: [], shares: [], outgoingPairs: [], agents: [], agentReviewGroups: [], telegramArchives: [],
      remoteChat: { enabled: true, status: relay?.status || 'connecting', peers: routes.peers || [], postQuantum: state.peers.filter((p) => relay?.crypto?.isPostQuantum?.(p.id)).map((p) => p.id) },
      remoteSetup: { status: 'idle', incoming: [], outgoing: [] },
      security: { biometricAvailable: false, lockOnSleep: false },
      preferences: { appearance: { theme: 'dark', detail: 'detailed' }, nearbyDiscovery: false },
      capabilities: { directFileTransfer: false, browserCore: true },
    };
  }

  // --- Actions -----------------------------------------------------------------------------------------------
  const actions = {
    'chat.identity': (p) => { state.profile = { ...(state.profile || {}), ...(p.person ? { person: clean(p.person, 60) } : {}), ...(p.handle ? { nick: cleanNick(p.handle) } : {}) }; changed(); return { ok: true }; },
    'chat.send': (p) => send(p),
    'message.send': (p) => send({ channelId: 'personal', ...p }),
    'chat.react': (p) => {
      const m = state.messages.find((x) => x.id === p.id || x.remoteId === p.id);
      if (!m) return { ok: true };
      const emoji = String(p.emoji || '').slice(0, 8);
      m.reactions = { ...(m.reactions || {}) };
      if (!emoji || m.reactions.self === emoji) delete m.reactions.self; else m.reactions.self = emoji;
      if (!m.reactions.self && !m.reactions.peer) delete m.reactions;
      changed();
      if (m.direct && relay) for (const peer of devicesOf(m.peerId)) void relay.request(peer, 'chat.react', { id: m.direction === 'out' ? m.id : (m.remoteId || m.id), emoji: m.reactions?.self || '' }).catch(() => {});
      return { ok: true };
    },
    'chat.delete': (p) => remove(p),
    'message.delete': (p) => remove(p),
    'peer.add': (p) => addContact(p),
    'person.add': async (p) => { const r = await addContact(p); return { ...r, conv: r.own ? '' : `@${cleanNick(p.nick || p.handle)}` }; },
    'device.add': (p) => addContact(p),
    'peer.remove': (p) => dropPeer(p),
    'device.revoke': (p) => dropPeer(p),
    'channel.create': (p) => {
      const ch = { id: clean(p.id, 64) || `ch_${uuid()}`, name: clean(p.name || 'Canal', 60), description: clean(p.description, 200), type: 'group', color: ['teal', 'blue', 'amber', 'rose', 'lime'].includes(p.color) ? p.color : 'blue', createdAt: Date.now() };
      state.channels.push(ch); changed(); return { ok: true, channel: ch };
    },
    'channel.update': (p) => { const ch = state.channels.find((c) => c.id === p.id); if (ch) { if (p.name) ch.name = clean(p.name, 60); if (p.description !== undefined) ch.description = clean(p.description, 200); if (p.color) ch.color = p.color; changed(); } return { ok: true, channel: ch || null }; },
    'channel.delete': (p) => { state.channels = state.channels.filter((c) => c.id !== p.id || c.id === 'personal'); state.messages = state.messages.filter((m) => m.channelId !== p.id); changed(); return { ok: true }; },
    'account.status': () => ({ ok: true, account: state.profile?.accountId ? { accountId: state.profile.accountId } : null }),
    'call.ring.sign': (p) => signRing(p),
    'call.ring.verify': (p) => verifyRing(p),
  };

  // Call rings (docs/identity.md), as core/service.js does them: this browser's device key signs who calls whom, and
  // a ring's @nick counts only when its signature checks against a stored contact or the directory's signed map.
  const mapLib = () => import('/v2/modules/account-map.js');
  async function signRing(p) {
    const lib = await mapLib();
    const nick = lib.cleanNick(myNick()), callee = lib.cleanNick(p.calleeNick);
    if (!nick || !callee || typeof p.callId !== 'string' || !p.callId || p.callId.length > 128) throw new Error('Llamada inválida.');
    const ts = Date.now();
    const sig = await me.sign(lib.ringMessage({ callId: p.callId, calleeNick: callee, callerNick: nick, ts, withVideo: p.withVideo }));
    return { v: 1, nick, ...(state.profile?.account ? { account: lib.spkiB64(state.profile.account) } : {}), key: lib.spkiB64(me.publicKey), alg: me.alg, ts, sig };
  }
  const ringEntries = new Map(); // nick -> { entry, at }: directory entries, kept 10 minutes, at most 200 (as core/service.js)
  async function ringEntry(nick, refresh = false) {
    const hit = ringEntries.get(nick);
    if (!refresh && hit && Date.now() - hit.at < 600000) return { entry: hit.entry, cached: true };
    const res = await relayFetch(`/v1/web/directory?nick=${encodeURIComponent(nick)}`).catch(() => null);
    const entry = res?.ok ? (await res.json().catch(() => ({})))?.user || null : null;
    if (entry) { ringEntries.set(nick, { entry, at: Date.now() }); if (ringEntries.size > 200) ringEntries.delete(ringEntries.keys().next().value); }
    return { entry };
  }
  async function verifyRing({ auth, callId, withVideo } = {}) {
    const lib = await mapLib();
    const mine = lib.cleanNick(myNick()), nick = lib.cleanNick(typeof auth?.nick === 'string' ? auth.nick : '');
    if (!mine || !nick || typeof callId !== 'string' || !callId) return { verified: false };
    const opts = { callId, calleeNick: mine, withVideo: Boolean(withVideo) };
    const verified = () => ({ verified: true, nick, ...(devicesOf(`@${nick}`).length ? { peerId: `@${nick}` } : {}) });
    const sameKey = (x) => { try { return lib.spkiB64(x.publicKey) === lib.spkiB64(auth.key); } catch { return false; } };
    const stored = state.peers.find((x) => nickOf(x) === nick && sameKey(x));
    if (stored && (await lib.verifyRing(auth, { ...opts, entry: { nick, publicKey: stored.publicKey } })).ok) return verified();
    const { entry, cached } = await ringEntry(nick);
    let r = await lib.verifyRing(auth, { ...opts, entry });
    if (!r.ok && r.reason === 'unknown-key' && cached) r = await lib.verifyRing(auth, { ...opts, entry: (await ringEntry(nick, true)).entry });
    return r.ok ? verified() : { verified: false };
  }

  function send(p) {
    const text = clean(p.text, 20000);
    if (!text) throw new Error('El mensaje está vacío.');
    const peerId = convOfId(clean(p.peerId, 128));
    const targets = peerId ? devicesOf(peerId) : [];
    if (peerId && !targets.length) throw new Error('Ese contacto todavía no tiene equipos conectados.');
    const channelId = peerId ? 'personal' : (clean(p.channelId, 64) || 'personal');
    const m = addMessage({
      id: clean(p.id, 80) || uuid(), peerId, channelId, direct: Boolean(peerId), direction: 'out', text,
      author: state.profile?.person || state.profile?.nick || 'Vía Web', kind: p.kind === 'decision' ? 'decision' : 'chat',
      ...(p.replyTo && typeof p.replyTo === 'object' ? { replyTo: { id: clean(p.replyTo.id, 80), author: clean(p.replyTo.author, 80), text: clean(p.replyTo.text, 220) } } : {}),
      at: Date.now(), time: new Date().toISOString(), status: peerId ? 'pending' : 'delivered',
    });
    if (targets.length > 1) { m.fan = Object.fromEntries(targets.map((d) => [d.id, 0])); changed(); }
    for (const d of targets) void deliver(m, d);
    return { ok: true, message: m };
  }

  function remove(p) {
    const m = state.messages.find((x) => x.id === p.id);
    state.messages = state.messages.filter((x) => x.id !== p.id);
    changed();
    if (m?.direct && m.direction === 'out' && relay) for (const peer of devicesOf(m.peerId)) void relay.request(peer, 'chat.delete', { id: m.id }).catch(() => {});
    return { ok: true, deleted: true };
  }

  async function addContact(p) {
    const nick = cleanNick(p.nick || p.handle || p.query || '');
    if (!nick) throw new Error('Ingresá un @apodo.');
    if (nick === state.profile?.nick) { await syncOwnDevices(); return { ok: true, own: true }; }
    const { devices, verified, user } = await directoryDevices(nick);
    if (!devices.length) throw new Error(`@${nick} todavía no tiene un equipo que pueda recibir mensajes cifrados.`);
    const added = devices.map((d) => upsertPeer({
      id: d.id, name: d.name || 'Vía', chatAlias: user.person || `@${nick}`, platform: d.platform,
      publicKey: d.publicKey, via: { nick, shortHandle: `@${nick}` }, verified,
    }));
    changed();
    void relay?.syncPeers?.();
    return { ok: true, peers: added };
  }

  function dropPeer(p) {
    const id = clean(p.id || p.peerId, 128);
    const drop = new Set(devicesOf(convOfId(id)).map((x) => x.id).concat(id));
    state.peers = state.peers.filter((x) => !drop.has(x.id));
    state.messages = state.messages.filter((m) => m.peerId !== id && m.peerId !== convOfId(id));
    changed();
    return { ok: true };
  }

  // --- Public surface ----------------------------------------------------------------------------------------
  async function start() {
    if (disconnecting) throw new Error('Sesión cerrada.');
    if (started) return started;
    started = (async () => {
      await load();
      if (disconnecting) return false;
      me = await window.ViaWebKey.get();
      if (!me.sessions) return false; // P-256 fallback: no E2EE sessions possible in this browser
      if (state.profile?.nick) { await startRelay(); void syncOwnDevices(); }
      return true;
    })();
    return started;
  }

  // Called after the browser creates or recovers an account, or registers a @nick.
  async function adopt({ nick, person, account, accountId } = {}) {
    await load();
    const clean_ = cleanNick(nick);
    if (!clean_) return;
    if (state.profile?.nick && state.profile.nick !== clean_) Object.assign(state, emptyState()); // another account in this browser
    state.profile = { ...(state.profile || {}), nick: clean_, person: clean(person || state.profile?.person || clean_, 60), ...(account ? { account } : {}), ...(accountId ? { accountId } : {}) };
    changed();
    started = null;
    await start();
    await startRelay();
    await syncOwnDevices();
  }

  window.viaBrowserCore = {
    eligible,
    get active() { return eligible() && Boolean(state?.profile?.nick) && Boolean(me?.sessions); },
    start, adopt,
    get disconnecting() { return disconnecting; },
    signOut(confirmLoss, blocked) {
      if (deletion) return deletion;
      deletion = window.ViaWebAccount.exclusive(async () => {
        for (const nick of await window.ViaWebAccount.accounts()) {
          if (confirmLoss?.(nick) !== true) return false;
        }
        disconnect();
        channel?.postMessage('disconnect');
        await saving;
        const drop = (name, message) => new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name);
          request.onblocked = () => blocked?.();
          request.onsuccess = () => resolve();
          request.onerror = () => reject(new Error(message));
        });
        // Keep the key until history deletion has definitely succeeded.
        await drop(DB, 'No se pudo borrar el historial. Volvé a intentar.');
        await drop('via-web-key', 'No se pudieron borrar las llaves. Volvé a intentar.');
        try { for (const k of Object.keys(localStorage)) if (/^via[_-]/i.test(k)) localStorage.removeItem(k); } catch {}
        try { sessionStorage.clear(); } catch {}
        state = null; me = null; started = null;
        channel?.postMessage('forgotten');
        return true;
      }).finally(() => { deletion = null; });
      return deletion;
    },
    // QR linking: another of my devices signed this browser's key into the account map. Adopt the account only if
    // the published map really lists this key (the approval itself came through Pages/relay and proves nothing).
    async link(nick) {
      await start();
      const clean_ = cleanNick(nick);
      if (!clean_ || !me?.sessions) return false;
      const { user, verified, devices } = await directoryDevices(clean_);
      if (!verified || !devices.some((d) => d.id === me.address)) return false;
      const lib = await import('/v2/modules/account-map.js');
      await adopt({ nick: clean_, person: user.person || clean_, account: user.account, accountId: await lib.keyId(user.account) });
      return true;
    },
    async getState() { await start(); return snapshot(); },
    async action(name, payload = {}) {
      await start();
      const fn = actions[name];
      if (!fn) return { ok: true, unsupported: true }; // features that live only in the desktop app
      return await fn(payload || {});
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    isPostQuantum: (peerId) => Boolean(relay?.crypto?.isPostQuantum?.(peerId)),
  };
  if (eligible()) void start().then(() => emit());
})();
