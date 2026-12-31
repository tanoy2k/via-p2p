package app.via.android;
import okhttp3.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Optional encrypted online relay. Owner/MCP endpoints are deliberately absent. */
final class RemoteChat extends WebSocketListener {
  static final long MAX_FILE=5*1024*1024;
  final ViaService s;final OkHttpClient client=new OkHttpClient.Builder().connectTimeout(12,TimeUnit.SECONDS).readTimeout(0,TimeUnit.SECONDS).build();
  final ExecutorService incoming=Executors.newSingleThreadExecutor();
  volatile WebSocket socket;volatile RemoteCrypto crypto;volatile String status="disabled",error="";volatile boolean closed,blocked,mailboxCap,groupsCap;long next,pingAt,pongAt,blockedUntil,helloAt,connectingAt;int retry;String peerSignature="";
  record Pending(String peerId,CompletableFuture<JSONObject> future){}record Cached(long at,JSONObject response){}
  final ConcurrentMap<String,Pending> pending=new ConcurrentHashMap<>();final Map<String,Cached> cache=new LinkedHashMap<>();final Map<String,Long> routes=new ConcurrentHashMap<>();
  final Map<String,File> uploads=new ConcurrentHashMap<>();
  RemoteChat(ViaService s){this.s=s;}
  JSONObject settings(){JSONObject c=s.identity.state.optJSONObject("remoteChat");return c==null?new JSONObject():c;}
  JSONObject snapshot(){try{JSONArray peers=new JSONArray();for(var e:routes.entrySet())if(e.getValue()>System.currentTimeMillis()-90000&&s.peer(e.getKey())!=null)peers.put(new JSONObject().put("id",e.getKey()).put("route","relay"));return new JSONObject().put("enabled",!settings().optString("endpoint").isEmpty()).put("endpoint",settings().optString("endpoint")).put("status",status).put("message",error).put("maxFileBytes",MAX_FILE).put("peers",peers);}catch(Exception e){return new JSONObject();}}
  void configure(boolean enabled,String endpoint,String accessKey)throws Exception{
    // The single place a relay is set: each network only uses its own (docs/test-network.md, relayAllowed in core/remote.js).
    if(enabled&&!Network.allowed(String.valueOf(endpoint)))throw new IOException(Network.CANARY?"Este perfil es de la red de pruebas: sólo puede usar el servidor de pruebas de Vía.":"Este perfil es tu cuenta real: no puede usar el servidor de pruebas. Para probar, usá la app Vía Pruebas.");
    JSONObject config=new JSONObject();if(enabled){java.net.URI u=new java.net.URI(endpoint.trim());if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||(!u.getPath().isEmpty()&&!u.getPath().equals("/")))throw new IOException("Usá la dirección HTTPS del puente, sin rutas.");if(!Network.allowed("https://"+u.getRawAuthority()))throw new IOException(Network.CANARY?"Este perfil es de la red de pruebas: sólo puede usar el servidor de pruebas de Vía.":"Este perfil es tu cuenta real: no puede usar el servidor de pruebas.");if(accessKey.isEmpty())accessKey=settings().optString("accessKey");if(!accessKey.matches("[A-Za-z0-9_-]{43}"))throw new IOException("La clave del puente debe tener 43 caracteres.");config.put("endpoint","https://"+u.getRawAuthority()).put("accessKey",accessKey);}
    disconnect();synchronized(s){s.identity.state.put("remoteChat",config);s.identity.save();}blocked=false;next=0;retry=0;tick();s.changed();
  }
  static final String STAGING_RELAY=Network.STAGING_RELAY;
  // The network is fixed by the build (Network.NAME: the real app is production, Vía Pruebas is canary) and read from
  // there, never from the relay in use or from the screen; the old same-profile "test servers" switch is gone.
  // endpoint: the relay in use, or this network's default while none is set (configured says which).
  JSONObject environment()throws Exception{String ep=settings().optString("endpoint");return new JSONObject().put("env",Network.NAME).put("endpoint",ep.isEmpty()?Network.relay():ep).put("configured",!ep.isEmpty());}
  JSONObject useEnvironment(String env)throws Exception{throw new IOException(Network.CANARY?"La red no se cambia: esta app es sólo la red de pruebas.":"La red no se cambia: para probar, usá la app Vía Pruebas.");}
  /** This network's default relay and key; in Vía Pruebas the key may come from the staging site (blocking). */
  String[] defaults()throws Exception{return new String[]{Network.relay(),Network.key(s,false)};}
  void useDefault()throws Exception{String[] d=defaults();configure(true,d[0],d[1]);}
  /** At start: a relay outside this app's network (the old switch left some) is dropped and the network's default used. */
  void dropForeignRelay(){String ep=settings().optString("endpoint");if(ep.isEmpty()||Network.allowed(ep))return;try{configure(false,"","");}catch(Exception e){android.util.Log.w("Via","dropForeignRelay",e);}try{useDefault();}catch(Exception e){android.util.Log.w("Via","dropForeignRelay",e);}}
  void change(String value,String message){if(status.equals(value)&&error.equals(message))return;status=value;error=message;s.changed();}
  void disconnect(){WebSocket old=socket;socket=null;if(old!=null)old.cancel();crypto=null;routes.clear();for(Pending p:pending.values())p.future.completeExceptionally(new IOException("Conexión remota cerrada."));pending.clear();clearUploads();change("disabled","");}
  void clearUploads(){for(var e:uploads.entrySet()){e.getValue().delete();JSONObject t=s.transfers.get(e.getKey());if(t!=null&&t.optString("status").equals("transferring"))ViaService.put(t,"status","failed");}uploads.clear();}
  void seen(String id){Long old=routes.put(id,System.currentTimeMillis());if(old==null||old<System.currentTimeMillis()-90000)s.changed();}
  void close(){closed=true;disconnect();incoming.shutdownNow();client.dispatcher().executorService().shutdown();client.connectionPool().evictAll();}
  void send(JSONObject frame)throws Exception{WebSocket ws=socket;if(ws==null||!ws.send(frame.toString()))throw new IOException("Puente remoto desconectado.");}
  void relay(JSONObject peer,JSONObject payload)throws Exception{String pk=peer.optString("publicKey","");if(pk.isEmpty())throw new IOException("Falta clave pública.");send(new JSONObject().put("type","relay").put("to",RemoteCrypto.address(pk)).put("payload",payload));}
  boolean isPeerReachableLocally(String peerId){
    if(peerId==null||peerId.isEmpty())return false;
    long cutoff=System.currentTimeMillis()-90000L;
    JSONObject p=s.presence.get(peerId);
    if(p!=null&&"online".equals(p.optString("status"))&&p.optLong("checkedAt")>=cutoff)return true;
    JSONObject n=s.nearby.get(peerId);
    return n!=null&&n.optLong("seenAt")>=cutoff&&(p==null||!"offline".equals(p.optString("status"))||n.optLong("seenAt")>p.optLong("checkedAt"));
  }
  // Peers that already completed a post-quantum handshake (persisted): a later classical hello from them is refused.
  RemoteCrypto.Pins pqPins(){
    Set<String> set=ConcurrentHashMap.newKeySet();
    synchronized(s){JSONArray a=s.identity.state.optJSONArray("pqPeers");if(a!=null)for(int i=0;i<a.length();i++)set.add(a.optString(i));}
    return new RemoteCrypto.Pins(){
      public boolean has(String id){return set.contains(id);}
      // Called under the crypto lock: persist on the incoming thread so the service lock is never taken inside it.
      public void add(String id){if(!set.add(id))return;incoming.execute(()->{synchronized(s){try{JSONArray a=s.identity.state.optJSONArray("pqPeers");if(a==null){a=new JSONArray();s.identity.state.put("pqPeers",a);}a.put(id);s.identity.save();}catch(Exception ignored){}}});}
    };
  }
  JSONObject relayHello(JSONObject peer)throws Exception{
    JSONObject h=crypto.hello(peer);
    h.put("fromPublicKey",s.identity.me.getString("publicKey"))
     .put("fromName",s.identity.me.optString("name","Android"))
     .put("fromAlias",s.chat!=null?s.chat.alias():s.identity.me.optString("name","Android"))
     .put("fromPlatform","android");
    return h;
  }
  void tick(){
    if(closed)return;try{
      for(var e:uploads.entrySet()){JSONObject t=s.transfers.get(e.getKey());if(t==null||s.peer(t.optString("peerId"))==null||t.optLong("expiresAt")<System.currentTimeMillis()||List.of("cancelled","failed").contains(t.optString("status"))){e.getValue().delete();uploads.remove(e.getKey());if(t!=null&&!t.optString("status").equals("cancelled"))t.put("status","failed");}}
      if(settings().optString("endpoint").isEmpty())return;
      String sig=allowed().toString();
      if(socket!=null&&!peerSignature.equals(sig)){
        peerSignature=sig;
        if(!s.identity.state.optBoolean("allowAnonymousMessages",true)){disconnect();next=0;}
        else if("online".equals(status)&&crypto!=null){JSONArray peers=s.peers();for(int i=0;i<peers.length();i++){JSONObject peer=peers.getJSONObject(i);if(peer.optString("publicKey").isEmpty()||crypto.has(peer.optString("id"))||isPeerReachableLocally(peer.optString("id")))continue;try{relay(peer,relayHello(peer));}catch(Exception ignored){}}}
      }
      if(blocked&&System.currentTimeMillis()>=blockedUntil)blocked=false;
      if(socket==null&&!blocked&&System.currentTimeMillis()>=next)connect();
      if(socket!=null&&status.equals("connecting")&&System.currentTimeMillis()-connectingAt>15000){socket.cancel();return;}
      if(socket!=null&&status.equals("online")&&System.currentTimeMillis()-helloAt>60000){helloAt=System.currentTimeMillis();JSONArray peers=s.peers();for(int i=0;i<peers.length();i++){JSONObject peer=peers.getJSONObject(i);if(peer.optString("publicKey").isEmpty()||isPeerReachableLocally(peer.optString("id")))continue;try{relay(peer,relayHello(peer));}catch(Exception ignored){}}}
      if(socket!=null&&status.equals("online")&&System.currentTimeMillis()-pingAt>30000){if(pingAt>0&&System.currentTimeMillis()-pongAt>90000){socket.cancel();return;}pingAt=System.currentTimeMillis();socket.send("ping");}
    }catch(Exception ignored){}
  }
  JSONArray allowed()throws Exception{ArrayList<String> values=new ArrayList<>();JSONArray peers=s.peers();for(int i=0;i<peers.length();i++){String pk=peers.getJSONObject(i).optString("publicKey","");if(pk.isEmpty())continue;try{values.add(RemoteCrypto.address(pk));}catch(Exception ignored){}}AccountLink al=s.accountLink;if(al!=null)values.addAll(al.relayAllowed());Collections.sort(values);return new JSONArray(values);}
  synchronized void connect()throws Exception{
    peerSignature=allowed().toString();crypto=new RemoteCrypto(s.identity,pqPins());change("connecting","");String address=RemoteCrypto.address(s.identity.me.getString("publicKey"));pingAt=0;pongAt=System.currentTimeMillis();helloAt=pongAt;connectingAt=pongAt;
    Request req=new Request.Builder().url(settings().getString("endpoint").replace("https:","wss:")+"/v1/connect/"+address).header("Sec-WebSocket-Protocol","via.v1, token."+settings().getString("accessKey")).build();socket=client.newWebSocket(req,this);
  }
  @Override public void onMessage(WebSocket ws,String raw){if(ws!=socket)return;if(raw.equals("pong")){pongAt=System.currentTimeMillis();return;}if(raw.length()>61440){ws.close(1008,"Size");return;}try{incoming.execute(()->{try{if(ws==socket)receive(new JSONObject(raw));}catch(Exception ignored){}});}catch(RejectedExecutionException ignored){}}
  @Override public void onFailure(WebSocket ws,Throwable t,Response response){disconnected(ws);}
  @Override public void onClosing(WebSocket ws,int code,String reason){ws.close(code,reason);disconnected(ws);}
  @Override public void onClosed(WebSocket ws,int code,String reason){disconnected(ws);}
  synchronized void disconnected(WebSocket ws){if(ws!=socket)return;socket=null;crypto=null;routes.clear();Mailbox mb=s.mailbox;if(mb!=null)mb.stop();clearUploads();next=System.currentTimeMillis()+Math.min(60000,1000L*(1L<<Math.min(retry++,6)))+new java.security.SecureRandom().nextInt(1000);for(Pending p:pending.values())p.future.completeExceptionally(new IOException("El puente se desconectó. Se reintentará."));pending.clear();for(GroupWait w:groupWait.values())w.future.completeExceptionally(new IOException("Conexión remota cerrada."));groupWait.clear();groupsCap=false;change(blocked?"limited":"offline",blocked?"Se alcanzó el límite diario del puente.":"Sin conexión con el puente. Se reintentará automáticamente.");}
  void receive(JSONObject frame)throws Exception{
    String type=frame.optString("type");
    if(type.equals("challenge")){String pub=s.identity.me.getString("publicKey").replaceAll("-----[^-]+-----", "").replaceAll("\\s", "");send(new JSONObject().put("type","auth").put("publicKey",Identity.b64(android.util.Base64.decode(pub,android.util.Base64.DEFAULT))).put("signature",s.identity.sign("via-relay-auth-v1\n"+RemoteCrypto.address(s.identity.me.getString("publicKey"))+"\n"+frame.getString("nonce"))).put("allowed",allowed()).put("allowAnonymous",s.identity.state.optBoolean("allowAnonymousMessages",true)));return;}
    if(type.startsWith("mailbox.")){Mailbox m=s.mailbox;if(m!=null)m.frame(frame);return;}
    if(type.equals("group.stored")||type.equals("group.chain")){String k=type+":"+frame.optString("slot");GroupWait w=groupWait.get(k);if(w==null)return;
      // A late group.stored for a put that already timed out must not answer the next put on that slot: match the version.
      if(type.equals("group.stored")&&!String.valueOf(frame.opt("version")).equals(String.valueOf(w.version)))return;
      if(groupWait.remove(k,w))w.future.complete(frame);return;}
    if(type.equals("limited")){blocked=true;blockedUntil=(System.currentTimeMillis()/86400000+1)*86400000;return;}
    if(type.equals("ready")){retry=0;JSONArray caps=frame.optJSONArray("caps");boolean mbCap=false,grCap=false;if(caps!=null)for(int c=0;c<caps.length();c++){if("mailbox1".equals(caps.optString(c)))mbCap=true;if("groups1".equals(caps.optString(c)))grCap=true;}mailboxCap=mbCap;groupsCap=grCap;change("online","");Mailbox mb=s.mailbox;if(mb!=null&&mbCap)mb.onReady();JSONArray peers=s.peers();for(int i=0;i<peers.length();i++){JSONObject peer=peers.getJSONObject(i);if(peer.optString("publicKey").isEmpty()||isPeerReachableLocally(peer.optString("id")))continue;try{relay(peer,relayHello(peer));}catch(Exception ignored){}}return;}
    if(!type.equals("relay")||crypto==null)return;
    // Easy device linking (AccountLink): frames from a device that is not a contact yet, each checked there.
    {AccountLink al=s.accountLink;if(al!=null&&al.onFrame(frame))return;}
    JSONObject peer=null;JSONArray peers=s.peers();for(int i=0;i<peers.length();i++){JSONObject candidate=peers.getJSONObject(i);String pk=candidate.optString("publicKey","");if(pk.isEmpty())continue;try{if(RemoteCrypto.address(pk).equals(frame.optString("from"))){peer=candidate;break;}}catch(Exception ignored){}}
    if(peer==null&&s.identity.state.optBoolean("allowAnonymousMessages",true)){
      JSONObject payloadPreview=frame.optJSONObject("payload");
      String fp=payloadPreview!=null?payloadPreview.optString("fromPublicKey",""):"";
      if(!fp.isEmpty()&&RemoteCrypto.address(fp).equals(frame.optString("from"))){
        // The id of a stranger is its relay address (sha256 of its key): a chosen id could replace a contact (review H5).
        String senderId=frame.optString("from");
        JSONObject incomingPeer=new JSONObject()
            .put("id",senderId)
            .put("publicKey",fp)
            .put("name",payloadPreview.optString("fromName","@anonimo"))
            .put("person",payloadPreview.optString("fromPerson",payloadPreview.optString("fromName","@anonimo")))
            .put("handle",payloadPreview.optString("fromHandle",""))
            .put("platform",payloadPreview.optString("fromPlatform","web"))
            .put("anonymous",true);
        try{peer=s.addNearbyUser(incomingPeer);}catch(Exception refused){return;}
      }
    }
    if(peer==null)return;
    JSONObject payload=frame.getJSONObject("payload");if(payload.optString("type").equals("hello")){boolean changed=crypto.accept(peer,payload);seen(peer.getString("id"));if(changed)relay(peer,relayHello(peer));return;}
    JSONObject value=crypto.open(peer,payload);seen(peer.getString("id"));
    if(value.optString("kind").equals("response")){Pending p=pending.get(value.optString("id"));if(p==null||!p.peerId.equals(peer.getString("id")))return;if(value.has("error"))p.future.completeExceptionally(new IOException(value.getString("error")));else p.future.complete(value.getJSONObject("body"));return;}
    if(!value.optString("kind").equals("request")||value.optString("id").length()!=36)return;
    String key=peer.getString("id")+":"+value.getString("id");cache.entrySet().removeIf(e->e.getValue().at<System.currentTimeMillis()-120000);Cached saved=cache.get(key);JSONObject response;
    if(saved!=null)response=saved.response;else{if(cache.size()>=256)return;response=new JSONObject().put("kind","response").put("id",value.getString("id"));try{response.put("body",dispatch(peer,value.getString("op"),value.optJSONObject("body")==null?new JSONObject():value.getJSONObject("body")));}catch(Exception e){response.put("error","El equipo rechazó la operación o el envío ya no está disponible.");}cache.put(key,new Cached(System.currentTimeMillis(),response));}
    if(s.peer(peer.getString("id"))!=null&&crypto!=null)relay(peer,crypto.seal(peer,response));
  }
  // Group slots on the relay (docs/groups.md §5, core/remote.js groupCall): {type:'group.put'|'group.get', slot, ...} →
  // {type:'group.stored'|'group.chain', slot, ...}. Only when the relay said 'groups1'; calls for one slot wait in line
  // (one outstanding reply per slot and type), so a reply is never handed to the wrong caller.
  record GroupWait(Object version,CompletableFuture<JSONObject> future){}
  final ConcurrentMap<String,GroupWait> groupWait=new ConcurrentHashMap<>();
  private final Object[] groupLines=new Object[32];{for(int i=0;i<groupLines.length;i++)groupLines[i]=new Object();}
  JSONObject groupCall(JSONObject frame)throws Exception{
    if(!groupsCap)throw new IOException("El servidor de Vía todavía no admite grupos.");
    String slot=frame.optString("slot");
    synchronized(groupLines[(slot.hashCode()&0x7fffffff)%groupLines.length]){
      String k=("group.put".equals(frame.optString("type"))?"group.stored":"group.chain")+":"+slot;
      CompletableFuture<JSONObject> f=new CompletableFuture<>();GroupWait w=new GroupWait(frame.opt("version"),f);groupWait.put(k,w);
      try{send(frame);return f.get(15,TimeUnit.SECONDS);}
      catch(TimeoutException e){throw new IOException("El servidor de Vía no respondió.");}
      catch(ExecutionException e){throw e.getCause() instanceof Exception?(Exception)e.getCause():e;}
      finally{groupWait.remove(k,w);}
    }
  }
  JSONObject request(JSONObject peer,String op,JSONObject body)throws Exception{return request(peer,op,body,()->true);}
  JSONObject request(JSONObject peer,String op,JSONObject body,java.util.function.BooleanSupplier allowed)throws Exception{
    RemoteCrypto c=crypto;if(!status.equals("online")||c==null||s.peer(peer.optString("id"))==null)throw new IOException("El puente remoto no está disponible.");
    if(!c.has(peer.getString("id"))){relay(peer,relayHello(peer));for(int i=0;i<30&&!c.has(peer.getString("id"));i++)Thread.sleep(100);}
    if(s.peer(peer.optString("id"))==null||!allowed.getAsBoolean())throw new IOException("El permiso del envío ya no está vigente.");
    if(!c.has(peer.getString("id"))||pending.size()>=8)throw new IOException("El destinatario está desconectado.");
    String id=UUID.randomUUID().toString();CompletableFuture<JSONObject> future=new CompletableFuture<>();pending.put(id,new Pending(peer.getString("id"),future));
    try{relay(peer,c.seal(peer,new JSONObject().put("kind","request").put("id",id).put("op",op).put("body",body==null?new JSONObject():body)));return future.get(12,TimeUnit.SECONDS);}finally{pending.remove(id);}
  }
  JSONObject paired(JSONObject peer,String route,String method,JSONObject body,boolean remoteOnly)throws Exception{return paired(peer,route,method,body,remoteOnly,()->true);}
  JSONObject paired(JSONObject peer,String route,String method,JSONObject body,boolean remoteOnly,java.util.function.BooleanSupplier allowed)throws Exception{
    if(!allowed.getAsBoolean())throw new IOException("El permiso del envío ya no está vigente.");
    String op=route.equals("/peer/message")?"chat.message":route.equals("/peer/chat/receipts")?"chat.receipts":route.equals("/peer/chat/delete")?"chat.delete":route.equals("/peer/chat/react")?"chat.react":route.equals("/peer/chat/pin")?"chat.pin":route.equals("/peer/chat/decision-answer")?"chat.decision-answer":route.equals("/peer/approval/offer")?"approval.offer":route.equals("/peer/approval/resolve")?"approval.resolve":route.equals("/peer/offer")?"file.offer":route.startsWith("/peer/offer/")?"file.status":null;
    if(op==null)return PeerClient.request(s.identity,peer,route,method,body,null,null,null);
    JSONObject payload=op.equals("file.status")?new JSONObject().put("id",route.substring(12)):body;
    if(remoteOnly||peer.optString("host").isEmpty()||peer.optInt("port")<=0)return request(peer,op,payload,allowed).put("via","relay");
    android.net.Network wifi=s.wifiNetwork();
    try{return PeerClient.request(s.identity,peer,route,method,body,null,null,null,java.util.Collections.emptyMap(),wifi,settings().optString("endpoint").isEmpty()?12000:2500).put("via","local");}catch(Exception e){if(e instanceof PeerClient.PeerException||settings().optString("endpoint").isEmpty())throw e;return request(peer,op,payload,allowed).put("via","relay");}
  }
  void upload(JSONObject peer,String id,File file,java.util.function.LongConsumer progress)throws Exception{
    if(file.length()>MAX_FILE)throw new IOException("El puente admite archivos de hasta 5 MB. Usá tu red local para archivos mayores.");request(peer,"file.start",new JSONObject().put("id",id));
    try(InputStream in=new FileInputStream(file)){byte[] buffer=new byte[24576];long offset=0;int n;while((n=in.read(buffer))!=-1){if(Thread.currentThread().isInterrupted()||!s.running)throw new IOException("Transferencia cancelada.");request(peer,"file.chunk",new JSONObject().put("id",id).put("offset",offset).put("data",Identity.b64(Arrays.copyOf(buffer,n))));offset+=n;if(progress!=null)progress.accept(offset);}request(peer,"file.finish",new JSONObject().put("id",id));}catch(Exception e){try{request(peer,"file.cancel",new JSONObject().put("id",id));}catch(Exception ignored){}throw e;}
  }
  JSONObject dispatch(JSONObject peer,String op,JSONObject p)throws Exception{
    if(s.peer(peer.getString("id"))==null)throw new IOException("Equipo no vinculado.");
    if(op.equals("chat.message"))return s.chat.receive(peer,p);
    if(op.equals("account.sync")){if(s.deviceSync==null)throw new IOException("Sincronización no disponible.");return s.deviceSync.serve(peer,p);}
    if(op.equals("chat.receipts")){s.chat.receiveReceipts(peer.getString("id"),p.optJSONArray("receipts"));return new JSONObject().put("ok",true);}
    if(op.equals("chat.delete"))return s.chat.applyRemoteDelete(peer,p);
    if(op.equals("chat.react"))return s.chat.applyRemoteReaction(peer,p);
    if(op.equals("chat.delivered")){s.chat.delivered(peer.getString("id"),p.optJSONArray("ids"));return new JSONObject().put("ok",true);}
    if(op.equals("chat.pin"))return s.chat.applyRemotePin(peer,p);
    if(op.equals("chat.decision-answer"))return s.chat.applyRemoteDecisionAnswer(peer,p);
    if(op.equals("approval.offer"))return s.receiveRemoteApprovalOffer(peer,p);
    if(op.equals("file.offer")){
      long size=p.getLong("size");if(size<0||size>MAX_FILE||!p.getString("sha256").matches("[a-f0-9]{64}"))throw new IOException("Archivo inválido.");
      if(s.transfers.values().stream().filter(t->List.of("pending","accepted","transferring").contains(t.optString("status"))).count()>=5)throw new IOException("Demasiados envíos pendientes.");
      String id=UUID.randomUUID().toString();JSONObject t=new JSONObject().put("id",id).put("direction","in").put("peerId",peer.getString("id")).put("peerName",peer.optString("name")).put("name",ViaService.safeName(p.getString("name"))).put("size",size).put("sha256",p.getString("sha256")).put("status","pending").put("bytes",0).put("createdAt",System.currentTimeMillis()).put("expiresAt",System.currentTimeMillis()+300000).put("route","relay");t.put("receiptPreparing",true);s.transfers.put(id,t);s.incomingFile(t);return new JSONObject().put("id",id);
    }
    JSONObject t=s.transfers.get(p.optString("id"));if(t==null||!t.optString("peerId").equals(peer.getString("id"))||!t.optString("direction").equals("in")||!t.optString("route").equals("relay"))throw new IOException("Envío no encontrado.");
    if(op.equals("file.status"))return new JSONObject().put("status",t.optLong("expiresAt")<System.currentTimeMillis()&&!List.of("completed","failed","cancelled").contains(t.optString("status"))?"expired":t.optString("status"));
    if(op.equals("file.cancel")){s.cancel(t.getString("id"));File f=uploads.remove(t.getString("id"));if(f!=null)f.delete();return new JSONObject().put("ok",true);}
    if(t.optLong("expiresAt")<System.currentTimeMillis()||!List.of("accepted","transferring").contains(t.optString("status")))throw new IOException("Envío no autorizado.");
    if(op.equals("file.start")){if(!t.optString("status").equals("accepted")||uploads.containsKey(t.getString("id"))||uploads.size()>=5)throw new IOException("Envío no disponible.");File f=new File(s.getFilesDir(),"pending/remote-"+t.getString("id"));new FileOutputStream(f).close();uploads.put(t.getString("id"),f);t.put("status","transferring");s.changed();return new JSONObject().put("ok",true);}
    File file=uploads.get(t.getString("id"));if(file==null)throw new IOException("Envío no disponible.");
    if(op.equals("file.chunk")){String data=p.getString("data");if(data.length()>32768||!data.matches("[A-Za-z0-9_-]+")||p.getLong("offset")!=file.length())throw new IOException("Bloque inválido.");byte[] bytes=Identity.unb64(data);if(bytes.length>24576||file.length()+bytes.length>t.getLong("size"))throw new IOException("Tamaño inválido.");try(OutputStream out=new FileOutputStream(file,true)){out.write(bytes);}t.put("bytes",file.length());return new JSONObject().put("offset",file.length());}
    if(op.equals("file.finish")){
      if(file.length()!=t.getLong("size"))throw new IOException("Archivo incompleto.");uploads.remove(t.getString("id"));File finished=null;
      try{java.security.MessageDigest hash=java.security.MessageDigest.getInstance("SHA-256");try(InputStream in=new FileInputStream(file)){byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1)hash.update(b,0,n);}if(!Identity.hex(hash.digest()).equals(t.getString("sha256")))throw new IOException("El archivo no supera la comprobación SHA-256.");
        synchronized(s){if(s.peer(peer.getString("id"))==null||t.optString("status").equals("cancelled"))throw new IOException("Envío cancelado.");String id=UUID.randomUUID().toString();File folder=new File(s.getFilesDir(),"received");folder.mkdirs();finished=new File(folder,id);if(!file.renameTo(finished))throw new IOException("No se pudo guardar el archivo.");s.addFile(new JSONObject().put("id",id).put("folder","received").put("channelId","personal").put("name",t.getString("name")).put("size",t.getLong("size")).put("sha256",t.getString("sha256")).put("receivedFrom",peer.optString("name")).put("receivedFromId",peer.getString("id")).put("receivedAt",System.currentTimeMillis()).put("receivedVia","Puente remoto · cifrado entre dispositivos").put("createdAt",System.currentTimeMillis()).put("transferId",t.getString("id")).put("autoReceived",t.optBoolean("autoReceived")));t.put("fileId",id).put("status","completed");s.chat.event(t);s.notifyDownloaded(id,t.getString("name"));s.changed();}return new JSONObject().put("ok",true);
      }catch(Exception e){file.delete();if(finished!=null)finished.delete();t.put("status","failed");s.changed();throw e;}
    }
    throw new IOException("Operación remota no permitida.");
  }
}
