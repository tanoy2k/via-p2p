package app.via.android;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Groups (docs/groups.md), the same behaviour as core/groups.js: people-based groups that live without their creator.
 * The membership is a signed hash chain (GroupState); every device of every member gets what it needs sealed through
 * the relay mailbox, and the relay keeps the last encrypted versions of each epoch in its own slot. Each receiver
 * enforces membership and roles.
 *
 * <p>No Android classes: everything outside (state, mailbox, relay, directory) comes through {@link Host}, so the same
 * code runs in the app and in a plain-JVM interop harness. The JS core is single-threaded; here one lock (gate) plays
 * that role, and the service lock (host.lock()) is only taken for short, non-blocking state edits — never the other
 * way round, so screens that read the state under the service lock cannot deadlock with a group operation.
 *
 * <p>State: state.groups = [{ id, chain, head, hash, secrets, pendingSecrets, status, ctr, seen, replacedAt, createdAt,
 * invitedBy?, blocked? }]; messages go to state.messages with peerId 'group:&lt;id&gt;'.
 */
final class Groups {
  static final int PAGE_BYTES = 40000; // a group.state page fits in one envelope (≤ 56 000 B sealed)
  static final long MAP_TTL_MS = 10 * 60000L; // refresh a member's device map at most every 10 minutes [F8]
  static final long GRACE_MS = 7 * 86400000L; // a message may cite a version replaced up to 7 days ago (my receipt time)
  static final int SEEN_MAX = 5000; // message ids kept per device [F-7]
  static final int CTR_WINDOW = 1000; // a device's counter may arrive out of order, but not this far behind
  static final long RELAY_SYNC_MS = 5 * 60000L;
  static final int MAX_TEXT = 4000;
  static final int MAX_GROUPS = 200;

  /** What the groups module needs from the app. Blocking calls are never made while holding lock(). */
  interface Host {
    /** The service lock that guards state(). */
    Object lock();

    /** The persisted state: { groups, messages, peers, chatIdentity, account, ... }. */
    JSONObject state();

    /** Persist the state and refresh the screens. */
    void changed();

    /** This device's own signed account map for nick (signs a new version if this device is not in it). */
    JSONObject accountMap(String nick) throws Exception;

    /** This device's public key (PEM or SPKI base64). */
    String devicePublicKey();

    Ed25519PrivateKeyParameters signingKey();

    /** The directory entry { signed, ... } of @nick, or null (network, ≤ 8 s). */
    JSONObject directory(String nick);

    /** Seals op/body for one device ({ id, name, publicKey }) and leaves it in its relay mailbox. */
    void deposit(JSONObject device, String op, JSONObject body) throws Exception;

    /** One relay group frame (group.put / group.get) and its reply. */
    JSONObject groupCall(JSONObject frame) throws Exception;

    boolean online();

    /** The relay said 'groups1' in its ready caps. */
    boolean groupsCap();

    /** "Person@Device" shown as the author of my own messages. */
    String alias();

    /** The peer is one of my own devices (its key is in my verified map). */
    boolean isOwn(JSONObject peer);

    /** A notification: kind = 'group' (invitation) or 'message'. */
    void incoming(String kind, String peerId, String title, String body);
  }

  /** An error the screen shows as is (like fail() in core/http-utils.js). */
  static final class Fail extends IOException {
    final int status;

    Fail(String m, int status) {
      super(m);
      this.status = status;
    }
  }

  private static Fail fail(String m) {
    return new Fail(m, 400);
  }

  private static Fail fail(String m, int status) {
    return new Fail(m, status);
  }

  static final class Me {
    final String nick, account, key;
    final JSONObject signed;

    Me(String nick, String account, JSONObject signed, String key) {
      this.nick = nick;
      this.account = account;
      this.signed = signed;
      this.key = key;
    }
  }

  /** Where an envelope came from: the contact (or null), the sealing device's key (PEM) and its relay address. */
  static final class Src {
    final JSONObject peer;
    final String pk, from;

    Src(JSONObject peer, String pk, String from) {
      this.peer = peer;
      this.pk = pk;
      this.from = from;
    }
  }

  private static final class Held {
    final Src src;
    final JSONObject body;
    final long at;

    Held(Src src, JSONObject body, long at) {
      this.src = src;
      this.body = body;
      this.at = at;
    }
  }

  private static final class Inbox {
    long at;
    final TreeMap<Long, JSONObject> items = new TreeMap<>();
  }

  private static final class Mapped {
    final long at;
    final String accountId;
    final JSONObject map;

    Mapped(long at, String accountId, JSONObject map) {
      this.at = at;
      this.accountId = accountId;
      this.map = map;
    }
  }

  private final Host h;
  private final SecureRandom random = new SecureRandom();
  private final ReentrantLock gate = new ReentrantLock();
  private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(daemon("via-groups"));
  private final ExecutorService fan = Executors.newFixedThreadPool(4, daemon("via-groups-out"));
  private final Map<String, Mapped> maps = new ConcurrentHashMap<>(); // nick -> verified map
  private final Map<String, JSONObject> latest = new ConcurrentHashMap<>(); // accountId -> newest verified inner map [F-1]
  private final Map<String, Inbox> inbox = new HashMap<>(); // invitations still arriving
  private final Map<String, List<Held>> held = new HashMap<>(); // messages waiting for a newer state
  private final Map<String, List<Held>> earlyKeys = new HashMap<>(); // keys that arrived before the invitation
  private final Set<String> rekeying = ConcurrentHashMap.newKeySet();
  private final Map<String, Long> keyAnswered = Collections.synchronizedMap(new LinkedHashMap<>()); // "group|device" -> last key sent on a fetch (≤ 2000)
  /** Relay answers that mean the version was not stored (anything else, like no answer, might have been). */
  static final Set<String> NOT_STORED = new HashSet<>(Arrays.asList("conflict", "auth", "rate", "size", "offline", "quota"));
  private volatile long nextRelaySync, nextOwnSync;
  private final GroupState.LatestMap latestMapOf = a -> latest.get(a);

  Groups(Host host) {
    this.h = host;
    // The newest map seen per account survives restarts [Fable M3].
    synchronized (h.lock()) {
      JSONObject floor = h.state().optJSONObject("groupMaps");
      if (floor != null)
        for (Iterator<String> it = floor.keys(); it.hasNext(); ) {
          String k = it.next();
          if (floor.optJSONObject(k) != null) latest.put(k, floor.optJSONObject(k));
        }
    }
  }

  private static ThreadFactory daemon(String name) {
    return r -> {
      Thread t = new Thread(r, name);
      t.setDaemon(true);
      return t;
    };
  }

  void close() {
    worker.shutdownNow();
    fan.shutdownNow();
  }

  // ---- serialization ----------------------------------------------------------------------------------------------
  interface Job<T> {
    T run() throws Exception;
  }

  private <T> T gated(Job<T> job) throws Exception {
    gate.lock();
    try {
      return job.run();
    } finally {
      gate.unlock();
    }
  }

  /** Fire-and-forget (the JS `void this.x()`): runs later on the groups thread, under the gate. */
  private void later(Job<?> job, long delayMs) {
    try {
      worker.schedule(
          () -> {
            try {
              gated(job);
            } catch (Throwable ignored) {
            }
          },
          delayMs,
          TimeUnit.MILLISECONDS);
    } catch (RejectedExecutionException ignored) {
    }
  }

  // ---- state ------------------------------------------------------------------------------------------------------
  static String convOf(String gid) {
    return "group:" + gid;
  }

  static String cleanName(String v) {
    String s = AccountCrypto.jsTrim(String.valueOf(v == null ? "" : v).replaceAll("[\\u0000-\\u001f\\u007f]", " "));
    return s.length() > 60 ? s.substring(0, 60) : s;
  }

  private JSONArray list() throws Exception {
    synchronized (h.lock()) {
      JSONArray a = h.state().optJSONArray("groups");
      if (a == null) {
        a = new JSONArray();
        h.state().put("groups", a);
      }
      return a;
    }
  }

  private List<JSONObject> groups() throws Exception {
    List<JSONObject> out = new ArrayList<>();
    synchronized (h.lock()) {
      JSONArray a = list();
      for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
    }
    return out;
  }

  JSONObject find(String id) throws Exception {
    for (JSONObject g : groups()) if (g.optString("id").equals(id)) return g;
    return null;
  }

  private JSONObject need(String id) throws Exception {
    JSONObject g = find(String.valueOf(id == null ? "" : id).replaceFirst("^group:", ""));
    if (g == null) throw fail("Ese grupo no existe.", 404);
    return g;
  }

  private void changed() {
    h.changed();
  }

  private static JSONObject head(JSONObject g) throws Exception {
    return g.getJSONObject("head");
  }

  private static long ver(JSONObject state) throws Exception {
    return state.getLong("version");
  }

  private static JSONArray members(JSONObject state) throws Exception {
    return state.getJSONArray("members");
  }

  private static JSONObject member(JSONObject state, String account) throws Exception {
    JSONArray ms = members(state);
    for (int i = 0; i < ms.length(); i++) if (ms.getJSONObject(i).optString("account").equals(account)) return ms.getJSONObject(i);
    return null;
  }

  private static List<JSONObject> list(JSONArray a) throws Exception {
    List<JSONObject> out = new ArrayList<>();
    for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
    return out;
  }

  private static JSONObject obj(JSONObject g, String key) throws Exception {
    JSONObject o = g.optJSONObject(key);
    if (o == null) {
      o = new JSONObject();
      g.put(key, o);
    }
    return o;
  }

  /** A version number as JS Number.isSafeInteger sees it, or -1. */
  private static long safeLong(Object v) {
    if (!AccountCrypto.safeInt(v)) return -1;
    double d = ((Number) v).doubleValue();
    return d == Math.rint(d) ? (long) d : -1;
  }

  private static boolean isSafe(Object v) {
    if (!AccountCrypto.safeInt(v)) return false;
    double d = ((Number) v).doubleValue();
    return d == Math.rint(d);
  }

  private static long versionOf(JSONObject signed) {
    JSONObject st = signed == null ? null : signed.optJSONObject("state");
    return st == null || !isSafe(st.opt("version")) ? -1 : ((Number) st.opt("version")).longValue();
  }

  private static JSONObject copy(JSONObject o) throws Exception {
    return new JSONObject(o.toString());
  }

  // ---- who I am ---------------------------------------------------------------------------------------------------
  private String myNick() {
    synchronized (h.lock()) {
      JSONObject id = h.state().optJSONObject("chatIdentity");
      return AccountCrypto.cleanNick(id == null ? "" : id.optString("handle", ""));
    }
  }

  Me me() throws Exception {
    String nick = myNick();
    if (nick.isEmpty()) throw fail("Elegí tu @apodo antes de usar grupos.");
    JSONObject signed = h.accountMap(nick);
    String account = AccountCrypto.keyId(signed.getJSONObject("map").getString("account"));
    noteMap(account, signed.getJSONObject("map"));
    return new Me(nick, account, signed, AccountCrypto.spkiB64(h.devicePublicKey()));
  }

  private Me meOrNull() {
    try {
      return me();
    } catch (Exception e) {
      return null;
    }
  }

  JSONObject sign(JSONObject state, Me me) throws Exception {
    String sig = AccountCrypto.sign(h.signingKey(), GroupState.stateMessage(state));
    return new JSONObject().put("state", state).put("by", new JSONObject().put("key", me.key).put("map", me.signed)).put("sig", sig);
  }

  // ---- device maps ------------------------------------------------------------------------------------------------
  // The newest map seen per account is kept across restarts (state.groupMaps, at most 2000 accounts), so an older map
  // served later cannot bring back a device that was removed [Fable M3].
  private void noteMap(String accountId, JSONObject map) {
    JSONObject cur = latest.get(accountId);
    if (cur != null && map.optLong("version") <= cur.optLong("version")) return;
    latest.put(accountId, map);
    synchronized (h.lock()) {
      try {
        JSONObject floor = h.state().optJSONObject("groupMaps");
        if (floor == null) {
          floor = new JSONObject();
          h.state().put("groupMaps", floor);
        }
        floor.put(accountId, map);
        if (floor.length() > 2000) {
          List<String> keys = new ArrayList<>();
          for (Iterator<String> it = floor.keys(); it.hasNext(); ) keys.add(it.next());
          for (String k : keys.subList(0, keys.size() - 2000)) floor.remove(k);
        }
      } catch (Exception ignored) {
      }
    }
  }

  /** @nick's verified map from the directory ({accountId, map}) or null; never older than the newest one seen. */
  Mapped fetchDirectory(String nick) {
    try {
      JSONObject user = h.directory(nick);
      JSONObject signed = user == null ? null : user.optJSONObject("signed");
      if (signed == null) return null;
      JSONObject inner = signed.optJSONObject("map");
      String accountId = AccountCrypto.keyId(inner == null ? "" : inner.optString("account"));
      JSONObject known = latest.get(accountId);
      JSONObject check = AccountCrypto.verifyDeviceMap(signed, nick, "", known == null ? 0 : known.optLong("version"));
      if (!check.optBoolean("ok")) return null;
      noteMap(accountId, check.getJSONObject("map"));
      return new Mapped(System.currentTimeMillis(), accountId, check.getJSONObject("map"));
    } catch (Exception e) {
      return null;
    }
  }

  /**
   * My own newest map: this device's copy may be behind one that another of my devices published (a device removed
   * from there must not get groups or keys from here) [Fable M4].
   */
  JSONObject ownMap(Me me, boolean fresh) throws Exception {
    if (fresh) fetchDirectory(me.nick);
    JSONObject l = latest.get(me.account), mine = me.signed.getJSONObject("map");
    return l != null && l.optLong("version") > mine.optLong("version") ? l : mine;
  }

  /** The verified device map of @nick, or null. The account must be the one the group pinned [F-5]. */
  Mapped mapOf(String nick, boolean fresh) {
    nick = AccountCrypto.cleanNick(nick);
    if (nick.isEmpty()) return null;
    if (nick.equals(myNick())) {
      JSONObject m = null;
      synchronized (h.lock()) {
        JSONObject a = h.state().optJSONObject("account");
        JSONObject signed = a == null ? null : a.optJSONObject("signed");
        if (signed != null) m = signed.optJSONObject("map");
      }
      if (m != null) {
        String accountId = AccountCrypto.keyId(m.optString("account"));
        noteMap(accountId, m);
        JSONObject l = latest.get(accountId);
        return new Mapped(System.currentTimeMillis(), accountId, l != null ? l : m);
      }
    }
    Mapped hit = maps.get(nick);
    if (hit != null && !fresh && System.currentTimeMillis() - hit.at < MAP_TTL_MS) return hit.accountId.isEmpty() ? null : hit;
    Mapped r = fetchDirectory(nick);
    maps.put(nick, r != null ? r : new Mapped(System.currentTimeMillis(), "", null));
    return r;
  }

  /** Devices of a member as mailbox targets, excluding this device. Empty if the directory does not confirm the account. */
  List<JSONObject> devicesOf(JSONObject member, boolean fresh) throws Exception {
    List<JSONObject> out = new ArrayList<>();
    Mapped r = mapOf(member.optString("nick"), fresh);
    if (r == null || !r.accountId.equals(member.optString("account"))) return out;
    String mine = AccountCrypto.spkiB64(h.devicePublicKey());
    for (JSONObject d : list(r.map.optJSONArray("devices"))) {
      try {
        if (!"ed25519".equals(d.optString("alg")) || AccountCrypto.spkiB64(d.optString("key")).equals(mine)) continue;
        out.add(new JSONObject().put("id", d.optString("id")).put("name", d.optString("name")).put("publicKey", AccountCrypto.pem(AccountCrypto.b64ToBytes(d.optString("key")))));
      } catch (Exception ignored) {
      }
    }
    return out;
  }

  /** Which member account sealed this envelope (its device is in that member's verified map), or "". */
  String accountOfDevice(String pk, List<JSONObject> members) {
    String key;
    try {
      key = AccountCrypto.spkiB64(pk);
    } catch (Exception e) {
      return "";
    }
    for (JSONObject m : members) {
      for (boolean fresh : new boolean[] {false, true}) {
        Mapped r = mapOf(m.optString("nick"), fresh);
        if (r != null && r.accountId.equals(m.optString("account")) && AccountCrypto.deviceIn(r.map, key) != null) return m.optString("account");
        if (r == null || !r.accountId.equals(m.optString("account"))) break;
      }
    }
    return "";
  }

  // ---- sending ----------------------------------------------------------------------------------------------------
  /** Deposits op/body for every target in parallel; returns { ok, failed }. */
  int[] deposit(List<JSONObject> targets, String op, JSONObject body) {
    int[] out = new int[2];
    List<Future<Boolean>> jobs = new ArrayList<>();
    for (JSONObject peer : targets)
      jobs.add(
          fan.submit(
              () -> {
                try {
                  h.deposit(peer, op, body);
                  return true;
                } catch (Exception e) {
                  return false;
                }
              }));
    for (Future<Boolean> f : jobs) {
      boolean ok;
      try {
        ok = f.get(30, TimeUnit.SECONDS);
      } catch (Exception e) {
        ok = false;
      }
      out[ok ? 0 : 1]++;
    }
    return out;
  }

  /**
   * Fire-and-forget deposits: each target is one task on the fan pool that calls the host directly. Never deposit()
   * from inside the pool: it submits to the same pool and waits, which starves it.
   */
  void depositLater(List<JSONObject> targets, String op, JSONObject body) {
    for (JSONObject peer : targets) {
      try {
        fan.execute(
            () -> {
              try {
                h.deposit(peer, op, body);
              } catch (Exception ignored) {
              }
            });
      } catch (RejectedExecutionException ignored) {
      }
    }
  }

  List<JSONObject> targetsFor(List<JSONObject> members) throws Exception {
    Set<String> seen = new HashSet<>();
    List<JSONObject> out = new ArrayList<>();
    for (JSONObject m : members) for (JSONObject d : devicesOf(m, false)) if (seen.add(d.optString("id"))) out.add(d);
    return out;
  }

  static List<JSONArray> pages(List<JSONObject> chain) {
    List<JSONArray> out = new ArrayList<>();
    JSONArray cur = new JSONArray();
    int size = 0;
    for (JSONObject s : chain) {
      int n = AccountCrypto.canonical(s).length();
      if (cur.length() > 0 && size + n > PAGE_BYTES) {
        out.add(cur);
        cur = new JSONArray();
        size = 0;
      }
      cur.put(s);
      size += n;
    }
    if (cur.length() > 0) out.add(cur);
    return out;
  }

  /** True when no deposit failed. */
  boolean sendChain(String gid, List<JSONObject> chain, List<JSONObject> targets) throws Exception {
    List<JSONArray> pages = pages(chain);
    int failed = 0;
    for (int i = 0; i < pages.size(); i++)
      failed += deposit(targets, "group.state", new JSONObject().put("group", gid).put("chain", pages.get(i)).put("more", i < pages.size() - 1))[1];
    return failed == 0;
  }

  /** True when I hold that key and no deposit failed. */
  boolean sendKey(JSONObject g, long epoch, List<JSONObject> targets) throws Exception {
    String secret;
    synchronized (h.lock()) {
      secret = obj(g, "secrets").optString(String.valueOf(epoch), "");
    }
    return !secret.isEmpty() && deposit(targets, "group.key", new JSONObject().put("group", g.getString("id")).put("epoch", epoch).put("secret", secret))[1] == 0;
  }

  /**
   * My other devices [F13]: each gets the whole chain and the current key of every group once, so a device linked after
   * a group was made knows it too (later versions reach it with everyone's). The conversation itself travels through the
   * account sync (DeviceSync).
   */
  int syncOwn() throws Exception {
    return gated(
        () -> {
          List<JSONObject> gs = new ArrayList<>();
          for (JSONObject g : groups())
            if (!g.optBoolean("blocked") && Arrays.asList("invited", "joined").contains(g.optString("status"))) gs.add(g);
          if (gs.isEmpty()) return 0;
          Me me = me();
          List<JSONObject> devices = new ArrayList<>();
          for (JSONObject d : list(ownMap(me, true).optJSONArray("devices"))) {
            if (!"ed25519".equals(d.optString("alg")) || AccountCrypto.spkiB64(d.optString("key")).equals(me.key)) continue;
            devices.add(d);
          }
          int n = 0;
          for (JSONObject g : gs) {
            for (JSONObject d : devices) {
              synchronized (h.lock()) {
                if (obj(g, "ownSent").has(d.optString("id"))) continue;
              }
              List<JSONObject> to =
                  Collections.singletonList(
                      new JSONObject().put("id", d.optString("id")).put("name", d.optString("name")).put("publicKey", AccountCrypto.pem(AccountCrypto.b64ToBytes(d.optString("key")))));
              List<JSONObject> chain;
              synchronized (h.lock()) {
                chain = list(g.getJSONArray("chain"));
              }
              if (sendChain(g.getString("id"), chain, to) && sendKey(g, head(g).getLong("epoch"), to)) {
                synchronized (h.lock()) {
                  obj(g, "ownSent").put(d.optString("id"), System.currentTimeMillis());
                }
                n++;
              }
            }
          }
          if (n > 0) changed();
          return n;
        });
  }

  // ---- relay slot -------------------------------------------------------------------------------------------------
  private String secretOf(JSONObject g, long epoch) throws Exception {
    synchronized (h.lock()) {
      return obj(g, "secrets").optString(String.valueOf(epoch), "");
    }
  }

  JSONObject putRelay(JSONObject g, JSONObject signed) throws Exception {
    long epoch = signed.getJSONObject("state").getLong("epoch");
    return putRelay(g, signed, secretOf(g, epoch), epoch);
  }

  /** Puts signed in the slot of (secret, epoch). */
  JSONObject putRelay(JSONObject g, JSONObject signed, String secret, long epoch) throws Exception {
    JSONObject st = signed.getJSONObject("state");
    if (secret == null || secret.isEmpty() || !h.online()) return new JSONObject().put("ok", false).put("reason", "offline");
    try {
      JSONObject k = GroupState.epochKeys(secret, g.getString("id"), epoch);
      byte[] iv = new byte[12];
      random.nextBytes(iv);
      long version = st.getLong("version");
      JSONObject blob = GroupState.sealBlob(signed, AccountCrypto.unhex(k.getString("stateKey")), k.getString("slot"), version, iv);
      String sig = GroupState.signWithSeed(AccountCrypto.unhex(k.getString("writeSeed")), GroupState.putMessage(k.getString("slot"), version, blob, k.getString("writeKey")));
      return h.groupCall(
          new JSONObject().put("type", "group.put").put("slot", k.getString("slot")).put("version", version).put("blob", blob).put("writeKey", k.getString("writeKey")).put("sig", sig));
    } catch (Exception e) {
      return new JSONObject().put("ok", false).put("reason", String.valueOf(e.getMessage()));
    }
  }

  /**
   * A version is committed only once the relay stored it in the slot of the key it was built on: that slot's
   * compare-and-swap is the single point where two members' changes are ordered. A version that moves to a new key goes
   * first to the old slot (it reveals nothing: the people removed are sent that state anyway) and then opens the new
   * slot. skipOld only when the old slot is jammed by someone holding the old key [Fable H1/H2/M1].
   */
  JSONObject putStep(JSONObject g, JSONObject signed, String newSecret, boolean skipOld) throws Exception {
    JSONObject st = signed.getJSONObject("state");
    long he = head(g).getLong("epoch");
    if (st.getLong("epoch") == he) return putRelay(g, signed);
    if (!skipOld) {
      JSONObject old = putRelay(g, signed, secretOf(g, he), he);
      if (!old.optBoolean("ok")) return old;
    }
    JSONObject fresh = putRelay(g, signed, newSecret, st.getLong("epoch"));
    return skipOld ? fresh : new JSONObject().put("ok", true).put("head", ver(st));
  }

  /**
   * The relay can fall behind my chain (a member changed the group before holding the key, or was offline): fill in
   * the versions of my head's key that it lacks, oldest first. The relay still checks every put.
   */
  boolean fillRelay(JSONObject g, long relayHead) throws Exception {
    long epoch = head(g).getLong("epoch");
    List<JSONObject> mine = new ArrayList<>();
    synchronized (h.lock()) {
      for (JSONObject s : list(g.getJSONArray("chain")))
        if (s.getJSONObject("state").getLong("epoch") == epoch && ver(s.getJSONObject("state")) > relayHead) mine.add(s);
    }
    mine.sort(Comparator.comparingLong(Groups::versionOf));
    if (mine.isEmpty() || (relayHead != 0 && ver(mine.get(0).getJSONObject("state")) != relayHead + 1)) return false;
    for (JSONObject s : mine) if (!putRelay(g, s).optBoolean("ok")) return false;
    return true;
  }

  /**
   * Reads what the relay has after my head, for my head's epoch and the next one if I hold its secret. Returns true
   * (jammed) when the version right after my head is there but does not verify (someone with the key wrote junk).
   */
  boolean pullRelay(JSONObject g) throws Exception {
    boolean jammed = false;
    long e0 = head(g).getLong("epoch");
    for (long epoch : new long[] {e0, e0 + 1}) {
      String secret = secretOf(g, epoch);
      if (secret.isEmpty()) continue;
      try {
        JSONObject k = GroupState.epochKeys(secret, g.getString("id"), epoch);
        JSONObject r = h.groupCall(new JSONObject().put("type", "group.get").put("slot", k.getString("slot")).put("from", ver(head(g))));
        List<JSONObject> chain = new ArrayList<>();
        for (JSONObject it : list(r.optJSONArray("items"))) {
          try {
            chain.add(GroupState.openBlob(it.getJSONObject("blob"), AccountCrypto.unhex(k.getString("stateKey")), k.getString("slot"), it.getLong("version")));
          } catch (Exception ignored) {
          }
        }
        long before = ver(head(g));
        if (!chain.isEmpty()) applyChain(g, chain, null);
        long relayHead = Math.max(0, safeLong(r.opt("head")));
        if (epoch == head(g).getLong("epoch") && relayHead < ver(head(g))) fillRelay(g, relayHead);
        if (ver(head(g)) == before && relayHead > before) {
          boolean next = false;
          for (JSONObject it : list(r.optJSONArray("items"))) next |= safeLong(it.opt("version")) == before + 1;
          if (next && epoch == head(g).getLong("epoch")) jammed = true;
          // The relay keeps only the last versions, and past junk the next version reaches me from a member: ask the
          // people too, also when jammed [Fable N4].
          later(() -> { askMembers(g); return null; }, 0);
        }
      } catch (Exception ignored) {
      }
    }
    return jammed;
  }

  /** group.fetch to a few joined members (owner and admins first), at most once a minute per group. */
  void askMembers(JSONObject g) throws Exception {
    synchronized (h.lock()) {
      if (System.currentTimeMillis() - g.optLong("askedAt", 0) < 60000) return;
      g.put("askedAt", System.currentTimeMillis());
    }
    Me me = meOrNull();
    List<String> rank = Arrays.asList("owner", "admin", "writer", "reader");
    List<JSONObject> who = new ArrayList<>();
    for (JSONObject m : list(members(head(g))))
      if ("joined".equals(m.optString("status")) && (me == null || !m.optString("account").equals(me.account))) who.add(m);
    who.sort(Comparator.comparingInt(m -> rank.indexOf(m.optString("role"))));
    if (who.size() > 3) who = new ArrayList<>(who.subList(0, 3));
    deposit(targetsFor(who), "group.fetch", new JSONObject().put("group", g.getString("id")).put("from", ver(head(g))));
  }

  // ---- local state ------------------------------------------------------------------------------------------------
  /** Applies verified steps on top of my head; returns how many were new. Never moves back or sideways [F3][F5]. */
  int applyChain(JSONObject g, List<JSONObject> chain, List<JSONObject> replyTo) throws Exception {
    long hv = ver(head(g));
    List<JSONObject> items = new ArrayList<>();
    for (JSONObject s : chain) if (versionOf(s) > hv) items.add(s);
    items.sort(Comparator.comparingLong(Groups::versionOf));
    if (items.isEmpty()) return 0;
    if (versionOf(items.get(0)) != hv + 1) {
      if (replyTo != null) {
        String gid = g.getString("id");
        JSONObject ask = new JSONObject().put("group", gid).put("from", hv);
        depositLater(replyTo, "group.fetch", ask);
      }
      return 0;
    }
    List<GroupState.Step> steps;
    try {
      steps = GroupState.verifyChain(new JSONArray(items), head(g), latestMapOf);
    } catch (GroupState.Invalid e) {
      return 0;
    }
    Me me = meOrNull();
    synchronized (h.lock()) {
      JSONArray c = g.getJSONArray("chain");
      for (int i = 0; i < steps.size(); i++) {
        c.put(items.get(i));
        obj(g, "replacedAt").put(String.valueOf(ver(head(g))), System.currentTimeMillis());
        g.put("head", steps.get(i).state).put("hash", steps.get(i).hash);
      }
      JSONObject mine = me == null ? null : member(head(g), me.account);
      g.put("status", mine == null ? "removed" : "invited".equals(mine.optString("status")) ? "invited" : "joined");
    }
    JSONObject pending;
    synchronized (h.lock()) {
      pending = copy(obj(g, "pendingSecrets"));
    }
    for (Iterator<String> it = pending.keys(); it.hasNext(); ) {
      String epoch = it.next();
      JSONArray cands = pending.optJSONArray(epoch);
      if (cands == null) cands = new JSONArray().put(pending.optString(epoch)); // an older single-secret entry
      for (int i = 0; i < cands.length(); i++) if (secretOf(g, Long.parseLong(epoch)).isEmpty()) takeSecret(g, Long.parseLong(epoch), cands.optString(i));
    }
    changed();
    maybeRekey(g, me);
    later(() -> { retryHeld(g); return null; }, 0);
    return steps.size();
  }

  boolean takeSecret(JSONObject g, long epoch, String secret) throws Exception {
    JSONObject st = null;
    synchronized (h.lock()) {
      for (JSONObject s : list(g.getJSONArray("chain")))
        if (s.getJSONObject("state").getLong("epoch") == epoch) {
          st = s.getJSONObject("state");
          break;
        }
      if (st == null) {
        // A key for a version I do not have yet: keep a few candidates per key, for the next few keys only.
        JSONObject p = obj(g, "pendingSecrets");
        long he = head(g).getLong("epoch");
        String k = String.valueOf(epoch);
        if (epoch <= he || epoch > he + 3 || (!p.has(k) && p.length() >= 3)) return false;
        JSONArray l = p.optJSONArray(k);
        if (l == null) {
          l = new JSONArray();
          if (p.opt(k) instanceof String) l.put(p.getString(k));
          p.put(k, l);
        }
        boolean dup = false;
        for (int i = 0; i < l.length(); i++) dup |= secret.equals(l.optString(i));
        if (l.length() < 3 && !dup) l.put(secret);
        return false;
      }
    }
    try {
      JSONObject k = GroupState.epochKeys(secret, g.getString("id"), epoch);
      if (!k.getString("writeKey").equals(st.getString("writeKey"))) return false;
      synchronized (h.lock()) {
        obj(g, "secrets").put(String.valueOf(epoch), secret);
        obj(g, "pendingSecrets").remove(String.valueOf(epoch));
      }
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  /** After a leave, the first owner/admin that sees it moves the group to a new epoch [F-4]. */
  void maybeRekey(JSONObject g, Me me) throws Exception {
    if (me == null || !head(g).optBoolean("rekey") || rekeying.contains(g.getString("id"))) return;
    JSONObject mine = member(head(g), me.account);
    if (mine == null || !"joined".equals(mine.optString("status")) || !Arrays.asList("owner", "admin").contains(mine.optString("role"))) return;
    String gid = g.getString("id");
    rekeying.add(gid);
    later(
        () -> {
          try {
            edit(gid, null, Collections.emptyList(), new JSONObject(), true, true);
          } catch (Exception ignored) {
          } finally {
            rekeying.remove(gid);
          }
          return null;
        },
        300 + random.nextInt(1500));
  }

  // ---- changes I sign ---------------------------------------------------------------------------------------------
  /** build(head, ctx) → the next state; a build that moves to a new key puts its secret in ctx.secret. */
  interface Build {
    JSONObject next(JSONObject head, JSONObject ctx) throws Exception;
  }

  /** Who gets the key of the committed version, decided after the commit (null or empty: nobody). */
  interface KeyTo {
    List<JSONObject> of(JSONObject next, long prevEpoch) throws Exception;
  }

  /** nextState(prev, patch) of core/group-state.js: copies prev, applies patch, sorts members, bumps version, links prev. */
  static JSONObject nextState(JSONObject prev, JSONObject patch) throws Exception {
    JSONObject out = copy(prev);
    for (Iterator<String> it = patch.keys(); it.hasNext(); ) {
      String k = it.next();
      out.put(k, patch.get(k));
    }
    List<JSONObject> ms = new ArrayList<>();
    for (JSONObject m : list(patch.has("members") ? patch.getJSONArray("members") : prev.getJSONArray("members")))
      ms.add(new JSONObject().put("account", m.opt("account")).put("nick", m.opt("nick")).put("role", m.opt("role")).put("status", m.opt("status")));
    ms.sort(Comparator.comparing(m -> m.optString("account")));
    out.put("members", new JSONArray(ms));
    out.put("version", prev.getLong("version") + 1).put("prev", GroupState.stateHash(prev));
    if (!patch.has("ts")) out.put("ts", System.currentTimeMillis());
    return out;
  }

  static String newSecret(SecureRandom random) {
    byte[] b = new byte[32];
    random.nextBytes(b);
    return GroupState.b64url(b);
  }

  /** genesis() of core/group-state.js. */
  JSONObject genesis(String owner, String nick, String name, List<JSONObject> people, String secret) throws Exception {
    byte[] n = new byte[16];
    random.nextBytes(n);
    String nonce = GroupState.b64url(n);
    String group = GroupState.groupIdOf(owner, nonce);
    String writeKey = GroupState.epochKeys(secret, group, 1).getString("writeKey");
    List<JSONObject> all = new ArrayList<>();
    all.add(new JSONObject().put("account", owner).put("nick", nick).put("role", "owner").put("status", "joined"));
    for (JSONObject p : people)
      all.add(new JSONObject().put("account", p.getString("account")).put("nick", p.getString("nick")).put("role", p.optString("role", "writer")).put("status", "invited"));
    all.sort(Comparator.comparing(m -> m.optString("account")));
    String nm = AccountCrypto.jsTrim(name);
    if (nm.length() > 60) nm = nm.substring(0, 60);
    return new JSONObject()
        .put("v", 1).put("group", group).put("nonce", nonce).put("version", 1).put("prev", "").put("name", nm).put("owner", owner)
        .put("epoch", 1).put("writeKey", writeKey).put("rekey", false).put("members", new JSONArray(all)).put("ts", System.currentTimeMillis());
  }

  /**
   * The change counts only when the relay stored it [Fable H1]. If another member got the next version first, the relay
   * says 'conflict': I pull what it has and rebuild on top (twice more at most) [F3]. If the next version on the relay
   * is junk written by someone holding the key, an owner or admin moves the group to a new key past it [Fable M1].
   */
  JSONObject commit(JSONObject g, Build build, Me me, List<String> fullTo, KeyTo keyTo, boolean skipOld) throws Exception {
    JSONObject next, signed, ctx;
    GroupState.Step step;
    for (int attempt = 0; ; attempt++) {
      long base = ver(head(g)); // a newer version may arrive (relay pull) while I build and put
      ctx = new JSONObject();
      next = build.next(head(g), ctx);
      signed = sign(next, me);
      try {
        step = GroupState.verifyStep(head(g), signed, latestMapOf);
      } catch (GroupState.Invalid e) {
        throw fail(e.getMessage());
      }
      String newSecret = ctx.optString("secret", "");
      String pendingKey = String.valueOf(next.getLong("epoch"));
      // A new key is saved as a candidate before the first put: if the app dies between the two puts, the version in
      // the old slot still finds its key here after a restart [Fable N1].
      if (!newSecret.isEmpty()) {
        synchronized (h.lock()) {
          // Appended to the candidates of that key (no repeats, the last 3).
          List<String> l = candidates(g, pendingKey);
          l.remove(newSecret);
          l.add(newSecret);
          obj(g, "pendingSecrets").put(pendingKey, new JSONArray(l.subList(Math.max(0, l.size() - 3), l.size())));
        }
        changed();
      }
      JSONObject put = putStep(g, signed, newSecret, skipOld);
      if (put.optBoolean("ok")) break;
      // Drop the candidate only when the relay surely did not store the version. A reply that never came (timeout,
      // dropped connection) may hide a stored version: keep the key for it [Fable N1].
      if (!newSecret.isEmpty() && NOT_STORED.contains(put.optString("reason"))) {
        synchronized (h.lock()) {
          List<String> l = candidates(g, pendingKey);
          l.remove(newSecret);
          if (l.isEmpty()) obj(g, "pendingSecrets").remove(pendingKey);
          else obj(g, "pendingSecrets").put(pendingKey, new JSONArray(l));
        }
        changed();
      }
      if (!"conflict".equals(put.optString("reason"))) {
        if (secretOf(g, head(g).getLong("epoch")).isEmpty()) {
          later(() -> { askMembers(g); return null; }, 0);
          throw fail("Todavía no llegó la clave del grupo. Probá de nuevo en un momento.", 503);
        }
        throw fail("offline".equals(put.optString("reason")) ? "Sin conexión con el servidor de Vía. Probá de nuevo en un momento." : "El servidor de Vía no aceptó el cambio. Probá de nuevo en un momento.", 503);
      }
      // Behind me (its versions expired): complete the relay and put again on the same head.
      long relayHead = safeLong(put.opt("head"));
      if (relayHead >= 0 && relayHead < ver(head(g)) && next.getLong("epoch") == head(g).getLong("epoch") && fillRelay(g, relayHead)) {
        JSONObject again = putStep(g, signed, newSecret, false);
        if (again.optBoolean("ok")) break;
      }
      boolean jammed = pullRelay(g);
      if (ver(head(g)) == base && jammed && attempt < 2) {
        JSONObject mine = member(head(g), me.account);
        if (mine == null || !"joined".equals(mine.optString("status")) || !Arrays.asList("owner", "admin").contains(mine.optString("role")))
          throw fail("El grupo está trabado: pedile a quien lo administra que cambie la clave del grupo.", 409);
        if (next.getLong("epoch") > head(g).getLong("epoch")) { // my change already moves to a new key
          skipOld = true;
          continue;
        }
        edit(g.getString("id"), null, Collections.emptyList(), new JSONObject(), true, false, true); // first move past the junk, then redo mine
        continue;
      }
      if (attempt >= 2 || ver(head(g)) == base) throw fail("Otra persona cambió el grupo recién. Probá de nuevo.", 409);
    }
    long prevEpoch = head(g).getLong("epoch");
    if (!ctx.optString("secret", "").isEmpty())
      synchronized (h.lock()) {
        obj(g, "secrets").put(String.valueOf(next.getLong("epoch")), ctx.getString("secret"));
        obj(g, "pendingSecrets").remove(String.valueOf(next.getLong("epoch")));
      }
    List<JSONObject> prevMembers = list(members(head(g)));
    synchronized (h.lock()) {
      g.getJSONArray("chain").put(signed);
      obj(g, "replacedAt").put(String.valueOf(ver(head(g))), System.currentTimeMillis());
      g.put("head", next).put("hash", step.hash);
      JSONObject mine = member(next, me.account);
      g.put("status", mine == null ? "removed" : mine.optString("status"));
    }
    changed();
    // The relay stored the version: from here on the change stands, and a failure while telling the others is not the
    // caller's failure (they catch up through the relay or a fetch).
    try {
      // Everybody who was or is a member hears about the change (so a removed member learns it), plus my other devices.
      LinkedHashMap<String, JSONObject> everyone = new LinkedHashMap<>();
      for (JSONObject m : prevMembers) everyone.put(m.optString("account"), m);
      for (JSONObject m : list(members(next))) everyone.put(m.optString("account"), m);
      everyone.put(me.account, new JSONObject().put("account", me.account).put("nick", me.nick));
      List<JSONObject> rest = new ArrayList<>(), full = new ArrayList<>();
      for (JSONObject m : everyone.values()) if (!fullTo.contains(m.optString("account"))) rest.add(m);
      for (JSONObject m : list(members(next))) if (fullTo.contains(m.optString("account"))) full.add(m);
      String gid = g.getString("id");
      sendChain(gid, Collections.singletonList(signed), targetsFor(rest));
      if (!fullTo.isEmpty()) {
        List<JSONObject> chain;
        synchronized (h.lock()) {
          chain = list(g.getJSONArray("chain"));
        }
        sendChain(gid, chain, targetsFor(full));
      }
      List<JSONObject> keyPeople = keyTo == null ? null : keyTo.of(next, prevEpoch);
      if (keyPeople != null && !keyPeople.isEmpty()) sendKey(g, next.getLong("epoch"), targetsFor(keyPeople));
    } catch (Exception ignored) {
    }
    return summary(g);
  }

  JSONObject create(String name, JSONArray members) throws Exception {
    return gated(
        () -> {
          Me me = me();
          if (groups().size() >= MAX_GROUPS) throw fail("Llegaste al máximo de grupos.");
          String nm = cleanName(name);
          if (nm.isEmpty()) throw fail("El grupo necesita un nombre.");
          List<JSONObject> people = resolvePeople(members, me);
          String secret = newSecret(random);
          JSONObject state = genesis(me.account, me.nick, nm, people, secret);
          JSONObject signed = sign(state, me);
          GroupState.Step r;
          try {
            r = GroupState.verifyStep(null, signed, latestMapOf);
          } catch (GroupState.Invalid e) {
            throw fail(e.getMessage());
          }
          JSONObject g =
              new JSONObject()
                  .put("id", state.getString("group")).put("chain", new JSONArray().put(signed)).put("head", state).put("hash", r.hash)
                  .put("secrets", new JSONObject().put("1", secret)).put("pendingSecrets", new JSONObject()).put("status", "joined").put("ctr", 0)
                  .put("seen", new JSONObject()).put("replacedAt", new JSONObject()).put("createdAt", System.currentTimeMillis());
          if (!putRelay(g, signed).optBoolean("ok")) throw fail("Sin conexión con el servidor de Vía: no pude crear el grupo. Probá de nuevo en un momento.", 503);
          synchronized (h.lock()) {
            list().put(g);
          }
          changed();
          try {
            List<JSONObject> targets = targetsFor(list(members(state)));
            sendChain(g.getString("id"), list(g.getJSONArray("chain")), targets);
            sendKey(g, 1, targets);
          } catch (Exception ignored) { // the group exists (the relay stored it); invitations can be resent
          }
          return summary(g);
        });
  }

  /** Nicks → verified accounts. Only people whose directory map verifies can be added. */
  List<JSONObject> resolvePeople(JSONArray raw, Me me) throws Exception {
    List<JSONObject> out = new ArrayList<>();
    for (int i = 0; raw != null && i < Math.min(raw.length(), GroupState.MAX_MEMBERS); i++) {
      Object v = raw.opt(i);
      String nick = AccountCrypto.cleanNick(v instanceof String ? (String) v : v instanceof JSONObject ? ((JSONObject) v).optString("nick") : "");
      String role = v instanceof JSONObject && Arrays.asList("admin", "writer", "reader").contains(((JSONObject) v).optString("role")) ? ((JSONObject) v).optString("role") : "writer";
      boolean dup = false;
      for (JSONObject p : out) dup |= p.getString("nick").equals(nick);
      if (nick.isEmpty() || nick.equals(me.nick) || dup) continue;
      Mapped r = mapOf(nick, true);
      if (r == null) throw fail("No encontré a @" + nick + " en el directorio.", 404);
      out.add(new JSONObject().put("nick", nick).put("account", r.accountId).put("role", role));
    }
    return out;
  }

  JSONObject invite(String id, JSONArray members) throws Exception {
    return gated(
        () -> {
          JSONObject g = need(id);
          Me me = me();
          List<JSONObject> people = new ArrayList<>();
          for (JSONObject p : resolvePeople(members, me)) if (member(head(g), p.getString("account")) == null) people.add(p);
          if (people.isEmpty()) throw fail("Esas personas ya están en el grupo.");
          List<String> accounts = new ArrayList<>();
          for (JSONObject p : people) accounts.add(p.getString("account"));
          Build build =
              (hd, ctx) -> {
                JSONArray ms = new JSONArray(members(hd).toString());
                for (JSONObject p : people)
                  if (member(hd, p.getString("account")) == null)
                    ms.put(new JSONObject().put("account", p.getString("account")).put("nick", p.getString("nick")).put("role", p.getString("role")).put("status", "invited"));
                return nextState(hd, new JSONObject().put("members", ms));
              };
          return commit(g, build, me, accounts, (next, pe) -> people, false);
        });
  }

  JSONObject accept(String id) throws Exception {
    return gated(
        () -> {
          JSONObject g = need(id);
          Me me = me();
          Build build =
              (hd, ctx) -> {
                JSONArray ms = new JSONArray();
                for (JSONObject m : list(members(hd))) ms.put(m.optString("account").equals(me.account) ? copy(m).put("status", "joined") : m);
                return nextState(hd, new JSONObject().put("members", ms));
              };
          return commit(g, build, me, Collections.emptyList(), null, false);
        });
  }

  JSONObject leave(String id) throws Exception {
    return gated(
        () -> {
          JSONObject g = need(id);
          Me me = me();
          if ("removed".equals(g.optString("status"))) {
            synchronized (h.lock()) {
              // A tombstone: the same invitation replayed later does not bring the group back [Fable M6].
              JSONArray gone = h.state().optJSONArray("groupGone"), keep = new JSONArray();
              if (gone == null) gone = new JSONArray();
              gone.put(new JSONObject().put("id", g.getString("id")).put("version", ver(head(g))));
              for (int i = Math.max(0, gone.length() - 200); i < gone.length(); i++) keep.put(gone.get(i));
              h.state().put("groupGone", keep);
              JSONArray a = list(), kept = new JSONArray();
              for (int i = 0; i < a.length(); i++) if (a.opt(i) != g) kept.put(a.opt(i));
              h.state().put("groups", kept);
            }
            changed();
            return new JSONObject().put("ok", true);
          }
          Build build =
              (hd, ctx) -> {
                JSONArray ms = new JSONArray();
                for (JSONObject m : list(members(hd))) if (!m.optString("account").equals(me.account)) ms.put(m);
                return nextState(hd, new JSONObject().put("rekey", true).put("members", ms));
              };
          commit(g, build, me, Collections.emptyList(), null, false);
          synchronized (h.lock()) {
            g.put("status", "left");
          }
          changed();
          return new JSONObject().put("ok", true);
        });
  }

  /** The candidate secrets saved for one key (a list; an older single-string entry counts as one). */
  private static List<String> candidates(JSONObject g, String epoch) throws Exception {
    List<String> out = new ArrayList<>();
    Object v = obj(g, "pendingSecrets").opt(epoch);
    if (v instanceof JSONArray) for (int i = 0; i < ((JSONArray) v).length(); i++) out.add(((JSONArray) v).optString(i));
    else if (v instanceof String) out.add((String) v);
    return out;
  }

  /** Admin edits: rename (name null = keep), roles, remove (with a new epoch). rekey: only move to a new epoch. */
  JSONObject edit(String id, String name, List<String> remove, JSONObject roles, boolean rekey, boolean auto) throws Exception {
    return edit(id, name, remove, roles, rekey, auto, false);
  }

  JSONObject edit(String id, String name, List<String> remove, JSONObject roles, boolean rekey, boolean auto, boolean skipOld) throws Exception {
    return gated(
        () -> {
          JSONObject g = need(id);
          Me me = me();
          // Who to remove is fixed now, by account (two members may share a nick across versions).
          Set<String> names = new HashSet<>(), gone = new HashSet<>();
          for (String n : remove) if (!AccountCrypto.cleanNick(n).isEmpty()) names.add(AccountCrypto.cleanNick(n));
          for (JSONObject m : list(members(head(g)))) if (names.contains(m.optString("nick"))) gone.add(m.optString("account"));
          Build build =
              (hd, ctx) -> {
                JSONArray ms = new JSONArray();
                for (JSONObject m : list(members(hd))) {
                  if (gone.contains(m.optString("account"))) continue;
                  String role = roles.optString(m.optString("nick"), "");
                  ms.put(Arrays.asList("admin", "writer", "reader").contains(role) ? copy(m).put("role", role) : m);
                }
                JSONObject patch = new JSONObject().put("members", ms);
                if (name != null) {
                  String nm = cleanName(name);
                  patch.put("name", nm.isEmpty() ? hd.getString("name") : nm);
                }
                if (ms.length() != members(hd).length() || rekey || hd.optBoolean("rekey")) {
                  if (auto && !hd.optBoolean("rekey")) throw fail("Otro admin ya cambió la clave del grupo.");
                  String secret = newSecret(random);
                  long epoch = hd.getLong("epoch") + 1;
                  JSONObject k = GroupState.epochKeys(secret, g.getString("id"), epoch);
                  patch.put("epoch", epoch).put("writeKey", k.getString("writeKey")).put("rekey", false);
                  ctx.put("secret", secret);
                }
                return nextState(hd, patch);
              };
          KeyTo keyTo =
              (next, prevEpoch) -> {
                if (next.getLong("epoch") <= prevEpoch) return null;
                List<JSONObject> out = list(members(next));
                out.add(new JSONObject().put("account", me.account).put("nick", me.nick));
                return out;
              };
          return commit(g, build, me, Collections.emptyList(), keyTo, skipOld);
        });
  }

  JSONObject block(String id) throws Exception {
    JSONObject g = need(id);
    synchronized (h.lock()) {
      g.put("blocked", true);
    }
    changed();
    return new JSONObject().put("ok", true);
  }

  /** chat.read for 'group:<id>': every incoming message of the group counts as read. */
  JSONObject read(String id) throws Exception {
    String gid = String.valueOf(id == null ? "" : id).replaceFirst("^group:", "");
    boolean dirty = false;
    synchronized (h.lock()) {
      long now = System.currentTimeMillis();
      for (JSONObject m : list(People.messages(h.state())))
        if (gid.equals(m.optString("groupId")) && "in".equals(m.optString("direction")) && !m.has("readAt")) {
          m.put("readAt", now);
          dirty = true;
        }
    }
    if (dirty) changed();
    return new JSONObject();
  }

  // ---- messages ---------------------------------------------------------------------------------------------------
  JSONObject send(String id, String text) throws Exception {
    return gated(
        () -> {
          JSONObject g = need(id);
          Me me = me();
          String t = String.valueOf(text == null ? "" : text);
          if (t.length() > MAX_TEXT) t = t.substring(0, MAX_TEXT);
          if (AccountCrypto.jsTrim(t).isEmpty()) throw fail("Escribí un mensaje.");
          String status = g.optString("status");
          if (!"joined".equals(status)) throw fail("invited".equals(status) ? "Aceptá la invitación para escribir." : "Ya no estás en este grupo.");
          if (!GroupState.canWrite(head(g), me.account)) throw fail("En este grupo sólo podés leer.", 403);
          long ts = System.currentTimeMillis();
          JSONObject body, m;
          synchronized (h.lock()) {
            long ctr = g.optLong("ctr", 0) + 1;
            g.put("ctr", ctr);
            body =
                new JSONObject()
                    .put("group", g.getString("id")).put("version", ver(head(g))).put("hash", g.getString("hash")).put("account", me.account)
                    .put("id", UUID.randomUUID().toString()).put("ctr", ctr).put("text", t).put("ts", ts);
            String alias = h.alias();
            m =
                new JSONObject()
                    .put("id", UUID.randomUUID().toString()).put("remoteId", body.getString("id")).put("peerId", convOf(g.getString("id"))).put("groupId", g.getString("id"))
                    .put("channelId", "personal").put("direct", false).put("direction", "out").put("text", t)
                    .put("author", alias == null || alias.isEmpty() ? me.nick : alias).put("at", ts).put("kind", "chat").put("status", "pending");
            People.messages(h.state()).put(m);
          }
          changed();
          List<JSONObject> joined = new ArrayList<>();
          boolean meIn = false;
          for (JSONObject x : list(members(head(g))))
            if ("joined".equals(x.optString("status"))) {
              joined.add(x);
              meIn |= x.optString("account").equals(me.account);
            }
          if (!meIn) joined.add(new JSONObject().put("account", me.account).put("nick", me.nick));
          List<JSONObject> targets = targetsFor(joined);
          int[] r = deposit(targets, "group.message", body);
          synchronized (h.lock()) {
            m.put("status", targets.isEmpty() || r[0] > 0 ? "sent" : "failed").put("groupDelivery", new JSONObject().put("ok", r[0]).put("failed", r[1]));
          }
          changed();
          return new JSONObject().put("ok", true).put("id", m.getString("id")).put("delivered", r[0]).put("failed", r[1]);
        });
  }

  // ---- receiving --------------------------------------------------------------------------------------------------
  /** A group.* op opened from the mailbox. Returns at once: the work runs on the groups thread. */
  void receive(JSONObject peer, String pk, String from, String op, JSONObject body) {
    Src src = new Src(peer, pk, from);
    later(
        () -> {
          receiveNow(src, op, body);
          return null;
        },
        0);
  }

  void receiveNow(Src src, String op, JSONObject body) {
    try {
      if (body == null || !body.optString("group").matches("[a-f0-9]{64}") || !(body.opt("group") instanceof String)) return;
      JSONObject g = find(body.getString("group"));
      if (g != null && g.optBoolean("blocked")) return;
      if ("group.state".equals(op)) {
        onState(src, g, body);
        return;
      }
      if (g == null) {
        // The mailbox does not keep order: a key may arrive before its invitation.
        if ("group.key".equals(op) && earlyKeys.size() < 100) {
          List<Held> l = earlyKeys.computeIfAbsent(body.getString("group"), k -> new ArrayList<>());
          if (l.size() < 4) l.add(new Held(src, body, System.currentTimeMillis()));
        }
        return;
      }
      if ("group.key".equals(op)) onKey(src, g, body);
      else if ("group.message".equals(op)) onMessage(src, g, body, false);
      else if ("group.fetch".equals(op)) onFetch(src, g, body);
    } catch (Exception ignored) {
    }
  }

  private static List<JSONObject> replyTargets(Src src) throws Exception {
    return Collections.singletonList(new JSONObject().put("id", src.from).put("name", "").put("publicKey", src.pk));
  }

  void onState(Src src, JSONObject g, JSONObject body) throws Exception {
    JSONArray raw = body.optJSONArray("chain");
    if (raw == null || raw.length() == 0 || raw.length() > 64) return;
    List<JSONObject> incoming = new ArrayList<>();
    for (int i = 0; i < raw.length(); i++) if (raw.opt(i) instanceof JSONObject) incoming.add(raw.getJSONObject(i));
    if (g != null) {
      if (accountOfDevice(src.pk, list(members(head(g)))).isEmpty()) return;
      applyChain(g, incoming, replyTargets(src));
      return;
    }
    // A group I do not know: an invitation, maybe in several pages.
    if (groups().size() >= MAX_GROUPS) return;
    String gid = body.getString("group");
    // One box per group and sending device, capped, first copy of each version wins: someone else who knows the group
    // id cannot spoil an invitation by sending a stray version [Fable M6].
    String boxKey = gid + "|" + src.from;
    long now = System.currentTimeMillis();
    inbox.entrySet().removeIf(e -> now - e.getValue().at > 86400000L);
    if (!inbox.containsKey(boxKey) && inbox.size() >= 50) {
      // Full: drop the oldest box rather than every new invitation [Fable N3].
      String oldest = null;
      for (Map.Entry<String, Inbox> e : inbox.entrySet()) if (oldest == null || e.getValue().at < inbox.get(oldest).at) oldest = e.getKey();
      inbox.remove(oldest);
    }
    Inbox box = inbox.computeIfAbsent(boxKey, k -> new Inbox());
    if (box.at == 0) box.at = now;
    for (JSONObject s : incoming) {
      long v = versionOf(s);
      if (v >= 1 && box.items.size() < 2000 && !box.items.containsKey(v)) box.items.put(v, s);
    }
    // The longest contiguous prefix from v1.
    List<JSONObject> chain = new ArrayList<>();
    for (JSONObject s : box.items.values()) {
      if (versionOf(s) != chain.size() + 1) break;
      chain.add(s);
    }
    if (chain.isEmpty()) return;
    List<GroupState.Step> steps;
    try {
      steps = GroupState.verifyChain(new JSONArray(chain), null, latestMapOf);
    } catch (GroupState.Invalid e) {
      inbox.remove(boxKey); // a box that does not verify is dropped [Fable N3]
      return;
    }
    JSONObject hd = steps.get(steps.size() - 1).state;
    if (!hd.getString("group").equals(gid)) {
      inbox.remove(boxKey);
      return;
    }
    // A group I deleted after being removed comes back only with a newer version (someone added me again).
    synchronized (h.lock()) {
      for (JSONObject x : list(h.state().optJSONArray("groupGone")))
        if (gid.equals(x.optString("id")) && ver(hd) <= x.optLong("version")) return;
    }
    Me me = meOrNull();
    if (me == null) return;
    JSONObject mine = member(hd, me.account);
    if (mine == null) return;
    // Invitations only from contacts: the signer of the step that added me must be someone I already talk to [F10][F-7].
    int addedAt = -1;
    for (int i = 0; i < steps.size() && addedAt < 0; i++) if (member(steps.get(i).state, me.account) != null) addedAt = i;
    JSONObject adder = chain.get(addedAt);
    JSONObject adderMap = adder.getJSONObject("by").getJSONObject("map").getJSONObject("map");
    // Also trusted: one of my own devices passing on a group I am already in.
    boolean contact = steps.get(addedAt).signer.equals(me.account) || AccountCrypto.deviceIn(ownMap(me, false), AccountCrypto.spkiB64(src.pk)) != null;
    if (!contact) {
      List<JSONObject> peers;
      synchronized (h.lock()) {
        peers = list(h.state().optJSONArray("peers"));
      }
      for (JSONObject p : peers) {
        try {
          if (AccountCrypto.deviceIn(adderMap, AccountCrypto.spkiB64(p.optString("publicKey"))) != null && !h.isOwn(p)) contact = true;
        } catch (Exception ignored) {
        }
      }
    }
    if (!contact) return;
    inbox.remove(boxKey);
    JSONObject ng =
        new JSONObject()
            .put("id", hd.getString("group")).put("chain", new JSONArray(chain)).put("head", hd).put("hash", steps.get(steps.size() - 1).hash)
            .put("secrets", new JSONObject()).put("pendingSecrets", new JSONObject()).put("status", mine.optString("status")).put("ctr", 0)
            .put("seen", new JSONObject()).put("replacedAt", new JSONObject()).put("createdAt", System.currentTimeMillis())
            .put("invitedBy", adderMap.optString("nick"));
    synchronized (h.lock()) {
      list().put(ng);
    }
    changed();
    List<Held> early = earlyKeys.remove(ng.getString("id"));
    if (early != null) for (Held k : early) onKey(k.src, ng, k.body);
    if ("invited".equals(mine.optString("status")))
      h.incoming("group", convOf(ng.getString("id")), hd.getString("name"), "@" + ng.optString("invitedBy") + " te invitó al grupo.");
  }

  void onKey(Src src, JSONObject g, JSONObject body) throws Exception {
    if (!isSafe(body.opt("epoch")) || body.getLong("epoch") < 1 || !(body.opt("secret") instanceof String)) return;
    long epoch = body.getLong("epoch");
    String sender = accountOfDevice(src.pk, list(members(head(g))));
    JSONObject sm = sender.isEmpty() ? null : member(head(g), sender);
    Me me = sm == null ? null : meOrNull();
    boolean own = me != null && sender.equals(me.account); // my other device, maybe still invited
    if (sm == null || (!"joined".equals(sm.optString("status")) && !own)) return;
    if (takeSecret(g, epoch, body.getString("secret"))) {
      changed();
      if (epoch > head(g).getLong("epoch") || ver(head(g)) == 1) later(() -> { pullRelay(g); return null; }, 0);
    }
  }

  void onFetch(Src src, JSONObject g, JSONObject body) throws Exception {
    String sender = accountOfDevice(src.pk, list(members(head(g))));
    if (sender.isEmpty()) return;
    long from = isSafe(body.opt("from")) && body.getLong("from") >= 0 ? body.getLong("from") : 0;
    List<JSONObject> chain = new ArrayList<>();
    synchronized (h.lock()) {
      for (JSONObject s : list(g.getJSONArray("chain"))) if (ver(s.getJSONObject("state")) > from) chain.add(s);
    }
    if (!chain.isEmpty()) sendChain(g.getString("id"), chain, replyTargets(src));
    // A member (still in my head) whose copy of the key got lost asks this way too: the current key, at most every 30 s
    // per device [Fable N2].
    // Throttled per group and device; the device is checked against a fresh map: one revoked in the last minutes gets
    // nothing.
    String kk = g.getString("id") + "|" + src.from;
    long he = head(g).getLong("epoch"), last = keyAnswered.getOrDefault(kk, 0L);
    if (secretOf(g, he).isEmpty() || System.currentTimeMillis() - last <= 30000) return;
    synchronized (keyAnswered) {
      keyAnswered.remove(kk);
      keyAnswered.put(kk, System.currentTimeMillis());
      if (keyAnswered.size() > 2000) keyAnswered.remove(keyAnswered.keySet().iterator().next());
    }
    JSONObject m = member(head(g), sender);
    Mapped fresh = m == null ? null : mapOf(m.optString("nick"), true);
    if (fresh == null || !fresh.accountId.equals(sender) || AccountCrypto.deviceIn(fresh.map, AccountCrypto.spkiB64(src.pk)) == null) return;
    sendKey(g, he, replyTargets(src));
  }

  void onMessage(Src src, JSONObject g, JSONObject body, boolean retry) throws Exception {
    Object id = body.opt("id"), text = body.opt("text");
    if (!(id instanceof String) || !((String) id).matches("[A-Za-z0-9_-]{8,80}") || !(text instanceof String) || ((String) text).length() > MAX_TEXT
        || !isSafe(body.opt("version")) || !isSafe(body.opt("ctr")) || body.getLong("ctr") < 1 || !(body.opt("account") instanceof String)
        || !body.getString("account").matches("[a-f0-9]{64}")) return;
    if (!"joined".equals(g.optString("status"))) return;
    long version = body.getLong("version");
    if (version > ver(head(g))) {
      // Cites a version I do not have yet: keep it and ask for the chain [F5].
      if (retry) return;
      List<Held> l = held.computeIfAbsent(g.getString("id"), k -> new ArrayList<>());
      if (l.size() < 50) l.add(new Held(src, body, System.currentTimeMillis()));
      later(() -> { pullRelay(g); return null; }, 0);
      String gid = g.getString("id");
      long from = ver(head(g));
      JSONObject ask = new JSONObject().put("group", gid).put("from", from);
      List<JSONObject> to = replyTargets(src);
      depositLater(to, "group.fetch", ask);
      return;
    }
    JSONObject cited = null;
    synchronized (h.lock()) {
      for (JSONObject s : list(g.getJSONArray("chain")))
        if (ver(s.getJSONObject("state")) == version) {
          cited = s.getJSONObject("state");
          break;
        }
    }
    if (cited == null || !GroupState.stateHash(cited).equals(body.opt("hash"))) return;
    if (version < ver(head(g)) && System.currentTimeMillis() - obj(g, "replacedAt").optLong(String.valueOf(version), 0) > GRACE_MS) return;
    // The sealing device belongs to the account the message names, and that account may write [F9][F-2].
    String sender = accountOfDevice(src.pk, list(members(cited)));
    if (!sender.equals(body.getString("account")) || !GroupState.canPost(cited, head(g), sender)) return;
    long ctr = body.getLong("ctr");
    synchronized (h.lock()) {
      JSONObject seenAll = obj(g, "seen");
      JSONObject seen = seenAll.optJSONObject(src.from);
      if (seen == null) {
        seen = new JSONObject().put("max", 0).put("ids", new JSONArray());
        seenAll.put(src.from, seen);
      }
      JSONArray ids = seen.getJSONArray("ids");
      for (int i = 0; i < ids.length(); i++) if (id.equals(ids.optString(i))) return;
      if (ctr <= seen.optLong("max") - CTR_WINDOW) return;
      ids.put(id);
      if (ids.length() > SEEN_MAX) {
        JSONArray kept = new JSONArray();
        for (int i = ids.length() - SEEN_MAX; i < ids.length(); i++) kept.put(ids.get(i));
        seen.put("ids", kept);
      }
      seen.put("max", Math.max(seen.optLong("max"), ctr));
    }
    Me me = meOrNull();
    boolean fromMe = me != null && sender.equals(me.account);
    JSONObject m;
    String nick;
    synchronized (h.lock()) {
      for (JSONObject x : list(People.messages(h.state())))
        if (g.getString("id").equals(x.optString("groupId")) && id.equals(x.optString("remoteId"))) return;
      JSONObject cm = member(cited, sender);
      nick = cm == null ? "" : cm.optString("nick");
      String alias = h.alias();
      long now = System.currentTimeMillis();
      m =
          new JSONObject()
              .put("id", UUID.randomUUID().toString()).put("remoteId", id).put("peerId", convOf(g.getString("id"))).put("groupId", g.getString("id"))
              .put("channelId", "personal").put("direct", false).put("direction", fromMe ? "out" : "in").put("text", text)
              .put("author", fromMe ? (alias == null || alias.isEmpty() ? nick : alias) : "@" + nick).put("authorAccount", sender).put("at", now)
              .put("sentAt", isSafe(body.opt("ts")) ? body.getLong("ts") : now).put("kind", "chat");
      if (fromMe) m.put("status", "sent");
      People.messages(h.state()).put(m);
    }
    changed();
    if (!fromMe) {
      String t = (String) text;
      h.incoming("message", m.getString("peerId"), head(g).getString("name") + " · @" + nick, t.length() > 120 ? t.substring(0, 120) : t);
    }
  }

  void retryHeld(JSONObject g) throws Exception {
    List<Held> l = held.remove(g.getString("id"));
    if (l == null || l.isEmpty()) return;
    for (Held x : l)
      if (System.currentTimeMillis() - x.at < 3600000L) onMessage(x.src, g, x.body, x.body.getLong("version") > ver(head(g)));
  }

  // ---- loop and views ---------------------------------------------------------------------------------------------
  /** Another device of mine asked for its groups again (DeviceSync.resend cleared ownSent): syncOwn() on the next tick. */
  void soon() {
    nextOwnSync = 0;
  }

  void tick() {
    try {
      tickNow();
    } catch (Exception ignored) {
    }
  }

  private void tickNow() throws Exception {
    if (System.currentTimeMillis() >= nextOwnSync && h.online()) {
      nextOwnSync = System.currentTimeMillis() + 60000;
      later(this::syncOwn, 0);
    }
    if (System.currentTimeMillis() < nextRelaySync || !h.online() || !h.groupsCap()) return;
    nextRelaySync = System.currentTimeMillis() + RELAY_SYNC_MS;
    for (JSONObject g : groups()) {
      if (g.optBoolean("blocked") || Arrays.asList("left", "removed").contains(g.optString("status"))) continue;
      later(
          () -> {
            pullRelay(g);
            if (secretOf(g, head(g).getLong("epoch")).isEmpty()) askMembers(g); // my key never arrived: ask for it [Fable N2]
            return null;
          },
          0);
    }
  }

  JSONObject summary(JSONObject g) throws Exception {
    synchronized (h.lock()) {
      int unread = 0;
      for (JSONObject m : list(People.messages(h.state())))
        if (g.optString("id").equals(m.optString("groupId")) && "in".equals(m.optString("direction")) && !m.has("readAt")) unread++;
      JSONObject hd = head(g);
      String owner = "";
      JSONArray ms = new JSONArray();
      for (JSONObject m : list(members(hd))) {
        if (owner.isEmpty() && "owner".equals(m.optString("role"))) owner = m.optString("nick");
        ms.put(new JSONObject().put("nick", m.optString("nick")).put("role", m.optString("role")).put("status", m.optString("status")));
      }
      return new JSONObject()
          .put("id", convOf(g.getString("id"))).put("groupId", g.getString("id")).put("name", hd.optString("name")).put("status", g.optString("status"))
          .put("version", hd.getLong("version")).put("epoch", hd.getLong("epoch")).put("owner", owner).put("invitedBy", g.optString("invitedBy", ""))
          .put("blocked", g.optBoolean("blocked")).put("unread", unread).put("members", ms);
    }
  }

  /** The groups for the screen (same shape as the Mac snapshot's `groups`). Never takes the gate. */
  JSONArray view() throws Exception {
    JSONArray out = new JSONArray();
    for (JSONObject g : groups()) if (!g.optBoolean("blocked") && !"left".equals(g.optString("status"))) out.put(summary(g));
    return out;
  }
}
