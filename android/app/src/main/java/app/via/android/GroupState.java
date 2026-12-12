package app.via.android;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.HKDFParameters;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Group state (docs/groups.md): the same rules as core/group-state.js, with the same error texts. Checked against
 * test/vectors/group-state.json.
 */
final class GroupState {
  private GroupState() {}

  static final int MAX_MEMBERS = 25;
  static final Set<String> ROLES = new HashSet<>(Arrays.asList("owner", "admin", "writer", "reader"));
  static final Set<String> STATUSES = new HashSet<>(Arrays.asList("invited", "joined"));
  static final Set<String> WRITERS = new HashSet<>(Arrays.asList("owner", "admin", "writer"));
  private static final String KEYS = "epoch,group,members,name,nonce,owner,prev,rekey,ts,v,version,writeKey";
  private static final String HEX64 = "[a-f0-9]{64}";

  static final class Step {
    final String kind, signer, hash;
    final JSONObject state;
    final boolean revoked;

    Step(String kind, String signer, String hash, JSONObject state, boolean revoked) {
      this.kind = kind;
      this.signer = signer;
      this.hash = hash;
      this.state = state;
      this.revoked = revoked;
    }
  }

  static final class Invalid extends Exception {
    Invalid(String m) {
      super(m);
    }
  }

  // ---- hashes and names -----------------------------------------------------------------------------------------
  static byte[] sha256(byte[] b) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(b);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static String sha256hex(String s) {
    return AccountCrypto.hex(sha256(s.getBytes(StandardCharsets.UTF_8)));
  }

  static String b64url(byte[] b) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }

  static String groupIdOf(String owner, String nonce) {
    return sha256hex("via-group-id-v1\n" + owner + "\n" + nonce);
  }

  /** The relay slot changes every epoch and comes from the secret [F-3]. */
  static String slotFromSeed(byte[] slotSeed) {
    return sha256hex("via-group-slot-v2\n" + b64url(slotSeed));
  }

  private static final byte[] ED25519_SPKI = {0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00};

  static boolean isEd25519Spki(Object key) {
    if (!(key instanceof String)) return false;
    try {
      byte[] b = AccountCrypto.b64ToBytes((String) key);
      if (b.length != 44) return false;
      for (int i = 0; i < ED25519_SPKI.length; i++) if (b[i] != ED25519_SPKI[i]) return false;
      return AccountCrypto.bytesToB64(b).equals(key);
    } catch (Exception e) {
      return false;
    }
  }

  static String stateMessage(JSONObject state) {
    return "via-group-state-v1\n" + AccountCrypto.canonical(state);
  }

  static String stateHash(JSONObject state) {
    return sha256hex(stateMessage(state));
  }

  static String blobAad(String slot, long version) {
    return "via-group-blob-v1\n" + slot + "\n" + version;
  }

  static String putMessage(String slot, long version, JSONObject blob, String writeKey) {
    String h = b64url(sha256(AccountCrypto.canonical(blob).getBytes(StandardCharsets.UTF_8)));
    return "via-group-put-v2\n" + slot + "\n" + version + "\n" + h + "\n" + writeKey;
  }

  // ---- epoch keys -----------------------------------------------------------------------------------------------
  static byte[] hkdf(byte[] ikm, String info) {
    HKDFBytesGenerator g = new HKDFBytesGenerator(new SHA256Digest());
    g.init(new HKDFParameters(ikm, new byte[32], info.getBytes(StandardCharsets.UTF_8)));
    byte[] out = new byte[32];
    g.generateBytes(out, 0, 32);
    return out;
  }

  /** { stateKey (hex), writeSeed (hex), writeKey (SPKI b64), slot } for secret (b64url, 32 B). */
  static JSONObject epochKeys(String secret, String group, long epoch) throws Exception {
    byte[] ikm = AccountCrypto.b64ToBytes(secret);
    if (ikm.length != 32) throw new Invalid("Clave del grupo inválida.");
    byte[] stateKey = hkdf(ikm, "via-group-state-key-v1\n" + group + "\n" + epoch);
    byte[] writeSeed = hkdf(ikm, "via-group-write-v1\n" + group + "\n" + epoch);
    String slot = slotFromSeed(hkdf(ikm, "via-group-slot-v1\n" + group + "\n" + epoch));
    String writeKey = AccountCrypto.spkiOf(new Ed25519PrivateKeyParameters(writeSeed, 0));
    return new JSONObject().put("stateKey", AccountCrypto.hex(stateKey)).put("writeSeed", AccountCrypto.hex(writeSeed)).put("writeKey", writeKey).put("slot", slot);
  }

  static String signWithSeed(byte[] seed, String message) {
    return AccountCrypto.sign(new Ed25519PrivateKeyParameters(seed, 0), message);
  }

  // ---- relay blob -----------------------------------------------------------------------------------------------
  static JSONObject sealBlob(JSONObject signed, byte[] stateKey, String slot, long version, byte[] iv) throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(stateKey, "AES"), new GCMParameterSpec(128, iv));
    c.updateAAD(blobAad(slot, version).getBytes(StandardCharsets.UTF_8));
    byte[] ct = c.doFinal(AccountCrypto.canonical(signed).getBytes(StandardCharsets.UTF_8));
    return new JSONObject().put("iv", b64url(iv)).put("ct", b64url(ct));
  }

  static JSONObject openBlob(JSONObject blob, byte[] stateKey, String slot, long version) throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(stateKey, "AES"), new GCMParameterSpec(128, AccountCrypto.b64ToBytes(blob.getString("iv"))));
    c.updateAAD(blobAad(slot, version).getBytes(StandardCharsets.UTF_8));
    return new JSONObject(new String(c.doFinal(AccountCrypto.b64ToBytes(blob.getString("ct"))), StandardCharsets.UTF_8));
  }

  // ---- shape ----------------------------------------------------------------------------------------------------
  private static boolean isInt(Object v) {
    return AccountCrypto.safeInt(v) && ((Number) v).doubleValue() == Math.rint(((Number) v).doubleValue());
  }

  private static String sortedKeys(JSONObject o) {
    List<String> k = new ArrayList<>();
    for (Iterator<String> it = o.keys(); it.hasNext(); ) k.add(it.next());
    Collections.sort(k);
    return String.join(",", k);
  }

  private static boolean str(JSONObject o, String k) {
    return o.opt(k) instanceof String;
  }

  static String shapeError(Object raw) {
    if (!(raw instanceof JSONObject)) return "Estado de grupo inválido.";
    JSONObject s = (JSONObject) raw;
    if (!sortedKeys(s).equals(KEYS)) return "Estado de grupo con campos inválidos.";
    if (!isInt(s.opt("v")) || s.optLong("v") != 1) return "Versión de formato desconocida.";
    if (!str(s, "group") || !str(s, "owner") || !s.optString("group").matches(HEX64) || !s.optString("owner").matches(HEX64))
      return "Id de grupo o de dueño inválido.";
    if (!str(s, "nonce") || !s.optString("nonce").matches("[A-Za-z0-9_-]{22}")) return "Nonce inválido.";
    if (!isInt(s.opt("version")) || s.optLong("version") < 1) return "Versión inválida.";
    if (!isInt(s.opt("epoch")) || s.optLong("epoch") < 1) return "Número de clave del grupo inválido.";
    if (!isInt(s.opt("ts")) || s.optLong("ts") < 0) return "Hora inválida.";
    boolean prevOk = s.optLong("version") == 1 ? "".equals(s.opt("prev")) : str(s, "prev") && s.optString("prev").matches(HEX64);
    if (!prevOk) return "Enlace a la versión anterior inválido.";
    if (!str(s, "name")) return "Nombre de grupo inválido.";
    String name = s.optString("name");
    if (AccountCrypto.jsTrim(name).isEmpty() || !name.equals(AccountCrypto.jsTrim(name)) || name.length() > 60) return "Nombre de grupo inválido.";
    if (!isEd25519Spki(s.opt("writeKey"))) return "Clave de escritura inválida.";
    if (!(s.opt("rekey") instanceof Boolean)) return "Marca de cambio de clave inválida.";
    JSONArray members = s.optJSONArray("members");
    if (members == null || members.length() == 0) return "El grupo no tiene integrantes.";
    if (members.length() > MAX_MEMBERS) return "Máximo " + MAX_MEMBERS + " personas por grupo.";
    String last = "";
    int owners = 0;
    JSONObject owner = null;
    for (int i = 0; i < members.length(); i++) {
      JSONObject m = members.optJSONObject(i);
      if (m == null || !sortedKeys(m).equals("account,nick,role,status")) return "Integrante inválido.";
      if (!str(m, "account") || !m.optString("account").matches(HEX64) || m.optString("account").compareTo(last) <= 0)
        return "Integrantes desordenados o repetidos.";
      if (!str(m, "nick") || !AccountCrypto.cleanNick(m.optString("nick")).equals(m.optString("nick"))) return "Apodo de integrante inválido.";
      if (!str(m, "role") || !str(m, "status") || !ROLES.contains(m.optString("role")) || !STATUSES.contains(m.optString("status")))
        return "Rol o estado de integrante inválido.";
      last = m.optString("account");
      if ("owner".equals(m.optString("role"))) {
        owners++;
        owner = m;
      }
    }
    if (owners != 1 || !owner.optString("account").equals(s.optString("owner")) || !"joined".equals(owner.optString("status")))
      return "El dueño debe estar y ser único.";
    return "";
  }

  // ---- signature ------------------------------------------------------------------------------------------------
  /** The newest verified map (inner `map`) known for an account, or null [F-1]. */
  interface LatestMap {
    JSONObject of(String accountId);
  }

  /** Returns { signer, nick, "revoked"|"" } or throws Invalid. */
  static String[] verifySigned(JSONObject signed, LatestMap latestMapOf) throws Invalid {
    if (signed == null || !(signed.opt("by") instanceof JSONObject) || !(signed.opt("sig") instanceof String))
      throw new Invalid("Versión de grupo sin firma.");
    String err = shapeError(signed.opt("state"));
    if (!err.isEmpty()) throw new Invalid(err);
    JSONObject by = signed.optJSONObject("by");
    JSONObject smap = by.optJSONObject("map");
    JSONObject map = smap == null ? null : smap.optJSONObject("map");
    String signer;
    try {
      if (map == null || !(map.opt("account") instanceof String)) throw new IllegalArgumentException();
      signer = AccountCrypto.keyId(map.getString("account"));
    } catch (Exception e) {
      throw new Invalid("Mapa del firmante inválido.");
    }
    JSONObject res = AccountCrypto.verifyDeviceMap(smap, "", "", 0);
    if (!res.optBoolean("ok")) throw new Invalid("Mapa del firmante: " + res.optString("error"));
    JSONObject dev = by.opt("key") instanceof String ? AccountCrypto.deviceIn(map, by.optString("key")) : null;
    if (dev == null || !"ed25519".equals(dev.optString("alg"))) throw new Invalid("El equipo que firma no está en su cuenta.");
    if (!AccountCrypto.verifySig(AccountCrypto.spkiB64(by.optString("key")), "ed25519", signed.optString("sig"), stateMessage(signed.optJSONObject("state"))))
      throw new Invalid("Firma del grupo inválida.");
    JSONObject latest = latestMapOf == null ? null : latestMapOf.of(signer);
    boolean revoked = latest != null && latest.optLong("version") > map.optLong("version") && AccountCrypto.deviceIn(latest, by.optString("key")) == null;
    return new String[] {signer, map.optString("nick"), revoked ? "revoked" : ""};
  }

  // ---- transitions ----------------------------------------------------------------------------------------------
  private static LinkedHashMap<String, JSONObject> byAccount(JSONArray members) {
    LinkedHashMap<String, JSONObject> out = new LinkedHashMap<>();
    for (int i = 0; i < members.length(); i++) out.put(members.optJSONObject(i).optString("account"), members.optJSONObject(i));
    return out;
  }

  private static boolean same(Object a, Object b) {
    return AccountCrypto.canonical(a).equals(AccountCrypto.canonical(b));
  }

  private static JSONArray mapMembers(JSONArray in, String account, String status, boolean drop) throws Exception {
    JSONArray out = new JSONArray();
    for (int i = 0; i < in.length(); i++) {
      JSONObject m = in.getJSONObject(i);
      if (!m.optString("account").equals(account)) out.put(m);
      else if (!drop) out.put(new JSONObject(m.toString()).put("status", status));
    }
    return out;
  }

  static Step verifyStep(JSONObject prev, JSONObject signed, LatestMap latestMapOf) throws Exception {
    String[] sg = verifySigned(signed, latestMapOf);
    String signer = sg[0];
    boolean revoked = !sg[2].isEmpty();
    JSONObject s = signed.getJSONObject("state");
    LinkedHashMap<String, JSONObject> N = byAccount(s.getJSONArray("members"));

    if (prev == null) {
      if (s.getLong("version") != 1 || s.getLong("epoch") != 1) throw new Invalid("La creación debe ser la versión 1, con la primera clave del grupo.");
      if (!s.getString("group").equals(groupIdOf(s.getString("owner"), s.getString("nonce")))) throw new Invalid("El id del grupo no corresponde a su dueño.");
      if (!signer.equals(s.getString("owner"))) throw new Invalid("Sólo el dueño crea el grupo.");
      if (!N.get(signer).optString("nick").equals(sg[1])) throw new Invalid("El apodo del dueño no coincide con su cuenta.");
      if (s.getBoolean("rekey")) throw new Invalid("Marca de cambio de clave inválida.");
      for (JSONObject m : N.values())
        if (!m.optString("account").equals(s.getString("owner")) && !"invited".equals(m.optString("status")))
          throw new Invalid("Al crear, los demás quedan invitados.");
      return new Step("create", signer, stateHash(s), s, revoked);
    }

    if (!s.getString("group").equals(prev.getString("group")) || !s.getString("nonce").equals(prev.getString("nonce"))
        || !s.getString("owner").equals(prev.getString("owner")))
      throw new Invalid("Esa versión es de otro grupo.");
    if (s.getLong("version") != prev.getLong("version") + 1) throw new Invalid("Versión fuera de orden.");
    if (!s.getString("prev").equals(stateHash(prev))) throw new Invalid("La versión no sigue a la anterior.");
    long e = s.getLong("epoch"), pe = prev.getLong("epoch");
    boolean sameKey = s.getString("writeKey").equals(prev.getString("writeKey"));
    if (e == pe ? !sameKey : (e != pe + 1 || sameKey)) throw new Invalid("Cambio de clave del grupo inválido.");
    LinkedHashMap<String, JSONObject> P = byAccount(prev.getJSONArray("members"));
    JSONObject me = P.get(signer);
    if (me == null) throw new Invalid("Quien firma no es integrante.");
    List<String> removed = new ArrayList<>(), added = new ArrayList<>();
    for (String a : P.keySet()) if (!N.containsKey(a)) removed.add(a);
    for (String a : N.keySet()) if (!P.containsKey(a)) added.add(a);
    boolean rekeyed = e != pe, sameName = s.getString("name").equals(prev.getString("name"));
    boolean rk = s.getBoolean("rekey"), prk = prev.getBoolean("rekey");
    String owner = prev.getString("owner");
    if (rekeyed && rk) throw new Invalid("Marca de cambio de clave inválida.");

    if (removed.size() == 1 && removed.get(0).equals(signer) && added.isEmpty() && sameName
        && same(s.getJSONArray("members"), mapMembers(prev.getJSONArray("members"), signer, null, true))) {
      if (signer.equals(owner)) throw new Invalid("El dueño no puede salir del grupo.");
      if (rekeyed) throw new Invalid("Quien sale no puede cambiar la clave del grupo.");
      if (!rk) throw new Invalid("Después de una salida hay que cambiar la clave del grupo.");
      return new Step("leave", signer, stateHash(s), s, revoked);
    }
    JSONObject mine = N.get(signer);
    if (added.isEmpty() && removed.isEmpty() && !rekeyed && sameName && rk == prk && mine != null
        && !mine.optString("nick").equals(me.optString("nick"))) {
      JSONArray want = new JSONArray();
      JSONArray pm = prev.getJSONArray("members");
      for (int i = 0; i < pm.length(); i++) {
        JSONObject m = pm.getJSONObject(i);
        want.put(m.optString("account").equals(signer) ? new JSONObject(m.toString()).put("nick", mine.optString("nick")) : m);
      }
      if (same(s.getJSONArray("members"), want)) {
        if (!mine.optString("nick").equals(sg[1])) throw new Invalid("El apodo nuevo no es el de tu cuenta.");
        return new Step("nick", signer, stateHash(s), s, revoked);
      }
    }
    if ("invited".equals(me.optString("status"))) {
      JSONArray want = mapMembers(prev.getJSONArray("members"), signer, "joined", false);
      if (rekeyed || !sameName || rk != prk || !same(s.getJSONArray("members"), want)) throw new Invalid("Al aceptar sólo cambia tu estado.");
      return new Step("accept", signer, stateHash(s), s, revoked);
    }
    if (!"owner".equals(me.optString("role")) && !"admin".equals(me.optString("role"))) throw new Invalid("Sólo un admin cambia el grupo.");
    if (!removed.isEmpty() && !rekeyed) throw new Invalid("Si quitás a alguien, hay que cambiar la clave del grupo.");
    if (!rekeyed && (prk || rk)) throw new Invalid("Después de una salida hay que cambiar la clave del grupo.");
    boolean isOwner = signer.equals(owner);
    for (String a : removed) {
      if (a.equals(owner)) throw new Invalid("Nadie puede quitar al dueño.");
      if ("admin".equals(P.get(a).optString("role")) && !isOwner) throw new Invalid("Sólo el dueño quita admins.");
    }
    for (String a : added) {
      JSONObject m = N.get(a);
      if (!"invited".equals(m.optString("status"))) throw new Invalid("Quien entra queda invitado hasta aceptar.");
      String r = m.optString("role");
      if ("owner".equals(r) || ("admin".equals(r) && !isOwner)) throw new Invalid("Sólo el dueño nombra admins.");
    }
    for (Map.Entry<String, JSONObject> en : N.entrySet()) {
      JSONObject o = P.get(en.getKey()), m = en.getValue();
      if (o == null) continue;
      if (en.getKey().equals(owner) && !same(m, o)) throw new Invalid("Nadie puede cambiar al dueño.");
      if (!m.optString("status").equals(o.optString("status")) || !m.optString("nick").equals(o.optString("nick")))
        throw new Invalid("Un admin no cambia el estado de otro integrante.");
      String r = m.optString("role"), or = o.optString("role");
      if (!r.equals(or) && ("owner".equals(r) || (("admin".equals(r) || "admin".equals(or)) && !isOwner)))
        throw new Invalid("Sólo el dueño nombra o quita admins.");
    }
    return new Step("edit", signer, stateHash(s), s, revoked);
  }

  /** Verifies chain on top of `from` (null = start at version 1). Throws Invalid("vN: …") at the first bad step. */
  static List<Step> verifyChain(JSONArray chain, JSONObject from, LatestMap latestMapOf) throws Exception {
    List<Step> steps = new ArrayList<>();
    JSONObject cur = from, before = null;
    long pending = 0;
    for (int i = 0; i < chain.length(); i++) {
      JSONObject signed = chain.getJSONObject(i);
      Step st;
      try {
        st = verifyStep(cur, signed, latestMapOf);
      } catch (Invalid e) {
        JSONObject sj = signed.optJSONObject("state");
        throw new Invalid("v" + (sj != null && sj.has("version") ? sj.opt("version") : "?") + ": " + e.getMessage());
      }
      // The confirmer must already be a joined owner or admin in the state before the first unconfirmed step.
      if (st.revoked) { if (pending == 0) { pending = st.state.getLong("version"); before = cur; } }
      else if (pending != 0 && before != null) {
        JSONArray ms = before.getJSONArray("members");
        for (int j = 0; j < ms.length(); j++) {
          JSONObject m = ms.getJSONObject(j);
          String role = m.optString("role");
          if (m.optString("account").equals(st.signer) && "joined".equals(m.optString("status")) && ("owner".equals(role) || "admin".equals(role))) { pending = 0; before = null; break; }
        }
      }
      steps.add(st);
      cur = st.state;
    }
    if (pending != 0) throw new Invalid("v" + pending + ": Firmado por un equipo dado de baja y nadie lo confirmó después.");
    return steps;
  }

  /** The sender could write at the cited version AND at my head [F-2]. */
  static boolean canPost(JSONObject cited, JSONObject head, String account) {
    return canWrite(cited, account) && canWrite(head, account);
  }

  static boolean canWrite(JSONObject state, String account) {
    JSONArray ms = state == null ? null : state.optJSONArray("members");
    if (ms == null) return false;
    for (int i = 0; i < ms.length(); i++) {
      JSONObject m = ms.optJSONObject(i);
      if (m != null && account.equals(m.optString("account")))
        return "joined".equals(m.optString("status")) && WRITERS.contains(m.optString("role"));
    }
    return false;
  }
}
