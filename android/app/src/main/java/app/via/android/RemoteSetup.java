package app.via.android;

import java.io.IOException;
import java.util.*;
import org.json.*;

/** Local TLS-only provisioning; credentials never enter notifications or offers. */
final class RemoteSetup {
  final ViaService s;
  private final Map<String,JSONObject> incoming=new LinkedHashMap<>(),outgoing=new LinkedHashMap<>();
  RemoteSetup(ViaService s){this.s=s;}
  private synchronized void clean(){long now=System.currentTimeMillis();for(var map:List.of(incoming,outgoing))map.entrySet().removeIf(e->e.getValue().optLong("expiresAt")<now||s.peer(e.getValue().optString("peerId"))==null);}
  synchronized List<JSONObject> invitations(){clean();List<JSONObject> result=new ArrayList<>();for(JSONObject x:incoming.values())if(x.optString("status").equals("pending"))try{result.add(new JSONObject(x.toString()));}catch(Exception ignored){}return result;}
  private void validate(String endpoint)throws Exception{java.net.URI u=new java.net.URI(endpoint);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||(!u.getPath().isEmpty()&&!u.getPath().equals("/")))throw new IOException("Dirección del puente inválida.");}
  synchronized JSONObject receive(JSONObject peer,JSONObject p)throws Exception{
    clean();String id=p.optString("id"),endpoint=p.optString("endpoint");long expiry=p.optLong("expiresAt"),now=System.currentTimeMillis();validate(endpoint);
    if(!id.matches("[A-Za-z0-9_-]{40,50}")||expiry<=now||expiry>now+185000)throw new IOException("La invitación no es válida o venció.");
    JSONObject old=incoming.get(id);if(old!=null){if(!old.optString("peerId").equals(peer.optString("id"))||!old.optString("endpoint").equals(endpoint))throw new IOException("La invitación cambió.");return new JSONObject().put("ok",true);}
    if(incoming.size()>=20)throw new IOException("Hay demasiadas invitaciones pendientes.");
    incoming.put(id,new JSONObject().put("id",id).put("peerId",peer.getString("id")).put("peerName",peer.optString("name")).put("endpoint",endpoint).put("expiresAt",expiry).put("status","pending"));
    s.notifyIncoming("Conectar también fuera de tu red",peer.optString("name")+" te invita a habilitar la conexión por Internet.","Equipos");s.changed();return new JSONObject().put("ok",true);
  }
  JSONObject respond(String id,boolean accept,String proof)throws Exception{
    if(accept)s.identity.checkTotp(proof);
    JSONObject x,peer;
    synchronized(this){clean();x=incoming.get(id);if(x==null||!x.optString("status").equals("pending"))throw new IOException("La invitación venció o ya se usó.");peer=s.peer(x.getString("peerId"));if(peer==null)throw new IOException("Equipo desvinculado.");x.put("status",accept?"connecting":"rejected");}
    s.changed();
    if(!accept){try{PeerClient.request(s.identity,peer,"/peer/remote-setup/reject","POST",new JSONObject().put("id",id),null,null,null);}catch(Exception ignored){}return new JSONObject().put("ok",true);}
    try{
      JSONObject c=PeerClient.request(s.identity,peer,"/peer/remote-setup/claim","POST",new JSONObject().put("id",id),null,null,null);
      if(!c.optString("endpoint").equals(x.optString("endpoint"))||s.peer(peer.getString("id"))==null)throw new IOException("La invitación cambió o el equipo fue desvinculado.");
      s.identity.checkTotp(proof);s.remoteChat.configure(true,c.getString("endpoint"),c.getString("accessKey"));x.put("status","accepted");return new JSONObject().put("ok",true);
    }catch(Exception e){x.put("status","failed");throw new IOException("No se pudo activar la conexión. Pedí una nueva invitación al otro equipo.",e);}finally{s.changed();}
  }
  void invite(String peerId,String proof)throws Exception{
    s.identity.checkTotp(proof);JSONObject peer=s.peer(peerId);if(peer==null)throw new IOException("Primero vinculá ese equipo.");
    JSONObject c=s.remoteChat.settings();if(c.optString("accessKey").isEmpty())throw new IOException("Primero conectá un puente en este equipo.");validate(c.getString("endpoint"));
    String id=Identity.b64(new java.security.SecureRandom().generateSeed(32));
    JSONObject x=new JSONObject().put("id",id).put("peerId",peerId).put("endpoint",c.getString("endpoint")).put("expiresAt",System.currentTimeMillis()+180000).put("status","pending").put("fingerprint",Identity.hash(c.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    synchronized(this){clean();outgoing.entrySet().removeIf(e->e.getValue().optString("peerId").equals(peerId));if(outgoing.size()>=20)throw new IOException("Hay demasiadas invitaciones pendientes.");outgoing.put(id,x);}
    try{PeerClient.request(s.identity,peer,"/peer/remote-setup/offer","POST",new JSONObject().put("id",id).put("endpoint",x.getString("endpoint")).put("expiresAt",x.getLong("expiresAt")),null,null,null);}catch(Exception e){synchronized(this){outgoing.remove(id);}throw new IOException("No se pudo enviar la invitación. Abrí Vía actualizada en el otro equipo, en la misma red.",e);}
  }
  synchronized JSONObject handle(JSONObject peer,String op,JSONObject p)throws Exception{
    if(op.equals("offer"))return receive(peer,p);clean();JSONObject x=outgoing.get(p.optString("id"));
    if(x==null||!x.optString("peerId").equals(peer.optString("id"))||!x.optString("status").equals("pending"))throw new IOException("La invitación venció o ya se usó.");
    if(op.equals("reject")){x.put("status","rejected");return new JSONObject().put("ok",true);}
    if(!op.equals("claim"))throw new IOException("Operación no disponible.");
    JSONObject c=s.remoteChat.settings();if(!Identity.hash(c.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)).equals(x.optString("fingerprint")))throw new IOException("La configuración cambió. Pedí una nueva invitación.");
    x.put("status","accepted");return new JSONObject(c.toString());
  }
}
