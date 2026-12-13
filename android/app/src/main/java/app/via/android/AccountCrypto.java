package app.via.android;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.generators.PKCS5S2ParametersGenerator;
import org.bouncycastle.crypto.params.AsymmetricKeyParameter;
import org.bouncycastle.crypto.params.ECPublicKeyParameters;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters;
import org.bouncycastle.crypto.params.HKDFParameters;
import org.bouncycastle.crypto.params.KeyParameter;
import org.bouncycastle.crypto.signers.ECDSASigner;
import org.bouncycastle.crypto.signers.Ed25519Signer;
import org.bouncycastle.crypto.util.PrivateKeyFactory;
import org.bouncycastle.crypto.util.PublicKeyFactory;
import org.bouncycastle.crypto.util.SubjectPublicKeyInfoFactory;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Account identity v2 (docs/identity.md), byte-compatible with core/account-map.js and core/account.js.
 * Pure Java + BouncyCastle + org.json: no Android classes, so a JVM harness can compile it as is.
 */
final class AccountCrypto {
  private AccountCrypto() {}

  static final int MAX_DEVICES = 5;
  static final int PBKDF2_ITERATIONS = 600_000;
  static final Set<String> ALGS = new HashSet<>(Arrays.asList("ed25519", "p256"));
  static final Set<String> PROTECTIONS = new HashSet<>(Arrays.asList("hardware", "software"));
  static final String WRAP_INFO = "via-account-wrap-v1";
  // PKCS#8 (RFC 8410) prefix for a bare Ed25519 seed: exactly what Node exports for an Ed25519 key.
  private static final byte[] PKCS8_ED25519 = {
    0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20
  };

  static final class Failure extends Exception {
    final int status;

    Failure(int status, String message) {
      super(message);
      this.status = status;
    }
  }

  // ---- base64 / ids ------------------------------------------------------------------------------

  /** Like b64ToBytes in account-map.js: accepts PEM, url-safe alphabet and missing padding. */
  static byte[] b64ToBytes(String b64) {
    String clean =
        String.valueOf(b64 == null ? "" : b64)
            .replaceAll("-----[^-]+-----", "")
            .replaceAll("\\s+", "")
            .replace('-', '+')
            .replace('_', '/');
    int pad = (4 - (clean.length() % 4)) % 4;
    StringBuilder padded = new StringBuilder(clean);
    for (int i = 0; i < pad; i++) padded.append('=');
    return Base64.getDecoder().decode(padded.toString());
  }

  static String bytesToB64(byte[] b) {
    return Base64.getEncoder().encodeToString(b);
  }

  static String spkiB64(String key) {
    return bytesToB64(b64ToBytes(key));
  }

  static String hex(byte[] b) {
    StringBuilder s = new StringBuilder();
    for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x & 255));
    return s.toString();
  }

  static byte[] unhex(String h) {
    byte[] out = new byte[h.length() / 2];
    for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
    return out;
  }

  static String sha256Hex(byte[] b) {
    try {
      return hex(MessageDigest.getInstance("SHA-256").digest(b));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  /** id of a key = sha256(SPKI DER), hex. */
  static String keyId(String key) {
    return sha256Hex(b64ToBytes(key));
  }

  static String pem(byte[] spki) {
    return "-----BEGIN PUBLIC KEY-----\n"
        + bytesToB64(spki).replaceAll("(.{64})", "$1\n").replaceAll("\n$", "")
        + "\n-----END PUBLIC KEY-----\n";
  }

  // ---- canonical JSON (same output as canonical() + JSON.stringify) ------------------------------

  static String canonical(Object v) {
    StringBuilder s = new StringBuilder();
    canonical(v, s);
    return s.toString();
  }

  private static void canonical(Object v, StringBuilder s) {
    if (v instanceof JSONArray) {
      JSONArray a = (JSONArray) v;
      s.append('[');
      for (int i = 0; i < a.length(); i++) {
        if (i > 0) s.append(',');
        canonical(a.opt(i), s);
      }
      s.append(']');
    } else if (v instanceof JSONObject) {
      JSONObject o = (JSONObject) v;
      List<String> keys = new ArrayList<>();
      for (Iterator<String> it = o.keys(); it.hasNext(); ) keys.add(it.next());
      Collections.sort(keys); // String.compareTo = UTF-16 code unit order, like Array.prototype.sort
      s.append('{');
      boolean first = true;
      for (String k : keys) {
        if (!first) s.append(',');
        first = false;
        quote(k, s);
        s.append(':');
        canonical(o.opt(k), s);
      }
      s.append('}');
    } else if (v == null || v == JSONObject.NULL) {
      s.append("null");
    } else if (v instanceof String) {
      quote((String) v, s);
    } else if (v instanceof Boolean) {
      s.append(v.toString());
    } else if (v instanceof Number) {
      s.append(number((Number) v));
    } else {
      quote(v.toString(), s);
    }
  }

  private static String number(Number n) {
    if (n instanceof Integer || n instanceof Long || n instanceof Short || n instanceof Byte)
      return Long.toString(n.longValue());
    if (n instanceof BigInteger) return n.toString();
    double d = n.doubleValue();
    if (Double.isNaN(d) || Double.isInfinite(d)) return "null";
    if (d == Math.rint(d) && Math.abs(d) < 1e21) return new java.math.BigDecimal(d).toBigInteger().toString();
    return Double.toString(d); // fractional numbers never appear in signed payloads
  }

  /** JSON.stringify for a string: escapes only ", \\ and control characters (lone surrogates as \\uXXXX). */
  static void quote(String str, StringBuilder s) {
    s.append('"');
    for (int i = 0; i < str.length(); i++) {
      char c = str.charAt(i);
      switch (c) {
        case '"': s.append("\\\""); break;
        case '\\': s.append("\\\\"); break;
        case '\b': s.append("\\b"); break;
        case '\f': s.append("\\f"); break;
        case '\n': s.append("\\n"); break;
        case '\r': s.append("\\r"); break;
        case '\t': s.append("\\t"); break;
        default:
          if (c < 0x20) s.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
          else if (Character.isHighSurrogate(c)) {
            if (i + 1 < str.length() && Character.isLowSurrogate(str.charAt(i + 1))) s.append(c).append(str.charAt(++i));
            else s.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
          } else if (Character.isLowSurrogate(c)) s.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
          else s.append(c);
      }
    }
    s.append('"');
  }

  // ---- messages ----------------------------------------------------------------------------------

  static String mapMessage(JSONObject map) {
    return "via-devices-v1\n" + canonical(map);
  }

  static String claimMessage(String nick, long ts, long version) {
    return "via-account-v1\n" + nick + "\n" + ts + "\n" + version;
  }

  static String migrateMessage(String nick, String accountId, long ts) {
    return "via-account-migrate-v1\n" + nick + "\n" + accountId + "\n" + ts;
  }

  static String cleanNick(String raw) {
    String n = String.valueOf(raw == null ? "" : raw).trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    return n.matches("[a-z0-9](?:[a-z0-9._-]{0,30}[a-z0-9])?") && n.length() >= 2 ? n : "";
  }

  // ---- signatures --------------------------------------------------------------------------------

  static String sign(Ed25519PrivateKeyParameters key, String message) {
    Ed25519Signer s = new Ed25519Signer();
    s.init(true, key);
    byte[] b = message.getBytes(StandardCharsets.UTF_8);
    s.update(b, 0, b.length);
    return bytesToB64(s.generateSignature());
  }

  /** verifySig: Ed25519, or P-256 with an IEEE P1363 (r||s) signature over SHA-256. */
  static boolean verifySig(String key, String alg, String sig, String message) {
    try {
      AsymmetricKeyParameter k = PublicKeyFactory.createKey(b64ToBytes(key));
      byte[] m = message.getBytes(StandardCharsets.UTF_8), sg = b64ToBytes(sig);
      if ("ed25519".equals(alg)) {
        if (!(k instanceof Ed25519PublicKeyParameters) || sg.length != 64) return false;
        Ed25519Signer s = new Ed25519Signer();
        s.init(false, k);
        s.update(m, 0, m.length);
        return s.verifySignature(sg);
      }
      if ("p256".equals(alg)) {
        if (!(k instanceof ECPublicKeyParameters) || sg.length != 64) return false;
        ECPublicKeyParameters ec = (ECPublicKeyParameters) k;
        if (ec.getParameters().getCurve().getFieldSize() != 256) return false;
        ECDSASigner s = new ECDSASigner();
        s.init(false, ec);
        return s.verifySignature(
            MessageDigest.getInstance("SHA-256").digest(m),
            new BigInteger(1, Arrays.copyOfRange(sg, 0, 32)),
            new BigInteger(1, Arrays.copyOfRange(sg, 32, 64)));
      }
      return false;
    } catch (Exception e) {
      return false;
    }
  }

  // ---- keys --------------------------------------------------------------------------------------

  static String spkiOf(Ed25519PrivateKeyParameters key) {
    try {
      return bytesToB64(SubjectPublicKeyInfoFactory.createSubjectPublicKeyInfo(key.generatePublicKey()).getEncoded());
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static byte[] pkcs8(Ed25519PrivateKeyParameters key) {
    byte[] seed = key.getEncoded(), out = Arrays.copyOf(PKCS8_ED25519, PKCS8_ED25519.length + 32);
    System.arraycopy(seed, 0, out, PKCS8_ED25519.length, 32);
    return out;
  }

  static Ed25519PrivateKeyParameters fromPkcs8(String b64) throws Exception {
    AsymmetricKeyParameter k = PrivateKeyFactory.createKey(b64ToBytes(b64));
    if (!(k instanceof Ed25519PrivateKeyParameters)) throw new Failure(400, "La llave de la cuenta no es Ed25519.");
    return (Ed25519PrivateKeyParameters) k;
  }

  /** createAccount(): { account: SPKI b64, accountId, privateKey: PKCS#8 b64 }. */
  static JSONObject createAccount(SecureRandom random) throws Exception {
    Ed25519PrivateKeyParameters key = new Ed25519PrivateKeyParameters(random);
    String account = spkiOf(key);
    return new JSONObject().put("account", account).put("accountId", keyId(account)).put("privateKey", bytesToB64(pkcs8(key)));
  }

  // ---- recovery wrap -----------------------------------------------------------------------------

  private static boolean jsSpace(int c) {
    return c == 0x09 || c == 0x0a || c == 0x0b || c == 0x0c || c == 0x0d || c == 0x20 || c == 0xa0 || c == 0x1680
        || (c >= 0x2000 && c <= 0x200a) || c == 0x2028 || c == 0x2029 || c == 0x202f || c == 0x205f
        || c == 0x3000 || c == 0xfeff;
  }

  static String jsTrim(String p) {
    int a = 0, b = p.length();
    while (a < b && jsSpace(p.charAt(a))) a++;
    while (b > a && jsSpace(p.charAt(b - 1))) b--;
    return p.substring(a, b);
  }

  /** normalizePhrase: NFKC, trim, collapse whitespace (JS \s), lower case. */
  static String normalizePhrase(String phrase) {
    String p = Normalizer.normalize(phrase == null ? "" : phrase, Normalizer.Form.NFKC);
    int a = 0, b = p.length();
    while (a < b && jsSpace(p.charAt(a))) a++;
    while (b > a && jsSpace(p.charAt(b - 1))) b--;
    StringBuilder s = new StringBuilder();
    boolean space = false;
    for (int i = a; i < b; i++) {
      char c = p.charAt(i);
      if (jsSpace(c)) {
        if (!space) s.append(' ');
        space = true;
      } else {
        s.append(c);
        space = false;
      }
    }
    return s.toString().toLowerCase(Locale.ROOT);
  }

  static String phraseProblem(String phrase) {
    String p = normalizePhrase(phrase);
    int words = 0;
    for (String w : p.split(" ")) if (!w.isEmpty()) words++;
    if (p.length() >= 12 || words >= 3) return "";
    return "La frase necesita al menos 12 caracteres o 3 palabras.";
  }

  static String cleanTotp(String secret) throws Failure {
    String s = String.valueOf(secret == null ? "" : secret).replaceAll("[\\s=]+", "").toUpperCase(Locale.ROOT);
    if (!s.matches("[A-Z2-7]{16,}")) throw new Failure(400, "El secreto del autenticador es inválido.");
    return s;
  }

  static byte[] wrapKey(String phrase, byte[] salt, String accountId, int iterations) {
    PKCS5S2ParametersGenerator pb = new PKCS5S2ParametersGenerator(new SHA256Digest());
    pb.init(normalizePhrase(phrase).getBytes(StandardCharsets.UTF_8), salt, iterations);
    byte[] k1 = ((KeyParameter) pb.generateDerivedParameters(256)).getKey();
    HKDFBytesGenerator h = new HKDFBytesGenerator(new SHA256Digest());
    h.init(new HKDFParameters(k1, unhex(accountId), WRAP_INFO.getBytes(StandardCharsets.UTF_8)));
    byte[] out = new byte[32];
    h.generateBytes(out, 0, 32);
    return out;
  }

  static JSONObject wrapAccountKey(String privateKeyB64, String accountId, String phrase, String totpSecret, int iterations, SecureRandom random) throws Exception {
    String problem = phraseProblem(phrase);
    if (!problem.isEmpty()) throw new Failure(400, problem);
    byte[] salt = new byte[16], nonce = new byte[12];
    random.nextBytes(salt);
    random.nextBytes(nonce);
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(wrapKey(phrase, salt, accountId, iterations), "AES"), new GCMParameterSpec(128, nonce));
    c.updateAAD(unhex(accountId));
    byte[] der = pkcs8(fromPkcs8(privateKeyB64));
    JSONObject payload = new JSONObject().put("k", bytesToB64(der)).put("totp", cleanTotp(totpSecret));
    byte[] ct = c.doFinal(canonical(payload).getBytes(StandardCharsets.UTF_8)); // {"k":..,"totp":..} = JSON.stringify order
    return new JSONObject()
        .put("v", 2)
        .put("kdf", "pbkdf2-sha256+hkdf")
        .put("iterations", iterations)
        .put("accountId", accountId)
        .put("salt", bytesToB64(salt))
        .put("nonce", bytesToB64(nonce))
        .put("ct", bytesToB64(ct));
  }

  /** Returns { privateKey: PKCS#8 b64, totpSecret }. */
  static JSONObject unwrapAccountKey(JSONObject blob, String phrase) throws Exception {
    String accountId = blob == null ? "" : blob.optString("accountId");
    if (blob == null || blob.optInt("v") != 2 || !accountId.matches("[a-f0-9]{64}"))
      throw new Failure(400, "Copia de recuperación inválida.");
    int iterations = blob.optInt("iterations", 0);
    if (iterations < 1 || iterations > 10_000_000) throw new Failure(400, "Copia de recuperación inválida.");
    byte[] plain;
    try {
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(wrapKey(phrase, b64ToBytes(blob.getString("salt")), accountId, iterations), "AES"), new GCMParameterSpec(128, b64ToBytes(blob.getString("nonce"))));
      c.updateAAD(unhex(accountId));
      plain = c.doFinal(b64ToBytes(blob.getString("ct")));
    } catch (Exception e) {
      throw new Failure(401, "La frase no coincide.");
    }
    JSONObject p = new JSONObject(new String(plain, StandardCharsets.UTF_8));
    Ed25519PrivateKeyParameters key = fromPkcs8(p.getString("k"));
    return new JSONObject().put("privateKey", bytesToB64(pkcs8(key))).put("totpSecret", p.optString("totp"));
  }

  // ---- device map --------------------------------------------------------------------------------

  static JSONObject deviceEntry(String key, String alg, String name, String platform, String protection, long addedAt) throws Exception {
    String k = spkiB64(key);
    String n = jsTrim(name == null || name.isEmpty() ? "Equipo" : name);
    if (n.length() > 60) n = n.substring(0, 60);
    String p = platform == null ? "" : platform;
    if (p.length() > 20) p = p.substring(0, 20);
    return new JSONObject()
        .put("id", keyId(k))
        .put("key", k)
        .put("alg", alg)
        .put("name", n)
        .put("platform", p)
        .put("protection", protection)
        .put("addedAt", addedAt);
  }

  static boolean safeInt(Object v) {
    if (v instanceof Integer || v instanceof Long) return Math.abs(((Number) v).longValue()) <= 9007199254740991L;
    if (v instanceof Number) {
      double d = ((Number) v).doubleValue();
      return d == Math.rint(d) && Math.abs(d) <= 9007199254740991d;
    }
    return false;
  }

  /** verifyDeviceMap: returns { ok, error?, map?, accountId? }. nick/account may be empty. */
  static JSONObject verifyDeviceMap(JSONObject signed, String nick, String account, long minVersion) {
    try {
      JSONObject map = signed == null ? null : signed.optJSONObject("map");
      if (map == null || !(map.opt("v") instanceof Number) || !safeInt(map.opt("v")) || ((Number) map.opt("v")).longValue() != 1)
        return fail("Mapa de equipos inválido.");
      Object ver = map.opt("version");
      if (!safeInt(ver) || ((Number) ver).longValue() < 1) return fail("Versión de mapa inválida.");
      long version = ((Number) ver).longValue();
      if (version < minVersion) return fail("Ese mapa es más viejo que el último conocido.");
      if (nick != null && !nick.isEmpty() && !nick.equals(map.opt("nick"))) return fail("El mapa es de otro @apodo.");
      if (account != null && !account.isEmpty() && !spkiB64(map.optString("account")).equals(spkiB64(account)))
        return fail("El mapa es de otra cuenta.");
      JSONArray devices = map.optJSONArray("devices");
      if (devices == null || devices.length() == 0) return fail("El mapa no tiene equipos.");
      if (devices.length() > MAX_DEVICES) return fail("Máximo " + MAX_DEVICES + " equipos por cuenta.");
      Set<String> seen = new HashSet<>();
      for (int i = 0; i < devices.length(); i++) {
        JSONObject d = devices.optJSONObject(i);
        if (d == null || !ALGS.contains(String.valueOf(d.opt("alg"))) || !(d.opt("alg") instanceof String)
            || !(d.opt("protection") instanceof String) || !PROTECTIONS.contains(d.optString("protection")))
          return fail("Equipo inválido en el mapa.");
        if (!(d.opt("name") instanceof String) || jsTrim(d.getString("name")).isEmpty() || d.getString("name").length() > 60)
          return fail("Nombre de equipo inválido.");
        String id;
        try {
          if (!(d.opt("key") instanceof String)) throw new IllegalArgumentException();
          id = keyId(d.getString("key"));
        } catch (Exception e) {
          return fail("Clave de equipo inválida.");
        }
        if (!id.equals(d.opt("id"))) return fail("El id de un equipo no coincide con su clave.");
        if (!seen.add(id)) return fail("Equipo repetido en el mapa.");
      }
      if (!verifySig(map.optString("account"), "ed25519", signed.optString("sig"), mapMessage(map)))
        return fail("Firma del mapa inválida.");
      return new JSONObject().put("ok", true).put("map", map).put("accountId", keyId(map.getString("account")));
    } catch (Exception e) {
      return fail("Mapa de equipos inválido.");
    }
  }

  private static JSONObject fail(String error) {
    try {
      return new JSONObject().put("ok", false).put("error", error);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static JSONObject deviceIn(JSONObject map, String key) {
    if (map == null) return null;
    String k;
    try {
      k = spkiB64(key);
    } catch (Exception e) {
      return null;
    }
    JSONArray devices = map.optJSONArray("devices");
    if (devices == null) return null;
    for (int i = 0; i < devices.length(); i++) {
      JSONObject d = devices.optJSONObject(i);
      try {
        if (d != null && spkiB64(d.optString("key")).equals(k)) return d;
      } catch (Exception ignored) {
      }
    }
    return null;
  }

  static JSONObject signDeviceMap(String privateKeyB64, String account, String nick, long version, JSONArray devices, long issuedAt) throws Exception {
    if (devices.length() > MAX_DEVICES)
      throw new Failure(409, "Máximo " + MAX_DEVICES + " equipos por cuenta. Quitá uno antes de sumar otro.");
    JSONObject map = new JSONObject()
        .put("v", 1)
        .put("account", spkiB64(account))
        .put("nick", nick)
        .put("version", version)
        .put("issuedAt", issuedAt)
        .put("devices", devices);
    JSONObject signed = new JSONObject().put("map", map).put("sig", sign(fromPkcs8(privateKeyB64), mapMessage(map)));
    JSONObject check = verifyDeviceMap(signed, "", "", 0);
    if (!check.optBoolean("ok")) throw new Failure(400, check.optString("error"));
    return signed;
  }

  /** The next map version with one more device (linkDevice). Returns the same signed map if it is already there. */
  static JSONObject addDevice(JSONObject signed, String privateKeyB64, String account, String nick, JSONObject entry, long issuedAt) throws Exception {
    JSONObject map = signed.getJSONObject("map");
    JSONArray old = map.getJSONArray("devices"), devices = new JSONArray();
    for (int i = 0; i < old.length(); i++) {
      if (entry.getString("id").equals(old.getJSONObject(i).optString("id"))) return signed;
      devices.put(old.getJSONObject(i));
    }
    devices.put(entry);
    return signDeviceMap(privateKeyB64, account, nick, map.getLong("version") + 1, devices, issuedAt);
  }

  static JSONObject signClaim(String privateKeyB64, String nick, long ts, long version) throws Exception {
    return new JSONObject().put("ts", ts).put("sig", sign(fromPkcs8(privateKeyB64), claimMessage(nick, ts, version)));
  }

  static JSONObject signMigration(Ed25519PrivateKeyParameters deviceKey, String nick, String accountId, long ts) throws Exception {
    return new JSONObject().put("ts", ts).put("sig", sign(deviceKey, migrateMessage(nick, accountId, ts)));
  }

  // ---- call rings (ringMessage / verifyRing in core/account-map.js) ------------------------------

  static final long RING_SKEW_MS = 120_000L;

  static String ringMessage(String callId, String calleeNick, String callerNick, long ts, boolean withVideo) {
    try {
      JSONObject o = new JSONObject().put("callId", callId).put("calleeNick", calleeNick).put("callerNick", callerNick).put("ts", ts).put("withVideo", withVideo);
      return "via-call-ring-v1\n" + canonical(o);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  /** The auth a ring carries, signed by this DEVICE's key (never the account key). account may be empty. */
  static JSONObject signRing(Ed25519PrivateKeyParameters deviceKey, String account, String nick, String callId, String calleeNick, boolean withVideo, long ts) throws Exception {
    JSONObject auth = new JSONObject().put("v", 1).put("nick", nick);
    if (account != null && !account.isEmpty()) auth.put("account", spkiB64(account));
    return auth.put("key", spkiOf(deviceKey)).put("alg", "ed25519").put("ts", ts).put("sig", sign(deviceKey, ringMessage(callId, calleeNick, nick, ts, withVideo)));
  }

  private static boolean sameKey(String a, String b) {
    try {
      return a != null && b != null && !a.isEmpty() && !b.isEmpty() && spkiB64(a).equals(spkiB64(b));
    } catch (Exception e) {
      return false;
    }
  }

  private static JSONObject ringFail(String reason) {
    try {
      return new JSONObject().put("ok", false).put("reason", reason);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  /**
   * Checks a ring's auth against what this device trusts about the caller's @nick: entry is its directory entry
   * ({ signed, account } or a legacy { publicKey }) or { nick, publicKey } of a stored contact. calleeNick is this
   * device's own @nick. Returns { ok: true, nick } or { ok: false, reason } ("unknown-key": not in that entry).
   */
  static JSONObject verifyRing(JSONObject auth, String callId, String calleeNick, boolean withVideo, JSONObject entry, long now) {
    try {
      Object v = auth == null ? null : auth.opt("v");
      if (!(v instanceof Number) || ((Number) v).doubleValue() != 1) return ringFail("no-auth");
      String nick = cleanNick(auth.opt("nick") instanceof String ? auth.getString("nick") : ""), callee = cleanNick(calleeNick);
      Object key = auth.opt("key"), sig = auth.opt("sig"), ts = auth.opt("ts");
      if (nick.isEmpty() || callee.isEmpty() || callId == null || callId.isEmpty() || !(key instanceof String) || !(sig instanceof String)) return ringFail("invalid");
      if (!(ts instanceof Number) || !safeInt(ts) || Math.abs(now - ((Number) ts).longValue()) > RING_SKEW_MS) return ringFail("stale");
      long at = ((Number) ts).longValue();
      String k;
      try {
        k = spkiB64((String) key);
      } catch (Exception e) {
        return ringFail("invalid");
      }
      if (entry == null) return ringFail("no-entry");
      String claimed = auth.opt("account") instanceof String ? auth.getString("account") : "";
      String signer, alg;
      JSONObject signed = entry.optJSONObject("signed");
      if (signed != null) {
        String account = entry.optString("account", "");
        JSONObject check = verifyDeviceMap(signed, nick, account.isEmpty() ? claimed : account, 0);
        if (!check.optBoolean("ok")) return ringFail("bad-map");
        JSONObject map = check.getJSONObject("map");
        if (!claimed.isEmpty() && !sameKey(claimed, map.optString("account"))) return ringFail("other-account");
        JSONObject d = deviceIn(map, k);
        if (d == null) return ringFail("unknown-key");
        signer = d.getString("key");
        alg = d.getString("alg");
      } else {
        String en = entry.optString("nick", "");
        if (!en.isEmpty() && !cleanNick(en).equals(nick)) return ringFail("other-nick");
        if (!sameKey(entry.optString("publicKey", ""), k)) return ringFail("unknown-key");
        signer = k;
        alg = "";
      }
      String m = ringMessage(callId, callee, nick, at, withVideo), s = (String) sig;
      boolean ok = alg.isEmpty() ? verifySig(signer, "ed25519", s, m) || verifySig(signer, "p256", s, m) : verifySig(signer, alg, s, m);
      return ok ? new JSONObject().put("ok", true).put("nick", nick) : ringFail("bad-signature");
    } catch (Exception e) {
      return ringFail("invalid");
    }
  }
}
