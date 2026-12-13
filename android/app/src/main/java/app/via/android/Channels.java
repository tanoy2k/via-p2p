package app.via.android;

import fi.iki.elonen.NanoHTTPD;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class Channels {
  private final ViaService s;
  private final Product product;
  private volatile boolean polling;
  private long nextPoll;
  private final Map<String, InputStream> uploads = new ConcurrentHashMap<>();
  private final Map<String, Thread> publications = new ConcurrentHashMap<>();

  Channels(ViaService service) throws Exception {
    s = service;
    product = s.product;
    synchronized (s) {
      if (!s.identity.state.has("channelInvites"))
        s.identity.state.put("channelInvites", new JSONArray());
      boolean general = false;
      for (int i = 0; i < channels().length(); i++) {
        JSONObject c = channels().getJSONObject(i);
        if (!c.has("remote")) {
          if (!c.has("members")) c.put("members", new JSONArray());
          c.put("ownerId", s.identity.me.getString("id"));
          if (c.optBoolean("systemGeneral") || "General".equals(c.optString("name")) || "Vía Messenger".equals(c.optString("name"))) {
            general = true;
            c.put("systemGeneral", true)
                .put("name", "Vía Messenger")
                .put("description", "Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.");
          }
        }
        if (c.optString("id").equals("personal")
            && List.of("Mis dispositivos", "Mis equipos").contains(c.optString("name")))
          c.put("name", "Privado")
              .put("description", "Solo en este teléfono. Nadie más tiene acceso.");
      }
      if (!general)
        channels()
            .put(
                new JSONObject()
                    .put("id", UUID.randomUUID().toString())
                    .put("name", "Vía Messenger")
                    .put(
                        "description", "Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.")
                    .put("members", new JSONArray())
                    .put("systemGeneral", true)
                    .put("ownerId", s.identity.me.getString("id")));
      s.identity.save();
    }
  }

  JSONArray channels() {
    return product.array("channels");
  }

  JSONArray invites() {
    return product.array("channelInvites");
  }

  private JSONObject owned(String id) throws Exception {
    JSONObject c = product.channel(id);
    if (c.has("remote")) throw new IOException("Solo el anfitrión puede administrar miembros.");
    return c;
  }

  /**
   * Another device of my own account acts as the owner of the channels I host (docs/sync.md §4): no member row, and
   * checked against my signed device map on every request, so a device taken out of the map loses access at once.
   */
  private boolean ownDevice(JSONObject c, String peerId) {
    if (c.optString("id").equals("personal") || c.optBoolean("systemGeneral")) return false;
    synchronized (s) {
      JSONObject peer = s.peer(peerId);
      return peer != null && People.isOwn(s.identity.state, peer);
    }
  }

  private JSONObject authorize(String id, String peerId) throws Exception {
    JSONObject c = owned(id);
    if (ownDevice(c, peerId)) return c;
    JSONArray members = c.optJSONArray("members");
    if (members != null)
      for (int i = 0; i < members.length(); i++) {
        JSONObject m = members.getJSONObject(i);
        if (peerId.equals(m.optString("peerId")) && m.optString("status").equals("accepted"))
          return c;
      }
    throw new PeerClient.PeerException(403, "Ya no tenés acceso a este canal.");
  }

  private JSONObject authorizeWrite(String id, String peerId) throws Exception {
    JSONObject c = authorize(id, peerId);
    JSONObject participant = member(c.optJSONArray("members"), peerId);
    if (participant != null && participant.optString("role", "editor").equals("reader"))
      throw new PeerClient.PeerException(403, "Tu rol en este canal permite solo lectura.");
    return c;
  }

  static boolean validId(String id) {
    return id != null && id.matches("[A-Za-z0-9_-]{1,100}");
  }

  String remoteId(String owner, String channel) throws Exception {
    return "remote_"
        + Identity.hash((owner + "\n" + channel).getBytes(StandardCharsets.UTF_8)).substring(0, 32);
  }

  JSONObject summary(JSONObject c) throws Exception {
    JSONArray members =
        new JSONArray()
            .put(
                new JSONObject()
                    .put("id", s.identity.me.getString("id"))
                    .put("name", s.identity.me.getString("name"))
                    .put("status", "accepted").put("role", "owner"));
    JSONArray a = c.optJSONArray("members");
    if (a != null)
      for (int i = 0; i < a.length(); i++) {
        JSONObject m = a.getJSONObject(i), peer = s.peer(m.getString("peerId"));
        members.put(
            new JSONObject()
                .put("id", m.getString("peerId"))
                .put("name", peer == null ? "Equipo desvinculado" : peer.optString("name"))
                .put("status", m.optString("status")).put("role", m.optString("role", "editor")));
      }
    return new JSONObject()
        .put("channelId", c.getString("id"))
        .put("name", c.getString("name"))
        .put("description", c.optString("description"))
        .put("ownerName", s.identity.me.getString("name"))
        .put("groupName", "Mis equipos")
        .put("canPublish", true)
        .put("members", members);
  }

  void configure(String channelId, List<String> ids, String code) throws Exception {
    configure(channelId, ids, Collections.emptyMap(), code);
  }

  void configure(String channelId, List<String> ids, Map<String, String> roles, String code) throws Exception {
    s.identity.checkTotp(code);
    for (String role : roles.values()) if (!List.of("reader", "editor").contains(role)) throw new IOException("Rol inválido.");
    JSONObject c = owned(channelId);
    if (channelId.equals("personal"))
      throw new IOException("Privado no se comparte. Publicá una copia en Vía Messenger u otro canal.");
    if (ids.size() > 50) throw new IOException("Máximo 50 equipos.");
    synchronized (s) {
      JSONArray previous = c.optJSONArray("members"), next = new JSONArray();
      if (previous == null) previous = new JSONArray();
      for (String id : new LinkedHashSet<>(ids)) {
        if (s.peer(id) == null) throw new IOException("Primero vinculá el equipo.");
        JSONObject old = member(previous, id);
        if (old != null && old.optString("status").equals("rejected")) old = null;
        JSONObject participant = old == null
            ? new JSONObject().put("peerId", id).put("status", "pending").put("nextInvite", 0) : old;
        participant.put("role", roles.getOrDefault(id, participant.optString("role", "editor")));
        next.put(participant);
      }
      for (int i = 0; i < previous.length(); i++) {
        JSONObject old = previous.getJSONObject(i);
        if (!ids.contains(old.getString("peerId"))) {
          abort(channelId, old.getString("peerId"));
          JSONObject peer = s.peer(old.getString("peerId"));
          if (peer != null)
            s.work.execute(
                () -> {
                  try {
                    PeerClient.request(
                        s.identity,
                        peer,
                        "/peer/channels/revoke",
                        "POST",
                        new JSONObject().put("channelId", channelId),
                        null,
                        null,
                        null);
                  } catch (Exception ignored) {
                  }
                });
        }
      }
      c.put("members", next);
      s.identity.save();
      product.audit("Miembros del canal actualizados", c.optString("name"), "Vos");
      nextPoll = 0;
      s.changed();
    }
    tick();
  }

  private JSONObject member(JSONArray members, String id) {
    for (int i = 0; i < members.length(); i++)
      if (members.optJSONObject(i).optString("peerId").equals(id)) return members.optJSONObject(i);
    return null;
  }

  void receiveInvite(JSONObject peer, JSONObject p) throws Exception {
    if (!validId(p.optString("channelId"))
        || p.optString("name").trim().isEmpty()
        || p.getJSONArray("members").length() > 51) throw new IOException("Invitación inválida.");
    String id = remoteId(peer.getString("id"), p.getString("channelId"));
    synchronized (s) {
      JSONObject existing = product.find(channels(), id);
      if (existing != null && existing.optJSONObject("remote").optBoolean("active")) {
        new Thread(() -> {
          try { sync(existing); } catch (Throwable ignored) {}
        }, "ViaChannelPushSync").start();
        return;
      }
      JSONArray a = invites(), next = new JSONArray();
      if (a.length() >= 50 && product.find(a, id) == null)
        throw new IOException("Hay demasiadas invitaciones pendientes.");
      boolean fresh = product.find(a, id) == null;
      for (int i = 0; i < a.length(); i++)
        if (!a.getJSONObject(i).getString("id").equals(id)) next.put(a.getJSONObject(i));
      JSONArray members = new JSONArray();
      for (int i = 0; i < p.getJSONArray("members").length(); i++) {
        JSONObject m = p.getJSONArray("members").getJSONObject(i);
        members.put(
            new JSONObject()
                .put("id", ViaService.clean(m.optString("id"), 100))
                .put("name", ViaService.clean(m.optString("name"), 60))
                .put("status", ViaService.clean(m.optString("status"), 20)));
      }
      String chName = ViaService.clean(p.getString("name"), 60);
      next.put(
          new JSONObject()
              .put("id", id)
              .put("channelId", p.getString("channelId"))
              .put("ownerId", peer.getString("id"))
              .put("ownerName", peer.getString("name"))
              .put("name", chName)
              .put("description", ViaService.clean(p.optString("description"), 200))
              .put("members", members)
              .put("expiresAt", System.currentTimeMillis() + 7L * 86400000));
      s.identity.state.put("channelInvites", next);
      s.identity.save();
      s.changed();
      // Auto-unify the unique Vía Messenger / General system channel: accept shared one from paired host and prune empty local duplicate
      if ("Vía Messenger".equalsIgnoreCase(chName) || "General".equalsIgnoreCase(chName)) {
        new Thread(() -> {
          try {
            respond(id, true, "");
            synchronized (s) {
              JSONArray chs = channels(), filtered = new JSONArray();
              JSONArray msgs = product.array("messages");
              for (int i = 0; i < chs.length(); i++) {
                JSONObject ch = chs.getJSONObject(i);
                boolean isLocalGeneral = !ch.has("remote")
                    && (ch.optBoolean("systemGeneral") || "Vía Messenger".equalsIgnoreCase(ch.optString("name")) || "General".equalsIgnoreCase(ch.optString("name")))
                    && !ch.optString("id").equals(id);
                if (isLocalGeneral) {
                  boolean hasLocalMsgs = false;
                  for (int j = 0; j < msgs.length(); j++) {
                    if (ch.optString("id").equals(msgs.getJSONObject(j).optString("channelId"))) {
                      hasLocalMsgs = true; break;
                    }
                  }
                  if (!hasLocalMsgs) continue;
                }
                filtered.put(ch);
              }
              s.identity.state.put("channels", filtered);
              s.identity.save();
              s.changed();
            }
          } catch (Throwable ignored) {}
        }, "ViaAutoJoinGeneral").start();
        return;
      }
      if (fresh)
        s.notifyIncoming(
            "Invitación a un canal",
            peer.optString("name") + " te invita a " + chName,
            "Equipos");
    }
  }

  void respond(String id, boolean accept, String code) throws Exception {
    if (accept) s.identity.checkTotp(code);
    JSONObject invite = product.find(invites(), id);
    if (invite == null || invite.optLong("expiresAt") < System.currentTimeMillis())
      throw new IOException("La invitación venció.");
    JSONObject peer = s.peer(invite.getString("ownerId"));
    if (peer == null) throw new IOException("El anfitrión ya no está vinculado.");
    PeerClient.request(
        s.identity,
        peer,
        "/peer/channels/respond",
        "POST",
        new JSONObject().put("channelId", invite.getString("channelId")).put("accept", accept),
        null,
        null,
        null);
    synchronized (s) {
      if (accept) {
        JSONObject c =
            new JSONObject()
                .put("id", id)
                .put("name", invite.getString("name"))
                .put("description", invite.optString("description"))
                .put("members", new JSONArray())
                .put(
                    "remote",
                    new JSONObject()
                        .put("ownerId", peer.getString("id"))
                        .put("channelId", invite.getString("channelId"))
                        .put("ownerName", peer.getString("name"))
                        .put("active", true))
                .put(
                    "catalog",
                    new JSONObject()
                        .put("files", new JSONArray())
                        .put("messages", new JSONArray())
                        .put("members", invite.getJSONArray("members")));
        JSONArray a = channels(), next = new JSONArray();
        for (int i = 0; i < a.length(); i++)
          if (!a.getJSONObject(i).getString("id").equals(id)) next.put(a.getJSONObject(i));
        next.put(c);
        s.identity.state.put("channels", next);
      }
      JSONArray a = invites(), next = new JSONArray();
      for (int i = 0; i < a.length(); i++)
        if (!a.getJSONObject(i).getString("id").equals(id)) next.put(a.getJSONObject(i));
      s.identity.state.put("channelInvites", next);
      s.identity.save();
      s.changed();
    }
    if (accept) sync(product.channel(id));
    product.audit(accept ? "Canal aceptado" : "Canal rechazado", invite.optString("name"), "Vos");
  }

  private String visibleChannelState(JSONObject channel) {
    try {
      JSONObject copy = new JSONObject(channel.toString());
      if (copy.has("remote")) copy.getJSONObject("remote").remove("updatedAt");
      JSONArray members = copy.optJSONArray("members");
      if (members != null)
        for (int i = 0; i < members.length(); i++) members.getJSONObject(i).remove("nextInvite");
      return copy.toString();
    } catch (Exception ignored) {
      return "";
    }
  }

  private String visibleChannelsState() {
    StringBuilder state = new StringBuilder();
    JSONArray all = channels();
    for (int i = 0; i < all.length(); i++)
      state.append(visibleChannelState(all.optJSONObject(i))).append('\n');
    return state.toString();
  }

  /**
   * A request to a channel host: on the LAN when it has an address, otherwise (or when that fails) sealed through the
   * relay as channel.rpc, like paired() in core/remote.js. A device of my account known only by its map has no address.
   */
  private JSONObject call(JSONObject peer, String route, String method, JSONObject body) throws Exception {
    RemoteChat rc = s.remoteChat;
    boolean relay = rc != null && "online".equals(rc.status);
    if (!peer.optString("host").isEmpty() && peer.optInt("port") > 0) {
      try {
        return PeerClient.request(s.identity, peer, route, method, body, null, null, null);
      } catch (PeerClient.PeerException e) {
        throw e;
      } catch (Exception e) {
        if (!relay) throw e;
      }
    } else if (!relay) throw new IOException("El anfitrión no está disponible.");
    return rc.request(peer, "channel.rpc", new JSONObject().put("route", route).put("method", method).put("body", body == null ? new JSONObject() : body));
  }

  void sync(JSONObject c) {
    String before = visibleChannelState(c);
    try {
      JSONObject remote = c.getJSONObject("remote"), peer = s.peer(remote.getString("ownerId"));
      // A mirrored channel whose host this device has not met yet (its device map is still on the way) waits for it.
      if (peer == null && remote.optBoolean("mirror")) {
        synchronized (s) {
          remote.put("online", false);
        }
        return;
      }
      if (peer == null) {
        remote.put("active", false);
        c.put("catalog", emptyCatalog());
        return;
      }
      try {
        JSONObject data = call(peer, "/peer/channels/catalog/" + remote.getString("channelId"), "GET", null);
        JSONArray files = data.getJSONArray("files"),
            notes = data.getJSONArray("messages"),
            members = data.getJSONArray("members");
        if (files.length() > 200 || notes.length() > 100 || members.length() > 51)
          throw new IOException("Catálogo inválido.");
        JSONArray safeFiles = new JSONArray(),
            safeNotes = new JSONArray(),
            safeMembers = new JSONArray();
        for (int i = 0; i < files.length(); i++) {
          JSONObject f = files.getJSONObject(i);
          if (!validId(f.optString("id"))
              || f.getLong("size") < 0
              || f.getLong("size") > ViaService.MAX_FILE
              || !f.optString("sha256").matches("[a-f0-9]{64}"))
            throw new IOException("Archivo de catálogo inválido.");
          safeFiles.put(
              new JSONObject()
                  .put("id", f.getString("id"))
                  .put("name", ViaService.safeName(f.optString("name")))
                  .put("size", f.getLong("size"))
                  .put("sha256", f.getString("sha256")).put("createdAt", f.optLong("createdAt")).put("author", f.optString("author")));
        }
        for (int i = 0; i < notes.length(); i++) {
          JSONObject n = notes.getJSONObject(i);
          safeNotes.put(
              new JSONObject()
                  .put("id", ViaService.clean(n.optString("id"), 100))
                  .put("text", Product.noteText(n.optString("text")))
                  .put("author", ViaService.clean(n.optString("author"), 60))
                  .put("at", n.optLong("at")));
          crewExtras(n, safeNotes.getJSONObject(safeNotes.length() - 1));
        }
        for (int i = 0; i < members.length(); i++) {
          JSONObject m = members.getJSONObject(i);
          safeMembers.put(
              new JSONObject()
                  .put("id", ViaService.clean(m.optString("id"), 100))
                  .put("name", ViaService.clean(m.optString("name"), 60))
                  .put("status", ViaService.clean(m.optString("status"), 20)));
        }
        synchronized (s) {
          c.put("name", ViaService.clean(data.getString("name"), 60))
              .put("rooms", crewRooms(data.optJSONArray("rooms")))
              .put(
                  "catalog",
                  new JSONObject()
                      .put("files", safeFiles)
                      .put("messages", safeNotes)
                      .put("members", safeMembers).put("canPublish", data.optBoolean("canPublish", true))
                      .put("totalFiles", data.optInt("totalFiles", files.length()))
                      .put("totalMessages", data.optInt("totalMessages", notes.length())));
          remote
              .put("active", true)
              .put("online", true)
              .put("error", JSONObject.NULL)
              .put("updatedAt", System.currentTimeMillis());
        }
      } catch (Exception e) {
        synchronized (s) {
          remote
              .put("online", false)
              .put(
                  "error",
                  "El anfitrión no está disponible. Conectalo para actualizar o descargar.");
          if (e instanceof PeerClient.PeerException
              && List.of(401, 403, 404).contains(((PeerClient.PeerException) e).status)) {
            remote
                .put("active", false)
                .put("error", "El anfitrión retiró el acceso o el canal ya no existe.");
            c.put("catalog", emptyCatalog());
          }
        }
      }
      synchronized (s) {
        if (!before.equals(visibleChannelState(c))) {
          s.identity.save();
          s.changed();
        }
      }
    } catch (Exception ignored) {
    }
  }

  JSONObject emptyCatalog() throws Exception {
    return new JSONObject()
        .put("files", new JSONArray())
        .put("messages", new JSONArray())
        .put("members", new JSONArray());
  }

  void tick() {
    if (polling || System.currentTimeMillis() < nextPoll || !s.running) return;
    polling = true;
    nextPoll = System.currentTimeMillis() + 7000;
    s.work.execute(
        () -> {
          String before = visibleChannelsState();
          try {
            JSONArray all = channels();
            for (int i = 0; i < all.length() && s.running; i++) {
              JSONObject c = all.getJSONObject(i);
              if (c.has("remote")) {
                if (c.getJSONObject("remote").optBoolean("active")) sync(c);
                continue;
              }
              JSONArray members = c.optJSONArray("members");
              if (members == null) continue;
              for (int j = 0; j < members.length(); j++) {
                JSONObject m = members.getJSONObject(j);
                if (!m.optString("status").equals("pending")
                    || m.optLong("nextInvite") > System.currentTimeMillis()) continue;
                JSONObject peer = s.peer(m.getString("peerId"));
                if (peer == null) continue;
                m.put("nextInvite", System.currentTimeMillis() + 30000);
                try {
                  PeerClient.request(
                      s.identity,
                      peer,
                      "/peer/channels/invite",
                      "POST",
                      summary(c),
                      null,
                      null,
                      null);
                  m.remove("error");
                } catch (Exception e) {
                  m.put(
                      "error",
                      e instanceof PeerClient.PeerException
                              && ((PeerClient.PeerException) e).status == 404
                          ? "Actualizá Vía en ese equipo."
                          : "Esperando conexión con el equipo.");
                }
              }
            }
          } catch (Exception ignored) {
          } finally {
            polling = false;
            if (!before.equals(visibleChannelsState())) s.changed();
          }
        });
  }

  void publish(String fileId, String channelId) throws Exception {
    if (publications.putIfAbsent(fileId, Thread.currentThread()) != null)
      throw new IOException("Esta copia ya se está publicando. Esperá a que termine.");
    try {
      JSONObject f = product.file(fileId), c = product.channel(channelId);
      if (c.has("remote")) {
        JSONObject r = c.getJSONObject("remote"), peer = s.peer(r.getString("ownerId"));
        if (!r.optBoolean("active") || peer == null)
          throw new IOException("El acceso a este canal terminó.");
        PeerClient.request(
            s.identity,
            peer,
            "/peer/channels/upload/" + r.getString("channelId"),
            "POST",
            null,
            s.filePath(f),
            f.getString("sha256"),
            null,
            Map.of("x-filename", android.net.Uri.encode(f.getString("name"))));
        sync(c);
      } else {
        if (f.optString("channelId").equals(channelId)) return;
        receive(
            new FileInputStream(s.filePath(f)),
            f.getLong("size"),
            f.getString("sha256"),
            f.getString("name"),
            channelId,
            null);
      }
      product.audit(
          "Copia publicada en canal", f.optString("name") + " → " + c.optString("name"), "Vos");
    } finally {
      publications.remove(fileId);
    }
  }

  // Crew (assistant channels): rooms, the agent that wrote each message and its cards. The host Vía
  // already validated them; here they are bounded again and only known fields are kept.
  static String roomId(String v) {
    String id = v == null ? "" : v.trim().toLowerCase(Locale.ROOT);
    return id.matches("[a-z0-9][a-z0-9_-]{0,39}") ? id : "";
  }

  static JSONArray crewRooms(JSONArray in) throws JSONException {
    JSONArray out = new JSONArray();
    for (int i = 0; in != null && i < in.length() && out.length() < 30; i++) {
      JSONObject r = in.optJSONObject(i);
      if (r == null || roomId(r.optString("id")).isEmpty()) continue;
      JSONObject o = new JSONObject().put("id", roomId(r.optString("id"))).put("name", ViaService.clean(r.optString("name"), 40));
      if (!r.optString("topic").isEmpty()) o.put("topic", ViaService.clean(r.optString("topic"), 120));
      out.put(o);
    }
    return out;
  }

  static final Set<String> CARD_TYPES = new HashSet<>(Arrays.asList("approval", "roster", "notice", "question"));

  static void crewExtras(JSONObject in, JSONObject out) throws JSONException {
    String room = roomId(in.optString("room"));
    if (!room.isEmpty()) out.put("room", room);
    JSONObject p = in.optJSONObject("persona");
    if (p != null && !roomId(p.optString("id")).isEmpty() && !p.optString("name").isEmpty()) {
      JSONObject o = new JSONObject().put("id", roomId(p.optString("id"))).put("name", ViaService.clean(p.optString("name"), 40));
      if (!p.optString("role").isEmpty()) o.put("role", ViaService.clean(p.optString("role"), 140));
      if (p.optString("level").matches("T[0-3]")) o.put("level", p.optString("level"));
      if (!p.optString("model").isEmpty()) o.put("model", ViaService.clean(p.optString("model"), 24));
      if (p.optBoolean("ephemeral")) o.put("ephemeral", true);
      if (p.optBoolean("coordinates")) o.put("coordinates", true);
      out.put("persona", o);
    }
    JSONObject card = in.optJSONObject("card");
    if (card != null && CARD_TYPES.contains(card.optString("type")) && card.toString().length() <= 16000)
      out.put("card", new JSONObject(card.toString()));
  }

  JSONObject note(JSONObject c, String text) throws Exception {
    return note(c, text, "");
  }

  JSONObject note(JSONObject c, String text, String room) throws Exception {
    JSONObject r = c.getJSONObject("remote"), peer = s.peer(r.getString("ownerId"));
    if (c.optJSONObject("catalog") != null && !c.optJSONObject("catalog").optBoolean("canPublish", true))
      throw new IOException("Tu rol en este canal permite solo lectura.");
    if (!r.optBoolean("active") || peer == null)
      throw new IOException("El acceso a este canal terminó.");
    JSONObject result =
        call(
            peer,
            "/peer/channels/note",
            "POST",
            new JSONObject()
                .put("channelId", r.getString("channelId"))
                .put("text", Product.noteText(text))
                .put("room", roomId(room)));
    sync(c);
    return result;
  }

  void download(String channelId, String fileId) throws Exception {
    JSONObject c = product.channel(channelId), r = c.getJSONObject("remote");
    if (!r.optBoolean("active")) throw new IOException("El acceso a este canal terminó.");
    JSONObject f = product.find(c.getJSONObject("catalog").getJSONArray("files"), fileId),
        peer = s.peer(r.getString("ownerId"));
    if (f == null || peer == null) throw new IOException("Archivo no disponible.");
    HttpsURLConnection connection =
        PeerClient.openDownload(
            s.identity, peer, "/peer/channels/file/" + r.getString("channelId") + "/" + fileId);
    try {
      if (connection.getResponseCode() != 200
          || connection.getContentLengthLong() != f.getLong("size"))
        throw new IOException("El anfitrión no pudo entregar el archivo.");
      receive(
          connection.getInputStream(),
          f.getLong("size"),
          f.getString("sha256"),
          f.getString("name"),
          "personal",
          null);
    } finally {
      connection.disconnect();
    }
  }

  private JSONObject receive(
      InputStream in, long size, String expected, String name, String channelId, String peerId)
      throws Exception {
    if (size < 0
        || size > ViaService.MAX_FILE
        || !expected.matches("[a-f0-9]{64}")
        || s.getFilesDir().getUsableSpace() < size + 16 * 1024 * 1024)
      throw new IOException("Tamaño, integridad o espacio disponible inválidos.");
    String id = UUID.randomUUID().toString();
    File pendingDir = new File(s.getFilesDir(), "pending");
    pendingDir.mkdirs();
    File tmp = new File(pendingDir, id), directory = new File(s.getFilesDir(), "received");
    directory.mkdirs();
    File target = new File(directory, id);
    String key = channelId + ":" + peerId;
    if (peerId != null && uploads.putIfAbsent(key, in) != null)
      throw new IOException("Esperá a que termine la publicación anterior.");
    try (in) {
      MessageDigest hash = MessageDigest.getInstance("SHA-256");
      long remaining = size;
      byte[] buffer = new byte[65536];
      try (OutputStream out = new FileOutputStream(tmp)) {
        while (remaining > 0) {
          if (!s.running || Thread.currentThread().isInterrupted())
            throw new IOException("Publicación interrumpida.");
          if (peerId != null) authorizeWrite(channelId, peerId);
          int n = in.read(buffer, 0, (int) Math.min(buffer.length, remaining));
          if (n < 0) throw new IOException("Publicación incompleta.");
          hash.update(buffer, 0, n);
          out.write(buffer, 0, n);
          remaining -= n;
        }
      }
      if (!Identity.hex(hash.digest()).equals(expected))
        throw new IOException("La integridad SHA-256 no coincide.");
      synchronized (s) {
        if (peerId != null) authorizeWrite(channelId, peerId);
        if (!tmp.renameTo(target)) throw new IOException("No se pudo guardar la copia.");
        JSONObject file =
            new JSONObject()
                .put("id", id)
                .put("name", ViaService.safeName(name))
                .put("size", size)
                .put("sha256", expected)
                .put("folder", "received")
                .put("channelId", channelId)
                .put("createdAt", System.currentTimeMillis());
        s.addFile(file);
        return file;
      }
    } catch (Exception e) {
      tmp.delete();
      target.delete();
      throw e;
    } finally {
      if (peerId != null) uploads.remove(key);
    }
  }

  void cancelFile(String fileId) {
    Thread thread = publications.remove(fileId);
    if (thread != null) thread.interrupt();
  }

  void abort(String channelId, String peerId) {
    product.abort("channel:" + channelId + ":" + peerId);
    InputStream in = uploads.remove(channelId + ":" + peerId);
    if (in != null)
      try {
        in.close();
      } catch (Exception ignored) {
      }
  }

  void revokePeer(String id) throws Exception {
    synchronized (s) {
      for (int i = 0; i < channels().length(); i++) {
        JSONObject c = channels().getJSONObject(i);
        if (c.has("remote")) {
          if (c.getJSONObject("remote").optString("ownerId").equals(id)) {
            c.getJSONObject("remote").put("active", false);
            c.put("catalog", emptyCatalog());
          }
        } else {
          JSONArray old = c.optJSONArray("members"), next = new JSONArray();
          if (old != null)
            for (int j = 0; j < old.length(); j++)
              if (!old.getJSONObject(j).optString("peerId").equals(id))
                next.put(old.getJSONObject(j));
          c.put("members", next);
          abort(c.optString("id"), id);
        }
      }
      JSONArray old = invites(), next = new JSONArray();
      for (int i = 0; i < old.length(); i++)
        if (!old.getJSONObject(i).optString("ownerId").equals(id)) next.put(old.getJSONObject(i));
      s.identity.state.put("channelInvites", next);
    }
  }

  NanoHTTPD.Response handle(NanoHTTPD.IHTTPSession session, JSONObject peer, JSONObject p)
      throws Exception {
    String path = session.getUri();
    if (session.getMethod() == NanoHTTPD.Method.POST && path.startsWith("/peer/channels/upload/")) {
      String channelId = path.substring(path.lastIndexOf('/') + 1);
      authorizeWrite(channelId, peer.getString("id"));
      JSONObject file =
          receive(
              session.getInputStream(),
              Long.parseLong(session.getHeaders().getOrDefault("content-length", "-1")),
              session.getHeaders().getOrDefault("x-via-hash", ""),
              android.net.Uri.decode(session.getHeaders().getOrDefault("x-filename", "archivo")),
              channelId,
              peer.getString("id"));
      return Product.json(NanoHTTPD.Response.Status.OK, file);
    }
    if (session.getMethod() == NanoHTTPD.Method.POST && path.equals("/peer/channels/invite")) {
      receiveInvite(peer, p);
      return Product.json(NanoHTTPD.Response.Status.OK, new JSONObject().put("ok", true));
    }
    if (session.getMethod() == NanoHTTPD.Method.POST && path.equals("/peer/channels/respond")) {
      JSONObject c = owned(p.getString("channelId")),
          m = member(c.getJSONArray("members"), peer.getString("id"));
      if (m == null) throw new PeerClient.PeerException(403, "La invitación fue retirada.");
      synchronized (s) {
        m.put("status", p.optBoolean("accept") ? "accepted" : "rejected");
        m.remove("error");
        s.identity.save();
        s.changed();
      }
      return Product.json(NanoHTTPD.Response.Status.OK, new JSONObject().put("ok", true));
    }
    if (session.getMethod() == NanoHTTPD.Method.POST && path.equals("/peer/channels/revoke")) {
      JSONObject c =
          product.find(channels(), remoteId(peer.getString("id"), p.getString("channelId")));
      if (c != null && c.has("remote")) {
        synchronized (s) {
          c.getJSONObject("remote").put("active", false);
          c.put("catalog", emptyCatalog());
          s.identity.save();
          s.changed();
        }
      }
      return Product.json(NanoHTTPD.Response.Status.OK, new JSONObject().put("ok", true));
    }
    if (session.getMethod() == NanoHTTPD.Method.GET && path.startsWith("/peer/channels/catalog/")) {
      JSONObject c = authorize(path.substring(path.lastIndexOf('/') + 1), peer.getString("id"));
      JSONArray files = new JSONArray(), notes = new JSONArray();
      int total = 0;
      for (int i = s.files().length() - 1; i >= 0; i--) {
        JSONObject f = s.files().getJSONObject(i);
        if (f.optString("channelId").equals(c.getString("id"))) {
          total++;
          if (files.length() < 200)
            files.put(
                new JSONObject()
                    .put("id", f.getString("id"))
                    .put("name", f.getString("name"))
                    .put("size", f.getLong("size"))
                    .put("sha256", f.getString("sha256")).put("createdAt", f.optLong("createdAt")).put("author", f.optString("author")));
        }
      }
      JSONArray all = product.array("messages");
      int totalNotes = 0;
      for (int i = 0; i < all.length(); i++)
        if (all.getJSONObject(i).optString("channelId").equals(c.getString("id"))) totalNotes++;
      int skip = Math.max(0, totalNotes - 50);
      for (int i = 0; i < all.length(); i++)
        if (all.getJSONObject(i).optString("channelId").equals(c.getString("id"))) {
          if (skip > 0) skip--;
          else notes.put(all.getJSONObject(i));
        }
      return Product.json(
          NanoHTTPD.Response.Status.OK,
          summary(c)
              .put("canPublish", !Optional.ofNullable(member(c.getJSONArray("members"), peer.getString("id"))).map(m -> m.optString("role", "editor")).orElse("owner").equals("reader"))
              .put("files", files)
              .put("messages", notes)
              .put("totalFiles", total)
              .put("totalMessages", totalNotes));
    }
    if (session.getMethod() == NanoHTTPD.Method.GET && path.startsWith("/peer/channels/file/")) {
      String[] bits = path.split("/");
      if (bits.length != 6) throw new IOException("Ruta inválida.");
      authorize(bits[4], peer.getString("id"));
      JSONObject f = product.file(bits[5]);
      if (!f.optString("channelId").equals(bits[4]))
        throw new PeerClient.PeerException(403, "Archivo fuera del canal.");
      return product.serveChannelFile(f, "channel:" + bits[4] + ":" + peer.getString("id"));
    }
    if (session.getMethod() == NanoHTTPD.Method.POST && path.equals("/peer/channels/note")) {
      JSONObject c = authorizeWrite(p.getString("channelId"), peer.getString("id"));
      return Product.json(
          NanoHTTPD.Response.Status.OK,
          product.note(c.getString("id"), p.getString("text"), peer.getString("name")));
    }
    return Product.json(
        NanoHTTPD.Response.Status.NOT_FOUND,
        new JSONObject().put("error", "Ruta de canal no disponible."));
  }

  void close() {
    for (Thread thread : publications.values()) thread.interrupt();
    for (InputStream in : uploads.values())
      try {
        in.close();
      } catch (Exception ignored) {
      }
  }
}
