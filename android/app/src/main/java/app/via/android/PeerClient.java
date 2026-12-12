package app.via.android;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.function.LongConsumer;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class PeerClient {
  static final class PeerException extends IOException {
    final int status;

    PeerException(int status, String message) {
      super(message);
      this.status = status;
    }
  }

  static JSONObject request(
      Identity identity,
      JSONObject peer,
      String route,
      String method,
      JSONObject body,
      File file,
      String fileHash,
      LongConsumer progress)
      throws Exception {
    return request(
        identity,
        peer,
        route,
        method,
        body,
        file,
        fileHash,
        progress,
        java.util.Collections.emptyMap());
  }

  static JSONObject request(
      Identity identity,
      JSONObject peer,
      String route,
      String method,
      JSONObject body,
      File file,
      String fileHash,
      LongConsumer progress,
      java.util.Map<String, String> extraHeaders)
      throws Exception {
    return request(identity, peer, route, method, body, file, fileHash, progress, extraHeaders, null);
  }

  static JSONObject request(Identity identity, JSONObject peer, String route, String method,
      JSONObject body, File file, String fileHash, LongConsumer progress,
      java.util.Map<String, String> extraHeaders, android.net.Network network) throws Exception {
    return request(identity,peer,route,method,body,file,fileHash,progress,extraHeaders,network,12000);
  }

  static JSONObject request(Identity identity, JSONObject peer, String route, String method,
      JSONObject body, File file, String fileHash, LongConsumer progress,
      java.util.Map<String, String> extraHeaders, android.net.Network network, int timeout) throws Exception {
    String host = peer.getString("host");
    int port = peer.getInt("port");
    if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") || port < 1 || port > 65535)
      throw new IOException("Dirección inválida.");
    HttpsURLConnection c =
        (HttpsURLConnection) (network == null ? new URL("https://" + host + ":" + port + route).openConnection()
            : network.openConnection(new URL("https://" + host + ":" + port + route)));
    String cert = peer.optString("cert", null);
    c.setSSLSocketFactory(Identity.clientFactory(cert));
    // Identity is authenticated by the exact DER certificate, not a public DNS hostname.
    c.setHostnameVerifier((hostname, session) -> true);
    c.setInstanceFollowRedirects(false);
    c.setConnectTimeout(timeout);
    c.setReadTimeout(file == null ? timeout : 120000);
    c.setRequestMethod(method);
    byte[] data = body == null ? new byte[0] : body.toString().getBytes(StandardCharsets.UTF_8);
    String hash = file == null ? Identity.hash(data) : fileHash;
    if (identity != null) {
      String now = Long.toString(System.currentTimeMillis()), nonce = Identity.secret();
      c.setRequestProperty("x-via-device", identity.me.getString("id"));
      c.setRequestProperty("x-via-time", now);
      c.setRequestProperty("x-via-nonce", nonce);
      c.setRequestProperty("x-via-hash", hash);
      c.setRequestProperty(
          "x-via-signature",
          identity.sign(method + "\n" + route + "\n" + now + "\n" + nonce + "\n" + hash));
    }
    for (var header : extraHeaders.entrySet())
      c.setRequestProperty(header.getKey(), header.getValue());
    try {
      if (method.equals("POST")) {
        c.setDoOutput(true);
        c.setFixedLengthStreamingMode(file == null ? data.length : file.length());
        c.setRequestProperty(
            "Content-Type", file == null ? "application/json" : "application/octet-stream");
        try (OutputStream out = c.getOutputStream()) {
          if (file == null) out.write(data);
          else
            try (InputStream in = new FileInputStream(file)) {
              byte[] buffer = new byte[65536];
              int n;
              long sent = 0;
              while ((n = in.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted())
                  throw new InterruptedIOException("Envío cancelado.");
                out.write(buffer, 0, n);
                sent += n;
                if (progress != null) progress.accept(sent);
              }
            }
        }
      }
      int status = c.getResponseCode();
      InputStream stream = status >= 400 ? c.getErrorStream() : c.getInputStream();
      if (stream == null) throw new IOException("El equipo no respondió.");
      byte[] raw;
      try (InputStream in = stream) {
        raw = Identity.readUpTo(in, 1024 * 1024 + 1);
      }
      if (raw.length > 1024 * 1024) throw new IOException("Respuesta demasiado grande.");
      JSONObject result = new JSONObject(new String(raw, StandardCharsets.UTF_8));
      if (status < 200 || status >= 300)
        throw new PeerException(
            status, result.optString("error", "El equipo rechazó la operación."));
      if (cert == null) {
        // Bootstrap is untrusted until the same pairing code is confirmed on both devices.
        byte[] seen = c.getServerCertificates()[0].getEncoded();
        if (!MessageDigest.isEqual(seen, Identity.parseCert(result.getString("cert")).getEncoded()))
          throw new IOException("La identidad no coincide con la conexión TLS.");
      }
      return result;
    } finally {
      c.disconnect();
    }
  }

  static HttpsURLConnection openDownload(Identity identity, JSONObject peer, String route)
      throws Exception {
    return openDownload(identity, peer, route, null);
  }

  static HttpsURLConnection openDownload(Identity identity, JSONObject peer, String route, android.net.Network network)
      throws Exception {
    String host = peer.getString("host");
    int port = peer.getInt("port");
    if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") || port < 1 || port > 65535)
      throw new IOException("Dirección inválida.");
    HttpsURLConnection c =
        (HttpsURLConnection) (network == null ? new URL("https://" + host + ":" + port + route).openConnection()
            : network.openConnection(new URL("https://" + host + ":" + port + route)));
    c.setSSLSocketFactory(Identity.clientFactory(peer.getString("cert")));
    c.setHostnameVerifier((h, session) -> true);
    c.setInstanceFollowRedirects(false);
    c.setConnectTimeout(12000);
    c.setReadTimeout(15000);
    c.setRequestMethod("GET");
    String now = Long.toString(System.currentTimeMillis()),
        nonce = Identity.secret(),
        hash = Identity.hash(new byte[0]);
    c.setRequestProperty("x-via-device", identity.me.getString("id"));
    c.setRequestProperty("x-via-time", now);
    c.setRequestProperty("x-via-nonce", nonce);
    c.setRequestProperty("x-via-hash", hash);
    c.setRequestProperty(
        "x-via-signature",
        identity.sign("GET\n" + route + "\n" + now + "\n" + nonce + "\n" + hash));
    return c;
  }
}
