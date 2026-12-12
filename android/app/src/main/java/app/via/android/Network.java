package app.via.android;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/**
 * The Vía network this build belongs to (docs/test-network.md), fixed at build time (BuildConfig.NETWORK): the real app is
 * "production", "Vía Pruebas" (flavor canary, its own applicationId) is "canary". The two never mix: each one only
 * uses its own relay, stamps its identity with its network and does not list, pair or accept devices of the other.
 */
final class Network {
  private Network() {}

  static final String NAME = "canary".equals(BuildConfig.NETWORK) ? "canary" : "production";
  static final boolean CANARY = "canary".equals(NAME);

  static final String PROD_RELAY = "https://via-relay.fitaliano.workers.dev";
  static final String PROD_KEY = "tWju0w9azAGBFfhLp6h54D8Tj3efJYuHfInOyth_ECE";
  static final String STAGING_RELAY = "https://via-relay-staging.fitaliano.workers.dev";
  static final String STAGING_HOST = "via-relay-staging.fitaliano.workers.dev";
  // The staging token is public (the staging site serves it); it grants nothing special.
  static final String STAGING_CONFIG = "https://via-p2p-staging.pages.dev/api/relay-config";

  /** This network's default relay. */
  static String relay() { return CANARY ? STAGING_RELAY : PROD_RELAY; }

  /** Notification channel names and call titles of the test app say so, so a test never looks like the real account. */
  static String label(String text) { return CANARY ? "PRUEBAS · " + text : text; }

  /** "canary" or "production" for a peer record or announce; a device that says nothing is production. */
  static String of(JSONObject peer) { return peer != null && "canary".equals(peer.optString("network")) ? "canary" : "production"; }

  static boolean same(JSONObject peer) { return NAME.equals(of(peer)); }

  /**
   * Whether a relay address belongs to this network: the test app only the staging relay (exactly), the real app
   * anything but the staging relay.
   */
  static boolean allowed(String endpoint) {
    String ep = endpoint == null ? "" : endpoint.trim().replaceAll("/+$", "");
    if (ep.isEmpty()) return !CANARY;
    String host;
    try {
      java.net.URI u = new java.net.URI(ep);
      host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
    } catch (Exception e) {
      return false;
    }
    if (CANARY) return STAGING_RELAY.equals(ep.toLowerCase(Locale.ROOT));
    return !STAGING_HOST.equals(host);
  }

  private static volatile String stagingKey = "";

  private static boolean validKey(String k) { return k != null && k.matches("[A-Za-z0-9_-]{43}"); }

  /** The relay key known now, without network access ("" while the test app has not fetched it yet). */
  static String keyNow(Context c) {
    if (!CANARY) return PROD_KEY;
    if (!stagingKey.isEmpty()) return stagingKey;
    String saved = c == null ? "" : c.getSharedPreferences("network", Context.MODE_PRIVATE).getString("stagingKey", "");
    if (validKey(saved)) stagingKey = saved;
    return stagingKey;
  }

  /**
   * This network's relay key. In the test app it comes from the staging site (fixed URL), which must name the
   * staging relay and a 43-character key. Blocking: never call it on the main thread.
   */
  static String key(Context c, boolean fresh) throws IOException {
    if (!CANARY) return PROD_KEY;
    if (!fresh) {
      String now = keyNow(c);
      if (!now.isEmpty()) return now;
    }
    HttpsURLConnection conn = (HttpsURLConnection) new URL(STAGING_CONFIG).openConnection();
    conn.setInstanceFollowRedirects(false);
    conn.setConnectTimeout(8000);
    conn.setReadTimeout(8000);
    conn.setRequestProperty("Accept", "application/json");
    try {
      if (conn.getResponseCode() != 200) throw new IOException("No se pudo obtener la configuración de la red de pruebas.");
      byte[] raw;
      try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) != -1) {
          if (out.size() + n > 16384) throw new IOException("Configuración de la red de pruebas demasiado grande.");
          out.write(buf, 0, n);
        }
        raw = out.toByteArray();
      }
      JSONObject cfg;
      try {
        cfg = new JSONObject(new String(raw, StandardCharsets.UTF_8));
      } catch (Exception e) {
        throw new IOException("La configuración de la red de pruebas no es válida.");
      }
      String ep = cfg.optString("endpoint"), k = cfg.optString("accessKey");
      if (!STAGING_RELAY.equals(ep) || !validKey(k)) throw new IOException("La configuración de la red de pruebas no es válida.");
      stagingKey = k;
      if (c != null) c.getSharedPreferences("network", Context.MODE_PRIVATE).edit().putString("stagingKey", k).apply();
      return k;
    } finally {
      conn.disconnect();
    }
  }
}
