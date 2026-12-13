package app.via.android;

import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Conversation = person (docs/sync.md §1, core/chat.js): a contact with @nick is ONE chat ('@nick') whatever device it
 * writes from; my own devices (keys in MY verified signed device map) and contacts without @nick stay one chat per
 * device. Nothing a peer says about itself (ownDevice, via.nick) makes it one of mine (security review C1/C2).
 * Pure: works on the persisted state object ({ peers, messages, chatIdentity, chatPreferences }), no Android classes.
 */
final class People {
  private People() {}

  static final long FAN_MS = 86_400_000L;

  static JSONArray peers(JSONObject state) {
    JSONArray a = state.optJSONArray("peers");
    return a == null ? new JSONArray() : a;
  }

  static JSONArray messages(JSONObject state) {
    JSONArray a = state.optJSONArray("messages");
    if (a == null) {
      a = new JSONArray();
      try {
        state.put("messages", a);
      } catch (Exception ignored) {
      }
    }
    return a;
  }

  static String cleanNick(String n) {
    return String.valueOf(n == null ? "" : n).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
  }

  static String myNick(JSONObject state) {
    JSONObject id = state.optJSONObject("chatIdentity");
    return cleanNick(id == null ? "" : id.optString("handle", ""));
  }

  static String nickOf(JSONObject peer) {
    JSONObject via = peer == null ? null : peer.optJSONObject("via");
    return cleanNick(via == null ? "" : via.optString("nick", ""));
  }

  /** This device's SPKI (base64), set when the identity loads; it is never one of "my other devices". */
  static volatile String selfKey = "";

  private static final Object OWN_LOCK = new Object();
  private static JSONObject ownSigned;
  private static String ownSelf;
  private static long ownVersion = -1;
  private static Set<String> ownKeySet = Collections.emptySet();

  /**
   * ownKeys(): the Ed25519 keys of my signed device map (state.account.signed, stored only after verification
   * against my account key), minus this device's key. Mirrors core/chat.js ownKeys().
   */
  static Set<String> ownKeys(JSONObject state) {
    JSONObject a = state == null ? null : state.optJSONObject("account");
    JSONObject signed = a == null ? null : a.optJSONObject("signed");
    JSONObject map = signed == null ? null : signed.optJSONObject("map");
    long v = map == null ? 0 : map.optLong("version", 0);
    String mine = selfKey == null ? "" : selfKey;
    synchronized (OWN_LOCK) {
      if (signed == ownSigned && v == ownVersion && mine.equals(ownSelf)) return ownKeySet;
      Set<String> keys = new HashSet<>();
      JSONArray devs = map == null ? null : map.optJSONArray("devices");
      for (int i = 0; devs != null && i < devs.length(); i++) {
        JSONObject d = devs.optJSONObject(i);
        if (d == null || !"ed25519".equals(d.optString("alg"))) continue;
        try {
          String k = AccountCrypto.spkiB64(d.optString("key"));
          if (!k.isEmpty() && !k.equals(mine)) keys.add(k);
        } catch (Exception ignored) {
        }
      }
      ownSigned = signed;
      ownVersion = v;
      ownSelf = mine;
      ownKeySet = keys;
      return keys;
    }
  }

  /** One of my devices = its key is in my verified signed device map (never ownDevice / via.nick). */
  static boolean isOwn(JSONObject state, JSONObject peer) {
    if (peer == null || peer.optString("publicKey").isEmpty()) return false;
    try {
      String k = AccountCrypto.spkiB64(peer.optString("publicKey"));
      return !k.isEmpty() && ownKeys(state).contains(k);
    } catch (Exception e) {
      return false;
    }
  }

  /** A peer claiming my own @nick without being in my map stays a per-device conversation (never '@me'). */
  static String convOf(JSONObject state, JSONObject peer) {
    if (peer == null) return "";
    String n = nickOf(peer);
    return !n.isEmpty() && !n.equals(myNick(state)) && !isOwn(state, peer) ? "@" + n : peer.optString("id");
  }

  static JSONObject peerById(JSONObject state, String id) {
    JSONArray a = peers(state);
    for (int i = 0; i < a.length(); i++) {
      JSONObject p = a.optJSONObject(i);
      if (p != null && p.optString("id").equals(id)) return p;
    }
    return null;
  }

  static String convOfId(JSONObject state, String id) {
    String v = id == null ? "" : id;
    if (v.startsWith("@")) return v.toLowerCase(Locale.ROOT);
    JSONObject p = peerById(state, v);
    return p != null ? convOf(state, p) : v;
  }

  static List<JSONObject> devicesOf(JSONObject state, String conv) {
    List<JSONObject> out = new ArrayList<>();
    String c = conv == null ? "" : conv;
    if (c.startsWith("@")) {
      String n = c.substring(1).toLowerCase(Locale.ROOT);
      if (n.equals(myNick(state))) return out; // '@me' is never a person conversation (devices claiming my nick stay per-device)
      JSONArray a = peers(state);
      for (int i = 0; i < a.length(); i++) {
        JSONObject p = a.optJSONObject(i);
        if (p != null && !isOwn(state, p) && nickOf(p).equals(n)) out.add(p);
      }
      return out;
    }
    JSONObject p = peerById(state, c);
    if (p != null) out.add(p);
    return out;
  }

  /** chat.peer(id): '@nick' → first device of that person; otherwise the device itself. */
  static JSONObject peerOf(JSONObject state, String id) {
    List<JSONObject> list = devicesOf(state, id);
    return list.isEmpty() ? null : list.get(0);
  }

  /** bestDevice(conv): an online device first (online decided by the caller), else the first one. */
  static JSONObject bestDevice(JSONObject state, String conv, java.util.function.Predicate<JSONObject> online) {
    List<JSONObject> list = devicesOf(state, conv);
    for (JSONObject p : list) if (online.test(p)) return p;
    return list.isEmpty() ? null : list.get(0);
  }

  /** deliveryPeer(m): the device the message came through (m.via), else the first device of the conversation. */
  static JSONObject deliveryPeer(JSONObject state, JSONObject m) {
    List<JSONObject> list = devicesOf(state, m.optString("peerId"));
    for (JSONObject p : list) if (p.optString("id").equals(m.optString("via"))) return p;
    return list.isEmpty() ? null : list.get(0);
  }

  /** The UI sees one entry per person ('@nick') with their devices inside, plus own devices and nick-less contacts. */
  static JSONArray people(JSONObject state, JSONArray devices) throws Exception {
    JSONArray out = new JSONArray();
    Map<String, JSONObject> byNick = new HashMap<>();
    for (int i = 0; i < devices.length(); i++) {
      JSONObject d = devices.optJSONObject(i);
      if (d == null) continue;
      JSONObject stored = peerById(state, d.optString("id"));
      JSONObject peer = stored != null ? stored : d;
      String conv = convOf(state, peer);
      if (!conv.startsWith("@")) {
        if (isOwn(state, peer)) out.put(new JSONObject(d.toString()).put("ownDevice", true));
        else if (d.has("ownDevice")) {
          JSONObject c = new JSONObject(d.toString());
          c.remove("ownDevice");
          out.put(c);
        } else out.put(d);
        continue;
      }
      JSONObject person = byNick.get(conv);
      if (person == null) {
        String alias = peer.optString("chatAlias", "");
        if (alias.isEmpty()) alias = d.optString("name", "");
        if (alias.isEmpty()) alias = conv;
        String name = AccountCrypto.jsTrim(alias.split("@", -1)[0]);
        if (name.isEmpty()) name = conv;
        person = new JSONObject(d.toString())
            .put("id", conv)
            .put("name", name)
            .put("alias", name)
            .put("handle", conv.substring(1))
            .put("viaHandle", conv.substring(1))
            .put("person", true)
            .put("devices", new JSONArray());
        byNick.put(conv, person);
        out.put(person);
      }
      JSONObject dev = new JSONObject().put("id", d.optString("id")).put("name", d.optString("name")).put("platform", d.optString("platform")).put("online", d.optBoolean("online"));
      if (d.has("transport")) dev.put("transport", d.opt("transport"));
      person.getJSONArray("devices").put(dev);
      if (d.optBoolean("online") && !person.optBoolean("online")) {
        person.put("online", true);
        if (d.has("transport")) person.put("transport", d.opt("transport"));
        if (d.has("connection")) person.put("connection", d.opt("connection"));
      }
    }
    return out;
  }

  /** Signature of the peers that decide conversations: normalizeConvs only runs when it changes. */
  static String convSig(JSONObject state) {
    StringBuilder s = new StringBuilder();
    JSONArray a = peers(state);
    for (int i = 0; i < a.length(); i++) {
      JSONObject p = a.optJSONObject(i);
      if (p == null) continue;
      if (s.length() > 0) s.append('|');
      s.append(p.optString("id")).append(':').append(nickOf(p)).append(':').append(isOwn(state, p) ? 1 : 0);
    }
    return s.append('#').append(myNick(state)).toString();
  }

  /** Messages stored per device before conversations were per person move to their '@nick' chat (and back). */
  static boolean normalizeConvs(JSONObject state) throws Exception {
    boolean dirty = false;
    JSONArray msgs = messages(state);
    for (int i = 0; i < msgs.length(); i++) {
      JSONObject m = msgs.optJSONObject(i);
      if (m == null || !m.optBoolean("direct") || m.optString("peerId").isEmpty()) continue;
      String via = m.optString("via", "");
      JSONObject viaPeer = peerById(state, via.isEmpty() ? m.optString("peerId") : via);
      if (viaPeer == null) continue;
      String conv = convOf(state, viaPeer);
      if (!m.optString("peerId").equals(conv)) {
        if (via.isEmpty()) m.put("via", m.optString("peerId"));
        m.put("peerId", conv);
        dirty = true;
      }
    }
    JSONObject prefs = state.optJSONObject("chatPreferences");
    if (prefs != null) {
      List<String> ids = new ArrayList<>();
      for (Iterator<String> it = prefs.keys(); it.hasNext(); ) ids.add(it.next());
      for (String id : ids) {
        String conv = convOfId(state, id);
        if (!conv.equals(id) && !prefs.has(conv)) {
          prefs.put(conv, prefs.get(id));
          dirty = true;
        }
      }
    }
    return dirty;
  }

  // ---- fan-out --------------------------------------------------------------------------------------

  /** A message to a person with several devices records who got it: { deviceId: 0 | deliveredAt }. */
  static void startFan(JSONObject m, List<JSONObject> devices) throws Exception {
    if (devices.size() <= 1) return;
    JSONObject fan = new JSONObject();
    for (JSONObject d : devices) fan.put(d.optString("id"), 0);
    m.put("fan", fan);
  }

  /** needs(m, peer): still pending, or a fan-out copy this device has not accepted yet (for up to 24 h). */
  /** A copy left in the device's relay mailbox counts as handed over until it expires there (docs/mailbox.md). */
  static boolean boxed(JSONObject m, String peerId, long now) {
    JSONObject b = m.optJSONObject("boxed");
    return b != null && now - b.optLong(peerId, 0) < MailboxCrypto.TTL_MS;
  }

  static boolean needs(JSONObject m, String peerId, long now, boolean agentLive) {
    if (!agentLive || boxed(m, peerId, now)) return false;
    if ("pending".equals(m.optString("status"))) return true;
    JSONObject fan = m.optJSONObject("fan");
    return fan != null && fan.optLong(peerId, 0) == 0 && now - m.optLong("at", 0) < FAN_MS && !"cancelled".equals(m.optString("status"));
  }

  /** One device accepted it: the fan entry is stamped and the message is delivered (or read). */
  static void delivered(JSONObject m, String peerId, long readAt, long now) throws Exception {
    JSONObject fan = m.optJSONObject("fan");
    if (fan != null) fan.put(peerId, now);
    if ("pending".equals(m.optString("status"))) {
      m.put("status", readAt > 0 ? "read" : "delivered").put("deliveredAt", now);
      if (readAt > 0) m.put("readAt", now);
    }
  }

  /** Drops the fan record when every device has it or after 24 h. Returns true when it changed. */
  static boolean settleFan(JSONObject m, long now) {
    JSONObject fan = m.optJSONObject("fan");
    if (fan == null) return false;
    boolean all = true;
    for (Iterator<String> it = fan.keys(); it.hasNext(); ) if (fan.optLong(it.next(), 0) == 0) all = false;
    if (all || now - m.optLong("at", 0) > FAN_MS) {
      m.remove("fan");
      return true;
    }
    return false;
  }

  /** Incoming dedupe: the same wire id through any device of the person lands once in their chat. */
  static JSONObject priorIncoming(JSONObject state, String conv, String remoteId) {
    if (remoteId == null || remoteId.isEmpty()) return null;
    JSONArray msgs = messages(state);
    for (int i = 0; i < msgs.length(); i++) {
      JSONObject m = msgs.optJSONObject(i);
      if (m != null && m.optString("peerId").equals(conv) && remoteId.equals(m.optString("remoteId")) && !"out".equals(m.optString("direction"))) return m;
    }
    return null;
  }
  // ---- reactions and pins ({ self, peer }, core/chat.js) -------------------------------------------------

  private static final Set<String> SAFE_REACTIONS = new HashSet<>(Arrays.asList("👍", "❤️", "🔥", "😂", "👀", "✅"));

  private static boolean pictographic(int c) {
    return (c >= 0x1F000 && c <= 0x1FAFF) || (c >= 0x2600 && c <= 0x27BF) || (c >= 0x2300 && c <= 0x23FF) || (c >= 0x2B00 && c <= 0x2BFF)
        || (c >= 0x2190 && c <= 0x21FF) || (c >= 0x25A0 && c <= 0x25FF) || c == 0x00A9 || c == 0x00AE || c == 0x203C || c == 0x2049
        || c == 0x2122 || c == 0x2139 || c == 0x24C2 || c == 0x2934 || c == 0x2935 || c == 0x3030 || c == 0x303D || c == 0x3297 || c == 0x3299;
  }

  /** isValidReactionEmoji: one pictographic emoji with optional VS16, keycap, skin tone and ZWJ sequences. */
  static boolean validReaction(String value) {
    if (value == null) return false;
    String v = AccountCrypto.jsTrim(value);
    if (v.isEmpty() || v.length() > 24) return false;
    if (SAFE_REACTIONS.contains(v)) return true;
    int[] cps = v.codePoints().toArray();
    if (!pictographic(cps[0])) return false;
    for (int i = 1; i < cps.length; i++) {
      int c = cps[i];
      if (c == 0xFE0F || c == 0x20E3 || (c >= 0x1F3FB && c <= 0x1F3FF)) continue;
      if (c == 0x200D && i + 1 < cps.length && pictographic(cps[i + 1])) {
        i++;
        continue;
      }
      return false;
    }
    return true;
  }

  /** Older Android builds stored { emoji: count } for this device's own reaction: it becomes { self }. */
  static boolean migrateReactions(JSONObject m) throws Exception {
    JSONObject r = m.optJSONObject("reactions");
    if (r == null) return false;
    boolean legacy = false;
    for (Iterator<String> it = r.keys(); it.hasNext(); ) {
      String k = it.next();
      if (!"self".equals(k) && !"peer".equals(k)) legacy = true;
    }
    if (!legacy) return false;
    String self = r.optString("self", "");
    if (self.isEmpty()) for (Iterator<String> it = r.keys(); it.hasNext() && self.isEmpty(); ) {
      String k = it.next();
      if (!"self".equals(k) && !"peer".equals(k) && r.optInt(k, 0) > 0 && validReaction(k)) self = k;
    }
    JSONObject next = new JSONObject();
    if (!self.isEmpty()) next.put("self", self);
    if (!r.optString("peer", "").isEmpty()) next.put("peer", r.optString("peer"));
    if (next.length() > 0) m.put("reactions", next);
    else m.remove("reactions");
    return true;
  }

  /** reactMessage: the same emoji again (or an invalid one) clears my reaction. Returns my final emoji (or ""). */
  static String reactSelf(JSONObject m, String emoji) throws Exception {
    migrateReactions(m);
    String next = validReaction(emoji) ? AccountCrypto.jsTrim(emoji) : "";
    JSONObject r = m.optJSONObject("reactions");
    r = r == null ? new JSONObject() : new JSONObject(r.toString());
    if (next.isEmpty() || next.equals(r.optString("self", ""))) r.remove("self");
    else r.put("self", next);
    if (r.optString("self", "").isEmpty() && r.optString("peer", "").isEmpty()) m.remove("reactions");
    else m.put("reactions", r);
    return r.optString("self", "");
  }

  static String wireId(JSONObject m) {
    if ("out".equals(m.optString("direction"))) return m.optString("id");
    String r = m.optString("remoteId", "");
    return r.isEmpty() ? m.optString("id") : r;
  }

  private static JSONObject target(JSONObject state, JSONObject peer, String targetId) {
    String conv = convOf(state, peer);
    JSONArray msgs = messages(state);
    for (int i = 0; i < msgs.length(); i++) {
      JSONObject v = msgs.optJSONObject(i);
      if (v != null && v.optBoolean("direct") && v.optString("peerId").equals(conv) && (v.optString("id").equals(targetId) || v.optString("remoteId").equals(targetId))) return v;
    }
    return null;
  }

  /** applyRemoteReaction(peer, { id, emoji }): their reaction is m.reactions.peer. Returns true when it changed. */
  static boolean applyRemoteReaction(JSONObject state, JSONObject peer, JSONObject p) throws Exception {
    String targetId = p == null ? "" : AccountCrypto.jsTrim(p.optString("id", ""));
    if (targetId.length() > 80) targetId = targetId.substring(0, 80);
    if (targetId.isEmpty()) return false;
    String emoji = validReaction(p.optString("emoji", null)) ? AccountCrypto.jsTrim(p.optString("emoji")) : "";
    JSONObject m = target(state, peer, targetId);
    if (m == null) return false;
    migrateReactions(m);
    JSONObject r = m.optJSONObject("reactions");
    r = r == null ? new JSONObject() : new JSONObject(r.toString());
    if (!emoji.isEmpty()) r.put("peer", emoji);
    else r.remove("peer");
    if (r.optString("self", "").isEmpty() && r.optString("peer", "").isEmpty()) m.remove("reactions");
    else m.put("reactions", r);
    return true;
  }

  /** applyRemotePin(peer, { id, pinned, pinnedAt }). Returns true when it changed. */
  static boolean applyRemotePin(JSONObject state, JSONObject peer, JSONObject p, long now) throws Exception {
    String targetId = p == null ? "" : p.optString("id", "");
    if (!targetId.replace('-', '_').matches("[a-zA-Z0-9_]{1,80}") || peer == null || peer.optString("id").isEmpty()) return false;
    JSONObject m = target(state, peer, targetId);
    if (m == null) return false;
    if (p.optBoolean("pinned")) {
      Object at = p.opt("pinnedAt");
      long pinnedAt = at instanceof Number ? ((Number) at).longValue() : now;
      String by = peer.optString("chatAlias", "");
      if (by.isEmpty()) by = peer.optString("name", "");
      if (by.isEmpty()) by = "Contacto";
      m.put("pinned", true).put("pinnedAt", pinnedAt).put("pinnedBy", by.length() > 101 ? by.substring(0, 101) : by);
    } else {
      m.remove("pinned");
      m.remove("pinnedAt");
      m.remove("pinnedBy");
    }
    return true;
  }
}
