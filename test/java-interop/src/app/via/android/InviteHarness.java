package app.via.android;
import java.io.*; import java.nio.charset.StandardCharsets; import org.json.*;
public final class InviteHarness {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); PrintStream out = new PrintStream(System.out, true, "UTF-8");
    for (String line; (line = in.readLine()) != null; ) {
      JSONObject q = new JSONObject(line), r = new JSONObject();
      try {
        JSONArray l = q.getJSONArray("items"), o = new JSONArray();
        String cmd = q.getString("cmd");
        for (int i = 0; i < l.length(); i++) o.put(
            cmd.equals("nick") ? InviteLink.nickOf(l.getString(i))
            : cmd.equals("web") ? String.valueOf(InviteLink.isWebInvite(l.getString(i)))
            : cmd.equals("network") ? InviteLink.networkOf(l.getString(i))
            : InviteLink.url(l.getJSONArray(i).getString(0), l.getJSONArray(i).getString(1)));
        r.put("v", o);
      } catch (Exception e) { r.put("error", String.valueOf(e)); }
      out.println(r.toString());
    }
  }
}
