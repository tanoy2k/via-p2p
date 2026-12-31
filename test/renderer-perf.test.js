import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('renderer/v2/v2.js', 'utf8');
const section = (a,b) => source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
test('eviction aborts downloads and a stale rejection cannot delete the replacement', async () => {
  const signals = [];
  const ctx = { AbortController, URL, Blob, appState:{ speculativePreload:true },
    fetch: (_, {signal}) => new Promise((_,reject) => {
      signals.push(signal);
      signal.addEventListener('abort',()=>reject(Error('cancel')));
    }) };
  vm.runInNewContext(section('const videoBlobCache', 'let hiddenCleanupTimer')+';this.cache=videoBlobCache',ctx);
  for(const url of ['a','b','c','d','a']) ctx.prefetchVideoUrl(url);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(signals.filter(s=>!s.aborted).length,3);
  assert.equal(ctx.cache.size,3);
  assert.equal(ctx.cache.has('a'),true);
  ctx.releaseVideoBlobCache();
  assert.ok(signals.every(s=>s.aborted));
});
test('video warmup enforces the byte limit even when no length was announced', async () => {
  let cancelled=false, chunks=0;
  const ctx = { AbortController, URL, Blob, appState:{speculativePreload:true},
    fetch: async ()=>new Response(new ReadableStream({
      pull(c){ if (++chunks > 12) return c.close(); c.enqueue(new Uint8Array(1024*1024)); },
      cancel(){ cancelled=true; }
    })) };
  vm.runInNewContext(section('const videoBlobCache', 'let hiddenCleanupTimer')+';this.cache=videoBlobCache',ctx);
  await ctx.prefetchVideoUrl('a');
  assert.equal(cancelled,true);
  assert.equal(ctx.cache.size,0);
});

test('bounded history keeps overlap, deep links and complete coverage', () => {
  const ctx = {};
  vm.runInNewContext(section('const HISTORY_LIMIT', 'function renderMessages'),ctx);
  for (const size of [0,1,119,120,121,2000]) {
    const list = Array.from({length:size},(_,i)=>({id:String(i)}));
    let p = ctx.historyPage(list);
    assert.equal(p.items.at(-1),list.at(-1));
    const seen = new Set(p.items);
    while (p.from) {
      const older = ctx.historyPage(list,p.from-60);
      assert.ok(older.items.includes(p.items[0]));
      assert.ok(older.items.length<=120);
      older.items.forEach(m=>seen.add(m));
      p=older;
    }
    assert.equal(seen.size,size);
    if(size) assert.ok(ctx.historyPage(list,undefined,'0').items.includes(list[0]));
  }
});

test('feed preview cache keeps recent reads when a new entry displaces the oldest',()=>{
  const api=fs.readFileSync('renderer/v2/modules/core-api.js','utf8');
  const ctx={URL,setTimeout:()=>1};
  vm.runInNewContext(api.slice(api.indexOf('const PREVIEW_CACHE_KEY'),api.indexOf('function captureOwnerToken')),ctx);
  const url=i=>'https://example.org/'+i;
  const add=i=>ctx.setCachedLinkPreview(url(i),{title:'Demo '+i, image:url(i)+'.png'});
  for(let i=0;i<36;i++)add(i);
  assert.ok(ctx.getCachedLinkPreview(url(0)));
  add(36);
  assert.equal(ctx.getCachedLinkPreview(url(1)),null);
  assert.ok(ctx.getCachedLinkPreview(url(0)));
  assert.ok(ctx.getCachedLinkPreview(url(36)));
});
