// Easy device linking: Node core/account-link.js <-> Android AccountLinkWire.java, on the shared vectors and on fresh
// random cases (offer/join URLs the desktop builds, signatures both ways, PIN proofs).
import { spawn } from 'node:child_process'; import readline from 'node:readline'; import fs from 'node:fs'; import crypto from 'node:crypto';
import { requestTranscript, offerProof, pinProof, acceptMessage, joinAcceptMessage, cleanDeviceName, keyFingerprint } from '../../core/account-link.js';
import { addressOf } from '../../core/remote-crypto.js';
import { spkiB64 } from '../../core/account-map.js';
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.LinkHarness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const J = (q) => new Promise((res) => { waiting.push(res); java.stdin.write(JSON.stringify(q) + '\n'); });
const ok = (name, cond) => console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`);
const vec = JSON.parse(fs.readFileSync(new URL('../account-link.vectors.json', import.meta.url)));
const w = (await J({ cmd: 'wire', ...vec })).v;
for (const k of ['transcript', 'offerProof', 'pinProof', 'acceptMessage', 'joinAcceptMessage']) ok(`vector ${k}`, w?.[k] === vec[k]);
for (let i = 0; i < 5; i++) {
  const kp = crypto.generateKeyPairSync('ed25519'); const pem = kp.publicKey.export({ type: 'spki', format: 'pem' });
  const request = { id: crypto.randomBytes(12).toString('base64url'), acct: crypto.randomBytes(32).toString('hex'), targetAddr: crypto.randomBytes(32).toString('hex'), devicePub: pem, sid: crypto.randomBytes(16).toString('base64url'), exp: Date.now() + i, net: i % 2 ? 'canary' : 'production' };
  const pin = String(crypto.randomInt(0, 1e6)).padStart(6, '0'); const signed = { map: { v: 1, nick: 'ana', version: i + 1, devices: [{ id: 'x', name: 'Mac ñ' }] }, sig: 'q' };
  const r = (await J({ cmd: 'wire', request, pin, signed, requesterAddr: addressOf(pem), n: 'n'.repeat(16) })).v; const t = requestTranscript(request);
  ok(`random ${i} transcript`, r.transcript === t);
  ok(`random ${i} proofs`, r.offerProof === offerProof(request.sid, t) && r.pinProof === pinProof(request.sid, pin, t));
  ok(`random ${i} accept`, r.acceptMessage === acceptMessage({ id: request.id, requesterAddr: addressOf(pem), signed }) && r.joinAcceptMessage === joinAcceptMessage({ n: 'n'.repeat(16), joinerAddr: addressOf(pem), signed }));
  // Java checks a Node signature over the transcript (the phone verifies the computer's link.accept the same way).
  const sig = crypto.sign(null, Buffer.from(t), kp.privateKey).toString('base64url');
  ok(`random ${i} node sig verified in java`, (await J({ cmd: 'verify', key: pem, sig, msg: t })).v === true);
  ok(`random ${i} tampered sig refused in java`, (await J({ cmd: 'verify', key: pem, sig, msg: t + 'x' })).v === false);
  // The offer URL exactly as core/account-link.js createOffer builds it.
  const q = new URLSearchParams({ v: '1', nick: 'ana', acct: request.acct, addr: addressOf(pem), pub: Buffer.from(spkiB64(pem), 'base64').toString('base64url'), sid: request.sid, exp: String(request.exp), net: request.net });
  const o = (await J({ cmd: 'offer', url: `via://account-link?${q}` })).v;
  ok(`random ${i} offer parsed`, o && o.addr === addressOf(pem) && o.pub === spkiB64(pem) && o.exp === request.exp && o.sid === request.sid && o.nick === 'ana');
  const bad = new URLSearchParams(q); bad.set('addr', 'f'.repeat(64));
  ok(`random ${i} offer with a key that is not its address refused`, Boolean((await J({ cmd: 'offer', url: `via://account-link?${bad}` })).error));
  const jq = new URLSearchParams({ v: '1', pub: Buffer.from(spkiB64(pem), 'base64').toString('base64url'), addr: addressOf(pem), name: 'Notebook de Ana', n: 'abcdefghijklmnop', exp: String(request.exp), net: request.net });
  const j = (await J({ cmd: 'join', url: `via://account-join?${jq}` })).v;
  ok(`random ${i} join parsed`, j && j.name === 'Notebook de Ana' && j.fingerprint === keyFingerprint(pem));
}
for (const raw of ['Mi\u202eteléfono\n  nuevo', ' x '.repeat(30), '', 'Pixel 9 Pro']) ok(`name ${JSON.stringify(raw).slice(0, 20)}`, (await J({ cmd: 'name', raw })).v === cleanDeviceName(raw));
ok('old version code refused', /actualizá/.test((await J({ cmd: 'offer', url: 'via://account-link?v=2&nick=ana' })).error || ''));
java.stdin.end();
