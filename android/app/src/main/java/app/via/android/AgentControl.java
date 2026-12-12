package app.via.android;

import java.io.IOException;
import java.util.*;
import org.json.*;

/** Explicit capabilities; never forwards arbitrary names to owner methods. */
final class AgentControl {
  static final Map<String, String> GROUPS = new LinkedHashMap<>(), ACTIONS = new LinkedHashMap<>();
  static {
    GROUPS.put("channels", "Canales, miembros y publicaciones"); GROUPS.put("files", "Abrir, exportar y borrar copias");
    GROUPS.put("shares", "Crear y administrar enlaces"); GROUPS.put("receiving", "Solicitar recepción de archivos");
    GROUPS.put("transfers", "Cancelar transferencias"); GROUPS.put("devices", "Comprobar y revocar equipos");
    GROUPS.put("pairing", "Nuevas vinculaciones"); GROUPS.put("settings", "Nombre y recepción prioritaria");
    GROUPS.put("messages", "Marcar mensajes leídos"); GROUPS.put("updates", "Consultar, descargar e instalar actualizaciones");
    GROUPS.put("administration", "Administrar credenciales (solo entrega local)");
    for (String action : List.of("channel.create", "channel.configure", "channel.respond", "channel.publish", "channel.download", "channel.refresh", "message.send")) ACTIONS.put(action, "channels");
    for (String action : List.of("file.remove", "file.open", "file.export", "file.move")) ACTIONS.put(action, "files");
    for (String action : List.of("share.create", "share.update", "share.revoke")) ACTIONS.put(action, "shares");
    ACTIONS.put("transfer.accept", "receiving"); ACTIONS.put("transfer.cancel", "transfers");
    ACTIONS.put("device.check", "devices"); ACTIONS.put("device.revoke", "devices");
    for (String action : List.of("pair.invite", "pair.start", "pair.accept", "pair.reject")) ACTIONS.put(action, "pairing");
    ACTIONS.put("device.rename", "settings"); ACTIONS.put("preferences.attention", "settings"); ACTIONS.put("message.read", "messages");
    for (String action : List.of("update.check", "update.download", "update.install")) ACTIONS.put(action, "updates");
    ACTIONS.put("agent.create", "administration"); ACTIONS.put("agent.revoke", "administration");
  }
  static boolean active(JSONObject g) { return g != null && !g.has("revokedAt") && g.optLong("expiresAt", Long.MAX_VALUE) > System.currentTimeMillis(); }
  static void live(JSONObject g) throws IOException { if (!active(g)) throw new IOException("La autorización venció o fue revocada."); }
  static boolean has(JSONObject g, String key, String id) { JSONArray a = g.optJSONArray(key); if (a != null) for (int i = 0; i < a.length(); i++) if (id.equals(a.optString(i))) return true; return false; }
  static void channel(Product p, JSONObject g, String id) throws Exception { if (!has(g, "channelIds", id)) throw new IOException("Canal fuera del permiso."); p.channel(id); }
  static JSONObject peer(ViaService s, JSONObject g, String id) throws Exception { if (!has(g, "peerIds", id) || s.peer(id) == null) throw new IOException("Equipo fuera del permiso o ya no vinculado."); return s.peer(id); }
  static JSONObject transfer(ViaService s, JSONObject g, String id) throws Exception {
    JSONObject t = s.transfers.get(id); if (t == null) throw new IOException("Transferencia no disponible."); peer(s, g, t.optString("peerId"));
    if (t.optString("direction").equals("in")) { if (!g.optBoolean("allowReceiveRequests")) throw new IOException("No se autorizó solicitar recepción."); }
    else if (!g.optString("id").equals(t.optString("agentId"))) throw new IOException("No es un envío de este agente.");
    return t;
  }
  private static JSONObject schemas;
  static synchronized JSONObject schema(Product p, String command) throws Exception {
    if (schemas == null) try (java.io.InputStream in = p.s.getAssets().open("agent-actions.json")) { schemas = new JSONObject(new String(Identity.readUpTo(in, 65536), java.nio.charset.StandardCharsets.UTF_8)); }
    return schemas.getJSONObject(command);
  }
  static void validate(Product p, JSONObject g, String command, JSONObject args) throws Exception {
    live(g); ViaService s = p.s;
    if (!ACTIONS.containsKey(command) || !has(g, "reviewGroups", ACTIONS.get(command)) || args.toString().length() > 8192) throw new IOException("Operación no autorizada.");
    JSONObject schema = schema(p, command), properties = schema.getJSONObject("properties");
    for (String required : Product.strings(schema.getJSONArray("required"))) if (!args.has(required)) throw new IOException("Falta el parámetro " + required);
    for (java.util.Iterator<String> it = args.keys(); it.hasNext();) {
      String key = it.next(); if (!properties.has(key)) throw new IOException("Campo no permitido: " + key);
      String type = properties.getJSONObject(key).getString("type"); Object value = args.get(key);
      if (type.equals("string") && !(value instanceof String) || type.equals("boolean") && !(value instanceof Boolean) || type.equals("integer") && (!(value instanceof Number) || ((Number)value).doubleValue() != ((Number)value).longValue()) || type.equals("array") && !(value instanceof JSONArray)) throw new IOException("Tipo inválido: " + key);
      JSONObject rule = properties.getJSONObject(key);
      if (rule.has("enum")) { boolean found = false; JSONArray values = rule.getJSONArray("enum"); for (int i = 0; i < values.length(); i++) if (values.get(i).equals(value)) found = true; if (!found) throw new IOException("Valor inválido: " + key); }
      if (value instanceof Number && (rule.has("minimum") && ((Number)value).doubleValue() < rule.getDouble("minimum") || rule.has("maximum") && ((Number)value).doubleValue() > rule.getDouble("maximum")) || value instanceof String && rule.has("maxLength") && ((String)value).length() > rule.getInt("maxLength")) throw new IOException("Valor fuera de rango: " + key);
      if (value instanceof JSONArray) { JSONArray a = (JSONArray)value; if (a.length() > 100) throw new IOException("Demasiados elementos."); for (int i = 0; i < a.length(); i++) if (!(a.get(i) instanceof String)) throw new IOException("Lista inválida."); }
    }
    if (args.has("channelId")) channel(p, g, args.getString("channelId"));
    if (command.equals("channel.configure") || command.equals("channel.refresh")) channel(p, g, args.getString("id"));
    if (command.equals("channel.configure")) {
      List<String> selected = Product.strings(args.getJSONArray("peerIds")); for (String id : selected) peer(s, g, id);
      JSONArray members = p.channel(args.getString("id")).optJSONArray("members"); if (members != null) for (int i = 0; i < members.length(); i++) { String id = members.getJSONObject(i).optString("peerId"); if (!selected.contains(id)) peer(s, g, id); }
    }
    if (command.equals("channel.respond")) {
      JSONObject invite = p.find(s.channels.invites(), args.getString("id")); if (invite == null) throw new IOException("Invitación no disponible."); peer(s, g, invite.getString("ownerId"));
    }
    if (command.startsWith("file.")) channel(p, g, p.file(args.getString("id")).getString("channelId"));
    if (args.has("fileId") && !command.equals("channel.download")) channel(p, g, p.file(args.getString("fileId")).getString("channelId"));
    if (command.equals("share.create")) for (String id : Product.strings(args.getJSONArray("fileIds"))) channel(p, g, p.file(id).getString("channelId"));
    if (command.equals("share.update") || command.equals("share.revoke")) {
      JSONObject share = p.find(p.array("shares"), args.getString("id")); if (share == null) throw new IOException("Enlace no disponible.");
      for (String id : Product.strings(share.getJSONArray("fileIds"))) channel(p, g, p.file(id).getString("channelId"));
    }
    if (command.startsWith("transfer.")) transfer(s, g, args.getString("id"));
    if (command.equals("device.check") || command.equals("device.revoke")) peer(s, g, args.getString("id"));
    if (command.equals("message.read")) { JSONObject m = p.find(p.array("messages"), args.getString("id")); if (m == null) throw new IOException("Mensaje no disponible."); if (m.has("peerId")) peer(s, g, m.getString("peerId")); else channel(p, g, m.getString("channelId")); }
    if (command.equals("pair.accept") || command.equals("pair.reject")) { JSONObject pair = s.pairs.get(args.getString("id")); if (pair == null || pair.optLong("expiresAt") <= System.currentTimeMillis()) throw new IOException("Vinculación vencida."); }
  }
  static Object tool(Product p, JSONObject g, String name, JSONObject args) throws Exception {
    live(g); ViaService s = p.s;
    if (name.equals("list_capabilities")) {
      JSONArray operations = new JSONArray();
      for (var item : ACTIONS.entrySet()) if (has(g, "reviewGroups", item.getValue())) operations.put(new JSONObject().put("action", item.getKey()).put("group", item.getValue()).put("requiresApproval", true).put("inputSchema", schema(p, item.getKey())));
      return new JSONObject().put("review", operations).put("peerIds", g.optJSONArray("peerIds") == null ? new JSONArray() : g.optJSONArray("peerIds")).put("channelIds", g.getJSONArray("channelIds")).put("roots", g.getJSONArray("roots")).put("publish", g.optBoolean("allowPublish")).put("notes", g.optBoolean("allowMessages")).put("shareRequests", g.optBoolean("allowShareRequests")).put("returnApprovedLinks", g.optBoolean("allowShareLinks")).put("expiresAt", g.optLong("expiresAt", Long.MAX_VALUE)).put("read_messages", g.optBoolean("allowReadMessages")).put("read_shares", g.optBoolean("allowReadShares")).put("send_file", g.optBoolean("allowSendFiles")).put("send_direct_message", g.optBoolean("allowDirectMessages"));
    }
    if (name.equals("list_devices")) {
      JSONArray out = new JSONArray();
      for (int i = 0; i < s.peers().length(); i++) { JSONObject peer = s.peers().getJSONObject(i); if (has(g, "peerIds", peer.getString("id"))) { JSONObject presence = s.presence.get(peer.getString("id")); out.put(new JSONObject().put("id", peer.getString("id")).put("name", peer.optString("name")).put("platform", peer.optString("platform")).put("online", presence != null && presence.optString("status").equals("online"))); } }
      return out;
    }
    if (name.equals("list_transfers")) {
      JSONArray out = new JSONArray(); for (JSONObject t : s.transfers.values()) if (has(g, "peerIds", t.optString("peerId")) && (g.optString("id").equals(t.optString("agentId")) || t.optString("direction").equals("in") && g.optBoolean("allowReceiveRequests"))) out.put(new JSONObject(t.toString())); return out;
    }
    if (name.equals("list_messages")) {
      if (!g.optBoolean("allowReadMessages")) throw new IOException("No se autorizó leer mensajes.");
      channel(p, g, args.getString("channelId")); JSONArray out = new JSONArray();
      for (int i = 0; i < p.array("messages").length(); i++) { JSONObject m = p.array("messages").getJSONObject(i); if (args.getString("channelId").equals(m.optString("channelId")) && (!m.has("peerId") || has(g, "peerIds", m.optString("peerId")))) out.put(m); } return out;
    }
    if (name.equals("list_shares")) {
      if (!g.optBoolean("allowReadShares")) throw new IOException("No se autorizó consultar enlaces.");
      JSONArray out = new JSONArray(); for (int i = 0; i < p.array("shares").length(); i++) { JSONObject share = p.array("shares").getJSONObject(i); boolean allowed = true; for (String id : Product.strings(share.getJSONArray("fileIds"))) { JSONObject f = p.find(s.files(), id); if (f == null || !has(g, "channelIds", f.optString("channelId"))) allowed = false; } if (allowed) { JSONObject copy = new JSONObject(share.toString()); copy.remove("tokenHash"); out.put(copy); } } return out;
    }
    if (name.equals("list_pairings")) { if (!has(g, "reviewGroups", "pairing")) throw new IOException("No se autorizó administrar vínculos."); JSONArray out = new JSONArray(); for (JSONObject pair : s.pairs.values()) { JSONObject copy = new JSONObject(pair.toString()); if (copy.has("peer")) { JSONObject peer = copy.getJSONObject("peer"); copy.put("peer", new JSONObject().put("id", peer.optString("id")).put("name", peer.optString("name"))); } out.put(copy); } return out; }
    if (name.equals("send_file")) {
      if (!g.optBoolean("allowSendFiles")) throw new IOException("No se autorizó enviar archivos.");
      JSONObject f = p.file(args.getString("fileId")); channel(p, g, f.getString("channelId")); JSONObject target = peer(s, g, args.getString("peerId"));
      JSONObject t = s.send(f, target); t.put("agentId", g.getString("id")); p.audit("Archivo enviado por agente", f.optString("name") + " → " + target.optString("name"), g.optString("name")); return new JSONObject().put("id", t.getString("id"));
    }
    if (name.equals("send_direct_message")) {
      if (!g.optBoolean("allowDirectMessages")) throw new IOException("No se autorizó enviar mensajes directos.");
      JSONObject target = peer(s, g, args.getString("peerId")); JSONObject sent = s.chat.send(target.getString("id"), args.getString("text"), "chat", g.getString("id")); p.audit("Mensaje de agente", target.optString("name"), g.optString("name")); return new JSONObject().put("id", sent.getString("id")).put("status", sent.optString("status"));
    }
    if (name.equals("request_action")) {
      String action = args.getString("action"); JSONObject payload = new JSONObject(args.optJSONObject("payload") == null ? "{}" : args.getJSONObject("payload").toString()); validate(p, g, action, payload);
      long count = p.approvals.values().stream().filter(a -> g.optString("id").equals(a.optString("agentId"))).count(); if (count >= 10) throw new IOException("Hay demasiadas solicitudes pendientes.");
      String id = UUID.randomUUID().toString();
      p.approvals.put(id, new JSONObject().put("id", id).put("kind", "operation").put("action", action).put("payload", payload).put("agentId", g.getString("id")).put("agentName", g.optString("name")).put("status", "pending").put("expiresAt", System.currentTimeMillis() + 600000));
      p.audit("Operación de agente pendiente", action, g.optString("name")); s.notifyIncoming("Aprobación de agente", g.optString("name") + ": " + action, "Agentes");
      return new JSONObject().put("status", "requires_human_approval").put("approvalId", id);
    }
    if (name.equals("get_request_status")) {
      JSONObject value = p.approvals.get(args.getString("id")); if (value == null) value = p.agentResults.get(args.getString("id"));
      if (value == null || !g.getString("id").equals(value.optString("agentId")) || value.optLong("expiresAt") <= System.currentTimeMillis()) return new JSONObject().put("status", "not_available");
      JSONObject result = new JSONObject().put("status", value.optString("status", "pending")).put("expiresAt", value.optLong("expiresAt")); if (value.has("result")) result.put("result", value.get("result")); if (value.has("error")) result.put("error", value.optString("error")); return result;
    }
    return null;
  }
  static JSONArray describe(Product p, JSONObject pending) throws Exception {
    JSONObject a = pending.getJSONObject("payload"); String command = pending.getString("action"); JSONArray out = new JSONArray();
    Set<String> files = new LinkedHashSet<>(), channels = new LinkedHashSet<>(), peers = new LinkedHashSet<>();
    if (a.has("fileId")) files.add(a.getString("fileId")); if (command.startsWith("file.")) files.add(a.getString("id"));
    if (a.has("fileIds")) files.addAll(Product.strings(a.getJSONArray("fileIds")));
    if (a.has("channelId")) channels.add(a.getString("channelId")); if (a.has("channelIds")) channels.addAll(Product.strings(a.getJSONArray("channelIds")));
    if (List.of("channel.configure", "channel.refresh").contains(command)) channels.add(a.getString("id"));
    if (a.has("peerIds")) peers.addAll(Product.strings(a.getJSONArray("peerIds"))); if (a.has("peerId")) peers.add(a.getString("peerId"));
    if (command.equals("device.check") || command.equals("device.revoke")) peers.add(a.getString("id"));
    if (command.startsWith("share.") && a.has("id")) { JSONObject share = p.find(p.array("shares"), a.getString("id")); if (share != null) { out.put("Enlace: " + share.optString("label")); files.addAll(Product.strings(share.getJSONArray("fileIds"))); } }
    if (command.startsWith("transfer.")) { JSONObject t = p.s.transfers.get(a.getString("id")); if (t != null) out.put("Transferencia: " + t.optString("name") + " · " + t.optString("peerName")); }
    for (String id : files) { JSONObject f = p.find(p.s.files(), id); if (f != null) out.put("Archivo: " + f.optString("name")); }
    for (String id : channels) { JSONObject c = p.find(p.array("channels"), id); if (c != null) out.put("Canal: " + c.optString("name")); }
    for (String id : peers) { JSONObject peer = p.s.peer(id); if (peer != null) out.put("Equipo: " + peer.optString("name")); }
    if (command.equals("agent.revoke")) { JSONObject g = p.find(p.array("agents"), a.getString("id")); if (g != null) out.put("Credencial: " + g.optString("name")); }
    if (command.equals("channel.configure")) { JSONArray members = p.channel(a.getString("id")).optJSONArray("members"); if (members != null) for (int i = 0; i < members.length(); i++) { String id = members.getJSONObject(i).optString("peerId"); if (!peers.contains(id)) { JSONObject peer = p.s.peer(id); out.put("Se retira del canal: " + (peer == null ? id : peer.optString("name"))); } } }
    if (command.startsWith("pair.") && a.has("id")) { JSONObject pair = p.s.pairs.get(a.getString("id")); if (pair != null) out.put("Compará con el otro equipo: " + pair.optString("code") + " · " + pair.optJSONObject("peer").optString("name")); }
    return out;
  }
  static JSONObject approve(Product p, JSONObject pending, JSONObject grant, String code) throws Exception {
    String command = pending.getString("action"); JSONObject a = pending.getJSONObject("payload"); validate(p, grant, command, a);
    // Mark atomically: no approval can be executed twice, including concurrent UI taps.
    synchronized (pending) { if (!pending.optString("status", "pending").equals("pending") || pending.optLong("expiresAt") <= System.currentTimeMillis()) throw new IOException("Solicitud ya procesada o vencida."); pending.put("status", "executing"); }
    ViaService s = p.s;
    try {
      boolean innerTotp = List.of("channel.configure", "channel.respond", "pair.invite", "pair.start", "pair.accept", "agent.create").contains(command) || command.equals("share.update") && a.optInt("minutes") > 60;
      if (!innerTotp) s.identity.checkTotp(code);
      live(grant);
      JSONObject result = new JSONObject();
      switch (command) {
        case "channel.create": p.createChannel(a.getString("name"), a.optString("description")); break;
        case "channel.configure": s.channels.configure(a.getString("id"), Product.strings(a.getJSONArray("peerIds")), code); break;
        case "channel.respond": if (!a.optBoolean("accept")) s.identity.checkTotp(code); s.channels.respond(a.getString("id"), a.optBoolean("accept"), code); break;
        case "channel.publish": s.channels.publish(a.getString("fileId"), a.getString("channelId")); break;
        case "channel.download": s.channels.download(a.getString("channelId"), a.getString("fileId")); break;
        case "channel.refresh": s.channels.sync(p.channel(a.getString("id"))); break;
        case "message.send": result = p.note(a.getString("channelId"), a.getString("text"), "Agente · " + grant.optString("name")); break;
        case "message.read": s.readDirectMessage(a.getString("id")); break;
        case "file.remove": s.deleteFile(p.file(a.getString("id"))); break;
        case "file.move": p.moveFile(a.getString("id"), a.getString("channelId")); break;
        case "file.open": case "file.export": result.put("localUi", command).put("fileId", a.getString("id")); break;
        case "share.create": result = p.createShare(Product.strings(a.getJSONArray("fileIds")), a.optInt("minutes", 15), a.optString("access", "local"), null, p::phase, true); break;
        case "share.update": p.extend(a.getString("id"), a.getInt("minutes"), code); break;
        case "share.revoke": p.revoke(a.getString("id")); break;
        case "transfer.accept": s.accept(a.getString("id")); break;
        case "transfer.cancel": s.cancel(a.getString("id")); break;
        case "device.check": s.probePeer(s.peer(a.getString("id"))); break;
        case "device.rename": s.rename(a.getString("name")); break;
        case "device.revoke": s.revoke(a.getString("id")); break;
        case "pair.invite": result.put("url", s.pairInvitation(a.getString("host"), code)).put("localUi", "pair.invite"); break;
        case "pair.start": s.startPair(a.getString("host"), a.getInt("port"), code, a.has("url") ? android.net.Uri.parse(a.getString("url")) : null); break;
        case "pair.accept": s.confirmPair(a.getString("id"), code); break;
        case "pair.reject": s.rejectPair(a.getString("id")); break;
        case "preferences.attention": s.getSharedPreferences("attention", 0).edit().putBoolean("priority", a.getBoolean("enabled")).apply(); s.changed(); break;
        case "update.check": Updates.check(s, true); result.put("started", true); break;
        case "update.download": Updates.download(s); result.put("started", true); break;
        case "update.install": result.put("localUi", "update.install"); break;
        case "agent.create": result = p.createAgent(a.getString("name"), Product.strings(a.getJSONArray("channelIds")), Product.strings(a.optJSONArray("roots") == null ? new JSONArray() : a.getJSONArray("roots")), a.optBoolean("allowMessages"), a.optBoolean("allowPublish"), a.optBoolean("allowShareRequests"), code, a); result.put("localUi", "agent.create"); break;
        case "agent.revoke": p.revokeAgent(a.getString("id")); break;
        default: throw new IOException("Operación no disponible.");
      }
      Object publicValue = result;
      if (command.equals("agent.create") || command.equals("pair.invite") || command.equals("share.create") && !grant.optBoolean("allowShareLinks")) publicValue = new JSONObject().put("completed", true).put("deliveredTo", "owner_ui_only");
      else if (result.has("localUi")) publicValue = new JSONObject().put("status", "requires_local_ui");
      p.agentResults.put(pending.getString("id"), new JSONObject().put("agentId", grant.getString("id")).put("status", "completed").put("result", publicValue).put("expiresAt", pending.optLong("expiresAt")));
      p.audit("Operación de agente aprobada", command, grant.optString("name"));
      return result.put("operationAction", command);
    } catch (Exception e) { p.agentResults.put(pending.getString("id"), new JSONObject().put("agentId", grant.getString("id")).put("status", "failed").put("error", "La operación no se completó.").put("expiresAt", pending.optLong("expiresAt"))); throw e; }
    finally { p.approvals.remove(pending.getString("id")); s.changed(); }
  }
}
