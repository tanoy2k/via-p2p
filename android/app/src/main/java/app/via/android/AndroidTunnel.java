package app.via.android;

import java.io.*;
import java.security.cert.X509Certificate;
import java.util.concurrent.*;
import java.util.function.Consumer;
import java.util.regex.*;
import javax.net.ssl.*;

final class AndroidTunnel {
  private final ViaService service;
  private Process process;
  volatile String url;
  private volatile long generation;
  private volatile boolean closed;
  private final ExecutorService io = Executors.newSingleThreadExecutor();

  /** Shown when the tunnel is missing: Internet share links need it, LAN links do not. */
  static final String UNAVAILABLE =
      "Esta versión de Vía no incluye el túnel para enlaces por Internet. Usá un enlace de tu red (LAN).";

  AndroidTunnel(ViaService s) {
    service = s;
  }

  /**
   * The cloudflared executable packaged as a native library. It is optional: a build without
   * src/main/jniLibs/arm64-v8a/libcloudflared.so (see android/README.md), or a phone of another ABI, has no Internet
   * share links.
   */
  static File executable(android.content.Context c) {
    return new File(c.getApplicationInfo().nativeLibraryDir, "libcloudflared.so");
  }

  static boolean available(android.content.Context c) {
    return executable(c).isFile();
  }

  String start(int guestPort, Consumer<String> phase) throws Exception {
    if (closed || !service.running) throw new IOException("Vía está desconectado.");
    if (url != null && process != null && process.isAlive()) return url;
    File executable = executable(service);
    if (!executable.isFile()) {
      android.util.Log.w("AndroidTunnel", "libcloudflared.so is not in this build: Internet share links are disabled");
      throw new IOException(UNAVAILABLE);
    }
    phase.accept("Preparando conexión externa");
    TrustManagerFactory tm =
        TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
    tm.init((java.security.KeyStore) null);
    File roots = new File(service.getCacheDir(), "via-system-certs.pem");
    try (Writer out =
        new OutputStreamWriter(
            new FileOutputStream(roots), java.nio.charset.StandardCharsets.US_ASCII)) {
      for (TrustManager manager : tm.getTrustManagers())
        if (manager instanceof X509TrustManager)
          for (X509Certificate cert : ((X509TrustManager) manager).getAcceptedIssuers())
            out.write(Identity.pem("CERTIFICATE", cert.getEncoded()));
    }
    ProcessBuilder builder =
        new ProcessBuilder(
            executable.getAbsolutePath(),
            "tunnel",
            "--no-autoupdate",
            "--protocol",
            "http2",
            "--url",
            "http://127.0.0.1:" + guestPort);
    builder.redirectErrorStream(true);
    builder.directory(service.getFilesDir());
    builder.environment().put("HOME", service.getFilesDir().getAbsolutePath());
    builder.environment().put("SSL_CERT_FILE", roots.getAbsolutePath());
    builder.environment().put("TMPDIR", service.getCacheDir().getAbsolutePath());
    Process child;
    long run;
    synchronized (this) {
      if (closed) throw new IOException("Vía está desconectado.");
      child = builder.start();
      process = child;
      run = ++generation;
    }
    CompletableFuture<String> result = new CompletableFuture<>();
    io.execute(
        () -> {
          String hostname = null;
          boolean registered = false;
          try (BufferedReader reader =
              new BufferedReader(new InputStreamReader(child.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
              Matcher match =
                  Pattern.compile("https://[a-z0-9-]+\\.trycloudflare\\.com\\b").matcher(line);
              if (hostname == null && match.find()) {
                hostname = match.group();
                phase.accept("Conectando el enlace HTTPS");
              }
              if (line.contains("Registered tunnel connection")) registered = true;
              if (hostname != null && registered && !result.isDone()) {
                if (generation != run) break;
                url = hostname;
                result.complete(hostname);
              }
            }
          } catch (Exception ignored) {
          }
          if (generation == run) {
            url = null;
            if (service.product != null) service.product.remoteDisconnected();
          }
          result.completeExceptionally(
              new IOException("El túnel se desconectó. Generá otro enlace o usá tu red local."));
        });
    try {
      return result.get(50, TimeUnit.SECONDS);
    } catch (Exception e) {
      stop();
      throw new IOException(
          "No se pudo preparar el enlace externo. Revisá Internet o usá el enlace local.");
    }
  }

  synchronized void stop() {
    generation++;
    url = null;
    if (process != null) {
      process.destroy();
      process = null;
    }
  }

  void close() {
    closed = true;
    stop();
    io.shutdownNow();
  }
}
