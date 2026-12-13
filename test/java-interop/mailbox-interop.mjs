import { spawn } from 'node:child_process'; import readline from 'node:readline'; import crypto from 'node:crypto'; import { isDeepStrictEqual } from 'node:util';
const R = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const MC = await import(`${R}/core/mailbox-crypto.js`);
const { addressOf } = await import(`${R}/core/remote-crypto.js`);
const { SyncLog, emptySync } = await import(`${R}/core/account-sync.js`);
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.MailHarness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
const dev = () => { const k = crypto.generateKeyPairSync('ed25519'); const pem = k.publicKey.export({ type: 'spki', format: 'pem' }); return { pem, signingKey: k.privateKey, addr: addressOf(pem) }; };
try {
  const A = await J('init'); // Android
  const mac = dev(), other = dev(), macKeys = MC.createMailboxKeys();
  ok('Android device address = addressOf(its key)', A.addr === addressOf(A.publicKey));
  // --- key records
  const aRec = await J('publish', { at: Date.now() });
  ok('key record signed in Java verifies in Node (32 B x, 1184 B ek)', MC.verifyMailboxKey(aRec, { addr: A.addr, publicKey: A.publicKey }));
  ok('Node rejects the Java record under another device key / swapped x', !MC.verifyMailboxKey(aRec, { addr: A.addr, publicKey: other.pem }) && !MC.verifyMailboxKey({ ...aRec, x: MC.publicMailboxKey(MC.createMailboxKeys(), { addr: A.addr, signingKey: mac.signingKey }).x }, { addr: A.addr, publicKey: A.publicKey }));
  const mRec = MC.publicMailboxKey(macKeys, { addr: mac.addr, signingKey: mac.signingKey });
  ok('key record signed in Node verifies in Java', (await J('verify', { rec: mRec, addr: mac.addr, publicKey: mac.pem })) === true);
  ok('Java rejects the Node record under another device key / swapped ek / wrong addr', (await J('verify', { rec: mRec, addr: mac.addr, publicKey: other.pem })) === false
    && (await J('verify', { rec: { ...mRec, ek: MC.publicMailboxKey(MC.createMailboxKeys(), { addr: mac.addr, signingKey: mac.signingKey }).ek }, addr: mac.addr, publicKey: mac.pem })) === false
    && (await J('verify', { rec: mRec, addr: other.addr, publicKey: mac.pem })) === false);
  // --- Node seals -> Java opens
  const msg = { id: crypto.randomUUID(), text: 'para cuando vuelvas — ñ 😀', kind: 'chat', alias: 'Ana@Mac', at: Date.now() };
  const e1 = MC.sealMailbox({ from: mac.addr, to: A.addr, fromPublicKey: mac.pem, signingKey: mac.signingKey, key: aRec, op: 'chat.message', body: msg });
  let o = await J('open', { env: e1 });
  ok('Node seals chat.message → Java opens it (op, body, from)', o.op === 'chat.message' && o.body.text === msg.text && o.from === mac.addr && o.pk.replace(/\s/g, '') === mac.pem.replace(/\s/g, ''));
  const log = new SyncLog(emptySync(), mac.addr);
  for (let i = 0; i < 150; i++) log.append('msg.put', { conv: '@bob', gid: crypto.randomUUID(), dir: 'out', text: `viejo ${i} ñ`, kind: 'chat', at: i, author: 'Ana' });
  const syncBody = { have: { [mac.addr]: 0 }, entries: log.since({}).entries };
  const e2 = MC.sealMailbox({ from: mac.addr, to: A.addr, fromPublicKey: mac.pem, signingKey: mac.signingKey, key: aRec, op: 'account.sync', body: syncBody });
  o = await J('open', { env: e2 });
  ok(`Node seals account.sync (${syncBody.entries.length} entries, ${JSON.stringify(e2).length} B) → Java opens it intact`, o.op === 'account.sync' && isDeepStrictEqual(o.body, syncBody));
  // --- Java seals -> Node opens
  const e3 = await J('seal', { to: mac.addr, key: mRec, op: 'chat.message', body: msg });
  let n = MC.openMailbox(e3, { me: mac.addr, stored: macKeys });
  ok('Java seals chat.message → Node opens it (op, body, from)', n.op === 'chat.message' && n.body.text === msg.text && n.from === A.addr);
  const e4 = await J('seal', { to: mac.addr, key: mRec, op: 'account.sync', body: syncBody });
  n = MC.openMailbox(e4, { me: mac.addr, stored: macKeys });
  ok(`Java seals account.sync (${JSON.stringify(e4).length} B) → Node opens it intact`, n.op === 'account.sync' && isDeepStrictEqual(n.body, syncBody));
  const e5 = await J('seal', { to: mac.addr, key: mRec, op: 'chat.delivered', body: { ids: [msg.id] } });
  ok('Java chat.delivered envelope opens in Node', MC.openMailbox(e5, { me: mac.addr, stored: macKeys }).body.ids[0] === msg.id);
  ok('the relay never sees the text (Java envelope)', !JSON.stringify(e3).includes('vuelvas'));
  // --- refusals, Java side
  const err = async (env, extra = {}) => (await call('open', { env, ...extra })).error || '';
  ok('Java: tampered data → Firma', /Firma/.test(await err({ ...e1, data: e1.data.slice(0, -4) + 'AAAA' })));
  ok('Java: forged pk → Remitente', /Remitente/.test(await err({ ...e1, pk: crypto.createPublicKey(other.pem).export({ type: 'spki', format: 'der' }).toString('base64url') })));
  ok('Java: forger re-signing with its own key (from mismatch) → Remitente', /Remitente/.test(await err({ ...e1, pk: crypto.createPublicKey(other.pem).export({ type: 'spki', format: 'der' }).toString('base64url'), sig: crypto.sign(null, Buffer.from(MC.envText(e1)), other.signingKey).toString('base64url') })));
  ok('Java: wrong recipient → inválido', /inválido/.test(await err(e1, { me: other.addr })));
  ok('Java: expired envelope → vencido', /vencido/.test(await err(MC.sealMailbox({ from: mac.addr, to: A.addr, fromPublicKey: mac.pem, signingKey: mac.signingKey, key: aRec, op: 'chat.message', body: msg, at: Date.now() - 9 * 86400000 }))));
  MC.MAILBOX_OPS.add('file.chunk');
  const bad = MC.sealMailbox({ from: mac.addr, to: A.addr, fromPublicKey: mac.pem, signingKey: mac.signingKey, key: aRec, op: 'file.chunk', body: {} });
  MC.MAILBOX_OPS.delete('file.chunk');
  ok('Java: validly signed envelope with a forbidden op → refused', /no permitida/.test(await err(bad)));
  ok('Java: sealing a forbidden op is refused', /buzón/.test((await call('seal', { to: mac.addr, key: mRec, op: 'file.chunk', body: {} })).error || ''));
  // --- refusals, Node side
  const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
  ok('Node: tampered Java data → Firma', throws(() => MC.openMailbox({ ...e3, data: e3.data.slice(0, -4) + 'AAAA' }, { me: mac.addr, stored: macKeys }), /Firma/));
  ok('Node: forged pk on Java envelope → Remitente', throws(() => MC.openMailbox({ ...e3, pk: crypto.createPublicKey(other.pem).export({ type: 'spki', format: 'der' }).toString('base64url') }, { me: mac.addr, stored: macKeys }), /Remitente/));
  ok('Node: Java envelope to another recipient → inválido', throws(() => MC.openMailbox(e3, { me: other.addr, stored: macKeys }), /inválido/));
  const badJ = await J('seal', { to: mac.addr, key: mRec, op: 'file.chunk', body: {}, force: true });
  ok('Node: Java envelope with a forbidden op → refused', throws(() => MC.openMailbox(badJ, { me: mac.addr, stored: macKeys }), /no permitida/));
  ok('Node: opening the Java envelope with other mailbox keys fails', throws(() => MC.openMailbox(e3, { me: mac.addr, stored: MC.createMailboxKeys() }), /./));
} catch (e) { ok('exception ' + e.stack, false); }
console.log(`\n${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
java.stdin.end();
