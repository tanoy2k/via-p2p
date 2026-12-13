import { spawn } from 'node:child_process'; import readline from 'node:readline'; import crypto from 'node:crypto'; import { isDeepStrictEqual } from 'node:util';
const R = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { Chat } = await import(`${R}/core/chat.js`);
const { cleanRemotePeer } = await import(`${R}/core/peer-trust.js`);
const { addressOf } = await import(`${R}/core/remote-crypto.js`);
const { spkiB64 } = await import(`${R}/core/account-map.js`);
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.TrustHarness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
const ed = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
const p256 = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ type: 'spki', format: 'pem' });
// Node reference for the own-device predicate: core/chat.js methods on a minimal core.
const nodeChat = (state, self) => { const c = Object.create(Chat.prototype); c.core = { state, me: { publicKey: self } }; return c; };
try {
  // --- C1/C2: own devices come only from my signed map
  const self = ed(), mine2 = ed(), web = p256(), imp = ed(), bob1 = ed(), bob2 = ed();
  const state = {
    chatIdentity: { handle: 'me' },
    account: { signed: { map: { v: 1, version: 3, account: 'x', devices: [
      { id: 'dev-self', key: spkiB64(self), alg: 'ed25519' }, { id: 'dev-2', key: spkiB64(mine2), alg: 'ed25519' }, { id: 'dev-web', key: spkiB64(web), alg: 'p256' }] }, sig: 'x' } },
    peers: [
      { id: 'dev-2', publicKey: mine2 },                                                           // in my map, no flags
      { id: 'impostor', publicKey: imp, ownDevice: true, via: { nick: 'me' } },                     // says it is mine
      { id: 'imp-flag', publicKey: ed(), ownDevice: true },                                         // ownDevice only
      { id: 'imp-nick', publicKey: ed(), via: { nick: 'ME' } },                                     // my nick only
      { id: 'self-copy', publicKey: self },                                                         // my own key: never "another of mine"
      { id: 'webp256', publicKey: web },                                                            // p256 in map: not a session device
      { id: 'bob-1', publicKey: bob1, via: { nick: 'bob' } }, { id: 'bob-2', publicKey: bob2, via: { nick: 'bob' }, ownDevice: true },
      { id: 'nokey', via: { nick: 'me' }, ownDevice: true },
    ],
  };
  const j = await J('own', { state, self });
  const n = nodeChat(state, self);
  const nodeRes = state.peers.map(p => ({ id: p.id, own: n.isOwn(p), conv: n.convOf(p) }));
  ok('isOwn/convOf identical to core/chat.js for 9 peers (map device, impostors, self key, p256, @bob, keyless)', isDeepStrictEqual(j.peers, nodeRes));
  const by = Object.fromEntries(j.peers.map(p => [p.id, p]));
  ok('a device in my signed map is own (no flags needed)', by['dev-2'].own === true && by['dev-2'].conv === 'dev-2');
  ok('impostor with ownDevice:true + via.nick=myNick is NOT own and stays its own conv (not @me)', by.impostor.own === false && by.impostor.conv === 'impostor');
  ok('ownDevice alone / my nick alone (any case) is not own', !by['imp-flag'].own && !by['imp-nick'].own && by['imp-nick'].conv === 'imp-nick');
  ok('my own key and a p256 map device are not "own peers"', !by['self-copy'].own && !by.webp256.own);
  ok('@bob devices stay one person even when one claims ownDevice', by['bob-1'].conv === '@bob' && by['bob-2'].conv === '@bob' && isDeepStrictEqual(j.devicesOf['@bob'], ['bob-1', 'bob-2']));
  ok('nobody becomes a device of "@me"', isDeepStrictEqual(j.devicesOf['@me'], []));
  const noMap = await J('own', { state: { ...state, account: {} }, self });
  ok('without a signed map nothing is own', noMap.peers.every(p => !p.own));

  // --- C2: whitelist of remote peers
  const pk = ed(), other = ed();
  const existing = [{ id: 'taken', publicKey: other }, { id: 'same', publicKey: pk }];
  const cases = [
    { name: 'drops ownDevice/via/relay/anything else', raw: { id: 'a1', name: 'Mac', chatAlias: 'Ana', platform: 'mac', publicKey: pk, fingerprint: 'f', cert: 'c', host: '10.0.0.2', port: 47437, ownDevice: true, via: { nick: 'me' }, relay: { endpoint: 'https://evil', accessKey: 'k' }, anonymous: false, addedAt: 1, secured: true } },
    { name: 'chatIdentity sanitized', raw: { id: 'a2', publicKey: pk, chatIdentity: { handle: '@@Bo b!_.x-', person: 'Bob\u0001\u001f Smith' + 'x'.repeat(80), extra: 1 } } },
    { name: 'chatIdentity non-object dropped, secured "true" → false', raw: { id: 'a3', publicKey: pk, chatIdentity: 'bob', secured: 'true' } },
    { name: "id starting with '@' refused", raw: { id: '@bob', publicKey: pk } },
    { name: 'id too long refused', raw: { id: 'x'.repeat(129), publicKey: pk } },
    { name: 'numeric id refused', raw: { id: 7, publicKey: pk } },
    { name: 'id takeover (existing id, other key) refused 409', raw: { id: 'taken', publicKey: pk } },
    { name: 'same id + same key (whitespace differs) is an update', raw: { id: 'same', publicKey: pk.replace(/\n/g, '\r\n  ') } },
  ];
  for (const c of cases) {
    let node; try { node = { v: cleanRemotePeer(c.raw, existing) }; } catch (e) { node = { status: e.status }; }
    const r = await call('clean', { raw: c.raw, peers: existing });
    const jv = r.error ? { status: r.status } : { v: r.v };
    ok(`cleanRemotePeer = PeerTrust.clean: ${c.name}${node.status ? ` (${node.status})` : ''}`, isDeepStrictEqual(jv, node));
  }

  // --- H5: anonymous id = relay address; a chosen id cannot replace a contact
  const anon = ed();
  const addr = await J('addr', { pem: anon });
  ok('anonymous id = relay address (sha256 SPKI hex) = Node addressOf', addr === addressOf(anon) && /^[0-9a-f]{64}$/.test(addr));
  const anonOk = await call('clean', { raw: { id: addr, publicKey: anon, name: '@anonimo' }, peers: existing });
  const anonSteal = await call('clean', { raw: { id: 'taken', publicKey: anon }, peers: existing });
  ok('anonymous record under its address accepted; under an existing contact id refused (409)', !anonOk.error && anonOk.v.id === addr && anonSteal.status === 409);

  // --- C3: approval host allowlist + fingerprint (Node logic copied from core/owner-actions.js auth.approve-web)
  const nodeOrigin = (targetHost) => { let origin = ''; try { const t = new URL(/^https?:\/\//i.test(targetHost) ? targetHost : `https://${targetHost}`); const loopback = ['127.0.0.1', 'localhost'].includes(t.hostname); if ((t.protocol === 'https:' && /^(?:[a-z0-9-]+\.)*via-p2p(?:-staging)?\.pages\.dev$/i.test(t.hostname)) || (loopback && ['http:', 'https:'].includes(t.protocol))) origin = t.origin; } catch {} return origin; };
  const hosts = ['via-p2p.pages.dev', 'https://via-p2p.pages.dev', 'https://VIA-P2P.pages.dev/', 'https://abc123.via-p2p.pages.dev/x?y=1#z', 'via-p2p-staging.pages.dev', 'https://a.b.via-p2p-staging.pages.dev:8443/p',
    'http://via-p2p.pages.dev', 'https://via-p2p.pages.dev.evil.com', 'https://evilvia-p2p.pages.dev', 'https://via-p2p.pages.dev@evil.com', 'https://evil.com/?h=via-p2p.pages.dev', 'https://evil.com#via-p2p.pages.dev',
    'http://127.0.0.1:5173', 'https://localhost:8443/a', 'localhost', 'http://localhost', 'http://192.168.1.5:8080', '10.0.0.2', 'ftp://via-p2p.pages.dev', '', 'https://via-p2p.pages.dev:443/', 'https://x_y.via-p2p.pages.dev', 'https://via-p2p.pages.dev./', 'javascript:alert(1)'];
  const jo = await J('origin', { hosts });
  const no = hosts.map(nodeOrigin);
  const diff = hosts.filter((h, i) => jo[i] !== no[i]).map((h, i) => `${h} → java '${jo[hosts.indexOf(h)]}' node '${no[hosts.indexOf(h)]}'`);
  ok(`approval origin identical to Node for ${hosts.length} hosts (${no.filter(Boolean).length} allowed)${diff.length ? ': ' + diff.join('; ') : ''}`, diff.length === 0);
  ok('only Vía Pages hosts and loopback pass; query/fragment/path never reach the POST URL', jo.filter(Boolean).every(o => /^https?:\/\/[^/?#]+$/.test(o)) && !jo.includes('http://192.168.1.5:8080'));
  let fpOk = true;
  for (let i = 0; i < 5; i++) {
    const wpub = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'der' }).toString('base64url');
    const nodeFp = crypto.createHash('sha256').update(Buffer.from(wpub, 'base64url')).digest('hex').slice(0, 12).toUpperCase().match(/.{4}/g).join(' ');
    const jf = await J('fp', { wpub });
    if (jf !== nodeFp || !/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/.test(jf)) { fpOk = false; console.log('  fp', jf, nodeFp); }
  }
  ok('link fingerprint = Node (sha256(wpub) hex[0..12] upper, groups of 4) for 5 keys', fpOk);
} catch (e) { console.log('FAIL exception', e.stack); failN++; }
console.log(`${pass} passed, ${failN} failed`); java.stdin.end(); process.exit(failN ? 1 : 0);
