package app.via.android;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.TimeUnit;
import okhttp3.*;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Account identity v2 on Android (docs/identity.md), same behaviour as core/service.js: the account key exists
 * from the first run (kept in identity.enc, encrypted with the Keystore key like the device seed), this device
 * signs itself into the account's device map, publishes the @nick (v2 claim, legacy handover), protects/recovers
 * the account with phrase + authenticator and turns the other devices of the signed map into own peers.
 *
 * State: identity.state.accountKey = { account, accountId, privateKey (PKCS#8 b64) } (private);
 *        identity.state.account = { signed, recovery, recoveryGatePending, publishedVersion }.
 */
final class Account {
  private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");
  private final ViaService s;
  private final OkHttpClient http =
      new OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(8, TimeUnit.SECONDS).callTimeout(10, TimeUnit.SECONDS).build();
  private volatile boolean directoryPending, devicesPending, ensuring;
  private volatile String directoryPublished = "";
  private volatile long lastDirectoryAt, lastDevicesAt, lastAttemptAt;
  volatile JSONObject directoryStatus;

  Account(ViaService s) {
    this.s = s;
  }

  static final class Http {
    final int status;
    final JSONObject body;

    Http(int status, JSONObject body) {
      this.status = status;
      this.body = body;
    }

    boolean ok() {
      return status >= 200 && status < 300;
    }
  }

  // ---- state ---------------------------------------------------------------------------------------

  private String nick() {
    synchronized (s) {
      JSONObject id = s.identity.state.optJSONObject("chatIdentity");
      return id == null ? "" : id.optString("handle", "").trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    }
  }

  private String person() {
    synchronized (s) {
      JSONObject id = s.identity.state.optJSONObject("chatIdentity");
      return id == null ? "" : id.optString("person", "");
    }
  }

  private JSONObject relay() {
    JSONObject c = s.remoteChat == null ? null : s.remoteChat.settings();
    return c == null || c.optString("endpoint").isEmpty() || c.optString("accessKey").isEmpty() ? null : c;
  }

  /** The relay, or this app's network default when none is set yet: a fresh install that goes straight to "Ya tengo
   * cuenta" has added no contact, which is what used to set it (ViaService.savePeer). Never another network's relay. */
  private JSONObject relayOrDefault() {
    JSONObject c = relay();
    if (c != null || s.remoteChat == null) return c;
    try { s.remoteChat.useDefault(); } catch (Exception e) { android.util.Log.w("Via", "account relay default", e); }
    return relay();
  }

  private JSONObject publicState() throws Exception {
    synchronized (s) {
      JSONObject a = s.identity.state.optJSONObject("account");
      if (a == null) {
        a = new JSONObject();
        s.identity.state.put("account", a);
      }
      return a;
    }
  }

  private String myKey() throws Exception {
    return AccountCrypto.spkiB64(s.identity.me.getString("publicKey"));
  }

  /** ensureAccount(): a random Ed25519 account key once the person creates an account (has a @nick), stored next to the device seed. */
  JSONObject ensureAccount() throws Exception {
    synchronized (s) {
      // A phone that joined an account by easy linking never mints its own (AccountLink, B5).
      if (s.identity.state.optBoolean("joined")) throw new IOException("Este celular es parte de tu cuenta: la llave está en el equipo donde la creaste.");
      JSONObject k = s.identity.state.optJSONObject("accountKey");
      if (k != null && !k.optString("privateKey").isEmpty()) return k;
      k = AccountCrypto.createAccount(new SecureRandom());
      s.identity.state.put("accountKey", k);
      s.identity.save();
      return k;
    }
  }

  /** accountSummary(): { accountId, version, devices, protected, published } or null. */
  JSONObject summary() {
    try {
      synchronized (s) {
        JSONObject k = s.identity.state.optJSONObject("accountKey");
        if (k == null) return null;
        JSONObject a = s.identity.state.optJSONObject("account");
        JSONObject map = a == null || a.optJSONObject("signed") == null ? null : a.getJSONObject("signed").optJSONObject("map");
        JSONArray devices = map == null || map.optJSONArray("devices") == null ? new JSONArray() : new JSONArray(map.getJSONArray("devices").toString());
        String mine = myKey();
        for (int i = 0; i < devices.length(); i++) {
          JSONObject d = devices.optJSONObject(i);
          if (d != null) d.put("self", mine.equals(AccountCrypto.spkiB64(d.optString("key")))).put("fingerprint", AccountLinkWire.fingerprint(d.optString("key")));
        }
        return new JSONObject()
            .put("accountId", k.optString("accountId"))
            .put("version", map == null ? 0 : map.optLong("version", 0))
            .put("devices", devices)
            .put("protected", a != null && a.optJSONObject("recovery") != null)
            .put("published", a == null ? 0 : a.optLong("publishedVersion", 0));
      }
    } catch (Exception e) {
      return null;
    }
  }

  JSONObject status() throws Exception {
    JSONObject sum = summary();
    JSONObject dir = directoryStatus;
    return new JSONObject().put("account", sum == null ? JSONObject.NULL : sum).put("directory", dir == null ? JSONObject.NULL : dir);
  }

  /** accountMap(nick): this device signs the next map version when it is not in the current one. */
  JSONObject accountMap(String nick) throws Exception {
    JSONObject k = ensureAccount();
    synchronized (s) {
      JSONObject a = publicState();
      JSONObject cur = a.optJSONObject("signed");
      JSONObject curMap = cur == null ? null : cur.optJSONObject("map");
      String me = s.identity.me.getString("publicKey");
      if (curMap != null && nick.equals(curMap.optString("nick")) && AccountCrypto.deviceIn(curMap, me) != null) return cur;
      JSONObject self =
          AccountCrypto.deviceEntry(me, "ed25519", s.identity.me.optString("name", "Android"), "android", "software", System.currentTimeMillis());
      JSONArray devices = new JSONArray();
      if (curMap != null && nick.equals(curMap.optString("nick"))) {
        JSONArray old = curMap.optJSONArray("devices");
        for (int i = 0; old != null && i < old.length(); i++)
          if (!self.getString("id").equals(old.getJSONObject(i).optString("id"))) devices.put(old.getJSONObject(i));
      }
      devices.put(self);
      long version = (curMap == null ? 0 : curMap.optLong("version", 0)) + 1;
      JSONObject signed =
          AccountCrypto.signDeviceMap(k.getString("privateKey"), k.getString("account"), nick, version, devices, System.currentTimeMillis());
      a.put("signed", signed);
      s.identity.save();
      return signed;
    }
  }

  // ---- protect / recover -----------------------------------------------------------------------------

  /** "Proteger mi cuenta": wraps the same account key with phrase + the authenticator secret. */
  JSONObject protect(String phrase) throws Exception {
    JSONObject k = ensureAccount();
    String totp;
    synchronized (s) {
      totp = s.identity.state.optString("totp", "");
    }
    if (totp.isEmpty()) throw new IOException("Primero configurá el autenticador (2FA).");
    JSONObject blob;
    try {
      blob =
          AccountCrypto.wrapAccountKey(
              k.getString("privateKey"), k.getString("accountId"), phrase, totp, AccountCrypto.PBKDF2_ITERATIONS, new SecureRandom());
    } catch (AccountCrypto.Failure f) {
      throw new IOException(f.getMessage());
    }
    synchronized (s) {
      publicState().put("recovery", blob).put("recoveryGatePending", true);
      s.identity.save();
    }
    publishNow();
    JSONObject st = directoryStatus;
    if (st == null || !st.optBoolean("ok"))
      throw new IOException(st != null && !st.optString("error").isEmpty() ? st.optString("error") : "No se pudo publicar la copia en el relay.");
    s.changed();
    return summary();
  }

  /** "Ya tengo cuenta": @nick + phrase + a code from the authenticator bring the same account here. */
  JSONObject recover(String rawNick, String phrase, String code) throws Exception {
    JSONObject cfg = relayOrDefault();
    String clean = String.valueOf(rawNick == null ? "" : rawNick).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    if (cfg == null) throw new IOException("Conectá el relay para recuperar la cuenta.");
    Http res = post(cfg, "/v1/web/account-recovery", new JSONObject().put("nick", clean).put("code", code == null ? "" : code));
    if (!res.ok()) throw new IOException(res.body.optString("error", "HTTP " + res.status));
    JSONObject data = res.body;
    // Never roll back to an older map of the same account than the one already verified here.
    long known = 0;
    synchronized (s) {
      JSONObject a = s.identity.state.optJSONObject("account");
      JSONObject cur = a == null ? null : a.optJSONObject("signed");
      JSONObject curMap = cur == null ? null : cur.optJSONObject("map");
      try {
        if (curMap != null && AccountCrypto.spkiB64(curMap.optString("account")).equals(AccountCrypto.spkiB64(data.optString("account"))))
          known = curMap.optLong("version", 0);
      } catch (Exception ignored) {
      }
    }
    JSONObject check = AccountCrypto.verifyDeviceMap(data.optJSONObject("signed"), clean, data.optString("account"), known);
    if (!check.optBoolean("ok")) throw new IOException(check.optString("error"));
    JSONObject unwrapped;
    try {
      unwrapped = AccountCrypto.unwrapAccountKey(data.optJSONObject("recovery"), phrase);
    } catch (AccountCrypto.Failure f) {
      throw new IOException(f.getMessage());
    }
    JSONObject map = check.getJSONObject("map");
    // The recovered private key must be the account's: never adopt a blob that opens to another key.
    String recoveredAccount = AccountCrypto.spkiOf(AccountCrypto.fromPkcs8(unwrapped.getString("privateKey")));
    if (!recoveredAccount.equals(AccountCrypto.spkiB64(map.getString("account"))))
      throw new IOException("La copia de recuperación no corresponde a esa cuenta.");
    synchronized (s) {
      // Recovering puts the account key here: this phone is no longer a joined one (AccountLink).
      JSONObject prev = s.identity.state.optJSONObject("accountKey");
      if (prev != null && !prev.optString("privateKey").isEmpty() && !prev.optString("accountId").equals(check.getString("accountId"))) {
        JSONArray retired = s.identity.state.optJSONArray("retiredAccounts");
        if (retired == null) retired = new JSONArray();
        retired.put(new JSONObject(prev.toString()).put("retiredAt", System.currentTimeMillis()));
        s.identity.state.put("retiredAccounts", retired);
      }
      s.identity.state.remove("joined");
      s.identity.state.put(
          "accountKey",
          new JSONObject()
              .put("account", AccountCrypto.spkiB64(map.getString("account")))
              .put("accountId", check.getString("accountId"))
              .put("privateKey", unwrapped.getString("privateKey")));
      // The 2FA belongs to the account: this device uses the same one.
      s.identity.state.put("totp", unwrapped.getString("totpSecret")).put("lastStep", -1);
      s.identity.state.put("account", new JSONObject().put("signed", data.getJSONObject("signed")).put("recovery", data.getJSONObject("recovery")));
      JSONObject cid = s.identity.state.optJSONObject("chatIdentity");
      cid = cid == null ? new JSONObject() : new JSONObject(cid.toString());
      s.identity.state.put("chatIdentity", cid.put("handle", clean));
      s.identity.save();
    }
    directoryPublished = "";
    if (map.getJSONArray("devices").length() >= AccountCrypto.MAX_DEVICES && AccountCrypto.deviceIn(map, s.identity.me.getString("publicKey")) == null)
      throw new IOException("Tu cuenta ya tiene 5 equipos. Quitá uno desde Ajustes → Tus equipos.");
    publishNow();
    s.changed();
    return summary();
  }

  // ---- directory -------------------------------------------------------------------------------------

  private String fingerprint(String nick, long version, boolean protectedNow) {
    return nick + "|" + person() + "|" + version + "|" + protectedNow;
  }

  /** Forced publish for protect/recover: waits for a background publish in flight so the status is this one's. */
  private void publishNow() throws InterruptedException {
    for (int i = 0; i < 120 && directoryPending; i++) Thread.sleep(100);
    directoryStatus = null;
    publishDirectory(true);
  }

  /** publishDirectory(force): v2 account claim with this device's legacy handover; v1 fallback on 404. */
  void publishDirectory(boolean force) {
    String nick = nick();
    JSONObject cfg = relay();
    if (nick.isEmpty() || cfg == null) return;
    synchronized (s) {
      if (s.identity.state.optBoolean("joined")) return; // the key holder publishes the account
    }
    // A failed publish (offline, 409) is retried at most once a minute, not on every 2 s tick.
    if (!force && directoryStatus != null && !directoryStatus.optBoolean("ok") && System.currentTimeMillis() - lastAttemptAt < 60000) return;
    synchronized (this) {
      if (directoryPending) return;
      directoryPending = true;
    }
    try {
      JSONObject a;
      synchronized (s) {
        a = publicState();
        JSONObject cur = a.optJSONObject("signed");
        long v = cur == null || cur.optJSONObject("map") == null ? 0 : cur.getJSONObject("map").optLong("version", 0);
        if (!force && fingerprint(nick, v, a.optJSONObject("recovery") != null).equals(directoryPublished)
            && System.currentTimeMillis() - lastDirectoryAt < 6 * 3600000L) return;
      }
      if (AccountCrypto.cleanNick(nick).isEmpty()) {
        directoryStatus = new JSONObject().put("ok", false).put("nick", nick).put("error", "Ingresá un @apodo válido.");
        return;
      }
      lastAttemptAt = System.currentTimeMillis();
      JSONObject k = ensureAccount();
      JSONObject signed = accountMap(nick);
      long version = signed.getJSONObject("map").getLong("version");
      long ts = System.currentTimeMillis();
      JSONObject claim = AccountCrypto.signClaim(k.getString("privateKey"), nick, ts, version);
      JSONObject body =
          new JSONObject()
              .put("nick", nick)
              .put("person", person())
              .put("address", s.identity.me.getString("id"))
              .put("signed", signed)
              .put("ts", claim.getLong("ts"))
              .put("sig", claim.getString("sig"))
              .put("migration", AccountCrypto.signMigration(s.identity.signing, nick, k.getString("accountId"), ts));
      boolean protectedNow;
      synchronized (s) {
        JSONObject rec = a.optJSONObject("recovery");
        protectedNow = rec != null;
        if (rec != null) body.put("recovery", rec);
        String totp = s.identity.state.optString("totp", "");
        if (a.optBoolean("recoveryGatePending") && !totp.isEmpty()) body.put("recoveryGate", new JSONObject().put("totp", totp));
      }
      Http res = post(cfg, "/v1/web/account", body);
      if (res.status == 404) {
        publishDirectoryV1(nick, cfg);
        return;
      }
      directoryStatus =
          res.ok()
              ? new JSONObject().put("ok", true).put("nick", nick).put("verified", true).put("secured", true)
              : new JSONObject().put("ok", false).put("nick", nick).put("error", res.body.optString("error", "HTTP " + res.status));
      if (res.ok()) {
        directoryPublished = fingerprint(nick, version, protectedNow);
        lastDirectoryAt = System.currentTimeMillis();
        synchronized (s) {
          publicState().put("publishedVersion", version).put("recoveryGatePending", false);
          s.identity.save();
        }
      }
    } catch (Exception e) {
      try {
        directoryStatus = new JSONObject().put("ok", false).put("nick", nick).put("error", ViaService.message(e));
      } catch (Exception ignored) {
      }
    } finally {
      directoryPending = false;
    }
  }

  private void publishDirectoryV1(String nick, JSONObject cfg) throws Exception {
    long ts = System.currentTimeMillis();
    JSONObject body =
        new JSONObject()
            .put("nick", nick)
            .put("person", person())
            .put("device", s.identity.me.optString("name"))
            .put("platform", "android")
            .put("publicKey", s.identity.me.getString("publicKey"))
            .put("address", s.identity.me.getString("id"))
            .put("ts", ts)
            .put("signature", AccountCrypto.sign(s.identity.signing, "via-directory-v1\n" + nick + "\n" + ts));
    Http res = post(cfg, "/v1/web/directory", body);
    directoryStatus =
        res.ok()
            ? new JSONObject().put("ok", true).put("nick", nick).put("secured", res.body.optBoolean("secured"))
            : new JSONObject().put("ok", false).put("nick", nick).put("error", res.body.optString("error", "HTTP " + res.status));
    if (res.ok()) {
      directoryPublished = nick + "|" + person() + "|v1";
      lastDirectoryAt = System.currentTimeMillis();
    }
  }

  // ---- own devices -----------------------------------------------------------------------------------

  /**
   * syncAccountDevices(): every Ed25519 device of the verified signed map (except this one) becomes a peer with
   * ownDevice=true and id = device id; own peers dropped from the map stop being peers.
   */
  void syncDevices() {
    String nick = nick();
    JSONObject cfg = relay();
    JSONObject k;
    synchronized (s) {
      k = s.identity.state.optJSONObject("accountKey");
    }
    if (k == null || k.optString("account").isEmpty() || nick.isEmpty() || cfg == null) return;
    synchronized (this) {
      if (devicesPending) return;
      devicesPending = true;
    }
    lastDevicesAt = System.currentTimeMillis();
    try {
      Request req =
          new Request.Builder()
              .url(base(cfg) + "/v1/web/directory?nick=" + java.net.URLEncoder.encode(nick, "UTF-8"))
              .header("authorization", "Bearer " + cfg.getString("accessKey"))
              .build();
      Http res = call(req);
      if (!res.ok()) return;
      JSONObject user = res.body.optJSONObject("user");
      if (user == null || user.optJSONObject("signed") == null || !k.getString("accountId").equals(user.optString("accountId"))) return;
      boolean changed = false;
      List<String> dropped = new ArrayList<>();
      List<String> newDevices = new ArrayList<>();
      synchronized (s) {
        JSONObject a = publicState();
        JSONObject cur = a.optJSONObject("signed");
        long known = cur == null || cur.optJSONObject("map") == null ? 0 : cur.getJSONObject("map").optLong("version", 0);
        JSONObject check = AccountCrypto.verifyDeviceMap(user.getJSONObject("signed"), nick, k.getString("account"), known);
        if (!check.optBoolean("ok")) return;
        JSONObject map = check.getJSONObject("map");
        if (map.getLong("version") > known) {
          a.put("signed", user.getJSONObject("signed"));
          changed = true;
        }
        String mine = myKey();
        Set<String> inMap = new HashSet<>();
        JSONArray peers = s.peers();
        JSONArray devices = map.getJSONArray("devices");
        for (int i = 0; i < devices.length(); i++) {
          JSONObject d = devices.getJSONObject(i);
          String key = AccountCrypto.spkiB64(d.getString("key"));
          if (!"ed25519".equals(d.optString("alg")) || key.equals(mine)) continue;
          inMap.add(key);
          JSONObject existing = null;
          for (int j = 0; j < peers.length(); j++) {
            JSONObject p = peers.optJSONObject(j);
            try {
              if (p != null && AccountCrypto.spkiB64(p.optString("publicKey")).equals(key)) {
                existing = p;
                break;
              }
            } catch (Exception ignored) {
            }
          }
          if (existing != null) {
            if (!existing.optBoolean("ownDevice")) {
              existing.put("ownDevice", true);
              changed = true;
            }
            continue;
          }
          if (s.peer(d.getString("id")) != null) continue; // an id held by another key is never taken over
          String name = d.optString("name", "Vía");
          peers.put(
              new JSONObject()
                  .put("id", d.getString("id"))
                  .put("name", name)
                  .put("chatAlias", name)
                  .put("platform", d.optString("platform", "web").isEmpty() ? "web" : d.optString("platform"))
                  .put("publicKey", AccountCrypto.pem(AccountCrypto.b64ToBytes(key)))
                  .put("fingerprint", "")
                  .put("host", "")
                  .put("port", 0)
                  .put("via", new JSONObject().put("nick", nick).put("shortHandle", "@" + nick))
                  .put("ownDevice", true)
                  .put("addedAt", System.currentTimeMillis()));
          if (known > 0) newDevices.add(name);
          changed = true;
        }
        for (int j = 0; j < peers.length(); j++) {
          JSONObject p = peers.optJSONObject(j);
          if (p == null || !p.optBoolean("ownDevice")) continue;
          boolean keep;
          try {
            keep = inMap.contains(AccountCrypto.spkiB64(p.optString("publicKey")));
          } catch (Exception e) {
            keep = false;
          }
          if (!keep) dropped.add(p.optString("id"));
        }
        if (changed) s.identity.save();
      }
      for (String id : dropped) s.revoke(id);
      // Every device of the account hears about a new one (should-fix 6).
      for (String n : newDevices)
        s.notifyIncoming("Se sumó un equipo a tu cuenta", AccountLinkWire.cleanDeviceName(n, "Un equipo") + " · si no fuiste vos, quitalo desde Ajustes → Mis equipos.", "settings");
      if (changed || !dropped.isEmpty()) {
        s.changed();
        if (s.remoteChat != null) s.remoteChat.tick();
      }
    } catch (Exception ignored) {
    } finally {
      devicesPending = false;
    }
  }

  /**
   * linkDevice(): a device that showed its Ed25519 key in a QR (Vía Web) joins the account: the account key signs it
   * into the next map version (max 5), the directory is published and own devices are synced. Like core/service.js.
   */
  JSONObject linkDevice(String publicKey, String name, String platform) throws Exception {
    String nick = nick();
    if (nick.isEmpty()) throw new IOException("Primero elegí tu @nick en este equipo.");
    if (!(org.bouncycastle.crypto.util.PublicKeyFactory.createKey(AccountCrypto.b64ToBytes(publicKey)) instanceof org.bouncycastle.crypto.params.Ed25519PublicKeyParameters))
      throw new IOException("Ese equipo no puede tener sesiones cifradas (clave no Ed25519).");
    JSONObject k = ensureAccount();
    JSONObject cur = accountMap(nick);
    JSONObject entry =
        AccountCrypto.deviceEntry(publicKey, "ed25519", name == null || name.isEmpty() ? "Vía Web" : name, platform == null ? "web" : platform, "software", System.currentTimeMillis());
    synchronized (s) {
      JSONObject signed;
      try {
        signed = AccountCrypto.addDevice(cur, k.getString("privateKey"), k.getString("account"), nick, entry, System.currentTimeMillis());
      } catch (AccountCrypto.Failure f) {
        throw new IOException(f.getMessage());
      }
      if (signed != cur) {
        publicState().put("signed", signed);
        s.identity.save();
      }
    }
    publishNow();
    JSONObject st = directoryStatus;
    if (st == null || !st.optBoolean("ok"))
      throw new IOException("No se pudo publicar el equipo nuevo: " + (st != null && !st.optString("error").isEmpty() ? st.optString("error") : "relay fuera de línea"));
    for (int i = 0; i < 100 && devicesPending; i++) Thread.sleep(100);
    syncDevices();
    s.changed();
    String person = person();
    return new JSONObject().put("id", entry.getString("id")).put("name", entry.getString("name")).put("nick", nick).put("person", person.isEmpty() ? nick : person);
  }

  /** account.device.remove: the account key signs the next map version without that device (never this one). */
  JSONObject removeDevice(String deviceId) throws Exception {
    String nick = nick();
    JSONObject k;
    synchronized (s) {
      if (s.identity.state.optBoolean("joined")) throw new IOException("Solo el equipo con la llave de la cuenta puede quitar equipos.");
      k = s.identity.state.optJSONObject("accountKey");
    }
    if (k == null || k.optString("privateKey").isEmpty()) throw new IOException("Solo el equipo con la llave de la cuenta puede quitar equipos.");
    if (nick.isEmpty()) throw new IOException("Tu cuenta todavía no tiene equipos publicados.");
    String removedName;
    synchronized (s) {
      JSONObject cur = publicState().optJSONObject("signed");
      JSONObject map = cur == null ? null : cur.optJSONObject("map");
      if (map == null) throw new IOException("Tu cuenta todavía no tiene equipos publicados.");
      JSONObject self = AccountCrypto.deviceIn(map, s.identity.me.getString("publicKey"));
      if (self != null && self.optString("id").equals(deviceId)) throw new IOException("No podés quitar este mismo equipo.");
      JSONArray keep = new JSONArray();
      removedName = null;
      JSONArray devices = map.getJSONArray("devices");
      for (int i = 0; i < devices.length(); i++) {
        JSONObject d = devices.getJSONObject(i);
        if (d.optString("id").equals(deviceId)) removedName = d.optString("name");
        else keep.put(d);
      }
      if (removedName == null) throw new IOException("Ese equipo no está en tu cuenta.");
      JSONObject signed = AccountCrypto.signDeviceMap(k.getString("privateKey"), k.getString("account"), nick, map.getLong("version") + 1, keep, System.currentTimeMillis());
      publicState().put("signed", signed);
      s.identity.save();
    }
    publishNow();
    JSONObject st = directoryStatus;
    if (st == null || !st.optBoolean("ok"))
      throw new IOException("Quitamos «" + removedName + "» en este celular, pero no se pudo publicar (" + (st != null && !st.optString("error").isEmpty() ? st.optString("error") : "sin conexión") + "). Se reintenta solo.");
    syncDevices();
    s.changed();
    return new JSONObject().put("removed", deviceId).put("name", removedName);
  }

  /**
   * Approves a via://web-login QR (core/owner-actions.js auth.approve-web): a browser key in the QR is linked to the
   * account first; the approval itself is minimal — never contacts, channels or relay tokens (those reach the browser
   * over the encrypted device sync, or not at all).
   */
  /** auth.approve-web refuses to link a browser until the person confirmed what the other screen shows (review C3). */
  static final class LinkConfirm extends IOException {
    final JSONObject details;

    LinkConfirm(JSONObject details) {
      super("Confirmá que querés sumar este equipo a tu cuenta.");
      this.details = details;
    }
  }

  /**
   * linkConfirmed=false: when the QR carries a browser Ed25519 key, throws LinkConfirm with {name, code, host,
   * fingerprint} and links nothing. The caller shows that, verifies the second factor, and calls again with true.
   * Approvals only go to Vía's own sites (or loopback for development): the QR cannot pick a URL.
   */
  /** The browser's Ed25519 key in the QR (DER), or null when it carries none / another kind of key. */
  static byte[] webKey(String wpub) {
    if (wpub == null || wpub.trim().isEmpty()) return null;
    try {
      byte[] der = AccountCrypto.b64ToBytes(wpub.trim());
      return org.bouncycastle.crypto.util.PublicKeyFactory.createKey(der) instanceof org.bouncycastle.crypto.params.Ed25519PublicKeyParameters ? der : null;
    } catch (Exception e) {
      return null;
    }
  }

  /** What the person must confirm before a browser joins the account: {name, code, host, fingerprint}, or null. */
  static JSONObject linkDetails(String code, String host, String wpub, String wname) throws Exception {
    String origin = PeerTrust.approvalOrigin(host == null ? "" : host.trim());
    if (origin.isEmpty()) throw new IOException("Ese QR no es de un sitio de Vía.");
    if (webKey(wpub) == null) return null;
    String c = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    return new JSONObject().put("name", ViaService.clean(wname == null ? "" : wname, 60)).put("code", c).put("host", PeerTrust.originHost(origin)).put("fingerprint", PeerTrust.linkFingerprint(wpub.trim()));
  }

  JSONObject approveWebLogin(String id, String code, String host, String wpub, String wname, boolean linkConfirmed) throws Exception {
    String challengeId = id == null ? "" : id.trim();
    String c = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    if (challengeId.isEmpty() && c.isEmpty()) throw new IOException("El QR no contiene código de sesión válido.");
    String origin = PeerTrust.approvalOrigin(host == null ? "" : host.trim());
    if (origin.isEmpty()) throw new IOException("Ese QR no es de un sitio de Vía.");
    JSONObject linked = null;
    JSONObject details = linkDetails(c, host, wpub, wname);
    if (details != null) {
      if (!linkConfirmed) throw new LinkConfirm(details);
      String name = details.optString("name");
      linked = linkDevice(AccountCrypto.pem(webKey(wpub)), name.isEmpty() ? "Vía Web" : name, "web");
    }
    String nick = nick();
    String person = ViaService.clean(!person().isEmpty() ? person() : !nick.isEmpty() ? nick : s.identity.me.optString("name", ""), 60);
    JSONObject payload = new JSONObject();
    if (!challengeId.isEmpty()) payload.put("id", challengeId);
    if (!c.isEmpty()) payload.put("code", c);
    payload.put("peerId", s.identity.me.getString("id")).put("publicKey", s.identity.me.getString("publicKey"));
    if (!nick.isEmpty()) payload.put("nick", nick);
    if (!person.isEmpty()) payload.put("person", person);
    String device = ViaService.clean(s.identity.me.optString("name", ""), 60);
    payload.put("device", device.isEmpty() ? "Android" : device);
    if (linked != null) payload.put("linked", true);
    Request req = new Request.Builder().url(origin + "/api/auth/approve").header("accept", "application/json").post(RequestBody.create(payload.toString(), JSON)).build();
    Http res = call(req);
    if (!res.ok()) throw new IOException("El servidor web respondió HTTP " + res.status + (res.body.optString("error").isEmpty() ? "." : " (" + res.body.optString("error") + ")"));
    JSONObject out = new JSONObject().put("ok", true).put("code", c).put("host", PeerTrust.originHost(origin));
    if (linked != null) out.put("linked", linked);
    return out;
  }

  /**
   * bindVerifiedNick(peerId, handle) (core/service.js): "@nick" for a contact is set only when the directory's signed
   * map for that nick lists this peer's key (security review C2). A device saying "I am @bob" is a hint, never an
   * identity. Blocking (network): call it off the UI thread.
   */
  boolean bindVerifiedNick(String peerId, String handle) {
    String n = String.valueOf(handle == null ? "" : handle).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    JSONObject cfg = relay();
    if (n.isEmpty() || n.equals(nick()) || cfg == null) return false;
    String key;
    synchronized (s) {
      JSONObject peer = s.peer(peerId);
      key = peer == null ? "" : peer.optString("publicKey");
    }
    if (key.isEmpty()) return false;
    try {
      Request req =
          new Request.Builder()
              .url(base(cfg) + "/v1/web/directory?nick=" + java.net.URLEncoder.encode(n, "UTF-8"))
              .header("authorization", "Bearer " + cfg.getString("accessKey"))
              .build();
      Http res = call(req);
      JSONObject user = res.ok() ? res.body.optJSONObject("user") : null;
      if (user == null || user.optJSONObject("signed") == null) return false;
      JSONObject check = AccountCrypto.verifyDeviceMap(user.getJSONObject("signed"), n, user.optString("account"), 0);
      if (!check.optBoolean("ok") || AccountCrypto.deviceIn(check.getJSONObject("map"), key) == null) return false;
      synchronized (s) {
        JSONObject peer = s.peer(peerId);
        // The record must still hold the key that was checked.
        if (peer == null || !PeerTrust.sameKey(peer.optString("publicKey"), key)) return false;
        peer.put("via", new JSONObject().put("nick", n).put("shortHandle", "@" + n));
        s.identity.save();
      }
      s.changed();
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  /** The directory entry of @nick ({ signed, account, ... }) or null; the caller verifies the map. Blocking (network). */
  JSONObject directoryUser(String nick) {
    JSONObject cfg = relay();
    if (cfg == null || nick == null || nick.isEmpty()) return null;
    try {
      Request req =
          new Request.Builder()
              .url(base(cfg) + "/v1/web/directory?nick=" + java.net.URLEncoder.encode(nick, "UTF-8"))
              .header("authorization", "Bearer " + cfg.getString("accessKey"))
              .build();
      Http res = call(req);
      return res.ok() ? res.body.optJSONObject("user") : null;
    } catch (Exception e) {
      return null;
    }
  }

  // ---- call rings (core/service.js signRing / verifyRing, docs/identity.md) ---------------------------

  /** call.ring.sign: this device's key signs who calls whom; the screen adds it to the ring as auth. */
  JSONObject signRing(String callId, String calleeNick, boolean withVideo) throws Exception {
    String me = AccountCrypto.cleanNick(nick()), callee = AccountCrypto.cleanNick(calleeNick);
    if (me.isEmpty()) throw new IOException("Elegí tu @apodo antes de llamar.");
    if (callee.isEmpty() || callId == null || callId.isEmpty() || callId.length() > 128) throw new IOException("Llamada inválida.");
    String account;
    synchronized (s) {
      JSONObject k = s.identity.state.optJSONObject("accountKey");
      account = k == null ? "" : k.optString("account", "");
    }
    return AccountCrypto.signRing(s.identity.signing, account, me, callId, callee, withVideo, System.currentTimeMillis());
  }

  /** nick -> { entry, at }: directory entries read for call rings, kept 10 minutes, at most 200 (as core/service.js). */
  private final Map<String, Object[]> ringEntries = new java.util.concurrent.ConcurrentHashMap<>();

  private JSONObject ringEntry(String n) {
    JSONObject user = directoryUser(n);
    if (user != null) {
      ringEntries.put(n, new Object[] {user, System.currentTimeMillis()});
      if (ringEntries.size() > 200) {
        String oldest = null;
        long at = Long.MAX_VALUE;
        for (Map.Entry<String, Object[]> e : ringEntries.entrySet()) {
          long t = (Long) e.getValue()[1];
          if (t < at) { at = t; oldest = e.getKey(); }
        }
        if (oldest != null) ringEntries.remove(oldest);
      }
    }
    return user;
  }

  /**
   * The offline half of verifyRing: the ring's @nick when its signature checks against what this device already
   * trusts, "" otherwise. Another @nick counts only for a stored contact of that @nick with the signing key; this
   * account's own @nick only for a device key in its own verified signed map (by key: a peer naming itself with my
   * @nick never counts). The callee is this account's own @nick. No network: safe on CallService's socket thread.
   */
  String verifyRingLocal(JSONObject auth, String callId, boolean withVideo) {
    try {
      String me = AccountCrypto.cleanNick(nick()), n = AccountCrypto.cleanNick(auth == null ? "" : auth.optString("nick", ""));
      if (me.isEmpty() || n.isEmpty() || callId == null || callId.isEmpty()) return "";
      JSONObject entry = null;
      synchronized (s) {
        if (n.equals(me)) {
          JSONObject a = s.identity.state.optJSONObject("account"), k = s.identity.state.optJSONObject("accountKey");
          JSONObject signed = a == null ? null : a.optJSONObject("signed");
          String account = k == null ? "" : k.optString("account", "");
          if (signed != null && !account.isEmpty()) entry = new JSONObject().put("signed", new JSONObject(signed.toString())).put("account", account);
        } else {
          JSONArray peers = s.peers();
          for (int i = 0; i < peers.length() && entry == null; i++) {
            JSONObject p = peers.optJSONObject(i);
            if (p != null && n.equals(People.nickOf(p)) && PeerTrust.sameKey(p.optString("publicKey"), auth.optString("key", "")))
              entry = new JSONObject().put("nick", n).put("publicKey", p.optString("publicKey"));
          }
        }
      }
      if (entry == null) return "";
      return AccountCrypto.verifyRing(auth, callId, me, withVideo, entry, System.currentTimeMillis()).optBoolean("ok") ? n : "";
    } catch (Exception e) {
      return "";
    }
  }

  /**
   * call.ring.verify: { verified, nick, peerId? }. The ring's @nick counts only when its signature checks against a
   * stored contact of that @nick (verifyRingLocal) or the directory's signed map (cached 10 minutes; read again once
   * when the key is not in the cached copy). The callee is always this account's own @nick. Blocking (network).
   */
  JSONObject verifyRing(JSONObject auth, String callId, boolean withVideo) throws Exception {
    JSONObject no = new JSONObject().put("verified", false);
    String me = AccountCrypto.cleanNick(nick()), n = AccountCrypto.cleanNick(auth == null ? "" : auth.optString("nick", ""));
    if (me.isEmpty() || n.isEmpty() || callId == null || callId.isEmpty()) return no;
    boolean ok = !verifyRingLocal(auth, callId, withVideo).isEmpty();
    if (!ok) {
      Object[] hit = ringEntries.get(n);
      boolean cached = hit != null && System.currentTimeMillis() - (Long) hit[1] < 600000;
      JSONObject r = AccountCrypto.verifyRing(auth, callId, me, withVideo, cached ? (JSONObject) hit[0] : ringEntry(n), System.currentTimeMillis());
      if (!r.optBoolean("ok") && "unknown-key".equals(r.optString("reason")) && cached)
        r = AccountCrypto.verifyRing(auth, callId, me, withVideo, ringEntry(n), System.currentTimeMillis());
      ok = r.optBoolean("ok");
    }
    if (!ok) return no;
    JSONObject out = new JSONObject().put("verified", true).put("nick", n);
    synchronized (s) {
      if (!People.devicesOf(s.identity.state, "@" + n).isEmpty()) out.put("peerId", "@" + n);
    }
    return out;
  }

  /** Fire-and-forget bindVerifiedNick on the service's worker pool. */
  void bindVerifiedNickLater(String peerId, String handle) {
    if (handle == null || handle.trim().isEmpty()) return;
    try {
      s.work.execute(() -> bindVerifiedNick(peerId, handle));
    } catch (Exception ignored) {
    }
  }

  private final Map<String, Long> personLookups = new java.util.concurrent.ConcurrentHashMap<>();

  /**
   * addPersonFromDirectory(nick): a contact by @nick becomes every session-capable (Ed25519) device of their signed
   * map, or the single key of an older unverified entry. Used when another of my devices tells me about a contact.
   */
  List<JSONObject> addPersonFromDirectory(String rawNick) {
    return addPersonFromDirectory(rawNick, false, false);
  }

  /**
   * person.add / invite links (core/owner-actions.js person.add): an explicit request skips the one-minute throttle;
   * verifiedOnly=true accepts only a signed device map (never an older single-key entry).
   */
  List<JSONObject> addPersonFromDirectory(String rawNick, boolean now, boolean verifiedOnly) {
    if (now) personLookups.remove(String.valueOf(rawNick == null ? "" : rawNick).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", ""));
    return addPerson(rawNick, verifiedOnly);
  }

  /**
   * person.add: adds @nick from the directory and returns {ok, conv:'@nick'}, {ok, own:true} for my own nick, or
   * throws when the nick has no device that can receive encrypted messages.
   */
  JSONObject personAdd(String rawNick) throws Exception {
    String n = String.valueOf(rawNick == null ? "" : rawNick).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "").replaceAll("[^a-z0-9._-]", "");
    if (n.length() > 32) n = n.substring(0, 32);
    if (n.isEmpty()) throw new IOException("Ingresá un @apodo.");
    if (n.equals(nick())) return new JSONObject().put("ok", true).put("own", true);
    if (relay() == null) throw new IOException("Conectá el relay para buscar a @" + n + ".");
    addPersonFromDirectory(n, true, true);
    boolean any;
    synchronized (s) {
      any = !People.devicesOf(s.identity.state, "@" + n).isEmpty();
    }
    if (!any) throw new IOException("@" + n + " todavía no tiene un equipo que pueda recibir mensajes cifrados.");
    return new JSONObject().put("ok", true).put("conv", "@" + n);
  }

  private List<JSONObject> addPerson(String rawNick, boolean verifiedOnly) {
    List<JSONObject> added = new ArrayList<>();
    String clean = String.valueOf(rawNick == null ? "" : rawNick).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    JSONObject cfg = relay();
    if (clean.isEmpty() || cfg == null) return added;
    long now = System.currentTimeMillis();
    if (now - personLookups.getOrDefault(clean, 0L) < 60000) return added;
    personLookups.put(clean, now);
    try {
      Request req =
          new Request.Builder()
              .url(base(cfg) + "/v1/web/directory?nick=" + java.net.URLEncoder.encode(clean, "UTF-8"))
              .header("authorization", "Bearer " + cfg.getString("accessKey"))
              .build();
      Http res = call(req);
      if (!res.ok()) return added;
      JSONObject user = res.body.optJSONObject("user");
      if (user == null) return added;
      List<JSONObject> devices = new ArrayList<>();
      if (user.optJSONObject("signed") != null) {
        JSONObject check = AccountCrypto.verifyDeviceMap(user.getJSONObject("signed"), clean, user.optString("account"), 0);
        if (!check.optBoolean("ok")) return added;
        JSONArray list = check.getJSONObject("map").getJSONArray("devices");
        for (int i = 0; i < list.length(); i++) {
          JSONObject d = list.getJSONObject(i);
          if ("ed25519".equals(d.optString("alg")))
            devices.add(new JSONObject().put("id", d.getString("id")).put("name", d.optString("name")).put("platform", d.optString("platform")).put("key", AccountCrypto.spkiB64(d.getString("key"))));
        }
      } else if (!verifiedOnly && !user.optString("publicKey").isEmpty()) {
        String key = AccountCrypto.spkiB64(user.getString("publicKey"));
        devices.add(new JSONObject().put("id", AccountCrypto.keyId(key)).put("name", user.optString("device", "Vía").isEmpty() ? "Vía" : user.optString("device", "Vía")).put("platform", user.optString("platform", "")).put("key", key));
      }
      synchronized (s) {
        String mine = myKey();
        JSONArray peers = s.peers();
        for (JSONObject d : devices) {
          String key = d.getString("key");
          if (key.equals(mine)) continue;
          JSONObject knownPeer = null;
          for (int j = 0; j < peers.length() && knownPeer == null; j++) {
            try {
              if (AccountCrypto.spkiB64(peers.getJSONObject(j).optString("publicKey")).equals(key)) knownPeer = peers.getJSONObject(j);
            } catch (Exception ignored) {
            }
          }
          if (knownPeer != null) {
            // Already a contact (say, it wrote first): the verified map is what proves it is @nick.
            if (user.optJSONObject("signed") != null && !clean.equals(People.nickOf(knownPeer))) {
              knownPeer.put("via", new JSONObject().put("nick", clean).put("shortHandle", "@" + clean));
              added.add(knownPeer);
            }
            continue;
          }
          if (s.peer(d.getString("id")) != null || d.getString("id").startsWith("@")) continue;
          String person = user.optString("person", "");
          JSONObject peer =
              new JSONObject()
                  .put("id", d.getString("id"))
                  .put("name", d.optString("name").isEmpty() ? "Vía" : d.optString("name"))
                  .put("chatAlias", person.isEmpty() ? "@" + clean : person)
                  .put("platform", d.optString("platform", ""))
                  .put("publicKey", AccountCrypto.pem(AccountCrypto.b64ToBytes(key)))
                  .put("fingerprint", "")
                  .put("host", "")
                  .put("port", 0)
                  .put("via", new JSONObject().put("nick", clean).put("shortHandle", "@" + clean))
                  .put("addedAt", System.currentTimeMillis());
          peers.put(peer);
          added.add(peer);
        }
        if (!added.isEmpty()) s.identity.save();
      }
      if (!added.isEmpty()) {
        s.changed();
        if (s.remoteChat != null) s.remoteChat.tick();
      }
    } catch (Exception ignored) {
    }
    return added;
  }

  /**
   * Called from the service tick: directory publish and own devices every ~30 s. The account key is minted only once
   * the person creates an account (a @nick) and this phone did not join one: a fresh phone that is about to scan the
   * computer's code must not have an account of its own (B5).
   */
  void tick() {
    if (s.identity == null) return;
    boolean has;
    synchronized (s) {
      has = s.identity.state.optJSONObject("accountKey") != null || s.identity.state.optBoolean("joined") || nick().isEmpty();
    }
    if (!has && !ensuring) {
      ensuring = true;
      s.work.execute(() -> {
        try {
          ensureAccount();
        } catch (Exception ignored) {
        } finally {
          ensuring = false;
        }
      });
    }
    if (relay() == null) return;
    if (s.remoteChat != null && "online".equals(s.remoteChat.status) && !directoryPending) s.work.execute(() -> publishDirectory(false));
    if (!devicesPending && System.currentTimeMillis() - lastDevicesAt > 30000) {
      lastDevicesAt = System.currentTimeMillis();
      s.work.execute(this::syncDevices);
    }
  }

  // ---- http ------------------------------------------------------------------------------------------

  private static String base(JSONObject cfg) {
    return cfg.optString("endpoint").replaceAll("/+$", "");
  }

  private Http post(JSONObject cfg, String path, JSONObject body) throws Exception {
    Request req =
        new Request.Builder()
            .url(base(cfg) + path)
            .header("authorization", "Bearer " + cfg.getString("accessKey"))
            .post(RequestBody.create(body.toString(), JSON))
            .build();
    return call(req);
  }

  private Http call(Request req) throws Exception {
    try (Response r = http.newCall(req).execute()) {
      ResponseBody b = r.body();
      String text = b == null ? "" : b.string();
      JSONObject json;
      try {
        json = new JSONObject(text);
      } catch (Exception e) {
        json = new JSONObject();
      }
      return new Http(r.code(), json);
    }
  }
}
