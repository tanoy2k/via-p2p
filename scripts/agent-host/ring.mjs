// Optional ring signing for local front ends (docs/agent-host.md, "Ring socket"). Another process of the same user,
// such as a calling front end of your own, can ask the running host, over a unix socket only this user can open (mode
// 600 in a mode 700 folder), to sign a call ring with the host's device key, so the call rings as the agent's @nick.
// The host never hands out a key.
//
// One line of JSON each way:
//   -> { op: 'call.ring.sign', network, callId, calleeNick, withVideo }
//   <- { ok: true, auth } | { ok: false, error }
// A host can add its own operations on the same socket (ops: { [op]: async (request) => result }); they get the same
// network check and a rate limit of their own, and answer { ok: true, ...result } or { ok: false, error: <the thrown
// error's code> }. Each connection runs at most one request.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { cleanNick } from '../../core/account-map.js';
import { privateDir } from './files.mjs';

export const MAX_RINGS_PER_MINUTE = 30;

const alive = (sock) => new Promise((resolve) => {
  const c = net.connect(sock);
  const done = (v) => { c.destroy(); resolve(v); };
  c.once('connect', () => done(true));
  c.once('error', () => done(false));
  c.setTimeout(1000, () => done(false));
});

// Host side. sign({ callId, calleeNick, withVideo }) -> auth (ViaCore.signRing). network: the host's network name; a
// request for another network is refused. Returns null when another live host already holds the socket.
export async function serveRing({ sign, network, sock, maxPerMinute = MAX_RINGS_PER_MINUTE, ops = {}, maxRequestBytes = 4096, opTimeoutMs = 20_000 }) {
  if (!sock) throw Error('The ring socket path (sock) is required.');
  privateDir(path.dirname(sock));
  if (fs.existsSync(sock)) {
    if (await alive(sock)) return null;
    fs.rmSync(sock, { force: true });   // left by a host that died
  }
  let window = { start: Date.now(), n: 0 }, opWindow = { start: Date.now(), n: 0 };
  const server = net.createServer((c) => {
    let buf = '', answered = false, taken = false;
    c.setEncoding('utf8');
    c.setTimeout(3000, () => c.destroy());
    c.on('error', () => {});
    const reply = (value) => { answered = true; c.end(`${JSON.stringify(value)}\n`); };
    c.on('data', (d) => {
      if (answered || taken) return;   // one request per connection, even while an operation runs
      buf += d;
      if (buf.length > maxRequestBytes) return c.destroy();
      const i = buf.indexOf('\n');
      if (i < 0) return;
      taken = true;
      let req;
      try { req = JSON.parse(buf.slice(0, i)); } catch { return reply({ ok: false, error: 'bad-request' }); }
      const extra = req?.op !== 'call.ring.sign' && typeof req?.op === 'string' && Object.hasOwn(ops, req.op) ? ops[req.op] : null;
      if (req?.op !== 'call.ring.sign' && !extra) return reply({ ok: false, error: 'unknown-op' });
      if (String(req.network ?? '') !== network) return reply({ ok: false, error: 'other-network' });
      if (extra) {
        // Operations have their own budget, so they can never use up the one for rings.
        if (Date.now() - opWindow.start > 60_000) opWindow = { start: Date.now(), n: 0 };
        if (++opWindow.n > maxPerMinute) return reply({ ok: false, error: 'rate' });
        c.setTimeout(opTimeoutMs);
        return void Promise.resolve().then(() => extra(req)).then(
          (r) => reply({ ...(r && typeof r === 'object' ? r : {}), ok: true }),
          (e) => reply({ ok: false, error: typeof e?.code === 'string' ? e.code : 'failed' }));
      }
      const callId = typeof req.callId === 'string' ? req.callId : '', calleeNick = cleanNick(req.calleeNick);
      if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(callId) || !calleeNick || typeof (req.withVideo ?? false) !== 'boolean') return reply({ ok: false, error: 'invalid' });
      if (Date.now() - window.start > 60_000) window = { start: Date.now(), n: 0 };
      if (++window.n > maxPerMinute) return reply({ ok: false, error: 'rate' });
      try { reply({ ok: true, auth: sign({ callId, calleeNick, withVideo: Boolean(req.withVideo) }) }); } catch { reply({ ok: false, error: 'sign-failed' }); }
    });
  });
  const umask = process.umask(0o077);
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(sock, resolve); }); }
  finally { process.umask(umask); }
  fs.chmodSync(sock, 0o600);
  return { sock, close: () => new Promise((resolve) => server.close(() => { try { fs.rmSync(sock, { force: true }); } catch {} resolve(); })) };
}

// Client side, any operation: the host's reply ({ ok, ... }), or null (no host, slow, unreadable).
export function askHost({ sock, request, timeoutMs = 1500 }) {
  return new Promise((resolve) => {
    if (!sock || !fs.existsSync(sock)) return resolve(null);
    const c = net.connect(sock);
    let buf = '', settled = false;
    const done = (v) => { if (settled) return; settled = true; clearTimeout(timer); c.destroy(); resolve(v); };
    const timer = setTimeout(() => done(null), timeoutMs);
    c.setEncoding('utf8');
    c.on('connect', () => c.write(`${JSON.stringify(request)}\n`));
    c.on('data', (d) => {
      buf += d;
      const i = buf.indexOf('\n');
      if (i < 0) return;
      try { const r = JSON.parse(buf.slice(0, i)); done(r && typeof r === 'object' ? r : null); } catch { done(null); }
    });
    c.on('error', () => done(null));
    c.on('close', () => done(null));
  });
}

// Client side: the host's auth, or null (no host, other network, slow, refused) so the caller can fall back.
export function askHostRing({ network, callId, calleeNick, withVideo = false, sock, timeoutMs = 1500 }) {
  return new Promise((resolve) => {
    if (!sock || !fs.existsSync(sock)) return resolve(null);
    const c = net.connect(sock);
    let buf = '', settled = false;
    const done = (v) => { if (settled) return; settled = true; clearTimeout(timer); c.destroy(); resolve(v); };
    const timer = setTimeout(() => done(null), timeoutMs);
    c.setEncoding('utf8');
    c.on('connect', () => c.write(`${JSON.stringify({ op: 'call.ring.sign', network, callId, calleeNick, withVideo: Boolean(withVideo) })}\n`));
    c.on('data', (d) => {
      buf += d;
      const i = buf.indexOf('\n');
      if (i < 0) return;
      try { const r = JSON.parse(buf.slice(0, i)); done(r?.ok && r.auth?.v === 1 && typeof r.auth.sig === 'string' ? r.auth : null); } catch { done(null); }
    });
    c.on('error', () => done(null));
    c.on('close', () => done(null));
  });
}
