package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import java.security.SecureRandom; import org.json.*;
public final class Harness {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    PrintStream out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject();
      try { r.put("v", run(q)); } catch (AccountCrypto.Failure f) { r.put("error", f.getMessage()).put("status", f.status); } catch (Exception e) { r.put("error", String.valueOf(e)); }
      out.println(r.toString());
    }
  }
  static Object run(JSONObject q) throws Exception {
    switch (q.getString("cmd")) {
      case "account": return AccountCrypto.createAccount(new SecureRandom());
      case "canonical": return AccountCrypto.canonical(q.get("value"));
      case "normalize": return AccountCrypto.normalizePhrase(q.getString("phrase"));
      case "device": return AccountCrypto.deviceEntry(q.getString("key"), q.getString("alg"), q.getString("name"), q.getString("platform"), q.getString("protection"), q.getLong("addedAt"));
      case "signMap": return AccountCrypto.signDeviceMap(q.getString("privateKey"), q.getString("account"), q.getString("nick"), q.getLong("version"), q.getJSONArray("devices"), q.getLong("issuedAt"));
      case "verifyMap": return AccountCrypto.verifyDeviceMap(q.getJSONObject("signed"), q.optString("nick"), q.optString("account"), q.optLong("minVersion"));
      case "wrap": return AccountCrypto.wrapAccountKey(q.getString("privateKey"), q.getString("accountId"), q.getString("phrase"), q.getString("totp"), q.getInt("iterations"), new SecureRandom());
      case "unwrap": return AccountCrypto.unwrapAccountKey(q.getJSONObject("blob"), q.getString("phrase"));
      case "claim": return AccountCrypto.signClaim(q.getString("privateKey"), q.getString("nick"), q.getLong("ts"), q.getLong("version"));
      case "migration": return AccountCrypto.signMigration(AccountCrypto.fromPkcs8(q.getString("devicePrivateKey")), q.getString("nick"), q.getString("accountId"), q.getLong("ts"));
      case "sign": return AccountCrypto.sign(AccountCrypto.fromPkcs8(q.getString("privateKey")), q.getString("message"));
      case "verifySig": return AccountCrypto.verifySig(q.getString("key"), q.getString("alg"), q.getString("sig"), q.getString("message"));
      case "spki": return AccountCrypto.spkiOf(AccountCrypto.fromPkcs8(q.getString("privateKey")));
      default: throw new IllegalArgumentException("cmd");
    }
  }
}
