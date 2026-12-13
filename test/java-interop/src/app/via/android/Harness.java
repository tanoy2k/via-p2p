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
      case "unverifiedLabel": return CallLabels.unverified(q.optString("name", null));
      case "ringPulse": return CallLifecycle.ringPulse(q.optString("callId"), q.optString("ringingCallId"), q.optString("activeCallId"), q.optBoolean("timerArmed"), q.optString("answeredId"));
      case "answeredId": return CallLifecycle.answeredId(q.optString("id"), q.optLong("at"), q.optLong("now"));
      case "signalEffect": {
        CallLifecycle.Effect e = CallLifecycle.signal(q.optString("type"), q.optString("callId"), q.optString("ringingId"), q.optBoolean("live"), q.optString("liveId"), q.optBoolean("outgoing"), q.optBoolean("connected"), q.optString("answeredId"));
        return new JSONObject().put("stopsRing", e.stopsRing).put("endsLive", e.endsLive).put("endsRing", e.endsRing).put("clearsAnswered", e.clearsAnswered).put("reason", e.reason);
      }
      case "ringTimeout": return new JSONObject()
          .put("stops", CallLifecycle.ringTimeoutStops(q.optString("callId"), q.optString("activeCallId"), q.optString("answeredId")))
          .put("tellsScreen", CallLifecycle.ringTimeoutTellsScreen(q.optString("callId"), q.optString("activeCallId"), q.optString("answeredId"), q.optBoolean("live")));
      case "endLine": return CallLifecycle.endLine(q.optString("reason", null), q.optString("callId", null));
      case "ringMessage": return AccountCrypto.ringMessage(q.getString("callId"), q.getString("calleeNick"), q.getString("callerNick"), q.getLong("ts"), q.getBoolean("withVideo"));
      case "signRing": return AccountCrypto.signRing(AccountCrypto.fromPkcs8(q.getString("privateKey")), q.optString("account"), q.getString("nick"), q.getString("callId"), q.getString("calleeNick"), q.getBoolean("withVideo"), q.getLong("ts"));
      case "verifyRing": return AccountCrypto.verifyRing(q.optJSONObject("auth"), q.getString("callId"), q.getString("calleeNick"), q.getBoolean("withVideo"), q.optJSONObject("entry"), q.getLong("now"));
      default: throw new IllegalArgumentException("cmd");
    }
  }
}
