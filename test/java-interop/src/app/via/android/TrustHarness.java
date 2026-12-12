package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import org.json.*;
/** JSON-lines driver for People.isOwn/convOf/devicesOf and PeerTrust (security review C1/C2/C3/H5). */
public final class TrustHarness {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); PrintStream out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject();
      try { r.put("v", run(q)); } catch (AccountCrypto.Failure f) { r.put("error", f.getMessage()).put("status", f.status); } catch (Exception e) { r.put("error", String.valueOf(e)); }
      out.println(r.toString());
    }
  }
  static Object run(JSONObject q) throws Exception {
    switch (q.getString("cmd")) {
      case "own": {
        People.selfKey = AccountCrypto.spkiB64(q.getString("self"));
        JSONObject st = q.getJSONObject("state"); JSONArray peers = st.getJSONArray("peers"), res = new JSONArray();
        for (int i = 0; i < peers.length(); i++) { JSONObject p = peers.getJSONObject(i); res.put(new JSONObject().put("id", p.getString("id")).put("own", People.isOwn(st, p)).put("conv", People.convOf(st, p))); }
        JSONObject devs = new JSONObject();
        for (String c : new String[] { "@bob", "@me" }) { JSONArray l = new JSONArray(); for (JSONObject p : People.devicesOf(st, c)) l.put(p.getString("id")); devs.put(c, l); }
        return new JSONObject().put("peers", res).put("devicesOf", devs);
      }
      case "clean": return PeerTrust.clean(q.getJSONObject("raw"), q.getJSONArray("peers"));
      case "origin": { JSONArray l = q.getJSONArray("hosts"), o = new JSONArray(); for (int i = 0; i < l.length(); i++) o.put(PeerTrust.approvalOrigin(l.getString(i))); return o; }
      case "fp": return PeerTrust.linkFingerprint(q.getString("wpub"));
      case "addr": return AccountCrypto.sha256Hex(AccountCrypto.b64ToBytes(q.getString("pem")));
      default: throw new IllegalArgumentException("cmd");
    }
  }
}
