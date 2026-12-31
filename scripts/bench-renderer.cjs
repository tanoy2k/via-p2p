// Run with npm run bench. Only the local demo renderer, no real profile, relay or devices.
const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '../renderer/v2');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'via-perf-'));
app.setPath('userData', profile);
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost');
  const name = url.pathname === '/v2/' ? 'index.html' : url.pathname.slice(4);
  const file = path.resolve(root, name);
  if (!url.pathname.startsWith('/v2/') || !file.startsWith(root + path.sep) || !fs.statSync(file,{throwIfNoEntry:false})?.isFile()) {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type', ({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

async function scenario(count) {
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const peer = { id:'fixture', name:'Equipo QA', kind:'person', online:true };
  const list = Array.from({length:count}, (_,i) => ({
    id:'m'+i, dir:i%3?'in':'out', time:'12:00', text:'Mensaje '+i+' '+ 'con texto variable '.repeat(i%8),
  }));
  Object.assign(appState,{tab:'messages',peers:[peer],activePeerId:peer.id,messages:{fixture:list},speculativePreload:false});
  const begin = performance.now();
  renderMessages();
  const stream = document.querySelector('#v2-stream');
  const distance = stream.scrollHeight-stream.clientHeight;
  const renderMs = performance.now()-begin;
  if (distance < 800 || !stream.querySelector('[data-v2-msg-id="m'+(count-1)+'"]')) throw Error('Missing history');
  await pause(300);
  stream.dispatchEvent(new WheelEvent('wheel'));
  const times = [];
  do {
    const t = await frame();
    times.push(t);
    stream.scrollTop = distance - Math.min(2400,distance-400) * Math.min(1,(t-times[0])/1200);
  } while (times.at(-1)-times[0] < 1200);
  if (!stream.isConnected || document.hidden || times.length < 3) throw Error('Keep benchmark visible');
  const delta = times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
  const start = performance.now();
  for(let i=0;i<30;i++) captureFeedScrollAnchor(peer.id);
  const anchorMs = (performance.now()-start)/30;
  return {renderMs,anchorMs,rows:stream.querySelectorAll('[data-v2-msg-id]').length,
    frameP95:delta[Math.ceil(delta.length*.95)-1],rafHz:1000*delta.length/(times.at(-1)-times[0]),
    slowFrames:delta.filter(n=>n>25).length,paintMs:performance.getEntriesByName('first-contentful-paint')[0].startTime};
}

async function exercise() {
  appState.chatSearchQuery = 'Mensaje 0 ';
  renderMessages();
  if(!document.querySelector('[data-v2-msg-id="m0"]')) throw Error('Old message not searchable');
  appState.chatSearchQuery = '';
  renderMessages();
  const stream = document.querySelector('#v2-stream');
  const older = stream.querySelector('[data-history-edge="older"]');
  if (!older) throw Error('Missing pagination');
  if (older) {
    stream.scrollTop = 0;
    const first = stream.querySelector('[data-v2-msg-id]');
    const top = first.getBoundingClientRect().top;
    document.querySelector('#v2-compose-input').value='borrador';
    older.click();
    if(document.querySelector('#v2-compose-input').value!=='borrador') throw Error('Lost draft');
    const same = document.querySelector('[data-v2-msg-id="'+first.dataset.v2MsgId+'"]');
    if(!same || Math.abs(same.getBoundingClientRect().top-top)>2 || same === document.querySelector('[data-v2-msg-id]')) throw Error('History jumped');
  }
  if (older) {
    const middle = document.querySelector('#v2-stream');
    middle.scrollTop = middle.scrollHeight;
    middle.querySelector('[data-history-edge="newer"]').click();
    if(document.querySelector('[data-history-edge="latest"]')) throw Error('Did not return to newest page');
    renderMessages({focusId:'m0'});
    if(!document.querySelector('[data-v2-msg-id="m0"]')) throw Error('Missing pinned target');
    document.querySelector('[data-history-edge="latest"]').click();
    if(!document.querySelector('[data-v2-msg-id="m'+(appState.messages.fixture.length-1)+'"]')) throw Error('Missing latest');
  }
  const original = window.fetch;
  let requested = 0, aborted = 0;
  try {
    window.fetch = (_,opts) => new Promise((resolve,reject) => {
      requested++;
      opts?.signal?.addEventListener('abort',()=>{aborted++;reject(new Error('cancelled'));});
    });
    appState.speculativePreload = true;
    for(let i=0;i<12;i++) prefetchVideoUrl('/fixture/'+i);
    const inflight = requested-aborted;
    releaseVideoBlobCache();
    return {inflight,afterRelease:requested-aborted};
  } finally { window.fetch=original; }
}

async function main(){
  await app.whenReady();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  session.defaultSession.webRequest.onBeforeRequest((req,cb)=>cb({cancel: !req.url.startsWith(origin+'/') && !req.url.startsWith('data:')}));
  const runs = Number(process.env.VIA_RUNS || 3), count = Number(process.env.VIA_ROWS || 2000);
  if(!Number.isInteger(runs)||runs<1||runs>100||!Number.isInteger(count)||count<200||count>50000) throw Error('Invalid sample size');
  const samples=[];
  for(let i=0;i<runs;i++){
    const win=new BrowserWindow({width:1200,height:800,webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true,nodeIntegration:false}});
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    await win.loadURL(origin+'/v2/?demo=1');
    const evaluate=fn=>win.webContents.executeJavaScript('('+fn.toString()+')('+count+')');
    console.error('Sample',i+1, 'visible',win.isVisible());
    const sample=await evaluate(scenario);
    const metrics=app.getAppMetrics();
    sample.rssMiB=metrics.reduce((sum,m)=>sum+m.memory.workingSetSize,0)/1024;
    Object.assign(sample,await evaluate(exercise));
    samples.push(sample);
    win.destroy();
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  const median={};
  for(const key of Object.keys(samples[0])){
    const a=samples.map(s=>s[key]).sort((a,b)=>a-b);
    median[key]=Number(((a[Math.floor((runs-1)/2)]+a[Math.floor(runs/2)])/2).toFixed(3));
  }
  const report={version:require('../package.json').version,electron:process.versions.electron,platform:process.platform,arch:process.arch,count,median,samples};
  console.log(JSON.stringify(report,null,2));
  if(process.env.VIA_REPORT) fs.writeFileSync(process.env.VIA_REPORT,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  if(samples.some(s=>s.rows>120||s.inflight>3||s.afterRelease!==0)) throw Error('History or video budget exceeded');
  if(process.env.VIA_BASELINE){
    const prior=JSON.parse(fs.readFileSync(process.env.VIA_BASELINE,'utf8'));
    for(const key of ['platform','arch','count','electron']){
      if(report[key]!==prior[key]) throw Error('Incompatible baseline: '+key);
    }
    const budgets={renderMs:1.30,anchorMs:1.75,rssMiB:1.20};
    for(const [metric,factor] of Object.entries(budgets)){
      const value=prior.median[metric];
      if(!Number.isFinite(value)||median[metric]>value*factor) throw Error('Review regression in '+metric);
    }
  }
}
app.on('window-all-closed',()=>{});
function finish(code) {
  clearTimeout(timeout);
  for(const win of BrowserWindow.getAllWindows()) win.destroy();
  server.close();
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  app.exit(code);
}
const timeout=setTimeout(()=>{console.error('Benchmark timed out');finish(2)}, Math.max(60,Number(process.env.VIA_RUNS||3)*10)*1000);
main().then(()=>finish(0),err=>{console.error(err);finish(1)});
