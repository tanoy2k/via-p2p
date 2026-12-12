package app.via.android;

import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What a remote device says about itself is never trusted for authority (core/peer-trust.js, security review C2/H5/C3):
 * - "one of my devices" comes only from my signed device map (People.isOwn),
 * - "a device of @nick" comes only from @nick's signed map in the directory (Account.bindVerifiedNick).
 * Peers built from pairing or nearby offers keep display and transport fields; everything else is dropped.
 * Pure: no Android classes, so the JVM harness runs it against Node.
 */
final class PeerTrust {
  private PeerTrust() {}

  static final String[] KEEP = {
    "id", "name", "chatAlias", "platform", "publicKey", "fingerprint", "cert", "host", "port", "chatIdentity", "secured"
  };

  static String norm(String k) {
    return String.valueOf(k == null ? "" : k).replaceAll("\\s+", "");
  }

  /** cleanRemotePeer(raw, peers): whitelist + refuse '@' ids and an existing id held by another key. */
  static JSONObject clean(JSONObject raw, JSONArray peers) throws AccountCrypto.Failure {
    if (raw == null) throw new AccountCrypto.Failure(400, "Equipo inválido.");
    JSONObject out = new JSONObject();
    try {
      for (String k : KEEP) if (raw.has(k) && !raw.isNull(k)) out.put(k, raw.get(k));
      Object idv = out.opt("id");
      String id = idv instanceof String ? (String) idv : "";
      if (id.isEmpty() || id.length() > 128 || id.startsWith("@"))
        throw new AccountCrypto.Failure(400, "Identificador de equipo inválido.");
      JSONObject ci = out.optJSONObject("chatIdentity");
      if (ci != null) {
        JSONObject c = new JSONObject();
        if (ci.opt("handle") instanceof String) {
          String h = ci.getString("handle").replaceAll("^@+", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9._-]", "");
          c.put("handle", h.length() > 32 ? h.substring(0, 32) : h);
        }
        if (ci.opt("person") instanceof String) {
          String p = ci.getString("person").replaceAll("[\\u0000-\\u001f]", "");
          c.put("person", jsSlice(p, 60));
        }
        out.put("chatIdentity", c);
      } else out.remove("chatIdentity");
      out.put("secured", Boolean.TRUE.equals(out.opt("secured")));
      if (takeover(peers, id, out.optString("publicKey")))
        throw new AccountCrypto.Failure(409, "Ya hay otro equipo con ese identificador.");
    } catch (AccountCrypto.Failure f) {
      throw f;
    } catch (Exception e) {
      throw new AccountCrypto.Failure(400, "Equipo inválido.");
    }
    return out;
  }

  /** An id that already belongs to another key is a takeover attempt, not an update. */
  static boolean takeover(JSONArray peers, String id, String publicKey) {
    for (int i = 0; peers != null && i < peers.length(); i++) {
      JSONObject p = peers.optJSONObject(i);
      if (p != null && p.optString("id").equals(id) && !sameKey(p.optString("publicKey"), publicKey)) return true;
    }
    return false;
  }

  /** Same key: identical text up to whitespace, or the same SPKI in another encoding (PEM vs base64). */
  static boolean sameKey(String a, String b) {
    if (norm(a).equals(norm(b))) return true;
    try {
      String x = AccountCrypto.spkiB64(a);
      return !x.isEmpty() && x.equals(AccountCrypto.spkiB64(b));
    } catch (Exception e) {
      return false;
    }
  }

  /** JS String.prototype.slice(0, n) over UTF-16 code units (same as Java substring). */
  static String jsSlice(String s, int n) {
    return s.length() > n ? s.substring(0, n) : s;
  }

  // ---- web-login approval (core/owner-actions.js auth.approve-web) -------------------------------------

  private static final Pattern VIA_HOST = Pattern.compile("^(?:[a-z0-9-]+\\.)*via-p2p(?:-staging)?\\.pages\\.dev$", Pattern.CASE_INSENSITIVE);

  /**
   * The origin approvals may be POSTed to: https on Vía's own Pages hosts, or http/https loopback (development).
   * Anything else (or anything unparsable) is "" and the approval is refused. The QR cannot pick a path, query or
   * fragment: only the origin is used.
   */
  static String approvalOrigin(String targetHost) {
    String t = String.valueOf(targetHost == null ? "" : targetHost).trim();
    try {
      java.net.URI u = new java.net.URI(t.matches("(?i)^https?://.*") ? t : "https://" + t);
      String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
      String host = u.getHost();
      if (host == null || host.isEmpty() || u.getRawUserInfo() != null) return "";
      host = host.toLowerCase(Locale.ROOT);
      boolean loopback = host.equals("127.0.0.1") || host.equals("localhost");
      boolean ok = (scheme.equals("https") && VIA_HOST.matcher(host).matches()) || (loopback && (scheme.equals("http") || scheme.equals("https")));
      if (!ok) return "";
      int port = u.getPort();
      boolean defPort = port == -1 || (scheme.equals("https") && port == 443) || (scheme.equals("http") && port == 80);
      return scheme + "://" + host + (defPort ? "" : ":" + port);
    } catch (Exception e) {
      return "";
    }
  }

  /** URL.host of an approval origin (host plus non-default port). */
  static String originHost(String origin) {
    return origin.replaceFirst("^[a-z]+://", "");
  }

  /** sha256(raw wpub) hex, first 12 chars, upper case, grouped by 4 ("ABCD EF01 2345"). */
  static String linkFingerprint(String wpubB64url) {
    String h = AccountCrypto.sha256Hex(AccountCrypto.b64ToBytes(wpubB64url)).substring(0, 12).toUpperCase(Locale.ROOT);
    return h.substring(0, 4) + " " + h.substring(4, 8) + " " + h.substring(8, 12);
  }
}
