package app.via.android;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Local, persistent conversations. Transport is the authenticated paired TLS link. */
final class Chat {
  final ViaService s;
  private final Set<String> sending = ConcurrentHashMap.newKeySet();
  private final Map<String,Long> attempts = new ConcurrentHashMap<>();
  private String convSig = "";
  // Conversation = person (docs/sync.md, core/chat.js): '@nick' for contacts with a nick, the device id otherwise.
  JSONObject st() { return s.identity.state; }
  String convOf(JSONObject peer) { synchronized(s) { return People.convOf(st(), peer); } }
  String convOfId(String id) { synchronized(s) { return People.convOfId(st(), id); } }
  List<JSONObject> devicesOf(String conv) { synchronized(s) { return People.devicesOf(st(), conv); } }
  boolean isOwn(JSONObject peer) { synchronized(s) { return People.isOwn(st(), peer); } }
  JSONObject deliveryPeer(JSONObject m) { synchronized(s) { return People.deliveryPeer(st(), m); } }
  boolean needs(JSONObject m, JSONObject peer) { return People.needs(m, peer.optString("id"), System.currentTimeMillis(), agentLive(m)); }
  JSONArray people(JSONArray devices) throws Exception { synchronized(s) { return People.people(st(), devices); } }
  void normalizeConvs() throws Exception { synchronized(s) { String sig=People.convSig(st()); if(sig.equals(convSig))return; convSig=sig; if(People.normalizeConvs(st()))save(); } }
  Chat(ViaService service) throws Exception {
    s = service;
    synchronized(s) {
      if (!s.identity.state.has("chatIdentity")) s.identity.state.put("chatIdentity", new JSONObject());
      if (!s.identity.state.has("chatPreferences")) s.identity.state.put("chatPreferences", new JSONObject());
      if (!s.identity.state.has("chatEvents")) s.identity.state.put("chatEvents", new JSONArray());
      boolean migrated=false;
      for(int i=0;i<s.peers().length();i++){String id=s.peers().optJSONObject(i).optString("id");JSONObject previous=s.identity.state.getJSONObject("chatPreferences").optJSONObject(id);if(previous==null)previous=new JSONObject();if(previous.optInt("receivePolicyVersion")!=2){previous.put("autoReceiveFiles",true).put("receivePolicyVersion",2);s.identity.state.getJSONObject("chatPreferences").put(id,previous);migrated=true;}}
      JSONArray all=s.identity.state.optJSONArray("messages");
      for(int i=0;all!=null&&i<all.length();i++){JSONObject m=all.optJSONObject(i);if(m!=null&&People.migrateReactions(m))migrated=true;}
      if(migrated)s.identity.save();
      for(int i=0;i<events().length();i++){JSONObject e=events().optJSONObject(i);if(!List.of("completed","failed","cancelled","expired").contains(e.optString("status")))e.put("status","failed");}
    }
  }
  JSONObject identity() { return s.identity.state.optJSONObject("chatIdentity"); }
  String alias() { JSONObject p = identity(); String person = p.optString("person"), device = p.optString("device", s.identity.me.optString("name")); if(device.isEmpty())device=s.identity.me.optString("name"); return person.isEmpty() ? device : person + "@" + device; }
  void profile(String person, String device) throws Exception { synchronized(s) { JSONObject prev = identity(); JSONObject next = new JSONObject().put("person", ViaService.clean(person,40)).put("device", ViaService.clean(device,60)); if (prev != null && !prev.optString("handle").isEmpty()) next.put("handle", prev.optString("handle")); s.identity.state.put("chatIdentity", next); save(); } }
  void save() throws Exception { s.identity.save(); s.changed(); }
  JSONObject prefs(String peerId) { JSONObject p = s.identity.state.optJSONObject("chatPreferences").optJSONObject(peerId); if(p!=null)return p;JSONObject defaults=new JSONObject();try{defaults.put("autoReceiveFiles",!devicesOf(peerId).isEmpty()).put("receivePolicyVersion",2);}catch(Exception ignored){}return defaults; }
  void preferences(String peerId, boolean sticky, boolean muted) throws Exception { preferences(peerId,sticky,muted,prefs(peerId).optBoolean("autoReceiveFiles")); }
  void preferences(String peerId, boolean sticky, boolean muted, boolean autoReceive) throws Exception { if(devicesOf(peerId).isEmpty()) throw new Exception("Equipo no vinculado."); synchronized(s) { s.identity.state.getJSONObject("chatPreferences").put(peerId,new JSONObject().put("allowSticky",sticky).put("muted",muted).put("autoReceiveFiles",autoReceive).put("receivePolicyVersion",2)); save(); } }
  JSONArray messages() { return s.product.array("messages"); }
  JSONArray events() { return s.identity.state.optJSONArray("chatEvents"); }
  boolean agentLive(JSONObject m) { if (!m.has("agentId")) return true; JSONObject g=s.product.find(s.product.array("agents"),m.optString("agentId")); return AgentControl.active(g); }
  String messageText(String value)throws Exception {if(value==null||value.trim().isEmpty())throw new Exception("Escribí un mensaje.");if(value.length()>4000)throw new Exception("El texto supera los 4000 caracteres. Acortalo antes de enviar.");return value;}
  void dismissHistory(String id)throws Exception {synchronized(s){for(int i=0;i<messages().length();i++){JSONObject m=messages().optJSONObject(i);if(m.optBoolean("direct")&&(id==null||m.optString("id").equals(id)))m.put("historyDismissed",true);}save();}}
  void deleteMessage(String id, boolean forEveryone) throws Exception {
    if(id==null||id.isEmpty())return;
    JSONObject removed=null;
    synchronized(s){
      JSONArray all=messages();
      JSONArray kept=new JSONArray();
      for(int i=0;i<all.length();i++){
        JSONObject m=all.optJSONObject(i);
        if(m!=null&&m.optString("id").equals(id)){removed=m;continue;}
        if(m!=null)kept.put(m);
      }
      if(removed!=null){s.identity.state.put("messages",kept);save();}
    }
    if(forEveryone&&removed!=null&&removed.optBoolean("direct")&&removed.optString("direction").equals("out")){
      String targetId=removed.optString("id");
      if(!targetId.isEmpty()) for(JSONObject peer:devicesOf(removed.optString("peerId"))){
        s.work.execute(()->{try{s.remoteChat.paired(peer,"/peer/chat/delete","POST",new JSONObject().put("id",targetId),false);}catch(Exception ignored){}});
      }
    }
  }
  JSONObject applyRemoteDelete(JSONObject peer, JSONObject p) throws Exception {
    String targetId=p!=null?p.optString("id",""):"";
    if(targetId.isEmpty()||!targetId.replace('-','_').matches("[a-zA-Z0-9_]{1,80}"))return new JSONObject().put("ok",true).put("deleted",false);
    boolean deleted=false;
    String peerId=peer!=null?convOf(peer):"";
    if(peerId.isEmpty())return new JSONObject().put("ok",true).put("deleted",false);
    // A peer may only delete what IT sent into ITS conversation: never my outgoing messages, never another chat (review M8).
    synchronized(s){
      JSONArray all=messages();
      JSONArray kept=new JSONArray();
      for(int i=0;i<all.length();i++){
        JSONObject m=all.optJSONObject(i);
        if(m!=null&&m.optBoolean("direct")&&!"out".equals(m.optString("direction"))&&m.optString("peerId").equals(peerId)&&(m.optString("remoteId").equals(targetId)||m.optString("id").equals(targetId))){deleted=true;continue;}
        if(m!=null)kept.put(m);
      }
      if(deleted){s.identity.state.put("messages",kept);save();}
    }
    return new JSONObject().put("ok",true).put("deleted",deleted);
  }
  // Reactions are { self, peer } like the Mac, web and the device sync: one emoji of mine, one of theirs.
  void toggleReaction(String messageId, String emoji) throws Exception {
    if (messageId == null || messageId.isEmpty()) return;
    JSONObject target = null;
    String finalSelf;
    synchronized(s) {
      for (int i = 0; i < messages().length(); i++) {
        JSONObject m = messages().optJSONObject(i);
        if (m != null && messageId.equals(m.optString("id"))) { target = m; break; }
      }
      if (target == null) return;
      finalSelf = People.reactSelf(target, emoji);
      save();
    }
    if (!target.optBoolean("direct") || target.optString("peerId").isEmpty()) return;
    String wireTargetId = People.wireId(target);
    for (JSONObject peer : devicesOf(target.optString("peerId"))) {
      s.work.execute(() -> {
        try {
          s.remoteChat.paired(peer, "/peer/chat/react", "POST", new JSONObject().put("id", wireTargetId).put("emoji", finalSelf), false);
        } catch (Exception ignored) {}
      });
    }
  }
  JSONObject applyRemoteReaction(JSONObject peer, JSONObject p) throws Exception {
    synchronized(s) { if (People.applyRemoteReaction(st(), peer, p)) save(); }
    return new JSONObject().put("ok", true);
  }
  JSONObject applyRemotePin(JSONObject peer, JSONObject p) throws Exception {
    synchronized(s) { if (People.applyRemotePin(st(), peer, p, System.currentTimeMillis())) save(); }
    return new JSONObject().put("ok", true);
  }
  JSONObject send(String peerId, String value, String kind, String agentId) throws Exception {
    peerId=convOfId(peerId); List<JSONObject> devices=devicesOf(peerId); if(devices.isEmpty()) throw new Exception("Equipo no vinculado.");
    String text=messageText(value);
    JSONObject m;
    synchronized(s) {
      int count=0; for(int i=0;i<messages().length();i++) if(messages().optJSONObject(i).optString("status").equals("pending")) count++;
      if(count>=200) throw new Exception("Hay demasiados mensajes pendientes.");
      m=new JSONObject().put("id",UUID.randomUUID().toString()).put("channelId","personal").put("direct",true).put("peerId",peerId).put("direction","out").put("text",text).put("kind",kind.equals("sticky")?"sticky":"chat").put("author",alias()).put("at",System.currentTimeMillis()).put("status","pending");
      if(agentId!=null) m.put("agentId",agentId); People.startFan(m,devices); messages().put(m); save();
    }
    for(JSONObject peer:devices) deliver(m,peer); return m;
  }
  JSONObject wire(JSONObject m) throws Exception { return new JSONObject().put("id",m.getString("id")).put("text",m.getString("text")).put("kind",m.optString("kind","chat")).put("alias",m.optString("author")).put("at",m.optLong("at")); }
  JSONObject receive(JSONObject peer, JSONObject p) throws Exception {
    String text=messageText(p.getString("text"));
    String remoteId=p.optString("id"); if(!remoteId.matches("[a-zA-Z0-9_-]{1,80}")) remoteId="";
    JSONObject m;
    synchronized(s) {
      String conv=People.convOf(st(),peer);
      JSONObject old=People.priorIncoming(st(),conv,remoteId);
      if(old!=null) return new JSONObject().put("ok",true).put("id",remoteId).put("alias",alias()).put("chat",true).put("readAt",old.optLong("readAt"));
      String author=ViaService.clean(p.optString("alias",peer.optString("name")),101); if(!author.isEmpty()) peer.put("chatAlias",author);
      JSONObject rawAgent=p.optJSONObject("agent");
      String agentName=rawAgent!=null ? ViaService.clean(rawAgent.optString("name"),60) : "";
      String ownerLabel=!author.isEmpty()?author:peer.optString("name");
      String displayAuthor=!agentName.isEmpty() ? (agentName+" · agente de "+ownerLabel) : ownerLabel;
      boolean sticky=p.optString("kind").equals("sticky") && prefs(peer.optString("id")).optBoolean("allowSticky");
      JSONObject rawDecision=p.optString("kind").equals("decision") ? p.optJSONObject("decision") : null;
      boolean isDecision=rawDecision!=null && !rawDecision.optString("title").trim().isEmpty() && rawDecision.optJSONArray("options")!=null && rawDecision.optJSONArray("options").length()>=2;
      String kind=isDecision?"decision":(sticky?"sticky":"chat");
      m=new JSONObject().put("id",UUID.randomUUID().toString()).put("channelId","personal").put("direct",true).put("peerId",conv).put("direction","in").put("text",text).put("author",displayAuthor).put("at",System.currentTimeMillis()).put("kind",kind);
      if(!remoteId.isEmpty()) m.put("remoteId",remoteId); if(sticky) m.put("stickyState","pending");
      if(!conv.equals(peer.optString("id"))) m.put("via",peer.optString("id"));
      if(!agentName.isEmpty()) m.put("agent", new JSONObject().put("name", agentName));
      if(isDecision) m.put("decision", rawDecision);
      messages().put(m); save();
    }
    if(!prefs(peer.optString("id")).optBoolean("muted")) s.notifyChat(peer,m);
    return new JSONObject().put("ok",true).put("id",remoteId).put("alias",alias()).put("chat",true);
  }
  JSONObject answerDecision(String id, String optionId, String note) throws Exception {
    JSONObject m=s.product.find(messages(),id);
    if(m==null || !m.optString("kind").equals("decision") || m.optJSONObject("decision")==null) throw new Exception("Tarjeta de decisión no encontrada.");
    JSONObject dec=m.getJSONObject("decision");
    if("answered".equals(dec.optString("status"))) return new JSONObject().put("ok",true).put("id",id).put("decision",dec);
    JSONArray opts=dec.optJSONArray("options");
    JSONObject picked=null;
    if(opts!=null) for(int i=0;i<opts.length();i++){ JSONObject o=opts.optJSONObject(i); if(o!=null && optionId.equals(o.optString("id"))){ picked=o; break; } }
    if(picked==null) throw new Exception("Elegí una opción válida.");
    String cleanNote=dec.optBoolean("allowFreeText") ? ViaService.clean(note==null?"":note,500) : "";
    long answeredAt=System.currentTimeMillis();
    String deviceId=s.identity.me.optString("id");
    String wireTargetId=m.optString("direction").equals("out") ? m.optString("id") : (m.has("remoteId") ? m.optString("remoteId") : m.optString("id"));
    String signPayload="via.decision.v1|"+wireTargetId+"|"+picked.optString("id")+"|"+cleanNote+"|"+answeredAt+"|"+deviceId;
    String sig=s.identity.sign(signPayload);
    JSONObject answer=new JSONObject()
      .put("optionId", picked.optString("id"))
      .put("optionLabel", picked.optString("label"))
      .put("answeredBy", alias())
      .put("deviceId", deviceId)
      .put("answeredAt", answeredAt)
      .put("signature", sig)
      .put("verified", true);
    if(!cleanNote.isEmpty()) answer.put("note", cleanNote);
    synchronized(s) {
      dec.put("status","answered").put("answer",answer);
      save();
    }
    if(m.optBoolean("direct") && !m.optString("direction").equals("out")) {
      JSONObject peer=deliveryPeer(m);
      if(peer!=null && !wireTargetId.isEmpty()) {
        JSONObject wireBody=new JSONObject()
          .put("id", wireTargetId)
          .put("optionId", picked.optString("id"))
          .put("note", cleanNote)
          .put("answeredBy", alias())
          .put("deviceId", deviceId)
          .put("answeredAt", answeredAt)
          .put("signature", sig);
        s.work.execute(()->{ try { s.remoteChat.paired(peer,"/peer/chat/decision-answer","POST",wireBody,false); } catch(Exception ignored){} });
      }
    }
    return new JSONObject().put("ok",true).put("id",id).put("decision",dec);
  }
  JSONObject applyRemoteDecisionAnswer(JSONObject peer, JSONObject p) throws Exception {
    String targetId=ViaService.clean(p.optString("id"),80);
    String optionId=ViaService.clean(p.optString("optionId"),40);
    if(targetId.isEmpty() || optionId.isEmpty()) throw new Exception("Respuesta de decisión inválida.");
    JSONObject m=null;
    synchronized(s) {
      for(int i=0;i<messages().length();i++) {
        JSONObject v=messages().optJSONObject(i);
        if(v.optBoolean("direct") && v.optString("peerId").equals(People.convOf(st(),peer)) && v.optString("kind").equals("decision") && v.optJSONObject("decision")!=null && (v.optString("id").equals(targetId) || v.optString("remoteId").equals(targetId))) { m=v; break; }
      }
    }
    if(m==null) return new JSONObject().put("ok",true).put("ignored",true);
    JSONObject dec=m.getJSONObject("decision");
    if("answered".equals(dec.optString("status"))) return new JSONObject().put("ok",true).put("id",m.optString("id")).put("alreadyAnswered",true);
    JSONArray opts=dec.optJSONArray("options");
    JSONObject picked=null;
    if(opts!=null) for(int i=0;i<opts.length();i++){ JSONObject o=opts.optJSONObject(i); if(o!=null && optionId.equals(o.optString("id"))){ picked=o; break; } }
    if(picked==null) throw new Exception("Opción de decisión inválida.");
    String cleanNote=dec.optBoolean("allowFreeText") ? ViaService.clean(p.optString("note"),500) : "";
    long answeredAt=p.optLong("answeredAt",0);
    String deviceId=ViaService.clean(p.optString("deviceId"),80);
    String sig=p.optString("signature");
    String pub=peer.optString("publicKey");
    if(sig.isEmpty() || pub.isEmpty() || !deviceId.equals(peer.optString("id")) || answeredAt<=0) throw new Exception("Firma de decisión faltante o inválida.");
    String expectedPayload="via.decision.v1|"+targetId+"|"+picked.optString("id")+"|"+cleanNote+"|"+answeredAt+"|"+deviceId;
    if(!Identity.verify(pub, expectedPayload, sig)) throw new Exception("Firma criptográfica de decisión inválida.");
    JSONObject answer=new JSONObject()
      .put("optionId", picked.optString("id"))
      .put("optionLabel", picked.optString("label"))
      .put("answeredBy", ViaService.clean(p.optString("answeredBy", peer.optString("name")),101))
      .put("deviceId", deviceId)
      .put("answeredAt", answeredAt)
      .put("signature", sig)
      .put("verified", true);
    if(!cleanNote.isEmpty()) answer.put("note", cleanNote);
    synchronized(s) {
      dec.put("status","answered").put("answer",answer);
      save();
    }
    return new JSONObject().put("ok",true).put("id",m.optString("id")).put("decision",dec);
  }
  void read(String id) throws Exception {
    JSONObject m=s.product.find(messages(),id); if(m==null || !m.optBoolean("direct") || m.optString("direction").equals("out")) return;
    synchronized(s) { if(!m.has("readAt")) { m.put("readAt",System.currentTimeMillis()); save(); } }
    s.clearIncomingNotification("message:"+id); receipt(m);
  }
  void readPeer(String peerId) throws Exception {
    String conv=convOfId(peerId);
    synchronized(s){boolean dirty=false;for(int i=0;i<messages().length();i++){JSONObject m=messages().optJSONObject(i);if(m.optBoolean("direct")&&m.optString("peerId").equals(conv)&&!m.optString("direction").equals("out")&&!m.has("readAt")){m.put("readAt",System.currentTimeMillis());dirty=true;}}if(dirty)save();}
    receiptPeer(conv);
    android.app.NotificationManager nm=s.getSystemService(android.app.NotificationManager.class);
    nm.cancel(2000+(conv.hashCode()&0x3fffffff));nm.cancel(2000+(peerId.hashCode()&0x3fffffff));
    for(JSONObject d:devicesOf(conv))nm.cancel(2000+(d.optString("id").hashCode()&0x3fffffff));
  }
  void sticky(String id,String state) throws Exception { JSONObject m=s.product.find(messages(),id); if(m==null || !m.optString("kind").equals("sticky") || m.optString("direction").equals("out") || !List.of("resolved","snoozed","pending").contains(state)) throw new Exception("Nota no disponible."); synchronized(s) { m.put("stickyState",state).put("snoozedUntil",state.equals("snoozed")?System.currentTimeMillis()+3600000:0); save(); } }
  JSONArray receipts(String peerId) throws Exception { JSONArray out=new JSONArray(); synchronized(s) { String conv=People.convOfId(st(),peerId); for(int i=Math.max(0,messages().length()-500);i<messages().length();i++){ JSONObject m=messages().optJSONObject(i); String via=m.optString("via",""); if(m.optString("peerId").equals(conv)&&(via.isEmpty()||via.equals(peerId))&&!m.optString("direction").equals("out")&&m.has("remoteId")&&m.has("readAt")) out.put(new JSONObject().put("id",m.optString("remoteId")).put("readAt",m.optLong("readAt"))); } } return out; }
  void receiveReceipts(String peerId,JSONArray a) throws Exception { if(a==null)return; synchronized(s) { String conv=People.convOfId(st(),peerId); boolean dirty=false; for(int i=0;i<Math.min(a.length(),200);i++){JSONObject r=a.optJSONObject(i);if(r==null||r.optLong("readAt")<=0)continue;for(int j=0;j<messages().length();j++){JSONObject m=messages().optJSONObject(j);if(m.optString("id").equals(r.optString("id"))&&m.optString("peerId").equals(conv)&&m.optString("direction").equals("out")&&!m.has("readAt")){m.put("readAt",System.currentTimeMillis()).put("status","read");dirty=true;}}}if(dirty)save();} }
  // Fan-out (core/chat.js deliver): one attempt per (message, device); the first device that accepts makes it delivered,
  // the others keep being tried while m.fan says they lack it (24 h).
  void deliver(JSONObject m,JSONObject peer) {
    synchronized(s){for(int i=0;i<messages().length();i++){JSONObject v=messages().optJSONObject(i);if(v.optString("peerId").equals(m.optString("peerId"))&&v.optString("direction").equals("out")&&v.optString("status").equals("pending")&&v.optLong("at")<m.optLong("at")&&!People.boxed(v,peer.optString("id"),System.currentTimeMillis()))return;}}
    String key="send:"+peer.optString("id"),mk=m.optString("id")+":"+peer.optString("id"); if(!needs(m,peer)||!sending.add(key))return;
    if(!sending.add(mk)){sending.remove(key);return;}
    attempts.put(mk,System.currentTimeMillis());
    try{s.work.execute(()->{try { JSONObject r=s.remoteChat.paired(peer,"/peer/message","POST",wire(m),false,()->needs(m,peer)); synchronized(s){ People.delivered(m,peer.optString("id"),r.optLong("readAt"),System.currentTimeMillis());if(r.has("alias"))peer.put("chatAlias",ViaService.clean(r.optString("alias"),101));save();} }catch(Exception live){
      // Not reachable live: leave it sealed in the device's relay mailbox; it pulls it when it connects (docs/mailbox.md).
      // Without a mailbox (older Vía, relay off) the persistent queue retries when the peer becomes reachable.
      try{Mailbox mb=s.mailbox;if(needs(m,peer)&&mb!=null&&s.remoteChat!=null&&"online".equals(s.remoteChat.status)){mb.deposit(peer,"chat.message",wire(m));synchronized(s){JSONObject b=m.optJSONObject("boxed");if(b==null){b=new JSONObject();m.put("boxed",b);}b.put(peer.optString("id"),System.currentTimeMillis());save();}}}catch(Exception ignored){}
    }finally{sending.remove(key);sending.remove(mk);}});}
    catch(RuntimeException e){sending.remove(key);sending.remove(mk);}
  }
  /** chat.delivered { ids } (live or from the mailbox): that device processed the message. */
  void delivered(String peerId, JSONArray ids) throws Exception {
    if (ids == null) return;
    synchronized(s) {
      String conv = People.convOfId(st(), peerId); boolean dirty = false; long now = System.currentTimeMillis();
      for (int i = 0; i < Math.min(50, ids.length()); i++) {
        String id = ids.optString(i, "");
        for (int j = 0; j < messages().length(); j++) {
          JSONObject m = messages().optJSONObject(j);
          if (m == null || !m.optString("id").equals(id) || !m.optString("peerId").equals(conv) || !m.optString("direction").equals("out")) continue;
          JSONObject fan = m.optJSONObject("fan");
          if (fan != null && fan.optLong(peerId, 0) == 0) { fan.put(peerId, now); dirty = true; }
          if (m.optString("status").equals("pending")) { m.put("status", "delivered").put("deliveredAt", now); dirty = true; }
          break;
        }
      }
      if (dirty) save();
    }
  }
  void receipt(JSONObject m) { JSONObject peer=deliveryPeer(m); if(peer!=null)sendReceipts(m.optString("peerId"),peer,true); }
  void receiptPeer(String conv) { List<JSONObject> list=devicesOf(conv); for(int i=0;i<list.size();i++)sendReceipts(conv,list.get(i),i==0); }
  void sendReceipts(String conv,JSONObject peer,boolean withoutVia) {
    String key="read:"+peer.optString("id");if(!sending.add(key))return;attempts.put(key,System.currentTimeMillis());
    try{s.work.execute(()->{try{JSONArray batch=new JSONArray();ArrayList<JSONObject> marked=new ArrayList<>();synchronized(s){for(int i=0;i<messages().length()&&batch.length()<200;i++){JSONObject m=messages().optJSONObject(i);String via=m.optString("via","");if(m.optString("peerId").equals(conv)&&(via.isEmpty()?withoutVia:via.equals(peer.optString("id")))&&m.has("remoteId")&&m.has("readAt")&&!m.optBoolean("receiptSent")){batch.put(new JSONObject().put("id",m.optString("remoteId")).put("readAt",m.optLong("readAt")));marked.add(m);}}}if(batch.length()>0){s.remoteChat.paired(peer,"/peer/chat/receipts","POST",new JSONObject().put("receipts",batch),false);synchronized(s){for(JSONObject m:marked)m.put("receiptSent",true);save();}}}catch(Exception ignored){}finally{sending.remove(key);}});}
    catch(RuntimeException e){sending.remove(key);}
  }
  void event(JSONObject t) throws Exception { synchronized(s){if(t.optBoolean("receiptPreparing"))return;JSONObject e=s.product.find(events(),t.optString("id"));if(e==null){ e=new JSONObject().put("id",t.optString("id")).put("type","file").put("peerId",t.optString("peerId")).put("direction",t.optString("direction")).put("name",t.optString("name")).put("size",t.optLong("size")).put("at",t.optLong("createdAt",System.currentTimeMillis())).put("status",t.optString("status")); if(t.has("fileId"))e.put("fileId",t.optString("fileId"));events().put(e);save();}else if(!e.optString("status").equals(t.optString("status"))||!e.optString("fileId").equals(t.optString("fileId"))){e.put("status",t.optString("status"));if(t.has("fileId"))e.put("fileId",t.optString("fileId"));save();}} }
  void tick() {
    try {
      normalizeConvs();
      for(JSONObject t:s.transfers.values()) event(t);
      ArrayList<JSONObject> copy=new ArrayList<>();synchronized(s){for(int i=0;i<messages().length();i++)copy.add(messages().optJSONObject(i));}
      long now=System.currentTimeMillis();
      for(JSONObject m:copy){if(m==null||!m.optBoolean("direct"))continue;
        synchronized(s){if(People.settleFan(m,now))save();}
        if(m.optString("direction").equals("out")&&(m.optString("status").equals("pending")||m.has("fan"))){
          List<JSONObject> devices=devicesOf(m.optString("peerId"));
          if(m.optString("status").equals("pending")&&(devices.isEmpty()||!agentLive(m))){synchronized(s){m.put("status","cancelled");save();}}
          else for(JSONObject p:devices)if(needs(m,p)&&now-attempts.getOrDefault(m.optString("id")+":"+p.optString("id"),0L)>10000)deliver(m,p);
        }
        else if(m.has("readAt")&&!m.optBoolean("receiptSent")&&m.has("remoteId")){String k="read:"+(m.optString("via","").isEmpty()?m.optString("peerId"):m.optString("via"));if(now-attempts.getOrDefault(k,0L)>10000){attempts.put(k,now);receipt(m);}}
        if(m.optString("stickyState").equals("snoozed")&&m.optLong("snoozedUntil")<=now){synchronized(s){m.put("stickyState","pending");save();}}
      }
    } catch(Exception ignored) {}
  }
  ArrayList<JSONObject> entries(String peerId) { ArrayList<JSONObject> out=new ArrayList<>();synchronized(s){String devId=peerId;peerId=People.convOfId(st(),peerId);for(int i=0;i<messages().length();i++){JSONObject m=messages().optJSONObject(i);if(m.optBoolean("direct")&&m.optString("peerId").equals(peerId))out.add(m);}for(int i=0;i<events().length();i++){JSONObject e=events().optJSONObject(i);if(e.optString("peerId").equals(peerId)||e.optString("peerId").equals(devId))out.add(e);}}out.sort(Comparator.comparingLong(x->x.optLong("at")));return out; }
}
