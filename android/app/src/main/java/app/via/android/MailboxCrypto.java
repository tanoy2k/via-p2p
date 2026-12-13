package app.via.android;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.AsymmetricCipherKeyPair;
import org.bouncycastle.crypto.SecretWithEncapsulation;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters;
import org.bouncycastle.crypto.params.HKDFParameters;
import org.bouncycastle.crypto.params.X25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.X25519PublicKeyParameters;
import org.bouncycastle.crypto.util.PublicKeyFactory;
import org.bouncycastle.crypto.util.SubjectPublicKeyInfoFactory;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMExtractor;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMGenerator;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMKeyGenerationParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMKeyPairGenerator;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMPrivateKeyParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMPublicKeyParameters;
import org.json.JSONObject;

/**
 * Encrypted relay mailbox (docs/mailbox.md), byte-compatible with core/mailbox-crypto.js: a long-term X25519 +
 * ML-KEM-768 key per device, published signed by the device's Ed25519 key; envelopes sealed with HKDF-SHA-256 over
 * X25519 ‖ ML-KEM secrets (salt = 32 zero bytes, info = ctx) and AES-256-GCM (aad = ctx), signed by the sender.
 * Pure (BouncyCastle + org.json): the JVM harness compiles it as is.
 */
final class MailboxCrypto {
  private MailboxCrypto() {}

  static final long TTL_MS = 7L * 86_400_000L;
  static final int MAX_ENVELOPE = 56000;
  static final Set<String> OPS = new HashSet<>(Arrays.asList("chat.message", "chat.delete", "chat.react", "chat.pin", "chat.receipts", "chat.delivered", "account.sync", "group.state", "group.fetch", "group.key", "group.message"));

  static final class Opened {
    final String op, from, pk;
    final JSONObject body;

    Opened(String op, JSONObject body, String from, String pk) {
      this.op = op;
      this.body = body;
      this.from = from;
      this.pk = pk;
    }
  }

  static String b64u(byte[] b) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }

  static byte[] unb64u(String s) {
    return AccountCrypto.b64ToBytes(s == null ? "" : s); // accepts base64url with or without padding, like Buffer
  }

  static String sha(byte[] b) {
    try {
      return b64u(MessageDigest.getInstance("SHA-256").digest(b));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static String keyText(JSONObject k) {
    return "via-mailbox-key-v1\n" + k.optString("addr") + "\n" + k.optString("x") + "\n" + sha(unb64u(k.optString("ek"))) + "\n" + num(k.opt("at"));
  }

  static String envContext(JSONObject e) {
    return "via-mailbox-v1\n" + e.optString("from") + "\n" + e.optString("to") + "\n" + e.optString("id") + "\n" + num(e.opt("at")) + "\n" + e.optString("epk") + "\n" + sha(unb64u(e.optString("ct")));
  }

  static String envText(JSONObject e) {
    return "via-mailbox-env-v1\n" + envContext(e) + "\n" + e.optString("iv") + "\n" + sha(unb64u(e.optString("data")));
  }

  /** Number as JS prints it in a template string (integers without ".0"). */
  private static String num(Object v) {
    if (v instanceof Integer || v instanceof Long) return v.toString();
    if (v instanceof Number) {
      double d = ((Number) v).doubleValue();
      if (d == Math.rint(d) && Math.abs(d) < 1e21) return new java.math.BigDecimal(d).toBigInteger().toString();
      return Double.toString(d);
    }
    return String.valueOf(v);
  }

  private static boolean finite(Object v) {
    return v instanceof Number && !Double.isNaN(((Number) v).doubleValue()) && !Double.isInfinite(((Number) v).doubleValue());
  }

  static String sig(Ed25519PrivateKeyParameters key, String text) {
    return b64u(AccountCrypto.b64ToBytes(AccountCrypto.sign(key, text))); // base64url, like identity.js signature()
  }

  private static byte[] deriveKey(byte[] shared, byte[] kemSecret, String context) {
    byte[] ikm = new byte[shared.length + kemSecret.length];
    System.arraycopy(shared, 0, ikm, 0, shared.length);
    System.arraycopy(kemSecret, 0, ikm, shared.length, kemSecret.length);
    HKDFBytesGenerator h = new HKDFBytesGenerator(new SHA256Digest());
    h.init(new HKDFParameters(ikm, new byte[32], context.getBytes(StandardCharsets.UTF_8)));
    byte[] out = new byte[32];
    h.generateBytes(out, 0, 32);
    return out;
  }

  private static byte[] x25519(X25519PrivateKeyParameters priv, byte[] pubRaw) {
    byte[] out = new byte[32];
    priv.generateSecret(new X25519PublicKeyParameters(pubRaw, 0), out, 0);
    return out;
  }

  // ---- keys --------------------------------------------------------------------------------------

  /** The device's long-term mailbox keys: { x: raw X25519 private (b64), kem: ML-KEM-768 private encoding (b64) }. */
  static JSONObject createKeys(SecureRandom random) throws Exception {
    MLKEMKeyPairGenerator g = new MLKEMKeyPairGenerator();
    g.init(new MLKEMKeyGenerationParameters(random, MLKEMParameters.ml_kem_768));
    AsymmetricCipherKeyPair kp = g.generateKeyPair();
    return new JSONObject()
        .put("x", AccountCrypto.bytesToB64(new X25519PrivateKeyParameters(random).getEncoded()))
        .put("kem", AccountCrypto.bytesToB64(((MLKEMPrivateKeyParameters) kp.getPrivate()).getEncoded()));
  }

  static X25519PrivateKeyParameters xKey(JSONObject stored) {
    return new X25519PrivateKeyParameters(AccountCrypto.b64ToBytes(stored.optString("x")), 0);
  }

  static MLKEMPrivateKeyParameters kemKey(JSONObject stored) {
    return new MLKEMPrivateKeyParameters(MLKEMParameters.ml_kem_768, AccountCrypto.b64ToBytes(stored.optString("kem")));
  }

  /** publicMailboxKey: { v, addr, x, ek, at, sig } signed by the device key. */
  static JSONObject publicKey(JSONObject stored, String addr, Ed25519PrivateKeyParameters signing, long at) throws Exception {
    JSONObject rec = new JSONObject()
        .put("v", 1)
        .put("addr", addr)
        .put("x", b64u(xKey(stored).generatePublicKey().getEncoded()))
        .put("ek", b64u(kemKey(stored).getPublicKey()))
        .put("at", at);
    return rec.put("sig", sig(signing, keyText(rec)));
  }

  /** verifyMailboxKey: the record is for addr and signed by the device key I already know (PEM or SPKI b64). */
  static boolean verifyKey(JSONObject rec, String addr, String devicePublicKey) {
    try {
      if (rec == null || !(rec.opt("v") instanceof Number) || rec.getInt("v") != 1 || ((Number) rec.get("v")).doubleValue() != 1) return false;
      if (!addr.equals(rec.opt("addr")) || !(rec.opt("x") instanceof String) || !(rec.opt("ek") instanceof String)) return false;
      if (unb64u(rec.getString("x")).length != 32 || unb64u(rec.getString("ek")).length != 1184 || !finite(rec.opt("at"))) return false;
      return rec.opt("sig") instanceof String && AccountCrypto.verifySig(devicePublicKey, "ed25519", rec.getString("sig"), keyText(rec));
    } catch (Exception e) {
      return false;
    }
  }

  // ---- envelopes ---------------------------------------------------------------------------------

  /** sealMailbox: `from`/`to` are relay addresses (sha256 SPKI hex); `key` is the recipient's verified record. */
  static JSONObject seal(String from, String to, byte[] fromSpki, Ed25519PrivateKeyParameters signing, JSONObject key, String op, JSONObject body, String id, long at, SecureRandom random) throws Exception {
    if (!OPS.contains(op)) throw new IllegalArgumentException("Esa operación no puede esperar en el buzón.");
    X25519PrivateKeyParameters eph = new X25519PrivateKeyParameters(random);
    byte[] shared = x25519(eph, unb64u(key.getString("x")));
    SecretWithEncapsulation enc = new MLKEMGenerator(random).generateEncapsulated(new MLKEMPublicKeyParameters(MLKEMParameters.ml_kem_768, unb64u(key.getString("ek"))));
    JSONObject env = new JSONObject()
        .put("v", 1).put("id", id).put("from", from).put("to", to).put("at", at)
        .put("pk", b64u(fromSpki))
        .put("epk", b64u(eph.generatePublicKey().getEncoded()))
        .put("ct", b64u(enc.getEncapsulation()));
    String context = envContext(env);
    byte[] iv = new byte[12];
    random.nextBytes(iv);
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(deriveKey(shared, enc.getSecret(), context), "AES"), new GCMParameterSpec(128, iv));
    c.updateAAD(context.getBytes(StandardCharsets.UTF_8));
    String plain = "{\"op\":" + quote(op) + ",\"body\":" + (body == null ? "{}" : body.toString()) + "}";
    byte[] data = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
    env.put("iv", b64u(iv)).put("data", b64u(data));
    env.put("sig", sig(signing, envText(env)));
    if (env.toString().getBytes(StandardCharsets.UTF_8).length > MAX_ENVELOPE) throw new IllegalArgumentException("Demasiado grande para el buzón.");
    return env;
  }

  private static String quote(String s) {
    StringBuilder b = new StringBuilder();
    AccountCrypto.quote(s, b);
    return b.toString();
  }

  /** openMailbox: checks recipient, age, sender key ↔ from, signature; decrypts; enforces the op whitelist. */
  static Opened open(JSONObject env, String me, JSONObject stored, long maxAgeMs, long now) throws Exception {
    if (env == null || !(env.opt("v") instanceof Number) || ((Number) env.get("v")).doubleValue() != 1 || !me.equals(env.opt("to"))
        || !(env.opt("id") instanceof String) || env.getString("id").length() > 64) throw new SecurityException("Sobre inválido.");
    if (!finite(env.opt("at")) || Math.abs(now - ((Number) env.get("at")).doubleValue()) > maxAgeMs) throw new SecurityException("Sobre vencido.");
    byte[] der = unb64u(env.optString("pk"));
    if (!AccountCrypto.sha256Hex(der).equals(env.opt("from"))) throw new SecurityException("Remitente inválido.");
    if (!(PublicKeyFactory.createKey(der) instanceof Ed25519PublicKeyParameters)) throw new SecurityException("Remitente inválido.");
    String pk = AccountCrypto.pem(der);
    if (!(env.opt("sig") instanceof String) || !AccountCrypto.verifySig(pk, "ed25519", env.getString("sig"), envText(env))) throw new SecurityException("Firma inválida.");
    byte[] shared = x25519(xKey(stored), unb64u(env.optString("epk")));
    byte[] kemSecret = new MLKEMExtractor(kemKey(stored)).extractSecret(unb64u(env.optString("ct")));
    String context = envContext(env);
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(deriveKey(shared, kemSecret, context), "AES"), new GCMParameterSpec(128, unb64u(env.optString("iv"))));
    c.updateAAD(context.getBytes(StandardCharsets.UTF_8));
    JSONObject plain = new JSONObject(new String(c.doFinal(unb64u(env.optString("data"))), StandardCharsets.UTF_8));
    String op = plain.opt("op") instanceof String ? plain.getString("op") : "";
    if (!OPS.contains(op)) throw new SecurityException("Operación no permitida en el buzón.");
    JSONObject body = plain.optJSONObject("body");
    return new Opened(op, body == null ? new JSONObject() : body, env.getString("from"), pk);
  }

  static byte[] spki(Ed25519PrivateKeyParameters key) throws Exception {
    return SubjectPublicKeyInfoFactory.createSubjectPublicKeyInfo(key.generatePublicKey()).getEncoded();
  }
}
