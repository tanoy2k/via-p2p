import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { RemoteCrypto, addressOf } from './remote-crypto.js';
import { cleanRemotePeer } from './peer-trust.js';
import { SlidingWindowReceiver, SlidingWindowSender } from './wire-v2.js';
import { AdaptiveKeepalive } from './wire-v2-session.js';
import { signature, verifySignature, keyPairCode } from './identity.js';
import { requestPeer } from './transport.js';
const CHANNEL_RELAY_ROUTE=/^\/peer\/channels\/(?:invite|join|respond|revoke|note|message-delete|update|member|catalog\/[A-Za-z0-9_-]{1,80})$/;
export const REMOTE_MAX_FILE = 5 * 1024 * 1024;
// Two networks, never mixed (docs/test-network.md): a profile is stamped 'production' or 'canary' when its vault is
// created. A production profile never uses the staging relay; a canary profile uses only the staging relay.
export const DEFAULT_RELAY_ENDPOINT = 'https://via-relay.fitaliano.workers.dev';
const PROD_RELAY_TOKEN = 'tWju0w9azAGBFfhLp6h54D8Tj3efJYuHfInOyth_ECE';
// Signalling of the main network for local tools of the owner (for example a voice assistant): the same public app key
// the Vía apps carry.
export function mainNetworkSignalling() { return { wsBase: DEFAULT_RELAY_ENDPOINT.replace(/^https:/, 'wss:'), accessKey: PROD_RELAY_TOKEN }; }
export const DEFAULT_RELAY_TOKEN = PROD_RELAY_TOKEN;
export const STAGING_RELAY = 'https://via-relay-staging.fitaliano.workers.dev';
const STAGING_CONFIG = 'https://via-p2p-staging.pages.dev/api/relay-config';
export function relayAllowed(network, cfg = {}) {
  const list = [cfg.endpoint, ...(Array.isArray(cfg.relays) ? cfg.relays : [])].filter(Boolean);
  if (network === 'canary') return list.length > 0 && list.every(u => u === STAGING_RELAY);
  return list.every(u => u !== STAGING_RELAY);
}
// The staging token is public (the staging site serves it); a canary profile may take it from VIA_RELAY_TOKEN.
let stagingToken = '';
async function stagingAccessKey() {
  if (/^[A-Za-z0-9_-]{43}$/.test(process.env.VIA_RELAY_TOKEN || '')) return process.env.VIA_RELAY_TOKEN;
  if (stagingToken) return stagingToken;
  const r = await fetch(STAGING_CONFIG, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  const c = r?.ok ? await r.json().catch(() => null) : null;
  if (c?.endpoint !== STAGING_RELAY || !/^[A-Za-z0-9_-]{43}$/.test(c?.accessKey || '')) throw Object.assign(Error('No se pudo obtener la configuración de la red de pruebas.'), { status: 502 });
  return (stagingToken = c.accessKey);
}
export function remoteConfig(endpoint, accessKey, relays = []) {
  const parse = ep => {
    const u = new URL(ep);
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || !['','/'].includes(u.pathname)) throw Error('Indicá la dirección HTTPS del puente.');
    return u.origin;
  };
  const key = String(accessKey || '').trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw Error('Indicá una clave de acceso válida (debe tener 43 caracteres).');
  const primary = parse(endpoint);
  const extra = Array.isArray(relays) ? relays.map(r => String(r || '').trim()).filter(Boolean).map(parse) : [];
  const allRelays = [...new Set([primary, ...extra])];
  return { endpoint: primary, relays: allRelays, accessKey: key };
}
export class RemoteChat {
  constructor(core) { this.core=core; this.pending=new Map(); this.cache=new Map(); this.uploads=new Map(); this.routes=new Map(); this.status='disabled'; this.retry=0;this.next=0;this.generation=0;this.blocked=false;this.paused=false;this.peersSignature=''; this.relayIndex=0; this.keepalive=new AdaptiveKeepalive(); }
  settings() { return this.core.identity.private.remoteChat || {}; }
  activeRelay() {
    const cfg = this.settings();
    const list = cfg.relays?.length ? cfg.relays : (cfg.endpoint ? [cfg.endpoint] : []);
    return list[this.relayIndex % Math.max(1, list.length)] || '';
  }
  snapshot() { const c=this.settings(); return { enabled: Boolean(c.endpoint || c.relays?.length), endpoint: this.activeRelay() || c.endpoint || '', relays: c.relays || (c.endpoint ? [c.endpoint] : []), status:this.status, maxFileBytes:REMOTE_MAX_FILE, message:this.error || '', peers:[...this.routes.entries()].filter(([id,p])=>this.core.state.peers.some(x=>x.id===id)&&p.at>Date.now()-90000).map(([id,p])=>({id,route:p.route})) }; }
  async configure(p) {
    const next=p.enabled===false?{}:remoteConfig(p.endpoint,p.accessKey || this.settings().accessKey || '', p.relays || this.settings().relays || []);
    if (p.enabled!==false && !relayAllowed(this.network(), next)) throw Object.assign(Error(this.network()==='canary'
      ? 'Este perfil es de la red de pruebas: sólo puede usar el servidor de pruebas de Vía.'
      : 'Este perfil es tu cuenta real: no puede usar el servidor de pruebas. Para probar, abrí la red de pruebas.'), { status: 403, code: 'NETWORK_MISMATCH' });
    this.stop();
    this.relayIndex=0;
    this.core.identity.private.remoteChat=next;
    await this.core.vault.save();this.blocked=false;this.next=0;this.retry=0;this.tick();this.core.emit('change');return this.snapshot();
  }
  // The network comes from the vault stamp, never from the relay in use or from the screen.
  network() { return this.core.network === 'canary' ? 'canary' : 'production'; }
  environment() { return { env: this.network(), endpoint: this.settings().endpoint || '' }; }
  async defaults() {
    if (this.network() === 'canary') return { endpoint: STAGING_RELAY, accessKey: await stagingAccessKey(), relays: [] };
    return { endpoint: DEFAULT_RELAY_ENDPOINT, accessKey: PROD_RELAY_TOKEN, relays: [] };
  }
  // Call signalling for the screen: its network's own relay (never a custom one), so a test profile never rings
  // through the real relay. The access key is the network's shared relay key (the real one ships in the screen).
  async signalling() {
    const d = await this.defaults();
    return { ws: `${d.endpoint.replace(/^https:/, 'wss:')}/v1/webrtc/`, accessKey: d.accessKey, network: this.network() };
  }
  // For readers that need an address before the relay is configured (directory lookups, nearby).
  defaultsNow() {
    return this.network() === 'canary' ? { endpoint: STAGING_RELAY, accessKey: stagingToken || process.env.VIA_RELAY_TOKEN || '' } : { endpoint: DEFAULT_RELAY_ENDPOINT, accessKey: PROD_RELAY_TOKEN };
  }
  async useDefault() { return this.configure({ enabled: true, ...(await this.defaults()) }); }
  change(status,error='') {if(this.status===status&&this.error===error)return;this.status=status;this.error=error;this.core.emit('change');}
  pause() {
    this.paused = true;
    this.generation++;
    this.socket?.close();
    this.socket = null;
    this.crypto = null;
    this.routes.clear();
    for (const p of this.pending.values()) p.reject(Error('Conectividad en pausa.'));
    this.pending.clear();
    for (const u of this.uploads.values()) if (u.t.status === 'transferring') u.t.status = 'failed';
    this.uploads.clear();
    this.change('paused', 'Conectividad en pausa');
  }
  resume() {
    if (!this.paused) {
      this.reconnectNow();
      return;
    }
    this.paused = false;
    this.retry = 0;
    this.next = 0;
    const cfg = this.settings();
    this.change(cfg.endpoint || cfg.relays?.length ? 'connecting' : 'disabled', '');
    this.tick();
  }
  reconnectNow() {
    if (this.closed) return;
    this.paused = false;
    this.blocked = false;
    this.retry = 0;
    this.next = 0;
    if (this.socket && this.status !== 'online') {
      this.generation++;
      try { this.socket.close(); } catch {}
      this.socket = null;
      this.crypto = null;
    }
    this.tick();
  }
  stop() {this.paused=false;this.generation++;this.socket?.close();this.socket=null;this.crypto=null;this.routes.clear();for(const p of this.pending.values())p.reject(Error('Conexión remota cerrada.'));this.pending.clear();for(const u of this.uploads.values())if(u.t.status==='transferring')u.t.status='failed';this.uploads.clear();this.change('disabled');}
  close() {this.closed=true;this.stop();}
  isPeerReachableLocally(peerId) {
    const p = this.core.presence?.get(peerId);
    if (!p || p.status !== 'online') return false;
    const lastSeen = Math.max(p.seenAt || 0, p.inboundSeenAt || 0);
    return Date.now() - lastSeen < 90000;
  }
  send(value) {if(!this.socket || this.socket.readyState!==1)throw Error('Puente remoto desconectado.');this.socket.send(JSON.stringify(value));this.keepalive?.noteTraffic();}
  relay(peer,payload) {this.send({type:'relay',to:addressOf(peer.publicKey),payload});}
  // Group slots on the relay (docs/groups.md §5): one request per slot at a time; the reply carries the slot.
  // Calls for the same slot wait in line (the reply only names the slot), never fail because another is in flight.
  groupCall(frame,timeout=15000){
    if(!this.relayCaps?.includes('groups1'))return Promise.reject(Error('El servidor de Vía todavía no admite grupos.'));
    this.groupLine??=new Map();
    const prev=this.groupLine.get(frame.slot)||Promise.resolve();
    const run=prev.catch(()=>{}).then(()=>this.groupCallNow(frame,timeout));
    this.groupLine.set(frame.slot,run);
    run.finally(()=>{if(this.groupLine.get(frame.slot)===run)this.groupLine.delete(frame.slot);}).catch(()=>{});
    return run;
  }
  groupCallNow(frame,timeout){
    const k=`${frame.type==='group.put'?'group.stored':'group.chain'}:${frame.slot}`;this.groupWait??=new Map();
    return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.groupWait.delete(k);reject(Error('El servidor de Vía no respondió.'));},timeout);
      // A late answer to an earlier put (that timed out) names another version: it is not this put's answer.
      this.groupWait.set(k,(f)=>{if(frame.type==='group.put'&&f.version!==frame.version)return false;clearTimeout(t);resolve(f);return true;});
      try{this.send(frame);}catch(err){clearTimeout(t);this.groupWait.delete(k);reject(err);}});
  }
  tick() {
    if(this.closed||this.paused)return;
    if(this.blocked&&Date.now()>=(this.blockedUntil||Infinity))this.blocked=false;
    for(const [id,p] of this.uploads)if(p.t.expiresAt<Date.now()||!this.core.state.peers.some(x=>x.id===p.t.peerId)||['cancelled','failed'].includes(p.t.status)){this.uploads.delete(id);p.t.status=p.t.status==='cancelled'?'cancelled':'failed';}
    for(const [id,c] of this.cache)if(c.at<Date.now()-120000)this.cache.delete(id);
    const settings=this.settings();if(!settings.endpoint&&!settings.relays?.length)return;
    const peersSignature=this.core.state.peers.map(p=>addressOf(p.publicKey)).sort().join(',');
    if(this.socket&&peersSignature!==this.peersSignature){
      this.peersSignature=peersSignature;
      if(this.core.state.preferences?.allowAnonymousMessages===false){this.stop();this.next=0;}
      else if(this.status==='online'&&this.crypto){for(const peer of this.core.state.peers)if(!this.crypto.sessions.has(peer.id)&&!this.isPeerReachableLocally(peer.id))this.relay(peer,this.relayHello(peer));}
    }
    if(!this.socket&&!this.blocked&&Date.now()>=this.next)this.connect();
    if(this.status==='online'&&Date.now()-(this.helloAt||0)>60000){this.helloAt=Date.now();for(const peer of this.core.state.peers)if(!this.isPeerReachableLocally(peer.id))this.relay(peer,this.relayHello(peer));}
    if(this.status==='online'){
      const now = Date.now();
      if(this.keepalive.isDead(now)){this.socket?.close();return;}
      if(this.keepalive.shouldPing(now)){this.pingAt=now;this.socket.send('ping');}
    }
  }
  connect() {
    if(this.closed||this.paused)return;
    const cfg=this.settings(), generation=++this.generation;
    const endpoint = this.activeRelay();
    if (!endpoint) return;
    this.peersSignature=this.core.state.peers.map(p=>addressOf(p.publicKey)).sort().join(',');this.crypto=new RemoteCrypto(this.core.identity,{pinned:this.pqPins()});this.change('connecting');
    const address=addressOf(this.core.identity.public.publicKey);const socket=new WebSocket(`${endpoint.replace('https:','wss:')}/v1/connect/${address}`,['via.v1',`token.${cfg.accessKey}`]);this.socket=socket;this.helloAt=Date.now();this.pingAt=0;this.pongAt=Date.now();this.keepalive=new AdaptiveKeepalive();
    const timer=setTimeout(()=>{if(this.socket===socket&&this.status!=='online')socket.close();},15000);timer.unref();
    socket.addEventListener('message',e=>{if(this.generation!==generation)return;if(typeof e.data!=='string'||Buffer.byteLength(e.data)>61440)return;if(e.data==='pong'){this.pongAt=Date.now();this.keepalive.notePong(this.pongAt);return;}this.keepalive.noteTraffic();try{void this.receive(JSON.parse(e.data)).catch(()=>{});}catch{}});
    socket.addEventListener('error',()=>{});
    socket.addEventListener('close',(event)=>{
      clearTimeout(timer);if(this.generation!==generation)return;this.socket=null;this.crypto=null;this.routes.clear();this.core.mailbox?.stop();
      // The relay keeps one connection per identity and closes the older one with 'Reconnected' once a newer one proves
      // the key. My own reconnects drop the old socket first (generation), so this one being replaced means another
      // process or device holds this identity (for example a copy of this profile folder that is running elsewhere).
      const replaced=event?.code===1000&&event?.reason==='Reconnected';
      if(replaced)this.replaced={count:(this.replaced?.count||0)+1,at:Date.now()};
      for(const u of this.uploads.values())if(u.t.status==='transferring')u.t.status='failed';this.uploads.clear();
      const list = cfg.relays?.length ? cfg.relays : (cfg.endpoint ? [cfg.endpoint] : []);
      if (list.length > 1) {
        this.relayIndex = (this.relayIndex + 1) % list.length;
        this.next = Date.now() + 500;
      } else {
        this.next = Date.now()+Math.min(60000,1000*2**Math.min(this.retry++,6))+Math.random()*1000;
      }
      for(const p of this.pending.values())p.reject(Error('El puente se desconectó. El envío sigue pendiente.'));this.pending.clear();
      this.change(this.blocked?'limited':'offline',this.blocked?'Se alcanzó el límite del puente. Probá por tu red local.':replaced?'Otro proceso o equipo se conectó al puente con esta misma identidad (¿una copia de esta carpeta abierta en otro lado?). Cerralo: los dos se quitan la conexión.':`Sin conexión con el puente (${endpoint}). Se reintentará automáticamente.`);
    });
  }
  // Peers that already completed a post-quantum handshake: a later classical hello from them is refused.
  pqPins(){const core=this.core;const list=core.state.pqPeers||(core.state.pqPeers=[]);return{has:id=>list.includes(id),add:id=>{if(!list.includes(id)){list.push(id);core.save();core.emit('change');}}};}
  relayHello(peer) {
    return {
      ...this.crypto.hello(peer),
      fromPublicKey: this.core.identity.public.publicKey,
      fromName: this.core.identity.public.name || 'Vía',
      fromAlias: this.core.chat?.alias?.() || this.core.identity.public.name || 'Vía',
      fromPlatform: process.platform,
      fromHandle: this.core.state.chatIdentity?.handle || '',
      fromSecured: this.core.hasSecondFactor(),
      fromPerson: this.core.state.chatIdentity?.person || ''
    };
  }
  async receive(frame) {
    if(frame.type==='challenge'){this.send({type:'auth',publicKey:crypto.createPublicKey(this.core.identity.public.publicKey).export({type:'spki',format:'der'}).toString('base64url'),signature:signature(this.core.identity.private.signingKey,`via-relay-auth-v1\n${addressOf(this.core.identity.public.publicKey)}\n${frame.nonce}`),allowed:[...this.core.state.peers.map(p=>addressOf(p.publicKey)),...(this.core.accountLink?.relayAllowed()||[])].slice(0,100),allowAnonymous:this.core.state.preferences?.allowAnonymousMessages!==false||Boolean(this.core.accountLink?.relayWindowOpen())});return;}
    if(frame.type==='limited'){this.blocked=true;this.blockedUntil=(Math.floor(Date.now()/86400000)+1)*86400000;return;}
    if(typeof frame.type==='string'&&frame.type.startsWith('mailbox.'))return this.core.mailbox?.frame(frame);
    if(frame.type==='group.stored'||frame.type==='group.chain'){const k=`${frame.type}:${frame.slot}`;const w=this.groupWait?.get(k);if(w&&w(frame)!==false)this.groupWait.delete(k);return;}
    if(frame.type==='ready'){this.retry=0;this.relayCaps=Array.isArray(frame.caps)?frame.caps:[];this.change('online');if(this.relayCaps.includes('mailbox1'))void this.core.mailbox?.onReady();for(const peer of this.core.state.peers)if(!this.isPeerReachableLocally(peer.id))this.relay(peer,this.relayHello(peer));return;}
    if(frame.type!=='relay'||!this.crypto)return;
    if(frame.payload?.type==='pair.offer'){
      const p=frame.payload;
      const offered=p.peer;
      if(!offered?.id||typeof offered.publicKey!=='string'||!offered.publicKey.includes('BEGIN PUBLIC KEY'))return;
      try{if(addressOf(offered.publicKey)!==frame.from)return;}catch{return;}
      const selfAddr=addressOf(this.core.identity.public.publicKey);
      if(!p.id||!p.nonce||!verifySignature(offered.publicKey,`via-pair-offer-v1\n${p.id}\n${p.nonce}\n${selfAddr}`,p.sig))return;
      if(offered.id===this.core.me.id)return;
      if(!this.core.sameNetwork(offered))return;
      const circle=['own','family','friends'].includes(p.circle)?p.circle:'own';
      let cleanPeer;try{cleanPeer={...cleanRemotePeer(offered,this.core.state.peers),host:'',port:0};}catch{return;}
      const pairing={id:String(p.id),peer:cleanPeer,code:keyPairCode(this.core.me.publicKey,cleanPeer.publicKey,String(p.nonce)),status:'pending',via:'relay',circle,expiresAt:Math.min(Number(p.expiresAt)||Date.now()+10*60000,Date.now()+24*60*60000)};
      this.core.incomingPair.set(pairing.id,pairing);
      this.core.persistPairs?.();
      this.core.emit('incoming',{kind:'pair',id:pairing.id,title:'Nueva solicitud de vinculación',body:`${cleanPeer.name} quiere conectarse.`});
      this.core.emit('change');
      return;
    }
    if(frame.payload?.type==='pair.accept'){
      const p=frame.payload;
      const accepted=p.peer;
      if(!accepted?.id||typeof accepted.publicKey!=='string'||!accepted.publicKey.includes('BEGIN PUBLIC KEY'))return;
      try{if(addressOf(accepted.publicKey)!==frame.from)return;}catch{return;}
      const selfAddr=addressOf(this.core.identity.public.publicKey);
      if(!p.id||!verifySignature(accepted.publicKey,`via-pair-accept-v1\n${p.id}\n${selfAddr}`,p.sig))return;
      const outgoing=this.core.outgoingPair.get(String(p.id));
      if(!outgoing||outgoing.status==='accepted'||outgoing.via!=='relay')return;
      try{if(addressOf(outgoing.peer.publicKey)!==frame.from)return;}catch{return;}
      const circle=['own','family','friends'].includes(outgoing.circle)?outgoing.circle:'own';
      let finalPeer;try{finalPeer={...cleanRemotePeer(accepted,this.core.state.peers.filter(x=>x.id!==outgoing.peer?.id)),host:'',port:0};}catch{return;}
      this.core.state.peers=this.core.state.peers.filter(x=>x.id!==finalPeer.id&&x.publicKey!==finalPeer.publicKey);
      this.core.state.peers.push(finalPeer);
      this.core.state.chatPreferences[finalPeer.id]={circle,autoReceiveFiles:circle!=='friends',allowSticky:circle!=='friends',muted:false,receivePolicyVersion:2};
      outgoing.status='accepted';
      outgoing.peer=finalPeer;
      this.core.persistPairs?.();
      this.core.audit('Dispositivo vinculado por Relay',finalPeer.name);
      void this.core.bindVerifiedNick?.(finalPeer);
      this.core.emit('change');
      this.tick();
      return;
    }
    // Easy device linking (core/account-link.js): frames from a device that is not a contact yet, each checked there.
    if(frame.payload?.type==='link.request'){this.core.accountLink?.onRequest(frame);return;}
    if(frame.payload?.type==='link.accept'){await this.core.accountLink?.onAccept(frame).catch(()=>{});return;}
    if(frame.payload?.type==='join.accept'){await this.core.accountLink?.onJoinAccept(frame).catch(()=>{});return;}
    let peer=this.core.state.peers.find(p=>addressOf(p.publicKey)===frame.from);
    if(!peer){
      const allowAnon=this.core.state.preferences?.allowAnonymousMessages!==false;
      const fp=frame.payload?.fromPublicKey;
      if(!allowAnon||typeof fp!=='string'||!fp.includes('BEGIN PUBLIC KEY'))return;
      try{if(addressOf(fp)!==frame.from)return;}catch{return;}
      // The id of a stranger is its relay address: a chosen id could replace an existing contact (review H5).
      const senderId=frame.from;
      const fromHandle=String(frame.payload.fromHandle||'').toLowerCase().replace(/[^a-z0-9._-]/g,'').slice(0,32);
      const fromPerson=String(frame.payload.fromPerson||'').replace(/[\u0000-\u001f]/g,'').slice(0,60);
      peer={id:senderId,name:String(fromPerson||frame.payload.fromName||'@anonimo').slice(0,60),...(fromHandle?{chatIdentity:{handle:fromHandle,...(fromPerson?{person:fromPerson}:{})}}:{}),chatAlias:String(frame.payload.fromAlias||frame.payload.fromName||'@anonimo').slice(0,80),platform:String(frame.payload.fromPlatform||'web').slice(0,24),publicKey:fp,fingerprint:frame.from,anonymous:true,host:'',port:0,addedAt:Date.now()};
      this.core.state.peers.push(peer);
      this.core.save();
      this.core.emit('change');
    }
    if(frame.payload?.type==='hello'){if(typeof frame.payload.fromSecured==='boolean'&&peer.secured!==frame.payload.fromSecured&&!peer.anonymous){peer.secured=frame.payload.fromSecured;this.core.save();this.core.emit('change');}const changed=this.crypto.accept(peer,frame.payload);this.routes.set(peer.id,{route:'relay',at:Date.now()});if(changed)this.relay(peer,this.relayHello(peer));return;}
    const value=this.crypto.open(peer,frame.payload);this.routes.set(peer.id,{route:'relay',at:Date.now()});
    if(value.kind==='response'){const p=this.pending.get(value.id);if(!p||p.peerId!==peer.id)return;if(value.error)p.reject(Error(value.error));else p.resolve(value.body);return;}
    if(value.kind!=='request'||typeof value.id!=='string'||value.id.length!==36||typeof value.op!=='string')return;
    const cacheKey=`${peer.id}:${value.id}`;let entry=this.cache.get(cacheKey);
    if(!entry){if(this.cache.size>=256)return;const promise=Promise.resolve().then(()=>this.dispatch(peer,value.op,value.body||{})).then(body=>({kind:'response',id:value.id,body}),()=>({kind:'response',id:value.id,error:'El equipo rechazó la operación o el envío ya no está disponible.'}));entry={at:Date.now(),promise};this.cache.set(cacheKey,entry);}
    const response=await entry.promise;if(!this.core.state.peers.includes(peer)||!this.crypto)return;this.relay(peer,this.crypto.seal(peer,response));
  }
  async request(peer,op,body={},guard=()=>true) {
    if(this.status==='connecting'&&!this.closed&&!this.paused){
      for(let i=0;i<40&&this.status==='connecting'&&!this.closed&&!this.paused;i++)await new Promise(r=>setTimeout(r,100));
    }
    if(this.status!=='online'||!this.crypto)throw Error('El puente remoto no está disponible.');
    if(!this.core.state.peers.includes(peer))throw Error('Equipo no vinculado.');
    if(!this.crypto.sessions.has(peer.id)){this.relay(peer,this.relayHello(peer));for(let i=0;i<30&&!this.crypto?.sessions.has(peer.id);i++)await new Promise(r=>setTimeout(r,100));}
    if(!this.core.state.peers.includes(peer)||!guard())throw Error('El permiso del envío ya no está vigente.');
    if(this.pending.size>=24||!this.crypto?.sessions.has(peer.id))throw Error('El destinatario está desconectado.');
    const id=crypto.randomUUID();let timer;
    try{return await new Promise((resolve,reject)=>{this.pending.set(id,{peerId:peer.id,resolve,reject});timer=setTimeout(()=>reject(Error('El destinatario no respondió.')),12000);try{this.relay(peer,this.crypto.seal(peer,{kind:'request',id,op,body}));}catch(e){reject(e);}});}finally{clearTimeout(timer);this.pending.delete(id);}
  }
  async paired(peer,route,options={}) {
    // Channel control and notes ride the E2EE relay when the member is not on the same LAN.
    if(CHANNEL_RELAY_ROUTE.test(route)){
      const rpc={route,method:options.method||'GET',body:options.body||{}};
      try{return await requestPeer(peer,route,{...options,timeout:this.settings().endpoint?2500:options.timeout});}
      catch(e){if(e.status||!this.settings().endpoint)throw e;return this.request(peer,'channel.rpc',rpc);}
    }
    const op=route==='/peer/message'?'chat.message':route==='/peer/chat/receipts'?'chat.receipts':route==='/peer/chat/delete'?'chat.delete':route==='/peer/chat/react'?'chat.react':route==='/peer/chat/pin'?'chat.pin':route==='/peer/chat/decision-answer'?'chat.decision-answer':route==='/peer/approval/offer'?'approval.offer':route==='/peer/approval/resolve'?'approval.resolve':route==='/peer/chat/backfill'?'chat.backfill':route==='/peer/offer'?'file.offer':route.startsWith('/peer/offer/')?'file.status':null;
    if(!op)return requestPeer(peer,route,options);
    if(options.guard&&!options.guard())throw Error('El permiso del envío ya no está vigente.');
    if(options.remoteOnly)return this.request(peer,op,route.startsWith('/peer/offer/')?{id:route.split('/').pop()}:options.body,options.guard);
    try{const r=await requestPeer(peer,route,{...options,timeout:this.settings().endpoint?2500:options.timeout});return {...r,via:'local'};}catch(e){if(e.status||!this.settings().endpoint)throw e;const r=await this.request(peer,op,route.startsWith('/peer/offer/')?{id:route.split('/').pop()}:options.body,options.guard);return {...r,via:'relay'};}
  }
  async upload(peer,id,file,{signal,onProgress}={}) {
    if(file.size>REMOTE_MAX_FILE)throw Error('Por el puente podés enviar archivos de hasta 5 MB. Usá tu red local para archivos mayores.');
    const startRes = await this.request(peer,'file.start',{id, proto: 2});
    const handle=await fs.promises.open(file.path,'r');
    try{
      if (startRes?.proto >= 2 && Number.isInteger(startRes?.window) && startRes.window > 1 && file.size > 0) {
        const chunkSize = Math.min(24576, Math.max(4096, Number(startRes.chunkSize) || 24576));
        const maxCwnd = Math.min(12, Math.max(2, startRes.window));
        const sender = new SlidingWindowSender({ totalSize: file.size, chunkSize, initialCwnd: Math.min(6, maxCwnd), maxCwnd });
        const inFlightPromises = new Set();
        let fatalError = null;

        const launchChunk = async chunkIndex => {
          const offset = chunkIndex * chunkSize;
          const len = Math.min(chunkSize, file.size - offset);
          const buf = Buffer.alloc(len);
          const { bytesRead } = await handle.read(buf, 0, len, offset);
          if (bytesRead !== len) throw Error('El archivo cambió.');
          const res = await this.request(peer, 'file.chunk', { id, index: chunkIndex, offset, data: buf.toString('base64url') });
          const bm = typeof res?.sackBitmap === 'string' ? BigInt(`0x${res.sackBitmap || '0'}`) : 0n;
          sender.onSack({
            cumChunkIndex: Number.isInteger(res?.cumChunkIndex) ? res.cumChunkIndex : chunkIndex,
            sackBitmap: bm,
            recvWindow: Number.isInteger(res?.recvWindow) ? res.recvWindow : maxCwnd,
          });
          onProgress?.(Math.min(file.size, sender.acked.size * chunkSize));
        };

        while (!sender.isComplete()) {
          if (signal?.aborted) throw Error('Transferencia cancelada.');
          if (fatalError) throw fatalError;
          const batch = sender.nextChunksToSend();
          for (const idx of batch) {
            const p = launchChunk(idx).catch(err => { fatalError = err; }).finally(() => inFlightPromises.delete(p));
            inFlightPromises.add(p);
          }
          if (inFlightPromises.size > 0) {
            await Promise.race(inFlightPromises);
          } else if (!sender.isComplete()) {
            throw Error('Transferencia detenida sin progreso.');
          }
        }
        if (fatalError) throw fatalError;
        onProgress?.(file.size);
        return await this.request(peer,'file.finish',{id});
      }

      let offset=0;const buffer=Buffer.alloc(24576);
      while(offset<file.size){
        if(signal?.aborted)throw Error('Transferencia cancelada.');
        const {bytesRead}=await handle.read(buffer,0,Math.min(buffer.length,file.size-offset),offset);
        if(!bytesRead)throw Error('El archivo cambió.');
        await this.request(peer,'file.chunk',{id,offset,data:buffer.subarray(0,bytesRead).toString('base64url')});
        offset+=bytesRead;onProgress?.(offset);
      }
      return await this.request(peer,'file.finish',{id});
    }catch(e){void this.request(peer,'file.cancel',{id}).catch(()=>{});throw e;}finally{await handle.close();}
  }
  async dispatch(peer,op,p) {
    if(!this.core.state.peers.includes(peer))throw Error('Equipo no vinculado.');
    if(op==='chat.message')return this.core.chat.receive(peer,p);
    if(op==='account.sync')return this.core.deviceSync.serve(peer,p);
    if(op==='chat.receipts')return this.core.chat.receipt(peer.id,p);
    if(op==='chat.delivered')return this.core.chat.delivered(peer.id,p?.ids);
    if(op==='chat.delete')return this.core.chat.applyRemoteDelete(peer,p);
    if(op==='chat.decision-answer')return this.core.chat.applyRemoteDecisionAnswer(peer,p);
    if(op==='approval.offer')return this.core.receiveRemoteApprovalOffer(peer,p);
    if(op==='approval.resolve')return this.core.applyRemoteApprovalResolution(peer,p);
    if(op==='chat.react')return this.core.chat.applyRemoteReaction(peer,p);
    if(op==='chat.pin')return this.core.chat.applyRemotePin(peer,p);
    if(op==='chat.backfill')return this.core.chat.exportHistory(peer.id,p);
    if(op==='channel.rpc'){
      const route=String(p.route||'');
      if(!CHANNEL_RELAY_ROUTE.test(route))throw Error('Ruta de canal inválida.');
      // Contacts that only messaged us anonymously cannot push invitations or join requests.
      if(peer.anonymous&&/\/(?:invite|join)$/.test(route))throw Error('Equipo no vinculado.');
      let out;
      await this.core.channels.handle({method:p.method==='GET'?'GET':'POST'},{destroyed:false},new URL(route,'https://relay.invalid'),peer,p.body&&typeof p.body==='object'?p.body:{},(_res,_status,value)=>{out=value;});
      return out;
    }
    const c=this.core;
    if(op==='file.offer'){
      if(!Number.isSafeInteger(p.size)||p.size<0||p.size>REMOTE_MAX_FILE||!/^[a-f0-9]{64}$/.test(p.sha256)||typeof p.name!=='string')throw Error('Archivo inválido.');
      if([...c.transfers.values()].filter(t=>['pending','accepted','transferring'].includes(t.status)).length>=5)throw Error('Demasiados envíos pendientes.');
      const t={id:crypto.randomUUID(),direction:'in',peerId:peer.id,peerName:peer.name,name:p.name.replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').slice(0,180)||'archivo',size:p.size,sha256:p.sha256,status:'pending',bytes:0,createdAt:Date.now(),expiresAt:Date.now()+300000,route:'relay'};c.transfers.set(t.id,t);await c.incomingFile(t);return {id:t.id};
    }
    const t=c.transfers.get(p.id);if(!t||t.peerId!==peer.id||t.direction!=='in'||t.route!=='relay')throw Error('Envío no encontrado.');
    if(op==='file.status')return {status:t.expiresAt<Date.now()&&!['completed','failed','cancelled'].includes(t.status)?'expired':t.status};
    if(op==='file.cancel'){c.cancelTransfer(t.id);this.uploads.delete(t.id);return {ok:true};}
    if(t.expiresAt<Date.now()||!['accepted','transferring'].includes(t.status))throw Error('Envío no autorizado.');
    if(op==='file.start'){
      if(t.status!=='accepted'||this.uploads.has(t.id)||this.uploads.size>=5)throw Error('Envío no disponible.');
      t.status='transferring';
      if (p.proto >= 2) {
        const chunkSize = 24576;
        const maxWindow = 8;
        this.uploads.set(t.id,{t,receiver:new SlidingWindowReceiver({totalSize:t.size,chunkSize,maxWindow}),chunks:[],size:0});
        return {ok:true,proto:2,window:maxWindow,chunkSize};
      }
      this.uploads.set(t.id,{t,chunks:[],size:0});
      return {ok:true};
    }
    const upload=this.uploads.get(t.id);if(!upload)throw Error('Envío no disponible.');
    if(op==='file.chunk'){
      if(typeof p.data!=='string'||p.data.length>32768||!/^[A-Za-z0-9_-]+$/.test(p.data))throw Error('Bloque inválido.');
      const bytes=Buffer.from(p.data,'base64url');
      if(upload.receiver){
        const idx = Number.isInteger(p.index) ? p.index : (Number.isSafeInteger(p.offset) ? Math.floor(p.offset / upload.receiver.chunkSize) : -1);
        const sack = upload.receiver.receiveChunk(idx, bytes);
        upload.size = sack.receivedBytes;
        t.bytes = sack.receivedBytes;
        return { offset: sack.receivedBytes, cumChunkIndex: sack.cumChunkIndex, sackBitmap: sack.sackBitmap.toString(16), recvWindow: sack.recvWindow };
      }
      if(!Number.isSafeInteger(p.offset)||p.offset!==upload.size)throw Error('Bloque inválido.');
      if(bytes.length>24576||upload.size+bytes.length>t.size)throw Error('Tamaño inválido.');
      upload.chunks.push(bytes);upload.size+=bytes.length;t.bytes=upload.size;return {offset:upload.size};
    }
    if(op==='file.finish'){
      const assembled = upload.receiver ? (upload.receiver.isComplete() ? [upload.receiver.assemble()] : null) : (upload.size===t.size ? upload.chunks : null);
      if(!assembled)throw Error('Archivo incompleto.');this.uploads.delete(t.id);
      try{const result=await c.ingest(Readable.from(assembled),{channelId:'personal',name:t.name,size:t.size,sha256:t.sha256,author:peer.name});if(!c.state.peers.includes(peer)||t.status==='cancelled'){await c.action('file.remove',{id:result.id});throw Error('Envío cancelado.');}Object.assign(c.resource(result.id),{receivedFrom:peer.name,receivedFromId:peer.id,receivedAt:Date.now(),receivedVia:'Puente remoto · cifrado entre dispositivos',transferId:t.id,autoReceived:t.autoReceived===true});c.save();t.status='completed';t.fileId=result.id;c.chat.event(t);c.emit('incoming',{kind:'download',id:result.id,title:'Archivo recibido',body:result.name});return {ok:true};}catch(e){t.status='failed';throw e;}
    }
    throw Error('Operación remota no permitida.');
  }
}
