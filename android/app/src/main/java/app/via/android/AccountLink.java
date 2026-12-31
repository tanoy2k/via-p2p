package app.via.android;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Easy device linking on the phone, like core/account-link.js. The phone camera always scans the computer screen:
 *  A) this (new) phone scans the computer's offer, asks "¿Es TU cuenta @nick?", shows a PIN it never sends, and adopts
 *     the account only after verifying the signed map the computer sends back against the account id in the offer.
 *  B) this phone holds the account key and scans a new computer's code: name + fingerprint, the system fingerprint
 *     sheet (WebAppActivity), then the account key signs the computer into the map and the signed map goes back.
 * The phone never shows an offer (a phone does not scan a phone): that half lives only in the desktop core.
 */
final class AccountLink {
  static final long TTL_MS = 5 * 60_000L;
  private final ViaService s;
  private final SecureRandom random = new SecureRandom();
  private volatile JSONObject outgoing; // { id, pin, offer }
  private final Map<String, Long> allowedTargets = new ConcurrentHashMap<>();
  private volatile long seenVersion;

  AccountLink(ViaService s) {
    this.s = s;
  }

  private String nick() {
    synchronized (s) {
      JSONObject id = s.identity.state.optJSONObject("chatIdentity");
      return id == null ? "" : AccountCrypto.cleanNick(id.optString("handle", ""));
    }
  }

  boolean joined() {
    synchronized (s) {
      return s.identity.state.optBoolean("joined");
    }
  }

  boolean holdsKey() {
    synchronized (s) {
      JSONObject k = s.identity.state.optJSONObject("accountKey");
      return !joined() && k != null && !k.optString("privateKey").isEmpty();
    }
  }

  private String myPub() throws Exception {
    return s.identity.me.getString("publicKey");
  }

  private boolean online() {
    return s.remoteChat != null && "online".equals(s.remoteChat.status);
  }

  /** Strict "this phone is empty" check (B5): joining never merges or replaces an account in use. */
  String freshProblem() {
    synchronized (s) {
      JSONObject st = s.identity.state;
      if (st.optBoolean("joined")) return "Este equipo ya es parte de una cuenta.";
      String n = nick();
      if (!n.isEmpty()) return "Este equipo ya tiene su propia cuenta (@" + n + ").";
      JSONObject a = st.optJSONObject("account");
      if (a != null && (a.optJSONObject("signed") != null || a.optJSONObject("recovery") != null || a.optLong("publishedVersion", 0) > 0))
        return "Este equipo ya tiene su propia cuenta.";
      JSONArray peers = s.peers();
      for (int i = 0; i < peers.length(); i++) {
        JSONObject p = peers.optJSONObject(i);
        if (p != null && !p.optBoolean("anonymous")) return "Este equipo ya tiene contactos: no se puede sumar a otra cuenta.";
      }
      JSONArray msgs = st.optJSONArray("messages");
      if (msgs != null && msgs.length() > 0) return "Este equipo ya tiene mensajes: no se puede sumar a otra cuenta.";
      JSONArray groups = st.optJSONArray("groups");
      if (groups != null && groups.length() > 0) return "Este equipo ya tiene grupos: no se puede sumar a otra cuenta.";
      return "";
    }
  }

  /** accountId of a @nick's verified map in the relay directory, or "" (unknown, unreadable or invalid). */
  String directoryAccountId(String nick) {
    try {
      Account a = s.account;
      JSONObject user = a == null ? null : a.directoryUser(nick);
      if (user == null || user.optJSONObject("signed") == null) return "";
      JSONObject check = AccountCrypto.verifyDeviceMap(user.getJSONObject("signed"), nick, user.optString("account", ""), 0);
      return check.optBoolean("ok") ? check.optString("accountId", "") : "";
    } catch (Exception e) {
      return "";
    }
  }

  private static IOException err(String m) {
    return new IOException(m);
  }

  // ---- A: new phone -------------------------------------------------------------------------------------------
  JSONObject requestJoin(String url, boolean confirm) throws Exception {
    JSONObject o = AccountLinkWire.parseOffer(url);
    if (!Network.NAME.equals(o.getString("net")))
      throw err("canary".equals(o.getString("net")) ? "Ese código es de la red de pruebas." : "Ese código es de la red principal: esta app es de pruebas.");
    if (o.getLong("exp") <= System.currentTimeMillis()) throw err("Ese código venció. Pedí uno nuevo en la computadora.");
    String problem = freshProblem();
    if (!problem.isEmpty()) throw err(problem);
    // The @nick on the code is chosen by whoever made it: it counts only when the directory says that @nick is this
    // same account (security review BL1). A failed lookup refuses too.
    if (!o.getString("acct").equals(directoryAccountId(o.getString("nick"))))
      throw err("Ese código no es de la cuenta @" + o.getString("nick") + ". No sigas: puede ser un intento de robarte la cuenta.");
    if (!confirm) return new JSONObject().put("needsConfirm", true).put("nick", o.getString("nick"));
    if (!online()) throw err("Sin conexión: conectate a internet y volvé a intentar.");
    byte[] idb = new byte[12];
    random.nextBytes(idb);
    String id = AccountLinkWire.b64url(idb);
    String pin = String.format(java.util.Locale.ROOT, "%06d", random.nextInt(1_000_000));
    String me = myPub();
    String t = AccountLinkWire.transcript(id, o.getString("acct"), o.getString("addr"), me, o.getString("sid"), o.getLong("exp"), o.getString("net"));
    String name = AccountLinkWire.cleanDeviceName(s.identity.me.optString("name", android.os.Build.MODEL), "Celular");
    JSONObject payload =
        new JSONObject()
            .put("type", "link.request")
            .put("id", id)
            .put("exp", o.getLong("exp"))
            .put("net", o.getString("net"))
            .put("peer", new JSONObject().put("name", name).put("platform", "android").put("publicKey", me))
            .put("proof", AccountLinkWire.offerProof(o.getString("sid"), t))
            .put("pinProof", AccountLinkWire.pinProof(o.getString("sid"), pin, t))
            .put("sig", AccountLinkWire.b64url(AccountCrypto.b64ToBytes(AccountCrypto.sign(s.identity.signing, t))));
    outgoing = new JSONObject().put("id", id).put("pin", pin).put("offer", o);
    s.remoteChat.send(new JSONObject().put("type", "relay").put("to", o.getString("addr")).put("payload", payload));
    return new JSONObject().put("id", id).put("pin", pin).put("nick", o.getString("nick")).put("exp", o.getLong("exp"));
  }

  /** A relay frame from a device that is not a contact: link.accept / join.accept. True when handled here. */
  boolean onFrame(JSONObject frame) {
    JSONObject p = frame.optJSONObject("payload");
    String type = p == null ? "" : p.optString("type");
    if (!"link.accept".equals(type) && !"join.accept".equals(type)) return false;
    if ("link.accept".equals(type)) s.work.execute(() -> { try { onAccept(frame.optString("from"), p); } catch (Exception ignored) {} });
    return true;
  }

  private JSONObject verifyMap(JSONObject signed, String nick, String holderPub) throws Exception {
    JSONObject check = AccountCrypto.verifyDeviceMap(signed, nick, "", seenVersion);
    if (!check.optBoolean("ok")) return null;
    JSONObject map = check.getJSONObject("map");
    if (AccountCrypto.deviceIn(map, myPub()) == null || AccountCrypto.deviceIn(map, holderPub) == null) return null;
    return check;
  }

  void onAccept(String from, JSONObject p) throws Exception {
    JSONObject out = outgoing;
    if (out == null || !out.getString("id").equals(p.optString("id"))) return;
    JSONObject o = out.getJSONObject("offer");
    if (!o.getString("addr").equals(from)) return;
    JSONObject signed = p.optJSONObject("signed");
    if (signed == null) return;
    String msg = AccountLinkWire.acceptMessage(out.getString("id"), AccountLinkWire.address(myPub()), signed);
    if (!AccountCrypto.verifySig(o.getString("pub"), "ed25519", p.optString("sig"), msg)) return;
    JSONObject check = verifyMap(signed, o.getString("nick"), o.getString("pub"));
    if (check == null || !o.getString("acct").equals(check.getString("accountId"))) return;
    outgoing = null;
    adopt(signed, o.getString("nick"), check.getString("accountId"));
  }

  /** Never deletes key material: a key this phone had minted is kept in retiredAccounts (B5). */
  void adopt(JSONObject signed, String nick, String accountId) throws Exception {
    synchronized (s) {
      String problem = freshProblem();
      if (!problem.isEmpty()) throw err(problem);
      JSONObject st = s.identity.state;
      JSONObject k = st.optJSONObject("accountKey");
      if (k != null && !k.optString("privateKey").isEmpty()) {
        JSONArray retired = st.optJSONArray("retiredAccounts");
        if (retired == null) retired = new JSONArray();
        retired.put(new JSONObject(k.toString()).put("retiredAt", System.currentTimeMillis()));
        st.put("retiredAccounts", retired);
      }
      JSONObject map = signed.getJSONObject("map");
      st.put("accountKey", new JSONObject().put("account", AccountCrypto.spkiB64(map.getString("account"))).put("accountId", accountId));
      st.put("joined", true);
      st.put("account", new JSONObject().put("signed", signed).put("publishedVersion", map.getLong("version")));
      JSONObject cid = st.optJSONObject("chatIdentity");
      cid = cid == null ? new JSONObject() : new JSONObject(cid.toString());
      st.put("chatIdentity", cid.put("handle", nick));
      seenVersion = map.getLong("version");
      s.identity.save();
    }
    s.changed();
    s.notifyIncoming("Listo: este celular es parte de tu cuenta", "@" + nick + " · tus chats van a ir apareciendo.", "chats");
    Account a = s.account;
    if (a != null) s.work.execute(a::syncDevices);
    if (s.remoteChat != null) s.remoteChat.tick();
  }

  // ---- B: this phone holds the key, a new computer showed its code -------------------------------------------
  JSONObject inspectJoin(String url) throws Exception {
    JSONObject j = AccountLinkWire.parseJoin(url);
    if (!Network.NAME.equals(j.getString("net"))) throw err("Ese código es de otra red de Vía.");
    if (j.getLong("exp") <= System.currentTimeMillis()) throw err("Ese código venció. Mostrá uno nuevo en la computadora.");
    if (!holdsKey()) throw err("La llave de tu cuenta no está en este celular. Vinculá desde el equipo donde creaste la cuenta.");
    if (nick().isEmpty()) throw err("Primero elegí tu @apodo.");
    JSONObject sum = s.account == null ? null : s.account.summary();
    if (sum != null && sum.optJSONArray("devices") != null && sum.getJSONArray("devices").length() >= AccountCrypto.MAX_DEVICES)
      throw err("Tu cuenta ya tiene " + AccountCrypto.MAX_DEVICES + " equipos. Quitá uno antes de sumar otro.");
    return new JSONObject().put("name", j.getString("name")).put("fingerprint", AccountLinkWire.fingerprint(j.getString("pub"))).put("n", j.getString("n"));
  }

  /** Only after ApprovalPrompt said yes (WebAppActivity.approveAccountJoin): no screen or HTTP path reaches it. */
  boolean needsTotp() {
    synchronized (s) {
      return !s.identity.state.optString("totp", "").isEmpty();
    }
  }

  JSONObject approveJoin(String url, String totpCode) throws Exception {
    inspectJoin(url);
    // With an authenticator set up the code is required too, as on the desktop (one use per 30 s step).
    if (needsTotp()) s.identity.checkTotp(totpCode);
    JSONObject j = AccountLinkWire.parseJoin(url);
    // The relay must know the computer's address before anything is signed (else the answer closes the socket).
    allowedTargets.put(j.getString("addr"), System.currentTimeMillis() + TTL_MS);
    if (onlyContacts()) renewRelay();
    if (!online()) throw err("Sin conexión con el puente: volvé a intentar en un momento.");
    JSONObject linked = s.account.linkDevice(j.getString("pub"), j.getString("name"), "desktop");
    waitOnline(); // the new own peer can renew the relay socket (only-contacts)
    JSONObject signed;
    synchronized (s) {
      signed = new JSONObject(s.identity.state.getJSONObject("account").getJSONObject("signed").toString());
    }
    String sig = AccountLinkWire.b64url(AccountCrypto.b64ToBytes(AccountCrypto.sign(s.identity.signing, AccountLinkWire.joinAcceptMessage(j.getString("n"), j.getString("addr"), signed))));
    JSONObject payload =
        new JSONObject().put("type", "join.accept").put("n", j.getString("n")).put("net", Network.NAME).put("nick", nick()).put("from", myPub()).put("signed", signed).put("sig", sig);
    try {
      s.remoteChat.send(new JSONObject().put("type", "relay").put("to", j.getString("addr")).put("payload", payload));
    } catch (Exception e) {
      throw err("La computadora quedó sumada, pero el puente se desconectó antes de avisarle. Volvé a escanear el código.");
    }
    return new JSONObject().put("linked", linked);
  }

  private boolean onlyContacts() {
    synchronized (s) {
      return !s.identity.state.optBoolean("allowAnonymousMessages", true);
    }
  }

  /** The relay learns `allowed` only in the auth frame: replace the socket, then wait for it. */
  private void renewRelay() throws InterruptedException {
    RemoteChat rc = s.remoteChat;
    if (rc == null) return;
    rc.disconnect();
    rc.next = 0;
    waitOnline();
  }

  private void waitOnline() throws InterruptedException {
    RemoteChat rc = s.remoteChat;
    for (int i = 0; i < 50 && rc != null && !online(); i++) {
      rc.tick();
      Thread.sleep(200);
    }
  }

  /** "No es mía → salir": undo a join on this phone; a key it had minted before comes back. */
  JSONObject leave() throws Exception {
    java.util.List<String> own = new java.util.ArrayList<>();
    synchronized (s) {
      JSONObject st = s.identity.state;
      if (!st.optBoolean("joined")) throw err("Este celular no está unido a otra cuenta.");
      JSONArray retired = st.optJSONArray("retiredAccounts");
      if (retired != null && retired.length() > 0) {
        JSONObject back = new JSONObject(retired.getJSONObject(retired.length() - 1).toString());
        back.remove("retiredAt");
        retired.remove(retired.length() - 1);
        st.put("accountKey", back);
      } else st.remove("accountKey");
      st.remove("joined");
      st.put("account", new JSONObject());
      JSONObject cid = st.optJSONObject("chatIdentity");
      if (cid != null) st.put("chatIdentity", new JSONObject(cid.toString()).put("handle", ""));
      JSONArray peers = s.peers();
      for (int i = 0; i < peers.length(); i++) {
        JSONObject p = peers.optJSONObject(i);
        if (p != null && p.optBoolean("ownDevice")) own.add(p.optString("id"));
      }
      s.identity.save();
    }
    for (String id : own) s.revoke(id);
    s.changed();
    return new JSONObject().put("left", true);
  }

  /** Addresses this phone may write to while answering a computer (RemoteChat.allowed()). */
  java.util.List<String> relayAllowed() {
    long now = System.currentTimeMillis();
    allowedTargets.entrySet().removeIf(e -> e.getValue() < now);
    return new java.util.ArrayList<>(allowedTargets.keySet());
  }

  JSONObject status() throws Exception {
    JSONObject out = outgoing;
    JSONObject w = JSONObject.NULL.equals(out) || out == null ? null
        : new JSONObject().put("id", out.getString("id")).put("pin", out.getString("pin")).put("nick", out.getJSONObject("offer").getString("nick")).put("exp", out.getJSONObject("offer").getLong("exp"));
    return new JSONObject()
        .put("holdsKey", holdsKey())
        .put("joined", joined())
        .put("fresh", freshProblem().isEmpty())
        .put("waiting", w == null ? JSONObject.NULL : w)
        .put("confirm", JSONObject.NULL)
        .put("nick", nick());
  }
}
