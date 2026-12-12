package app.via.android;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Mirror between the devices of my account (docs/sync.md §4), same log and wire as core/account-sync.js +
 * core/device-sync.js: entries { dev, seq, at, op, data }, pull/push with 'account.sync' { have, entries } →
 * { entries, more, seen }. Local changes are found by scanning the state against what was already logged, so every
 * code path that edits chats is covered. Pure (no Android classes): the service plugs in through Host.
 */
final class DeviceSync {
  // An op a build does not know stops it at that author (runs must stay contiguous): new ops ship in every core at once.
  static final List<String> OPS =
      Arrays.asList("msg.put", "msg.del", "msg.react", "msg.read", "contact.put", "contact.del", "group.ref", "group.del", "channel.put", "channel.del");
  static final int LIMIT = 200;
  static final int MAX_BYTES = 30000;
  static final int MAX_LOG = 20000;
  static final long RESEND_MS = 10 * 60000L; // a device that still lacks a group gets it again at most this often
  static final int WANT_MAX = 200, WANT_ASK = 20;
  static final List<String> LIVE = Arrays.asList("invited", "joined");
  static final List<String> COLORS = Arrays.asList("teal", "blue", "amber", "rose");
  static final String HEX64 = "[a-f0-9]{64}", CHANNEL_ID = "[A-Za-z0-9_-]{1,100}";

  interface Host {
    Object lock();

    /** The persisted app state: { peers, messages, chatIdentity, ... }. */
    JSONObject state();

    /** The persisted sync state: { seq, log, seen, known, contacts }. */
    JSONObject sync();

    /** This device id: sha256(SPKI) hex of the device key. */
    String me();

    void saveState() throws Exception;

    void saveSync() throws Exception;

    void changed();

    JSONObject request(JSONObject peer, String op, JSONObject body) throws Exception;

    boolean online();

    /** Last time a relay frame came from that peer (ms), 0 if never. */
    long lastSeen(String peerId);

    void addPerson(String nick);

    void dropPeer(String id) throws Exception;

    void async(Runnable r);

    /** Seals `op` for `peer` in its relay mailbox (docs/mailbox.md); throws when it cannot. */
    void deposit(JSONObject peer, String op, JSONObject body) throws Exception;

    long now();

    /** Another device of mine asked for groups again: run Groups.syncOwn() soon (core: groups.nextOwnSync = 0). */
    void groupsResend();

    /** A channel stub mirrored from my other device: fetch its catalog from the host (Channels.sync), later. */
    void channelSync(String localId);
  }

  final Host h;
  final Map<String, JSONObject> peerSeen = new ConcurrentHashMap<>();
  final Set<String> busy = ConcurrentHashMap.newKeySet();
  final Map<String, Long> lastRound = new ConcurrentHashMap<>();
  /** Devices whose trimmed log made me skip ahead: on my next round with them they log their state again. */
  final Set<String> askReemit = ConcurrentHashMap.newKeySet();
  /** A device that skipped ahead of my trimmed log asked: the next scan logs my contacts, groups, channels again. */
  volatile boolean reemit;
  long lastScan;

  DeviceSync(Host h) {
    this.h = h;
    synchronized (h.lock()) {
      try {
        JSONObject s = h.sync();
        if (!s.has("seq")) s.put("seq", 0);
        for (String k : new String[] {"seen", "known", "contacts"}) if (s.optJSONObject(k) == null) s.put(k, new JSONObject());
        if (s.optJSONArray("log") == null) s.put("log", new JSONArray());
      } catch (Exception e) {
        throw new IllegalStateException(e);
      }
    }
  }

  // ---- log (core/account-sync.js) --------------------------------------------------------------------

  // A group message keeps the id every member's copy shares (its remoteId), whichever device sent or received it.
  static String gidOf(JSONObject m) {
    if (m.optString("groupId", "").isEmpty() && "out".equals(m.optString("direction"))) return m.optString("id");
    String r = m.optString("remoteId", "");
    return r.isEmpty() ? m.optString("id") : r;
  }

  static String reactFp(JSONObject m) {
    JSONObject r = m.optJSONObject("reactions");
    return AccountCrypto.canonical(r == null ? new JSONObject() : r);
  }

  static String slice(String v, int n) {
    return v.length() > n ? v.substring(0, n) : v;
  }

  static JSONObject messageData(String conv, JSONObject m, long now) throws Exception {
    String kind = m.optString("kind", "");
    long at = m.optLong("at", 0);
    JSONObject d = new JSONObject()
        .put("conv", conv)
        .put("gid", gidOf(m))
        .put("dir", "out".equals(m.optString("direction")) ? "out" : "in")
        .put("text", slice(m.optString("text", ""), 20000))
        .put("kind", kind.isEmpty() ? "chat" : kind)
        .put("at", at != 0 ? at : now)
        .put("author", slice(m.optString("author", ""), 120));
    Object reply = m.opt("replyTo");
    if (reply != null && reply != JSONObject.NULL && !"".equals(reply) && !Boolean.FALSE.equals(reply)) d.put("replyTo", reply);
    if (m.optLong("readAt", 0) != 0) d.put("readAt", m.optLong("readAt"));
    return d;
  }

  private JSONObject s() {
    return h.sync();
  }

  JSONObject append(String op, JSONObject data, long at) throws Exception {
    JSONObject s = s();
    long seq = s.optLong("seq", 0) + 1;
    s.put("seq", seq);
    JSONObject entry = new JSONObject().put("dev", h.me()).put("seq", seq).put("at", at).put("op", op).put("data", data);
    JSONArray log = s.getJSONArray("log");
    log.put(entry);
    s.getJSONObject("seen").put(h.me(), seq);
    trim(s);
    return entry;
  }

  private static void trim(JSONObject s) throws Exception {
    JSONArray log = s.getJSONArray("log");
    if (log.length() <= MAX_LOG) return;
    JSONArray kept = new JSONArray();
    for (int i = log.length() - MAX_LOG; i < log.length(); i++) kept.put(log.get(i));
    s.put("log", kept);
  }

  private static final Comparator<JSONObject> ORDER =
      (a, b) -> a.optString("dev").equals(b.optString("dev")) ? Long.compare(a.optLong("seq"), b.optLong("seq")) : a.optString("dev").compareTo(b.optString("dev"));

  private static long num(JSONObject o, String k) {
    if (o == null) return 0;
    Object v = o.opt(k);
    if (v instanceof Number) return ((Number) v).longValue();
    if (v instanceof String) {
      try {
        return (long) Double.parseDouble((String) v);
      } catch (Exception e) {
        return 0;
      }
    }
    return 0;
  }

  /**
   * since(have): entries the asker lacks, per author in order, cut by count and ~30 KB. `floor` names the authors whose
   * oldest entry kept here is past what the asker has (the rest was trimmed): it may start there.
   */
  JSONObject since(JSONObject have, int limit) throws Exception {
    JSONObject s = s();
    JSONArray log = s.getJSONArray("log");
    List<JSONObject> want = new ArrayList<>();
    for (int i = 0; i < log.length(); i++) {
      JSONObject e = log.getJSONObject(i);
      if (e.optLong("seq") > num(have, e.optString("dev"))) want.add(e);
    }
    want.sort(ORDER);
    JSONObject floor = new JSONObject();
    for (int i = 0; i < want.size(); i++) {
      JSONObject e = want.get(i);
      if ((i == 0 || !want.get(i - 1).optString("dev").equals(e.optString("dev"))) && e.optLong("seq") > num(have, e.optString("dev")) + 1)
        floor.put(e.optString("dev"), e.optLong("seq"));
    }
    JSONArray entries = new JSONArray();
    int bytes = 0, max = Math.min(limit, LIMIT);
    for (JSONObject e : want) {
      int size = AccountCrypto.canonical(e).length() + 1; // = JSON.stringify(e).length + 1
      if (entries.length() >= max || (entries.length() > 0 && bytes + size > MAX_BYTES)) break;
      entries.put(e);
      bytes += size;
    }
    JSONObject out = new JSONObject().put("entries", entries).put("more", entries.length() < want.size()).put("seen", new JSONObject(s.getJSONObject("seen").toString()));
    if (floor.length() > 0) out.put("floor", floor);
    return out;
  }

  private static boolean safeInt(Object v) {
    if (v instanceof Integer || v instanceof Long) return Math.abs(((Number) v).longValue()) <= 9007199254740991L;
    if (v instanceof Number) {
      double d = ((Number) v).doubleValue();
      return d == Math.rint(d) && Math.abs(d) <= 9007199254740991d;
    }
    return false;
  }

  static boolean validEntry(JSONObject e) {
    return e != null && e.opt("dev") instanceof String && e.optString("dev").matches("[a-f0-9]{64}") && safeInt(e.opt("seq")) && e.optLong("seq") > 0
        && OPS.contains(e.optString("op")) && e.opt("op") instanceof String && (e.opt("data") instanceof JSONObject || e.opt("data") instanceof JSONArray)
        && safeInt(e.opt("at"));
  }

  /**
   * ingest(entries, floor): keeps those that extend what we have from each author without gaps; returns them in order.
   * An author may jump ahead only to the exact floor the sender gave for it (see since()).
   */
  List<JSONObject> ingestLog(JSONArray entries, JSONObject floor) throws Exception {
    List<JSONObject> list = new ArrayList<>(), fresh = new ArrayList<>();
    for (int i = 0; entries != null && i < entries.length(); i++) {
      JSONObject e = entries.optJSONObject(i);
      if (validEntry(e)) list.add(e);
    }
    list.sort(ORDER);
    JSONObject s = s();
    JSONObject seen = s.getJSONObject("seen");
    JSONArray log = s.getJSONArray("log");
    for (JSONObject e : list) {
      String dev = e.getString("dev");
      if (dev.equals(h.me())) continue;
      long have = seen.optLong(dev, 0), seq = e.getLong("seq");
      boolean jump = floor != null && safeInt(floor.opt(dev)) && floor.optLong(dev) == seq && seq > have + 1;
      if (seq != have + 1 && !jump) continue;
      JSONObject clean = new JSONObject().put("dev", dev).put("seq", e.getLong("seq")).put("at", e.getLong("at")).put("op", e.getString("op")).put("data", e.get("data"));
      log.put(clean);
      seen.put(dev, e.getLong("seq"));
      fresh.add(clean);
    }
    trim(s);
    return fresh;
  }

  // ---- device-sync.js --------------------------------------------------------------------------------

  List<JSONObject> ownDevices() {
    List<JSONObject> out = new ArrayList<>();
    JSONArray a = People.peers(h.state());
    for (int i = 0; i < a.length(); i++) {
      JSONObject p = a.optJSONObject(i);
      if (p != null && People.isOwn(h.state(), p)) out.add(p);
    }
    return out;
  }

  static String contactFp(JSONObject c) {
    String conv = c.optString("conv");
    return conv.startsWith("@") ? conv : conv + "|" + c.optString("publicKey", "").replaceAll("\\s+", "");
  }

  /** scan(): logs what changed locally since the last scan. Returns the number of new entries. */
  int scan() throws Exception {
    synchronized (h.lock()) {
      // A device that had to skip ahead of my trimmed log asked: log what I hold again, so it still gets it.
      boolean force = reemit;
      reemit = false;
      JSONObject st = h.state(), s = s(), known = s.getJSONObject("known"), contactsSeen = s.getJSONObject("contacts");
      long now = h.now();
      Set<String> own = new HashSet<>();
      for (JSONObject p : ownDevices()) own.add(p.optString("id"));
      Set<String> present = new HashSet<>();
      int n = 0;
      JSONArray msgs = People.messages(st);
      for (int i = 0; i < msgs.length(); i++) {
        JSONObject m = msgs.optJSONObject(i);
        if (m == null || !(m.optBoolean("direct") || isGroupMsg(m)) || m.optString("peerId").isEmpty() || own.contains(m.optString("peerId")) || "clipboard".equals(m.optString("kind"))) continue;
        String conv = m.optString("peerId"), gid = gidOf(m), key = conv + "|" + gid;
        present.add(key);
        JSONObject k = known.optJSONObject(key);
        boolean read = m.optLong("readAt", 0) != 0;
        if (k == null) {
          append("msg.put", messageData(conv, m, now), now);
          known.put(key, new JSONObject().put("r", reactFp(m)).put("read", read ? 1 : 0));
          n++;
          continue;
        }
        String fp = reactFp(m);
        if (!fp.equals(k.optString("r"))) {
          k.put("r", fp);
          JSONObject r = m.optJSONObject("reactions");
          append("msg.react", new JSONObject().put("conv", conv).put("gid", gid).put("reactions", r == null ? new JSONObject() : new JSONObject(r.toString())), now);
          n++;
        }
        if (!"out".equals(m.optString("direction")) && read && k.optInt("read") == 0) {
          k.put("read", 1);
          append("msg.read", new JSONObject().put("conv", conv).put("gid", gid), now);
          n++;
        }
      }
      List<String> keys = new ArrayList<>();
      for (Iterator<String> it = known.keys(); it.hasNext(); ) keys.add(it.next());
      for (String key : keys) {
        if (present.contains(key)) continue;
        int i = key.indexOf('|');
        append("msg.del", new JSONObject().put("conv", key.substring(0, i)).put("gid", key.substring(i + 1)), now);
        known.remove(key);
        n++;
      }
      Map<String, JSONObject> contacts = new LinkedHashMap<>();
      JSONArray peers = People.peers(st);
      for (int i = 0; i < peers.length(); i++) {
        JSONObject p = peers.optJSONObject(i);
        if (p == null || own.contains(p.optString("id")) || p.optBoolean("anonymous")) continue;
        String conv = People.convOf(st, p);
        if (contacts.containsKey(conv)) continue;
        String alias = p.optString("chatAlias", "");
        if (alias.isEmpty()) alias = p.optString("name", "");
        JSONObject c;
        if (conv.startsWith("@")) {
          c = new JSONObject().put("conv", conv).put("nick", conv.substring(1)).put("name", slice(AccountCrypto.jsTrim((alias.isEmpty() ? conv : alias).split("@", -1)[0]), 60));
        } else {
          c = new JSONObject().put("conv", conv).put("name", slice(alias.isEmpty() ? "Contacto" : alias, 60));
          if (p.has("publicKey")) c.put("publicKey", p.optString("publicKey"));
        }
        contacts.put(conv, c);
      }
      for (JSONObject c : contacts.values()) {
        String fp = contactFp(c);
        if (!fp.equals(contactsSeen.optString(c.getString("conv"), null)) || force) {
          contactsSeen.put(c.getString("conv"), fp);
          append("contact.put", c, now);
          n++;
        }
      }
      // Only a contact this device actually had can be deleted from here. One learned through sync whose devices are
      // not resolved yet (relay down, lookup throttled) is not a deletion: keep it and retry the lookup.
      JSONObject held = s.optJSONObject("held");
      if (held == null) {
        held = new JSONObject();
        s.put("held", held);
      }
      for (String conv : contacts.keySet()) held.put(conv, 1);
      List<String> convs = new ArrayList<>();
      for (Iterator<String> it = contactsSeen.keys(); it.hasNext(); ) convs.add(it.next());
      for (String conv : convs) {
        if (contacts.containsKey(conv)) continue;
        if (held.optInt(conv, 0) != 0) {
          contactsSeen.remove(conv);
          held.remove(conv);
          append("contact.del", new JSONObject().put("conv", conv), now);
          n++;
        } else if (conv.startsWith("@")) h.addPerson(conv.substring(1));
      }
      n += scanGroups(force) + scanChannels(force);
      if (n > 0) h.saveSync();
      return n;
    }
  }

  // ---- groups and channels (docs/sync.md §4) ---------------------------------------------------------

  // Groups mirror by reference only: id, version, status, blocked. The chain and the keys never enter the log (it is
  // plaintext at rest and other devices pass it on); they travel sealed as group.state/group.key (Groups.syncOwn).
  static String groupFp(JSONObject g) {
    JSONObject head = g.optJSONObject("head");
    return (head == null ? 0 : head.optLong("version", 0)) + "|" + g.optString("status", "") + "|" + (g.optBoolean("blocked") ? 1 : 0);
  }

  private static JSONObject sub(JSONObject o, String key) throws Exception {
    JSONObject x = o.optJSONObject(key);
    if (x == null) {
      x = new JSONObject();
      o.put(key, x);
    }
    return x;
  }

  private JSONArray arrayOf(String key) throws Exception {
    JSONArray a = h.state().optJSONArray(key);
    if (a == null) {
      a = new JSONArray();
      h.state().put(key, a);
    }
    return a;
  }

  private static JSONObject byId(JSONArray a, String id) {
    for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null && id.equals(a.optJSONObject(i).optString("id"))) return a.optJSONObject(i);
    return null;
  }

  private static boolean hasKey(JSONObject g) {
    JSONObject head = g.optJSONObject("head"), secrets = g.optJSONObject("secrets");
    return head != null && secrets != null && !secrets.optString(String.valueOf(head.optLong("epoch")), "").isEmpty();
  }

  /** Same rules as contacts: a changed group is logged as group.ref; only a group this device had is logged as deleted. */
  int scanGroups(boolean force) throws Exception {
    JSONObject s = s(), seenGroups = sub(s, "groups"), held = sub(s, "heldGroups"), want = s.optJSONObject("groupWant");
    JSONArray list = h.state().optJSONArray("groups");
    Set<String> present = new HashSet<>();
    int n = 0;
    long now = h.now();
    for (int i = 0; list != null && i < list.length(); i++) {
      JSONObject g = list.optJSONObject(i);
      if (g == null || !g.optString("id").matches(HEX64) || g.optJSONObject("head") == null) continue;
      String id = g.getString("id");
      present.add(id);
      held.put(id, 1);
      String fp = groupFp(g);
      if (!fp.equals(seenGroups.optString(id, null)) || force) {
        seenGroups.put(id, fp);
        append("group.ref", new JSONObject().put("gid", id).put("version", g.getJSONObject("head").optLong("version", 0)).put("status", g.optString("status", "")).put("blocked", g.optBoolean("blocked")), now);
        n++;
      }
      JSONObject w = want == null ? null : want.optJSONObject(id);
      if (w != null && (g.optBoolean("blocked") || !LIVE.contains(g.optString("status")) || (hasKey(g) && g.getJSONObject("head").optLong("version") >= w.optLong("v")))) want.remove(id);
    }
    List<String> ids = new ArrayList<>();
    for (Iterator<String> it = seenGroups.keys(); it.hasNext(); ) ids.add(it.next());
    for (String id : ids) {
      if (present.contains(id) || held.optInt(id, 0) == 0) continue;
      long version = 0;
      try {
        version = Long.parseLong(seenGroups.optString(id).split("\\|", -1)[0]);
      } catch (Exception ignored) {
      }
      JSONArray gone = h.state().optJSONArray("groupGone");
      for (int i = 0; gone != null && i < gone.length(); i++) {
        JSONObject x = gone.optJSONObject(i);
        if (x != null && id.equals(x.optString("id"))) version = Math.max(version, x.optLong("version", 0));
      }
      append("group.del", new JSONObject().put("gid", id).put("version", version), now);
      seenGroups.remove(id);
      held.remove(id);
      n++;
    }
    return n;
  }

  static String slice(String v, int n, boolean trim) {
    return slice(trim ? AccountCrypto.jsTrim(v) : v, n);
  }

  /** cleanRoomId() of core/rooms.js. */
  static String roomId(String v) {
    String s = java.text.Normalizer.normalize(String.valueOf(v == null ? "" : v).toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFD).replaceAll("[^a-z0-9_-]", "");
    return slice(s, 40);
  }

  private static String text(Object v, int max) {
    return slice(String.valueOf(v == null || v == JSONObject.NULL ? "" : v).replaceAll("[\\u0000-\\u001f\\u007f]", " "), max, true);
  }

  /** cleanRooms() of core/rooms.js: at most 30, ids unique. */
  static JSONArray cleanRooms(JSONArray in) throws Exception {
    JSONArray out = new JSONArray();
    Set<String> seen = new HashSet<>();
    for (int i = 0; in != null && i < in.length() && out.length() < 30; i++) {
      JSONObject r = in.optJSONObject(i);
      if (r == null) continue;
      String name = text(r.opt("name"), 40);
      Object rawId = r.opt("id");
      String id = roomId(rawId == null || rawId == JSONObject.NULL || "".equals(rawId) || Boolean.FALSE.equals(rawId) ? name : String.valueOf(rawId));
      if (id.isEmpty() || name.isEmpty() || !seen.add(id)) continue;
      JSONObject o = new JSONObject().put("id", id).put("name", name);
      Object topic = r.opt("topic");
      if (topic != null && topic != JSONObject.NULL && !"".equals(topic) && !Boolean.FALSE.equals(topic)) o.put("topic", text(topic, 120));
      out.put(o);
    }
    return out;
  }

  /** The channels a device hosts that its other devices mirror: not Privado, not the per-device Vía Messenger. */
  static boolean hosted(JSONObject c) {
    return c != null && !c.has("remote") && !"personal".equals(c.optString("id")) && !c.optBoolean("systemGeneral") && c.optString("id").matches(CHANNEL_ID);
  }

  /**
   * What my other devices learn about a channel this device hosts. Never its public link token, hooks (webhook URLs),
   * bridges, members, permissions, recent actions or agents: they ask the host, which checks them.
   */
  static JSONObject channelDescriptor(String host, JSONObject c) throws Exception {
    String color = c.optString("color", "");
    long at = c.optLong("updatedAt", 0) != 0 ? c.optLong("updatedAt", 0) : c.optLong("createdAt", 0);
    return new JSONObject()
        .put("host", host).put("channelId", c.getString("id")).put("name", slice(c.optString("name", ""), 60)).put("description", slice(c.optString("description", ""), 200))
        .put("color", COLORS.contains(color) ? color : "blue").put("visibility", "public".equals(c.optString("visibility")) ? "public" : "private")
        .put("broadcastMode", !Boolean.FALSE.equals(c.opt("broadcastMode"))).put("rooms", cleanRooms(c.optJSONArray("rooms"))).put("at", at);
  }

  static String channelFp(JSONObject d) throws Exception {
    return AccountCrypto.canonical(new JSONObject(d.toString()).put("at", 0));
  }

  /** remoteId() of core/channels.js: the local id of a channel hosted by `owner` (its peer id here). */
  static String channelLocalId(String owner, String channelId) {
    return "remote_" + AccountCrypto.sha256Hex((owner + "\n" + channelId).getBytes(java.nio.charset.StandardCharsets.UTF_8)).substring(0, 32);
  }

  /** Only the device that hosts a channel logs it (channel.put / channel.del); the others keep a stub that asks it. */
  int scanChannels(boolean force) throws Exception {
    JSONObject s = s(), seenChannels = sub(s, "channels"), held = sub(s, "heldChannels");
    String me = h.me();
    JSONArray list = h.state().optJSONArray("channels");
    Set<String> present = new HashSet<>();
    int n = 0;
    long now = h.now();
    for (int i = 0; list != null && i < list.length(); i++) {
      JSONObject c = list.optJSONObject(i);
      if (!hosted(c)) continue;
      JSONObject d = channelDescriptor(me, c);
      String key = me + "|" + c.getString("id"), fp = channelFp(d);
      present.add(key);
      held.put(key, 1);
      if (!fp.equals(seenChannels.optString(key, null)) || force) {
        seenChannels.put(key, fp);
        append("channel.put", d, now);
        n++;
      }
    }
    List<String> keys = new ArrayList<>();
    for (Iterator<String> it = seenChannels.keys(); it.hasNext(); ) keys.add(it.next());
    for (String key : keys) {
      if (!key.startsWith(me + "|") || present.contains(key)) continue;
      if (held.optInt(key, 0) != 0) {
        append("channel.del", new JSONObject().put("host", me).put("channelId", key.substring(me.length() + 1)), now);
        n++;
      }
      seenChannels.remove(key);
      held.remove(key);
    }
    return n;
  }

  static String devOf(JSONObject peer) {
    try {
      String k = peer == null ? "" : peer.optString("publicKey", "");
      return k.isEmpty() ? "" : AccountCrypto.keyId(k);
    } catch (Exception e) {
      return "";
    }
  }

  /** The peer that is that device of my account here (an old LAN pairing keeps its own id), else the device id. */
  String ownerOf(String dev) {
    for (JSONObject p : ownDevices()) if (dev.equals(devOf(p))) return p.optString("id");
    return dev;
  }

  /**
   * group.ref: a group one of my devices holds. If I do not hold it (its first envelope was lost, or dropped here) or lack
   * its key, I ask that device to send it again (want → resend()). The signed chain is what counts: a ref never moves my
   * copy, and a group.del older than the version I hold loses, like a groupGone tombstone.
   */
  void applyGroup(JSONObject entry, JSONObject d) throws Exception {
    JSONObject s = s(), seenGroups = sub(s, "groups");
    String gid = d.opt("gid") instanceof String ? d.getString("gid") : "";
    if (!gid.matches(HEX64) || !safeInt(d.opt("version")) || d.getLong("version") < 0) return;
    long version = d.getLong("version");
    JSONArray list = arrayOf("groups");
    JSONObject g = byId(list, gid);
    if ("group.del".equals(entry.getString("op"))) {
      if (g != null && g.getJSONObject("head").optLong("version", 0) > version) return;
      if (g != null) {
        JSONArray kept = new JSONArray();
        for (int i = 0; i < list.length(); i++) if (list.opt(i) != g) kept.put(list.opt(i));
        h.state().put("groups", kept);
      }
      JSONArray gone = arrayOf("groupGone");
      boolean have = false;
      for (int i = 0; i < gone.length(); i++) {
        JSONObject x = gone.optJSONObject(i);
        if (x != null && gid.equals(x.optString("id")) && x.optLong("version") >= version) have = true;
      }
      if (!have) {
        gone.put(new JSONObject().put("id", gid).put("version", version));
        if (gone.length() > 200) {
          JSONArray keep = new JSONArray();
          for (int i = gone.length() - 200; i < gone.length(); i++) keep.put(gone.get(i));
          h.state().put("groupGone", keep);
        }
      }
      seenGroups.remove(gid);
      if (s.optJSONObject("heldGroups") != null) s.getJSONObject("heldGroups").remove(gid);
      if (s.optJSONObject("groupWant") != null) s.getJSONObject("groupWant").remove(gid);
      return;
    }
    if (!"group.ref".equals(entry.getString("op"))) return;
    String status = d.opt("status") == null || d.opt("status") == JSONObject.NULL ? "" : String.valueOf(d.opt("status"));
    boolean blocked = Boolean.TRUE.equals(d.opt("blocked"));
    if (g != null) {
      boolean clean = groupFp(g).equals(seenGroups.optString(gid, null)); // nothing of mine waiting to be logged
      if (blocked) g.put("blocked", true);
      if ("left".equals(status) && "removed".equals(g.optString("status")) && g.getJSONObject("head").optLong("version") == version) g.put("status", "left");
      if (!g.optBoolean("blocked") && LIVE.contains(g.optString("status")) && !hasKey(g)) want(gid, version, entry.getString("dev"));
      if (clean) seenGroups.put(gid, groupFp(g)); // what I hold: a different version here is not an echo
      return;
    }
    boolean gone = false;
    JSONArray tomb = h.state().optJSONArray("groupGone");
    for (int i = 0; tomb != null && i < tomb.length(); i++) {
      JSONObject x = tomb.optJSONObject(i);
      if (x != null && gid.equals(x.optString("id")) && x.optLong("version") >= version) gone = true;
    }
    if (!gone && !blocked && LIVE.contains(status)) want(gid, version, entry.getString("dev"));
    seenGroups.put(gid, version + "|" + status + "|" + (blocked ? 1 : 0));
  }

  void want(String gid, long version, String dev) throws Exception {
    JSONObject w = sub(s(), "groupWant");
    if (!w.has(gid) && w.length() >= WANT_MAX) return;
    JSONObject x = w.optJSONObject(gid);
    if (x == null) {
      x = new JSONObject().put("v", 0).put("devs", new JSONArray());
      w.put(gid, x);
    }
    x.put("v", Math.max(x.optLong("v"), version));
    JSONArray devs = x.optJSONArray("devs");
    if (devs == null) devs = new JSONArray();
    boolean known = false;
    for (int i = 0; i < devs.length(); i++) if (dev.equals(devs.optString(i))) known = true;
    if (dev.matches(HEX64) && !known) {
      devs.put(dev);
      JSONArray last = new JSONArray();
      for (int i = Math.max(0, devs.length() - 5); i < devs.length(); i++) last.put(devs.get(i));
      devs = last;
    }
    x.put("devs", devs);
  }

  /** The groups to ask this device for: those it announced. Only while I can take them in (no @nick = no groups). */
  JSONArray wantFrom(JSONObject peer) throws Exception {
    JSONArray out = new JSONArray();
    String dev = devOf(peer);
    JSONObject ci = h.state().optJSONObject("chatIdentity"), w = s().optJSONObject("groupWant");
    if (dev.isEmpty() || w == null || ci == null || AccountCrypto.jsTrim(ci.optString("handle", "")).isEmpty()) return out;
    for (Iterator<String> it = w.keys(); it.hasNext() && out.length() < WANT_ASK; ) {
      String gid = it.next();
      JSONObject x = w.optJSONObject(gid);
      JSONArray devs = x == null ? null : x.optJSONArray("devs");
      for (int i = 0; devs != null && i < devs.length(); i++)
        if (dev.equals(devs.optString(i))) {
          out.put(gid);
          break;
        }
    }
    return out;
  }

  /**
   * Another device of mine lacks these groups (or their key): forget that syncOwn() sent them to it, so the whole chain
   * and the current key go again, sealed (docs/groups.md §8). At most every RESEND_MS per group and device.
   */
  int resend(JSONObject peer, JSONArray gids) throws Exception {
    String dev = devOf(peer);
    if (dev.isEmpty() || gids == null) return 0;
    int n = 0;
    long now = h.now();
    synchronized (h.lock()) {
      JSONArray list = h.state().optJSONArray("groups");
      for (int i = 0; i < Math.min(gids.length(), WANT_ASK); i++) {
        String gid = gids.opt(i) instanceof String ? gids.getString(i) : "";
        JSONObject g = gid.matches(HEX64) ? byId(list, gid) : null;
        if (g == null || g.optBoolean("blocked") || !LIVE.contains(g.optString("status"))) continue;
        JSONObject sent = g.optJSONObject("ownSent");
        long at = sent == null ? 0 : sent.optLong(dev, 0);
        if (at != 0 && now - at < RESEND_MS) continue;
        if (at != 0) sent.remove(dev);
        n++;
      }
      if (n > 0) h.saveState();
    }
    if (n > 0) h.groupsResend();
    return n;
  }

  /** channel.put / channel.del: only from the device that hosts the channel, about its own channel. */
  void applyChannel(JSONObject entry, JSONObject d) throws Exception {
    String host = d.opt("host") instanceof String ? d.getString("host") : "", channelId = d.opt("channelId") instanceof String ? d.getString("channelId") : "";
    if (!host.matches(HEX64) || !host.equals(entry.getString("dev")) || host.equals(h.me()) || !channelId.matches(CHANNEL_ID)) return;
    // A host I know as someone else's device is not mine: no stub that would ask a contact for a channel.
    JSONArray peers = People.peers(h.state());
    for (int i = 0; i < peers.length(); i++) {
      JSONObject p = peers.optJSONObject(i);
      if (p != null && (host.equals(p.optString("id")) || host.equals(devOf(p))) && !People.isOwn(h.state(), p)) return;
    }
    String key = host + "|" + channelId, owner = ownerOf(host);
    JSONObject seenChannels = sub(s(), "channels");
    if ("channel.del".equals(entry.getString("op"))) {
      Set<String> ids = new HashSet<>();
      for (String o : new String[] {owner, host}) if (o.matches(CHANNEL_ID)) ids.add(channelLocalId(o, channelId));
      JSONArray list = arrayOf("channels"), kept = new JSONArray();
      for (int i = 0; i < list.length(); i++) {
        JSONObject c = list.optJSONObject(i);
        if (c != null && c.has("remote") && ids.contains(c.optString("id"))) continue;
        kept.put(list.opt(i));
      }
      if (kept.length() != list.length()) h.state().put("channels", kept);
      seenChannels.remove(key);
      return;
    }
    if ("channel.put".equals(entry.getString("op")) && mirrorChannel(owner, d)) seenChannels.put(key, channelFp(d));
  }

  /**
   * A channel hosted by another device of my account: a stub like an accepted invitation, without asking, since the host
   * lets my devices in by its signed map (Channels.authorize). Only what the descriptor carries, cleaned; the rest comes
   * from the host's catalog (Channels.sync). Same as mirror() in core/channels.js.
   */
  boolean mirrorChannel(String owner, JSONObject d) throws Exception {
    String channelId = d.optString("channelId"), name = slice(d.optString("name", ""), 60, true);
    if (!channelId.matches(CHANNEL_ID) || name.isEmpty() || !owner.matches(CHANNEL_ID)) return false;
    String localId = channelLocalId(owner, channelId), color = d.optString("color", "");
    JSONArray list = arrayOf("channels");
    JSONObject c = byId(list, localId);
    if (c != null && !c.has("remote")) return false;
    if (c == null) {
      JSONObject peer = People.peerById(h.state(), owner);
      String ownerName = peer == null ? "" : slice(peer.optString("name", ""), 60, true);
      c = new JSONObject().put("id", localId).put("members", new JSONArray())
          .put("remote", new JSONObject().put("ownerId", owner).put("channelId", channelId).put("ownerName", ownerName.isEmpty() ? "Mi equipo" : ownerName).put("active", true).put("online", false))
          .put("catalog", new JSONObject().put("files", new JSONArray()).put("messages", new JSONArray()).put("members", new JSONArray()))
          .put("createdAt", h.now());
      list.put(c);
    }
    c.put("name", name).put("description", slice(d.optString("description", ""), 200, true)).put("color", COLORS.contains(color) ? color : "blue")
        .put("visibility", "public".equals(d.optString("visibility")) ? "public" : "private").put("broadcastMode", !Boolean.FALSE.equals(d.opt("broadcastMode")))
        .put("rooms", cleanRooms(d.optJSONArray("rooms")));
    c.getJSONObject("remote").put("active", true).put("mirror", true);
    JSONArray invites = h.state().optJSONArray("channelInvites");
    if (invites != null && byId(invites, localId) != null) {
      JSONArray kept = new JSONArray();
      for (int i = 0; i < invites.length(); i++) if (invites.optJSONObject(i) == null || !localId.equals(invites.optJSONObject(i).optString("id"))) kept.put(invites.opt(i));
      h.state().put("channelInvites", kept);
    }
    h.channelSync(localId);
    return true;
  }

  // Group conversations (docs/groups.md §8) mirror like chats: their messages are keyed by the id all copies share.
  static boolean isGroupMsg(JSONObject m) {
    String g = m.optString("groupId", "");
    return !g.isEmpty() && m.optString("peerId").equals("group:" + g);
  }

  /** 'group:<64 hex>' → the group id, else "". */
  static String groupOf(String conv) {
    return conv.matches("group:[a-f0-9]{64}") ? conv.substring(6) : "";
  }

  private static boolean mine(JSONObject m, String conv, String gid) {
    if (m == null) return false;
    String group = groupOf(conv);
    return (group.isEmpty() ? m.optBoolean("direct") : group.equals(m.optString("groupId"))) && m.optString("peerId").equals(conv) && gidOf(m).equals(gid);
  }

  private static JSONObject find(JSONArray msgs, String conv, String gid) {
    for (int i = 0; i < msgs.length(); i++) if (mine(msgs.optJSONObject(i), conv, gid)) return msgs.optJSONObject(i);
    return null;
  }

  /** apply(entry): makes one remote entry true here (idempotent). Returns true when messages need re-sorting. */
  boolean apply(JSONObject entry, List<String> drop) throws Exception {
    JSONObject st = h.state(), s = s(), known = s.getJSONObject("known");
    JSONObject d = entry.optJSONObject("data");
    if (d == null) return false;
    if (entry.getString("op").startsWith("group.")) {
      applyGroup(entry, d);
      return false;
    }
    if (entry.getString("op").startsWith("channel.")) {
      applyChannel(entry, d);
      return false;
    }
    String conv = d.opt("conv") == null || d.opt("conv") == JSONObject.NULL ? "" : String.valueOf(d.opt("conv"));
    if (conv.isEmpty()) return false;
    JSONArray msgs = People.messages(st);
    String gid = d.opt("gid") instanceof String ? d.getString("gid") : String.valueOf(d.opt("gid"));
    switch (entry.getString("op")) {
      case "msg.put": {
        if (!(d.opt("gid") instanceof String) || find(msgs, conv, gid) != null) return false;
        boolean out = "out".equals(d.optString("dir"));
        String group = groupOf(conv);
        if (conv.startsWith("group:") && group.isEmpty()) return false;
        String kind = d.optString("kind");
        long at = d.opt("at") instanceof Number && ((Number) d.opt("at")).longValue() != 0 ? ((Number) d.opt("at")).longValue() : entry.getLong("at");
        JSONObject m;
        if (!group.isEmpty()) m = new JSONObject().put("id", UUID.randomUUID().toString()).put("remoteId", gid).put("groupId", group).put("direct", false);
        else {
          m = new JSONObject().put("id", out ? gid : UUID.randomUUID().toString()).put("direct", true);
          if (!out) m.put("remoteId", gid);
        }
        m.put("peerId", conv).put("channelId", "personal").put("direction", out ? "out" : "in")
            .put("text", slice(d.optString("text", ""), 20000)).put("kind", "decision".equals(kind) || "sticky".equals(kind) ? kind : "chat")
            .put("author", slice(d.optString("author", ""), 120)).put("at", at);
        if (out) m.put("status", "delivered");
        if (d.optJSONObject("replyTo") != null) m.put("replyTo", d.getJSONObject("replyTo"));
        if (d.optLong("readAt", 0) != 0) m.put("readAt", d.optLong("readAt")).put("receiptSent", true);
        m.put("synced", true);
        msgs.put(m);
        known.put(conv + "|" + gid, new JSONObject().put("r", reactFp(m)).put("read", m.has("readAt") ? 1 : 0));
        return true;
      }
      case "msg.del": {
        JSONArray kept = new JSONArray();
        boolean removed = false;
        for (int i = 0; i < msgs.length(); i++) {
          JSONObject m = msgs.optJSONObject(i);
          if (!removed && mine(m, conv, gid)) {
            removed = true;
            continue;
          }
          kept.put(m);
        }
        if (removed) st.put("messages", kept);
        known.remove(conv + "|" + gid);
        return false;
      }
      case "msg.react": {
        JSONObject m = find(msgs, conv, gid);
        if (m == null) return false;
        JSONObject r = d.optJSONObject("reactions");
        if (r != null && r.length() > 0) m.put("reactions", new JSONObject(r.toString()));
        else m.remove("reactions");
        JSONObject k = known.optJSONObject(conv + "|" + gid);
        if (k != null) k.put("r", reactFp(m));
        return false;
      }
      case "msg.read": {
        JSONObject m = find(msgs, conv, gid);
        if (m == null || m.optLong("readAt", 0) != 0) return false;
        m.put("readAt", entry.getLong("at")).put("receiptSent", true); // the device that read it sends the receipt
        JSONObject k = known.optJSONObject(conv + "|" + gid);
        if (k != null) k.put("read", 1);
        return false;
      }
      case "contact.put": {
        s.getJSONObject("contacts").put(conv, contactFp(d));
        if (conv.startsWith("@")) {
          if (People.devicesOf(st, conv).isEmpty()) h.addPerson(conv.substring(1));
        } else if (!d.optString("publicKey", "").isEmpty() && People.peerById(st, conv) == null) {
          People.peers(st).put(new JSONObject()
              .put("id", conv).put("name", slice(d.optString("name", "").isEmpty() ? "Contacto" : d.optString("name"), 60))
              .put("chatAlias", slice(d.optString("name", ""), 60)).put("publicKey", d.getString("publicKey"))
              .put("fingerprint", "").put("host", "").put("port", 0).put("addedAt", h.now()));
        }
        return false;
      }
      case "contact.del": {
        s.getJSONObject("contacts").remove(conv);
        if (s.optJSONObject("held") != null) s.getJSONObject("held").remove(conv);
        for (JSONObject p : People.devicesOf(st, conv)) if (!People.isOwn(st, p)) drop.add(p.optString("id"));
        return false;
      }
      default:
        return false;
    }
  }

  int ingest(JSONArray entries) throws Exception {
    return ingest(entries, null, null);
  }

  /**
   * ingest(entries, floor, from): log + apply; saves and notifies when something arrived. `from`: the device they came
   * from. If its log was trimmed and I had to skip ahead (floor), it is asked to log its contacts, groups and channels
   * again: what it logged before the trim would never reach me otherwise.
   */
  int ingest(JSONArray entries, JSONObject floor, JSONObject from) throws Exception {
    List<String> drop = new ArrayList<>();
    int n;
    synchronized (h.lock()) {
      JSONObject seen = new JSONObject(s().getJSONObject("seen").toString());
      List<JSONObject> fresh = ingestLog(entries, floor);
      for (int i = 0; from != null && i < fresh.size(); i++) {
        JSONObject e = fresh.get(i);
        if ((i == 0 || !fresh.get(i - 1).getString("dev").equals(e.getString("dev"))) && e.getLong("seq") > seen.optLong(e.getString("dev"), 0) + 1) askReemit.add(from.optString("id"));
      }
      boolean sort = false;
      for (JSONObject e : fresh) {
        try {
          sort |= apply(e, drop);
        } catch (Exception ignored) {
        }
      }
      if (sort) {
        JSONArray msgs = People.messages(h.state());
        List<JSONObject> list = new ArrayList<>();
        for (int i = 0; i < msgs.length(); i++) if (msgs.optJSONObject(i) != null) list.add(msgs.getJSONObject(i));
        list.sort(Comparator.comparingLong(m -> m.optLong("at", 0))); // stable, like Array.prototype.sort
        h.state().put("messages", new JSONArray(list));
      }
      n = fresh.size();
      if (n > 0) {
        h.saveSync();
        h.saveState();
      }
    }
    for (String id : drop) h.dropPeer(id);
    if (n > 0 || !drop.isEmpty()) h.changed();
    return n;
  }

  /** serve(peer, p): only for my own devices; take what they pushed, answer with what they lack. */
  JSONObject serve(JSONObject peer, JSONObject p) throws Exception {
    boolean own;
    synchronized (h.lock()) {
      own = People.isOwn(h.state(), peer);
    }
    if (!own) throw new SecurityException("Operación no permitida.");
    if (p != null && Boolean.TRUE.equals(p.opt("reemit"))) reemit = true; // it skipped ahead of my trimmed log
    scan();
    if (p != null) ingest(p.optJSONArray("entries"), p.optJSONObject("floor"), peer);
    if (p != null && p.optJSONArray("want") != null) resend(peer, p.getJSONArray("want"));
    JSONObject have = p == null ? null : p.optJSONObject("have");
    if (have != null) peerSeen.put(peer.optString("id"), have);
    int limit = p == null ? 0 : (int) num(p, "limit");
    synchronized (h.lock()) {
      return since(have == null ? new JSONObject() : have, limit > 0 ? limit : LIMIT);
    }
  }

  /** roundWith(peer): push what it lacks and pull what I lack, until both are even. */
  void roundWith(JSONObject peer) {
    String id = peer.optString("id");
    if (!busy.add(id)) return;
    lastRound.put(id, h.now());
    try {
      for (int i = 0; i < 50; i++) {
        JSONObject body;
        JSONArray push;
        boolean again = askReemit.contains(id);
        synchronized (h.lock()) {
          JSONObject out = since(peerSeen.getOrDefault(id, new JSONObject()), LIMIT);
          push = out.getJSONArray("entries");
          body = new JSONObject().put("have", new JSONObject(s().getJSONObject("seen").toString())).put("entries", push);
          if (out.optJSONObject("floor") != null) body.put("floor", out.getJSONObject("floor"));
          JSONArray want = i == 0 ? wantFrom(peer) : new JSONArray();
          if (want.length() > 0) body.put("want", want);
          if (again) body.put("reemit", true);
        }
        JSONObject r = h.request(peer, "account.sync", body);
        if (again) askReemit.remove(id);
        if (r != null && r.optJSONObject("seen") != null) peerSeen.put(id, r.getJSONObject("seen"));
        ingest(r == null ? null : r.optJSONArray("entries"), r == null ? null : r.optJSONObject("floor"), peer);
        boolean more = r != null && r.optBoolean("more");
        boolean behind;
        synchronized (h.lock()) {
          behind = push.length() > 0 && since(peerSeen.getOrDefault(id, new JSONObject()), LIMIT).getJSONArray("entries").length() > 0;
        }
        if (!more && !behind) break;
      }
      boxedSeen.remove(id);
    } catch (Exception e) {
      try {
        boxFor(peer);
      } catch (Exception ignored) {
      }
    } finally {
      busy.remove(id);
    }
  }

  final Map<String, JSONObject> boxedSeen = new ConcurrentHashMap<>();

  /**
   * My other device is off: leave what it lacks in its relay mailbox (one envelope per round, ~30 KB of log), so it
   * catches up when it connects even if this device is off by then. boxedSeen assumes earlier envelopes arrive.
   */
  void boxFor(JSONObject peer) throws Exception {
    if (!h.online()) return;
    String id = peer.optString("id");
    JSONObject base = new JSONObject(peerSeen.getOrDefault(id, new JSONObject()).toString());
    JSONObject boxed = boxedSeen.get(id);
    if (boxed != null) for (Iterator<String> it = boxed.keys(); it.hasNext(); ) {
      String dev = it.next();
      base.put(dev, Math.max(num(base, dev), boxed.optLong(dev)));
    }
    JSONArray entries;
    JSONObject body;
    synchronized (h.lock()) {
      JSONObject out = since(base, LIMIT);
      entries = out.getJSONArray("entries");
      if (entries.length() == 0) return;
      body = new JSONObject().put("have", new JSONObject(s().getJSONObject("seen").toString())).put("entries", entries);
      if (out.optJSONObject("floor") != null) body.put("floor", out.getJSONObject("floor"));
    }
    h.deposit(peer, "account.sync", body);
    for (int i = 0; i < entries.length(); i++) {
      JSONObject e = entries.getJSONObject(i);
      base.put(e.getString("dev"), Math.max(num(base, e.getString("dev")), e.getLong("seq")));
    }
    boxedSeen.put(id, base);
  }

  /** tick(): scan (at most every 2 s); rounds with own devices right away on changes, else every 30 s. */
  void tick() {
    long now = h.now();
    if (now - lastScan < 2000) return;
    lastScan = now;
    int changed;
    try {
      changed = scan();
    } catch (Exception e) {
      return;
    }
    if (!h.online()) return;
    List<JSONObject> own;
    synchronized (h.lock()) {
      own = ownDevices();
    }
    for (JSONObject peer : own) {
      String id = peer.optString("id");
      long last = lastRound.getOrDefault(id, 0L);
      boolean reachable = h.lastSeen(id) > now - 90000;
      boolean due = now - last > (changed > 0 ? 0 : 30000);
      if (due && (reachable || now - last > 120000)) h.async(() -> roundWith(peer));
    }
  }
}
