package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import java.security.SecureRandom; import java.util.*; import org.json.*;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
/** JSON-lines driver for MailboxCrypto: one Android device (Ed25519 key + mailbox keys). */
public final class MailHarness {
  static Ed25519PrivateKeyParameters dev = new Ed25519PrivateKeyParameters(new SecureRandom());
  static JSONObject stored;
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); PrintStream out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject();
      try { r.put("v", run(q)); } catch (Exception e) { r.put("error", String.valueOf(e.getMessage())); }
      out.println(r.toString());
    }
  }
  static String addr() throws Exception { return AccountCrypto.sha256Hex(MailboxCrypto.spki(dev)); }
  static Object run(JSONObject q) throws Exception {
    switch (q.getString("cmd")) {
      case "init": {
        stored = MailboxCrypto.createKeys(new SecureRandom());
        stored = new JSONObject(stored.toString()); // persisted and loaded again (as identity.enc would)
        return new JSONObject().put("addr", addr()).put("publicKey", AccountCrypto.pem(MailboxCrypto.spki(dev))).put("storedBytes", stored.toString().length());
      }
      case "publish": return MailboxCrypto.publicKey(stored, addr(), dev, q.getLong("at"));
      case "verify": return MailboxCrypto.verifyKey(q.getJSONObject("rec"), q.getString("addr"), q.getString("publicKey"));
      case "seal": {
        boolean force = q.optBoolean("force"); if (force) MailboxCrypto.OPS.add(q.getString("op"));
        try { return MailboxCrypto.seal(addr(), q.getString("to"), MailboxCrypto.spki(dev), dev, q.getJSONObject("key"), q.getString("op"), q.getJSONObject("body"), q.optString("id", UUID.randomUUID().toString()), q.optLong("at", System.currentTimeMillis()), new SecureRandom()); }
        finally { if (force) MailboxCrypto.OPS.remove(q.getString("op")); }
      }
      case "open": {
        MailboxCrypto.Opened o = MailboxCrypto.open(q.getJSONObject("env"), q.optString("me", addr()), stored, MailboxCrypto.TTL_MS + 86400000L, System.currentTimeMillis());
        return new JSONObject().put("op", o.op).put("body", o.body).put("from", o.from).put("pk", o.pk);
      }
      default: throw new IllegalArgumentException("cmd");
    }
  }
}
