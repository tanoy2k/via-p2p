import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {run,safeDisplay,callApi} from '../app/cli.js';
import {createSecretStore} from '../core/secret-store.js';

test('CLI and MCP client use only integration bearer; no redirects or owner fallback',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'via-cli-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 await fs.writeFile(path.join(directory,'runtime.json'),JSON.stringify({port:1234,ownerToken:'DO_NOT_USE'}));
 await assert.rejects(callApi({dataDir:directory,token:null,action:'list_tasks'}),/credencial/);
 let calls=0;
 const result=await callApi({dataDir:directory,token:'fake-integration-credential',action:'list_tasks',fetchImpl:async(url,options)=>{calls++;assert.equal(url,'http://127.0.0.1:1234/api/mcp');assert.equal(options.redirect,'error');assert.equal(options.headers.authorization,'Bearer fake-integration-credential');return {ok:true,json:async()=>({items:[]})};}});
 assert.equal(calls,1);assert.deepEqual(result,{items:[]});
});
test('Machine JSON preserves values while terminal controls are escaped',()=>{
 const value={text:'before\u009b\u202eafter\x1b]0;bad\x07'};
 const serialized=safeDisplay(JSON.stringify(value));assert.deepEqual(JSON.parse(serialized),value);
 assert.ok(!/[\x1b\u009b\u202e]/.test(serialized));
 assert.match(safeDisplay('bad\x1b]0;title\x07'),/\\u001b/);
});
test('CLI help and configuration need no credential and never print environment secrets',async()=>{
 let output='';const store={get:async()=>{throw Error('Should not read a credential');}};
 const deps={env:{VIA_MCP_TOKEN:'fake-secret-never-print'},store,stdout:{write:s=>{output+=s;}}};
 assert.equal(await run(['--help'],deps),0);
 assert.equal(await run(['mcp-config','--json'],deps),0);
 assert.ok(!output.includes('fake-secret-never-print'));
 await assert.rejects(run(['tasks','list'],{...deps,env:{},store:{get:async()=>null}}),/No hay token/);
});
test('macOS store sends credential through stdin and verifies storage; never through argv',async()=>{
 const value='fake-test-token-0123456789';const calls=[];
 const store=createSecretStore({platform:'darwin',run:async(file,args,options)=>{calls.push({file,args,options});return {code:0,stdout:args[0]==='find-generic-password'?value+'\n':''};}});
 await store.set('default',value);
 assert.equal(calls[0].file,'/usr/bin/security');assert.ok(!calls[0].args.join(' ').includes(value));assert.ok(calls[0].options.input.includes(value));
 assert.equal(await store.get('default'),value);
});

test('via messages/message/media/post: same view as a channel member, no internals, safe downloads', async t => {
  const { messageView, isPublicHttps } = await import('../app/cli.js');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-cli-msg-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'runtime.json'), JSON.stringify({ port: 4321 }));
  const msgs = {
    c1: [{ id: 'm1', channelId: 'c1', at: 1, author: 'Ana', text: 'mirá este video', secretField: 'x', link: { url: 'https://youtu.be/abc', title: 'Charla', hasVideo: true, embedUrl: 'https://www.youtube.com/embed/abc', internal: 'no', videoSubtitles: [{ lang: 'es', src: 'https://cdn.example.com/s.vtt' }, { lang: 'en', src: 'http://127.0.0.1/s.vtt' }] } }],
    c2: [{ id: 'm2', channelId: 'c2', at: 2, text: 'captura', image: '/api/cache/thumb/ag_1.png', imageName: 'ui.png' }, { id: 'r', card: { type: 'roster' } }],
  };
  const calls = []; const fetched = []; const auth = []; let out = '';
  const fetchImpl = async (url, opts) => {
    if (url.endsWith('/api/mcp')) {
      const { action, payload } = JSON.parse(opts.body); calls.push({ action, payload });
      const body = action === 'list_channels' ? [{ id: 'c1' }, { id: 'c2' }] : action === 'list_messages' ? msgs[payload.channelId] : { id: 'new1' };
      return { ok: true, json: async () => body };
    }
    fetched.push(url); auth.push(opts?.headers?.authorization || '');
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode('WEBVTT').buffer };
  };
  const deps = { env: { VIA_MCP_TOKEN: 'fake-integration-credential' }, store: { get: async () => null }, stdout: { write: s => { out += s; } }, fetch: fetchImpl };
  const args = (...a) => [...a, '--data-dir', directory];

  out = ''; assert.equal(await run(args('message', 'm1', '--json'), deps), 0);
  const v = JSON.parse(out);
  assert.equal(v.text, 'mirá este video'); assert.equal(v.link.title, 'Charla');
  assert.equal(v.secretField, undefined); assert.equal(v.link.internal, undefined);

  const dir = path.join(directory, 'out');
  out = ''; assert.equal(await run(args('media', 'm1', '--out', dir, '--json'), deps), 0);
  const media = JSON.parse(out);
  assert.equal(media.video, 'https://www.youtube.com/embed/abc');
  assert.deepEqual(fetched, ['https://cdn.example.com/s.vtt']); // the loopback subtitle is never fetched
  assert.deepEqual(auth, ['']); // a public URL never sees the token
  assert.equal(media.saved.length, 1);

  fetched.length = 0; auth.length = 0; out = '';
  await run(args('media', 'm2', '--out', dir, '--json'), deps);
  assert.deepEqual(fetched, ['http://127.0.0.1:4321/api/cache/thumb/ag_1.png']);
  assert.deepEqual(auth, ['Bearer fake-integration-credential']); // Vía's own routes get it like /api/mcp

  msgs.c1.push({ id: 'm3', channelId: 'c1', text: 'clip', link: { url: 'https://x.com/a/status/1', hasVideo: true, videoUrl: 'https://video.twimg.com/v.mp4' } });
  fetched.length = 0; auth.length = 0; out = '';
  await run(args('media', 'm3', '--out', dir, '--video', '--json'), deps);
  assert.deepEqual(fetched, ['http://127.0.0.1:4321/api/link-video?url=https%3A%2F%2Fvideo.twimg.com%2Fv.mp4']);
  assert.deepEqual(auth, ['Bearer fake-integration-credential']);
  fetched.length = 0; out = '';
  await run(args('media', 'm3', '--out', dir, '--json'), deps);
  assert.deepEqual(fetched, []); // no --video, no download

  await assert.rejects(run(args('messages'), deps), /varios canales/);
  out = ''; await run(args('messages', '--channel', 'c2'), deps);
  assert.match(out, /m2 .*🖼️ captura/); assert.doesNotMatch(out, /roster/);

  await run(args('post', 'hola', 'equipo', '--channel', 'c1', '--room', 'dev'), deps);
  assert.deepEqual(calls.at(-1), { action: 'send_message', payload: { channelId: 'c1', text: 'hola equipo', room: 'dev' } });

  await assert.rejects(run(args('message', 'nope'), deps), /No encuentro/);
  assert.equal(isPublicHttps('https://10.0.0.1/x'), false);
  assert.equal(isPublicHttps('https://example.com/x'), true);
  assert.equal(messageView({ id: 'x', persona: { name: 'Dev' }, text: 't' }).author, 'Dev');
});
