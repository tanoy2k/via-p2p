package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import java.security.SecureRandom; import java.util.*; import org.json.*;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
/** JVM host for People + DeviceSync. Talks JSON lines; account.sync requests to the Node side go out as {"type":"req"}. */
public final class SyncHarness {
  static BufferedReader in; static PrintStream out;
  static JSONObject state = new JSONObject(), sync = new JSONObject(); static String me, pub; static DeviceSync ds; static long clock = 0; static List<String> lookups = new ArrayList<>(); static JSONArray deposits = new JSONArray(); static int resends = 0; static JSONArray channelSyncs = new JSONArray();
  public static void main(String[] a) throws Exception {
    in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject().put("type", "res");
      try { r.put("v", run(q)); } catch (Exception e) { r.put("error", String.valueOf(e.getMessage())); }
      out.println(r.toString());
    }
  }
  static JSONObject request(JSONObject body) throws Exception {
    out.println(new JSONObject().put("type", "req").put("body", body).toString());
    JSONObject r = new JSONObject(in.readLine());
    if (r.has("error")) throw new IOException(r.getString("error"));
    return r.getJSONObject("v");
  }
  static JSONObject find(String gid) { JSONArray m = People.messages(state); for (int i = 0; i < m.length(); i++) if (DeviceSync.gidOf(m.getJSONObject(i)).equals(gid)) return m.getJSONObject(i); return null; }
  static Object run(JSONObject q) throws Exception {
    switch (q.getString("cmd")) {
      case "init": {
        Ed25519PrivateKeyParameters k = new Ed25519PrivateKeyParameters(new SecureRandom());
        String spki = AccountCrypto.spkiOf(k); me = AccountCrypto.keyId(spki); pub = AccountCrypto.pem(AccountCrypto.b64ToBytes(spki));
        state = new JSONObject().put("peers", q.optJSONArray("peers") == null ? new JSONArray() : q.getJSONArray("peers")).put("messages", new JSONArray()).put("chatIdentity", new JSONObject().put("handle", q.getString("nick"))).put("chatPreferences", new JSONObject());
        sync = new JSONObject();
        ds = new DeviceSync(new DeviceSync.Host() {
          public Object lock() { return state; } public JSONObject state() { return state; } public JSONObject sync() { return sync; } public String me() { return me; }
          public void saveState() {} public void saveSync() {} public void changed() {}
          public JSONObject request(JSONObject peer, String op, JSONObject body) throws Exception { if (!op.equals("account.sync")) throw new IOException("op"); return SyncHarness.request(body); }
          public boolean online() { return true; } public long lastSeen(String id) { return 0; } public void addPerson(String nick) { lookups.add(nick); } // no directory here: the contact stays unresolved
          public void dropPeer(String id) throws Exception { JSONArray p = People.peers(state), n = new JSONArray(); for (int i = 0; i < p.length(); i++) if (!p.getJSONObject(i).optString("id").equals(id)) n.put(p.get(i)); state.put("peers", n); }
          public void async(Runnable r) { r.run(); } public void deposit(JSONObject peer, String op, JSONObject body) { try { deposits.put(new JSONObject().put("peer", peer.optString("id")).put("op", op).put("body", body)); } catch (Exception e) { throw new RuntimeException(e); } } public long now() { return System.currentTimeMillis(); }
          public void groupsResend() { resends++; } public void channelSync(String id) { channelSyncs.put(id); }
        });
        return new JSONObject().put("me", me).put("publicKey", pub);
      }
      case "addPeer": People.peers(state).put(q.getJSONObject("peer")); return true;
      case "ownMap": { People.selfKey = AccountCrypto.spkiB64(pub); JSONArray d = new JSONArray(), k = q.getJSONArray("keys"); for (int i = 0; i < k.length(); i++) d.put(new JSONObject().put("id", "d" + i).put("key", AccountCrypto.spkiB64(k.getString(i))).put("alg", "ed25519")); state.put("account", new JSONObject().put("signed", new JSONObject().put("map", new JSONObject().put("version", 1).put("devices", d)))); return true; }
      case "push": { JSONArray l = q.getJSONArray("messages"); for (int i = 0; i < l.length(); i++) People.messages(state).put(l.get(i)); return l.length(); }
      // Same steps as Chat.send / Chat.deliver / Chat.receive, without the Android transport.
      case "send": {
        String conv = People.convOfId(state, q.getString("peerId")); List<JSONObject> devs = People.devicesOf(state, conv);
        JSONObject m = new JSONObject().put("id", UUID.randomUUID().toString()).put("channelId", "personal").put("direct", true).put("peerId", conv).put("direction", "out").put("text", q.getString("text")).put("kind", "chat").put("author", "Ana").put("at", System.currentTimeMillis()).put("status", "pending");
        People.startFan(m, devs); People.messages(state).put(m);
        JSONArray wire = new JSONArray(); Set<String> fail = new HashSet<>(); JSONArray f = q.optJSONArray("fail"); for (int i = 0; f != null && i < f.length(); i++) fail.add(f.getString(i));
        for (JSONObject d : devs) if (People.needs(m, d.getString("id"), System.currentTimeMillis(), true)) { wire.put(new JSONObject().put("to", d.getString("id")).put("id", m.getString("id"))); if (!fail.contains(d.getString("id"))) People.delivered(m, d.getString("id"), 0, System.currentTimeMillis()); }
        return new JSONObject().put("m", m).put("wire", wire);
      }
      case "retry": {
        JSONObject m = find(q.getString("id")); JSONArray wire = new JSONArray();
        for (JSONObject d : People.devicesOf(state, m.getString("peerId"))) if (People.needs(m, d.getString("id"), System.currentTimeMillis(), true)) { wire.put(d.getString("id")); People.delivered(m, d.getString("id"), 0, System.currentTimeMillis()); }
        People.settleFan(m, System.currentTimeMillis());
        return new JSONObject().put("m", m).put("wire", wire);
      }
      case "receive": {
        JSONObject peer = People.peerById(state, q.getString("from")); String conv = People.convOf(state, peer);
        if (People.priorIncoming(state, conv, q.getString("id")) != null) return false;
        JSONObject m = new JSONObject().put("id", UUID.randomUUID().toString()).put("remoteId", q.getString("id")).put("channelId", "personal").put("direct", true).put("peerId", conv).put("direction", "in").put("text", q.getString("text")).put("author", "Bob").put("at", System.currentTimeMillis()).put("kind", "chat");
        if (!conv.equals(peer.getString("id"))) m.put("via", peer.getString("id"));
        People.messages(state).put(m); return true;
      }
      case "people": return People.people(state, q.getJSONArray("devices"));
      case "normalize": return People.normalizeConvs(state);
      case "deliveryPeer": { JSONObject p = People.deliveryPeer(state, find(q.getString("gid"))); return p == null ? "" : p.getString("id"); }
      case "messages": { JSONArray r = new JSONArray(), m = People.messages(state); for (int i = 0; i < m.length(); i++) if (!q.has("conv") || m.getJSONObject(i).optString("peerId").equals(q.getString("conv"))) r.put(m.get(i)); return r; }
      case "mutate": {
        JSONObject m = find(q.getString("gid"));
        if (q.optBoolean("delete")) { JSONArray l = People.messages(state), n = new JSONArray(); for (int i = 0; i < l.length(); i++) if (l.get(i) != m) n.put(l.get(i)); state.put("messages", n); return true; }
        if (q.has("readAt")) m.put("readAt", q.getLong("readAt"));
        if (q.has("reactions")) m.put("reactions", q.getJSONObject("reactions"));
        return true;
      }
      case "scan": return ds.scan();
      case "lookups": return new JSONArray(lookups);
      case "deposits": return deposits;
      case "boxFor": ds.boxFor(People.peerById(state, q.getString("peerId"))); return deposits.length();
      case "needs": return People.needs(q.getJSONObject("m"), q.getString("peerId"), System.currentTimeMillis(), true);
      case "dropPeer": { JSONArray p = People.peers(state), n = new JSONArray(); for (int i = 0; i < p.length(); i++) if (!p.getJSONObject(i).optString("id").equals(q.getString("id"))) n.put(p.get(i)); state.put("peers", n); return true; }
      case "peers": return People.peers(state);
      case "log": return sync.getJSONArray("log");
      case "migrate": { JSONObject m = new JSONObject().put("reactions", q.getJSONObject("reactions")); People.migrateReactions(m); return m; }
      case "valid": return People.validReaction(q.getString("emoji"));
      case "react": { JSONObject m = find(q.getString("gid")); String self = People.reactSelf(m, q.optString("emoji", "")); return new JSONObject().put("m", m).put("wire", new JSONObject().put("id", People.wireId(m)).put("emoji", self)); }
      case "remoteReact": return People.applyRemoteReaction(state, People.peerById(state, q.getString("from")), q.getJSONObject("body"));
      case "remotePin": return People.applyRemotePin(state, People.peerById(state, q.getString("from")), q.getJSONObject("body"), System.currentTimeMillis());
      case "account": return AccountCrypto.createAccount(new SecureRandom());
      case "device": return AccountCrypto.deviceEntry(q.getString("key"), "ed25519", q.getString("name"), q.getString("platform"), "software", q.getLong("addedAt"));
      case "signMap": return AccountCrypto.signDeviceMap(q.getString("privateKey"), q.getString("account"), q.getString("nick"), q.getLong("version"), q.getJSONArray("devices"), q.getLong("issuedAt"));
      case "addDevice": return AccountCrypto.addDevice(q.getJSONObject("signed"), q.getString("privateKey"), q.getString("account"), q.getString("nick"), q.getJSONObject("entry"), q.getLong("issuedAt"));
      case "round": { ds.scan(); ds.roundWith(People.peerById(state, q.getString("peerId"))); return true; }
      case "serve": return ds.serve(People.peerById(state, q.getString("peerId")), q.getJSONObject("body"));
      case "sizes": return new JSONObject().put("log", sync.getJSONArray("log").length()).put("seq", sync.optLong("seq")).put("contacts", sync.getJSONObject("contacts"));
      case "state": return state;
      case "set": state.put(q.getString("key"), q.get("value")); return true;
      case "get": return state.has(q.getString("key")) ? state.get(q.getString("key")) : JSONObject.NULL;
      case "syncState": return sync;
      case "resends": return resends;
      case "channelSyncs": return channelSyncs;
      case "localId": return DeviceSync.channelLocalId(q.getString("owner"), q.getString("channelId"));
      case "cleanRooms": return DeviceSync.cleanRooms(q.getJSONArray("rooms"));
      case "trim": { JSONArray l = sync.getJSONArray("log"), n = new JSONArray(); for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).getLong("seq") > q.getLong("upTo")) n.put(l.get(i)); sync.put("log", n); return n.length(); }
      case "ingest": return ds.ingest(q.getJSONArray("entries"));
      default: throw new IllegalArgumentException("cmd");
    }
  }
}
