import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Coordination } from '../core/coordination.js';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { callApi } from '../app/cli.js';
const SHA='a'.repeat(40);
async function unit(t) {
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'via-coordination-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const channel={id:'channel',members:[{peerId:'peer',status:'accepted',role:'editor'}]};
 const core={directory,me:{id:'owner'},state:{peers:[{id:'peer'}],agents:[]},channel:id=>{if(id!=='channel')throw Error('Canal inexistente');return channel;},emit:()=>{}};
 const c=new Coordination(core);core.coordination=c;
 const policy=c.policy({channelId:'channel',peerId:'peer',capability:'build.validate',enabled:true,receiveRequests:true});
 const grant={id:'agent',name:'Integración',channelIds:['channel'],peerIds:['peer'],taskPolicyIds:[policy.id],allowTaskRequest:true,allowTaskRespond:true,allowTaskObserve:true};core.state.agents.push(grant);c.bind(grant);
 return {core,c,policy,grant,channel};
}
const create=(c,grant,policy,key='job')=>c.create(grant,{policyId:policy.id,title:'Validar',commit:SHA,idempotencyKey:key});
test('Permissions are explicit and independent of pairing, membership and local roots',async t=>{
 const {c,grant,policy}=await unit(t);
 assert.throws(()=>create(c,{...grant,allowTaskRequest:false},policy),/permiso/);
 assert.throws(()=>create(c,{...grant,taskPolicyIds:[]},policy),/permiso/);
 assert.throws(()=>create(c,{...grant,channelIds:[]},policy),/canal/);
 assert.throws(()=>create(c,{...grant,peerIds:[]},policy),/dispositivo/);
 assert.equal(create(c,{...grant,roots:[]},policy).status,'requested');
 assert.throws(()=>c.grants({taskPolicyIds:[policy.id],channelIds:[],peerIds:['peer'],allowTaskRequest:true}),/canales/);
});
test('Task, event, outbox and deduplication survive restart; changed payload fails',async t=>{
 const {core,c,grant,policy}=await unit(t);const a=create(c,grant,policy);
 assert.equal(create(c,grant,policy).id,a.id);
 assert.throws(()=>c.create(grant,{policyId:policy.id,title:'Otro',commit:SHA,idempotencyKey:'job'}),/clave/);
 const restarted=new Coordination(core);assert.equal(restarted.list(grant)[0].id,a.id);assert.equal(restarted.data.outbox.length,1);assert.equal(restarted.data.events.length,1);
});
test('Only the assigned integration may report results; foreign channel and replay rejected',async t=>{
 const {c,grant,policy}=await unit(t);const request={kind:'request',id:'remote-job',actor:{id:'remote-agent',name:'Agente remoto'},wire:{ownerId:'owner',channelId:'channel'},capability:'build.validate',title:'Validar',commit:SHA};
 assert.throws(()=>c.receive({id:'peer'},{...request,wire:{ownerId:'other',channelId:'channel'}}),/autorizó/);
 c.receive({id:'peer'},request);c.receive({id:'peer'},request);assert.equal(c.data.tasks.length,1);
 assert.throws(()=>c.receive({id:'peer'},{...request,title:'Otro'}),/conflicto/);
 assert.throws(()=>c.update({...grant,id:'other-agent'},{id:request.id,status:'completed'}),/responsable/);
 c.update(grant,{id:request.id,status:'running'});c.update(grant,{id:request.id,status:'completed',summary:'Tres resultados'});
 assert.throws(()=>c.update(grant,{id:request.id,status:'running'}),/Transición/);
});
test('Events are principal-bound, persist across restart, respect revocation and bounded concurrency',async t=>{
 const {core,c,grant,policy}=await unit(t);create(c,grant,policy);const page=await c.wait(grant,{timeoutMs:0});assert.equal(page.events.length,1);
 assert.equal((await new Coordination(core).wait(grant,{cursor:page.cursor,timeoutMs:0})).events.length,0);
 await assert.rejects(c.wait({...grant,id:'other'},{cursor:page.cursor,timeoutMs:0}),/Cursor/);
 const pending=c.wait(grant,{cursor:page.cursor,timeoutMs:2000});grant.revokedAt=Date.now();await assert.rejects(pending,/revocada/);assert.equal(c.waiters.size,0);
 delete grant.revokedAt;
 const abort=new AbortController();const one=c.wait(grant,{cursor:page.cursor,timeoutMs:2000},{signal:abort.signal});const two=c.wait(grant,{cursor:page.cursor,timeoutMs:2000},{signal:abort.signal});await assert.rejects(c.wait(grant,{timeoutMs:0}),/demasiadas/);abort.abort();await Promise.allSettled([one,two]);assert.equal(c.waiters.size,0);
});
test('Revocation or removed channel member blocks persisted outbox without network activity',async t=>{
 const {core,c,grant,policy,channel}=await unit(t);create(c,grant,policy);grant.revokedAt=Date.now();const restarted=new Coordination(core);await restarted.tick();assert.equal(restarted.data.outbox.length,0);assert.equal(restarted.data.tasks[0].delivery,'blocked');
 delete grant.revokedAt;create(c,grant,policy,'second');channel.members=[];await c.tick();assert.equal(c.data.tasks[0].delivery,'blocked');
});
async function real(t) {
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'via-coordination-http-'));
 const core=await new ViaCore({directory,protect:v=>Buffer.from(v),unprotect:v=>v.toString(),discovery:false,peerPort:0}).start();
 t.after(async()=>{await core.stop();await fs.rm(directory,{recursive:true,force:true});});
 const setup=await core.action('security.setup',{});core.testApproval=(await core.action('security.confirm',{code:totp(setup.secret).generate()})).approval;return core;
}
test('Two real HTTPS peers exchange a request and result via the CLI/MCP gateway without execution',async t=>{
 const a=await real(t),b=await real(t);
 a.state.peers.push({...b.me,host:'127.0.0.1'});b.state.peers.push({...a.me,host:'127.0.0.1'});
 const channel=await a.action('channel.create',{name:'Integración'});channel.members=[{peerId:b.me.id,status:'accepted',role:'editor'}];
 const remote={id:'remote-integration',name:'Integración',members:[],remote:{ownerId:a.me.id,channelId:channel.id,active:true},catalog:{canPublish:true}};b.state.channels.push(remote);
 const pa=await a.action('coordination.policy',{channelId:channel.id,peerId:b.me.id,capability:'build.validate',enabled:true,receiveRequests:false},a.testApproval);
 const pb=await b.action('coordination.policy',{channelId:remote.id,peerId:a.me.id,capability:'build.validate',enabled:true,receiveRequests:true},b.testApproval);
 const auth=async(core,policy,respond)=>core.action('agent.create',{name:respond?'Legion':'Mac',hours:0,channelIds:[policy.channelId],peerIds:[policy.peerId],taskPolicyIds:[policy.id],allowTaskRequest:!respond,allowTaskRespond:respond,allowTaskObserve:true},core.testApproval);
 const ga=await auth(a,pa,false),gb=await auth(b,pb,true);
 const api=(core,token,action,payload={})=>callApi({dataDir:core.directory,token,action,payload});
 const task=await api(a,ga.token,'create_task',{policyId:pa.id,title:'Validar SHA',commit:SHA,idempotencyKey:'end-to-end'});
 await a.coordination.tick();assert.equal(a.coordination.data.tasks[0].delivery,'delivered',JSON.stringify(a.coordination.data.tasks));const received=await api(b,gb.token,'list_tasks');assert.equal(received[0].id,task.id);assert.equal(received[0].remoteActor.deviceId,a.me.id);
 await api(b,gb.token,'update_task',{id:task.id,status:'completed',summary:'Validación declarada por procedimiento externo',commit:SHA});await b.coordination.tick();
 const result=await api(a,ga.token,'get_task',{id:task.id});assert.equal(result.status,'completed');assert.equal(result.commit,SHA);
 const events=await api(a,ga.token,'wait_for_events',{timeoutMs:0});assert.ok(events.events.some(e=>e.type==='task.updated'));
 await assert.rejects(api(b,gb.token,'create_task',{policyId:pb.id,title:'No',idempotencyKey:'deny'}),/permiso/);
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js');
 const client=new Client({name:'coordination-test',version:'1'});t.after(()=>client.close());await client.connect(new StdioClientTransport({command:process.execPath,args:[path.resolve('app/mcp.js'),'--data-dir',b.directory],env:{VIA_MCP_TOKEN:gb.token},stderr:'pipe'}));
 const denial=await client.callTool({name:'create_task',arguments:{policyId:pb.id,title:'No',idempotencyKey:'deny'}});assert.equal(denial.isError,true);assert.match(denial.content[0].text,/permiso/);
 const list=await client.callTool({name:'list_tasks',arguments:{}});assert.equal(JSON.parse(list.content[0].text)[0].id,task.id);
});

test('Core rejects coercible SHA/actor/task IDs and bounds each policy before global capacity',async t=>{
 const {c,grant,policy}=await unit(t);
 assert.throws(()=>c.create(grant,{policyId:policy.id,title:'Validar',commit:[SHA],idempotencyKey:'bad-sha'}),/SHA/);
 const request={kind:'request',id:'remote',actor:{id:'remote-agent',name:'Remoto'},wire:{ownerId:'owner',channelId:'channel'},capability:'build.validate',title:'Validar',commit:SHA};
 assert.throws(()=>c.receive({id:'peer'},{...request,id:['remote']}),/inválida/);
 assert.throws(()=>c.receive({id:'peer'},{...request,actor:{id:['remote-agent'],name:'Remoto'}}),/Identidad/);
 for(let i=0;i<64;i++)create(c,grant,policy,'quota-'+i);
 assert.throws(()=>create(c,grant,policy,'quota-over'),e=>e.status===429&&/intercambio/.test(e.message));
 const other=c.policy({channelId:'channel',peerId:'peer',capability:'build.report',enabled:true});grant.taskPolicyIds.push(other.id);
 assert.equal(create(c,grant,other,'other-policy').status,'requested');
});

test('Results reject foreign peers, changed commit and skipped revisions',async t=>{
 const {c,grant,policy}=await unit(t);const task=create(c,grant,policy);
 const result={kind:'result',id:task.id,actor:{id:'remote-agent',name:'Responsable'},wire:{ownerId:'owner',channelId:'channel'},capability:'build.validate',status:'completed',summary:'OK',commit:SHA,revision:1};
 assert.throws(()=>c.receive({id:'intruder'},result),/autorizó/);
 assert.throws(()=>c.receive({id:'peer'},{...result,commit:'b'.repeat(40)}),/inválido/);
 assert.throws(()=>c.receive({id:'peer'},{...result,revision:2}),/orden/);
 c.receive({id:'peer'},result);c.receive({id:'peer'},result);
 assert.equal(c.data.tasks[0].status,'completed');assert.equal(c.data.events.filter(e=>e.type==='task.updated').length,1);
 assert.throws(()=>c.receive({id:'peer'},{...result,summary:'Changed'}),/conflicto/);
});
test('Failed persistence does not announce or expose an uncommitted task',async t=>{
 const {core,c,grant,policy}=await unit(t);let emitted=0;core.emit=()=>emitted++;
 c.file=path.join(core.directory,'destination-is-a-directory');await fs.mkdir(c.file);
 assert.throws(()=>create(c,grant,policy));assert.equal(c.data.tasks.length,0);assert.equal(c.data.events.length,0);assert.equal(c.data.outbox.length,0);assert.equal(emitted,0);
});
