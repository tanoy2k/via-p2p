package app.via.android;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.util.*;
import org.json.*;
import org.bouncycastle.crypto.AsymmetricCipherKeyPair;
import org.bouncycastle.crypto.SecretWithEncapsulation;
import org.bouncycastle.pqc.crypto.mlkem.*;

/**
 * Session ECDH, signed by the already paired Ed25519 identity. No relay-owned keys.
 * Hybrid post-quantum (P-256 + ML-KEM-768, FIPS 203) when the other side supports it; same wire as core/remote-crypto.js.
 * Once a peer spoke PQ it is pinned: a later classical hello from it is refused (no downgrade).
 */
final class RemoteCrypto {
  static final String PQ_CAP="pq1";
  interface Pins{boolean has(String id);void add(String id);}
  static final Pins NO_PINS=new Pins(){final Set<String> set=new HashSet<>();public boolean has(String id){return set.contains(id);}public void add(String id){set.add(id);}};
  final Identity identity; final String sid=UUID.randomUUID().toString();final KeyPair pair;final Pins pins;
  final MLKEMPrivateKeyParameters kemPrivate;final String kemEk;
  final Map<String,Session> sessions=new HashMap<>();final LinkedHashMap<String,Long> seen=new LinkedHashMap<>();
  static final class Session{
    final String sid,localId,remoteId,context;final byte[] key,shared;
    boolean peerPq,pqSend,pqConfirmed;byte[] pqKey;String pqOutCt;
    Session(String sid,byte[] key,String localId,String remoteId,byte[] shared,String context){this.sid=sid;this.key=key;this.localId=localId;this.remoteId=remoteId;this.shared=shared;this.context=context;}
    String sid(){return sid;}String localId(){return localId;}String remoteId(){return remoteId;}byte[] key(){return key;}
  }
  RemoteCrypto(Identity identity)throws Exception{this(identity,NO_PINS);}
  RemoteCrypto(Identity identity,Pins pins)throws Exception{
    this.identity=identity;this.pins=pins==null?NO_PINS:pins;
    KeyPairGenerator g=KeyPairGenerator.getInstance("EC");g.initialize(new ECGenParameterSpec("secp256r1"));pair=g.generateKeyPair();
    MLKEMKeyPairGenerator kg=new MLKEMKeyPairGenerator();kg.init(new MLKEMKeyGenerationParameters(new SecureRandom(),MLKEMParameters.ml_kem_768));
    AsymmetricCipherKeyPair kp=kg.generateKeyPair();kemPrivate=(MLKEMPrivateKeyParameters)kp.getPrivate();kemEk=Identity.b64(((MLKEMPublicKeyParameters)kp.getPublic()).getEncoded());
  }
  static byte[] utf(String s){return s.getBytes(StandardCharsets.UTF_8);}
  static String sha(String s)throws Exception{return Identity.b64(MessageDigest.getInstance("SHA-256").digest(utf(s)));}
  static String address(String pem)throws Exception{return Identity.hash(android.util.Base64.decode(pem.replaceAll("-----[^-]+-----", "").replaceAll("\\s", ""), android.util.Base64.DEFAULT));}
  static byte[] fixed(java.math.BigInteger v){byte[] raw=v.toByteArray(),out=new byte[32];int n=Math.min(32,raw.length);System.arraycopy(raw,raw.length-n,out,32-n,n);return out;}
  String publicKey(){java.security.interfaces.ECPublicKey k=(java.security.interfaces.ECPublicKey)pair.getPublic();byte[] raw=new byte[65];raw[0]=4;System.arraycopy(fixed(k.getW().getAffineX()),0,raw,1,32);System.arraycopy(fixed(k.getW().getAffineY()),0,raw,33,32);return Identity.b64(raw);}
  String helloText(JSONObject h)throws Exception{
    String base=h.optString("from")+"\n"+h.optString("to")+"\n"+h.optString("sid")+"\n"+h.optString("key")+"\n"+h.optLong("at");
    JSONObject pq=h.optJSONObject("pq");
    if(pq==null)return "via-remote-hello-v1\n"+base;
    String ct=pq.optString("ct","");
    return "via-remote-hello-v2\n"+base+"\n"+sha(pq.optString("ek"))+"\n"+(ct.isEmpty()?"-":pq.optString("target")+"\n"+sha(ct))+"\n"+(pq.optBoolean("ok",false)?"ok":"-");
  }
  static boolean hasCap(JSONObject h){JSONArray caps=h.optJSONArray("caps");if(caps==null)return false;for(int i=0;i<caps.length();i++)if(PQ_CAP.equals(caps.optString(i)))return true;return false;}
  synchronized boolean wantsPq(String pid){Session s=sessions.get(pid);return pins.has(pid)||(s!=null&&s.peerPq);}
  synchronized boolean isPostQuantum(String pid){Session s=sessions.get(pid);return s!=null&&s.pqSend;}
  synchronized JSONObject hello(JSONObject peer)throws Exception{
    String pid=peer.getString("id");
    Session existing=sessions.get(pid);
    String myAddr=address(identity.me.getString("publicKey"));
    String pk=peer.optString("publicKey","");
    String peerAddr=pk.isEmpty()?"":address(pk);
    boolean useAddr=existing==null&&!peerAddr.isEmpty()&&(pid.equals(peerAddr)||pid.startsWith("peer_")||pid.startsWith("anon_"));
    String from=existing!=null?existing.localId:(useAddr?myAddr:identity.me.getString("id"));
    String to=existing!=null?existing.remoteId:(useAddr?peerAddr:pid);
    JSONObject h=new JSONObject().put("type","hello").put("from",from).put("to",to).put("sid",sid).put("key",publicKey()).put("at",System.currentTimeMillis());
    h.put("caps",new JSONArray().put(PQ_CAP));
    if(wantsPq(pid)){
      JSONObject pq=new JSONObject().put("ek",kemEk);
      if(existing!=null&&existing.pqOutCt!=null)pq.put("target",existing.sid).put("ct",existing.pqOutCt);
      if(existing!=null&&existing.pqKey!=null)pq.put("ok",true);
      h.put("pq",pq);
    }
    return h.put("signature",identity.sign(helloText(h)));
  }
  synchronized boolean accept(JSONObject peer,JSONObject h)throws Exception{
    String pid=peer.getString("id"),remote=h.optString("sid");
    String myId=identity.me.getString("id"),myAddr=address(identity.me.getString("publicKey"));
    String pk=peer.getString("publicKey"),peerAddr=address(pk);
    String localId=h.optString("to",""),remoteId=h.optString("from","");
    boolean toValid=!localId.isEmpty()&&(localId.equals(myId)||localId.equals(myAddr));
    boolean fromValid=!remoteId.isEmpty()&&remoteId.length()<=128&&(remoteId.equals(pid)||remoteId.equals(peerAddr)||pid.equals(peerAddr)||pid.startsWith("peer_")||pid.startsWith("anon_"));
    JSONObject pq=h.optJSONObject("pq");
    boolean pqShape=pq==null||(pq.optString("ek").length()==1579&&(!pq.has("ct")||(pq.optString("ct").length()==1451&&pq.optString("target").matches("[a-zA-Z0-9-]{36}"))));
    if(!toValid||!fromValid||!pqShape||!remote.matches("[a-zA-Z0-9-]{36}")||h.optString("key").length()!=87||Math.abs(System.currentTimeMillis()-h.optLong("at"))>120000||!Identity.verify(pk,helloText(h),h.optString("signature")))throw new Exception("Identidad remota inválida.");
    if(pq==null&&pins.has(pid))throw new Exception("El equipo remoto ya usaba cifrado post-cuántico: se rechaza la versión clásica.");
    boolean peerPq=pq!=null||hasCap(h);
    Session prev=sessions.get(pid);
    if(prev!=null&&prev.sid.equals(remote)){
      if(prev.localId.equals(localId)&&prev.remoteId.equals(remoteId))return acceptPq(pid,prev,pq,peerPq);
      String[] nextPair={localId,remoteId};Arrays.sort(nextPair);
      String[] prevPair={prev.localId,prev.remoteId};Arrays.sort(prevPair);
      if((nextPair[0]+"|"+nextPair[1]).compareTo(prevPair[0]+"|"+prevPair[1])>=0)return false;
    }
    byte[] raw=Identity.unb64(h.getString("key"));if(raw.length!=65||raw[0]!=4)throw new Exception("Clave inválida.");
    ECParameterSpec spec=((java.security.interfaces.ECPublicKey)pair.getPublic()).getParams();ECPoint point=new ECPoint(new java.math.BigInteger(1,Arrays.copyOfRange(raw,1,33)),new java.math.BigInteger(1,Arrays.copyOfRange(raw,33,65)));
    PublicKey remoteKey=KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(point,spec));KeyAgreement agreement=KeyAgreement.getInstance("ECDH");agreement.init(pair.getPrivate());agreement.doPhase(remoteKey,true);
    String[] contextParts={localId+":"+sid,remoteId+":"+remote};Arrays.sort(contextParts);String context=String.join("\n",contextParts);byte[] shared=agreement.generateSecret();
    byte[] key=hkdf(shared,"via-remote-v1\n"+context);
    boolean changed=prev==null||!prev.sid.equals(remote)||!prev.localId.equals(localId)||!prev.remoteId.equals(remoteId);
    Session session=new Session(remote,key,localId,remoteId,shared,context);sessions.put(pid,session);
    acceptPq(pid,session,pq,peerPq);
    return changed||peerPq;
  }
  static byte[] hkdf(byte[] ikm,String info)throws Exception{
    Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(new byte[32],"HmacSHA256"));byte[] prk=mac.doFinal(ikm);
    mac.init(new SecretKeySpec(prk,"HmacSHA256"));mac.update(utf(info));return mac.doFinal(new byte[]{1});
  }
  // The side with the larger sid encapsulates; the other decapsulates and switches at once; the encapsulator switches on `ok`.
  boolean acceptPq(String pid,Session s,JSONObject pq,boolean peerPq)throws Exception{
    if(!peerPq)return false;
    String before=(s.pqKey!=null)+"|"+(s.pqOutCt!=null)+"|"+s.pqSend+"|"+s.peerPq;
    s.peerPq=true;
    boolean encapsulator=sid.compareTo(s.sid)>0;
    if(pq!=null){
      pins.add(pid);
      if(encapsulator&&s.pqOutCt==null){
        SecretWithEncapsulation enc=new MLKEMGenerator(new SecureRandom()).generateEncapsulated(new MLKEMPublicKeyParameters(MLKEMParameters.ml_kem_768,Identity.unb64(pq.getString("ek"))));
        s.pqOutCt=Identity.b64(enc.getEncapsulation());s.pqKey=hybridKey(s,enc.getSecret());
      }
      if(!encapsulator&&pq.has("ct")&&sid.equals(pq.optString("target"))&&s.pqKey==null){
        s.pqKey=hybridKey(s,new MLKEMExtractor(kemPrivate).extractSecret(Identity.unb64(pq.getString("ct"))));s.pqSend=true;
      }
      if(encapsulator&&pq.optBoolean("ok",false)&&s.pqKey!=null)s.pqSend=true;
    }
    return !before.equals((s.pqKey!=null)+"|"+(s.pqOutCt!=null)+"|"+s.pqSend+"|"+s.peerPq);
  }
  static byte[] hybridKey(Session s,byte[] kemSecret)throws Exception{
    byte[] ikm=new byte[s.shared.length+kemSecret.length];System.arraycopy(s.shared,0,ikm,0,s.shared.length);System.arraycopy(kemSecret,0,ikm,s.shared.length,kemSecret.length);
    return hkdf(ikm,"via-remote-v2-pq\n"+s.context);
  }
  String aad(JSONObject p){return "via-remote-packet-v1\n"+p.optString("from")+"\n"+p.optString("to")+"\n"+p.optString("sid")+"\n"+p.optString("target")+"\n"+p.optString("id")+"\n"+p.optLong("at")+(p.optInt("pq",0)==1?"\npq":"");}
  synchronized boolean has(String peerId){return sessions.containsKey(peerId);}
  synchronized JSONObject seal(JSONObject peer,JSONObject value)throws Exception{
    Session session=sessions.get(peer.getString("id"));if(session==null)throw new Exception("El equipo remoto no está conectado.");
    JSONObject p=new JSONObject().put("type","sealed").put("from",session.localId).put("to",session.remoteId).put("sid",sid).put("target",session.sid).put("id",UUID.randomUUID().toString()).put("at",System.currentTimeMillis());
    if(session.pqSend)p.put("pq",1);
    byte[] iv=new byte[12];new SecureRandom().nextBytes(iv);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(session.pqSend?session.pqKey:session.key,"AES"),new GCMParameterSpec(128,iv));c.updateAAD(utf(aad(p)));return p.put("iv",Identity.b64(iv)).put("data",Identity.b64(c.doFinal(utf(value.toString()))));
  }
  synchronized JSONObject open(JSONObject peer,JSONObject p)throws Exception{
    Session session=sessions.get(peer.getString("id"));
    if(session==null||!p.optString("from").equals(session.remoteId)||!p.optString("to").equals(session.localId)||!p.optString("sid").equals(session.sid)||!p.optString("target").equals(sid)||p.optString("id").length()!=36||Math.abs(System.currentTimeMillis()-p.optLong("at"))>120000||seen.containsKey(p.optString("id"))||p.optString("data").length()>58000||p.optString("iv").length()!=16)throw new Exception("Paquete inválido o repetido.");
    boolean pq=p.optInt("pq",0)==1;
    if(pq&&session.pqKey==null)throw new Exception("Paquete post-cuántico antes de completar el intercambio.");
    if(!pq&&session.pqSend&&session.pqConfirmed)throw new Exception("Se esperaba un paquete post-cuántico.");
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(pq?session.pqKey:session.key,"AES"),new GCMParameterSpec(128,Identity.unb64(p.getString("iv"))));c.updateAAD(utf(aad(p)));JSONObject value=new JSONObject(new String(c.doFinal(Identity.unb64(p.getString("data"))),StandardCharsets.UTF_8));
    if(pq){session.pqConfirmed=true;session.pqSend=true;}
    seen.put(p.getString("id"),System.currentTimeMillis());seen.entrySet().removeIf(e->e.getValue()<System.currentTimeMillis()-120000);while(seen.size()>2048)seen.remove(seen.keySet().iterator().next());return value;
  }
}
