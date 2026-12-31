package app.via.android;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

public class WebAppActivity extends ComponentActivity {
    private static final java.util.Map<String, Long> STEPUPS = new java.util.HashMap<>();
    private static boolean stepupValid(String token) {
        if (token == null || token.isEmpty()) return false;
        synchronized (STEPUPS) { Long until = STEPUPS.get(token); return until != null && until >= System.currentTimeMillis(); }
    }
    /** A verified second factor becomes a short-lived approval (5 min), like the desktop core's step-up. */
    private static org.json.JSONObject issueStepup() throws org.json.JSONException {
        String token = java.util.UUID.randomUUID().toString();
        long until = System.currentTimeMillis() + 5 * 60000;
        synchronized (STEPUPS) { STEPUPS.entrySet().removeIf(e -> e.getValue() < System.currentTimeMillis()); STEPUPS.put(token, until); }
        return new org.json.JSONObject().put("ok", true).put("approval", token).put("stepupUntil", until).put("trustedUntil", until);
    }
    // Authenticator enrollment in progress (security.setup → security.confirm), valid for 5 minutes.
    private static String pendingTotp;
    private static long pendingTotpUntil;
    /** The otpauth:// URI as a PNG data URL, for the v2 setup dialog. */
    private static String qrDataUrl(String text) throws Exception {
        int size = 400;
        com.google.zxing.common.BitMatrix matrix = new com.google.zxing.MultiFormatWriter().encode(text, com.google.zxing.BarcodeFormat.QR_CODE, size, size);
        int[] pixels = new int[size * size];
        for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) pixels[y * size + x] = matrix.get(x, y) ? Color.BLACK : Color.WHITE;
        android.graphics.Bitmap bitmap = android.graphics.Bitmap.createBitmap(pixels, size, size, android.graphics.Bitmap.Config.ARGB_8888);
        java.io.ByteArrayOutputStream png = new java.io.ByteArrayOutputStream();
        bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, png);
        return "data:image/png;base64," + android.util.Base64.encodeToString(png.toByteArray(), android.util.Base64.NO_WRAP);
    }
    private static java.util.List<String> strings(org.json.JSONArray a) {
        java.util.List<String> out = new java.util.ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i, ""));
        return out;
    }

    /** The group actions of core/owner-actions.js (same payloads and results). Blocking: relay and mailbox. */
    static org.json.JSONObject groupAction(Groups groups, String action, org.json.JSONObject p) throws Exception {
        switch (action) {
            case "group.list": return new org.json.JSONObject().put("groups", groups.view());
            case "group.create": return groups.create(p.optString("name", ""), p.optJSONArray("members"));
            case "group.invite": return groups.invite(p.optString("id", ""), p.optJSONArray("members"));
            case "group.accept": return groups.accept(p.optString("id", ""));
            case "group.leave": return groups.leave(p.optString("id", ""));
            case "group.edit": {
                org.json.JSONObject roles = p.optJSONObject("roles");
                return groups.edit(p.optString("id", "").replaceFirst("^group:", ""), p.has("name") && !p.isNull("name") ? p.optString("name") : null,
                        strings(p.optJSONArray("remove")), roles == null ? new org.json.JSONObject() : roles, false, false);
            }
            case "group.send": return groups.send(p.optString("id", ""), p.optString("text", ""));
            case "group.block": return groups.block(p.optString("id", ""));
            case "chat.read": return groups.read(p.optString("peerId", ""));
            case "chat.send":
            case "peer.message": return groups.send(p.optString("peerId", ""), p.optString("text", ""));
            default: return new org.json.JSONObject().put("error", "Acción no soportada en Android: " + action);
        }
    }

    /** Background threads for callActionAsync (never the UI thread, never the groups fan-out pool). */
    private static final java.util.concurrent.ExecutorService ACTION_EXEC = java.util.concurrent.Executors.newFixedThreadPool(4, r -> {
        Thread t = new Thread(r, "via-action");
        t.setDaemon(true);
        return t;
    });

    // The WebView's origin keeps its historical name: its localStorage and caches belong to it.
    private static final String APP_HOST = "via-labs.local";
    private static volatile WebAppActivity activeInstance;
    private static final java.util.concurrent.ExecutorService PREVIEW_EXEC =
            java.util.concurrent.Executors.newFixedThreadPool(3);
    private static final java.util.Map<String, String> PREVIEW_JSON_CACHE =
            java.util.Collections.synchronizedMap(new java.util.LinkedHashMap<String, String>(48, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(java.util.Map.Entry<String, String> eldest) {
                    return size() > 48;
                }
            });
    private static volatile java.io.File ANDROID_THUMB_DIR;
    private static volatile java.io.File ANDROID_VID_HEAD_DIR;
    private static final int VID_HEAD_MAX_BYTES = 2 * 1024 * 1024;
    private static final java.util.Set<String> PREFETCH_INFLIGHT =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    private static volatile int MEDIA_PROXY_PORT = 0;

    private static String sha256Hex(String input) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] dig = md.digest(input.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(32);
            for (int i = 0; i < 16 && i < dig.length; i++) {
                sb.append(String.format("%02x", dig[i] & 0xff));
            }
            return sb.toString();
        } catch (Throwable ignored) {
            return Integer.toHexString(input.hashCode());
        }
    }

    private static void pruneOldVidHeads() {
        java.io.File dir = ANDROID_VID_HEAD_DIR;
        if (dir == null || !dir.isDirectory()) return;
        java.io.File[] bins = dir.listFiles((d, name) -> name.endsWith(".bin"));
        if (bins == null || bins.length <= 24) return;
        java.util.Arrays.sort(bins, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (int i = 0; i < bins.length - 20; i++) {
            String base = bins[i].getName().substring(0, bins[i].getName().length() - 4);
            bins[i].delete();
            new java.io.File(dir, base + ".meta").delete();
        }
    }

    private static void prefetchVideoHeadAsync(String targetUrl, String refUrl) {
        if (targetUrl == null || !targetUrl.startsWith("https://")) return;
        java.io.File dir = ANDROID_VID_HEAD_DIR;
        if (dir == null) return;
        String key = sha256Hex(targetUrl);
        java.io.File binFile = new java.io.File(dir, key + ".bin");
        java.io.File metaFile = new java.io.File(dir, key + ".meta");
        if (binFile.isFile() && binFile.length() > 8192 && metaFile.isFile()) {
            binFile.setLastModified(System.currentTimeMillis());
            return;
        }
        if (!PREFETCH_INFLIGHT.add(key)) return;
        MEDIA_PROXY_EXEC.execute(() -> {
            try {
                okhttp3.Request.Builder rb = new okhttp3.Request.Builder()
                        .url(targetUrl)
                        .header("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                        .header("Accept", "*/*")
                        .header("Range", "bytes=0-" + (VID_HEAD_MAX_BYTES - 1));
                if (refUrl != null && refUrl.startsWith("https://")) {
                    rb.header("Referer", refUrl);
                    try {
                        java.net.URL ru = new java.net.URL(refUrl);
                        rb.header("Origin", ru.getProtocol() + "://" + ru.getHost());
                    } catch (Throwable ignored) {}
                }
                try (okhttp3.Response resp = MEDIA_PROXY_HTTP.newCall(rb.build()).execute()) {
                    int code = resp.code();
                    if ((code != 200 && code != 206) || resp.body() == null) return;
                    String ct = resp.header("Content-Type", "");
                    if (ct == null || ct.isEmpty() || "application/octet-stream".equalsIgnoreCase(ct)) {
                        ct = targetUrl.toLowerCase(java.util.Locale.ROOT).contains(".webm") ? "video/webm" : "video/mp4";
                    }
                    int semi = ct.indexOf(';');
                    if (semi > 0) ct = ct.substring(0, semi).trim();
                    long totalSize = -1L;
                    String cr = resp.header("Content-Range");
                    if (cr != null && cr.contains("/")) {
                        try { totalSize = Long.parseLong(cr.substring(cr.lastIndexOf('/') + 1).trim()); } catch (Throwable ignored) {}
                    }
                    if (totalSize <= 0) {
                        String cl = resp.header("Content-Length");
                        if (cl != null) {
                            try { totalSize = Long.parseLong(cl.trim()); } catch (Throwable ignored) {}
                        }
                    }
                    java.io.File tmp = new java.io.File(dir, key + ".tmp");
                    long written = 0L;
                    try (InputStream in = resp.body().byteStream();
                         java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp)) {
                        byte[] buf = new byte[32768];
                        int n;
                        while (written < VID_HEAD_MAX_BYTES && (n = in.read(buf, 0, (int) Math.min(buf.length, VID_HEAD_MAX_BYTES - written))) > 0) {
                            fos.write(buf, 0, n);
                            written += n;
                        }
                    }
                    if (written > 4096) {
                        if (totalSize < written) totalSize = written;
                        tmp.renameTo(binFile);
                        try (java.io.FileOutputStream mf = new java.io.FileOutputStream(metaFile)) {
                            mf.write((ct + "|" + totalSize).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        }
                        pruneOldVidHeads();
                    } else {
                        tmp.delete();
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                PREFETCH_INFLIGHT.remove(key);
            }
        });
    }
    private static final java.util.concurrent.ExecutorService MEDIA_PROXY_EXEC =
            java.util.concurrent.Executors.newCachedThreadPool();
    private static final okhttp3.OkHttpClient MEDIA_PROXY_HTTP = new okhttp3.OkHttpClient.Builder()
            .followRedirects(true)
            .followSslRedirects(true)
            .connectTimeout(8, java.util.concurrent.TimeUnit.SECONDS)
            .readTimeout(20, java.util.concurrent.TimeUnit.SECONDS)
            .connectionPool(new okhttp3.ConnectionPool(8, 2, java.util.concurrent.TimeUnit.MINUTES))
            .build();
    private static synchronized void ensureLocalMediaProxy() {
        if (MEDIA_PROXY_PORT > 0) return;
        try {
            java.net.ServerSocket ss = new java.net.ServerSocket(0, 32, java.net.InetAddress.getByName("127.0.0.1"));
            MEDIA_PROXY_PORT = ss.getLocalPort();
            Thread acceptThread = new Thread(() -> {
                while (!ss.isClosed()) {
                    try {
                        java.net.Socket sock = ss.accept();
                        sock.setTcpNoDelay(true);
                        MEDIA_PROXY_EXEC.execute(() -> handleLocalMediaProxyClient(sock));
                    } catch (Throwable ignored) {}
                }
            }, "ViaMediaProxy");
            acceptThread.setDaemon(true);
            acceptThread.start();
        } catch (Throwable ignored) {}
    }

    private static void handleLocalMediaProxyClient(java.net.Socket sock) {
        try (java.net.Socket s = sock) {
            s.setSoTimeout(15000);
            java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(s.getInputStream(), java.nio.charset.StandardCharsets.ISO_8859_1));
            String reqLine = br.readLine();
            if (reqLine == null || reqLine.isEmpty()) return;
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0];
            String rawPath = parts[1];
            String rangeHdr = null;
            String line;
            while ((line = br.readLine()) != null && !line.isEmpty()) {
                int col = line.indexOf(':');
                if (col > 0 && "range".equalsIgnoreCase(line.substring(0, col).trim())) {
                    rangeHdr = line.substring(col + 1).trim();
                }
            }
            java.io.OutputStream out = s.getOutputStream();
            if ("OPTIONS".equalsIgnoreCase(method)) {
                out.write("HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Range\r\nConnection: close\r\n\r\n".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                out.flush();
                return;
            }
            Uri uri = Uri.parse("http://127.0.0.1" + rawPath);
            String reqPath = uri.getPath();
            String targetUrl = uri.getQueryParameter("url");
            String refUrl = uri.getQueryParameter("ref");
            if ("/api/video-prefetch".equals(reqPath) && targetUrl != null && targetUrl.startsWith("https://")) {
                prefetchVideoHeadAsync(targetUrl, refUrl);
                byte[] okBody = "{\"ok\":true}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: " + okBody.length + "\r\nConnection: close\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                out.write(okBody);
                out.flush();
                return;
            }
            if (!"/api/media-proxy".equals(reqPath) || targetUrl == null || !targetUrl.startsWith("https://")) {
                out.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                out.flush();
                return;
            }
            // Fast path: serve initial bytes from disk video head cache if present (instant autoplay!)
            if (ANDROID_VID_HEAD_DIR != null && ("GET".equalsIgnoreCase(method) || "HEAD".equalsIgnoreCase(method))) {
                String headKey = sha256Hex(targetUrl);
                java.io.File binFile = new java.io.File(ANDROID_VID_HEAD_DIR, headKey + ".bin");
                java.io.File metaFile = new java.io.File(ANDROID_VID_HEAD_DIR, headKey + ".meta");
                if (binFile.isFile() && binFile.length() > 4096 && metaFile.isFile()) {
                    try {
                        String metaStr = new String(java.nio.file.Files.readAllBytes(metaFile.toPath()), java.nio.charset.StandardCharsets.UTF_8).trim();
                        int sep = metaStr.indexOf('|');
                        String ct = sep > 0 ? metaStr.substring(0, sep) : "video/mp4";
                        if (!proxyMediaTypeOk(ct.toLowerCase(java.util.Locale.ROOT))) ct = "video/mp4";
                        long totalSize = sep > 0 ? Long.parseLong(metaStr.substring(sep + 1)) : binFile.length();
                        long cachedLen = binFile.length();
                        long start = 0L;
                        long reqEnd = cachedLen - 1;
                        boolean hasRange = rangeHdr != null && rangeHdr.toLowerCase(java.util.Locale.ROOT).startsWith("bytes=");
                        if (hasRange) {
                            String spec = rangeHdr.substring(6).trim();
                            int comma = spec.indexOf(',');
                            if (comma > 0) spec = spec.substring(0, comma).trim();
                            int dash = spec.indexOf('-');
                            if (dash >= 0) {
                                String sPart = spec.substring(0, dash).trim();
                                String ePart = spec.substring(dash + 1).trim();
                                start = sPart.isEmpty() ? 0L : Long.parseLong(sPart);
                                reqEnd = ePart.isEmpty() ? (cachedLen - 1) : Math.min(Long.parseLong(ePart), cachedLen - 1);
                            }
                        }
                        if (start >= 0 && start < cachedLen && reqEnd >= start && (hasRange || cachedLen >= totalSize)) {
                            long serveLen = (reqEnd - start) + 1;
                            int code = hasRange ? 206 : 200;
                            String reason = hasRange ? "Partial Content" : "OK";
                            StringBuilder hdr = new StringBuilder();
                            hdr.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
                            hdr.append("Content-Type: ").append(ct).append("\r\n");
                            hdr.append("Access-Control-Allow-Origin: *\r\n");
                hdr.append("X-Content-Type-Options: nosniff\r\nContent-Security-Policy: sandbox\r\n");
                            hdr.append("Accept-Ranges: bytes\r\n");
                            if (hasRange) hdr.append("Content-Range: bytes ").append(start).append("-").append(reqEnd).append("/").append(totalSize).append("\r\n");
                            hdr.append("Content-Length: ").append(serveLen).append("\r\n");
                            hdr.append("Connection: close\r\n\r\n");
                            out.write(hdr.toString().getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                            out.flush();
                            if (!"HEAD".equalsIgnoreCase(method)) {
                                try (java.io.RandomAccessFile raf = new java.io.RandomAccessFile(binFile, "r")) {
                                    raf.seek(start);
                                    byte[] buf = new byte[32768];
                                    long rem = serveLen;
                                    while (rem > 0) {
                                        int n = raf.read(buf, 0, (int) Math.min(buf.length, rem));
                                        if (n <= 0) break;
                                        out.write(buf, 0, n);
                                        rem -= n;
                                    }
                                    out.flush();
                                }
                            }
                            return;
                        }
                    } catch (Throwable ignored) {}
                }
            }
            okhttp3.Request.Builder rb = new okhttp3.Request.Builder()
                    .url(targetUrl)
                    .header("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                    .header("Accept", "*/*");
            boolean isXVideo = targetUrl.contains("video.twimg.com");
            if (!isXVideo && refUrl != null && refUrl.startsWith("https://")) {
                rb.header("Referer", refUrl);
                try {
                    java.net.URL ru = new java.net.URL(refUrl);
                    rb.header("Origin", ru.getProtocol() + "://" + ru.getHost());
                } catch (Throwable ignored) {}
            }
            if (rangeHdr != null && !rangeHdr.isEmpty()) rb.header("Range", rangeHdr);
            if ("HEAD".equalsIgnoreCase(method)) rb.head();
            try (okhttp3.Response resp = MEDIA_PROXY_HTTP.newCall(rb.build()).execute()) {
                int code = resp.code();
                String ct = resp.header("Content-Type", "");
                if (ct == null || ct.isEmpty() || "application/octet-stream".equalsIgnoreCase(ct)) {
                    ct = targetUrl.toLowerCase(java.util.Locale.ROOT).contains(".webm") ? "video/webm" : "video/mp4";
                }
                int semi = ct.indexOf(';');
                if (semi > 0) ct = ct.substring(0, semi).trim();
                ct = ct.toLowerCase(java.util.Locale.ROOT);
                if (!proxyMediaTypeOk(ct)) {
                    // Same rule as the app-origin proxies: media only, never a page.
                    try { resp.close(); } catch (Throwable ignored) {}
                    out.write("HTTP/1.1 415 Unsupported Media Type\r\nContent-Length: 0\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                    out.flush();
                    return;
                }
                String cr = resp.header("Content-Range");
                String cl = resp.header("Content-Length");
                String reason = code == 206 ? "Partial Content" : (code >= 400 ? "Error" : "OK");
                StringBuilder hdr = new StringBuilder();
                hdr.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
                hdr.append("Content-Type: ").append(ct).append("\r\n");
                hdr.append("Access-Control-Allow-Origin: *\r\n");
                hdr.append("X-Content-Type-Options: nosniff\r\nContent-Security-Policy: sandbox\r\n");
                hdr.append("Accept-Ranges: bytes\r\n");
                if (cr != null && !cr.isEmpty()) hdr.append("Content-Range: ").append(cr).append("\r\n");
                if (cl != null && !cl.isEmpty()) hdr.append("Content-Length: ").append(cl).append("\r\n");
                hdr.append("Connection: close\r\n\r\n");
                out.write(hdr.toString().getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
                out.flush();
                if (!"HEAD".equalsIgnoreCase(method) && resp.body() != null) {
                    try (InputStream bodyIn = resp.body().byteStream()) {
                        byte[] buf = new byte[32768];
                        int n;
                        while ((n = bodyIn.read(buf)) > 0) {
                            out.write(buf, 0, n);
                        }
                        out.flush();
                    }
                }
            }
        } catch (Throwable ignored) {}
    }
    private static final java.util.Map<String, byte[]> ANDROID_THUMB_CACHE =
            java.util.Collections.synchronizedMap(new java.util.LinkedHashMap<String, byte[]>(180, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(java.util.Map.Entry<String, byte[]> eldest) {
                    return size() > 180;
                }
            });
    private final android.os.Handler mainHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private long lastCoreNotifyAt = 0L;
    private boolean coreNotifyScheduled = false;
    private android.view.View customVideoView;
    private WebChromeClient.CustomViewCallback customVideoCallback;
    private FrameLayout rootContainer;
    private WebView webView;
    private FrameLayout splashOverlay;
    private android.widget.ImageView splashLogo;
    private android.animation.AnimatorSet splashPulse;
    private boolean splashDismissed = false;
    private ValueCallback<Uri[]> pendingFileCallback;
    private PermissionRequest pendingWebPermission;
    private String pendingIncomingCaller;
    private boolean pendingIncomingVideo;
    private String pendingIncomingCallId;
    private String pendingIncomingAuth;
    // "Contestar" tapped before the page was ready (cold start, or the activity still loading): the id of that call,
    // answered once the page is ready. Bound to that call only: another ring meanwhile never takes it.
    private String pendingAcceptCallId;
    private String pendingDeepLink;
    private String pendingShareJson;
    private String pendingNavScreen;
    private String pendingNavPeer;
    private boolean pageLoaded = false;

    /*
     * JavaScript bridge lock-down. addJavascriptInterface exposes its objects to every frame of the WebView, whatever
     * its origin (link-preview, GIF and video embeds included), so the Java objects are published under raw names and
     * every bridge method takes a per-launch random token as its first argument. Only the app's own document gets the
     * token: shouldInterceptRequest writes a small script at the top of https://via-labs.local/v2/ (top frame only)
     * that wraps the raw objects as window.viaAndroidCore / window.ViaAndroidApp with the token in a closure and
     * then drops the raw names. A cross-origin frame sees only the raw objects and cannot read the app's document, so
     * it has no token. Same-origin (https://via-labs.local) frames can only be the app's own because nothing else is
     * ever served from that origin as a document: the media proxies (/api/thumb-cache, /api/media-proxy) answer only
     * with media types (proxyMediaTypeOk), always with X-Content-Type-Options: nosniff and Content-Security-Policy:
     * sandbox (an opaque origin even if rendered), and every /api/* main-frame navigation is refused. Calls are also
     * refused unless the main frame is the app: isAppUrl accepts only /, /v2/ and /v2/index.html on that origin.
     */
    private static final String APP_BRIDGE_RAW = "__viaAppBridgeRaw";
    private static final String CORE_BRIDGE_RAW = "__viaCoreBridgeRaw";
    private final String bridgeToken = newBridgeToken();
    private volatile boolean mainFrameIsApp = false;
    private Object appBridge;
    private Object coreBridge;

    private static String newBridgeToken() {
        byte[] b = new byte[32];
        new java.security.SecureRandom().nextBytes(b);
        return android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP | android.util.Base64.URL_SAFE | android.util.Base64.NO_PADDING);
    }

    private static boolean isAppUrl(String url) {
        if (url == null) return false;
        try {
            Uri u = Uri.parse(url);
            if (!"https".equalsIgnoreCase(u.getScheme()) || !APP_HOST.equalsIgnoreCase(u.getHost()) || u.getPort() != -1) return false;
            String p = u.getPath();
            return p == null || p.isEmpty() || "/".equals(p) || "/v2/".equals(p) || "/v2/index.html".equals(p);
        } catch (Throwable e) {
            return false;
        }
    }

    /**
     * The only content types the app-origin media proxies may answer with: never a document or script type
     * (text/html, image/svg+xml, ...), since that would run in the app's own origin. Lower-case, no parameters.
     */
    static boolean proxyMediaTypeOk(String ct) {
        if (ct == null) return false;
        if (ct.startsWith("video/") || ct.startsWith("audio/")) return ct.indexOf('+') < 0 && ct.length() > 6;
        switch (ct) {
            case "image/png": case "image/jpeg": case "image/jpg": case "image/gif": case "image/webp": case "image/avif":
            case "image/bmp": case "image/x-icon": case "image/vnd.microsoft.icon": case "text/vtt":
                return true;
            default:
                return false;
        }
    }

    private static WebResourceResponse proxyRefused(int code, String reason) {
        java.util.Map<String, String> h = new java.util.HashMap<>();
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Content-Security-Policy", "sandbox");
        return new WebResourceResponse("application/octet-stream", null, code, reason, h, new java.io.ByteArrayInputStream(new byte[0]));
    }

    private static org.json.JSONObject errorJson(Exception e) {
        try {
            String m = e.getMessage();
            return new org.json.JSONObject().put("error", m == null || m.isEmpty() ? "No se pudo completar." : m);
        } catch (Exception ignored) {
            return new org.json.JSONObject();
        }
    }

    private boolean bridgeOk(String token, String method) {
        boolean ok = mainFrameIsApp && token != null && java.security.MessageDigest.isEqual(
                token.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                bridgeToken.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        if (!ok) android.util.Log.w("ViaBridge", "Refused bridge call " + method + (mainFrameIsApp ? " (bad token)" : " (main frame is not the app)"));
        return ok;
    }

    private static String bridgeMethodsJs(Object bridge) {
        java.util.TreeSet<String> names = new java.util.TreeSet<>();
        if (bridge != null) {
            for (java.lang.reflect.Method m : bridge.getClass().getMethods()) {
                if (m.isAnnotationPresent(JavascriptInterface.class)) names.add(m.getName());
            }
        }
        org.json.JSONArray arr = new org.json.JSONArray();
        for (String n : names) arr.put(n);
        return arr.toString();
    }

    /** The script written at the top of the app's index.html: see the bridge lock-down note above. */
    private String bridgeShimHtml() {
        return "<script>(function(){try{if(window.top!==window)return;"
                + "var T=" + org.json.JSONObject.quote(bridgeToken) + ";"
                + "function w(n,ms){var raw=window[n];if(!raw)return undefined;var o={};"
                + "ms.forEach(function(m){if(typeof raw[m]!=='function')return;o[m]=function(){var a=[T];"
                + "for(var i=0;i<arguments.length;i++)a.push(arguments[i]);return raw[m].apply(raw,a);};});"
                + "try{delete window[n];}catch(e){}return o;}"
                + "var l=w(" + org.json.JSONObject.quote(APP_BRIDGE_RAW) + "," + bridgeMethodsJs(appBridge) + ");"
                + "var c=w(" + org.json.JSONObject.quote(CORE_BRIDGE_RAW) + "," + bridgeMethodsJs(coreBridge) + ");"
                + "if(l)window.ViaAndroidApp=l;if(c)window.viaAndroidCore=c;"
                + "var s=document.currentScript;if(s&&s.parentNode)s.parentNode.removeChild(s);"
                + "}catch(e){}})();</script>";
    }

    /** A ring CallService got, with its auth as raw JSON ("" when it had none): the screen verifies it. */
    public static void deliverIncomingFromService(String caller, boolean withVideo, String callId, String auth) {
        WebAppActivity act = activeInstance;
        if (act != null) {
            act.runOnUiThread(() -> act.dispatchIncomingToWebView(caller, withVideo, callId, auth));
        }
    }

    /**
     * CallService ended a call (remote cancel/hangup/reject, its ring timeout): the screen gets the call id and the
     * reason, and ends only that call (v2.js __viaNativeHangup ignores another id). A pending ring or answer is
     * dropped only when it is that call (or the message named none).
     */
    public static void deliverHangupFromService(String callId, String reason) {
        WebAppActivity act = activeInstance;
        String id = callId != null ? callId : "";
        if (act != null && act.webView != null) {
            act.runOnUiThread(() -> {
                if (id.isEmpty() || id.equals(act.pendingIncomingCallId)) act.pendingIncomingCaller = null;
                if (id.isEmpty() || id.equals(act.pendingAcceptCallId)) act.pendingAcceptCallId = null;
                if (act.webView != null) act.webView.evaluateJavascript(nativeHangupJs(id, reason), null);
            });
        }
    }

    /** window.__viaNativeHangup(callId, reason), both quoted. */
    static String nativeHangupJs(String callId, String reason) {
        return "window.__viaNativeHangup && window.__viaNativeHangup("
                + org.json.JSONObject.quote(callId == null ? "" : callId) + ","
                + org.json.JSONObject.quote(CallLifecycle.reason(reason)) + ");";
    }

    /**
     * A call control from the notification or the picture-in-picture window ("mute" or "hangup"), run in the WebView as a
     * click on the call screen's own button. False when there is no page to run it in.
     */
    public static boolean runCallControl(String what) {
        WebAppActivity act = activeInstance;
        if (act == null || act.webView == null) return false;
        String js = "video".equals(what)
                ? "(window.__viaCallCommand ? window.__viaCallCommand('video') : document.getElementById('v2-call-cam-btn')?.click());"
                : "mute".equals(what)
                ? "document.querySelector('[data-v2-call=\"mute\"]')?.click();"
                : "(function(){var b=document.querySelector('[data-v2-call=\"hangup\"]');if(b)b.click();else if(window.__viaNativeHangup)window.__viaNativeHangup('','local-hangup');})();";
        act.runOnUiThread(() -> { if (act.webView != null) act.webView.evaluateJavascript(js, null); });
        return true;
    }

    /** The call changed (CallService): picture-in-picture follows it. */
    public static void onCallStateChanged() {
        WebAppActivity act = activeInstance;
        if (act != null) act.runOnUiThread(act::updatePip);
    }

    private boolean pipSupported() {
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    private volatile boolean mediaPlaying = false;
    private volatile double mediaAspect = 16.0 / 9.0;

    /** Picture-in-picture for any call in progress (dialing, voice or video) and for a playing video. */
    private boolean pipWanted() {
        return CallService.callInfo().active || mediaPlaying;
    }

    /** Android accepts ratios between 1:2.39 and 2.39:1. */
    private static android.util.Rational pipRatio(double r) {
        double c = Math.max(1 / 2.39, Math.min(2.39, r));
        return new android.util.Rational((int) Math.round(c * 1000), 1000);
    }

    private android.app.PictureInPictureParams pipParams(boolean wanted) {
        CallService.CallInfo c = CallService.callInfo();
        ArrayList<android.app.RemoteAction> actions = new ArrayList<>();
        actions.add(new android.app.RemoteAction(
                android.graphics.drawable.Icon.createWithResource(this, c.muted ? R.drawable.ic_call_mic : R.drawable.ic_call_mic_off),
                c.muted ? "Activar micrófono" : "Silenciar", c.muted ? "Activar micrófono" : "Silenciar",
                CallService.callControl(this, CallService.ACTION_CALL_MUTE, 4108)));
        actions.add(new android.app.RemoteAction(
                android.graphics.drawable.Icon.createWithResource(this, c.video ? R.drawable.ic_call_videocam_off : R.drawable.ic_call_videocam),
                c.video ? "Apagar cámara" : "Cámara", c.video ? "Apagar cámara" : "Cámara",
                CallService.callControl(this, CallService.ACTION_CALL_VIDEO, 4111)));
        actions.add(new android.app.RemoteAction(
                android.graphics.drawable.Icon.createWithResource(this, R.drawable.ic_call_end),
                "Colgar", "Colgar", CallService.callControl(this, CallService.ACTION_CALL_HANGUP, 4109)));
        // A call: its controls; video 9:16, voice square. A video with no call: its own shape, no call buttons.
        boolean call = c.active;
        android.app.PictureInPictureParams.Builder b = new android.app.PictureInPictureParams.Builder()
                .setAspectRatio(call ? (c.video ? new android.util.Rational(9, 16) : new android.util.Rational(1, 1)) : pipRatio(mediaAspect))
                .setActions(call ? actions : new ArrayList<>());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setAutoEnterEnabled(wanted);
            b.setSeamlessResizeEnabled(true);
        }
        return b.build();
    }

    private void updatePip() {
        if (!pipSupported()) return;
        boolean wanted = pipWanted();
        try {
            setPictureInPictureParams(pipParams(wanted));
        } catch (Throwable t) {
            android.util.Log.w("WebAppActivity", "PiP params: " + t);
        }
        // The call ended while floating: close the window (the call screen is gone anyway).
        if (!wanted && isInPictureInPictureMode()) moveTaskToBack(false);
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Android 12+ should enter by itself (setAutoEnterEnabled), but some phones (Motorola, checked) don't: ask
        // explicitly on every version when a call or a video is on.
        boolean wanted = pipSupported() && pipWanted();
        android.util.Log.i("WebAppActivity", "leave: pip wanted=" + wanted + " in=" + isInPictureInPictureMode());
        if (wanted && !isInPictureInPictureMode()) {
            try { enterPictureInPictureMode(pipParams(true)); } catch (Throwable t) { android.util.Log.w("WebAppActivity", "PiP enter: " + t); }
        }
    }

    public static void notifyCoreChanged() {
        WebAppActivity act = activeInstance;
        if (act == null || !act.pageLoaded || act.webView == null) return;
        act.mainHandler.post(() -> {
            if (act.webView == null || act.coreNotifyScheduled) return;
            long now = android.os.SystemClock.uptimeMillis();
            long wait = Math.max(0L, 850L - (now - act.lastCoreNotifyAt));
            act.coreNotifyScheduled = true;
            act.mainHandler.postDelayed(() -> {
                act.coreNotifyScheduled = false;
                act.lastCoreNotifyAt = android.os.SystemClock.uptimeMillis();
                if (act.webView != null && act.pageLoaded) {
                    act.webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('via-core-update'));", null);
                }
            }, wait);
        });
    }

    private final ActivityResultLauncher<com.journeyapps.barcodescanner.ScanOptions> qrScanLauncher =
            registerForActivityResult(new com.journeyapps.barcodescanner.ScanContract(), result -> {
                if (result == null || result.getContents() == null || result.getContents().trim().isEmpty()) return;
                String raw = result.getContents().trim();
                if (handleInviteLink(raw)) return;
                runOnUiThread(() -> {
                    if (webView == null) return;
                    String quoted = org.json.JSONObject.quote(raw);
                    webView.evaluateJavascript("window.__viaQrScanned && window.__viaQrScanned(" + quoted + ");", null);
                });
            });

    private final ActivityResultLauncher<Intent> filePickerLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (pendingFileCallback == null) return;
                Uri[] uris = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        uris = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            uris[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        uris = new Uri[]{ data.getData() };
                    }
                }
                pendingFileCallback.onReceiveValue(uris);
                pendingFileCallback = null;
            });

    private final ActivityResultLauncher<String[]> runtimePermsLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), granted -> {
                if (pendingWebPermission == null) return;
                PermissionRequest req = pendingWebPermission;
                pendingWebPermission = null;
                List<String> allowed = new ArrayList<>();
                for (String res : req.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                            && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        allowed.add(res);
                    } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                            && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        allowed.add(res);
                    }
                }
                if (allowed.isEmpty()) req.deny();
                else req.grant(allowed.toArray(new String[0]));
            });

    @SuppressLint("SetJavaScriptEnabled")
    // Every 5 s during a call, the page checks that media still arrives (__viaCallWatch). Driven from here because the
    // page's own timers freeze while the screen is off, which left calls 'open' after the other side was gone.
    private final Runnable callWatch = new Runnable() {
        @Override public void run() {
            try {
                if (webView != null && CallService.callInfo().active) {
                    webView.evaluateJavascript("window.__viaCallWatch && window.__viaCallWatch()", null);
                }
            } catch (Throwable ignored) {}
            mainHandler.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = this;
        mainHandler.postDelayed(callWatch, 5000);
        PREVIEW_EXEC.execute(() -> {
            try {
                java.io.File td = new java.io.File(getCacheDir(), "android_thumbs");
                if (!td.exists()) td.mkdirs();
                ANDROID_THUMB_DIR = td;
                java.io.File vd = new java.io.File(getCacheDir(), "android_vid_head");
                if (!vd.exists()) vd.mkdirs();
                ANDROID_VID_HEAD_DIR = vd;
            } catch (Throwable ignored) {}
            ensureLocalMediaProxy();
        });
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#090B0C"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#090B0C"));
        webView.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        // Native animated Vía launch splash (bold 124dp pulsing icon + dramatic X-style zoom-through reveal)
        splashOverlay = new FrameLayout(this);
        splashOverlay.setBackgroundColor(Color.parseColor("#090B0C"));
        splashLogo = new android.widget.ImageView(this);
        splashLogo.setImageResource(R.mipmap.ic_launcher);
        int logoPx = Math.round(124 * getResources().getDisplayMetrics().density);
        FrameLayout.LayoutParams logoLp = new FrameLayout.LayoutParams(logoPx, logoPx, android.view.Gravity.CENTER);
        splashOverlay.addView(splashLogo, logoLp);
        rootContainer.addView(splashOverlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        try {
            android.animation.ObjectAnimator sx = android.animation.ObjectAnimator.ofFloat(splashLogo, "scaleX", 0.88f, 1.14f);
            android.animation.ObjectAnimator sy = android.animation.ObjectAnimator.ofFloat(splashLogo, "scaleY", 0.88f, 1.14f);
            android.animation.ObjectAnimator rot = android.animation.ObjectAnimator.ofFloat(splashLogo, "rotation", -3f, 3f);
            sx.setRepeatCount(android.animation.ValueAnimator.INFINITE);
            sx.setRepeatMode(android.animation.ValueAnimator.REVERSE);
            sy.setRepeatCount(android.animation.ValueAnimator.INFINITE);
            sy.setRepeatMode(android.animation.ValueAnimator.REVERSE);
            rot.setRepeatCount(android.animation.ValueAnimator.INFINITE);
            rot.setRepeatMode(android.animation.ValueAnimator.REVERSE);
            splashPulse = new android.animation.AnimatorSet();
            splashPulse.setDuration(600);
            splashPulse.setInterpolator(new android.view.animation.AccelerateDecelerateInterpolator());
            splashPulse.playTogether(sx, sy, rot);
            splashPulse.start();
        } catch (Throwable ignored) {}
        mainHandler.postDelayed(this::dismissSplashWithZoomOut, 4000L);
        setContentView(rootContainer);

        WindowInsetsControllerCompat insetsCtrl = WindowCompat.getInsetsController(getWindow(), rootContainer);
        if (insetsCtrl != null) {
            insetsCtrl.setAppearanceLightStatusBars(false);
            insetsCtrl.setAppearanceLightNavigationBars(false);
        }

        // Apply system bar, display cutout & IME insets so WebView never draws behind status or nav controls
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(rootContainer);

        appBridge = new Object() {
            @JavascriptInterface
            public void setTheme(String bt, boolean isLight) {
                if (!bridgeOk(bt, "setTheme")) return;
                runOnUiThread(() -> {
                    int bg = Color.parseColor(isLight ? "#EFF1F4" : "#090B0C");
                    rootContainer.setBackgroundColor(bg);
                    webView.setBackgroundColor(bg);
                    WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(getWindow(), rootContainer);
                    if (ctrl != null) {
                        ctrl.setAppearanceLightStatusBars(isLight);
                        ctrl.setAppearanceLightNavigationBars(isLight);
                    }
                });
            }

            @JavascriptInterface
            public void notifyAppReady(String bt) {
                if (!bridgeOk(bt, "notifyAppReady")) return;
                runOnUiThread(WebAppActivity.this::dismissSplashWithZoomOut);
            }

            @JavascriptInterface
            public void openNativeQrScanner(String bt) {
                if (!bridgeOk(bt, "openNativeQrScanner")) return;
                runOnUiThread(() -> {
                    try {
                        com.journeyapps.barcodescanner.ScanOptions opts = new com.journeyapps.barcodescanner.ScanOptions();
                        opts.setCaptureActivity(PortraitCaptureActivity.class);
                        opts.setDesiredBarcodeFormats(com.journeyapps.barcodescanner.ScanOptions.QR_CODE);
                        opts.setPrompt("Apuntá al código QR de Vía");
                        opts.setBeepEnabled(false);
                        opts.setOrientationLocked(true);
                        opts.setBarcodeImageEnabled(false);
                        qrScanLauncher.launch(opts);
                    } catch (Throwable ignored) {}
                });
            }

            @JavascriptInterface
            public void startRingtone(String bt, String callerName, boolean withVideo, String callId) {
                if (!bridgeOk(bt, "startRingtone")) return;
                runOnUiThread(() -> CallService.startNativeRingtone(WebAppActivity.this, callId));
            }

            @JavascriptInterface
            public void stopRingtone(String bt) {
                if (!bridgeOk(bt, "stopRingtone")) return;
                runOnUiThread(() -> CallService.stopNativeRingtone(WebAppActivity.this));
            }

            @JavascriptInterface
            public void haptic(String bt, String kind) {
                if (!bridgeOk(bt, "haptic")) return;
                runOnUiThread(() -> {
                    if (webView == null) return;
                    int code = android.view.HapticFeedbackConstants.KEYBOARD_TAP;
                    if ("heavy".equals(kind) || "long".equals(kind)) {
                        code = android.view.HapticFeedbackConstants.LONG_PRESS;
                    } else if ("confirm".equals(kind) || "medium".equals(kind)) {
                        code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                                ? android.view.HapticFeedbackConstants.CONFIRM
                                : android.view.HapticFeedbackConstants.CONTEXT_CLICK;
                    }
                    webView.performHapticFeedback(code, android.view.HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING);
                });
            }

            @JavascriptInterface
            public boolean copyImageBase64(String bt, String dataUrl) {
                if (!bridgeOk(bt, "copyImageBase64")) return false;
                if (dataUrl == null || dataUrl.isEmpty()) return false;
                try {
                    String b64 = dataUrl;
                    int comma = b64.indexOf(',');
                    if (comma >= 0) b64 = b64.substring(comma + 1);
                    byte[] raw = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                    if (raw == null || raw.length < 32) return false;
                    java.io.File clipDir = new java.io.File(getCacheDir(), "clip");
                    if (!clipDir.exists()) clipDir.mkdirs();
                    java.io.File out = new java.io.File(clipDir, "via_clip.png");
                    try (java.io.FileOutputStream fos = new java.io.FileOutputStream(out)) {
                        fos.write(raw);
                    }
                    Uri uri = androidx.core.content.FileProvider.getUriForFile(
                            WebAppActivity.this, getPackageName() + ".files", out);
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm != null) {
                        android.content.ClipData cd = android.content.ClipData.newUri(getContentResolver(), "Imagen Vía", uri);
                        cm.setPrimaryClip(cd);
                        return true;
                    }
                } catch (Throwable ignored) {}
                return false;
            }

            @JavascriptInterface
            public String readClipboardText(String bt) {
                if (!bridgeOk(bt, "readClipboardText")) return "";
                try {
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm == null || !cm.hasPrimaryClip()) return "";
                    android.content.ClipData clip = cm.getPrimaryClip();
                    if (clip == null || clip.getItemCount() == 0) return "";
                    android.content.ClipData.Item item = clip.getItemAt(0);
                    if (item.getUri() != null) {
                        String mime = getContentResolver().getType(item.getUri());
                        if (mime != null && mime.startsWith("image/")) return "";
                    }
                    CharSequence cs = item.coerceToText(WebAppActivity.this);
                    if (cs == null) return "";
                    String s = cs.toString().trim();
                    return s.length() > 4000 ? s.substring(0, 4000) : s;
                } catch (Throwable ignored) {}
                return "";
            }

            @JavascriptInterface
            public String readClipboardImage(String bt) {
                if (!bridgeOk(bt, "readClipboardImage")) return "";
                try {
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm == null || !cm.hasPrimaryClip()) return "";
                    android.content.ClipData clip = cm.getPrimaryClip();
                    if (clip == null || clip.getItemCount() == 0) return "";
                    Uri uri = clip.getItemAt(0).getUri();
                    if (uri == null) return "";
                    String mime = getContentResolver().getType(uri);
                    if (mime == null || !mime.startsWith("image/")) return "";
                    String name = "Screenshot_" + System.currentTimeMillis() + ".png";
                    try (android.database.Cursor c = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            String dn = c.getString(0);
                            if (dn != null && !dn.trim().isEmpty() && !"blob".equalsIgnoreCase(dn.trim())) {
                                name = dn.trim();
                            }
                        }
                    } catch (Throwable ignored) {}
                    try (InputStream in = getContentResolver().openInputStream(uri);
                         java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream()) {
                        if (in == null) return "";
                        byte[] buf = new byte[16384];
                        int n;
                        int total = 0;
                        while ((n = in.read(buf)) > 0 && total < 8 * 1024 * 1024) {
                            bos.write(buf, 0, n);
                            total += n;
                        }
                        byte[] bytes = bos.toByteArray();
                        if (bytes.length < 32) return "";
                        String b64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);
                        org.json.JSONObject out = new org.json.JSONObject();
                        out.put("name", name);
                        out.put("mime", mime);
                        out.put("uri", uri.toString());
                        out.put("dataUrl", "data:" + mime + ";base64," + b64);
                        return out.toString();
                    }
                } catch (Throwable ignored) {}
                return "";
            }

            @JavascriptInterface
            public void setSignalRoom(String bt, String room) {
                if (!bridgeOk(bt, "setSignalRoom")) return;
                CallService.updateSignalRoom(WebAppActivity.this, room);
            }

            @JavascriptInterface
            // label: what the screen shows; verified: the screen checked who calls (a contact, a signed @nick or this
            // account). A call the native service is already ringing keeps its own notification (its label and ring
            // auth); otherwise an unchecked name is shown as "Sin verificar · name", never as the raw text sent.
            public void ringIncoming(String bt, String label, boolean withVideo, String callId, boolean verified) {
                if (!bridgeOk(bt, "ringIncoming")) return;
                runOnUiThread(() -> {
                    boolean started = CallService.startNativeRingtone(WebAppActivity.this, callId);
                    if (started && !CallService.activityInForeground) {
                        CallService.showIncomingCallNotificationStatic(WebAppActivity.this,
                                verified ? label : CallLabels.unverified(label), withVideo, callId);
                    }
                });
            }

            /** The screen answers an incoming call (its own button, or the deferred answer from the notification). */
            @JavascriptInterface
            public void answeringCall(String bt, String callId) {
                if (!bridgeOk(bt, "answeringCall")) return;
                runOnUiThread(() -> CallService.markAnswered(WebAppActivity.this, callId));
            }

            /** Approval cards: can the phone check who is there (screen lock set)? */
            @JavascriptInterface
            public boolean canConfirmIdentity(String bt) {
                if (!bridgeOk(bt, "canConfirmIdentity")) return false;
                return ApprovalPrompt.available(WebAppActivity.this);
            }

            /**
             * Approval cards: shows the system fingerprint/face/PIN sheet and answers
             * window.__viaIdentityConfirmed(requestId, ok) in the app's own page. Only a yes/no goes back.
             */
            @JavascriptInterface
            public void confirmIdentity(String bt, String requestId, String reason) {
                if (!bridgeOk(bt, "confirmIdentity")) return;
                final String id = requestId == null ? "" : (requestId.length() > 64 ? requestId.substring(0, 64) : requestId);
                runOnUiThread(() -> ApprovalPrompt.show(WebAppActivity.this, reason, ok -> {
                    String js = "window.__viaIdentityConfirmed && window.__viaIdentityConfirmed(" + org.json.JSONObject.quote(id) + "," + ok + ")";
                    if (webView != null && mainFrameIsApp) webView.evaluateJavascript(js, null);
                }));
            }

            /**
             * Easy device linking, flow B: this phone holds the account key and scanned a new computer's code. The
             * system fingerprint/PIN sheet runs here and only then the account key signs the computer in; the answer
             * goes to window.__viaAccountJoinDone(requestId, json). Without a screen lock there is nothing to check
             * who is holding the phone, so it refuses.
             */
            @JavascriptInterface
            public void approveAccountJoin(String bt, String requestId, String url, String totpCode) {
                if (!bridgeOk(bt, "approveAccountJoin")) return;
                final String id = requestId == null ? "" : (requestId.length() > 64 ? requestId.substring(0, 64) : requestId);
                final String u = url == null ? "" : (url.length() > 1200 ? url.substring(0, 1200) : url);
                final java.util.function.Consumer<org.json.JSONObject> reply = r -> runOnUiThread(() -> {
                    String js = "window.__viaAccountJoinDone && window.__viaAccountJoinDone(" + org.json.JSONObject.quote(id) + "," + org.json.JSONObject.quote(r.toString()) + ")";
                    if (webView != null && mainFrameIsApp) webView.evaluateJavascript(js, null);
                });
                final ViaService svc = ViaService.instance;
                org.json.JSONObject seen;
                try {
                    if (svc == null || svc.accountLink == null) throw new java.io.IOException("Servicio local iniciando, reintentá en un segundo.");
                    seen = svc.accountLink.inspectJoin(u);
                    // Same as the desktop: with an authenticator set up, a code is needed before the fingerprint sheet.
                    if (svc.accountLink.needsTotp() && (totpCode == null || !totpCode.trim().matches("\\d{6}")))
                        throw new java.io.IOException("Ingresá un código válido del autenticador.");
                } catch (Exception e) {
                    reply.accept(errorJson(e));
                    return;
                }
                if (!ApprovalPrompt.available(WebAppActivity.this)) {
                    reply.accept(errorJson(new java.io.IOException("Poné un bloqueo de pantalla (huella o PIN) en este celular para poder sumar equipos a tu cuenta.")));
                    return;
                }
                final String reason = "Sumar «" + seen.optString("name") + "» a tu cuenta";
                runOnUiThread(() -> ApprovalPrompt.show(WebAppActivity.this, reason, ok -> {
                    if (!ok) { reply.accept(errorJson(new java.io.IOException("No se confirmó: la computadora no se sumó."))); return; }
                    svc.work.execute(() -> {
                        try { reply.accept(svc.accountLink.approveJoin(u, totpCode == null ? "" : totpCode)); }
                        catch (Exception e) { reply.accept(errorJson(e)); }
                    });
                }));
            }

            /** Mis equipos → Quitar: the fingerprint/PIN sheet always runs; with an authenticator, its code too. */
            @JavascriptInterface
            public void removeAccountDevice(String bt, String requestId, String deviceId, String totpCode) {
                if (!bridgeOk(bt, "removeAccountDevice")) return;
                final String id = requestId == null ? "" : (requestId.length() > 64 ? requestId.substring(0, 64) : requestId);
                final String dev = deviceId == null ? "" : (deviceId.length() > 128 ? deviceId.substring(0, 128) : deviceId);
                final java.util.function.Consumer<org.json.JSONObject> reply = r -> runOnUiThread(() -> {
                    String js = "window.__viaAccountJoinDone && window.__viaAccountJoinDone(" + org.json.JSONObject.quote(id) + "," + org.json.JSONObject.quote(r.toString()) + ")";
                    if (webView != null && mainFrameIsApp) webView.evaluateJavascript(js, null);
                });
                final ViaService svc = ViaService.instance;
                if (svc == null || svc.account == null) { reply.accept(errorJson(new java.io.IOException("Servicio local iniciando, reintentá en un segundo."))); return; }
                if (!ApprovalPrompt.available(WebAppActivity.this)) {
                    reply.accept(errorJson(new java.io.IOException("Poné un bloqueo de pantalla (huella o PIN) en este celular para poder quitar equipos.")));
                    return;
                }
                runOnUiThread(() -> ApprovalPrompt.show(WebAppActivity.this, "Quitar un equipo de tu cuenta", ok -> {
                    if (!ok) { reply.accept(errorJson(new java.io.IOException("No se confirmó: no se quitó nada."))); return; }
                    svc.work.execute(() -> {
                        try {
                            if (svc.identity.state.has("totp")) svc.identity.checkTotp(totpCode == null ? "" : totpCode);
                            reply.accept(svc.account.removeDevice(dev));
                        } catch (Exception e) { reply.accept(errorJson(e)); }
                    });
                }));
            }

            @JavascriptInterface
            public void stopIncoming(String bt) {
                if (!bridgeOk(bt, "stopIncoming")) return;
                runOnUiThread(() -> CallService.stopNativeRingtone(WebAppActivity.this));
            }

            @JavascriptInterface
            public void setOutgoingCallId(String bt, String callId) {
                if (!bridgeOk(bt, "setOutgoingCallId")) return;
                CallService.activeOutgoingCallId = callId != null ? callId : "";
            }

            @JavascriptInterface
            public void setCallActive(String bt, boolean active, String peerName, boolean withVideo) {
                if (!bridgeOk(bt, "setCallActive")) return;
                runOnUiThread(() -> CallService.setActiveCallNotification(WebAppActivity.this, active, peerName, withVideo));
            }

            /** {active, phase, video, muted, peer, connectedAt} on every change of the call. */
            @JavascriptInterface
            public void setCallState(String bt, String json) {
                if (!bridgeOk(bt, "setCallState")) return;
                runOnUiThread(() -> CallService.setCallState(WebAppActivity.this, json));
            }

            /** A video is playing in the screen (or stopped): leaving the app floats it. aspect = width / height. */
            @JavascriptInterface
            public void setMediaPlaying(String bt, boolean playing, double aspect) {
                if (!bridgeOk(bt, "setMediaPlaying")) return;
                mediaPlaying = playing;
                mediaAspect = aspect > 0 ? aspect : 16.0 / 9.0;
                runOnUiThread(WebAppActivity.this::updatePip);
            }
        };
        webView.addJavascriptInterface(appBridge, APP_BRIDGE_RAW);

        // Live bridge to ViaService (preserves 100% of linked devices, opt-in settings & chat history)
        coreBridge = new Object() {
            @JavascriptInterface
            public String getStateJson(String bt) {
                if (!bridgeOk(bt, "getStateJson")) return "";
                try {
                    ViaService svc = ViaService.instance;
                    if (svc == null || svc.identity == null) return "";
                    if (CallService.activityInForeground && !svc.uiActive) svc.setUiActive(true);
                    org.json.JSONObject out = new org.json.JSONObject();
                    synchronized (svc) {
                        org.json.JSONObject dev = new org.json.JSONObject();
                        dev.put("id", svc.identity.me.optString("id"));
                        dev.put("name", svc.identity.me.optString("name", android.os.Build.MODEL));
                        out.put("device", dev);

                        org.json.JSONObject idObj = new org.json.JSONObject();
                        String alias = svc.chat != null ? svc.chat.alias() : svc.identity.me.optString("name");
                        String rawHandle = "";
                        String rawPerson = "";
                        try {
                            org.json.JSONObject cid = svc.identity.state != null ? svc.identity.state.optJSONObject("chatIdentity") : null;
                            if (cid != null) {
                                rawHandle = cid.optString("handle", "").trim();
                                rawPerson = cid.optString("person", "").trim();
                            }
                        } catch (Throwable ignored) {}
                        idObj.put("person", !rawPerson.isEmpty() ? rawPerson : ((alias == null || alias.isEmpty()) ? android.os.Build.MODEL : alias));
                        idObj.put("handle", rawHandle.replaceAll("^@+", ""));
                        out.put("identity", idObj);
                        if (svc.identity.state != null && svc.identity.state.optJSONObject("chatIdentity") != null) {
                            out.put("chat", new org.json.JSONObject().put("identity", svc.identity.state.optJSONObject("chatIdentity")));
                        }
                        if (svc.remoteChat != null) {
                            out.put("remoteChat", svc.remoteChat.snapshot());
                        }
                        out.put("discovery", new org.json.JSONObject()
                            .put("enabled", svc.identity.nearbyDiscoveryEnabled())
                            .put("status", svc.identity.nearbyDiscoveryEnabled() ? "active" : "off"));
                        out.put("preferences", new org.json.JSONObject()
                            .put("nearbyArea", svc.identity.nearbyAreaEnabled())
                            .put("allowAnonymousMessages", svc.identity.state == null || svc.identity.state.optBoolean("allowAnonymousMessages", true))
                            .put("notifPreview", svc.showNotifPreview()));

                        org.json.JSONObject sec = new org.json.JSONObject();
                        sec.put("enabled", svc.twoFactor());
                        sec.put("totpEnabled", svc.twoFactor());
                        sec.put("systemApprovalEnabled", true);
                        sec.put("unlocked", true);
                        sec.put("trusted", true);
                        sec.put("trustMinutes", 15);
                        out.put("security", sec);
                        org.json.JSONObject accountSummary = svc.account != null ? svc.account.summary() : null;
                        out.put("account", accountSummary != null ? accountSummary : org.json.JSONObject.NULL);

                        org.json.JSONArray devices = new org.json.JSONArray();
                        org.json.JSONArray peers = svc.peers();
                        if (peers != null) {
                            for (int i = 0; i < peers.length(); i++) {
                                org.json.JSONObject p = peers.optJSONObject(i);
                                if (p == null) continue;
                                org.json.JSONObject mapped = new org.json.JSONObject();
                                String peerId = p.optString("id");
                                mapped.put("id", peerId);
                                mapped.put("name", p.optString("name", "Equipo vinculado"));
                                mapped.put("alias", p.optString("chatAlias", p.optString("name")));
                                mapped.put("platform", p.optString("platform", ""));
                                mapped.put("publicKey", p.optString("publicKey", ""));
                                mapped.put("canApproveRemote", p.optBoolean("canApproveRemote", false));
                                if (svc.chat != null && svc.chat.isOwn(p)) mapped.put("ownDevice", true); // display only, from my signed map
                                if (p.optJSONObject("via") != null) mapped.put("via", p.optJSONObject("via"));
                                org.json.JSONObject pres = svc.presence.get(peerId);
                                boolean lanOnline = pres != null && "online".equals(pres.optString("status"));
                                boolean relayOnline = svc.remoteChat != null && "online".equals(svc.remoteChat.status) && !p.optString("publicKey", "").isEmpty();
                                mapped.put("online", lanOnline || relayOnline);
                                mapped.put("transport", lanOnline ? "lan" : (relayOnline ? "relay" : "offline"));
                                devices.put(mapped);
                            }
                        }
                        out.put("devices", svc.chat != null ? svc.chat.people(devices) : devices);

                        org.json.JSONArray channelsOut = new org.json.JSONArray();
                        if (svc.product != null) {
                            org.json.JSONArray rawCh = svc.product.array("channels");
                            if (rawCh != null) {
                                for (int i = 0; i < rawCh.length(); i++) {
                                    org.json.JSONObject c = rawCh.optJSONObject(i);
                                    if (c != null) channelsOut.put(c);
                                }
                            }
                        }
                        out.put("channels", channelsOut);
                        // Groups (docs/groups.md): same summary shape as the Mac snapshot; their messages ride in `messages`.
                        out.put("groups", svc.groups != null ? svc.groups.view() : new org.json.JSONArray());

                        org.json.JSONArray msgsOut = new org.json.JSONArray();
                        java.util.HashSet<String> seenMsgIds = new java.util.HashSet<>();
                        if (svc.chat != null) {
                            org.json.JSONArray rawMsgs = svc.chat.messages();
                            int start = Math.max(0, rawMsgs.length() - 120);
                            for (int i = start; i < rawMsgs.length(); i++) {
                                org.json.JSONObject m = rawMsgs.optJSONObject(i);
                                if (m != null) {
                                    String mid = m.optString("id", "");
                                    if (mid.isEmpty() || seenMsgIds.add(mid)) msgsOut.put(m);
                                }
                            }
                        }
                        if (svc.product != null) {
                            org.json.JSONArray prodMsgs = svc.product.array("messages");
                            if (prodMsgs != null) {
                                int pStart = Math.max(0, prodMsgs.length() - 120);
                                for (int i = pStart; i < prodMsgs.length(); i++) {
                                    org.json.JSONObject m = prodMsgs.optJSONObject(i);
                                    if (m != null) {
                                        String mid = m.optString("id", "");
                                        if (mid.isEmpty() || seenMsgIds.add(mid)) msgsOut.put(m);
                                    }
                                }
                            }
                        }
                        out.put("messages", msgsOut);

                        org.json.JSONArray remApprovals = new org.json.JSONArray();
                        long now = System.currentTimeMillis();
                        for (org.json.JSONObject ap : svc.remoteApprovals.values()) {
                            if (ap.optLong("expiresAt", 0) > now) remApprovals.put(ap);
                        }
                        out.put("remoteApprovals", remApprovals);
                        out.put("approvals", new org.json.JSONArray());
                        out.put("agents", new org.json.JSONArray());

                        org.json.JSONArray pairingsOut = new org.json.JSONArray();
                        for (org.json.JSONObject pr : svc.pairs.values()) {
                            if ("pending".equals(pr.optString("status")) && pr.optLong("expiresAt", 0) > now) {
                                pairingsOut.put(pr);
                            }
                        }
                        out.put("pairings", pairingsOut);

                        java.util.Set<String> selfIps = new java.util.HashSet<>();
                        try {
                            java.util.Enumeration<java.net.NetworkInterface> nics = java.net.NetworkInterface.getNetworkInterfaces();
                            while (nics != null && nics.hasMoreElements()) {
                                java.net.NetworkInterface ni = nics.nextElement();
                                java.util.Enumeration<java.net.InetAddress> addrs = ni.getInetAddresses();
                                while (addrs.hasMoreElements()) {
                                    java.net.InetAddress a = addrs.nextElement();
                                    if (!a.isLoopbackAddress() && a instanceof java.net.Inet4Address) {
                                        selfIps.add(a.getHostAddress());
                                    }
                                }
                            }
                        } catch (Throwable ignored) {}
                        org.json.JSONArray nearbyOut = new org.json.JSONArray();
                        java.util.Set<String> seenNearby = new java.util.HashSet<>();
                        for (org.json.JSONObject nb : svc.nearby.values()) {
                            String nbHost = nb.optString("host", "");
                            if (!nbHost.isEmpty() && selfIps.contains(nbHost)) continue;
                            String dedupKey = nbHost.toLowerCase(java.util.Locale.ROOT) + "|" + nb.optString("name", "").trim().toLowerCase(java.util.Locale.ROOT);
                            if (!seenNearby.add(dedupKey)) continue;
                            nearbyOut.put(nb);
                        }
                        out.put("nearby", nearbyOut);
                    }
                    return out.toString();
                } catch (Throwable e) {
                    return "";
                }
            }

            /**
             * The same as callActionJson, off the WebView's bridge thread: group actions wait on the relay and the
             * mailbox for seconds, and a synchronous call freezes the page meanwhile. The result (the same JSON string
             * callActionJson returns) comes back through window.__viaAndroidDone(id, resultJson).
             */
            @JavascriptInterface
            public void callActionAsync(String bt, String id, String action, String payloadJson) {
                if (!bridgeOk(bt, "callActionAsync")) return;
                try {
                    ACTION_EXEC.execute(() -> {
                        String result;
                        try {
                            result = callActionJson(bt, action, payloadJson);
                        } catch (Throwable e) {
                            result = "{\"error\":\"Error en acción local\"}";
                        }
                        final String done = "window.__viaAndroidDone && window.__viaAndroidDone(" + org.json.JSONObject.quote(id == null ? "" : id) + "," + org.json.JSONObject.quote(result == null ? "" : result) + ")";
                        runOnUiThread(() -> { if (webView != null && mainFrameIsApp) webView.evaluateJavascript(done, null); });
                    });
                } catch (Throwable rejected) {
                    final String done = "window.__viaAndroidDone && window.__viaAndroidDone(" + org.json.JSONObject.quote(id == null ? "" : id) + "," + org.json.JSONObject.quote("{\"error\":\"Vía está ocupada, reintentá en un momento.\"}") + ")";
                    runOnUiThread(() -> { if (webView != null && mainFrameIsApp) webView.evaluateJavascript(done, null); });
                }
            }

            @JavascriptInterface
            public String callActionJson(String bt, String action, String payloadJson) {
                if (!bridgeOk(bt, "callActionJson")) return "";
                try {
                    if ("preferences.calls-contacts-only".equals(action)) {
                        // v2's "solo contactos" for calls, mirrored for CallService: it rings before the screen is up.
                        org.json.JSONObject p = (payloadJson != null && !payloadJson.isEmpty()) ? new org.json.JSONObject(payloadJson) : new org.json.JSONObject();
                        if (!(p.opt("enabled") instanceof Boolean)) return new org.json.JSONObject().put("error", "Preferencia inválida.").toString();
                        CallService.setContactsOnly(WebAppActivity.this, p.optBoolean("enabled"));
                        return new org.json.JSONObject().put("ok", true).put("enabled", p.optBoolean("enabled")).toString();
                    }
                    ViaService svcBoot = ViaService.instance;
                    if ((svcBoot == null || svcBoot.identity == null)
                            && ("auth.approve-web".equals(action) || "pair.start".equals(action) || "pair.accept".equals(action) || "pair.confirm".equals(action))) {
                        for (int wait = 0; wait < 15 && (svcBoot == null || svcBoot.identity == null); wait++) {
                            try { Thread.sleep(120L); } catch (InterruptedException ignored) { break; }
                            svcBoot = ViaService.instance;
                        }
                    }
                    final ViaService svc = svcBoot;
                    if (svc == null || svc.identity == null) {
                        return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                    }
                    org.json.JSONObject p = (payloadJson != null && !payloadJson.isEmpty()) ? new org.json.JSONObject(payloadJson) : new org.json.JSONObject();
                    // '@nick' is a person (docs/sync.md): chat actions take it as is; device actions go to their best device.
                    if (p.optString("peerId", "").startsWith("@") && !java.util.Arrays.asList("chat.send", "chat.read", "chat.preferences", "channel.clear", "preferences.chat-peer", "peer.message").contains(action)) {
                        org.json.JSONObject best = svc.bestDevice(p.optString("peerId"));
                        if (best != null) p.put("peerId", best.optString("id"));
                    }
                    // Groups (docs/groups.md, core/owner-actions.js): group.* actions, and chat.send / chat.read on 'group:<id>'.
                    if (action.startsWith("group.") || (java.util.Arrays.asList("chat.send", "chat.read", "peer.message").contains(action) && p.optString("peerId", "").startsWith("group:"))) {
                        if (svc.groups == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        try {
                            return groupAction(svc.groups, action, p).toString();
                        } catch (Groups.Fail f) {
                            return new org.json.JSONObject().put("error", f.getMessage()).put("status", f.status).toString();
                        }
                    }
                    if ("chat.read".equals(action)) {
                        svc.chat.readPeer(p.getString("peerId"));
                        svc.changed();
                        return new org.json.JSONObject().put("ok", true).toString();
                    }
                    if ("peer.message".equals(action)) {
                        String pid = p.getString("peerId");
                        String txt = p.getString("text");
                        org.json.JSONObject m = svc.chat.send(pid, txt, "chat", null);
                        svc.chat.tick();
                        svc.changed();
                        return new org.json.JSONObject().put("ok", true).put("id", m != null ? m.optString("id") : "").toString();
                    }
                    if ("peer.send.base64".equals(action)) {
                        String pid = p.getString("peerId");
                        org.json.JSONObject peer = svc.peer(pid);
                        if (peer == null) return new org.json.JSONObject().put("error", "Equipo no vinculado.").toString();
                        String rawName = p.optString("name", "imagen.jpg").replaceAll("[^a-zA-Z0-9._-]", "_");
                        String mime = p.optString("mime", "image/jpeg").toLowerCase(java.util.Locale.ROOT);
                        if (rawName.isEmpty()) rawName = "imagen.jpg";
                        if (!rawName.contains(".")) {
                            if (mime.contains("png")) rawName += ".png";
                            else if (mime.contains("webp")) rawName += ".webp";
                            else if (mime.contains("gif")) rawName += ".gif";
                            else rawName += ".jpg";
                        }
                        byte[] bytes = android.util.Base64.decode(p.getString("base64"), android.util.Base64.DEFAULT);
                        java.io.File tmp = new java.io.File(getCacheDir(), "send_" + System.currentTimeMillis() + "_" + rawName);
                        try (java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp)) {
                            fos.write(bytes);
                        }
                        org.json.JSONObject imported = svc.importFile(getContentResolver(), android.net.Uri.fromFile(tmp), "personal");
                        tmp.delete();
                        if (imported != null) {
                            imported.put("name", rawName);
                            svc.identity.save();
                        }
                        svc.work.execute(() -> {
                            try {
                                svc.send(imported, peer);
                            } catch (Throwable ignored) {}
                        });
                        svc.changed();
                        return new org.json.JSONObject().put("ok", true).put("id", imported != null ? imported.optString("id") : "").toString();
                    }
                    if ("channel.send.base64".equals(action)) {
                        // A file for a group: it goes into the channel (mine) or to its host (joined); members get it from there.
                        String channelId = p.optString("channelId", "");
                        if (channelId.isEmpty() || "personal".equals(channelId)) return new org.json.JSONObject().put("error", "Elegí un canal.").toString();
                        String rawName = p.optString("name", "archivo").replaceAll("[^a-zA-Z0-9._ -]", "_").trim();
                        if (rawName.isEmpty()) rawName = "archivo";
                        byte[] bytes = android.util.Base64.decode(p.getString("base64"), android.util.Base64.DEFAULT);
                        java.io.File tmp = new java.io.File(getCacheDir(), "chan_" + System.currentTimeMillis() + "_" + rawName.replace(' ', '_'));
                        try (java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp)) { fos.write(bytes); }
                        org.json.JSONObject imported;
                        try { imported = svc.importFile(getContentResolver(), android.net.Uri.fromFile(tmp), "personal"); } finally { tmp.delete(); }
                        if (imported == null) return new org.json.JSONObject().put("error", "No se pudo preparar el archivo.").toString();
                        imported.put("name", rawName);
                        svc.identity.save();
                        final String fileId = imported.optString("id");
                        svc.work.execute(() -> { try { svc.channels.publish(fileId, channelId); svc.changed(); } catch (Throwable ignored) {} });
                        return new org.json.JSONObject().put("ok", true).put("id", fileId).toString();
                    }
                    if ("channel.create".equals(action)) {
                        svc.product.createChannel(p.optString("name", ""), p.optString("description", ""));
                        org.json.JSONArray chs = svc.product.array("channels");
                        org.json.JSONObject created = chs.length() > 0 ? chs.getJSONObject(chs.length() - 1) : new org.json.JSONObject();
                        String cid = created.optString("id", "");
                        org.json.JSONArray rawMembers = p.optJSONArray("peerIds");
                        if (rawMembers == null || rawMembers.length() == 0) rawMembers = p.optJSONArray("members");
                        if (!cid.isEmpty() && rawMembers != null && rawMembers.length() > 0) {
                            java.util.List<String> memberIds = new java.util.ArrayList<>();
                            for (int i = 0; i < rawMembers.length(); i++) {
                                String mid = rawMembers.optString(i, "").trim();
                                if (!mid.isEmpty()) memberIds.add(mid);
                            }
                            if (!memberIds.isEmpty()) {
                                svc.channels.configure(cid, memberIds, null);
                            }
                        }
                        return new org.json.JSONObject().put("ok", true).put("id", cid).put("channel", created).toString();
                    }
                    if ("channel.configure".equals(action)) {
                        String cid = p.optString("id", "").trim();
                        org.json.JSONArray rawMembers = p.optJSONArray("peerIds");
                        if (rawMembers == null) rawMembers = p.optJSONArray("members");
                        java.util.List<String> memberIds = new java.util.ArrayList<>();
                        if (rawMembers != null) {
                            for (int i = 0; i < rawMembers.length(); i++) {
                                String mid = rawMembers.optString(i, "").trim();
                                if (!mid.isEmpty()) memberIds.add(mid);
                            }
                        }
                        if (!cid.isEmpty() && svc.channels != null) {
                            svc.channels.configure(cid, memberIds, null);
                            svc.changed();
                        }
                        return new org.json.JSONObject().put("ok", true).put("id", cid).toString();
                    }
                    if ("channel.delete".equals(action)) {
                        String cid = p.optString("id", "").trim();
                        if (cid.isEmpty() || "personal".equals(cid)) {
                            return new org.json.JSONObject().put("error", "No se puede eliminar este canal.").toString();
                        }
                        synchronized (svc) {
                            org.json.JSONArray oldCh = svc.product.array("channels");
                            org.json.JSONArray nextCh = new org.json.JSONArray();
                            for (int i = 0; i < oldCh.length(); i++) {
                                org.json.JSONObject c = oldCh.optJSONObject(i);
                                if (c != null && !cid.equals(c.optString("id"))) nextCh.put(c);
                            }
                            svc.identity.state.put("channels", nextCh);
                            org.json.JSONArray oldMsgs = svc.product.array("messages");
                            org.json.JSONArray nextMsgs = new org.json.JSONArray();
                            for (int i = 0; i < oldMsgs.length(); i++) {
                                org.json.JSONObject m = oldMsgs.optJSONObject(i);
                                if (m != null && !cid.equals(m.optString("channelId"))) nextMsgs.put(m);
                            }
                            svc.identity.state.put("messages", nextMsgs);
                            svc.identity.save();
                            svc.changed();
                        }
                        return new org.json.JSONObject().put("ok", true).put("id", cid).toString();
                    }
                    if ("discovery.set".equals(action) || "discovery.area".equals(action)) {
                        if (!p.has("enabled") || !(p.opt("enabled") instanceof Boolean)) {
                            return new org.json.JSONObject().put("error", "Preferencia inválida.").toString();
                        }
                        boolean on = p.optBoolean("enabled");
                        if ("discovery.set".equals(action)) svc.setNearbyDiscoveryEnabled(on);
                        else svc.setNearbyAreaEnabled(on);
                        return new org.json.JSONObject()
                            .put("enabled", svc.identity.nearbyDiscoveryEnabled())
                            .put("nearbyArea", svc.identity.nearbyAreaEnabled()).toString();
                    }
                    if ("battery.status".equals(action) || "battery.request".equals(action)) {
                        // Settings → calls row: whether Android lets Vía run without battery restriction, and its prompt.
                        boolean unrestricted = batteryUnrestricted();
                        if ("battery.request".equals(action) && !unrestricted) runOnUiThread(WebAppActivity.this::requestBatteryExemption);
                        return new org.json.JSONObject().put("unrestricted", unrestricted).toString();
                    }
                    if ("preferences.anonymous".equals(action) || "preferences.notif-preview".equals(action)) {
                        if (!(p.opt("enabled") instanceof Boolean)) {
                            return new org.json.JSONObject().put("error", "Preferencia inválida.").toString();
                        }
                        boolean on = p.optBoolean("enabled");
                        if ("preferences.anonymous".equals(action)) {
                            // Read by RemoteChat on every first-contact message and sent to the relay at connect time,
                            // so the relay connection starts again with the new value.
                            synchronized (svc) {
                                svc.identity.state.put("allowAnonymousMessages", on);
                                svc.identity.save();
                            }
                            RemoteChat rc = svc.remoteChat;
                            if (rc != null) { rc.disconnect(); rc.next = 0; rc.tick(); }
                        } else {
                            svc.setShowNotifPreview(on);
                        }
                        svc.changed();
                        return new org.json.JSONObject()
                            .put("allowAnonymousMessages", svc.identity.state.optBoolean("allowAnonymousMessages", true))
                            .put("notifPreview", svc.showNotifPreview()).toString();
                    }
                    if ("cache.clear".equals(action)) {
                        // Settings → "Limpiar caché de vistas previas": link previews and thumbnails kept by this app.
                        int removed = PREVIEW_JSON_CACHE.size() + ANDROID_THUMB_CACHE.size();
                        PREVIEW_JSON_CACHE.clear();
                        ANDROID_THUMB_CACHE.clear();
                        for (java.io.File dir : new java.io.File[]{ ANDROID_THUMB_DIR, ANDROID_VID_HEAD_DIR }) {
                            java.io.File[] files = dir != null ? dir.listFiles() : null;
                            if (files != null) for (java.io.File f : files) if (f.isFile() && f.delete()) removed++;
                        }
                        return new org.json.JSONObject().put("removed", removed).toString();
                    }
                    if ("security.unlock".equals(action)) {
                        // The 2FA dialog: a verified code becomes a short-lived approval.
                        svc.identity.checkStepup(p.optString("code", ""));
                        return issueStepup().toString();
                    }
                    if ("security.setup".equals(action)) {
                        // Same contract as core/owner-actions.js: a new secret and its QR, confirmed by security.confirm.
                        if (svc.twoFactor()) return new org.json.JSONObject().put("error", "El autenticador ya está configurado.").toString();
                        String secret = Identity.newTotp();
                        String label = svc.identity.me.optString("name", "Vía");
                        String uri = "otpauth://totp/" + Uri.encode("Vía:" + label) + "?secret=" + secret + "&issuer=" + Uri.encode("Vía") + "&algorithm=SHA1&digits=6&period=30";
                        synchronized (WebAppActivity.class) { pendingTotp = secret; pendingTotpUntil = System.currentTimeMillis() + 5 * 60000; }
                        return new org.json.JSONObject().put("secret", secret).put("qr", qrDataUrl(uri)).toString();
                    }
                    if ("security.confirm".equals(action)) {
                        String secret;
                        synchronized (WebAppActivity.class) { secret = pendingTotpUntil >= System.currentTimeMillis() ? pendingTotp : null; }
                        if (secret == null) return new org.json.JSONObject().put("error", "La configuración venció. Empezá de nuevo.").toString();
                        svc.enroll(secret, p.optString("code", "").trim());
                        synchronized (WebAppActivity.class) { if (secret.equals(pendingTotp)) { pendingTotp = null; pendingTotpUntil = 0; } }
                        return issueStepup().toString();
                    }
                    if ("relay.environment".equals(action)) {
                        if (svc.remoteChat == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        String env = p.optString("env", "");
                        return (env.isEmpty() ? svc.remoteChat.environment() : svc.remoteChat.useEnvironment(env)).toString();
                    }
                    if (action.startsWith("account.") || "identity.recover".equals(action) || "identity.setupRecovery".equals(action)) {
                        // Account identity v2 (docs/identity.md), same actions as core/owner-actions.js.
                        if (svc.account == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        switch (action) {
                            case "account.status":
                                return svc.account.status().toString();
                            // Easy device linking (AccountLink). Approving a computer is not an action: only the
                            // approveAccountJoin bridge, after the system fingerprint sheet, reaches approveJoin.
                            case "account.link.join": {
                                if (svc.accountLink == null) break;
                                svc.rate("account-link-join", 10);
                                return svc.accountLink.requestJoin(p.optString("url", ""), Boolean.TRUE.equals(p.opt("confirm"))).toString();
                            }
                            case "account.link.status":
                                if (svc.accountLink == null) break;
                                return svc.accountLink.status().toString();
                            case "account.link.inspect":
                                if (svc.accountLink == null) break;
                                return svc.accountLink.inspectJoin(p.optString("url", "")).toString();
                            case "account.link.offer":
                            case "account.link.requests":
                            case "account.link.join-qr":
                                return new org.json.JSONObject().put("error", "Esto se hace desde la computadora: el celular escanea su pantalla.").toString();
                            case "account.device.remove":
                                // Only through removeAccountDevice (fingerprint sheet, then the authenticator if set up).
                                return new org.json.JSONObject().put("error", "Quitá equipos desde Ajustes → Mis equipos.").toString();
                            case "account.link.leave": {
                                if (svc.accountLink == null) break;
                                if (!Boolean.TRUE.equals(p.opt("confirm"))) return new org.json.JSONObject().put("error", "Confirmá que querés sacar este equipo de la cuenta.").toString();
                                return svc.accountLink.leave().toString();
                            }
                            case "account.protect":
                            case "identity.setupRecovery": {
                                svc.identity.checkTotp(p.optString("totpCode", p.optString("code", "")));
                                org.json.JSONObject summary = svc.account.protect(p.optString("phrase", ""));
                                return new org.json.JSONObject().put("success", true).put("account", summary == null ? org.json.JSONObject.NULL : summary).toString();
                            }
                            case "identity.recover":
                                if (p.optString("nick").isEmpty() || p.optString("code").isEmpty())
                                    return new org.json.JSONObject().put("error", "Ingresá tu @apodo, tu frase y un código del autenticador.").toString();
                                // fall through
                            case "account.recover": {
                                svc.rate("account-recover", 5);
                                org.json.JSONObject summary = svc.account.recover(p.optString("nick", ""), p.optString("phrase", ""), p.optString("code", ""));
                                return new org.json.JSONObject().put("success", true).put("account", summary == null ? org.json.JSONObject.NULL : summary).toString();
                            }
                            default:
                                break;
                        }
                    }
                    if ("chat.identity".equals(action)) {
                        // The @handle that lets others find this account (set from the guided onboarding).
                        String handle = p.optString("handle", "").trim().replaceAll("^@+", "").toLowerCase(java.util.Locale.ROOT);
                        if (!handle.matches("[a-z0-9._-]{2,24}"))
                            return new org.json.JSONObject().put("error", "El @apodo necesita entre 2 y 24 letras, números, punto o guion.").toString();
                        if (svc.identity.state.optBoolean("joined")) {
                            org.json.JSONObject curId = svc.identity.state.optJSONObject("chatIdentity");
                            if (curId != null && !handle.equals(curId.optString("handle")))
                                return new org.json.JSONObject().put("error", "Este celular es parte de @" + curId.optString("handle") + ": el @apodo se cambia desde el equipo con la llave.").toString();
                        }
                        synchronized (svc) {
                            org.json.JSONObject cur = svc.identity.state.optJSONObject("chatIdentity");
                            org.json.JSONObject next = cur != null ? new org.json.JSONObject(cur.toString()) : new org.json.JSONObject();
                            next.put("handle", handle);
                            String person = ViaService.clean(p.optString("person", ""), 40);
                            if (!person.isEmpty()) next.put("person", person);
                            String device = ViaService.clean(p.optString("device", ""), 60);
                            if (!device.isEmpty()) next.put("device", device);
                            svc.identity.state.put("chatIdentity", next);
                            svc.identity.save();
                            svc.changed();
                        }
                        return new org.json.JSONObject().put("ok", true).put("handle", handle).toString();
                    }
                    if ("message.send".equals(action)) {
                        String author = svc.identity.me != null ? svc.identity.me.optString("name", "Vos") : "Vos";
                        org.json.JSONObject m = svc.product.note(p.getString("channelId"), p.getString("text"), author, p.optString("room", ""));
                        return new org.json.JSONObject().put("ok", true).put("id", m != null ? m.optString("id") : "").toString();
                    }
                    if ("chat.decision.answer".equals(action)) {
                        return svc.chat.answerDecision(p.getString("id"), p.getString("optionId"), p.optString("note", "")).toString();
                    }
                    if ("approval.remote.resolve".equals(action)) {
                        return svc.resolveRemoteApproval(p.getString("originPeerId"), p.getString("id"), p.getString("decision"), p.optString("totpCode", "")).toString();
                    }
                    if ("peer.approver.set".equals(action)) {
                        synchronized (svc) {
                            org.json.JSONObject peer = svc.peer(p.getString("peerId"));
                            if (peer == null) return new org.json.JSONObject().put("error", "Equipo no vinculado.").toString();
                            peer.put("canApproveRemote", p.optBoolean("enabled", false));
                            svc.identity.save();
                            svc.changed();
                            return new org.json.JSONObject().put("ok", true).put("id", peer.optString("id")).put("canApproveRemote", peer.optBoolean("canApproveRemote")).toString();
                        }
                    }
                    if ("via.passport".equals(action)) {
                        // The QR and the shared link are a web address (core/owner-actions.js via.passport): with Vía
                        // installed it opens the contact; without it the page offers the browser or a download.
                        String invite = svc.inviteUrl();
                        if (!invite.isEmpty()) {
                            String n = invite.substring(invite.lastIndexOf("/@") + 2);
                            return new org.json.JSONObject()
                                    .put("ok", true)
                                    .put("nick", n)
                                    .put("shortHandle", "@" + n)
                                    .put("url", invite)
                                    .put("uri", invite)
                                    .put("inviteUrl", invite)
                                    .put("connectUri", invite)
                                    .put("qr", encodeQrDataUrl(invite, 360))
                                    .toString();
                        }
                    }
                    if ("call.ring.sign".equals(action) || "call.ring.verify".equals(action)) {
                        // Calls carry the caller's signed @nick (core/owner-actions.js call.ring.sign / call.ring.verify).
                        if (svc.account == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        if ("call.ring.sign".equals(action))
                            return svc.account.signRing(p.optString("callId", ""), p.optString("calleeNick", ""), p.optBoolean("withVideo", false)).toString();
                        return svc.account.verifyRing(p.optJSONObject("auth"), p.optString("callId", ""), p.optBoolean("withVideo", false)).toString();
                    }
                    if ("person.add".equals(action)) {
                        // Someone by @nick (invite link): their devices come from the directory's verified map only.
                        if (svc.account == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        try {
                            return svc.account.personAdd(p.optString("nick", p.optString("handle", ""))).toString();
                        } catch (java.io.IOException e) {
                            return new org.json.JSONObject().put("error", e.getMessage()).put("status", 404).toString();
                        }
                    }
                    if ("pair.invite".equals(action) || "via.passport".equals(action)) {
                        String host = p.optString("host", "");
                        if (host.isEmpty()) host = Product.localAddress();
                        if (host == null || host.isEmpty()) {
                            return new org.json.JSONObject().put("error", "Conectate al Wi-Fi local primero.").toString();
                        }
                        String url = svc.pairInvitation(host, p.optString("totpCode", ""));
                        String qrDataUrl = encodeQrDataUrl(url, 360);
                        return new org.json.JSONObject()
                                .put("ok", true)
                                .put("url", url)
                                .put("connectUri", url)
                                .put("uri", url)
                                .put("qr", qrDataUrl)
                                .toString();
                    }
                    if ("pair.start".equals(action)) {
                        String rawUrl = p.optString("url", p.optString("uri", "")).trim();
                        String host = p.optString("host", "").trim();
                        int port = p.optInt("port", svc.identity != null ? svc.identity.me.optInt("port", 47437) : 47437);
                        android.net.Uri inviteUri = null;
                        if (!rawUrl.isEmpty() && (rawUrl.startsWith("via://pair") || rawUrl.startsWith("via://link"))) {
                            inviteUri = android.net.Uri.parse(rawUrl);
                            String qHost = inviteUri.getQueryParameter("host");
                            if (qHost != null && !qHost.isEmpty()) host = qHost;
                            String portStr = inviteUri.getQueryParameter("port");
                            if (portStr != null && !portStr.isEmpty()) port = Integer.parseInt(portStr);
                        }
                        if (host == null || host.isEmpty()) {
                            return new org.json.JSONObject().put("error", "Falta dirección IPv4 o enlace via://pair.").toString();
                        }
                        svc.startPair(host, port, p.optString("totpCode", ""), inviteUri);
                        return new org.json.JSONObject().put("ok", true).toString();
                    }
                    if ("pair.accept".equals(action) || "pair.confirm".equals(action)) {
                        svc.confirmPair(p.getString("id"), p.optString("totpCode", ""));
                        return new org.json.JSONObject().put("ok", true).toString();
                    }
                    if ("pair.reject".equals(action)) {
                        svc.rejectPair(p.getString("id"));
                        return new org.json.JSONObject().put("ok", true).toString();
                    }
                    if ("auth.approve-web".equals(action)) {
                        String rawUrl = p.optString("url", p.optString("uri", "")).trim();
                        if (rawUrl.isEmpty()) {
                            return new org.json.JSONObject().put("error", "Falta el enlace QR de Vía Web.").toString();
                        }
                        if (svc.account == null) return new org.json.JSONObject().put("error", "Servicio local iniciando, reintentá en un segundo.").toString();
                        android.net.Uri u = android.net.Uri.parse(rawUrl);
                        String webPub = u.getQueryParameter("wpub");
                        if (webPub == null || webPub.isEmpty()) webPub = u.getQueryParameter("webPub");
                        String webName = u.getQueryParameter("wname");
                        if (webName == null || webName.isEmpty()) webName = u.getQueryParameter("webName");
                        if (webName == null || webName.isEmpty()) webName = "Vía Web";
                        // Signs the browser into the account map and sends only the minimal approval (docs/sync.md §5).
                        // Linking a browser needs the person's confirmation (LINK_CONFIRM) and then the second factor (review C3).
                        boolean confirmLink = p.optBoolean("confirmLink", false);
                        boolean has2fa = svc.twoFactor() || svc.identity.systemApprovalEnabled();
                        if (confirmLink && has2fa && !stepupValid(p.optString("_approval", ""))) {
                            try { svc.identity.checkStepup(p.optString("totpCode", "")); }
                            catch (Exception e) { return new org.json.JSONObject().put("error", e.getMessage()).put("code", "FRESH_VERIFICATION").put("status", 403).toString(); }
                        }
                        try {
                            return svc.account.approveWebLogin(u.getQueryParameter("id"), u.getQueryParameter("code"), u.getQueryParameter("host"), webPub, webName, confirmLink).toString();
                        } catch (Account.LinkConfirm lc) {
                            return new org.json.JSONObject().put("error", lc.getMessage()).put("code", "LINK_CONFIRM").put("status", 409).put("details", lc.details).toString();
                        }
                    }
                    return new org.json.JSONObject().put("error", "Acción no soportada en Android: " + action).toString();
                } catch (Throwable e) {
                    try {
                        return new org.json.JSONObject().put("error", e.getMessage() != null ? e.getMessage() : "Error en acción local").toString();
                    } catch (Throwable ignored) {
                        return "{\"error\":\"Error\"}";
                    }
                }
            }

            @JavascriptInterface
            public void requestLinkPreviewAsync(String bt, String reqId, String rawUrl, boolean cover) {
                if (!bridgeOk(bt, "requestLinkPreviewAsync")) return;
                if (reqId == null || rawUrl == null || rawUrl.isEmpty()) return;
                String cacheKey = (cover ? "1:" : "0:") + rawUrl;
                String cached = PREVIEW_JSON_CACHE.get(cacheKey);
                if (cached != null) {
                    deliverPreviewResult(reqId, cached);
                    return;
                }
                PREVIEW_EXEC.execute(() -> {
                    String json = buildLinkPreviewJson(rawUrl, cover);
                    if (json != null && !json.isEmpty()) {
                        PREVIEW_JSON_CACHE.put(cacheKey, json);
                    }
                    deliverPreviewResult(reqId, json != null ? json : "");
                });
            }

            @JavascriptInterface
            public String getMediaProxyOrigin(String bt) {
                if (!bridgeOk(bt, "getMediaProxyOrigin")) return "";
                ensureLocalMediaProxy();
                return MEDIA_PROXY_PORT > 0 ? ("http://127.0.0.1:" + MEDIA_PROXY_PORT) : "";
            }

            @JavascriptInterface
            public String getLinkPreviewJson(String bt, String rawUrl, boolean cover) {
                if (!bridgeOk(bt, "getLinkPreviewJson")) return "";
                // Non-blocking fast path: only return cached result synchronously; use requestLinkPreviewAsync for network fetch
                if (rawUrl == null || rawUrl.isEmpty()) return "";
                String cached = PREVIEW_JSON_CACHE.get((cover ? "1:" : "0:") + rawUrl);
                return cached != null ? cached : "";
            }
        };
        webView.addJavascriptInterface(coreBridge, CORE_BRIDGE_RAW);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            runtimePermsLauncher.launch(new String[]{ Manifest.permission.POST_NOTIFICATIONS });
        }
        // Defer background service startup slightly so WebView gets first-frame CPU priority. CallService starts from
        // onStart (startCallListener), on every foregrounding.
        mainHandler.postDelayed(() -> {
            try {
                ContextCompat.startForegroundService(this, new Intent(this, ViaService.class));
            } catch (Throwable ignored) {}
        }, 220L);
        captureIncomingIntent(getIntent());
        addOnPictureInPictureModeChangedListener(info -> {
            boolean pip = info.isInPictureInPictureMode();
            if (webView != null) webView.evaluateJavascript("window.__viaAndroidPip && window.__viaAndroidPip(" + pip + ");", null);
        });

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        try {
            android.webkit.CookieManager.getInstance().setAcceptCookie(true);
            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        } catch (Throwable ignored) {}
        webView.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    String path = uri.getPath();
                    // Nothing under /api/ is ever a page: refused as a top-level navigation (see the bridge lock-down note).
                    if (path != null && path.startsWith("/api/") && request.isForMainFrame()) return proxyRefused(403, "Forbidden");
                    if ("/api/thumb-cache".equals(path)) {
                        String targetUrl = uri.getQueryParameter("url");
                        if (targetUrl != null && targetUrl.startsWith("https://")) {
                            String key = "url_" + sha256Hex(targetUrl) + ".img";
                            byte[] imgBytes = ANDROID_THUMB_CACHE.get(key);
                            if ((imgBytes == null || imgBytes.length == 0) && ANDROID_THUMB_DIR != null) {
                                java.io.File f = new java.io.File(ANDROID_THUMB_DIR, key);
                                if (f.isFile() && f.length() > 64 && f.length() < 6 * 1024 * 1024) {
                                    try {
                                        imgBytes = java.nio.file.Files.readAllBytes(f.toPath());
                                        if (imgBytes.length > 0) ANDROID_THUMB_CACHE.put(key, imgBytes);
                                    } catch (Throwable ignored) {}
                                }
                            }
                            String ct = "image/jpeg";
                            if (imgBytes == null || imgBytes.length == 0) {
                                try {
                                    okhttp3.Request req = new okhttp3.Request.Builder()
                                            .url(targetUrl)
                                            .header("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                                            .header("Accept", "image/avif,image/webp,image/apng,image/*,*/*;q=0.8")
                                            .build();
                                    try (okhttp3.Response resp = MEDIA_PROXY_HTTP.newCall(req).execute()) {
                                        if (resp.isSuccessful() && resp.body() != null) {
                                            String rct = resp.header("Content-Type", "image/jpeg");
                                            if (rct != null && rct.contains(";")) rct = rct.substring(0, rct.indexOf(';')).trim();
                                            if (rct != null) rct = rct.toLowerCase(java.util.Locale.ROOT);
                                            if (rct != null && rct.startsWith("image/")) ct = rct;
                                            byte[] fetched = resp.body().bytes();
                                            if (fetched.length > 64 && fetched.length < 6 * 1024 * 1024) {
                                                imgBytes = fetched;
                                                ANDROID_THUMB_CACHE.put(key, imgBytes);
                                                if (ANDROID_THUMB_DIR != null) {
                                                    try (java.io.FileOutputStream fos = new java.io.FileOutputStream(new java.io.File(ANDROID_THUMB_DIR, key))) {
                                                        fos.write(imgBytes);
                                                    } catch (Throwable ignored) {}
                                                }
                                            }
                                        }
                                    }
                                } catch (Throwable ignored) {}
                            }
                            if (imgBytes != null && imgBytes.length > 0) {
                                if (imgBytes.length >= 4 && imgBytes[0] == (byte) 0x89 && imgBytes[1] == 0x50) ct = "image/png";
                                else if (imgBytes.length >= 12 && imgBytes[0] == 'R' && imgBytes[1] == 'I' && imgBytes[8] == 'W' && imgBytes[9] == 'E') ct = "image/webp";
                                if (!proxyMediaTypeOk(ct)) return proxyRefused(415, "Unsupported Media Type");
                                java.util.Map<String, String> h = new java.util.HashMap<>();
                                h.put("X-Content-Type-Options", "nosniff");
                                h.put("Content-Security-Policy", "sandbox");
                                h.put("Cache-Control", "public, max-age=604800, immutable");
                                h.put("Access-Control-Allow-Origin", "*");
                                h.put("Content-Length", String.valueOf(imgBytes.length));
                                return new WebResourceResponse(ct, null, 200, "OK", h, new java.io.ByteArrayInputStream(imgBytes));
                            }
                        }
                        return proxyRefused(404, "Not Found");
                    }
                    if (path != null && path.startsWith("/api/android-thumb/")) {
                        String key = path.substring("/api/android-thumb/".length()).replaceAll("[^a-zA-Z0-9._-]", "");
                        byte[] imgBytes = ANDROID_THUMB_CACHE.get(key);
                        if ((imgBytes == null || imgBytes.length == 0) && ANDROID_THUMB_DIR != null && !key.isEmpty()) {
                            java.io.File f = new java.io.File(ANDROID_THUMB_DIR, key);
                            if (f.isFile() && f.length() > 0 && f.length() < 4 * 1024 * 1024) {
                                try (java.io.FileInputStream fis = new java.io.FileInputStream(f);
                                     java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream()) {
                                    byte[] buf = new byte[8192];
                                    int n;
                                    while ((n = fis.read(buf)) > 0) bos.write(buf, 0, n);
                                    imgBytes = bos.toByteArray();
                                    if (imgBytes.length > 0) ANDROID_THUMB_CACHE.put(key, imgBytes);
                                } catch (Throwable ignored) {}
                            }
                        }
                        if (imgBytes != null && imgBytes.length > 0) {
                            java.util.Map<String, String> h = new java.util.HashMap<>();
                            h.put("Cache-Control", "public, max-age=86400");
                            h.put("Access-Control-Allow-Origin", "*");
                            h.put("Content-Length", String.valueOf(imgBytes.length));
                            return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new java.io.ByteArrayInputStream(imgBytes));
                        }
                        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new java.io.ByteArrayInputStream(new byte[0]));
                    }
                    if ("/api/media-proxy".equals(path)) {
                        String targetUrl = uri.getQueryParameter("url");
                        String refUrl = uri.getQueryParameter("ref");
                        if (targetUrl != null && targetUrl.startsWith("https://")) {
                            try {
                                java.net.HttpURLConnection conn = (java.net.HttpURLConnection) new java.net.URL(targetUrl).openConnection();
                                conn.setInstanceFollowRedirects(true);
                                conn.setConnectTimeout(8000);
                                conn.setReadTimeout(15000);
                                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36");
                                conn.setRequestProperty("Accept", "*/*");
                                if (refUrl != null && refUrl.startsWith("https://")) {
                                    conn.setRequestProperty("Referer", refUrl);
                                    try {
                                        java.net.URL ru = new java.net.URL(refUrl);
                                        conn.setRequestProperty("Origin", ru.getProtocol() + "://" + ru.getHost());
                                    } catch (Throwable ignored) {}
                                }
                                String range = null;
                                if (request.getRequestHeaders() != null) {
                                    range = request.getRequestHeaders().get("Range");
                                    if (range == null) range = request.getRequestHeaders().get("range");
                                }
                                if (range != null && !range.isEmpty()) conn.setRequestProperty("Range", range);
                                int code = conn.getResponseCode();
                                String ct = conn.getContentType();
                                if (ct == null || ct.isEmpty() || "application/octet-stream".equalsIgnoreCase(ct)) {
                                    String lowUrl = targetUrl.toLowerCase(java.util.Locale.ROOT);
                                    if (lowUrl.contains(".vtt")) ct = "text/vtt";
                                    else if (lowUrl.contains(".webm")) ct = "video/webm";
                                    else ct = "video/mp4";
                                }
                                int semi = ct.indexOf(';');
                                if (semi > 0) ct = ct.substring(0, semi).trim();
                                ct = ct.toLowerCase(java.util.Locale.ROOT);
                                if (!proxyMediaTypeOk(ct)) {
                                    try { conn.disconnect(); } catch (Throwable ignored) {}
                                    return proxyRefused(415, "Unsupported Media Type");
                                }
                                java.util.Map<String, String> respHeaders = new java.util.HashMap<>();
                                respHeaders.put("X-Content-Type-Options", "nosniff");
                                respHeaders.put("Content-Security-Policy", "sandbox");
                                respHeaders.put("Access-Control-Allow-Origin", "*");
                                respHeaders.put("Accept-Ranges", "bytes");
                                String cr = conn.getHeaderField("Content-Range");
                                if (cr != null && !cr.isEmpty()) respHeaders.put("Content-Range", cr);
                                InputStream body = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                                if (body == null) body = new java.io.ByteArrayInputStream(new byte[0]);
                                String reason = code == 206 ? "Partial Content" : (code >= 400 ? "Error" : "OK");
                                String enc = ct.startsWith("text/") ? "UTF-8" : null;
                                // Binary media streams MUST pass null encoding and omit Content-Length (WebView synthesizes it from stream)
                                return new WebResourceResponse(ct, enc, code, reason, respHeaders, body);
                            } catch (Throwable ignored) {}
                        }
                    }
                    if (path == null || path.isEmpty() || "/".equals(path) || "/v2".equals(path) || "/v2/".equals(path)) {
                        path = "/v2/index.html";
                    }
                    String assetPath = path.startsWith("/") ? path.substring(1) : path;
                    try {
                        InputStream is = getAssets().open(assetPath);
                        java.util.Map<String, String> headers = new java.util.HashMap<>();
                        if ("v2/index.html".equals(assetPath)) {
                            headers.put("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
                            headers.put("Pragma", "no-cache");
                            byte[] raw = is.readAllBytes();
                            is.close();
                            String ver = getAssetVersionTag();
                            String html = new String(raw, java.nio.charset.StandardCharsets.UTF_8)
                                .replace("href=\"/tokens.css\"", "href=\"/tokens.css?v=" + ver + "\"")
                                .replace("href=\"/v2/v2.css\"", "href=\"/v2/v2.css?v=" + ver + "\"")
                                .replace("src=\"/v2/stickers.js\"", "src=\"/v2/stickers.js?v=" + ver + "\"")
                                .replace("src=\"/v2/modules/core-api.js\"", "src=\"/v2/modules/core-api.js?v=" + ver + "\"")
                                .replace("src=\"/v2/modules/agents-ui.js\"", "src=\"/v2/modules/agents-ui.js?v=" + ver + "\"")
                                .replace("src=\"/v2/v2.js\"", "src=\"/v2/v2.js?v=" + ver + "\"");
                            int headAt = isAppUrl(uri.toString()) ? html.indexOf("<head>") : -2;
                            if (headAt >= 0) html = html.substring(0, headAt + 6) + bridgeShimHtml() + html.substring(headAt + 6);
                            else if (headAt == -1) html = bridgeShimHtml() + html;
                            return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers,
                                new java.io.ByteArrayInputStream(html.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                        }
                        if (Network.CANARY && "v2/v2.js".equals(assetPath)) {
                            // Vía Pruebas: the screen's own relay uses (call signalling, web share) go to the staging
                            // relay with the staging key, never to the real one (docs/test-network.md).
                            byte[] raw = is.readAllBytes();
                            is.close();
                            String key = Network.keyNow(WebAppActivity.this);
                            if (key.isEmpty()) { try { key = Network.key(WebAppActivity.this, false); } catch (Exception e) { key = ""; } }
                            String prodHost = Network.PROD_RELAY.replace("https://", "");
                            String js = new String(raw, java.nio.charset.StandardCharsets.UTF_8)
                                .replace("wss://" + prodHost + "/", Network.STAGING_RELAY.replace("https://", "wss://") + "/")
                                .replace(Network.PROD_RELAY, Network.STAGING_RELAY)
                                .replace("'" + Network.PROD_KEY + "'", "'" + key + "'");
                            if (js.contains(prodHost) || js.contains(Network.PROD_KEY)) {
                                js = "console.error('Vía Pruebas: v2.js still names the real relay');";
                            }
                            headers.put("Cache-Control", "no-store");
                            return new WebResourceResponse("application/javascript", "UTF-8", 200, "OK", headers,
                                new java.io.ByteArrayInputStream(js.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                        }
                        // Versioned assets (?v=<apkLastUpdate>) can be cached immutably so Chromium reuses V8 bytecode cache!
                        headers.put("Cache-Control", "public, max-age=31536000, immutable");
                        return new WebResourceResponse(mimeType(assetPath), "UTF-8", 200, "OK", headers, is);
                    } catch (Exception ignored) {
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                // Only ever the main frame: the bridge answers while the top document is the app's own.
                mainFrameIsApp = isAppUrl(url);
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                mainHandler.postDelayed(WebAppActivity.this::dismissSplashWithZoomOut, 260L);
                if (pendingIncomingCaller != null) {
                    String c = pendingIncomingCaller;
                    boolean v = pendingIncomingVideo;
                    String id = pendingIncomingCallId;
                    String auth = pendingIncomingAuth;
                    String acceptId = pendingAcceptCallId;
                    pendingIncomingCaller = null;
                    pendingIncomingAuth = null;
                    pendingAcceptCallId = null;
                    dispatchIncomingToWebView(c, v, id, auth);
                    if (acceptId != null && acceptId.equals(id)) acceptWhenReady(id);
                }
                if (pendingDeepLink != null) {
                    String dl = pendingDeepLink;
                    pendingDeepLink = null;
                    dispatchDeepLinkToWebView(dl);
                }
                if (pendingShareJson != null) {
                    String sh = pendingShareJson;
                    pendingShareJson = null;
                    dispatchShareToWebView(sh);
                }
                if (pendingNavScreen != null) {
                    String screen = pendingNavScreen, peer = pendingNavPeer;
                    pendingNavScreen = null;
                    pendingNavPeer = null;
                    dispatchNavToWebView(screen, peer);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && isAppUrl(uri.toString())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(android.view.View view, CustomViewCallback callback) {
                if (customVideoView != null) {
                    if (callback != null) callback.onCustomViewHidden();
                    return;
                }
                customVideoView = view;
                customVideoCallback = callback;
                rootContainer.addView(view, new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT));
                webView.setVisibility(android.view.View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customVideoView == null) return;
                rootContainer.removeView(customVideoView);
                customVideoView = null;
                if (customVideoCallback != null) {
                    customVideoCallback.onCustomViewHidden();
                    customVideoCallback = null;
                }
                webView.setVisibility(android.view.View.VISIBLE);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    List<String> needed = new ArrayList<>();
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                                && ContextCompat.checkSelfPermission(WebAppActivity.this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(Manifest.permission.CAMERA);
                        }
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                                && ContextCompat.checkSelfPermission(WebAppActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(Manifest.permission.RECORD_AUDIO);
                        }
                    }
                    if (needed.isEmpty()) {
                        request.grant(request.getResources());
                    } else {
                        pendingWebPermission = request;
                        runtimePermsLauncher.launch(needed.toArray(new String[0]));
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams params) {
                if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = filePathCallback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] accepts = params != null ? params.getAcceptTypes() : null;
                String mime = "*/*";
                if (accepts != null && accepts.length == 1 && accepts[0] != null && !accepts[0].trim().isEmpty()) {
                    mime = accepts[0].trim();
                }
                intent.setType(mime);
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    filePickerLauncher.launch(intent);
                    return true;
                } catch (Exception e) {
                    try {
                        Intent fallback = params.createIntent();
                        fallback.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        filePickerLauncher.launch(fallback);
                        return true;
                    } catch (Exception e2) {
                        pendingFileCallback = null;
                        return false;
                    }
                }
            }
        });

        // Back walks the screen one step (v2.js __viaAndroidBack). From the main screen the app only goes to the
        // background, as on the launcher: it is never closed, so the icon brings it back warm.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null || !pageLoaded) { moveTaskToBack(true); return; }
                webView.evaluateJavascript("(window.__viaAndroidBack ? window.__viaAndroidBack() : 'exit')", val -> {
                    if ("\"pip\"".equals(val) && pipSupported() && pipWanted()) {
                        try { enterPictureInPictureMode(pipParams(true)); return; } catch (Throwable ignored) {}
                        moveTaskToBack(true);
                    } else if ("\"exit\"".equals(val) || "\"pip\"".equals(val) || val == null || "null".equals(val)) {
                        moveTaskToBack(true);
                    }
                });
            }
        });

        String assetVer = getAssetVersionTag();
        android.content.SharedPreferences cachePrefs = getSharedPreferences("via_webview_cache", MODE_PRIVATE);
        if (!assetVer.equals(cachePrefs.getString("last_ver", ""))) {
            webView.clearCache(true);
            cachePrefs.edit().putString("last_ver", assetVer).apply();
        }
        webView.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
        webView.loadUrl("https://" + APP_HOST + "/v2/?v=" + assetVer);
        captureIncomingShareIntent(getIntent());
    }

    private void captureIncomingShareIntent(Intent intent) {
        if (intent == null) return;
        String act = intent.getAction();
        if (!Intent.ACTION_SEND.equals(act) && !Intent.ACTION_SEND_MULTIPLE.equals(act)) return;
        final String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        final String sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        final java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
        if (Intent.ACTION_SEND.equals(act)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else {
            java.util.ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        }
        if ((sharedText == null || sharedText.trim().isEmpty()) && uris.isEmpty()) return;
        new Thread(() -> {
            try {
                org.json.JSONObject payload = new org.json.JSONObject();
                String txt = sharedText != null ? sharedText.trim() : "";
                if (txt.isEmpty() && sharedSubject != null) txt = sharedSubject.trim();
                payload.put("text", txt);
                org.json.JSONArray filesArr = new org.json.JSONArray();
                for (int i = 0; i < Math.min(uris.size(), 6); i++) {
                    Uri u = uris.get(i);
                    try (InputStream in = getContentResolver().openInputStream(u)) {
                        if (in == null) continue;
                        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[16384];
                        int n;
                        int total = 0;
                        while ((n = in.read(buf)) > 0 && total < 6 * 1024 * 1024) {
                            bos.write(buf, 0, n);
                            total += n;
                        }
                        if (total <= 0) continue;
                        String mime = getContentResolver().getType(u);
                        if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
                        String name = "archivo";
                        try (android.database.Cursor c = getContentResolver().query(u, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
                        } catch (Throwable ignored) {}
                        String b64 = android.util.Base64.encodeToString(bos.toByteArray(), android.util.Base64.NO_WRAP);
                        org.json.JSONObject fObj = new org.json.JSONObject();
                        fObj.put("name", name);
                        fObj.put("mime", mime);
                        fObj.put("dataUrl", "data:" + mime + ";base64," + b64);
                        fObj.put("isImage", mime.startsWith("image/"));
                        fObj.put("isVideo", mime.startsWith("video/"));
                        filesArr.put(fObj);
                    } catch (Throwable ignored) {}
                }
                payload.put("files", filesArr);
                String jsonStr = payload.toString();
                runOnUiThread(() -> {
                    if (pageLoaded && webView != null) {
                        dispatchShareToWebView(jsonStr);
                    } else {
                        pendingShareJson = jsonStr;
                    }
                });
            } catch (Throwable ignored) {}
        }, "via-share-read").start();
    }

    private void dispatchShareToWebView(String jsonStr) {
        if (webView == null || jsonStr == null) return;
        if (!mainFrameIsApp) { pendingShareJson = jsonStr; return; }
        String jsArg = org.json.JSONObject.quote(jsonStr);
        webView.evaluateJavascript("window.__viaIncomingShare && window.__viaIncomingShare(JSON.parse(" + jsArg + "));", null);
    }

    private void dismissSplashWithZoomOut() {
        if (splashDismissed || splashOverlay == null) return;
        splashDismissed = true;
        try {
            if (splashPulse != null) {
                splashPulse.cancel();
                splashPulse = null;
            }
            android.view.animation.AccelerateInterpolator stage1Curve = new android.view.animation.AccelerateInterpolator(1.5f);
            android.view.animation.PathInterpolator stage2Curve = new android.view.animation.PathInterpolator(0.20f, 1f, 0.35f, 1f);
            FrameLayout ov = splashOverlay;
            splashOverlay = null;
            if (splashLogo != null) {
                int screenW = rootContainer != null && rootContainer.getWidth() > 0
                        ? rootContainer.getWidth()
                        : getResources().getDisplayMetrics().widthPixels;
                int logoW = splashLogo.getWidth() > 0 ? splashLogo.getWidth() : (int) (124 * getResources().getDisplayMetrics().density);
                float scaleAt80 = Math.max(2.2f, Math.min(4.2f, (screenW * 0.80f) / Math.max(1f, (float) logoW)));
                float finalScale = scaleAt80 * 5.8f;
                // Stage 1: solid zoom from loading size up to 80% of screen width (100% opaque)
                splashLogo.setAlpha(1f);
                ov.setAlpha(1f);
                splashLogo.animate()
                        .scaleX(scaleAt80)
                        .scaleY(scaleAt80)
                        .rotation(0f)
                        .setDuration(175)
                        .setInterpolator(stage1Curve)
                        .withEndAction(() -> {
                            // Stage 2: from 80% width, continue zooming off-screen while fading to transparent
                            if (webView != null) {
                                webView.setScaleX(0.96f);
                                webView.setScaleY(0.96f);
                                webView.animate().scaleX(1f).scaleY(1f).setDuration(245).setInterpolator(stage2Curve).start();
                            }
                            splashLogo.animate()
                                    .scaleX(finalScale)
                                    .scaleY(finalScale)
                                    .alpha(0f)
                                    .setDuration(255)
                                    .setInterpolator(stage2Curve)
                                    .start();
                            ov.animate()
                                    .alpha(0f)
                                    .setDuration(245)
                                    .setInterpolator(stage2Curve)
                                    .withEndAction(() -> {
                                        if (rootContainer != null) rootContainer.removeView(ov);
                                    })
                                    .start();
                        })
                        .start();
            } else {
                ov.animate().alpha(0f).setDuration(240).withEndAction(() -> {
                    if (rootContainer != null) rootContainer.removeView(ov);
                }).start();
            }
        } catch (Throwable ignored) {
            if (rootContainer != null && splashOverlay != null) {
                rootContainer.removeView(splashOverlay);
                splashOverlay = null;
            }
        }
    }

    private String getAssetVersionTag() {
        try {
            android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return (pi.versionName != null ? pi.versionName : "1") + "-" + pi.lastUpdateTime;
        } catch (Throwable ignored) {
            return String.valueOf(System.currentTimeMillis());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIncomingShareIntent(intent);
        // Call controls only from CallService's own PendingIntents (see CallService.callIntent).
        boolean ownCall = CallService.isOwnCallIntent(intent);
        if (intent != null && !ownCall) stripCallExtras(intent);
        if (ownCall && intent.getBooleanExtra("action_decline_call", false)) {
            intent.removeExtra("action_decline_call");
            pendingAcceptCallId = null;
            CallService.logCallEnd("local-decline", intent.getStringExtra("incoming_call_id"));
            CallService.stopNativeRingtone(this);
            if (webView != null) {
                webView.evaluateJavascript("document.querySelector('[data-v2-call=\"reject-incoming\"]')?.click();", null);
            }
            return;
        }
        if (ownCall && intent.getBooleanExtra("action_accept_call", false)) {
            intent.removeExtra("action_accept_call");
            String c = intent.getStringExtra("incoming_caller");
            boolean v = intent.getBooleanExtra("incoming_video", false);
            String id = intent.getStringExtra("incoming_call_id");
            // Answered: the ring and its 50 s timeout stop, and the caller's next pulses of this call do not ring.
            CallService.markAnswered(this, id);
            String auth = intent.getStringExtra("incoming_auth");
            if (c != null && webView != null && pageLoaded) {
                dispatchIncomingToWebView(c, v, id, auth);
                acceptWhenReady(id);
            } else if (c != null && id != null && !id.isEmpty()) {
                // The page is still loading: answer this call once it is ready (onPageFinished).
                pendingIncomingCaller = c;
                pendingIncomingVideo = v;
                pendingIncomingCallId = id;
                pendingIncomingAuth = auth;
                pendingAcceptCallId = id;
            }
            return;
        }
        if (ownCall && intent.getBooleanExtra("action_hangup_call", false)) {
            intent.removeExtra("action_hangup_call");
            CallService.logCallEnd("local-hangup", CallService.liveCallId());
            CallService.setActiveCallNotification(this, false, "", false);
            if (webView != null) {
                webView.evaluateJavascript(nativeHangupJs("", "local-hangup"), null);
            }
            return;
        }
        if (ownCall && intent.getBooleanExtra("restore_active_call", false)) {
            intent.removeExtra("restore_active_call");
            if (webView != null) {
                webView.evaluateJavascript("window.__viaNativeRestore && window.__viaNativeRestore();", null);
            }
            return;
        }
        captureIncomingIntent(intent);
        if (pageLoaded && pendingIncomingCaller != null) {
            String c = pendingIncomingCaller;
            boolean v = pendingIncomingVideo;
            String id = pendingIncomingCallId;
            String auth = pendingIncomingAuth;
            pendingIncomingCaller = null;
            pendingIncomingAuth = null;
            dispatchIncomingToWebView(c, v, id, auth);
        }
        if (pageLoaded && pendingDeepLink != null) {
            String dl = pendingDeepLink;
            pendingDeepLink = null;
            dispatchDeepLinkToWebView(dl);
        }
        if (pageLoaded && pendingNavScreen != null) {
            String screen = pendingNavScreen, peer = pendingNavPeer;
            pendingNavScreen = null;
            pendingNavPeer = null;
            dispatchNavToWebView(screen, peer);
        }
    }

    private static final String[] CALL_EXTRAS = {
        "incoming_call", "incoming_caller", "incoming_video", "incoming_call_id", "incoming_auth",
        "action_accept_call", "action_decline_call", "action_hangup_call", "restore_active_call",
    };

    private static void stripCallExtras(Intent intent) {
        for (String k : CALL_EXTRAS) intent.removeExtra(k);
    }

    /**
     * Starts (or heals) the call listener and keeps CallKickJob scheduled. Idempotent: a running CallService only gets
     * onStartCommand, which reconnects its socket if it dropped. Deferred so the WebView gets first-frame CPU priority.
     */
    private final Runnable startCallListener = () -> {
        try {
            ContextCompat.startForegroundService(this, new Intent(this, CallService.class));
        } catch (Throwable ignored) {}
        CallKickJob.schedule(this);
    };

    @Override
    protected void onStart() {
        super.onStart();
        mainHandler.removeCallbacks(startCallListener);
        mainHandler.postDelayed(startCallListener, 220L);
        // After the splash and the notification permission: Android's battery prompt, until Vía may run unrestricted.
        mainHandler.removeCallbacks(askBatteryExemption);
        mainHandler.postDelayed(askBatteryExemption, 2500L);
    }

    // Android stops the call listener while the app is closed, and refuses to start it again from the background, unless
    // Vía may run without battery restriction. Until it may, every time Vía comes to the foreground it opens Android's
    // own prompt, and the screen keeps a banner that cannot be dismissed (renderer/v2: syncBatteryBanner).
    private static final long BATTERY_PROMPT_COOLDOWN_MS = 30_000L;
    private long lastBatteryPromptMs = 0L;
    private final Runnable askBatteryExemption = this::maybeAskBatteryExemption;

    boolean batteryUnrestricted() {
        try {
            android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
            return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        } catch (Throwable t) {
            return false;
        }
    }

    /** On every foregrounding while restricted, once the account has a call room, not over a call or the lock screen. */
    private void maybeAskBatteryExemption() {
        if (isFinishing() || isDestroyed() || batteryUnrestricted()) return;
        if (CallService.loadPersistedRoom(this).isEmpty()) return;
        if (CallService.isOwnCallIntent(getIntent()) || CallService.callInfo().active) return;
        android.app.KeyguardManager km = getSystemService(android.app.KeyguardManager.class);
        if (km != null && km.isKeyguardLocked()) return;
        // Android's prompt is a dialog over Vía: coming back from it must not reopen it at once.
        long now = android.os.SystemClock.elapsedRealtime();
        if (lastBatteryPromptMs != 0L && now - lastBatteryPromptMs < BATTERY_PROMPT_COOLDOWN_MS) return;
        lastBatteryPromptMs = now;
        requestBatteryExemption();
    }

    /** Android's own "run without battery restriction" prompt for Vía; the app's settings page where it is missing. */
    void requestBatteryExemption() {
        try {
            startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Throwable t) {
            try {
                startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Throwable ignored) {}
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        CallService.activityInForeground = true;
        ViaService s = ViaService.instance;
        if (s != null) s.setUiActive(true);
        // Back from Android's battery prompt or the app's settings: the screen's banner reads the state again.
        if (webView != null) {
            try { webView.evaluateJavascript("window.syncBatteryBanner && window.syncBatteryBanner()", null); } catch (Throwable ignored) {}
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CallService.activityInForeground = false;
        ViaService s = ViaService.instance;
        if (s != null) s.setUiActive(false);
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(callWatch);
        if (activeInstance == this) activeInstance = null;
        CallService.activityInForeground = false;
        super.onDestroy();
    }

    // The screen verifies the ring before its incoming bar shows (up to 1.5 s, or a re-ring later): it answers this
    // call as soon as the bar is up (v2.js window.__viaAcceptWhenReady, with its own timeout).
    private void acceptWhenReady(String id) {
        if (webView == null) return;
        webView.evaluateJavascript("window.__viaAcceptWhenReady && window.__viaAcceptWhenReady("
                + org.json.JSONObject.quote(id == null ? "" : id) + ");", null);
    }

    private void captureIncomingIntent(Intent intent) {
        if (intent == null) return;
        String dataStr = intent.getDataString();
        if (dataStr != null && (dataStr.startsWith("via://") || InviteLink.isWebInvite(dataStr))) {
            pendingDeepLink = dataStr;
        }
        // A notification tap (ViaService, Updates) names the screen to open; MainActivity already checked both values.
        String screen = intent.getStringExtra("screen");
        if (screen != null && MainActivity.SCREENS.contains(screen)) {
            String peer = intent.getStringExtra("chatPeerId");
            pendingNavScreen = screen;
            pendingNavPeer = peer != null && peer.length() <= 160 ? peer : "";
            intent.removeExtra("screen");
            intent.removeExtra("chatPeerId");
        }
        if (!CallService.isOwnCallIntent(intent)) { stripCallExtras(intent); return; }
        String caller = intent.getStringExtra("incoming_caller");
        if (caller != null && !caller.isEmpty()) {
            pendingIncomingCaller = caller;
            pendingIncomingVideo = intent.getBooleanExtra("incoming_video", false);
            pendingIncomingCallId = intent.getStringExtra("incoming_call_id");
            pendingIncomingAuth = intent.getStringExtra("incoming_auth");
            intent.removeExtra("incoming_caller");
            intent.removeExtra("incoming_auth");
            // Opened by the notification's "Contestar" (cold start): the ring stops now, the answer waits for the page.
            if (intent.getBooleanExtra("action_accept_call", false)) {
                intent.removeExtra("action_accept_call");
                if (pendingIncomingCallId != null && !pendingIncomingCallId.isEmpty()) pendingAcceptCallId = pendingIncomingCallId;
                // Answered (cold start): the ring and its timeout stop, and later pulses of this call do not ring.
                CallService.markAnswered(this, pendingIncomingCallId);
            }
        }
    }

    /**
     * Invite links (https://via-p2p[-staging].pages.dev/@nick, via://open/@nick, via://@nick): the person is added
     * from the directory's verified map (never from a key in the link) and their '@nick' chat opens. Returns false when
     * the text is not an invite link.
     */
    private boolean handleInviteLink(String raw) {
        String nick = InviteLink.nickOf(raw);
        if (nick.isEmpty()) return false;
        String linkNet = InviteLink.networkOf(raw);
        if (!linkNet.isEmpty() && !linkNet.equals(Network.NAME)) {
            String msg = "canary".equals(linkNet)
                    ? "Ese enlace es de la red de pruebas. Abrilo con Vía Pruebas."
                    : "Ese enlace es de la red real. Abrilo con Vía.";
            runOnUiThread(() -> android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show());
            return true;
        }
        new Thread(() -> {
            ViaService svc = ViaService.instance;
            for (int wait = 0; wait < 50 && (svc == null || svc.identity == null || svc.account == null); wait++) {
                try { Thread.sleep(200L); } catch (InterruptedException e) { return; }
                svc = ViaService.instance;
            }
            String toast;
            String conv = "";
            if (svc == null || svc.account == null) toast = "Vía todavía está iniciando. Abrí el enlace de nuevo en un momento.";
            else {
                try {
                    org.json.JSONObject r = svc.account.personAdd(nick);
                    if (r.optBoolean("own")) toast = "Ese es tu propio enlace de Vía.";
                    else { conv = r.optString("conv"); toast = "Listo: ya podés escribirle a @" + nick; }
                } catch (Exception e) {
                    toast = e.getMessage() != null ? e.getMessage() : "No se pudo agregar a @" + nick;
                }
            }
            final String msg = toast, open = conv;
            runOnUiThread(() -> {
                android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show();
                if (open.isEmpty() || webView == null) return;
                String q = org.json.JSONObject.quote(open);
                webView.evaluateJavascript("(async()=>{try{if(typeof tryLoadLiveState==='function')await tryLoadLiveState();"
                        + "appState.tab='messages';appState.activePeerId=" + q + ";"
                        + "if(typeof renderAll==='function')renderAll();else if(typeof renderCurrentTab==='function')renderCurrentTab();}catch(e){}})();", null);
            });
        }, "via-invite").start();
        return true;
    }

    private void dispatchDeepLinkToWebView(String rawUri) {
        if (rawUri == null || rawUri.isEmpty()) return;
        if (handleInviteLink(rawUri)) return;
        if (webView == null || !pageLoaded || !mainFrameIsApp) {
            pendingDeepLink = rawUri;
            return;
        }
        String safeUri = org.json.JSONObject.quote(rawUri);
        webView.evaluateJavascript("window.__viaDeepLink && window.__viaDeepLink(" + safeUri + ");", null);
    }

    /** Opens the screen a notification is about (v2.js __viaOpenScreen): a chat, agents, devices, updates. */
    private void dispatchNavToWebView(String screen, String peerId) {
        if (screen == null) return;
        if (webView == null || !pageLoaded || !mainFrameIsApp) {
            pendingNavScreen = screen;
            pendingNavPeer = peerId;
            return;
        }
        String js = "window.__viaOpenScreen && window.__viaOpenScreen(" + org.json.JSONObject.quote(screen) + ","
                + org.json.JSONObject.quote(peerId == null ? "" : peerId) + ");";
        webView.evaluateJavascript(js, null);
    }

    /** auth: the ring's auth as raw JSON text, or ""/null. Passed as a string; v2.js parses and verifies it. */
    private void dispatchIncomingToWebView(String caller, boolean withVideo, String callId, String auth) {
        if (webView == null || !pageLoaded) {
            // The call the person already answered stays the pending one: another ring never replaces it.
            if (pendingAcceptCallId != null && !pendingAcceptCallId.equals(callId)) return;
            pendingIncomingCaller = caller;
            pendingIncomingVideo = withVideo;
            pendingIncomingCallId = callId;
            pendingIncomingAuth = auth;
            return;
        }
        String js = "window.__viaNativeIncoming && window.__viaNativeIncoming("
                + org.json.JSONObject.quote(caller == null ? "Contacto Vía" : caller) + ", " + withVideo + ", "
                + org.json.JSONObject.quote(callId == null ? "" : callId) + ", "
                + org.json.JSONObject.quote(auth == null ? "" : auth) + ");";
        webView.evaluateJavascript(js, null);
    }

    private void deliverPreviewResult(String reqId, String json) {
        String safeId = org.json.JSONObject.quote(reqId);
        String safeJson = org.json.JSONObject.quote(json != null ? json : "");
        mainHandler.post(() -> {
            if (webView != null && pageLoaded) {
                webView.evaluateJavascript("window.__viaAndroidPreviewCb && window.__viaAndroidPreviewCb(" + safeId + "," + safeJson + ");", null);
            }
        });
    }

    private static String cacheBitmapUrl(android.graphics.Bitmap bmp, int quality, String seed) {
        if (bmp == null) return "";
        try {
            java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
            bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, quality, baos);
            byte[] bytes = baos.toByteArray();
            if (bytes.length == 0) return "";
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            md.update((seed != null ? seed : "").getBytes(java.nio.charset.StandardCharsets.UTF_8));
            md.update(bytes, 0, Math.min(bytes.length, 2048));
            byte[] dig = md.digest();
            StringBuilder hex = new StringBuilder("t_");
            for (int i = 0; i < 8; i++) hex.append(String.format(java.util.Locale.ROOT, "%02x", dig[i] & 0xff));
            hex.append(".jpg");
            String key = hex.toString();
            ANDROID_THUMB_CACHE.put(key, bytes);
            if (ANDROID_THUMB_DIR != null) {
                try (java.io.FileOutputStream fos = new java.io.FileOutputStream(new java.io.File(ANDROID_THUMB_DIR, key))) {
                    fos.write(bytes);
                } catch (Throwable ignored) {}
            }
            return "/api/android-thumb/" + key;
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static String buildLinkPreviewJson(String rawUrl, boolean cover) {
        try {
            LinkCards.Preview p = LinkCards.fetch(rawUrl);
            if (p == null) return "";
            org.json.JSONObject out = new org.json.JSONObject();
            out.put("url", rawUrl);
            out.put("site", p.siteName() != null ? p.siteName() : "");
            out.put("title", p.title() != null ? p.title() : "");
            out.put("description", p.description() != null ? p.description() : "");
            String vUrl = p.videoUrl() != null ? p.videoUrl() : "";
            String eUrl = p.embedUrl() != null ? p.embedUrl() : "";
            out.put("hasVideo", p.isVideo() || !vUrl.isEmpty() || !eUrl.isEmpty());
            if (p.price() != null && !p.price().isEmpty()) out.put("price", p.price());
            if (p.brand() != null && !p.brand().isEmpty()) out.put("brand", p.brand());
            if (!vUrl.isEmpty()) out.put("videoUrl", vUrl);
            if (!eUrl.isEmpty()) out.put("embedUrl", eUrl);
            if (p.favicon() != null) {
                String av = cacheBitmapUrl(p.favicon(), 82, rawUrl + "#av");
                if (!av.isEmpty()) out.put("avatar", av);
            }
            android.graphics.Bitmap coverBmp = p.image();
            if (coverBmp == null && p.gallery() != null && !p.gallery().isEmpty()) {
                coverBmp = p.gallery().get(0);
            }
            String coverUrl = (cover && coverBmp != null) ? cacheBitmapUrl(coverBmp, 80, rawUrl + "#cv") : "";
            if (!coverUrl.isEmpty()) out.put("image", coverUrl);
            org.json.JSONArray slides = new org.json.JSONArray();
            if (!vUrl.isEmpty()) {
                org.json.JSONObject s = new org.json.JSONObject();
                s.put("kind", "video");
                s.put("src", vUrl);
                if (!coverUrl.isEmpty()) s.put("poster", coverUrl);
                slides.put(s);
            } else if (!eUrl.isEmpty()) {
                org.json.JSONObject s = new org.json.JSONObject();
                s.put("kind", "embed");
                s.put("src", eUrl);
                if (!coverUrl.isEmpty()) s.put("poster", coverUrl);
                slides.put(s);
            }
            if (cover && p.gallery() != null && !p.gallery().isEmpty()) {
                int startIdx = (!vUrl.isEmpty() || !eUrl.isEmpty()) ? 1 : 0;
                for (int i = startIdx; i < Math.min(p.gallery().size(), 24); i++) {
                    String gUrl = cacheBitmapUrl(p.gallery().get(i), 78, rawUrl + "#g" + i);
                    if (!gUrl.isEmpty()) {
                        org.json.JSONObject s = new org.json.JSONObject();
                        s.put("kind", "image");
                        s.put("src", gUrl);
                        s.put("poster", gUrl);
                        slides.put(s);
                    }
                }
            }
            if (slides.length() > 0) out.put("slides", slides);
            if (p.subtitles() != null && !p.subtitles().isEmpty()) {
                org.json.JSONArray subArr = new org.json.JSONArray();
                for (int i = 0; i < Math.min(p.subtitles().size(), 6); i++) {
                    LinkCards.SubtitleItem si = p.subtitles().get(i);
                    if (si == null || si.src() == null || si.src().isEmpty()) continue;
                    org.json.JSONObject so = new org.json.JSONObject();
                    so.put("label", si.label() != null ? si.label() : "CC");
                    so.put("lang", si.lang() != null ? si.lang() : "es");
                    so.put("src", si.src());
                    subArr.put(so);
                }
                if (subArr.length() > 0) out.put("subtitles", subArr);
            }
            if (p.related() != null && !p.related().isEmpty()) {
                org.json.JSONArray relArr = new org.json.JSONArray();
                for (int i = 0; i < Math.min(p.related().size(), 8); i++) {
                    LinkCards.RelatedItem ri = p.related().get(i);
                    if (ri == null) continue;
                    org.json.JSONObject ro = new org.json.JSONObject();
                    ro.put("title", ri.title() != null ? ri.title() : "");
                    ro.put("url", ri.url() != null ? ri.url() : "");
                    ro.put("thumb", ri.thumb() != null ? ri.thumb() : "");
                    relArr.put(ro);
                }
                if (relArr.length() > 0) out.put("related", relArr);
            }
            return out.toString();
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static String encodeQrDataUrl(String text, int size) throws Exception {
        com.google.zxing.common.BitMatrix matrix =
                new com.google.zxing.MultiFormatWriter().encode(text, com.google.zxing.BarcodeFormat.QR_CODE, size, size);
        int w = matrix.getWidth(), h = matrix.getHeight();
        int[] pixels = new int[w * h];
        for (int y = 0; y < h; y++) {
            int offset = y * w;
            for (int x = 0; x < w; x++) {
                pixels[offset + x] = matrix.get(x, y) ? 0xFF000000 : 0xFFFFFFFF;
            }
        }
        android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
        bmp.setPixels(pixels, 0, w, 0, 0, w, h);
        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
        bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, baos);
        return "data:image/png;base64," + android.util.Base64.encodeToString(baos.toByteArray(), android.util.Base64.NO_WRAP);
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }
}
