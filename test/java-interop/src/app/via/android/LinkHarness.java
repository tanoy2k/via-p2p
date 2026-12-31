package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import org.json.*;
/** Easy device linking wire format (AccountLinkWire) for link-interop.mjs: one JSON request per line. */
public final class LinkHarness {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); PrintStream out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject();
      try {
        String cmd = q.getString("cmd");
        if (cmd.equals("wire")) {
          JSONObject rq = q.getJSONObject("request");
          String t = AccountLinkWire.transcript(rq.getString("id"), rq.getString("acct"), rq.getString("targetAddr"), rq.getString("devicePub"), rq.getString("sid"), rq.getLong("exp"), rq.getString("net"));
          JSONObject signed = q.getJSONObject("signed");
          r.put("v", new JSONObject().put("transcript", t).put("offerProof", AccountLinkWire.offerProof(rq.getString("sid"), t))
              .put("pinProof", AccountLinkWire.pinProof(rq.getString("sid"), q.getString("pin"), t))
              .put("acceptMessage", AccountLinkWire.acceptMessage(rq.getString("id"), q.getString("requesterAddr"), signed))
              .put("joinAcceptMessage", AccountLinkWire.joinAcceptMessage(q.getString("n"), q.getString("requesterAddr"), signed)));
        } else if (cmd.equals("offer")) {
          JSONObject o = AccountLinkWire.parseOffer(q.getString("url"));
          o.put("pub", AccountCrypto.spkiB64(o.getString("pub")));
          r.put("v", o);
        } else if (cmd.equals("join")) {
          JSONObject o = AccountLinkWire.parseJoin(q.getString("url"));
          o.put("pub", AccountCrypto.spkiB64(o.getString("pub"))).put("fingerprint", AccountLinkWire.fingerprint(o.getString("pub")));
          r.put("v", o);
        } else if (cmd.equals("name")) {
          r.put("v", AccountLinkWire.cleanDeviceName(q.getString("raw"), "Equipo"));
        } else if (cmd.equals("verify")) {
          r.put("v", AccountCrypto.verifySig(q.getString("key"), "ed25519", q.getString("sig"), q.getString("msg")));
        }
      } catch (Exception e) { r.put("error", String.valueOf(e.getMessage())); }
      out.println(r.toString());
    }
  }
}
