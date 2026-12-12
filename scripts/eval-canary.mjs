#!/usr/bin/env node
// npm run eval:canary — automated checks on the test network (docs/test-network.md).
// Starts three Node cores stamped 'canary' (they can only use Vía's staging relay), runs the scenarios below and
// writes a JSON report. Accounts are kept between runs in VIA_EVAL_DIR (default ~/.cache/via-eval-canary) because
// the staging relay limits new accounts per day. Second factor: each test account has a REAL random authenticator;
// the runner keeps its seed next to the profile and computes codes like a phone would. No bypass in the app.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';
import { execFileSync } from 'node:child_process';
import { ViaCore } from '../core/service.js';
import { DEFAULT_RELAY_ENDPOINT, STAGING_RELAY } from '../core/remote.js';
import { PairingEmail } from '../core/pairing-email.js';

const DIR = process.env.VIA_EVAL_DIR || path.join(os.homedir(), '.cache', 'via-eval-canary');
const REPORT = process.env.VIA_EVAL_REPORT || path.join(DIR, 'reports', `eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const ONLY = (process.env.VIA_EVAL_ONLY || '').split(',').filter(Boolean);
const RUNS = Math.max(1, Math.min(20, Number(process.env.VIA_EVAL_RUNS) || 1));
// Time budget per scenario (ms): slower than this counts as a failure, so regressions in speed show up.
const BUDGET = { 'pantalla': 45000, 'conexión': 20000, 'cuentas': 15000, 'contactos': 15000, 'mensajes': 20000, 'grupos': 60000, 'segundo factor': 45000, 'código por mail': 15000, 'espejo': 150000 };
const budgetOf = name => BUDGET[name.split(':')[0]] ?? 30000;
const gitSha = (() => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[eval]', ...a);
async function until(fn, ms = 60000, every = 400) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(every); }
  throw Error(`no pasó en ${Math.round(ms / 1000)} s`);
}
const plain = { protect: text => Buffer.from(text), unprotect: data => data.toString() };
const code = seed => new OTPAuth.TOTP({ algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(seed) }).generate();

fs.mkdirSync(path.join(DIR, 'reports'), { recursive: true, mode: 0o700 });
const metaFile = path.join(DIR, 'accounts.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : { tag: crypto.randomBytes(3).toString('hex'), totp: {} };
const saveMeta = () => fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1), { mode: 0o600 });
saveMeta();

// Email codes: the app generates and checks them as always; the runner receives the email instead of sending it.
const mailbox = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url) === 'https://api.resend.com/emails') { mailbox.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); }
  return realFetch(url, init);
};
async function startCore(name) {
  const core = await new ViaCore({ directory: path.join(DIR, name), ...plain, discovery: false, peerPort: 0, network: 'canary' }).start();
  core.evalName = name;
  core.nick = `${name}${meta.tag}`;
  core.chat.profile({ person: name[0].toUpperCase() + name.slice(1), handle: core.nick, device: `eval ${name}` });
  await core.remoteChat.useDefault();
  core.pairingEmail = new PairingEmail({ VIA_PAIRING_EMAIL: `${name}@eval.invalid`, VIA_PAIRING_FROM: 'via@eval.invalid', VIA_PAIRING_RESEND_KEY: 'eval' });
  return core;
}

let results = [];
let lastDm = null, lastGroup = null;
// A fresh authenticator window: a code can be used once.
async function freshCode(c, seed) {
  const step = Math.floor(Date.now() / 30000);
  if ((c.identity.private.lastTotpStep ?? -1) >= step || c.usedStep === step) await sleep(30000 - (Date.now() % 30000) + 500);
  c.usedStep = Math.floor(Date.now() / 30000);
  return code(seed);
}
// Screen evals: the real v2 screen in headless Chrome against a test core (CDP). Skipped when Chrome is missing.
function findChrome() {
  for (const c of [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (c && fs.existsSync(c)) return c;
  }
  return '';
}
async function withChrome(bin, url, fn) {
  const { spawn } = await import('node:child_process');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'via-eval-chrome-'));
  const port = 9600 + Math.floor(Math.random() * 300);
  const ch = spawn(bin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--window-size=1200,900', 'about:blank'], { stdio: 'ignore' });
  try {
    const tabs = await until(async () => { try { const t = await (await realFetch(`http://127.0.0.1:${port}/json`)).json(); return t.find(x => x.type === 'page') ? t : null; } catch { return null; } }, 20000, 300);
    const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); pend.delete(m.id); };
    const call = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const m = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return m.result?.result?.value; };
    await call('Page.enable');
    await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__evalErrors = []; addEventListener("error", e => __evalErrors.push(String(e.message)));' });
    await call('Page.navigate', { url });
    try { return await fn(ev); } finally { ws.close(); }
  } finally { ch.kill(); await sleep(300); fs.rmSync(prof, { recursive: true, force: true }); }
}
// A test identity that another process also holds (a script or an earlier run left open on the same folder) makes the
// relay hand the connection back and forth, and each process pulls part of the other's mailbox: groups and the mirror
// then just time out. The relay client counts those replacements (remoteChat.replaced); the scenarios name them.
const replacements = () => cores.reduce((n, c) => n + (c.remoteChat.replaced?.count || 0), 0);
function identityClash() {
  const hit = cores.filter(c => c.remoteChat.replaced?.count);
  if (!hit.length) return '';
  return `otro proceso usa la identidad de ${hit.map(c => `${c.evalName} (@${c.nick}: el servidor le quitó la conexión ${c.remoteChat.replaced.count} veces)`).join(', ')}; cerralo y volvé a correr`;
}
const failure = (e) => {
  const msg = String(e?.message || e), clash = identityClash();
  return clash && !msg.startsWith(clash) ? `${clash} · ${msg}` : msg;
};
// One retry: a scenario that passes only the second time is reported as flaky (it still counts as passed).
async function scenario(name, fn) {
  if (ONLY.length && !ONLY.some(o => name.startsWith(o))) return;
  let first;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t = Date.now(), replacedBefore = replacements();
    try {
      const detail = await fn();
      if (replacements() > replacedBefore) throw Error(identityClash());
      const ms = Date.now() - t, budget = budgetOf(name);
      if (ms > budget) throw Error(`tardó ${ms} ms (máximo ${budget})`);
      results.push({ name, ok: true, ms, ...(attempt > 1 ? { flaky: true, firstError: first } : {}), ...(detail ? { detail } : {}) });
      log(attempt > 1 ? 'ok* ' : 'ok  ', name, `${ms} ms${attempt > 1 ? ' (al segundo intento)' : ''}`);
      return;
    } catch (e) {
      first ??= failure(e);
      if (attempt === 2) { results.push({ name, ok: false, ms: Date.now() - t, error: first, ...(failure(e) !== first ? { retryError: failure(e) } : {}) }); log('FAIL', name, first); }
    }
  }
}

const started = Date.now();
const cores = [];
let ticker;
try {
  for (const n of ['ana', 'beto', 'carla']) cores.push(await startCore(n));
  const [ana, beto, carla] = cores;
  ticker = setInterval(() => { for (const c of cores) { c.remoteChat.tick(); c.chat.tick(); } }, 300);

  for (let run = 1; run <= RUNS; run++) {
    if (RUNS > 1) log(`corrida ${run} de ${RUNS}`);
    await scenario('red: el perfil es de pruebas y rechaza el servidor real', async () => {
      for (const c of cores) if (c.network !== 'canary' || c.identity.private.network !== 'canary') throw Error(`${c.nick} no está marcado como pruebas`);
      let refused = false;
      try { await ana.remoteChat.configure({ endpoint: DEFAULT_RELAY_ENDPOINT, accessKey: 'a'.repeat(43) }); } catch (e) { refused = e.code === 'NETWORK_MISMATCH'; }
      if (!refused) throw Error('aceptó el servidor real');
    });
    await scenario('conexión: los tres se conectan al servidor de pruebas', async () => {
      await until(() => cores.every(c => c.remoteChat.status === 'online'), 45000);
    });
    await scenario('cuentas: publican su apodo en el directorio', async () => {
      for (const c of cores) { await c.accountMap(c.nick); await c.publishDirectory(true); }
    });
    await scenario('contactos: se agregan por apodo', async () => {
      await ana.action('person.add', { nick: beto.nick });
      await beto.action('person.add', { nick: ana.nick });
      await beto.action('person.add', { nick: carla.nick });
      await carla.action('person.add', { nick: beto.nick });
    });
    // Calls carry the caller's signed @nick (docs/identity.md "Who is calling"): carla's ring verifies for ana only,
    // and "Agendar" (person.add) makes carla a real contact of ana.
    await scenario('llamadas: timbre firmado se verifica y Agendar crea el contacto', async () => {
      // Profiles are kept between runs: start each run with carla not yet in ana's contacts, so Agendar has to add her.
      ana.state.peers = ana.state.peers.filter(p => ana.chat.isOwn(p) || ana.chat.nickOf(p) !== carla.nick);
      if (ana.chat.devicesOf(`@${carla.nick}`).length) throw Error('carla sigue en los contactos de ana');
      const callId = `call_eval_${Date.now()}`;
      const auth = await carla.action('call.ring.sign', { callId, calleeNick: ana.nick, withVideo: false });
      if (auth?.nick !== carla.nick || !auth.sig) throw Error('carla no firmó el timbre');
      const seen = await ana.action('call.ring.verify', { auth, callId, withVideo: false });
      if (!seen.verified || seen.nick !== carla.nick || seen.peerId) throw Error(`ana no verificó el timbre de carla: ${JSON.stringify(seen)}`);
      await ana.action('person.add', { nick: seen.nick });
      if (!ana.chat.devicesOf(`@${carla.nick}`).length) throw Error('Agendar no creó el contacto');
      const known = await ana.action('call.ring.verify', { auth, callId, withVideo: false });
      if (known.peerId !== `@${carla.nick}`) throw Error('el contacto agendado no se reconoce en el timbre');
      const reaimed = await beto.action('call.ring.verify', { auth, callId, withVideo: false });
      if (reaimed.verified) throw Error('el timbre para ana se verificó en beto');
      const bare = await ana.action('call.ring.verify', { callId, withVideo: false });
      if (bare.verified) throw Error('un timbre sin firma se verificó');
      return { devices: ana.chat.devicesOf(`@${carla.nick}`).length };
    });
    await scenario('mensajes: ana le escribe a beto y llega', async () => {
      const text = `hola beto ${crypto.randomBytes(3).toString('hex')}`;
      await ana.action('chat.send', { peerId: `@${beto.nick}`, text });
      await until(() => beto.state.messages.some(m => m.text === text), 45000);
      lastDm = { text, from: ana.nick };
    });
    await scenario('pantalla: beto abre el chat en Chrome y ve el mensaje', async () => {
      if (!lastDm) throw Error('el escenario de mensajes no corrió');
      const chrome = findChrome();
      if (!chrome) return { skipped: 'no hay Chrome en este equipo' };
      return withChrome(chrome, `${beto.origin}/v2/#session=${beto.ownerToken}`, async (ev) => {
        await until(async () => (await ev(`typeof appState !== 'undefined' && document.querySelectorAll('[data-v2-select-peer]').length > 0`)) === true, 30000, 500);
        await ev(`document.querySelectorAll('dialog[open]').forEach(d => d.close()); 1`);
        const opened = await ev(`(() => { const el = [...document.querySelectorAll('[data-v2-select-peer]')].find(e => e.dataset.v2SelectPeer === '@${ana.nick}' || e.innerText.includes('${ana.nick}')); if (!el) return false; el.click(); return true; })()`);
        if (!opened) throw Error('el chat con ana no aparece en la lista');
        await until(async () => (await ev(`document.body.innerText.includes(${JSON.stringify(lastDm.text)})`)) === true, 15000, 500);
        const errors = await ev(`(window.__evalErrors || []).length`);
        return { pageErrors: errors };
      });
    });
    await scenario('grupos: crear, aceptar y conversar', async () => {
      const made = await beto.action('group.create', { name: `Eval ${new Date().toISOString().slice(0, 16)}`, members: [ana.nick, carla.nick] });
      const gid = made.groupId;
      for (const c of [ana, carla]) {
        await until(() => c.groups.find(gid)?.status === 'invited', 60000);
        await until(async () => { try { await c.action('group.accept', { id: gid }); return true; } catch { return false; } }, 60000, 1500);
      }
      await until(() => beto.groups.find(gid)?.head.members.every(m => m.status === 'joined'), 60000);
      const text = `hola grupo ${crypto.randomBytes(3).toString('hex')}`;
      await beto.action('group.send', { id: gid, text });
      await until(() => [ana, carla].every(c => c.state.messages.some(m => m.groupId === gid && m.text === text)), 60000);
      const reply = `respuesta ${crypto.randomBytes(3).toString('hex')}`;
      await until(async () => { try { await ana.action('group.send', { id: gid, text: reply }); return true; } catch { return false; } }, 45000, 2000);
      await until(() => [beto, carla].every(c => c.state.messages.some(m => m.groupId === gid && m.text === reply)), 60000);
      lastGroup = gid;
      return { group: gid };
    });
    await scenario('segundo factor: autenticador real y acción sensible', async () => {
      const c = ana;
      let approval;
      if (!c.identity.private.totp) {
        const { secret } = await c.action('security.setup', {});
        meta.totp[c.evalName] = secret; saveMeta();
        approval = (await c.action('security.confirm', { code: code(secret) })).approval;
      } else {
        const seed = meta.totp[c.evalName];
        if (!seed) throw Error('la cuenta tiene autenticador pero el runner no guardó su clave');
        // A code can be used once: wait for the next window if this one was spent.
        const step = Math.floor(Date.now() / 30000);
        if (c.identity.private.lastTotpStep >= step) await sleep(30000 - (Date.now() % 30000) + 500);
        approval = (await c.action('security.unlock', { code: code(seed) })).approval;
      }
      if (!approval) throw Error('no se emitió la aprobación');
      let blocked = false;
      try { await c.action('security.trust-window', { minutes: 5 }, 'sin-aprobacion'); } catch (e) { blocked = e.status === 403; }
      if (!blocked) throw Error('la acción sensible pasó sin aprobación');
      await c.action('security.trust-window', { minutes: 5 }, approval);
    });

    await scenario('segundo factor: un código ya usado se rechaza', async () => {
      const c = ana, seed = meta.totp[c.evalName];
      if (!seed) throw Error('falta el autenticador de la cuenta');
      const step = Math.floor(Date.now() / 30000);
      if (c.identity.private.lastTotpStep >= step) await sleep(30000 - (Date.now() % 30000) + 500);
      const used = code(seed);
      await c.action('security.unlock', { code: used });
      let refused = false;
      try { await c.action('security.unlock', { code: used }); } catch { refused = true; }
      if (!refused) throw Error('aceptó el mismo código dos veces');
    });
    await scenario('código por mail: pedirlo, rechazar uno equivocado y confirmar', async () => {
      const c = carla, before = mailbox.length;
      const sent = await c.action('pair.email.send', { operation: 'pair.invite', payload: { host: c.addresses[0] } });
      const mail = mailbox[before];
      const got = /\b(\d{6})\b/.exec(mail?.text || '')?.[1];
      if (!got || !mail.to?.[0]?.startsWith('carla@')) throw Error('no llegó el correo con el código');
      const wrong = String((Number(got) + 1) % 1000000).padStart(6, '0');
      let refused = false;
      try { await c.action('pair.email.confirm', { id: sent.id, code: wrong }); } catch { refused = true; }
      if (!refused) throw Error('aceptó un código equivocado');
      const r = await c.action('pair.email.confirm', { id: sent.id, code: got });
      if (!String(r?.url || '').startsWith('via://pair?')) throw Error('no se generó el QR');
    });
    // Mirror (docs/sync.md §4): a second device joins ana's account with "Ya tengo cuenta" (phrase + authenticator)
    // and gets everything ana has: messages, contacts, groups and channels. Nothing is copied by hand.
    let ana2 = cores.find(c => c.evalName === 'ana2');
    await scenario('espejo: un segundo equipo se suma a la cuenta de ana', async () => {
      const seed = meta.totp.ana;
      if (!seed) throw Error('falta el autenticador de ana (corre antes «segundo factor»)');
      if (!ana.accountSummary()?.protected) {
        meta.phrase ||= crypto.randomBytes(12).toString('base64url'); saveMeta();
        const { approval } = await ana.action('security.unlock', { code: await freshCode(ana, seed) });
        await ana.action('account.protect', { phrase: meta.phrase }, approval);
      }
      if (!ana2) {
        ana2 = await new ViaCore({ directory: path.join(DIR, 'ana2'), ...plain, discovery: false, peerPort: 0, network: 'canary' }).start();
        ana2.evalName = 'ana2'; ana2.nick = ana.nick; cores.push(ana2);
        ana2.chat.profile({ person: 'Ana', device: 'eval ana 2' });
        await ana2.remoteChat.useDefault();
        await until(() => ana2.remoteChat.status === 'online', 45000);
      }
      if (!ana2.identity.private.account) await ana2.action('account.recover', { nick: ana.nick, phrase: meta.phrase, code: await freshCode(ana2, seed) });
      const isOwnOf = (a, b) => a.chat.isOwn({ publicKey: b.me.publicKey });
      await until(async () => { await ana.syncAccountDevices(); await ana2.syncAccountDevices(); return isOwnOf(ana, ana2) && isOwnOf(ana2, ana); }, 60000, 2000);
    });
    await scenario('espejo: mensajes y contactos llegan al segundo equipo', async () => {
      if (!lastDm) throw Error('el escenario de mensajes no corrió');
      await until(() => ana2.state.messages.some(m => m.text === lastDm.text), 120000, 1000);
      await until(() => ana2.state.peers.some(p => !ana2.chat.isOwn(p) && ana2.chat.nickOf(p) === beto.nick), 60000, 1000);
    });
    await scenario('espejo: los grupos llegan al segundo equipo', async () => {
      if (!lastGroup) throw Error('el escenario de grupos no corrió');
      await until(() => ana2.groups.find(lastGroup)?.status === 'joined', 120000, 1000);
      const text = `desde el otro equipo ${crypto.randomBytes(3).toString('hex')}`;
      await until(async () => { try { await ana2.action('group.send', { id: lastGroup, text }); return true; } catch { return false; } }, 45000, 2000);
      await until(() => beto.state.messages.some(m => m.groupId === lastGroup && m.text === text), 60000);
    });
    await scenario('espejo: los canales (crews) llegan al segundo equipo', async () => {
      const name = `Crew eval ${crypto.randomBytes(2).toString('hex')}`;
      const ch = await ana.action('channel.create', { name, description: 'canal de prueba del espejo' });
      await ana.channels.update({ id: ch.id, rooms: [{ id: 'general', name: 'General' }, { id: 'ideas', name: 'Ideas' }] });
      const stub = await until(() => ana2.state.channels.find(c => c.remote && c.name === name && (c.rooms || []).length === 2), 120000, 1000);
      const text = `nota desde el otro equipo ${crypto.randomBytes(3).toString('hex')}`;
      await until(async () => { try { await ana2.action('message.send', { channelId: stub.id, text }); return true; } catch { return false; } }, 45000, 2000);
      await until(() => ana.state.messages.some(m => m.channelId === ch.id && m.text === text), 60000);
      // A device that is not ana's must not see it.
      if (beto.state.channels.some(c => c.name === name)) throw Error('beto ve el canal de ana');
    });
    await scenario('red: un equipo real y uno de pruebas no se vinculan', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'via-eval-real-'));
      const real = await new ViaCore({ directory: dir, ...plain, discovery: false, peerPort: 0 }).start();
      try {
        for (const [from, to] of [[real, beto], [beto, real]]) {
          let refused = false;
          try { await from.action('pair.start', { host: '127.0.0.1', port: to.peerPort }); } catch (e) { refused = e.status === 403; }
          if (!refused) throw Error(`${from === real ? 'el real' : 'el de pruebas'} pudo pedir la vinculación`);
        }
      } finally { await real.stop().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
    });
  }
} finally {
  clearInterval(ticker);
  for (const c of cores) await c.stop().catch(() => {});
}
const relayVersion = await realFetch(`${STAGING_RELAY}/health`).then(r => r.json()).then(h => h.version).catch(() => null);
const report = { network: 'canary', commit: gitSha, relayVersion, runs: RUNS, started: new Date(started).toISOString(), ms: Date.now() - started,
  accounts: cores.map(c => c.nick), passed: results.filter(r => r.ok).length, flaky: results.filter(r => r.flaky).length, failed: results.filter(r => !r.ok).length, results };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1), { mode: 0o600 });
// One line per run, to follow trends (pass rate, flakiness, time per scenario) across commits.
fs.appendFileSync(path.join(DIR, 'history.jsonl'), JSON.stringify({ at: report.started, commit: gitSha, relayVersion, runs: RUNS, passed: report.passed, flaky: report.flaky, failed: report.failed,
  scenarios: Object.fromEntries(results.map(r => [r.name, { ok: r.ok, ms: r.ms, ...(r.flaky ? { flaky: true } : {}) }])) }) + '\n', { mode: 0o600 });
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Evals red de pruebas (${gitSha})\n\n| Escenario | Resultado | ms |\n|---|---|---|\n${results.map(r => `| ${r.name} | ${r.ok ? (r.flaky ? 'ok (inestable)' : 'ok') : 'FALLA: ' + r.error} | ${r.ms} |`).join('\n')}\n`);
log(`${report.passed} ok (${report.flaky} inestables), ${report.failed} con fallas · informe: ${REPORT}`);
process.exit(report.failed ? 1 : 0);
