package app.via.android;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.*;
import android.provider.OpenableColumns;
import fi.iki.elonen.NanoHTTPD;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import okhttp3.MediaType;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import org.json.*;

public class ViaService extends Service {
  static volatile ViaService instance;
  static volatile String startupError;
  Identity identity;
  Product product;
  Channels channels;
  final ExecutorService work = Executors.newFixedThreadPool(4);
  private final ScheduledExecutorService clock = Executors.newScheduledThreadPool(2);
  final ConcurrentMap<String, JSONObject> nearby = new ConcurrentHashMap<>(),
      pairs = new ConcurrentHashMap<>(),
      transfers = new ConcurrentHashMap<>();
  final ConcurrentMap<String, JSONObject> presence = new ConcurrentHashMap<>();
  private final Set<String> pollingInbox = ConcurrentHashMap.newKeySet();
  private final Map<String, Long> inboxPollAt = new ConcurrentHashMap<>();
  private final Set<String> probing = ConcurrentHashMap.newKeySet();
  private final Map<String, Long> pairInvites = new ConcurrentHashMap<>();
  private final Map<String, Long> nonces = new ConcurrentHashMap<>();
  private final Map<String, long[]> rates = new HashMap<>();
  private final ConcurrentMap<String, Future<?>> jobs = new ConcurrentHashMap<>();
  private final ConcurrentMap<String, InputStream> incomingStreams = new ConcurrentHashMap<>();
  private Server server;
  private MulticastSocket discovery;
  private WifiManager.MulticastLock multicast;
  private volatile long lastRelayNearbyAt = 0L;
  private volatile boolean relayNearbyBusy = false;
  private volatile boolean areaLeavePending = false;
  private android.os.PowerManager.WakeLock wakeLock;
  private final java.util.concurrent.atomic.AtomicInteger activeTransfersCount = new java.util.concurrent.atomic.AtomicInteger(0);

  synchronized void keepAwake() {
    try {
      activeTransfersCount.incrementAndGet();
      if (wakeLock == null) {
        android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
          wakeLock = pm.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "via:transfer_sync");
          wakeLock.setReferenceCounted(false);
        }
      }
      if (wakeLock != null && !wakeLock.isHeld()) {
        wakeLock.acquire(30 * 60 * 1000L);
      }
    } catch (Exception ignored) {}
  }

  synchronized void releaseAwake() {
    try {
      int remaining = activeTransfersCount.decrementAndGet();
      if (remaining <= 0) {
        activeTransfersCount.set(0);
        if (wakeLock != null && wakeLock.isHeld()) {
          wakeLock.release();
        }
      }
    } catch (Exception ignored) {}
  }
  volatile boolean running;
  volatile long revision = 1;
  Chat chat;
  RemoteChat remoteChat;
  RemoteSetup remoteSetup;
  volatile Account account;
  volatile AccountLink accountLink;
  volatile DeviceSync deviceSync;
  volatile Mailbox mailbox;
  volatile Groups groups;
  private JSONObject syncState;
  volatile String info = "Conectando con tu red…";
  static final long MAX_FILE = 5L * 1024 * 1024 * 1024;
  // LAN discovery, the same as core/service.js: beacons on this UDP port and multicast group, tagged with this app id.
  private static final int DISCOVERY_PORT = 47438;
  private static final String DISCOVERY_GROUP = "239.255.47.37", DISCOVERY_APP = "via-v1";

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    startupError = null;
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(
        new NotificationChannel(
            "connection", Network.label("Conexión de Vía"), NotificationManager.IMPORTANCE_LOW));
    nm.createNotificationChannel(
        new NotificationChannel(
            "incoming-priority",
            Network.label("Archivos y mensajes prioritarios"),
            NotificationManager.IMPORTANCE_HIGH));
    nm.createNotificationChannel(
        new NotificationChannel(
            "incoming-quiet", Network.label("Recepción sin interrupciones"), NotificationManager.IMPORTANCE_LOW));
    Intent open = new Intent(this, MainActivity.class);
    PendingIntent content = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
    PendingIntent stop =
        PendingIntent.getService(
            this,
            1,
            new Intent(this, ViaService.class).setAction("stop"),
            PendingIntent.FLAG_IMMUTABLE);
    Notification notification =
        new Notification.Builder(this, "connection")
            .setSmallIcon(app.via.android.R.drawable.ic_notification)
            .setContentTitle(Network.CANARY ? "Vía Pruebas está disponible" : "Vía está disponible")
            .setContentText("Transferencias en tu red · Tocá para abrir")
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(content)
            .addAction(new Notification.Action.Builder(null, "Desconectar", stop).build())
            .setOngoing(true)
            .build();
    startForeground(1, notification);
    if (SessionGate.locked(this)) { stopSelf(); return; }
    work.execute(
        () -> {
          try {
            identity = new Identity(this);
            try { People.selfKey = AccountCrypto.spkiB64(identity.me.getString("publicKey")); } catch (Exception ignored) {}
            File tmp = new File(getFilesDir(), "pending");
            tmp.mkdirs();
            File[] stale = tmp.listFiles();
            if (stale != null) for (File f : stale) f.delete();
            // Vía Pruebas has its own port (like the Mac's --canary), so it never takes the real app's.
            int defaultPort = Network.CANARY ? 47457 : 47437;
            try {
              server = new Server(defaultPort);
              server.makeSecure(identity.serverFactory(), new String[] {"TLSv1.3", "TLSv1.2"});
              server.start(15000, false);
            } catch (IOException busy) {
              if (server != null) server.stop();
              server = new Server(0);
              server.makeSecure(identity.serverFactory(), new String[] {"TLSv1.3", "TLSv1.2"});
              server.start(15000, false);
            }
            identity.me.put("port", server.getListeningPort());
            product = new Product(this);
            channels = new Channels(this);
            chat = new Chat(this);
            remoteChat = new RemoteChat(this);
            remoteChat.dropForeignRelay();
            if (Network.CANARY)
              work.execute(
                  () -> {
                    // The staging key is public and may change: refresh it at start (the WebView and calls read it).
                    try {
                      String key = Network.key(this, true);
                      JSONObject cfg = remoteChat.settings();
                      if (Network.STAGING_RELAY.equals(cfg.optString("endpoint")) && !key.equals(cfg.optString("accessKey")))
                        remoteChat.configure(true, Network.STAGING_RELAY, key);
                    } catch (Exception e) {
                      android.util.Log.w("Via", "staging config", e);
                    }
                  });
            remoteSetup = new RemoteSetup(this);
            account = new Account(this);
            accountLink = new AccountLink(this);
            deviceSync = new DeviceSync(syncHost());
            mailbox = new Mailbox(this);
            groups = new Groups(groupsHost());
            running = true;
            instance = this;
            startupError = null;
            info = identity.nearbyDiscoveryEnabled() ? "Disponible en tu red" : "Descubrimiento por cercanía pausado";
            changed();
            if (identity.nearbyDiscoveryEnabled()) {
              startDiscovery();
              syncRelayNearby(true, true);
            }
            nextTickFuture = clock.schedule(this::tickLoop, 2000, TimeUnit.MILLISECONDS);
            Updates.check(this, false);
            clock.scheduleWithFixedDelay(() -> Updates.check(this, false), 10, 10, TimeUnit.MINUTES);
          } catch (Exception e) {
            startupError = "No se pudo iniciar Vía: " + message(e);
            stopSelf();
          }
        });
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int id) {
    if (intent != null && "stop".equals(intent.getAction())) {
      startupError = "Vía está desconectado. Volvé a conectar para recibir archivos.";
      stopSelf();
    }
    return START_NOT_STICKY;
  }

  @Override
  public void onTimeout(int startId, int fgsType) {
    startupError = "Android detuvo el servicio de sincronización. Volvé a conectar Vía.";
    stopSelf();
  }

  @Override
  public void onDestroy() {
    running = false;
    if (instance == this) instance = null;
    if (remoteChat != null) remoteChat.close();
    if (groups != null) groups.close();
    if (channels != null) channels.close();
    if (product != null) product.close();
    if (server != null) server.stop();
    if (discovery != null) discovery.close();
    if (multicast != null && multicast.isHeld()) multicast.release();
    for (Future<?> f : jobs.values()) f.cancel(true);
    for (InputStream in : incomingStreams.values())
      try {
        in.close();
      } catch (Exception ignored) {
      }
    clock.shutdownNow();
    work.shutdownNow();
    stopForeground(STOP_FOREGROUND_REMOVE);
    if (wakeLock != null && wakeLock.isHeld()) {
      try { wakeLock.release(); } catch (Exception ignored) {}
    }
    super.onDestroy();
  }

  void notifyIncoming(String title, String body, String screen) {
    try {
      PendingIntent open =
          PendingIntent.getActivity(
              this,
              2,
              new Intent(this, MainActivity.class).putExtra("screen", screen).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP),
              PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      getSystemService(NotificationManager.class)
          .notify(
              2,
              new Notification.Builder(this, "connection")
                  .setSmallIcon(R.drawable.ic_notification)
                  .setContentTitle(Network.label(title))
                  .setContentText(body)
                  .setVisibility(Notification.VISIBILITY_PRIVATE)
                  .setContentIntent(open)
                  .setAutoCancel(true)
                  .build());
    } catch (Exception ignored) {
    }
  }

  boolean priorityIncoming() {
    return getSharedPreferences("attention", MODE_PRIVATE).getBoolean("priority", true);
  }

  void notifyPriority(String key, String title, String body, String screen) {
    try {
      int notificationId = 1000 + (key.hashCode() & 0x3fffffff);
      PendingIntent open =
          PendingIntent.getActivity(
              this,
              notificationId,
              new Intent(this, MainActivity.class)
                  .putExtra("screen", screen)
                  .putExtra("attentionKey", key)
                  .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP),
              PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      getSystemService(NotificationManager.class)
          .notify(
              notificationId,
              new Notification.Builder(
                      this, priorityIncoming() ? "incoming-priority" : "incoming-quiet")
                  .setSmallIcon(R.drawable.ic_notification)
                  .setColor(0xFFD5FF5F)
                  .setGroup("via_incoming_group")
                  .setContentTitle(Network.label(title))
                  .setContentText(body)
                  .setStyle(new Notification.BigTextStyle().bigText(body))
                  .setCategory(Notification.CATEGORY_MESSAGE)
                  .setVisibility(Notification.VISIBILITY_PRIVATE)
                  .setContentIntent(open)
                  .setAutoCancel(true)
                  .setOnlyAlertOnce(true)
                  .build());
    } catch (Exception ignored) {
    }
  }

  void clearIncomingNotification(String key) {
    getSystemService(NotificationManager.class).cancel(1000 + (key.hashCode() & 0x3fffffff));
  }

  void readDirectMessage(String id) throws Exception { chat.read(id); }

  boolean showNotifPreview() {
    return getSharedPreferences("attention", MODE_PRIVATE).getBoolean("notifPreview", true);
  }

  void setShowNotifPreview(boolean enabled) {
    getSharedPreferences("attention", MODE_PRIVATE).edit().putBoolean("notifPreview", enabled).apply();
  }

  boolean feedAutoplay() {
    return getSharedPreferences("attention", MODE_PRIVATE).getBoolean("feedAutoplay", false);
  }

  void setFeedAutoplay(boolean enabled) {
    getSharedPreferences("attention", MODE_PRIVATE).edit().putBoolean("feedAutoplay", enabled).apply();
  }

  private String siteLabelForUrl(String url) {
    try {
      String h = android.net.Uri.parse(url).getHost();
      if (h == null) return "";
      h = h.toLowerCase(java.util.Locale.ROOT).replaceFirst("^www\\.", "");
      if (h.contains("mercadopago.")) return "Mercado Pago";
      if (h.equals("meli.la") || h.contains("mercadolibre.") || h.contains("mercadolivre.")) return "Mercado Libre";
      if (h.equals("x.com") || h.equals("twitter.com") || h.equals("fxtwitter.com")) return "X";
      if (h.contains("instagram.com")) return "Instagram";
      if (h.contains("youtube.") || h.equals("youtu.be")) return "YouTube";
      if (h.contains("tiktok.com")) return "TikTok";
      return h;
    } catch (Exception e) { return ""; }
  }

  private android.graphics.Bitmap buildNotifBadgeBitmap(android.graphics.Bitmap src, String fallbackLabel, boolean isThumb) {
    int size = 128;
    android.graphics.Bitmap out = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888);
    android.graphics.Canvas c = new android.graphics.Canvas(out);
    android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG | android.graphics.Paint.FILTER_BITMAP_FLAG);
    float r = isThumb ? 24f : 64f;
    android.graphics.RectF box = new android.graphics.RectF(0, 0, size, size);
    android.graphics.Path clip = new android.graphics.Path();
    clip.addRoundRect(box, r, r, android.graphics.Path.Direction.CW);
    c.save();
    c.clipPath(clip);
    if (src != null && isThumb) {
      float scale = Math.max((float) size / src.getWidth(), (float) size / src.getHeight());
      float dw = src.getWidth() * scale, dh = src.getHeight() * scale;
      c.drawBitmap(src, null, new android.graphics.RectF((size - dw) / 2f, (size - dh) / 2f, (size + dw) / 2f, (size + dh) / 2f), p);
    } else if (src != null) {
      p.setColor(0xff141a16);
      c.drawRect(box, p);
      int pad = 22;
      c.drawBitmap(src, null, new android.graphics.RectF(pad, pad, size - pad, size - pad), p);
    } else {
      p.setColor(0xff1a221d);
      c.drawRect(box, p);
      p.setColor(0xffd5ff5f);
      p.setTextAlign(android.graphics.Paint.Align.CENTER);
      p.setTextSize(54f);
      p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
      String ch = (fallbackLabel != null && !fallbackLabel.isEmpty()) ? fallbackLabel.substring(0, 1).toUpperCase(java.util.Locale.ROOT) : "V";
      android.graphics.Paint.FontMetrics fm = p.getFontMetrics();
      c.drawText(ch, size / 2f, size / 2f - (fm.ascent + fm.descent) / 2f, p);
    }
    c.restore();
    android.graphics.Paint border = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
    border.setStyle(android.graphics.Paint.Style.STROKE);
    border.setStrokeWidth(3f);
    border.setColor(0x33d5ff5f);
    c.drawRoundRect(new android.graphics.RectF(1.5f, 1.5f, size - 1.5f, size - 1.5f), r, r, border);
    return out;
  }

  void notifyChat(JSONObject peer, JSONObject message) {
    try {
      String peerId=peer.getString("id"), alias=message.optString("author",peer.optString("name"));
      int notificationId=2000+(peerId.hashCode()&0x3fffffff);
      // The tap opens the conversation (message.peerId: '@nick', 'group:…' or the device id), see v2.js __viaOpenScreen.
      String chatId=message.optString("peerId",peerId);
      Intent intent=new Intent(this,MainActivity.class).setAction(Intent.ACTION_VIEW).putExtra("screen","Chats").putExtra("chatPeerId",chatId.isEmpty()?peerId:chatId).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
      PendingIntent open=PendingIntent.getActivity(this,notificationId,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
      String rawText = message.optString("text");
      boolean rich = showNotifPreview();
      java.util.List<LinkCards.Link> foundLinks = rich ? LinkCards.links(rawText) : java.util.List.of();
      String firstUrl = foundLinks.isEmpty() ? "" : foundLinks.get(0).url();
      String siteTag = firstUrl.isEmpty() ? "" : siteLabelForUrl(firstUrl);
      String displayTitle = (!siteTag.isEmpty()) ? (alias + " · " + siteTag) : alias;
      String cleanFallbackBody = !rich ? "Nuevo mensaje cifrado"
          : (!firstUrl.isEmpty() && rawText.trim().equals(firstUrl) ? LinkCards.friendlyTitle(firstUrl) : rawText);

      java.util.function.BiConsumer<LinkCards.Preview, Boolean> postNotif = (p, silentUpdate) -> {
        try {
          Intent replyIntent=new Intent(this,ChatReplyReceiver.class).putExtra("peerId",peerId).putExtra("notificationId",notificationId);
          int flags=PendingIntent.FLAG_UPDATE_CURRENT|(android.os.Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0);
          PendingIntent reply=PendingIntent.getBroadcast(this,notificationId,replyIntent,flags);
          Notification.Action.Builder action=new Notification.Action.Builder(null,"Responder",reply).addRemoteInput(new RemoteInput.Builder("reply").setLabel("Escribí un mensaje").build());
          if(android.os.Build.VERSION.SDK_INT>=31)action.setAuthenticationRequired(true);

          String titleText = displayTitle;
          String bodyText = cleanFallbackBody;
          if (rich && p != null) {
            if (p.siteName() != null && !p.siteName().isEmpty() && !alias.equalsIgnoreCase(p.siteName())) {
              titleText = alias + " · " + p.siteName();
            }
            StringBuilder sb = new StringBuilder();
            if (p.price() != null && !p.price().isEmpty()) sb.append(p.price()).append(" · ");
            if (p.title() != null && !p.title().isEmpty()) sb.append(p.title());
            else if (p.description() != null && !p.description().isEmpty()) sb.append(p.description());
            if (sb.length() > 0) bodyText = sb.toString();
          }

          String notifTitle = Network.label(titleText);
          // Modern compact Material You notification (full-size Vía app icon on left, clean title + subtitle, crisp rounded favicon/thumb on right)
          Notification.Builder nb = new Notification.Builder(this,priorityIncoming()?"incoming-priority":"incoming-quiet")
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(0xffd5ff5f)
            .setContentTitle(notifTitle)
            .setContentText(bodyText)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(silentUpdate)
            .setAutoCancel(true)
            .addAction(action.build());

          if (rich && p != null && p.image() != null) {
            android.graphics.Bitmap rightThumb = buildNotifBadgeBitmap(p.image(), siteTag.isEmpty() ? alias : siteTag, true);
            nb.setLargeIcon(rightThumb);
            nb.setStyle(new Notification.BigPictureStyle()
              .bigPicture(p.image())
              .bigLargeIcon(p.favicon() != null ? buildNotifBadgeBitmap(p.favicon(), siteTag, false) : null)
              .setBigContentTitle(notifTitle)
              .setSummaryText(bodyText));
          } else {
            android.graphics.Bitmap rightBadge = (rich && p != null && p.favicon() != null)
                ? buildNotifBadgeBitmap(p.favicon(), siteTag, false)
                : buildNotifBadgeBitmap(null, siteTag.isEmpty() ? alias : siteTag, false);
            nb.setLargeIcon(rightBadge);
            nb.setStyle(new Notification.BigTextStyle()
              .setBigContentTitle(notifTitle)
              .bigText(bodyText));
          }
          getSystemService(NotificationManager.class).notify(notificationId, nb.build());
        } catch (Exception ignored) {}
      };

      LinkCards.Preview cached = firstUrl.isEmpty() ? null : LinkCards.cache.get(firstUrl);
      postNotif.accept(cached, false);
      if (rich && !firstUrl.isEmpty() && cached == null) {
        LinkCards.workers.execute(() -> {
          try {
            LinkCards.Preview p = LinkCards.readDiskCache(this, firstUrl);
            if (p == null) {
              p = LinkCards.fetch(firstUrl);
              if (p != null && (!p.title().isEmpty() || p.image() != null || p.favicon() != null)) {
                synchronized (LinkCards.cache) { LinkCards.cache.put(firstUrl, p); }
                LinkCards.writeDiskCache(this, firstUrl, p);
              }
            }
            if (p != null) postNotif.accept(p, true);
          } catch (Exception ignored) {}
        });
      }
    } catch(Exception e) { notifyPriority("message:"+message.optString("id"),peer.optString("name"),message.optString("text"),"Chats"); }
  }

  void notifyDownloaded(String fileId, String name) {
    try {
      int notificationId = 1000 + (("download:" + fileId).hashCode() & 0x3fffffff);
      PendingIntent open =
          PendingIntent.getActivity(
              this,
              notificationId,
              new Intent(this, MainActivity.class)
                  .putExtra("screen", "Recibidos")
                  .putExtra("attentionKey", "download:" + fileId)
                  .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP),
              PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      getSystemService(NotificationManager.class)
          .notify(
              notificationId,
              new Notification.Builder(this, "connection")
                  .setSmallIcon(R.drawable.ic_notification)
                  .setContentTitle(Network.label("Archivo recibido · Listo para abrir"))
                  .setContentText(name)
                  .setVisibility(Notification.VISIBILITY_PRIVATE)
                  .setContentIntent(open)
                  .setAutoCancel(true)
                  .build());
    } catch (Exception ignored) {
    }
  }

  void dismissTransfer(String id) {
    JSONObject t = transfers.get(id);
    if (t != null && List.of("completed", "failed", "cancelled").contains(t.optString("status"))) {
      put(t, "dismissed", true);
      clearIncomingNotification("file:" + id);
      changed();
    }
  }

  final ConcurrentHashMap<String, JSONObject> remoteApprovals = new ConcurrentHashMap<>();

  synchronized void changed() {
    revision++;
    // The v2 screen only refreshes when told: a message that arrives in the background must show up without a reload.
    WebAppActivity.notifyCoreChanged();
  }

  JSONObject receiveRemoteApprovalOffer(JSONObject peer, JSONObject p) throws Exception {
    if (peer == null || p == null || p.optString("id").trim().isEmpty()) throw new IOException("Oferta de aprobación inválida.");
    long expiresAt = p.optLong("expiresAt", 0);
    if (expiresAt <= System.currentTimeMillis()) return new JSONObject().put("ok", true).put("expired", true);
    String id = clean(p.optString("id"), 80);
    JSONObject entry = new JSONObject()
      .put("id", id)
      .put("originPeerId", peer.optString("id"))
      .put("originPeerName", peer.optString("name", "Equipo vinculado"))
      .put("agentName", clean(p.optString("agentName", "Agente"), 60))
      .put("kind", p.optString("kind").equals("share") ? "share" : "operation")
      .put("action", clean(p.optString("action"), 60))
      .put("label", clean(p.optString("label", "Operación de agente"), 140))
      .put("details", p.optJSONArray("details") != null ? p.optJSONArray("details") : new JSONArray())
      .put("expiresAt", expiresAt);
    remoteApprovals.put(peer.optString("id") + ":" + id, entry);
    changed();
    return new JSONObject().put("ok", true).put("id", id);
  }

  JSONObject resolveRemoteApproval(String originPeerId, String id, String decision, String totpCode) throws Exception {
    JSONObject originPeer = peer(originPeerId);
    if (originPeer == null) throw new IOException("Equipo de origen no vinculado.");
    if (!"accept".equals(decision) && !"reject".equals(decision)) throw new IOException("Indicá accept o reject.");
    long resolvedAt = System.currentTimeMillis();
    String deviceId = identity.me.optString("id");
    String sig = identity.sign("via.approval.v1|" + id + "|" + decision + "|" + resolvedAt + "|" + deviceId);
    JSONObject body = new JSONObject()
      .put("id", id)
      .put("decision", decision)
      .put("resolvedAt", resolvedAt)
      .put("deviceId", deviceId)
      .put("signature", sig);
    if (totpCode != null && !totpCode.trim().isEmpty()) body.put("totpCode", totpCode.trim());
    JSONObject res = remoteChat.paired(originPeer, "/peer/approval/resolve", "POST", body, false);
    remoteApprovals.remove(originPeerId + ":" + id);
    changed();
    return new JSONObject().put("ok", true).put("id", id).put("decision", decision).put("remote", res);
  }

  static String message(Exception e) {
    return e.getMessage() == null ? "La operación no pudo completarse." : e.getMessage();
  }

  // Device sync (docs/sync.md §4): the log lives in its own Keystore-sealed file so identity.enc stays small.
  private DeviceSync.Host syncHost() throws Exception {
    JSONObject loaded = identity.readSealed("sync.enc");
    syncState = loaded != null ? loaded : new JSONObject();
    final String me = RemoteCrypto.address(identity.me.getString("publicKey"));
    return new DeviceSync.Host() {
      public Object lock() { return ViaService.this; }
      public JSONObject state() { return identity.state; }
      public JSONObject sync() { return syncState; }
      public String me() { return me; }
      public void saveState() throws Exception { identity.save(); }
      public void saveSync() throws Exception { identity.saveSealed("sync.enc", syncState.toString()); }
      public void changed() { ViaService.this.changed(); }
      public JSONObject request(JSONObject peer, String op, JSONObject body) throws Exception { return remoteChat.request(peer, op, body); }
      public boolean online() { return remoteChat != null && "online".equals(remoteChat.status); }
      public long lastSeen(String id) { return remoteChat == null ? 0 : remoteChat.routes.getOrDefault(id, 0L); }
      public void addPerson(String nick) { Account a = account; if (a != null) work.execute(() -> a.addPersonFromDirectory(nick)); }
      public void dropPeer(String id) throws Exception { revoke(id); }
      public void async(Runnable r) { work.execute(r); }
      public void deposit(JSONObject peer, String op, JSONObject body) throws Exception { Mailbox m = mailbox; if (m == null) throw new java.io.IOException("Buzón no disponible."); m.deposit(peer, op, body); }
      public long now() { return System.currentTimeMillis(); }
      public void groupsResend() { Groups g = groups; if (g != null) g.soon(); }
      public void channelSync(String localId) {
        work.execute(() -> {
          Channels c = channels;
          if (c == null) return;
          JSONObject ch;
          synchronized (ViaService.this) { JSONArray all = identity.state.optJSONArray("channels"); ch = all == null || product == null ? null : product.find(all, localId); }
          if (ch != null && ch.has("remote")) c.sync(ch);
        });
      }
    };
  }

  // Groups (docs/groups.md): the module only sees the state, the mailbox, the relay and the directory through this.
  private Groups.Host groupsHost() {
    return new Groups.Host() {
      public Object lock() { return ViaService.this; }
      public JSONObject state() { return identity.state; }
      public void changed() {
        synchronized (ViaService.this) {
          try { identity.save(); } catch (Exception ignored) {}
        }
        ViaService.this.changed();
      }
      public JSONObject accountMap(String nick) throws Exception {
        Account a = account;
        if (a == null) throw new java.io.IOException("Servicio local iniciando, reintentá en un segundo.");
        return a.accountMap(nick);
      }
      public String devicePublicKey() { return identity.me.optString("publicKey"); }
      public org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters signingKey() { return identity.signing; }
      public JSONObject directory(String nick) { Account a = account; return a == null ? null : a.directoryUser(nick); }
      public void deposit(JSONObject device, String op, JSONObject body) throws Exception {
        Mailbox m = mailbox;
        if (m == null) throw new java.io.IOException("Buzón no disponible.");
        m.deposit(device, op, body);
      }
      public JSONObject groupCall(JSONObject frame) throws Exception {
        RemoteChat rc = remoteChat;
        if (rc == null) throw new java.io.IOException("El puente remoto no está disponible.");
        return rc.groupCall(frame);
      }
      public boolean online() { return remoteChat != null && "online".equals(remoteChat.status); }
      public boolean groupsCap() { return remoteChat != null && remoteChat.groupsCap; }
      public String alias() { return chat != null ? chat.alias() : identity.me.optString("name"); }
      public boolean isOwn(JSONObject peer) { return People.isOwn(identity.state, peer); }
      public void incoming(String kind, String peerId, String title, String body) { notifyIncoming(title, body, "Chats"); }
    };
  }

  /** '@nick' → that person's best device (online first), like owner-actions.js for device actions. */
  synchronized JSONObject bestDevice(String conv) {
    long cutoff = System.currentTimeMillis() - 90000;
    return People.bestDevice(identity.state, conv, p -> {
      JSONObject pr = presence.get(p.optString("id"));
      return (pr != null && "online".equals(pr.optString("status"))) || (remoteChat != null && remoteChat.routes.getOrDefault(p.optString("id"), 0L) > cutoff);
    });
  }

  synchronized boolean twoFactor() {
    return identity != null && identity.state.has("totp");
  }

  synchronized JSONArray peers() {
    return identity.state.optJSONArray("peers");
  }

  synchronized JSONArray files() {
    return identity.state.optJSONArray("files");
  }

  synchronized JSONObject peer(String id) {
    JSONArray a = peers();
    for (int i = 0; i < a.length(); i++)
      if (id.equals(a.optJSONObject(i).optString("id"))) return a.optJSONObject(i);
    return null;
  }

  /** My invite link (https://via-p2p[-staging].pages.dev/@nick), or "" while I have no @nick in the directory. */
  String inviteUrl() {
    // Test-network invite links point at the staging site.
    String env = Network.CANARY ? "staging" : "production";
    String nick;
    synchronized (this) {
      nick = identity == null ? "" : People.myNick(identity.state);
    }
    return InviteLink.url(env, nick);
  }

  synchronized void savePeer(JSONObject p) throws Exception {
    String pid = p.optString("id");
    if (pid.isEmpty() || pid.startsWith("@")) throw new IOException("Identificador de equipo inválido.");
    // An id that already belongs to another key is a takeover attempt, never an update (security review C2/H5).
    if (PeerTrust.takeover(peers(), pid, p.optString("publicKey"))) throw new IOException("Ya hay otro equipo con ese identificador.");
    JSONArray old = peers(), next = new JSONArray();
    for (int i = 0; i < old.length(); i++)
      if (!old.getJSONObject(i).getString("id").equals(p.getString("id")))
        next.put(old.getJSONObject(i));
    next.put(p);
    identity.state.put("peers", next);
    identity.state.getJSONObject("chatPreferences").remove(p.getString("id"));
    identity.save();
    changed();
  }

  synchronized void revoke(String id) throws Exception {
    if (channels != null) channels.revokePeer(id);
    identity.state.getJSONObject("chatPreferences").remove(id);
    JSONArray old = peers(), next = new JSONArray();
    for (int i = 0; i < old.length(); i++)
      if (!old.getJSONObject(i).getString("id").equals(id)) next.put(old.getJSONObject(i));
    identity.state.put("peers", next);
    identity.save();
    for (JSONObject t : transfers.values())
      if (t.optString("peerId").equals(id)) cancel(t.optString("id"));
    changed();
  }

  synchronized void rename(String name) throws Exception {
    String n = clean(name, 60);
    if (n.isEmpty()) throw new IOException("Escribí un nombre.");
    identity.me.put("name", n);
    identity.state.put("name", n);
    identity.save();
    announce();
    changed();
  }

  synchronized void setUserNick(String nick) throws Exception {
    identity.setUserNick(nick);
    announce();
    if (identity.nearbyDiscoveryEnabled()) syncRelayNearby(true, true);
    changed();
  }

  synchronized void setNearbyAreaEnabled(boolean enabled) throws Exception {
    boolean was = identity.nearbyAreaEnabled();
    identity.setNearbyAreaEnabled(enabled);
    if (was && !enabled) areaLeavePending = true;
    if (identity.nearbyDiscoveryEnabled()) syncRelayNearby(true, true);
    changed();
  }

  synchronized void setNearbyDiscoveryEnabled(boolean enabled) throws Exception {
    identity.setNearbyDiscoveryEnabled(enabled);
    if (enabled) {
      if (discovery == null) startDiscovery();
      announce();
      syncRelayNearby(true, true);
      info = "Disponible en tu red";
    } else {
      if (discovery != null) {
        try { discovery.close(); } catch (Exception ignored) {}
        discovery = null;
      }
      if (multicast != null && multicast.isHeld()) {
        try { multicast.release(); } catch (Exception ignored) {}
      }
      nearby.clear();
      syncRelayNearby(true, false);
      info = "Descubrimiento por cercanía pausado";
    }
    changed();
  }

  synchronized void enroll(String secret, String code) throws Exception {
    if (twoFactor()) throw new IOException("El autenticador ya está activado.");
    long now = System.currentTimeMillis() / 30000, matched = -1;
    for (long s = now - 1; s <= now + 1; s++)
      if (Identity.totp(secret, s).equals(code)) matched = s;
    if (matched < 0) throw new IOException("El código no coincide. Revisá el reloj del teléfono.");
    identity.state.put("totp", secret).put("lastStep", matched);
    identity.save();
    changed();
  }

  synchronized void addFile(JSONObject f) throws Exception {
    if (f.optString("folder").equals("received")) f.put("receiptNoticePending", !f.optBoolean("autoReceived"));
    JSONArray previous = files();
    JSONArray next = new JSONArray(previous.toString());
    next.put(f);
    identity.state.put("files", next);
    try {
      identity.save();
    } catch (Exception error) {
      identity.state.put("files", previous);
      throw error;
    }
    if (product != null) product.audit("Archivo guardado", f.optString("name"), "Vos");
    changed();
  }

  File filePath(JSONObject f) {
    return new File(getFilesDir(), f.optString("folder") + "/" + f.optString("id"));
  }

  synchronized void deleteFile(JSONObject f) throws Exception {
    if (channels != null) channels.cancelFile(f.optString("id"));
    for (JSONObject t : transfers.values())
      if (f.optString("id").equals(t.optString("fileId"))) cancel(t.optString("id"));
    File disk = filePath(f);
    if (disk.exists() && !disk.delete()) throw new IOException("No se pudo borrar la copia.");
    JSONArray a = files(), next = new JSONArray();
    for (int i = 0; i < a.length(); i++)
      if (!a.getJSONObject(i).getString("id").equals(f.getString("id")))
        next.put(a.getJSONObject(i));
    identity.state.put("files", next);
    if (product != null) {
      product.fileDeleted(f.getString("id"));
      product.audit("Copia de Vía borrada", f.optString("name"), "Vos");
    }
    identity.save();
    changed();
  }

  JSONObject importFile(Uri uri) throws Exception {
    return importFile(getContentResolver(), uri, "personal");
  }

  JSONObject importFile(Uri uri, String channelId) throws Exception {
    return importFile(getContentResolver(), uri, channelId);
  }

  JSONObject importFile(android.content.ContentResolver resolver, Uri uri, String channelId) throws Exception {
    if (resolver == null) resolver = getContentResolver();
    if (product != null && product.channel(channelId).has("remote"))
      throw new IOException("Importá en Privado y usá Publicar en canal.");
    String name = "archivo";
    long reported = -1;
    try (Cursor cursor =
        resolver
            .query(
                uri,
                new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE},
                null,
                null,
                null)) {
      if (cursor != null && cursor.moveToFirst()) {
        int n = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME),
            s = cursor.getColumnIndex(OpenableColumns.SIZE);
        if (n >= 0) name = cursor.getString(n);
        if (s >= 0 && !cursor.isNull(s)) reported = cursor.getLong(s);
      }
    }
    if (reported > MAX_FILE) throw new IOException("El máximo por archivo es 5 GB.");
    String id = UUID.randomUUID().toString();
    File folder = new File(getFilesDir(), "outgoing");
    folder.mkdirs();
    File pendingFolder = new File(getFilesDir(), "pending");
    pendingFolder.mkdirs();
    File out = new File(pendingFolder, id);
    File completed = new File(folder, id);
    try {
      MessageDigest hash = MessageDigest.getInstance("SHA-256");
      long count = 0;
      try (InputStream in = resolver.openInputStream(uri);
          OutputStream target = new FileOutputStream(out)) {
        if (in == null) throw new IOException("No se puede abrir ese archivo.");
        byte[] buffer = new byte[65536];
        int n;
        while ((n = in.read(buffer)) != -1) {
          if (Thread.currentThread().isInterrupted())
            throw new InterruptedIOException("Importación cancelada.");
          count += n;
          if (count > MAX_FILE || folder.getUsableSpace() < 8 * 1024 * 1024)
            throw new IOException("No hay espacio suficiente o el archivo supera 5 GB.");
          hash.update(buffer, 0, n);
          target.write(buffer, 0, n);
        }
      }
      JSONObject f =
          new JSONObject()
              .put("id", id)
              .put("name", safeName(name))
              .put("size", count)
              .put("sha256", Identity.hex(hash.digest()))
              .put("folder", "outgoing")
              .put("channelId", channelId)
              .put("createdAt", System.currentTimeMillis());
      if (!out.renameTo(completed)) throw new IOException("No se pudo guardar la copia.");
      addFile(f);
      return f;
    } catch (Exception e) {
      out.delete();
      completed.delete();
      throw e;
    }
  }

  String pairInvitation(String host, String code) throws Exception {
    identity.checkTotp(code);
    pairInvites.clear();
    String secret = Identity.secret();
    long expires = System.currentTimeMillis() + 180000;
    pairInvites.put(Identity.hash(secret.getBytes(StandardCharsets.UTF_8)), expires);
    return new android.net.Uri.Builder()
        .scheme("via")
        .authority("pair")
        .appendQueryParameter("v", "1")
        .appendQueryParameter("host", host)
        .appendQueryParameter("port", identity.me.getString("port"))
        .appendQueryParameter("id", identity.me.getString("id"))
        .appendQueryParameter("pin", Identity.hash(identity.certificate.getEncoded()))
        .appendQueryParameter("invitation", secret)
        .appendQueryParameter("expires", String.valueOf(expires))
        .build()
        .toString();
  }

  void startPair(String host, int port, String code) throws Exception {
    startPair(host, port, code, null);
  }

  void startPair(String host, int port, String code, android.net.Uri invite) throws Exception {
    identity.checkTotp(code);
    JSONObject candidate = new JSONObject().put("host", host).put("port", port);
    JSONObject info = PeerClient.request(null, candidate, "/peer/info", "GET", null, null, null, null);
    validatePeer(info);
    if (!Network.same(info))
      throw new IOException(Network.CANARY ? "Ese equipo es de la red real: la red de pruebas no se vincula con él." : "Ese equipo es de la red de pruebas: no se vincula con tu cuenta real.");
    JSONObject p = trustedPeer(info); // what the other device says about itself is display/transport only (review C2)
    if (invite != null
        && (!p.getString("id").equals(invite.getQueryParameter("id"))
            || !Identity.hash(Identity.parseCert(p.getString("cert")).getEncoded())
                .equals(invite.getQueryParameter("pin"))))
      throw new IOException("La identidad no coincide con el QR. No se vinculó el equipo.");
    p.put("host", host).put("port", port);
    if (p.getString("id").equals(identity.me.getString("id")))
      throw new IOException("Ese es este mismo teléfono.");
    String nonce = Identity.secret();
    JSONObject response =
        PeerClient.request(
            null,
            p,
            "/peer/pair",
            "POST",
            new JSONObject()
                .put("peer", identity.me)
                .put("nonce", nonce)
                .put("invitation", invite == null ? null : invite.getQueryParameter("invitation")),
            null,
            null,
            null);
    JSONObject pair =
        new JSONObject()
            .put("id", response.getString("id"))
            .put("peer", p)
            .put("code", Identity.pairCode(identity.me, p, nonce))
            .put("status", "pending")
            .put("direction", "out")
            .put("confirmed", false)
            .put("expiresAt", response.getLong("expiresAt"));
    pairs.put(pair.getString("id"), pair);
    changed();
    work.execute(
        () -> {
          try {
            while (running
                && System.currentTimeMillis() < pair.getLong("expiresAt")
                && pair.optString("status").equals("pending")) {
              JSONObject status =
                  PeerClient.request(
                      null, p, "/peer/pair/" + pair.getString("id"), "GET", null, null, null, null);
              if (status.optString("status").equals("accepted")) {
                pair.put("remoteAccepted", true);
                if (pair.optBoolean("confirmed")) {
                  savePeer(p);
                  bindNickLater(p);
                  pair.put("status", "accepted");
                  changed();
                  return;
                }
              }
              if (status.optString("status").equals("rejected")) {
                pair.put("status", "rejected");
                changed();
                return;
              }
              Thread.sleep(1500);
            }
            if (pair.optString("status").equals("pending")) pair.put("status", "expired");
            changed();
          } catch (Exception e) {
            put(pair, "status", "failed");
            put(pair, "error", message(e));
            changed();
          }
        });
  }

  synchronized void confirmPair(String id, String code) throws Exception {
    JSONObject p = pairs.get(id);
    if (p == null
        || p.optLong("expiresAt") < System.currentTimeMillis()
        || !p.optString("status").equals("pending")) throw new IOException("La solicitud venció.");
    identity.checkTotp(code);
    if (p.optString("direction").equals("in")) {
      savePeer(p.getJSONObject("peer"));
      bindNickLater(p.getJSONObject("peer"));
      p.put("status", "accepted");
    } else p.put("confirmed", true);
    changed();
  }

  void rejectPair(String id) {
    JSONObject p = pairs.get(id);
    if (p != null) put(p, "status", "rejected");
    changed();
  }

  synchronized void incomingFile(JSONObject transfer) throws Exception {
    transfer.put("receiptPreparing",true);
    boolean automatic=chat!=null&&peer(transfer.optString("peerId"))!=null&&chat.prefs(transfer.optString("peerId")).optBoolean("autoReceiveFiles");
    long reserved=0;
    for(JSONObject other:transfers.values())if(other!=transfer&&other.optString("direction").equals("in")&&List.of("accepted","transferring","verifying").contains(other.optString("status")))reserved+=Math.max(0,other.optLong("size")-other.optLong("bytes"));
    if(automatic&&getFilesDir().getUsableSpace()>=reserved+transfer.optLong("size")+16*1024*1024L){
      transfer.put("autoReceived",true);
      try { accept(transfer.optString("id"));transfer.remove("receiptPreparing");if(chat!=null)chat.event(transfer);return; }
      catch(Exception error){transfer.remove("autoReceived");if(!transfer.optString("status").equals("pending"))throw error;}
    }
    transfer.remove("receiptPreparing");
    if(chat!=null)chat.event(transfer);
    if(transfer.optString("status").equals("pending"))notifyPriority("file:"+transfer.optString("id"),"Archivo entrante",transfer.optString("peerName")+" quiere enviarte "+transfer.optString("name"),"Inicio");
    changed();
  }

  synchronized void accept(String id) throws Exception {
    JSONObject t = transfers.get(id);
    if (t == null
        || !t.optString("status").equals("pending")
        || t.optLong("expiresAt") < System.currentTimeMillis())
      throw new IOException("El envío ya no está disponible.");
    if (getFilesDir().getUsableSpace() < t.optLong("size") + 16 * 1024 * 1024)
      throw new IOException("No hay espacio suficiente.");
    t.put("status", "accepted");
    clearIncomingNotification("file:" + id);
    changed();
    if (t.optString("mode").equals("pull")) receivePull(t);
  }

  void cancel(String id) {
    JSONObject t = transfers.get(id);
    if (t == null || List.of("completed", "failed", "cancelled").contains(t.optString("status")))
      return;
    put(t, "status", "cancelled");
    clearIncomingNotification("file:" + id);
    if (t.optString("mode").equals("pull"))
      work.execute(
          () -> {
            try {
              JSONObject source = peer(t.getString("peerId"));
              if (source != null)
                PeerClient.request(
                    identity,
                    source,
                    "/peer/outbox/" + t.getString("sourceId") + "/reject",
                    "POST",
                    new JSONObject(),
                    null,
                    null,
                    null);
            } catch (Exception ignored) {
            }
          });
    Future<?> job = jobs.remove(id);
    if (job != null) job.cancel(true);
    InputStream in = incomingStreams.remove(id);
    if (in != null)
      try {
        in.close();
      } catch (Exception ignored) {
      }
    changed();
  }

  android.net.Network wifiNetwork() {
    try {
      android.net.ConnectivityManager cm = getSystemService(android.net.ConnectivityManager.class);
      if (cm == null) return null;
      for (android.net.Network n : cm.getAllNetworks()) {
        android.net.NetworkCapabilities caps = cm.getNetworkCapabilities(n);
        if (caps != null && (caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET))) {
          return n;
        }
      }
    } catch (Exception ignored) {}
    return null;
  }

  JSONObject send(JSONObject f, JSONObject p) throws Exception {
    // Refresh peer LAN host/port from latest discovery if available.
    try {
      JSONObject fresh = nearby.get(p.optString("id"));
      if (fresh != null && !fresh.optString("host").isEmpty() && fresh.optInt("port") > 0) {
        p.put("host", fresh.optString("host"));
        p.put("port", fresh.optInt("port"));
      }
    } catch (Exception ignored) {}
    String id = UUID.randomUUID().toString();
    JSONObject t =
        new JSONObject()
            .put("id", id)
            .put("fileId", f.getString("id"))
            .put("peerId", p.getString("id"))
            .put("peerName", p.getString("name"))
            .put("direction", "out")
            .put("name", f.getString("name"))
            .put("size", f.getLong("size"))
            .put("bytes", 0)
            .put("status", "pending");
    t.put("createdAt", System.currentTimeMillis());
    transfers.put(id, t);
    keepAwake();
    if (chat != null) chat.event(t);
    changed();
    Future<?> future =
        work.submit(
            () -> {
              try {
                JSONObject offer =
                    remoteChat.paired(
                        p,
                        "/peer/offer",
                        "POST",
                        new JSONObject()
                            .put("name", f.getString("name"))
                            .put("size", f.getLong("size"))
                            .put("sha256", f.getString("sha256")),
                        false);
                t.put("route", offer.optString("via", "local"));
                long end = System.currentTimeMillis() + 5 * 60000;
                while (running && System.currentTimeMillis() < end) {
                  if (Thread.currentThread().isInterrupted()
                      || t.optString("status").equals("cancelled"))
                    throw new InterruptedIOException();
                  JSONObject result = remoteChat.paired(p, "/peer/offer/"+offer.getString("id"), "GET", null, offer.optString("via").equals("relay"));
                  if (result.optString("status").equals("accepted")) {
                    t.put("status", "transferring");
                    if (chat != null) chat.event(t);
                    changed();
                    if (offer.optString("via").equals("relay")) remoteChat.upload(p, offer.getString("id"), filePath(f), n -> put(t, "bytes", n));
                    else PeerClient.request(
                        identity,
                        p,
                        "/peer/upload/" + offer.getString("id"),
                        "POST",
                        null,
                        filePath(f),
                        f.getString("sha256"),
                        n -> {
                          put(t, "bytes", n);
                        },
                        java.util.Collections.emptyMap(),
                        wifiNetwork());
                    t.put("status", "completed");
                    if (chat != null) chat.event(t);
                    changed();
                    return;
                  }
                  if (List.of("cancelled", "expired", "failed")
                      .contains(result.optString("status")))
                    throw new IOException("El destinatario rechazó el envío o el permiso venció.");
                  Thread.sleep(1000);
                }
                throw new IOException("El destinatario no aceptó en 5 minutos.");
              } catch (Exception e) {
                if (!t.optString("status").equals("cancelled")) {
                  put(t, "status", "failed");
                  put(t, "error", message(e));
                  try { if (chat != null) chat.event(t); } catch (Exception ignored) {}
                }
                changed();
              } finally {
                jobs.remove(id);
                releaseAwake();
              }
            });
    jobs.put(id, future);
    return t;
  }

  private void startDiscovery() {
    try {
      int udpPort = DISCOVERY_PORT;
      String mcastGroup = DISCOVERY_GROUP;
      String expectedApp = DISCOVERY_APP;
      WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
      multicast = wifi.createMulticastLock("via-discovery");
      multicast.setReferenceCounted(false);
      multicast.acquire();
      discovery = new MulticastSocket(null);
      discovery.setReuseAddress(true);
      discovery.bind(new InetSocketAddress(udpPort));
      discovery.setTimeToLive(1);
      discovery.setBroadcast(true);
      int joined = 0;
      for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!network.isUp() || network.isLoopback()) continue;
        try {
          discovery.joinGroup(new InetSocketAddress(mcastGroup, udpPort), network);
          joined++;
        } catch (Exception ignored) {
        }
      }
      if (joined == 0) discovery.joinGroup(InetAddress.getByName(mcastGroup));
      clock.execute(
          () -> {
            byte[] buffer = new byte[1200];
            while (running) {
              try {
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                discovery.receive(packet);
                if (packet.getLength() > 1024) continue;
                JSONObject p =
                    new JSONObject(
                        new String(
                            packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8));
                if (!p.optString("app").equals(expectedApp)
                    || p.optString("id").equals(identity.me.optString("id"))
                    || p.optString("id").isEmpty()
                    || p.optString("id").length() > 60
                    || p.optInt("port") < 1
                    || p.optInt("port") > 65535) continue;
                // A device of the other network (real or test) is never listed (docs/test-network.md).
                if (!Network.same(p)) continue;
                if (nearby.size() >= 100 && !nearby.containsKey(p.optString("id"))) continue;
                p.put("name", clean(p.optString("name"), 60));
                p.put("handle", clean(p.optString("handle"), 32));
                p.put("person", clean(p.optString("person"), 60));
                p.put("source", "lan");
                p.put("host", packet.getAddress().getHostAddress());
                p.put("seenAt", System.currentTimeMillis());
                JSONObject previous = nearby.put(p.getString("id"), p);
                boolean visibleChange =
                    previous == null
                        || !previous.optString("name").equals(p.optString("name"))
                        || !previous.optString("host").equals(p.optString("host"))
                        || !previous.optString("platform").equals(p.optString("platform"))
                        || previous.optInt("port") != p.optInt("port");
                synchronized (ViaService.this) {
                  JSONObject known = peer(p.getString("id"));
                  if (known != null) probePeer(known);
                }
                if (visibleChange) changed();
              } catch (Exception e) {
                if (!running) return;
              }
            }
          });
    } catch (Exception e) {
      info = "Descubrimiento no disponible · Usá la dirección del equipo";
      changed();
    }
  }

  void announce() {
    try {
      if (identity == null || !identity.nearbyDiscoveryEnabled() || discovery == null) return;
      int udpPort = DISCOVERY_PORT;
      String mcastGroup = DISCOVERY_GROUP;
      byte[] b =
          new JSONObject()
              .put("app", DISCOVERY_APP)
              .put("id", identity.me.getString("id"))
              .put("name", identity.me.getString("name"))
              .put("handle", identity.userNick())
              .put("person", identity.me.optString("name"))
              .put("platform", "android")
              .put("port", identity.me.getInt("port"))
              .putOpt("network", Network.CANARY ? "canary" : null)
              .toString()
              .getBytes(StandardCharsets.UTF_8);
      for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!network.isUp() || network.isLoopback()) continue;
        boolean ipv4 = false;
        for (InterfaceAddress address : network.getInterfaceAddresses())
          if (address.getAddress() instanceof Inet4Address) ipv4 = true;
        if (!ipv4) continue;
        try {
          discovery.setNetworkInterface(network);
          discovery.send(
              new DatagramPacket(b, b.length, InetAddress.getByName(mcastGroup), udpPort));
          for (InterfaceAddress address : network.getInterfaceAddresses())
            if (address.getBroadcast() != null)
              discovery.send(new DatagramPacket(b, b.length, address.getBroadcast(), udpPort));
        } catch (Exception ignored) {
        }
      }
    } catch (Exception ignored) {
    }
  }

  private void pollInbox(JSONObject peer) {
    String peerId = peer.optString("id");
    if (pollingInbox.size() >= 2
        || inboxPollAt.getOrDefault(peerId, 0L) > System.currentTimeMillis() - 2000
        || !pollingInbox.add(peerId)) return;
    inboxPollAt.put(peerId, System.currentTimeMillis());
    work.execute(
        () -> {
          try {
            JSONObject result =
                PeerClient.request(
                    identity,
                    peer,
                    "/peer/inbox",
                    "POST",
                    new JSONObject().put("peer", identity.me),
                    null,
                    null,
                    null);
            for (JSONObject transfer : transfers.values()) {
              if (transfer.optBoolean("receiptPending")
                  && transfer.optString("peerId").equals(peerId)) {
                try {
                  PeerClient.request(
                      identity,
                      peer,
                      "/peer/outbox/" + transfer.getString("sourceId") + "/receipt",
                      "POST",
                      new JSONObject().put("sha256", transfer.getString("sha256")),
                      null,
                      null,
                      null);
                  transfer.remove("receiptPending");
                } catch (Exception ignored) {
                }
              }
            }
            JSONArray setupOffers=result.optJSONArray("remoteSetup");
            if(remoteSetup!=null&&setupOffers!=null)for(int i=0;i<Math.min(20,setupOffers.length());i++)remoteSetup.receive(peer,setupOffers.getJSONObject(i));
            JSONArray incomingMessages = result.optJSONArray("messages");
            if (chat != null && incomingMessages != null && incomingMessages.length() > 0) {
              JSONArray ids = new JSONArray();
              for (int i=0;i<Math.min(50,incomingMessages.length());i++) { JSONObject message=incomingMessages.getJSONObject(i); chat.receive(peer,message); ids.put(message.optString("id")); }
              PeerClient.request(identity,peer,"/peer/chat/ack","POST",new JSONObject().put("ids",ids),null,null,null);
            }
            if(chat!=null) chat.receiveReceipts(peer.optString("id"),result.optJSONArray("receipts"));
            org.json.JSONArray offers = result.getJSONArray("offers");
            for (int i = 0; i < Math.min(5, offers.length()); i++) {
              if (transfers.values().stream()
                      .filter(
                          t ->
                              List.of("pending", "accepted", "transferring")
                                  .contains(t.optString("status")))
                      .count()
                  >= 5) break;
              JSONObject offer = offers.getJSONObject(i);
              if (!offer.optString("id").matches("[A-Za-z0-9-]{1,100}")
                  || !offer.optString("sha256").matches("[a-f0-9]{64}")
                  || offer.optLong("size", -1) < 0
                  || offer.optLong("size") > MAX_FILE
                  || offer.optLong("expiresAt") <= System.currentTimeMillis()) continue;
              String id = "pull:" + peerId + ":" + offer.getString("id");
              JSONObject incoming =
                  new JSONObject(offer.toString())
                      .put("id", id)
                      .put("sourceId", offer.getString("id"))
                      .put("peerId", peerId)
                      .put("peerName", peer.optString("name"))
                      .put("direction", "in")
                      .put("status", "pending")
                      .put("bytes", 0)
                      .put("mode", "pull");
              incoming.put("receiptPreparing",true);
              if (transfers.putIfAbsent(id, incoming) == null) {
                incomingFile(incoming);
              }
            }
          } catch (Exception ignored) {
          } finally {
            pollingInbox.remove(peerId);
          }
        });
  }

  private void receivePull(JSONObject transfer) {
    String id = transfer.optString("id");
    Future<?> future =
        work.submit(
            () -> {
              keepAwake();
              javax.net.ssl.HttpsURLConnection connection = null;
              File temporary =
                  new File(new File(getFilesDir(), "pending"), UUID.randomUUID().toString());
              String fileId = UUID.randomUUID().toString();
              File directory = new File(getFilesDir(), "received"),
                  completed = new File(directory, fileId);
              boolean committed = false;
              try {
                JSONObject source = peer(transfer.getString("peerId"));
                if (source == null) throw new IOException("Equipo desvinculado.");
                connection =
                    PeerClient.openDownload(
                        identity, source, "/peer/outbox/" + transfer.getString("sourceId"));
                if (connection.getResponseCode() != 200
                    || connection.getContentLengthLong() != transfer.getLong("size"))
                  throw new IOException("El envío ya no está disponible.");
                put(transfer, "status", "transferring");
                changed();
                MessageDigest hash = MessageDigest.getInstance("SHA-256");
                long remaining = transfer.getLong("size");
                try (InputStream in = connection.getInputStream();
                    OutputStream out = new FileOutputStream(temporary)) {
                  incomingStreams.put(id, in);
                  byte[] buffer = new byte[65536];
                  while (remaining > 0) {
                    if (!running
                        || Thread.currentThread().isInterrupted()
                        || transfer.optString("status").equals("cancelled")
                        || peer(source.getString("id")) == null)
                      throw new IOException("Transferencia cancelada.");
                    int count = in.read(buffer, 0, (int) Math.min(buffer.length, remaining));
                    if (count < 0) throw new IOException("Transferencia incompleta.");
                    out.write(buffer, 0, count);
                    hash.update(buffer, 0, count);
                    remaining -= count;
                    put(transfer, "bytes", transfer.getLong("size") - remaining);
                  }
                }
                if (!Identity.hex(hash.digest()).equals(transfer.getString("sha256")))
                  throw new IOException("La integridad SHA-256 no coincide.");
                synchronized (ViaService.this) {
                  if (peer(source.getString("id")) == null
                      || transfer.optString("status").equals("cancelled")
                      || Thread.currentThread().isInterrupted())
                    throw new IOException("Transferencia cancelada.");
                  directory.mkdirs();
                  if (!temporary.renameTo(completed))
                    throw new IOException("No se pudo guardar la copia.");
                  addFile(
                      new JSONObject()
                          .put("id", fileId)
                          .put("name", safeName(transfer.getString("name")))
                          .put("size", transfer.getLong("size"))
                          .put("sha256", transfer.getString("sha256"))
                          .put("receivedFrom", transfer.optString("peerName"))
                          .put("receivedFromId", transfer.optString("peerId"))
                          .put("receivedAt", System.currentTimeMillis())
                          .put("transferId", transfer.optString("id"))
                          .put("autoReceived", transfer.optBoolean("autoReceived"))
                          .put("receivedVia", "Directa entre equipos · TLS verificado")
                          .put("folder", "received")
                          .put("channelId", "personal")
                          .put("createdAt", System.currentTimeMillis()));
                  committed = true;
                }
                put(transfer, "fileId", fileId);
                put(transfer, "status", "completed");
                changed();
                try {
                  PeerClient.request(
                      identity,
                      source,
                      "/peer/outbox/" + transfer.getString("sourceId") + "/receipt",
                      "POST",
                      new JSONObject().put("sha256", transfer.getString("sha256")),
                      null,
                      null,
                      null);
                } catch (Exception ignored) {
                  put(transfer, "receiptPending", true);
                }
                notifyDownloaded(fileId, transfer.optString("name"));
              } catch (Exception error) {
                if (!transfer.optString("status").equals("cancelled")) {
                  put(transfer, "status", "failed");
                  put(transfer, "error", message(error));
                }
                changed();
              } finally {
                temporary.delete();
                if (!committed) completed.delete();
                incomingStreams.remove(id);
                jobs.remove(id);
                if (connection != null) connection.disconnect();
                releaseAwake();
              }
            });
    jobs.put(id, future);
  }

  void probePeer(JSONObject peer) {
    String id = peer.optString("id");
    JSONObject previous = presence.get(id);
    if (!running
        || probing.size() >= 2
        || previous != null && previous.optLong("checkedAt") > System.currentTimeMillis() - 8000
        || !probing.add(id)) return;
    work.execute(
        () -> {
          try {
            JSONObject candidate = new JSONObject(peer.toString());
            JSONObject announced = nearby.get(id);
            if (announced != null
                && announced.optLong("seenAt") > System.currentTimeMillis() - 30000)
              candidate
                  .put("host", announced.optString("host"))
                  .put("port", announced.optInt("port"));
            JSONObject remote =
                PeerClient.request(null, candidate, "/peer/info", "GET", null, null, null, null);
            if (!id.equals(remote.optString("id"))
                || !peer.optString("publicKey").equals(remote.optString("publicKey")))
              throw new IOException("La identidad cambió.");
            synchronized (ViaService.this) {
              if (peer(id) != null) {
                peer.put("host", candidate.optString("host")).put("port", candidate.optInt("port"));
                if (remote.has("chatAlias") && !remote.optString("chatAlias").isEmpty()) peer.put("chatAlias", remote.optString("chatAlias"));
                if (remote.has("name") && !remote.optString("name").isEmpty()) peer.put("name", remote.optString("name"));
              }
            }
            JSONObject current =
                new JSONObject()
                    .put("status", "online")
                    .put("checkedAt", System.currentTimeMillis());
            presence.put(id, current);
            if (previous == null || !previous.optString("status").equals("online")) changed();
          } catch (Exception error) {
            JSONObject current = new JSONObject();
            put(current, "status", "offline");
            put(current, "checkedAt", System.currentTimeMillis());
            put(
                current,
                "error",
                "Sin respuesta. Abrí Vía en ese equipo y revisá Wi-Fi, permiso de red local y"
                    + " firewall.");
            presence.put(id, current);
            if (previous == null || !previous.optString("status").equals("offline")) changed();
          } finally {
            probing.remove(id);
          }
        });
  }

  volatile boolean uiActive = false;
  private volatile java.util.concurrent.ScheduledFuture<?> nextTickFuture;

  void setUiActive(boolean active) {
    uiActive = active;
    if (active) triggerTick();
  }

  void triggerTick() {
    if (!running) return;
    try {
      java.util.concurrent.ScheduledFuture<?> prev = nextTickFuture;
      if (prev != null) prev.cancel(false);
      nextTickFuture = clock.schedule(this::tickLoop, 0, TimeUnit.MILLISECONDS);
    } catch (Exception ignored) {}
  }

  private long nextTickIntervalMs() {
    if (uiActive) return 2000L;
    for (JSONObject t : transfers.values()) {
      String st = t.optString("status");
      if ("pending".equals(st) || "accepted".equals(st) || "transferring".equals(st)) return 2000L;
    }
    for (JSONObject p : pairs.values()) {
      if ("pending".equals(p.optString("status"))) return 2000L;
    }
    if (remoteChat != null && remoteChat.settings().optBoolean("enabled") && !"online".equals(remoteChat.status)) {
      return 5000L;
    }
    return 30000L;
  }

  private void tickLoop() {
    if (!running) return;
    tick();
    try {
      nextTickFuture = clock.schedule(this::tickLoop, nextTickIntervalMs(), TimeUnit.MILLISECONDS);
    } catch (Exception ignored) {}
  }

  private String localIpv4() {
    try {
      for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!network.isUp() || network.isLoopback()) continue;
        for (InterfaceAddress ia : network.getInterfaceAddresses()) {
          if (ia.getAddress() instanceof Inet4Address && !ia.getAddress().isLoopbackAddress()) {
            return ia.getAddress().getHostAddress();
          }
        }
      }
    } catch (Exception ignored) {}
    return "";
  }

  void syncRelayNearby(boolean force, boolean discoverable) {
    if (!running || identity == null || remoteChat == null) return;
    if (discoverable && !identity.nearbyDiscoveryEnabled()) return;
    long now = System.currentTimeMillis();
    if (!force && (relayNearbyBusy || now - lastRelayNearbyAt < 20000L)) return;
    relayNearbyBusy = true;
    lastRelayNearbyAt = now;
    work.execute(() -> {
      try {
        JSONObject cfg = remoteChat.settings();
        // This network's relay only: the configured one, or the network's default while none is set.
        boolean configured = !cfg.optString("endpoint", "").isEmpty() && !cfg.optString("accessKey", "").isEmpty();
        if (configured && !Network.allowed(cfg.optString("endpoint"))) return;
        String endpoint = configured ? cfg.optString("endpoint") : Network.relay();
        String accessKey = configured ? cfg.optString("accessKey") : Network.key(this, false);
        String myId = identity.me.getString("id");
        String myNick = identity.userNick();
        String myName = identity.me.optString("name", android.os.Build.MODEL);
        JSONObject payload = new JSONObject().put("id", myId).put("discoverable", discoverable);
        // Leaving: the public key lets the relay drop this phone from its area list too (infra/relay/nearby.js).
        if (!discoverable) payload.put("publicKey", identity.me.getString("publicKey"));
        if (discoverable) {
          payload
              .put("nick", myNick)
              .put("handle", myNick)
              .put("person", myName)
              .put("name", myName)
              .put("device", myName)
              .put("platform", "android")
              .put("publicKey", identity.me.getString("publicKey"))
              .put("host", localIpv4())
              .put("port", identity.me.optInt("port", 47437));
          // Area mode: the relay also lists name, @nick and public key (never the LAN address) to people within about
          // 70 km who turned it on too. Sent only while it is on; once after it is turned off, to leave at once.
          if (identity.nearbyAreaEnabled()) payload.put("area", true);
          else if (areaLeavePending) payload.put("leaveArea", true);
        }
        Request req = new Request.Builder()
            .url(endpoint.replaceAll("/+$", "") + "/v1/web/nearby")
            .header("Authorization", "Bearer " + accessKey)
            .post(RequestBody.create(payload.toString(), MediaType.get("application/json; charset=utf-8")))
            .build();
        try (Response resp = remoteChat.client.newCall(req).execute()) {
          if (resp.isSuccessful() && (!discoverable || !identity.nearbyAreaEnabled())) areaLeavePending = false;
          if (!resp.isSuccessful() || resp.body() == null || !discoverable) return;
          JSONObject data = new JSONObject(resp.body().string());
          JSONArray items = data.optJSONArray("nearby");
          if (items == null) return;
          long seenAt = System.currentTimeMillis();
          boolean anyChange = false;
          Set<String> activeNetIds = new HashSet<>();
          String myPub = identity.me.optString("publicKey", "");
          for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String id = clean(item.optString("id"), 80);
            String pk = item.optString("publicKey", "").trim();
            if (id.isEmpty() || id.equals(myId) || (!myPub.isEmpty() && myPub.equals(pk))) continue;
            synchronized (ViaService.this) {
              if (peer(id) != null) continue;
            }
            activeNetIds.add(id);
            JSONObject existing = nearby.get(id);
            if (existing != null && "lan".equals(existing.optString("source"))) {
              if (existing.optString("publicKey", "").isEmpty() && !pk.isEmpty()) existing.put("publicKey", pk);
              if (existing.optString("handle", "").isEmpty() && !item.optString("handle", "").isEmpty()) existing.put("handle", clean(item.optString("handle"), 32));
              if (existing.optString("person", "").isEmpty() && !item.optString("person", "").isEmpty()) existing.put("person", clean(item.optString("person"), 60));
              continue;
            }
            JSONObject entry = new JSONObject(item.toString());
            entry.put("id", id);
            entry.put("name", clean(item.optString("person", item.optString("name", "Usuario Vía")), 60));
            entry.put("handle", clean(item.optString("handle", item.optString("nick", "")), 32));
            entry.put("person", clean(item.optString("person", ""), 60));
            entry.put("platform", clean(item.optString("platform", "web"), 20));
            entry.put("source", "network");
            entry.put("seenAt", seenAt);
            if (existing == null || !existing.optString("name").equals(entry.optString("name")) || !existing.optString("handle").equals(entry.optString("handle"))) {
              anyChange = true;
            }
            nearby.put(id, entry);
          }
          for (var e : nearby.entrySet()) {
            if ("network".equals(e.getValue().optString("source")) && !activeNetIds.contains(e.getKey())) {
              nearby.remove(e.getKey());
              anyChange = true;
            }
          }
          if (anyChange) changed();
        }
      } catch (Exception ignored) {
      } finally {
        relayNearbyBusy = false;
      }
    });
  }

  synchronized JSONObject addNearbyUser(JSONObject p) throws Exception {
    if (p == null) throw new IOException("Contacto cercano inválido.");
    String rawPk = p.optString("publicKey", "").trim();
    String bodyB64 = rawPk.replaceAll("-----[^-]+-----", "").replaceAll("\\s", "");
    if (bodyB64.isEmpty()) throw new IOException("El contacto cercano no publicó su clave pública.");
    byte[] der = android.util.Base64.decode(bodyB64, android.util.Base64.DEFAULT);
    Object parsedKey = org.bouncycastle.crypto.util.PublicKeyFactory.createKey(der);
    if (!(parsedKey instanceof org.bouncycastle.crypto.params.Ed25519PublicKeyParameters)) {
      throw new IOException("Clave Ed25519 inválida.");
    }
    String pem = Identity.pem("PUBLIC KEY", der);
    String fp = Identity.hash(der);
    String id = clean(p.optString("id"), 80);
    if (id.isEmpty()) id = fp.substring(0, 24);
    if (id.equals(identity.me.optString("id")) || pem.equals(identity.me.optString("publicKey"))) {
      throw new IOException("No podés agregarte a vos mismo.");
    }
    String handle = clean(p.optString("handle", p.optString("nick", "")).replaceFirst("^@+", "").toLowerCase(Locale.ROOT), 32).replaceAll("[^a-z0-9._-]", "");
    String person = clean(p.optString("person", p.optString("name", "")), 60);
    String displayName = !person.isEmpty() ? person : (!handle.isEmpty() ? "@" + handle : "Usuario Vía");
    // The same key already is a contact: keep that record (a nearby offer never replaces a key or an identity).
    JSONArray all = peers();
    for (int i = 0; i < all.length(); i++) {
      JSONObject existing = all.optJSONObject(i);
      if (existing == null || !PeerTrust.sameKey(existing.optString("publicKey"), pem)) continue;
      if (existing.optJSONObject("chatIdentity") == null && (!handle.isEmpty() || !person.isEmpty())) {
        JSONObject ci = new JSONObject();
        if (!handle.isEmpty()) ci.put("handle", handle);
        if (!person.isEmpty()) ci.put("person", person);
        existing.put("chatIdentity", ci);
        identity.save();
        changed();
      }
      if (existing.optJSONObject("via") == null && !handle.isEmpty() && account != null) account.bindVerifiedNickLater(existing.optString("id"), handle);
      nearby.remove(id);
      return existing;
    }
    // Whitelisted fields only: never ownDevice, via or relay settings from a nearby record (security review C2).
    JSONObject raw = new JSONObject()
        .put("id", id)
        .put("name", displayName)
        .put("chatAlias", displayName)
        .put("platform", clean(p.optString("platform", "web"), 20))
        .put("host", clean(p.optString("host", ""), 64))
        .put("port", p.optInt("port", 0))
        .put("publicKey", pem)
        .put("fingerprint", fp);
    if (!handle.isEmpty() || !person.isEmpty()) {
      JSONObject ci = new JSONObject();
      if (!handle.isEmpty()) ci.put("handle", handle);
      if (!person.isEmpty()) ci.put("person", person);
      raw.put("chatIdentity", ci);
    }
    JSONObject peer;
    try {
      peer = PeerTrust.clean(raw, all);
    } catch (AccountCrypto.Failure f) {
      throw new IOException(f.getMessage());
    }
    if (p.optBoolean("anonymous")) peer.put("anonymous", true);
    peer.put("addedAt", System.currentTimeMillis());
    savePeer(peer);
    nearby.remove(id);
    if (!handle.isEmpty() && account != null) account.bindVerifiedNickLater(id, handle);
    if (remoteChat != null) {
      // Relay settings come from this device's own configuration (or Vía's default), never from the peer record.
      if (remoteChat.settings().optString("endpoint").isEmpty()) {
        // Vía Pruebas fetches the staging key once (network): never on the caller's thread.
        if (Network.keyNow(this).isEmpty()) work.execute(() -> { try { remoteChat.useDefault(); } catch (Exception e) { android.util.Log.w("Via", "useDefault", e); } });
        else remoteChat.useDefault();
      }
      else remoteChat.tick();
    }
    changed();
    return peer;
  }

  private void tick() {
    try {
      if (identity != null && identity.nearbyDiscoveryEnabled()) {
        announce();
        syncRelayNearby(false, true);
      }
      if (product != null) product.tick();
      if (channels != null) channels.tick();
      if (remoteChat != null) remoteChat.tick();
      if (account != null) account.tick();
      if (chat != null) chat.tick();
      if (deviceSync != null) deviceSync.tick();
      if (groups != null) groups.tick();
      for (int i = 0; i < peers().length(); i++) {
        JSONObject linked = peers().optJSONObject(i);
        probePeer(linked);
        pollInbox(linked);
      }
      long now = System.currentTimeMillis();
      if (nearby.entrySet().removeIf(e -> e.getValue().optLong("seenAt") < now - ("network".equals(e.getValue().optString("source")) ? 65000L : 30000L))) changed();
      nonces.entrySet().removeIf(e -> e.getValue() < now - 120000);
      for (JSONObject pair : pairs.values()) {
        if (pair.optString("status").equals("pending") && pair.optLong("expiresAt") < now) {
          pair.put("status", "expired");
          changed();
        }
      }
      if (pairs.entrySet().removeIf(e -> e.getValue().optLong("expiresAt") < now - 60000))
        changed();
      for (JSONObject t : transfers.values())
        if (t.optLong("expiresAt", Long.MAX_VALUE) < now
            && List.of("pending", "accepted").contains(t.optString("status"))) {
          t.put("status", "cancelled");
          changed();
        }
      if (transfers.size() > 100)
        for (var e : transfers.entrySet())
          if (List.of("completed", "failed", "cancelled")
              .contains(e.getValue().optString("status"))) transfers.remove(e.getKey());
      synchronized (rates) {
        rates.entrySet().removeIf(e -> e.getValue()[0] < now - 60000);
      }
    } catch (Exception ignored) {
    }
  }

  static void put(JSONObject p, String key, Object value) {
    try {
      p.put(key, value);
    } catch (Exception ignored) {
    }
  }

  static String clean(String s, int n) {
    return s.replaceAll("[\\p{Cntrl}]", "")
        .trim()
        .substring(0, Math.min(s.replaceAll("[\\p{Cntrl}]", "").trim().length(), n));
  }

  static String safeName(String s) {
    String name = clean(s == null ? "archivo" : s, 180).replaceAll("[<>:\"/\\\\|?*]", "_");
    return name.trim().isEmpty() || name.matches("\\.+") ? "archivo" : name;
  }

  /** core/peer-trust.js cleanRemotePeer: whitelist, no '@' ids, no takeover of an id held by another key. */
  private JSONObject trustedPeer(JSONObject raw) throws Exception {
    try {
      return PeerTrust.clean(raw, peers());
    } catch (AccountCrypto.Failure f) {
      throw new IOException(f.getMessage());
    }
  }

  /** via.nick only after the directory's signed map of that nick lists the peer's key. */
  private void bindNickLater(JSONObject p) {
    JSONObject ci = p == null ? null : p.optJSONObject("chatIdentity");
    if (ci != null && account != null) account.bindVerifiedNickLater(p.optString("id"), ci.optString("handle"));
  }

  private void validatePeer(JSONObject p) throws Exception {
    if (p.getString("id").isEmpty()
        || p.getString("id").length() > 60
        || p.getString("publicKey").length() > 1024
        || p.getString("cert").length() > 8192
        || p.getInt("port") < 1
        || p.getInt("port") > 65535) throw new IOException("Identidad de equipo inválida.");
    Identity.parseCert(p.getString("cert"));
    org.bouncycastle.crypto.params.AsymmetricKeyParameter key =
        org.bouncycastle.crypto.util.PublicKeyFactory.createKey(
            android.util.Base64.decode(
                p.getString("publicKey").replaceAll("-----[^-]+-----|\\s", ""),
                android.util.Base64.DEFAULT));
    if (!(key instanceof org.bouncycastle.crypto.params.Ed25519PublicKeyParameters))
      throw new IOException("Clave de firma inválida.");
  }

  void rate(String key, int max) throws Exception {
    synchronized (rates) {
      long now = System.currentTimeMillis();
      long[] v = rates.get(key);
      if (v == null || v[0] < now - 60000) {
        if (rates.size() > 1000) throw new IOException("Demasiadas conexiones.");
        v = new long[] {now, 0};
        rates.put(key, v);
      }
      if (++v[1] > max) throw new IOException("Demasiados intentos. Esperá un minuto.");
    }
  }

  private byte[] read(NanoHTTPD.IHTTPSession s, int max) throws Exception {
    long length = Long.parseLong(s.getHeaders().getOrDefault("content-length", "0"));
    if (length < 0 || length > max) throw new IOException("Solicitud demasiado grande.");
    byte[] b = Identity.readUpTo(s.getInputStream(), (int) length);
    if (b.length != length) throw new IOException("Solicitud incompleta.");
    return b;
  }

  private JSONObject authenticate(NanoHTTPD.IHTTPSession s) throws Exception {
    Map<String, String> h = s.getHeaders();
    JSONObject p = peer(h.get("x-via-device"));
    if (p == null) throw new IOException("Dispositivo no aprobado.");
    String time = h.getOrDefault("x-via-time", ""),
        nonce = h.getOrDefault("x-via-nonce", ""),
        hash = h.getOrDefault("x-via-hash", "");
    if (!time.matches("[0-9]{13}")
        || Math.abs(System.currentTimeMillis() - Long.parseLong(time)) > 60000
        || !nonce.matches("[A-Za-z0-9_-]{20,60}")
        || !hash.matches("[a-f0-9]{64}")) throw new IOException("Solicitud vencida o inválida.");
    if (!Identity.verify(
        p.getString("publicKey"),
        s.getMethod().name() + "\n" + s.getUri() + "\n" + time + "\n" + nonce + "\n" + hash,
        h.getOrDefault("x-via-signature", ""))) throw new IOException("Firma inválida.");
    if (nonces.putIfAbsent(nonce, System.currentTimeMillis()) != null)
      throw new IOException("Solicitud repetida.");
    return p;
  }

  private final class Server extends NanoHTTPD {
    Server(int port) {
      super("0.0.0.0", port);
    }

    @Override
    public Response serve(IHTTPSession s) {
      try {
        return handle(s);
      } catch (Exception e) {
        return response(
            e instanceof PeerClient.PeerException && ((PeerClient.PeerException) e).status == 403
                ? Response.Status.FORBIDDEN
                : Response.Status.BAD_REQUEST,
            new JSONObject(Map.of("error", message(e))));
      }
    }

    private Response handle(IHTTPSession s) throws Exception {
      String path = s.getUri(), remote = s.getRemoteIpAddress();
      rate(remote, 240);
      if (path.startsWith("/s/")) return product.serveGuest(s);
      if (s.getQueryParameterString() != null) throw new IOException("Ruta inválida.");
      if (s.getMethod() == Method.GET && path.equals("/peer/info")) {
        rate("info:" + remote, 30);
        JSONObject info = new JSONObject(identity.me.toString());
        info.put("chatAlias", chat.alias());
        info.put("chatIdentity", chat.identity());
        return response(Response.Status.OK, info);
      }
      if (s.getMethod() == Method.POST && path.equals("/peer/pair")) {
        rate("pair:" + remote, 5);
        if (!twoFactor()) throw new IOException("Activá el autenticador en Android primero.");
        if (pairs.size() > 20) throw new IOException("Hay demasiadas solicitudes pendientes.");
        JSONObject body = new JSONObject(new String(read(s, 65536), StandardCharsets.UTF_8)),
            p = body.getJSONObject("peer");
        validatePeer(p);
        if (!Network.same(p)) throw new IOException("Este equipo es de otra red (real o de pruebas): no se vincula.");
        p = trustedPeer(p);
        if (p.getString("id").equals(identity.me.getString("id"))
            || !body.optString("nonce").matches("[A-Za-z0-9_-]{40,50}"))
          throw new IOException("Solicitud inválida.");
        if (body.has("invitation")) {
          String secret = body.getString("invitation");
          if (!secret.matches("[A-Za-z0-9_-]{40,50}"))
            throw new IOException("Invitación inválida.");
          Long expiry = pairInvites.remove(Identity.hash(secret.getBytes(StandardCharsets.UTF_8)));
          if (expiry == null || expiry <= System.currentTimeMillis())
            throw new IOException("El QR venció o ya se usó. Generá otro.");
        }
        p.put("host", remote).put("name", clean(p.getString("name"), 60));
        String id = Identity.secret();
        long expires = System.currentTimeMillis() + 180000;
        JSONObject pair =
            new JSONObject()
                .put("id", id)
                .put("peer", p)
                .put("direction", "in")
                .put("status", "pending")
                .put("code", Identity.pairCode(identity.me, p, body.getString("nonce")))
                .put("expiresAt", expires);
        pairs.put(id, pair);
        notifyIncoming("Nuevo equipo", p.optString("name") + " quiere vincularse.", "Equipos");
        changed();
        return response(
            Response.Status.OK, new JSONObject().put("id", id).put("expiresAt", expires));
      }
      if (s.getMethod() == Method.GET && path.startsWith("/peer/pair/")) {
        JSONObject pair = pairs.get(path.substring(11));
        if (pair == null || pair.optLong("expiresAt") < System.currentTimeMillis())
          throw new IOException("Solicitud vencida.");
        return response(
            Response.Status.OK, new JSONObject().put("status", pair.optString("status")));
      }
      JSONObject p = authenticate(s);
      if (s.getMethod() == Method.POST && path.startsWith("/peer/channels/upload/"))
        return channels.handle(s, p, new JSONObject());
      if (s.getMethod() == Method.POST && path.startsWith("/peer/upload/"))
        return upload(s, p, path.substring(13));
      JSONObject body = new JSONObject();
      if (s.getMethod() == Method.POST) {
        byte[] raw = read(s, 65536);
        if (!Identity.hash(raw).equals(s.getHeaders().get("x-via-hash")))
          throw new IOException("La solicitud fue modificada.");
        body = new JSONObject(new String(raw, StandardCharsets.UTF_8));
      }
      if (s.getMethod()==Method.POST && path.matches("/peer/remote-setup/(offer|claim|reject)")) { rate("remote-setup:"+p.optString("id"),30); return response(Response.Status.OK,remoteSetup.handle(p,path.substring(path.lastIndexOf('/')+1),body)); }
      if (path.startsWith("/peer/channels/")) return channels.handle(s, p, body);
      if (s.getMethod() == Method.POST && path.equals("/peer/message")) return response(Response.Status.OK, chat.receive(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/chat/receipts")) { chat.receiveReceipts(p.optString("id"), body.optJSONArray("receipts")); return response(Response.Status.OK, new JSONObject().put("ok",true)); }
      if (s.getMethod() == Method.POST && path.equals("/peer/chat/delete")) return response(Response.Status.OK, chat.applyRemoteDelete(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/chat/react")) return response(Response.Status.OK, chat.applyRemoteReaction(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/chat/pin")) return response(Response.Status.OK, chat.applyRemotePin(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/chat/decision-answer")) return response(Response.Status.OK, chat.applyRemoteDecisionAnswer(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/approval/offer")) return response(Response.Status.OK, receiveRemoteApprovalOffer(p, body));
      if (s.getMethod() == Method.POST && path.equals("/peer/offer")) {
        long size = body.getLong("size");
        String hash = body.getString("sha256");
        if (size < 0 || size > MAX_FILE || !hash.matches("[a-f0-9]{64}"))
          throw new IOException("Archivo inválido.");
        synchronized (ViaService.this) {
          long pending =
              transfers.values().stream()
                  .filter(
                      t ->
                          List.of("pending", "accepted", "transferring")
                              .contains(t.optString("status")))
                  .count();
          if (pending >= 5) throw new IOException("Hay demasiados envíos pendientes.");
          String id = UUID.randomUUID().toString();
          JSONObject t =
              new JSONObject()
                  .put("id", id)
                  .put("direction", "in")
                  .put("peerId", p.getString("id"))
                  .put("peerName", p.getString("name"))
                  .put("name", safeName(body.getString("name")))
                  .put("size", size)
                  .put("sha256", hash)
                  .put("status", "pending")
                  .put("bytes", 0)
                  .put("expiresAt", System.currentTimeMillis() + 300000);
          t.put("receiptPreparing",true);
          transfers.put(id, t);
          incomingFile(t);
          return response(Response.Status.OK, new JSONObject().put("id", id));
        }
      }
      if (s.getMethod() == Method.GET && path.startsWith("/peer/offer/")) {
        JSONObject t = transfers.get(path.substring(12));
        if (t == null || !t.optString("peerId").equals(p.getString("id")))
          throw new IOException("Envío no encontrado.");
        return response(
            Response.Status.OK,
            new JSONObject()
                .put(
                    "status",
                    t.optLong("expiresAt") < System.currentTimeMillis()
                            && !t.optString("status").equals("completed")
                        ? "expired"
                        : t.optString("status")));
      }
      return response(
          Response.Status.NOT_FOUND,
          new JSONObject().put("error", "Ruta no disponible en Vía Android."));
    }

    private Response upload(IHTTPSession s, JSONObject peer, String id) throws Exception {
      JSONObject t = transfers.get(id);
      synchronized (ViaService.this) {
        if (t == null
            || !t.optString("peerId").equals(peer.getString("id"))
            || !t.optString("status").equals("accepted")
            || t.optLong("expiresAt") < System.currentTimeMillis())
          throw new IOException("Envío no autorizado.");
        if (!t.getString("sha256").equals(s.getHeaders().get("x-via-hash"))
            || t.getLong("size")
                != Long.parseLong(s.getHeaders().getOrDefault("content-length", "-1")))
          throw new IOException("El archivo no coincide con el permiso.");
        t.put("status", "transferring");
        changed();
      }
      keepAwake();
      File tmpFolder = new File(getFilesDir(), "pending");
      tmpFolder.mkdirs();
      File tmp = new File(tmpFolder, id);
      InputStream in = s.getInputStream();
      incomingStreams.put(id, in);
      File finished = null;
      try {
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        long left = t.getLong("size"), total = 0;
        byte[] buf = new byte[65536];
        try (OutputStream out = new FileOutputStream(tmp)) {
          while (left > 0) {
            if (t.optString("status").equals("cancelled")
                || !running
                || Thread.currentThread().isInterrupted())
              throw new IOException("Envío cancelado.");
            int n = in.read(buf, 0, (int) Math.min(buf.length, left));
            if (n < 0) throw new IOException("El envío se interrumpió.");
            out.write(buf, 0, n);
            hash.update(buf, 0, n);
            left -= n;
            total += n;
            t.put("bytes", total);
          }
        }
        if (!Identity.hex(hash.digest()).equals(t.getString("sha256")))
          throw new IOException("El archivo recibido no supera la comprobación SHA-256.");
        synchronized (ViaService.this) {
          if (t.optString("status").equals("cancelled") || peer(peer.getString("id")) == null)
            throw new IOException("Envío cancelado.");
          String fileId = UUID.randomUUID().toString();
          File folder = new File(getFilesDir(), "received");
          folder.mkdirs();
          finished = new File(folder, fileId);
          if (!tmp.renameTo(finished)) throw new IOException("No se pudo guardar el archivo.");
          addFile(
              new JSONObject()
                  .put("id", fileId)
                  .put("folder", "received")
                  .put("channelId", "personal")
                  .put("name", t.getString("name"))
                  .put("size", t.getLong("size"))
                  .put("sha256", t.getString("sha256"))
                  .put("receivedFrom", t.optString("peerName"))
                  .put("receivedFromId", t.optString("peerId"))
                  .put("receivedAt", System.currentTimeMillis())
                  .put("transferId", t.optString("id"))
                  .put("autoReceived", t.optBoolean("autoReceived"))
                  .put("receivedVia", "Directa entre equipos · TLS verificado")
                  .put("createdAt", System.currentTimeMillis()));
          t.put("fileId", fileId).put("status", "completed");
          notifyDownloaded(fileId, t.optString("name"));
          changed();
        }
        return response(Response.Status.OK, new JSONObject().put("ok", true));
      } catch (Exception e) {
        tmp.delete();
        if (finished != null) finished.delete();
        if (!t.optString("status").equals("cancelled"))
          t.put("status", "failed").put("error", message(e));
        changed();
        throw e;
      } finally {
        incomingStreams.remove(id);
        releaseAwake();
      }
    }

    private Response response(Response.Status status, JSONObject value) {
      Response r =
          newFixedLengthResponse(status, "application/json; charset=utf-8", value.toString());
      r.addHeader("Cache-Control", "no-store");
      r.addHeader("X-Content-Type-Options", "nosniff");
      return r;
    }
  }
}
