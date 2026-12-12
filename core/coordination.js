import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { assertLive, channelScope, peerScope } from './agent-policy.js';
import { requestPeer } from './transport.js';
const fail = (message, status=400) => { throw Object.assign(Error(message),{status}); };
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const text = (v,n) => typeof v==='string' && v.trim() && v.length<=n && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(v) ? v.trim() : fail('Texto de coordinación inválido.');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const terminal = s => ['completed','failed','cancelled'].includes(s);
const nextStates = {requested:['accepted','running','completed','failed','cancelled'],accepted:['running','completed','failed','cancelled'],running:['completed','failed','cancelled']};
export class Coordination {
  constructor(core) {
    this.core=core; this.file=path.join(core.directory,'coordination.json'); this.busy=false; this.stopped=false; this.controller=null; this.waiters=new Map();
    this.data=fs.existsSync(this.file)?JSON.parse(fs.readFileSync(this.file,'utf8')):{version:1,key:crypto.randomBytes(32).toString('hex'),seq:0,policies:[],tasks:[],events:[],outbox:[]};
    if(this.data.version!==1||!Array.isArray(this.data.tasks)||!Array.isArray(this.data.events)||!Array.isArray(this.data.policies)||!Array.isArray(this.data.outbox)||!/^[a-f0-9]{64}$/.test(this.data.key))fail('Estado de coordinación inválido.',500);
  }
  commit(fn) {
    const draft=structuredClone(this.data), result=fn(draft), tmp=this.file+'.tmp';
    fs.mkdirSync(path.dirname(this.file),{recursive:true,mode:0o700});
    const fd=fs.openSync(tmp,'w',0o600);
    try {fs.writeFileSync(fd,JSON.stringify(draft));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(tmp,this.file); this.data=draft; this.core.emit('change'); return result;
  }
  event(d,t,type) {d.events.push({id:crypto.randomUUID(),seq:++d.seq,taskId:t.id,policyId:t.policyId,type,at:Date.now(),revision:t.revision}); d.events=d.events.slice(-2000);}
  // Only host <-> accepted member; no inferred authority from device pairing alone.
  channel(channelId,peerId,write=false) {
    const peer=this.core.state.peers.find(p=>p.id===peerId); if(!peer)fail('Equipo no vinculado.',403);
    const c=this.core.channel(channelId);
    if(c.remote) {if(!c.remote.active||c.remote.ownerId!==peerId)fail('El intercambio requiere el anfitrión del canal.',403);if(write&&c.catalog?.canPublish!==true)fail('El canal no permite publicar a este equipo.',403);return {ownerId:c.remote.ownerId,channelId:c.remote.channelId};}
    if(!c.members?.some(m=>m.peerId===peerId&&m.status==='accepted'&&(!write||(m.role||'editor')==='editor')))fail('El equipo no participa de este canal.',403);
    return {ownerId:this.core.me.id,channelId:c.id};
  }
  policy(p) {
    const channelId=text(p.channelId,100),peerId=text(p.peerId,100),capability=text(p.capability,80);
    if(!/^[a-z][a-z0-9._-]{1,79}$/.test(capability))fail('Identificador de capacidad inválido.');
    this.channel(channelId,peerId);
    const existing=this.data.policies.find(x=>x.channelId===channelId&&x.peerId===peerId&&x.capability===capability);
    if(!existing&&this.data.policies.length>=100)fail('Límite de intercambios alcanzado.',429);
    return this.commit(d=>{const v={id:existing?.id||crypto.randomUUID(),channelId,peerId,capability,enabled:p.enabled===true,receiveRequests:p.receiveRequests===true,responderId:existing?.responderId||null};d.policies=d.policies.filter(x=>x.id!==v.id);d.policies.push(v);return v;});
  }
  authorize(grant,policyId,flag) {
    assertLive(grant); if(grant.bot||grant[flag]!==true||!grant.taskPolicyIds?.includes(policyId))fail('La integración no tiene este permiso de coordinación.',403);
    const policy=this.data.policies.find(p=>p.id===policyId&&p.enabled);if(!policy)fail('Intercambio desactivado.',403);
    channelScope(this.core,grant,policy.channelId);peerScope(this.core,grant,policy.peerId);this.channel(policy.channelId,policy.peerId,flag!=='allowTaskObserve');return policy;
  }
  grants(p) {
    if(p.taskPolicyIds!==undefined&&(!Array.isArray(p.taskPolicyIds)||p.taskPolicyIds.some(v=>typeof v!=='string')))fail('Intercambios inválidos.');
    const ids=[...new Set(p.taskPolicyIds||[])];if(ids.length>20)fail('Demasiados intercambios.');
    for(const id of ids) {const policy=this.data.policies.find(v=>v.id===id&&v.enabled);if(!policy||!p.channelIds.includes(policy.channelId)||!p.peerIds.includes(policy.peerId))fail('El intercambio debe estar dentro de los canales y equipos autorizados.',403);}
    if((p.allowTaskRequest||p.allowTaskRespond||p.allowTaskObserve)&&!ids.length)fail('Elegí al menos un intercambio de coordinación.');
    if(p.allowTaskRespond)for(const id of ids){const v=this.data.policies.find(x=>x.id===id);const previous=this.core.state.agents.find(a=>a.id===v.responderId);if(previous&&!previous.revokedAt&&(!previous.expiresAt||previous.expiresAt>Date.now()))fail('El intercambio ya tiene una integración responsable. Revocala antes de reemplazarla.',409);}
    return {taskPolicyIds:ids,allowTaskRequest:p.allowTaskRequest===true,allowTaskRespond:p.allowTaskRespond===true,allowTaskObserve:p.allowTaskObserve===true};
  }
  bind(grant) {if(grant.allowTaskRespond)this.commit(d=>{for(const policy of d.policies)if(grant.taskPolicyIds.includes(policy.id))policy.responderId=grant.id;});}
  validRequest(p) {
    const title=text(p.title,200),description=p.description===undefined||p.description===''?'':text(p.description,2000),commit=p.commit??null;
    if(commit!==null&&(typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit)))fail('Indicá el SHA completo de 40 caracteres.');
    return {title,description,commit};
  }
  capacity(policy) {
    if(this.data.tasks.filter(t=>t.policyId===policy.id).length>=64)fail('El intercambio alcanzó su límite de 64 tareas guardadas. Pausalo y revisá el historial con el dueño del equipo.',429);
    const peerPolicies=new Set(this.data.policies.filter(p=>p.peerId===policy.peerId).map(p=>p.id));
    if(this.data.tasks.filter(t=>peerPolicies.has(t.policyId)).length>=128)fail('El equipo alcanzó su límite de 128 tareas guardadas.',429);
    if(this.data.tasks.length>=500)fail('Se alcanzó el límite local de tareas guardadas. La limpieza de historial todavía requiere mantenimiento administrado.',429);
  }
  create(grant,p) {
    const policy=this.authorize(grant,p.policyId,'allowTaskRequest'),input=this.validRequest(p),key=text(p.idempotencyKey,100);
    if(!ID.test(key))fail('Clave de idempotencia inválida.');
    const fingerprint=hash({policyId:policy.id,...input});const previous=this.data.tasks.find(t=>t.direction==='out'&&t.actorId===grant.id&&t.key===key);
    if(previous){if(previous.fingerprint!==fingerprint)fail('La clave ya corresponde a otra solicitud.',409);return this.publicTask(previous);}
    this.capacity(policy);if(this.data.outbox.length>=200)fail('Hay demasiadas solicitudes pendientes de entrega.',429);
    const wire=this.channel(policy.channelId,policy.peerId),id=crypto.randomUUID();
    return this.commit(d=>{const t={id,policyId:policy.id,actorId:grant.id,key,fingerprint,direction:'out',...input,status:'requested',revision:0,at:Date.now(),delivery:'queued',capability:policy.capability};d.tasks.push(t);this.event(d,t,'task.requested');d.outbox.push({id:crypto.randomUUID(),taskId:id,actorId:grant.id,flag:'allowTaskRequest',at:0,attempts:0,body:{kind:'request',id,wire,actor:{id:grant.id,name:grant.name},capability:policy.capability,...input}});return this.publicTask(t);});
  }
  publicTask(t) {const {key,fingerprint,actorId,...v}=t;return v;}
  visible(grant,t) {try{this.authorize(grant,t.policyId,'allowTaskObserve');return true;}catch{return false;}}
  list(grant) {assertLive(grant);if(!grant.allowTaskObserve)fail('No se autorizó observar tareas.',403);return this.data.tasks.filter(t=>this.visible(grant,t)).map(t=>this.publicTask(t));}
  update(grant,p) {
    const t=this.data.tasks.find(t=>t.id===p.id);if(!t)fail('Tarea no disponible.',404);
    const policy=this.authorize(grant,t.policyId,'allowTaskRespond');if(t.direction!=='in'||policy.responderId!==grant.id)fail('Esta integración no es la responsable de la tarea.',403);
    const status=p.status;if(!Object.keys(nextStates).includes(status)&&!terminal(status))fail('Estado inválido.');
    const summary=p.summary===undefined||p.summary===''?'':text(p.summary,2000);
    if(p.commit!==undefined&&p.commit!==t.commit)fail('El resultado debe corresponder al commit solicitado.',409);
    if(t.status===status&&t.summary===summary)return this.publicTask(t);
    if(!nextStates[t.status]?.includes(status))fail('Transición de tarea inválida.',409);
    if(this.data.outbox.length>=200)fail('Hay demasiados resultados pendientes.',429);
    const wire=this.channel(policy.channelId,policy.peerId);
    return this.commit(d=>{const task=d.tasks.find(x=>x.id===t.id);task.status=status;task.summary=summary;task.revision++;task.updatedAt=Date.now();task.delivery='queued';this.event(d,task,'task.updated');d.outbox.push({id:crypto.randomUUID(),taskId:t.id,actorId:grant.id,flag:'allowTaskRespond',at:0,attempts:0,body:{kind:'result',id:t.id,wire,actor:{id:grant.id,name:grant.name},capability:policy.capability,status,summary,commit:t.commit,revision:task.revision}});return this.publicTask(task);});
  }
  receive(peer,p) {
    if(!p||typeof p!=='object'||typeof p.id!=='string'||!ID.test(p.id)||!p.wire||typeof p.wire!=='object')fail('Solicitud de coordinación inválida.');
    const policy=this.data.policies.find(v=>{if(!v.enabled||v.peerId!==peer.id||v.capability!==p.capability)return false;try{const wire=this.channel(v.channelId,peer.id,true);return wire.ownerId===p.wire.ownerId&&wire.channelId===p.wire.channelId;}catch{return false;}});
    if(!policy)fail('No se autorizó este intercambio de coordinación.',403);
    if(!p.actor||typeof p.actor.id!=='string'||!ID.test(p.actor.id))fail('Identidad de integración inválida.');
    const remoteActor={deviceId:peer.id,integrationId:p.actor.id,name:text(p.actor.name,60)};
    const existing=this.data.tasks.find(t=>t.id===p.id);
    if(p.kind==='request') {
      if(!policy.receiveRequests)fail('No se autorizó recibir solicitudes.',403);
      const input=this.validRequest(p),fingerprint=hash({policyId:policy.id,...input});
      if(existing){if(existing.direction!=='in'||existing.policyId!==policy.id||existing.fingerprint!==fingerprint||existing.remoteActor.integrationId!==remoteActor.integrationId)fail('Solicitud en conflicto.',409);return {ok:true};}
      this.capacity(policy);
      this.commit(d=>{const t={id:p.id,policyId:policy.id,direction:'in',remoteActor,...input,fingerprint,capability:policy.capability,status:'requested',revision:0,at:Date.now(),delivery:'received'};d.tasks.push(t);this.event(d,t,'task.received');});
      this.core.emit('incoming',{kind:'coordination',title:'Solicitud de trabajo',body:'Llegó una solicitud. No se ejecutó ningún proceso.'});return {ok:true};
    }
    if(p.kind!=='result'||!existing||existing.direction!=='out'||existing.policyId!==policy.id)fail('Resultado no autorizado.',403);
    if(!Number.isSafeInteger(p.revision)||p.revision<1||p.commit!==existing.commit)fail('Resultado inválido.');
    const summary=p.summary===undefined||p.summary===''?'':text(p.summary,2000);
    if(existing.revision===p.revision){if(existing.status!==p.status||existing.summary!==summary)fail('Resultado en conflicto.',409);return {ok:true};}
    if(p.revision!==existing.revision+1||!nextStates[existing.status]?.includes(p.status))fail('Resultado fuera de orden.',409);
    this.commit(d=>{const t=d.tasks.find(x=>x.id===existing.id);t.status=p.status;t.summary=summary;t.resultActor=remoteActor;t.revision=p.revision;t.updatedAt=Date.now();this.event(d,t,'task.updated');});return {ok:true};
  }
  emitOpenEvent({ type, channelId = 'personal', peerId = null, messageId = null, agentId = null, payload = {} } = {}) {
    if (!type || this.stopped) return null;
    let recorded = null;
    this.commit(d => {
      d.seq = (d.seq || 0) + 1;
      recorded = {
        seq: d.seq,
        id: crypto.randomUUID(),
        kind: 'open',
        type,
        channelId,
        ...(peerId ? { peerId } : {}),
        ...(messageId ? { messageId } : {}),
        ...(agentId ? { agentId } : {}),
        payload,
        at: Date.now(),
      };
      d.events.push(recorded);
      if (d.events.length > 500) d.events = d.events.slice(-500);
    });
    return recorded;
  }
  scopeHash(grant) {return hash({id:grant.id,policies:grant.taskPolicyIds,channels:grant.channelIds,peers:grant.peerIds,observe:grant.allowTaskObserve,readMessages:grant.allowReadMessages,direct:grant.allowDirectMessages});}
  cursor(grant,seq) {const nonce=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',Buffer.from(this.data.key,'hex'),nonce);c.setAAD(Buffer.from(this.scopeHash(grant)));const bytes=Buffer.concat([c.update(JSON.stringify({seq})),c.final()]);return Buffer.concat([nonce,c.getAuthTag(),bytes]).toString('base64url');}
  decode(grant,cursor) {if(!cursor)return 0;try{if(typeof cursor!=='string'||cursor.length>256)throw Error();const b=Buffer.from(cursor,'base64url'),c=crypto.createDecipheriv('aes-256-gcm',Buffer.from(this.data.key,'hex'),b.subarray(0,12));c.setAAD(Buffer.from(this.scopeHash(grant)));c.setAuthTag(b.subarray(12,28));const {seq}=JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]));if(!Number.isSafeInteger(seq)||seq<0||seq>this.data.seq)throw Error();if(seq<(this.data.events[0]?.seq||1)-1)fail('El cursor venció. Consultá las tareas y reiniciá la espera.',410);return seq;}catch(e){if(e.status===410)throw e;fail('Cursor inválido para esta integración y alcance.',403);}}
  async wait(grant,p,context={}) {
    const count=this.waiters.get(grant.id)||0;if(count>=2||[...this.waiters.values()].reduce((a,b)=>a+b,0)>=20)fail('Hay demasiadas esperas activas.',429);
    this.waiters.set(grant.id,count+1);try{return await this.waitInner(grant,p,context);}finally{const n=(this.waiters.get(grant.id)||1)-1;if(n)this.waiters.set(grant.id,n);else this.waiters.delete(grant.id);}
  }
  canObserveOpenEvents(grant) {
    return Boolean(grant && (grant.allowReadMessages || grant.allowDirectMessages || grant.allowMessages));
  }
  isOpenEventVisible(grant, e) {
    if (!this.canObserveOpenEvents(grant)) return false;
    if (e.agentId && e.agentId === grant.id) return true;
    const allowedChannels = Array.isArray(grant.channelIds) ? grant.channelIds : [];
    const allowedPeers = Array.isArray(grant.peerIds) ? grant.peerIds : [];
    if (e.peerId && allowedPeers.includes(e.peerId)) return true;
    if (e.channelId && allowedChannels.includes(e.channelId)) return true;
    return false;
  }
  async waitInner(grant,p,{signal}={}) {
    assertLive(grant);
    const hasTaskObserve = Boolean(grant.allowTaskObserve && this.data.policies.some(v=>{try{this.authorize(grant,v.id,'allowTaskObserve');return true;}catch{return false;}}));
    const hasOpenObserve = this.canObserveOpenEvents(grant);
    if(!hasTaskObserve && !hasOpenObserve)fail('No se autorizó observar eventos.',403);
    const ms=p.timeoutMs??25000;if(!Number.isSafeInteger(ms)||ms<0||ms>25000)fail('Espera máxima: 25000 ms.');
    const after=this.decode(grant,p.cursor),end=Date.now()+ms;
    do {
      assertLive(grant);
      const stillTaskObserve = Boolean(grant.allowTaskObserve && this.data.policies.some(v=>{try{this.authorize(grant,v.id,'allowTaskObserve');return true;}catch{return false;}}));
      const stillOpenObserve = this.canObserveOpenEvents(grant);
      if(!stillTaskObserve && !stillOpenObserve)fail('Se revocó el alcance de observación.',403);
      if(this.stopped||signal?.aborted)fail('Espera interrumpida.',503);
      const visiblePolicies=new Set(this.data.policies.filter(v=>{try{this.authorize(grant,v.id,'allowTaskObserve');return true;}catch{return false;}}).map(v=>v.id));
      const visibleTasks=new Set(this.data.tasks.filter(t=>visiblePolicies.has(t.policyId)).map(t=>t.id));
      const visible=this.data.events.filter(e=>e.seq>after && (e.kind==='open' ? this.isOpenEventVisible(grant, e) : visibleTasks.has(e.taskId))).slice(0,100);
      if(visible.length||Date.now()>=end){const seq=visible.length===100?visible.at(-1).seq:this.data.seq;return {events:visible.map(({seq,...e})=>e),cursor:this.cursor(grant,seq),truncated:!p.cursor&&(this.data.events[0]?.seq||1)>1};}
      await new Promise(resolve=>setTimeout(resolve,100));
    }while(true);
  }
  async tick() {
    if(this.busy||this.stopped||this.core.stopping)return;this.busy=true;
    try {
      const queued=this.data.outbox.find((q,i)=>q.at<=Date.now()&&!this.data.outbox.slice(0,i).some(previous=>previous.taskId===q.taskId));if(!queued)return;
      const task=this.data.tasks.find(t=>t.id===queued.taskId),grant=this.core.state.agents.find(a=>a.id===queued.actorId);let policy;
      try{policy=this.authorize(grant,task.policyId,queued.flag);if(queued.flag==='allowTaskRespond'&&policy.responderId!==grant.id)fail('Responsable revocado.',403);}catch{this.commit(d=>{d.outbox=d.outbox.filter(x=>x.taskId!==queued.taskId);d.tasks.find(t=>t.id===task.id).delivery='blocked';this.event(d,task,'task.delivery_blocked');});return;}
      this.controller=new AbortController();
      try {
        await requestPeer(this.core.state.peers.find(p=>p.id===policy.peerId),'/peer/coordination',{identity:this.core.identity,method:'POST',body:queued.body,signal:this.controller.signal,timeout:5000});
        this.commit(d=>{d.outbox=d.outbox.filter(x=>x.id!==queued.id);const t=d.tasks.find(x=>x.id===task.id);if(!d.outbox.some(x=>x.taskId===t.id)){t.delivery='delivered';delete t.deliveryError;}this.event(d,t,'task.delivered');});
      } catch(e) {if(this.stopped)return;this.commit(d=>{const q=d.outbox.find(x=>x.id===queued.id);if(!q)return;q.attempts++;q.at=Date.now()+Math.min(300000,1000*2**Math.min(q.attempts,8));const t=d.tasks.find(x=>x.id===task.id);t.delivery='retrying';t.deliveryError=e.status?`HTTP_${e.status}`:'CONNECTION_FAILED';if([400,403,404,409,429].includes(e.status)||q.attempts>=10){d.outbox=d.outbox.filter(x=>x.taskId!==q.taskId);t.delivery='blocked';this.event(d,t,'task.delivery_blocked');}});}
    }finally{this.busy=false;this.controller=null;}
  }
  stop(){this.stopped=true;this.controller?.abort();}
  snapshot(){return {policies:this.data.policies,tasks:this.data.tasks.map(t=>this.publicTask(t))};}
}
