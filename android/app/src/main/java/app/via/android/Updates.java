package app.via.android;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/**
 * Serverless OTA channel. Sources: the update.json on the Pages site (primary), linked peers on the LAN, and the public
 * repository's GitHub Releases as a fallback; the newest valid offer wins. Trust is enforced by version + APK signer
 * verification.
 */
final class Updates {
  static final int JOB_ID = 47439;
  static final long MAX_APK = 300L * 1024 * 1024, INTERVAL = 6L * 60 * 60 * 1000;
  private static final String CLOUDFLARE_OTA_MANIFEST = "https://via-p2p.pages.dev/downloads/update.json";
  // Fallback: the latest release of the public repository (it carries update.json next to the APK).
  private static final String GITHUB_LATEST_RELEASE = "https://api.github.com/repos/tanoy2k/via-p2p/releases/latest";
  static final ExecutorService executor = Executors.newSingleThreadExecutor();
  private static final AtomicBoolean busy = new AtomicBoolean();
  static volatile String phase = "idle", status = "Buscá actualizaciones por Cloudflare, P2P o GitHub.";
  static volatile long bytes, total;
  private static volatile HttpsURLConnection connection;
  private static volatile boolean cancelled;

  static android.content.SharedPreferences prefs(Context c) { return c.getSharedPreferences("updates", Context.MODE_PRIVATE); }
  static long installedCode(Context c) throws Exception { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode(); }
  static String installedName(Context c) {
    try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
  }
  static boolean automatic(Context c) { return prefs(c).getBoolean("automatic", true); }
  static void schedule(Context c) {
    JobScheduler scheduler = c.getSystemService(JobScheduler.class);
    if (!automatic(c)) { scheduler.cancel(JOB_ID); return; }
    scheduler.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateJob.class))
        .setPeriodic(INTERVAL, 60L * 60 * 1000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setRequiresBatteryNotLow(true).setPersisted(true).build());
  }
  static void automatic(Context c, boolean enabled) { prefs(c).edit().putBoolean("automatic", enabled).apply(); schedule(c); }
  private static void state(String next, String text) {
    phase = next; status = text;
    ViaService s = ViaService.instance; if (s != null) s.changed();
  }
  private static android.net.Network lan(Context c, android.net.Network preferred) throws IOException {
    android.net.ConnectivityManager cm = c.getSystemService(android.net.ConnectivityManager.class);
    android.net.Network network = preferred != null ? preferred : cm.getActiveNetwork();
    android.net.NetworkCapabilities caps = network == null ? null : cm.getNetworkCapabilities(network);
    if (caps == null || !(caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET)))
      throw new IOException("Conectate a Wi-Fi o Ethernet para buscar actualizaciones en tu red.");
    return network;
  }
  private static HttpsURLConnection openGithubConnection(String urlStr, android.net.Network network, String accept, int readTimeout) throws IOException {
    String current = urlStr;
    for (int hop = 0; hop < 6; hop++) {
      URL url = new URL(current);
      if (!"https".equalsIgnoreCase(url.getProtocol())) throw new IOException("Solo se permiten descargas HTTPS.");
      HttpsURLConnection conn = (HttpsURLConnection) (network != null ? network.openConnection(url) : url.openConnection());
      conn.setInstanceFollowRedirects(false);
      conn.setRequestMethod("GET");
      conn.setConnectTimeout(8000);
      conn.setReadTimeout(readTimeout);
      conn.setRequestProperty("User-Agent", "Via-Android-OTA/1.0");
      if (accept != null) conn.setRequestProperty("Accept", accept);
      int code = conn.getResponseCode();
      if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
        String loc = conn.getHeaderField("Location");
        conn.disconnect();
        if (loc == null || loc.isEmpty()) throw new IOException("Redirección sin destino.");
        current = new URL(url, loc).toString();
        continue;
      }
      return conn;
    }
    throw new IOException("Demasiadas redirecciones al consultar GitHub.");
  }
  private static byte[] readSmallHttps(String urlStr, android.net.Network network, String accept, int maxBytes) throws IOException {
    HttpsURLConnection conn = openGithubConnection(urlStr, network, accept, 8000);
    try {
      int code = conn.getResponseCode();
      if (code != 200) throw new IOException("GitHub respondió HTTP " + code);
      try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
        byte[] buf = new byte[4096]; int n;
        while ((n = in.read(buf)) != -1) {
          if (out.size() + n > maxBytes) throw new IOException("Manifiesto OTA demasiado grande.");
          out.write(buf, 0, n);
        }
        return out.toByteArray();
      }
    } finally {
      conn.disconnect();
    }
  }
  private static JSONObject fetchCloudflareRelease(Context c, android.net.Network network) throws Exception {
    byte[] rawMan = readSmallHttps(CLOUDFLARE_OTA_MANIFEST, network, "application/json", 64 * 1024);
    JSONObject release = new JSONObject(new String(rawMan, StandardCharsets.UTF_8));
    String dl = release.optString("downloadUrl", "");
    if (dl.isEmpty()) {
      String file = release.optString("file", "");
      if (!file.isEmpty()) dl = "https://via-p2p.pages.dev/downloads/" + file;
    }
    if (dl.isEmpty() || !dl.startsWith("https://")) return null;
    validate(c, release);
    return new JSONObject(release.toString())
        .put("source", "cloudflare")
        .put("downloadUrl", dl);
  }
  private static JSONObject fetchGithubRelease(Context c, android.net.Network network) throws Exception {
    byte[] rawRel = readSmallHttps(GITHUB_LATEST_RELEASE, network, "application/vnd.github+json", 256 * 1024);
    JSONObject rel = new JSONObject(new String(rawRel, StandardCharsets.UTF_8));
    JSONArray assets = rel.optJSONArray("assets");
    if (assets == null) return null;
    String manifestUrl = null;
    Map<String, String> apks = new LinkedHashMap<>();
    for (int i = 0; i < assets.length(); i++) {
      JSONObject asset = assets.optJSONObject(i);
      if (asset == null) continue;
      String name = asset.optString("name", "").toLowerCase(Locale.ROOT);
      String dl = asset.optString("browser_download_url", "");
      if (dl.isEmpty()) continue;
      if (name.equals("update.json") || name.equals("android-update.json")) manifestUrl = dl;
      else if (name.endsWith(".apk")) apks.put(name, dl);
    }
    if (manifestUrl == null || apks.isEmpty()) return null;
    byte[] rawMan = readSmallHttps(manifestUrl, network, "application/json", 64 * 1024);
    JSONObject release = new JSONObject(new String(rawMan, StandardCharsets.UTF_8));
    validate(c, release);
    // The APK the manifest names; a release with a single APK may omit the name.
    String apkUrl = apks.get(release.optString("file", "").toLowerCase(Locale.ROOT));
    if (apkUrl == null && apks.size() == 1) apkUrl = apks.values().iterator().next();
    if (apkUrl == null) return null;
    return new JSONObject(release.toString())
        .put("source", "github")
        .put("tag", rel.optString("tag_name", ""))
        .put("downloadUrl", apkUrl);
  }
  static void check(Context c, boolean manual) {
    if (!manual && (!automatic(c) || System.currentTimeMillis() - prefs(c).getLong("lastCheck", 0) < 5L * 60 * 1000)) return;
    if (busy.get()) return;
    if (manual) state("checking", "Buscando por P2P local y GitHub Releases…");
    executor.execute(() -> checkBlocking(c.getApplicationContext(), manual));
  }
  static void checkBlocking(Context c, boolean manual) { checkBlocking(c, manual, null); }
  static void checkBlocking(Context c, boolean manual, android.net.Network network) {
    if (!manual && (!automatic(c) || System.currentTimeMillis() - prefs(c).getLong("lastCheck", 0) < 5L * 60 * 1000)) return;
    if (!busy.compareAndSet(false, true)) return;
    try {
      if (!new File(c.getFilesDir(), "identity.enc").isFile()) return;
      state("checking", "Buscando por P2P local y GitHub Releases…");
      Identity identity; JSONArray peers;
      ViaService service = ViaService.instance;
      if (service != null && service.identity != null) {
        synchronized (service) { identity = service.identity; peers = new JSONArray(service.peers().toString()); }
      } else { identity = new Identity(c); peers = identity.state.optJSONArray("peers"); }
      JSONObject best = null; int responded = 0;

      android.net.Network wifiNetwork = null;
      try { wifiNetwork = lan(c, network); } catch (Exception ignored) {}
      if (wifiNetwork != null && peers != null) for (int i = 0; i < peers.length(); i++) {
        if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException("Consulta cancelada.");
        JSONObject linked = peers.optJSONObject(i);
        if (linked == null || "android".equals(linked.optString("platform")) || !local(linked.optString("host"))) continue;
        try {
          if (service != null && service.peer(linked.optString("id")) == null) continue;
          JSONObject answer = PeerClient.request(identity, linked, "/peer/updates/android", "GET", null, null, null, null, java.util.Collections.emptyMap(), wifiNetwork);
          responded++;
          JSONObject release = answer.optJSONObject("release"); if (release == null) continue;
          validate(c, release);
          if (best == null || release.getLong("versionCode") > best.getLong("versionCode")) {
            best = new JSONObject(release.toString()).put("source", "peer").put("peerId", linked.getString("id")).put("peerName", linked.optString("name"));
          }
        } catch (Exception ignored) { /* Older apps and unreachable peers are normal. */ }
      }

      try {
        JSONObject cfRelease = fetchCloudflareRelease(c, network);
        responded++;
        if (cfRelease != null && (best == null || cfRelease.getLong("versionCode") > best.getLong("versionCode"))) {
          best = cfRelease;
        }
      } catch (Exception ignored) { /* Offline or manifest not published yet. */ }

      try {
        JSONObject ghRelease = fetchGithubRelease(c, network);
        responded++;
        if (ghRelease != null && (best == null || ghRelease.getLong("versionCode") > best.getLong("versionCode"))) {
          best = ghRelease;
        }
      } catch (Exception ignored) { /* Offline or no release published yet. */ }

      if (best != null) {
        String previous = prefs(c).getString("release", "");
        prefs(c).edit().putString("release", best.toString()).putLong("lastCheck", System.currentTimeMillis()).apply();
        String src = best.optString("source");
        String origin = "cloudflare".equals(src) ? "Cloudflare OTA" : ("github".equals(src) ? "GitHub directo" : ("P2P · " + best.optString("peerName", "tu equipo")));
        state("available", "Vía " + best.getString("versionName") + " disponible (" + origin + ")");
        if (automatic(c) && !previous.equals(best.toString())) notifyAvailable(c, best);
      } else {
        // Do not retain an old offer when nobody can currently serve it.
        prefs(c).edit().remove("release").putLong("lastCheck", System.currentTimeMillis()).apply();
        state(responded > 0 ? "idle" : "error", responded > 0 ? "Ya tenés la última versión instalada." : "No pudimos consultar actualizaciones. Revisá tu conexión.");
      }
    } catch (Exception e) { state("error", ViaService.message(e)); }
    finally { busy.set(false); }
  }
  static boolean local(String host) {
    if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) return false;
    String[] parts = host.split("\\."); int[] n = new int[4];
    for (int i = 0; i < 4; i++) { n[i] = Integer.parseInt(parts[i]); if (n[i] > 255) return false; }
    return n[0] == 10 || n[0] == 192 && n[1] == 168 || n[0] == 172 && n[1] >= 16 && n[1] <= 31 || n[0] == 169 && n[1] == 254;
  }
  static void validate(Context c, JSONObject m) throws Exception {
    long code = m.optLong("versionCode"), size = m.optLong("size");
    if (m.optInt("schema") != 1 || !"android".equals(m.optString("platform")) || !c.getPackageName().equals(m.optString("applicationId"))
        || code <= installedCode(c) || code > 2100000000L || size <= 0 || size > MAX_APK
        || !m.optString("sha256").matches("[a-f0-9]{64}") || !m.optString("versionName").matches("[A-Za-z0-9_.+-]{1,40}"))
      throw new IOException("La versión ofrecida no es compatible o no es más nueva.");
  }
  static JSONObject offer(Context c) {
    try { JSONObject m = new JSONObject(prefs(c).getString("release", "")); validate(c, m); return m; } catch (Exception e) { return null; }
  }
  static File apk(Context c) { return new File(c.getFilesDir(), "updates/ready.apk"); }
  static JSONObject ready(Context c) {
    try { JSONObject m = new JSONObject(prefs(c).getString("ready", "")); validate(c, m); return apk(c).isFile() ? m : null; } catch (Exception e) { return null; }
  }
  static void download(Context c) {
    if (busy.get()) return;
    executor.execute(() -> {
      if (!busy.compareAndSet(false, true)) return;
      File part = new File(c.getFilesDir(), "updates/download.part.apk");
      try {
        cancelled = false; bytes = 0; total = 0;
        JSONObject m = offer(c); if (m == null) throw new IOException("Buscá una actualización primero.");
        boolean fromHttps = "github".equals(m.optString("source")) || "cloudflare".equals(m.optString("source"));
        boolean fromGithub = fromHttps;
        ViaService s = ViaService.instance;
        JSONObject peer = null;
        if (!fromGithub) {
          if (s == null) throw new IOException("Volvé a conectar Vía antes de descargar.");
          synchronized (s) { JSONObject p = s.peer(m.getString("peerId")); if (p == null) throw new IOException("Ese equipo ya no está vinculado."); peer = new JSONObject(p.toString()); }
          if (!local(peer.optString("host"))) throw new IOException("La actualización P2P requiere tu red local.");
        }
        validate(c, m); total = m.getLong("size");
        if (!part.getParentFile().isDirectory() && !part.getParentFile().mkdirs()) throw new IOException("No se pudo preparar la descarga.");
        if (part.getParentFile().getUsableSpace() < total + 32L * 1024 * 1024) throw new IOException("No hay espacio suficiente para la actualización.");
        HttpsURLConnection conn;
        if (fromGithub) {
          state("downloading", "Descargando directo desde GitHub Releases…");
          conn = openGithubConnection(m.getString("downloadUrl"), null, "application/vnd.android.package-archive,application/octet-stream,*/*", 20000);
        } else {
          state("downloading", "Descargando P2P por tu red local…");
          conn = PeerClient.openDownload(s.identity, peer, "/peer/updates/android/" + m.getString("sha256") + ".apk", lan(c, null));
        }
        connection = conn;
        if (conn.getResponseCode() != 200 || (conn.getContentLengthLong() > 0 && conn.getContentLengthLong() != total)) throw new IOException("La versión cambió o dejó de estar disponible. Buscá de nuevo.");
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        final String peerId = peer != null ? peer.optString("id") : "";
        try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
          byte[] buffer = new byte[65536]; int n;
          while ((n = in.read(buffer)) != -1) {
            if (cancelled || Thread.currentThread().isInterrupted() || (!fromGithub && s != null && s.peer(peerId) == null)) throw new InterruptedIOException("Descarga cancelada.");
            bytes += n; if (bytes > total) throw new IOException("El tamaño del APK no coincide.");
            hash.update(buffer, 0, n); out.write(buffer, 0, n);
          }
        }
        if (cancelled || bytes != total || !Identity.hex(hash.digest()).equals(m.getString("sha256"))) throw new IOException("La descarga no superó la comprobación de integridad.");
        state("verifying", "Verificando versión y firma criptográfica…");
        verifyApk(c, part, m);
        if (cancelled) throw new InterruptedIOException("Descarga cancelada.");
        if (!part.renameTo(apk(c))) throw new IOException("No se pudo guardar la actualización.");
        prefs(c).edit().putString("ready", m.toString()).apply();
        state("ready", "Descarga comprobada. Lista para instalar.");
      } catch (Exception e) { part.delete(); state("error", cancelled ? "Descarga cancelada. Podés volver a intentarlo." : ViaService.message(e)); }
      finally { if (connection != null) connection.disconnect(); connection = null; busy.set(false); }
    });
  }
  static void cancel() { cancelled = true; HttpsURLConnection c = connection; if (c != null) c.disconnect(); }
  private static Set<String> signers(PackageInfo p) throws Exception {
    if (p.signingInfo == null) throw new IOException("No se pudo comprobar la firma del paquete.");
    Set<String> result = new HashSet<>();
    for (android.content.pm.Signature s : p.signingInfo.getApkContentsSigners()) result.add(Identity.hash(s.toByteArray()));
    if (result.isEmpty()) throw new IOException("El paquete no tiene firma.");
    return result;
  }
  static void verifyApk(Context c, File file, JSONObject m) throws Exception {
    validate(c, m);
    PackageManager pm = c.getPackageManager();
    PackageInfo incoming = pm.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
    PackageInfo installed = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
    if (incoming == null || !c.getPackageName().equals(incoming.packageName) || incoming.getLongVersionCode() != m.getLong("versionCode")
        || !m.getString("versionName").equals(incoming.versionName) || incoming.applicationInfo == null
        || incoming.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT || !signers(installed).equals(signers(incoming)))
      throw new IOException("El APK no corresponde a esta app, su versión o su firma. No se instalará.");
  }
  static void install(Activity activity) {
    if (busy.get()) return;
    executor.execute(() -> {
      if (!busy.compareAndSet(false, true)) return;
      try {
        JSONObject m = ready(activity); if (m == null) throw new IOException("Descargá una actualización primero.");
        state("verifying", "Volviendo a comprobar el paquete antes de instalar…");
        File file = apk(activity); MessageDigest hash = MessageDigest.getInstance("SHA-256"); long size = 0;
        try (InputStream in = new FileInputStream(file)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) != -1) { size += n; if (size > MAX_APK) throw new IOException("APK inválido."); hash.update(b, 0, n); } }
        if (size != m.getLong("size") || !Identity.hex(hash.digest()).equals(m.getString("sha256"))) throw new IOException("El APK cambió. Volvé a descargarlo.");
        verifyApk(activity, file, m);
        activity.runOnUiThread(() -> {
          try {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
              state("ready", "Permití instalar desde Vía y después tocá Instalar de nuevo.");
              activity.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())));
              return;
            }
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", file);
            Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE).setData(uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri("Actualización de Vía", uri));
            activity.startActivity(intent);
            state("ready", "Confirmá la actualización en el instalador de Android.");
          } catch (Exception e) { state("error", ViaService.message(e)); }
        });
      } catch (Exception e) { state("error", ViaService.message(e)); }
      finally { busy.set(false); }
    });
  }
  static void cleanup(Context c) {
    try {
      JSONObject m = new JSONObject(prefs(c).getString("ready", ""));
      if (m.optLong("versionCode") <= installedCode(c)) { apk(c).delete(); prefs(c).edit().remove("ready").remove("release").apply(); }
    } catch (Exception ignored) { }
  }
  private static void notifyAvailable(Context c, JSONObject m) throws Exception {
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("updates", Network.label("Actualizaciones de Vía"), NotificationManager.IMPORTANCE_LOW));
    PendingIntent open = PendingIntent.getActivity(c, JOB_ID, new Intent(c, MainActivity.class).putExtra("screen", "Actualizaciones"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    String from = "github".equals(m.optString("source")) ? "GitHub directo" : "tu equipo por P2P";
    nm.notify(JOB_ID, new Notification.Builder(c, "updates").setSmallIcon(R.drawable.ic_notification).setContentTitle(Network.label("Vía " + m.getString("versionName") + " disponible")).setContentText("Descargala desde " + from + " cuando quieras.").setContentIntent(open).setAutoCancel(true).build());
  }
}
