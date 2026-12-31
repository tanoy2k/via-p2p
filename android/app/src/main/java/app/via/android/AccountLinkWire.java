package app.via.android;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters;
import org.bouncycastle.crypto.util.PublicKeyFactory;
import org.json.JSONObject;

/**
 * Wire format of easy device linking, like core/account-link.js (shared vectors: test/account-link.vectors.json).
 * Pure Java + BouncyCastle + org.json: the JVM harness (scripts/java-interop.sh) compiles it as is.
 */
final class AccountLinkWire {
  private AccountLinkWire() {}

  static final class Bad extends Exception {
    Bad(String m) { super(m); }
  }

  static String sha256Hex(String s) {
    try {
      return AccountCrypto.hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static String b64url(byte[] b) {
    return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }

  static String hmac(byte[] key, String msg) {
    try {
      Mac m = Mac.getInstance("HmacSHA256");
      m.init(new SecretKeySpec(key, "HmacSHA256"));
      return b64url(m.doFinal(msg.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  /** Relay address of a key (PEM or SPKI base64): sha256 of the SPKI DER, hex (core/remote-crypto.js addressOf). */
  static String address(String key) throws Exception {
    return AccountCrypto.hex(MessageDigest.getInstance("SHA-256").digest(AccountCrypto.b64ToBytes(key)));
  }

  static String transcript(String id, String acct, String targetAddr, String devicePub, String sid, long exp, String net) {
    return "via-link-req-v1\n" + id + "\n" + acct + "\n" + targetAddr + "\n" + AccountCrypto.spkiB64(devicePub) + "\n" + sha256Hex(sid) + "\n" + exp + "\n" + net;
  }

  static String offerProof(String sid, String transcript) {
    return hmac(sid.getBytes(StandardCharsets.UTF_8), transcript);
  }

  static String pinProof(String sid, String pin, String transcript) {
    try {
      return hmac(MessageDigest.getInstance("SHA-256").digest((sid + "\n" + pin).getBytes(StandardCharsets.UTF_8)), transcript);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static String mapHash(JSONObject signed) {
    return sha256Hex(AccountCrypto.canonical(signed));
  }

  static String acceptMessage(String id, String requesterAddr, JSONObject signed) {
    return "via-link-accept-v1\n" + id + "\n" + requesterAddr + "\n" + mapHash(signed);
  }

  static String joinAcceptMessage(String n, String joinerAddr, JSONObject signed) {
    return "via-join-accept-v1\n" + n + "\n" + joinerAddr + "\n" + mapHash(signed);
  }

  /** One line, no controls or bidi overrides, at most 40 characters (cleanDeviceName in core/account-link.js). */
  static String cleanDeviceName(String raw, String fallback) {
    String s = String.valueOf(raw == null ? "" : raw)
        .replaceAll("[\\u0000-\\u001f\\u007f-\\u009f\\u061c\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]", " ")
        .replaceAll("\\s+", " ").trim();
    if (s.length() > 40) s = s.substring(0, 40).trim();
    return s.isEmpty() ? fallback : s;
  }

  static String fingerprint(String key) {
    String h = AccountCrypto.hex(sha256(AccountCrypto.b64ToBytes(key))).substring(0, 12).toUpperCase(java.util.Locale.ROOT);
    return h.substring(0, 4) + " " + h.substring(4, 8) + " " + h.substring(8, 12);
  }

  private static byte[] sha256(byte[] b) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(b);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static boolean isEd25519(String key) {
    try {
      return PublicKeyFactory.createKey(AccountCrypto.b64ToBytes(key)) instanceof Ed25519PublicKeyParameters;
    } catch (Exception e) {
      return false;
    }
  }

  static boolean same(String a, String b) {
    return MessageDigest.isEqual(String.valueOf(a).getBytes(StandardCharsets.UTF_8), String.valueOf(b).getBytes(StandardCharsets.UTF_8));
  }

  private static Map<String, String> query(String url, String host) throws Bad {
    URI u;
    try {
      u = new URI(String.valueOf(url == null ? "" : url).trim());
    } catch (Exception e) {
      throw new Bad("Ese código no es de Vía.");
    }
    if (!"via".equalsIgnoreCase(u.getScheme()) || !host.equals(u.getHost())) throw new Bad(host.equals("account-link") ? "Ese código no es para vincular un equipo." : "Ese código no es de una computadora nueva.");
    Map<String, String> q = new HashMap<>();
    String raw = u.getRawQuery();
    if (raw != null) for (String part : raw.split("&")) {
      int i = part.indexOf('=');
      String k = i < 0 ? part : part.substring(0, i), v = i < 0 ? "" : part.substring(i + 1);
      k = URLDecoder.decode(k, StandardCharsets.UTF_8);
      if (!q.containsKey(k)) q.put(k, URLDecoder.decode(v, StandardCharsets.UTF_8));
    }
    if (!"1".equals(q.get("v"))) throw new Bad("Ese código es de otra versión de Vía: actualizá Vía.");
    return q;
  }

  private static long num(String v) throws Bad {
    try {
      long n = Long.parseLong(String.valueOf(v));
      if (Math.abs(n) > 9007199254740991L) throw new Bad("Código incompleto.");
      return n;
    } catch (NumberFormatException e) {
      throw new Bad("Código incompleto.");
    }
  }

  private static boolean net(String n) {
    return "production".equals(n) || "canary".equals(n);
  }

  /** via://account-link?... → { nick, acct, addr, pub (PEM), sid, exp, net } (parseOffer). */
  static JSONObject parseOffer(String url) throws Exception {
    Map<String, String> q = query(url, "account-link");
    String nick = AccountCrypto.cleanNick(q.get("nick"));
    String acct = String.valueOf(q.get("acct")), addr = String.valueOf(q.get("addr")), sid = String.valueOf(q.get("sid"));
    if (nick.isEmpty() || !acct.matches("[a-f0-9]{64}") || !addr.matches("[a-f0-9]{64}") || !sid.matches("[A-Za-z0-9_-]{20,40}") || !net(q.get("net")))
      throw new Bad("Código de vinculación incompleto.");
    long exp = num(q.get("exp"));
    String pub = q.get("pub");
    if (pub == null || !isEd25519(pub) || !address(pub).equals(addr)) throw new Bad("Código de vinculación inválido.");
    return new JSONObject().put("nick", nick).put("acct", acct).put("addr", addr).put("pub", AccountCrypto.pem(AccountCrypto.b64ToBytes(pub)))
        .put("sid", sid).put("exp", exp).put("net", q.get("net"));
  }

  /** via://account-join?... → { pub (PEM), addr, n, exp, net, name } (parseJoin). */
  static JSONObject parseJoin(String url) throws Exception {
    Map<String, String> q = query(url, "account-join");
    String addr = String.valueOf(q.get("addr")), n = String.valueOf(q.get("n"));
    if (!addr.matches("[a-f0-9]{64}") || !n.matches("[A-Za-z0-9_-]{16,40}") || !net(q.get("net"))) throw new Bad("Código incompleto.");
    long exp = num(q.get("exp"));
    String pub = q.get("pub");
    if (pub == null || !isEd25519(pub) || !address(pub).equals(addr)) throw new Bad("Código inválido.");
    return new JSONObject().put("pub", AccountCrypto.pem(AccountCrypto.b64ToBytes(pub))).put("addr", addr).put("n", n).put("exp", exp)
        .put("net", q.get("net")).put("name", cleanDeviceName(q.get("name"), "Computadora"));
  }

  static String enc(String v) {
    return URLEncoder.encode(v, StandardCharsets.UTF_8);
  }
}
