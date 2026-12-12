package app.via.android;

import java.nio.file.*;
import org.json.*;

/** Runs test/vectors/group-state.json through GroupState and prints one JSON line with what Java computed. */
public class GroupVectors {
  public static void main(String[] a) throws Exception {
    JSONObject V = new JSONObject(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
    JSONObject out = new JSONObject();
    JSONArray chain = new JSONArray();
    JSONArray vc = V.getJSONArray("chain");
    for (int i = 0; i < vc.length(); i++) chain.put(vc.getJSONObject(i).getJSONObject("signed"));
    JSONArray steps = new JSONArray();
    try {
      for (GroupState.Step s : GroupState.verifyChain(chain, null, null)) steps.put(new JSONObject().put("hash", s.hash).put("kind", s.kind).put("signer", s.signer));
      out.put("chainOk", true);
    } catch (GroupState.Invalid e) { out.put("chainOk", false).put("chainError", e.getMessage()); }
    out.put("steps", steps);
    // resume from v4: descendants pass, an older version does not
    JSONArray tail = new JSONArray(); for (int i = 4; i < chain.length(); i++) tail.put(chain.get(i));
    JSONObject v4 = chain.getJSONObject(3).getJSONObject("state");
    boolean resume, back;
    try { GroupState.verifyChain(tail, v4, null); resume = true; } catch (GroupState.Invalid e) { resume = false; }
    try { GroupState.verifyChain(new JSONArray().put(chain.get(2)), v4, null); back = true; } catch (GroupState.Invalid e) { back = false; }
    out.put("resume", resume).put("acceptsOlder", back);
    JSONArray bad = new JSONArray();
    JSONArray vb = V.getJSONArray("bad");
    for (int i = 0; i < vb.length(); i++) {
      JSONObject b = vb.getJSONObject(i);
      int from = b.getInt("from");
      String err = "";
      try { GroupState.verifyStep(from < 0 ? null : chain.getJSONObject(from).getJSONObject("state"), b.getJSONObject("signed"), null); }
      catch (GroupState.Invalid e) { err = e.getMessage(); }
      bad.put(new JSONObject().put("name", b.getString("name")).put("error", err));
    }
    out.put("bad", bad);
    JSONArray extra = new JSONArray(), ve = V.getJSONArray("extra");
    for (int i = 0; i < ve.length(); i++) {
      JSONObject e = ve.getJSONObject(i);
      try { GroupState.Step st = GroupState.verifyStep(chain.getJSONObject(e.getInt("from")).getJSONObject("state"), e.getJSONObject("signed"), null);
        extra.put(new JSONObject().put("ok", true).put("kind", st.kind).put("hash", st.hash)); }
      catch (GroupState.Invalid x) { extra.put(new JSONObject().put("ok", false).put("error", x.getMessage())); }
    }
    out.put("extra", extra);
    JSONArray mc = new JSONArray(), vm = V.getJSONArray("mapCases");
    for (int i = 0; i < vm.length(); i++) {
      JSONObject m = vm.getJSONObject(i);
      final JSONObject lm = V.getJSONObject("latestMaps").getJSONObject(m.getString("latest"));
      JSONArray part = new JSONArray();
      if (m.optJSONArray("chain") != null) { JSONArray mcch = m.getJSONArray("chain"); for (int j = 0; j < mcch.length(); j++) { JSONObject x = mcch.getJSONObject(j); part.put(x.has("signed") ? x.getJSONObject("signed") : x); } } // a forked chain
      else for (int j = 0; j < m.getInt("upTo"); j++) part.put(chain.get(j));
      try { GroupState.verifyChain(part, null, a2 -> lm.optJSONObject(a2)); mc.put(new JSONObject().put("ok", true).put("error", "")); }
      catch (GroupState.Invalid x) { mc.put(new JSONObject().put("ok", false).put("error", x.getMessage())); }
    }
    out.put("mapCases", mc);
    JSONArray rt = new JSONArray(), vr = V.getJSONArray("rawText");
    for (int i = 0; i < vr.length(); i++) {
      JSONObject r = vr.getJSONObject(i);
      try { GroupState.Step st = GroupState.verifyStep(chain.getJSONObject(r.getInt("from")).getJSONObject("state"), new JSONObject(r.getString("text")), null);
        rt.put(new JSONObject().put("ok", true).put("error", "").put("hash", st.hash)); }
      catch (GroupState.Invalid x) { rt.put(new JSONObject().put("ok", false).put("error", x.getMessage()).put("hash", "")); }
    }
    out.put("rawText", rt);
    JSONObject d = V.getJSONObject("derived");
    String group = d.getString("group");
    out.put("isSpki", new JSONArray().put(GroupState.isEd25519Spki(chain.getJSONObject(0).getJSONObject("state").getString("writeKey"))).put(GroupState.isEd25519Spki("MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEawnzNBkvyQlmDMMtsH3yRRMNfZiWhiGyWkzHHvaN4yqi1ifhrGGBVaVGAv1CXTlxvqFmS7ojaFWIixuofr3hWw==")));
    JSONArray keys = new JSONArray();
    JSONArray dk = d.getJSONArray("keys");
    for (int i = 0; i < dk.length(); i++) { JSONObject k = dk.getJSONObject(i); keys.put(GroupState.epochKeys(k.getString("secret"), group, k.getLong("epoch")).put("epoch", k.getLong("epoch"))); }
    out.put("keys", keys);
    JSONObject k1 = GroupState.epochKeys(dk.getJSONObject(0).getString("secret"), group, 1);
    byte[] sk = AccountCrypto.unhex(k1.getString("stateKey")), iv = new byte[12];
    java.util.Arrays.fill(iv, (byte) 7);
    JSONObject blob = GroupState.sealBlob(chain.getJSONObject(0), sk, d.getString("slot"), 1, iv);
    out.put("blob", blob).put("plain", AccountCrypto.canonical(GroupState.openBlob(d.getJSONObject("blob").getJSONObject("value"), sk, d.getString("slot"), 1)));
    boolean replay;
    try { GroupState.openBlob(blob, sk, d.getString("slot"), 2); replay = true; } catch (Exception e) { replay = false; }
    out.put("replayOpens", replay);
    String put = GroupState.putMessage(d.getString("slot"), 1, blob, k1.getString("writeKey"));
    out.put("put", put).put("putSig", GroupState.signWithSeed(AccountCrypto.unhex(k1.getString("writeSeed")), put));
    JSONObject head = chain.getJSONObject(chain.length() - 1).getJSONObject("state");
    JSONObject acc = V.getJSONObject("accounts");
    out.put("canPost", new JSONArray().put(GroupState.canPost(chain.getJSONObject(2).getJSONObject("state"), head, acc.getString("dave"))).put(GroupState.canPost(chain.getJSONObject(2).getJSONObject("state"), head, acc.getString("alice"))));
    out.put("canWrite", new JSONArray().put(GroupState.canWrite(head, acc.getString("alice"))).put(GroupState.canWrite(head, acc.getString("bob")))
        .put(GroupState.canWrite(chain.getJSONObject(0).getJSONObject("state"), acc.getString("bob"))).put(GroupState.canWrite(head, acc.getString("dave"))));
    System.out.println(out);
  }
}
