package app.via.android;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.*;
import javax.security.auth.x500.X500Principal;
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters;
import org.bouncycastle.crypto.signers.Ed25519Signer;
import org.bouncycastle.crypto.util.PublicKeyFactory;
import org.bouncycastle.crypto.util.SubjectPublicKeyInfoFactory;
import org.json.JSONObject;

final class Identity {
  private final Context context;
  private final KeyStore keys;
  JSONObject state;
  final JSONObject me;
  final Ed25519PrivateKeyParameters signing;
  final X509Certificate certificate;
  // Android Keystore aliases from the app's earlier name: they hold existing keys and must never be renamed.
  private static final String TLS = "fyu-tls-v2",
      LEGACY_TLS = "fyu-tls-v1",
      STORAGE = "fyu-storage-v1";

  Identity(Context context) throws Exception {
    this.context = context;
    keys = KeyStore.getInstance("AndroidKeyStore");
    keys.load(null);
    if (!keys.containsAlias(STORAGE)) {
      KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      g.init(
          new KeyGenParameterSpec.Builder(
                  STORAGE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
              .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
              .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
              .build());
      g.generateKey();
    }
    if (!keys.containsAlias(TLS)) {
      KeyPairGenerator g =
          KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
      g.initialize(
          new KeyGenParameterSpec.Builder(
                  TLS, KeyProperties.PURPOSE_SIGN | KeyProperties.PURPOSE_VERIFY)
              .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
              .setDigests(
                  KeyProperties.DIGEST_NONE,
                  KeyProperties.DIGEST_SHA256,
                  KeyProperties.DIGEST_SHA512)
              .setCertificateSubject(new X500Principal("CN=Fyu Android"))
              .setCertificateSerialNumber(
                  new java.math.BigInteger(120, new SecureRandom()).add(java.math.BigInteger.ONE))
              .setCertificateNotBefore(new Date(System.currentTimeMillis() - 86400000L))
              .setCertificateNotAfter(new Date(System.currentTimeMillis() + 10L * 365 * 86400000L))
              .build());
      g.generateKeyPair();
    }
    certificate = (X509Certificate) keys.getCertificate(TLS);
    File f = new File(context.getFilesDir(), "identity.enc");
    // An identity belongs to one network for life (docs/test-network.md, core/identity.js loadVault): stamped when it is
    // created, refused when opened as the other one. Identities from before the stamp are production.
    if (f.exists()) {
      state = read(f);
      String stamped = "canary".equals(state.optString("network")) ? "canary" : "production";
      if (!stamped.equals(Network.NAME))
        throw new IOException(
            "canary".equals(stamped)
                ? "Esta identidad es de la red de pruebas: no se puede abrir como tu cuenta real."
                : "Esta identidad es de tu cuenta real: la red de pruebas usa otra app (Vía Pruebas).");
      state.put("network", Network.NAME);
    } else {
      state =
          new JSONObject()
              .put("id", UUID.randomUUID().toString())
              .put("name", android.os.Build.MODEL)
              .put("seed", b64(new Ed25519PrivateKeyParameters(new SecureRandom()).getEncoded()))
              .put("peers", new org.json.JSONArray())
              .put("files", new org.json.JSONArray())
              .put("lastStep", -1)
              .put("network", Network.NAME);
      save();
    }
    signing = new Ed25519PrivateKeyParameters(unb64(state.getString("seed")), 0);
    me =
        new JSONObject()
            .put("id", state.getString("id"))
            .put("name", state.getString("name"))
            .put("userNick", userNick())
            .put("platform", "android")
            .put("cert", pem("CERTIFICATE", certificate.getEncoded()))
            .put(
                "publicKey",
                pem(
                    "PUBLIC KEY",
                    SubjectPublicKeyInfoFactory.createSubjectPublicKeyInfo(
                            signing.generatePublicKey())
                        .getEncoded()))
            .put("port", 47437);
    // Only test-network devices say so (/peer/info, pairing); a device that says nothing is production.
    if (Network.CANARY) me.put("network", "canary");
    // Preserve the Ed25519 identity, TOTP, vault and legacy hardware key. Bind a TLS-only
    // certificate renewal to both old and new certificates with that already trusted identity.
    if (keys.containsAlias(LEGACY_TLS)) {
      String previous = hash(keys.getCertificate(LEGACY_TLS).getEncoded());
      String current = hash(certificate.getEncoded());
      me.put(
          "tlsRotation",
          new JSONObject()
              .put("previous", previous)
              .put(
                  "signature",
                  sign(
                      "fyu-tls-rotation-v1\n"
                          + me.getString("id")
                          + "\n"
                          + previous
                          + "\n"
                          + current)));
    }
  }

  synchronized void save() throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, keys.getKey(STORAGE, null));
    byte[] encrypted = c.doFinal(state.toString().getBytes(StandardCharsets.UTF_8));
    File target = new File(context.getFilesDir(), "identity.enc"),
        temp = new File(context.getFilesDir(), "identity.enc.tmp");
    try (FileOutputStream out = new FileOutputStream(temp)) {
      out.write(c.getIV());
      out.write(encrypted);
      out.getFD().sync();
    }
    if (!temp.renameTo(target)) throw new IOException("No se pudo guardar la identidad.");
  }

  // Other private state (e.g. the device sync log) sealed with the same Keystore key as identity.enc.
  synchronized void saveSealed(String name, String content) throws Exception {
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, keys.getKey(STORAGE, null));
    byte[] encrypted = c.doFinal(content.getBytes(StandardCharsets.UTF_8));
    File target = new File(context.getFilesDir(), name),
        temp = new File(context.getFilesDir(), name + ".tmp");
    try (FileOutputStream out = new FileOutputStream(temp)) {
      out.write(c.getIV());
      out.write(encrypted);
      out.getFD().sync();
    }
    if (!temp.renameTo(target)) throw new IOException("No se pudo guardar " + name + ".");
  }

  synchronized JSONObject readSealed(String name) {
    File f = new File(context.getFilesDir(), name);
    if (!f.exists()) return null;
    try {
      return read(f);
    } catch (Exception e) {
      return null;
    }
  }

  private JSONObject read(File file) throws Exception {
    byte[] all;
    try (FileInputStream in = new FileInputStream(file)) {
      all = readUpTo(in, 16 * 1024 * 1024);
    }
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(
        Cipher.DECRYPT_MODE,
        keys.getKey(STORAGE, null),
        new GCMParameterSpec(128, Arrays.copyOf(all, 12)));
    return new JSONObject(
        new String(c.doFinal(Arrays.copyOfRange(all, 12, all.length)), StandardCharsets.UTF_8));
  }

  SSLServerSocketFactory serverFactory() throws Exception {
    final PrivateKey key = (PrivateKey) keys.getKey(TLS, null);
    X509ExtendedKeyManager manager =
        new X509ExtendedKeyManager() {
          public String[] getClientAliases(String t, java.security.Principal[] i) {
            return null;
          }

          public String chooseClientAlias(
              String[] t, java.security.Principal[] i, java.net.Socket s) {
            return null;
          }

          public String[] getServerAliases(String t, java.security.Principal[] i) {
            return t.equals("EC") ? new String[] {TLS} : null;
          }

          public String chooseServerAlias(
              String t, java.security.Principal[] i, java.net.Socket s) {
            return t.equals("EC") ? TLS : null;
          }

          public X509Certificate[] getCertificateChain(String a) {
            return TLS.equals(a) ? new X509Certificate[] {certificate} : null;
          }

          public PrivateKey getPrivateKey(String a) {
            return TLS.equals(a) ? key : null;
          }
        };
    SSLContext ssl = SSLContext.getInstance("TLS");
    ssl.init(new KeyManager[] {manager}, null, new SecureRandom());
    return ssl.getServerSocketFactory();
  }

  static X509Certificate parseCert(String pem) throws Exception {
    return (X509Certificate)
        java.security.cert.CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(pem.getBytes(StandardCharsets.US_ASCII)));
  }

  static SSLSocketFactory clientFactory(String expected) throws Exception {
    byte[] pin = expected == null ? null : parseCert(expected).getEncoded();
    TrustManager[] trust = {
      new X509TrustManager() {
        public X509Certificate[] getAcceptedIssuers() {
          return new X509Certificate[0];
        }

        public void checkClientTrusted(X509Certificate[] c, String a)
            throws java.security.cert.CertificateException {
          throw new java.security.cert.CertificateException("No admitido");
        }

        public void checkServerTrusted(X509Certificate[] c, String a)
            throws java.security.cert.CertificateException {
          if (c.length == 0) throw new java.security.cert.CertificateException("Sin certificado");
          c[0].checkValidity();
          if (pin != null && !MessageDigest.isEqual(pin, c[0].getEncoded()))
            throw new java.security.cert.CertificateException(
                "La identidad del equipo cambió. Volvé a vincularlo.");
        }
      }
    };
    SSLContext ssl = SSLContext.getInstance("TLS");
    ssl.init(null, trust, new SecureRandom());
    return ssl.getSocketFactory();
  }

  String sign(String value) {
    Ed25519Signer s = new Ed25519Signer();
    s.init(true, signing);
    byte[] b = value.getBytes(StandardCharsets.UTF_8);
    s.update(b, 0, b.length);
    return b64(s.generateSignature());
  }

  static boolean verify(String pem, String value, String signature) {
    try {
      Ed25519PublicKeyParameters p =
          (Ed25519PublicKeyParameters)
              PublicKeyFactory.createKey(
                  Base64.decode(pem.replaceAll("-----[^-]+-----|\\s", ""), Base64.DEFAULT));
      Ed25519Signer s = new Ed25519Signer();
      s.init(false, p);
      byte[] b = value.getBytes(StandardCharsets.UTF_8);
      s.update(b, 0, b.length);
      return s.verifySignature(unb64(signature));
    } catch (Exception e) {
      return false;
    }
  }

  static String fingerprint(JSONObject peer) throws Exception {
    return hash((peer.getString("id")
                + "\n"
                + peer.getString("publicKey")
                + "\n"
                + peer.getString("cert"))
            .getBytes(StandardCharsets.UTF_8))
        .substring(0, 24)
        .replaceAll("(.{4})(?!$)", "$1 ");
  }

  static String pairCode(JSONObject a, JSONObject b, String nonce) throws Exception {
    String[] f = {fingerprint(a), fingerprint(b)};
    Arrays.sort(f);
    return hash((f[0] + "|" + f[1] + "|" + nonce).getBytes(StandardCharsets.UTF_8))
        .substring(0, 12)
        .toUpperCase(Locale.ROOT)
        .replaceAll("(.{4})(?!$)", "$1 ");
  }

  static byte[] readUpTo(InputStream in, int limit) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] b = new byte[Math.min(65536, Math.max(1, limit))];
    int n;
    while (out.size() < limit && (n = in.read(b, 0, Math.min(b.length, limit - out.size()))) != -1)
      out.write(b, 0, n);
    return out.toByteArray();
  }

  static String hash(byte[] b) throws Exception {
    return hex(MessageDigest.getInstance("SHA-256").digest(b));
  }

  static String hex(byte[] b) {
    StringBuilder s = new StringBuilder();
    for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x & 255));
    return s.toString();
  }

  static String b64(byte[] b) {
    return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
  }

  static byte[] unb64(String s) {
    return Base64.decode(s, Base64.URL_SAFE | Base64.NO_WRAP);
  }

  static String secret() {
    byte[] b = new byte[32];
    new SecureRandom().nextBytes(b);
    return b64(b);
  }

  static String pem(String type, byte[] bytes) {
    return "-----BEGIN "
        + type
        + "-----\n"
        + Base64.encodeToString(bytes, Base64.NO_WRAP)
            .replaceAll("(.{64})", "$1\n")
            .replaceAll("\n$", "")
        + "\n-----END "
        + type
        + "-----\n";
  }

  static String newTotp() {
    byte[] b = new byte[20];
    new SecureRandom().nextBytes(b);
    return base32(b);
  }

  static String base32(byte[] bytes) {
    String a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    StringBuilder s = new StringBuilder();
    int value = 0, bits = 0;
    for (byte b : bytes) {
      value = (value << 8) | (b & 255);
      bits += 8;
      while (bits >= 5) {
        s.append(a.charAt((value >>> (bits - 5)) & 31));
        bits -= 5;
      }
    }
    if (bits > 0) s.append(a.charAt((value << (5 - bits)) & 31));
    return s.toString();
  }

  static byte[] decode32(String s) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    int v = 0, bits = 0;
    for (char c : s.toCharArray()) {
      int i = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);
      if (i < 0) throw new IllegalArgumentException();
      v = (v << 5) | i;
      bits += 5;
      if (bits >= 8) {
        out.write((v >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return out.toByteArray();
  }

  static String totp(String secret, long step) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA1");
    mac.init(new SecretKeySpec(decode32(secret), "HmacSHA1"));
    byte[] b = mac.doFinal(java.nio.ByteBuffer.allocate(8).putLong(step).array());
    int o = b[19] & 15;
    int n =
        ((b[o] & 127) << 24)
            | ((b[o + 1] & 255) << 16)
            | ((b[o + 2] & 255) << 8)
            | (b[o + 3] & 255);
    return String.format(Locale.ROOT, "%06d", n % 1000000);
  }

  synchronized String userNick() {
    String nick = state.optString("userNick", "");
    if (nick.isEmpty()) {
      String n = state.optString("name", "usuario");
      nick = n.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]", "");
      if (nick.length() < 3) nick = "usuario";
      if (nick.length() > 30) nick = nick.substring(0, 30);
    }
    return nick;
  }

  synchronized void setUserNick(String nick) throws Exception {
    String clean = nick == null ? "" : nick.trim().toLowerCase(Locale.ROOT).replaceAll("^@+", "");
    if (!clean.matches("[a-z0-9_]{3,30}")) {
      throw new IOException("El @nick debe tener entre 3 y 30 caracteres (letras minúsculas, números o guión bajo).");
    }
    state.put("userNick", clean);
    me.put("userNick", clean);
    save();
  }

  private String systemApprovalToken;
  private long systemApprovalUntil;
  synchronized boolean nearbyDiscoveryEnabled() { return state.optBoolean("nearbyDiscovery", true); }
  synchronized void setNearbyDiscoveryEnabled(boolean enabled) throws Exception {
    state.put("nearbyDiscovery", enabled);
    save();
  }
  // Area mode (opt-in, off by default): see ViaService.syncRelayNearby.
  synchronized boolean nearbyAreaEnabled() { return state.optBoolean("nearbyArea", false); }
  synchronized void setNearbyAreaEnabled(boolean enabled) throws Exception {
    state.put("nearbyArea", enabled);
    save();
  }
  synchronized boolean systemApprovalEnabled() { return state.optBoolean("systemApprovalEnabled", false); }
  synchronized void setSystemApprovalEnabled(boolean enabled) throws Exception {
    if (!state.has("totp")) throw new IOException("Primero activá el autenticador.");
    state.put("systemApprovalEnabled", enabled); systemApprovalToken = null; systemApprovalUntil = 0; save();
  }
  synchronized String currentSystemApproval() {
    android.app.KeyguardManager lock = context.getSystemService(android.app.KeyguardManager.class);
    if (!systemApprovalEnabled() || android.os.SystemClock.elapsedRealtime() >= systemApprovalUntil || lock == null || lock.isDeviceLocked()) { systemApprovalToken = null; return null; }
    return systemApprovalToken;
  }
  // Called exclusively from the trusted Activity after Android authenticates the owner.
  synchronized String issueSystemApproval() throws Exception {
    if (!systemApprovalEnabled() || !state.has("totp")) throw new IOException("La aprobación del sistema no está activada.");
    byte[] bytes = new byte[32]; new SecureRandom().nextBytes(bytes);
    systemApprovalToken = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    systemApprovalUntil = android.os.SystemClock.elapsedRealtime() + 300000;
    return systemApprovalToken;
  }

  /**
   * Strict step-up (core/service.js requireStepup): a second factor must exist, and the code must verify against it.
   * Unlike checkTotp, a device without TOTP or system approval is refused rather than let through.
   */
  synchronized void checkStepup(String code) throws Exception {
    boolean totp = state.has("totp"), sys = systemApprovalEnabled();
    if (!totp && !sys) throw new IOException("Activá el segundo factor en Seguridad para esta operación.");
    String local = currentSystemApproval();
    if (local != null && code != null && MessageDigest.isEqual(local.getBytes(java.nio.charset.StandardCharsets.UTF_8), code.getBytes(java.nio.charset.StandardCharsets.UTF_8))) return;
    if (!totp) throw new IOException("Aprobá la operación con tu huella o PIN.");
    checkTotp(code);
  }

  synchronized void checkTotp(String code) throws Exception {
    String local = currentSystemApproval();
    if (local != null && code != null && MessageDigest.isEqual(local.getBytes(java.nio.charset.StandardCharsets.UTF_8), code.getBytes(java.nio.charset.StandardCharsets.UTF_8))) return;
    if (!state.has("totp")) return;
    if (code == null || !code.matches("[0-9]{6}"))
      throw new IOException("Ingresá el código de 6 dígitos del autenticador.");
    long now = System.currentTimeMillis() / 30000, last = state.optLong("lastStep", -1);
    for (long s = now - 1; s <= now + 1; s++)
      if (s > last
          && MessageDigest.isEqual(totp(state.getString("totp"), s).getBytes(), code.getBytes())) {
        state.put("lastStep", s);
        save();
        return;
      }
    throw new IOException("Código incorrecto o ya utilizado. Esperá el próximo código.");
  }
}
