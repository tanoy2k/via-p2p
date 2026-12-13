// Legacy account copies on the relay (infra/relay/worker.js, LEGACY_ACCOUNT_ROUTES): older versions kept an
// `acct:<nick>` object per account with its peers, channels, message text and a phrase-encrypted seed vault. The relay
// serves none of it, erases it when a request names the account, and sweeps the rest on a schedule, a few per run.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { loadRelay } from './helpers/relay-worker.js';

const legacyAccount = (nick) => ({
  identity: { person: `Persona ${nick}`, handle: nick, device: 'Vía Web' },
  peers: [{ id: `peer_${nick}`, name: 'Android', publicKey: '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA\n-----END PUBLIC KEY-----', relay: { endpoint: 'https://relay.test', accessKey: 'k' } }],
  channels: [{ id: 'general', name: 'General', publicToken: 'secreto' }],
  messages: [{ id: 'm1', text: `texto en claro de ${nick}`, channelId: 'personal' }],
});
const vault = { salt: 'c2FsdA', iv: 'aXY', ciphertext: 'Y2lwaGVy', hasTotp: true, updatedAt: 1 };
async function seed(env, nick) {
  const storage = env.SHARE_ROOM.storage(`acct:${nick}`);
  await storage.put('account', legacyAccount(nick));
  await storage.put('recoveryVault', vault);
  return storage;
}

test('legacy routes answer 410, never return a seed vault, and erase the account copy they name', async () => {
  const { env, call } = await loadRelay();
  const hub = env.SHARE_ROOM.storage('web-auth-hub');

  const ana = await seed(env, 'ana');
  const r = await call('/v1/web/recover', { method: 'POST', body: { nick: '@Ana' } });
  assert.equal(r.status, 410);
  const body = await r.json();
  assert.equal(body.gone, true);
  assert.equal(body.vault, undefined);
  assert.equal(ana.data.size, 0, 'account copy and vault erased');

  const beto = await seed(env, 'beto');
  await hub.put('sess:tok-beto', { token: 'tok-beto', nick: 'beto', identity: {} });
  for (const path of ['/v1/web/state', '/v1/web/action', '/v1/web/recovery-vault']) {
    const res = await call(path, { method: path === '/v1/web/state' ? 'GET' : 'POST', body: path === '/v1/web/state' ? undefined : { action: 'chat.send', payload: { text: 'hola' } }, headers: { 'x-via-session': 'tok-beto' } });
    assert.equal(res.status, 410, path);
  }
  assert.equal(beto.data.size, 0);

  const caro = await seed(env, 'caro');
  assert.equal((await call('/v1/web/account-peers?nick=caro&key=x&ts=1&sig=y')).status, 410);
  assert.equal(caro.data.size, 0);
  const dani = await seed(env, 'dani');
  assert.equal((await call('/v1/web/recover-session', { method: 'POST', body: { nick: 'dani', ts: Date.now(), signature: 'x', publicKey: 'y' } })).status, 410);
  assert.equal(dani.data.size, 0);

  // The internal paths that stored and served the copy are gone from the hub as well.
  for (const path of ['/v1/web/sync-approve', '/v1/web/issue-session', '/v1/web/directory-raw']) {
    assert.equal((await call(path, { method: 'POST', body: { nick: 'eve' } })).status, 404, path);
  }
  assert.equal(hub.data.has('account'), false);
  // Maintenance paths are not reachable from outside: /v1/web/* maps to /web/* only.
  assert.equal((await call('/v1/web/legacy/sweep', { method: 'POST', body: {} })).status, 404);
});

test('the scheduled sweep erases every account copy the hub knows of, at most 25 per run, then stops', async () => {
  const { env, worker } = await loadRelay();
  const hub = env.SHARE_ROOM.storage('web-auth-hub');
  const nicks = [];
  for (let i = 0; i < 40; i++) {
    const nick = `n${String(i).padStart(2, '0')}`;
    nicks.push(nick);
    await seed(env, nick);
    // Several sessions per account, as repeated sign-ins left them.
    await hub.put(`sess:${nick}-a`, { token: `${nick}-a`, nick });
    await hub.put(`sess:${nick}-b`, { token: `${nick}-b`, nick });
  }
  for (let i = 0; i < 15; i++) {
    const nick = `c${i}`;
    nicks.push(nick);
    await seed(env, nick);
    await hub.put(`ch:id-${nick}`, { id: `id-${nick}`, status: 'approved', nick });
  }
  for (let i = 0; i < 12; i++) {
    const nick = `d${i}`;
    nicks.push(nick);
    await seed(env, nick);
    await hub.put(`dir:${nick}`, { nick, publicKey: 'k', updatedAt: Date.now() });
  }
  await hub.put('ch:pending', { id: 'pending', status: 'pending' });
  await hub.put('code:ABC123', 'pending');
  await hub.put('account', legacyAccount('hub'));
  const kept = [...hub.data.keys()].filter((k) => k !== 'account');
  // What the removed Telegram ID helper left behind.
  const helper = env.TELEGRAM_VAULT.storage('telegram-helper');
  await helper.put('helperRate:54321', [Date.now()]);
  await helper.put('helperUpdates', [{ id: 1, at: Date.now() }]);
  await helper.put('helperLastEvent', { kind: 'message' });

  const realGet = env.SHARE_ROOM.get;
  let purges = 0;
  env.SHARE_ROOM.get = (name) => {
    const stub = realGet(name);
    return { fetch: (req, init) => { const r = req instanceof Request ? req : new Request(req, init); if (new URL(r.url).pathname === '/legacy/purge') purges++; return stub.fetch(r); } };
  };
  const run = async () => {
    const waits = [];
    purges = 0;
    await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.now() }, env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return purges;
  };
  let runs = 0;
  while (!(await hub.get('legacyPurge'))?.done) {
    assert.ok(await run() <= 25, 'bounded per run');
    assert.ok(++runs < 10);
  }
  for (const nick of nicks) assert.equal(env.SHARE_ROOM.storage(`acct:${nick}`).data.size, 0, nick);
  assert.equal(hub.data.has('account'), false);
  for (const key of kept) assert.ok(hub.data.has(key), `the hub keeps ${key}`);
  assert.equal(helper.data.size, 0, 'no chat ids left from the Telegram helper');
  const state = await hub.get('legacyPurge');
  assert.equal(state.erased, nicks.length);
  assert.equal(state.helperKeys, 3);
  assert.equal(await run(), 0, 'nothing more once done');

  const config = await fs.readFile(new URL('../infra/relay/wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"crons":\s*\["[^"]+"\]/);
});

test('each sweep run reads at most 10 pages and saves its cursor after every page', async () => {
  const { env } = await loadRelay();
  const hub = env.SHARE_ROOM.storage('web-auth-hub');
  // 2500 sessions of one account: few accounts, many pages.
  for (let i = 0; i < 2500; i++) await hub.put(`sess:${String(i).padStart(5, '0')}`, { token: `t${i}`, nick: 'same' });
  await seed(env, 'same');
  const sweep = async () => (await env.SHARE_ROOM.get('web-auth-hub').fetch(new Request('https://internal/legacy/sweep', { method: 'POST' }))).json();
  let lists = 0;
  const realList = hub.list;
  hub.list = async (opts) => { lists++; return realList(opts); };
  const first = await sweep();
  assert.equal(lists, 10, 'bounded pages per run');
  assert.equal(first.step, 0);
  assert.equal(first.after, 'sess:00999');
  assert.equal(env.SHARE_ROOM.storage('acct:same').data.size, 0);

  // A run that fails part-way keeps the pages it finished.
  lists = 0;
  hub.list = async (opts) => { if (++lists === 3) throw new Error('storage hiccup'); return realList(opts); };
  await assert.rejects(sweep());
  assert.equal((await hub.get('legacyPurge')).after, 'sess:01199');
  hub.list = realList;
  let runs = 0;
  while (!(await sweep()).done) assert.ok(++runs < 10);
  assert.equal((await hub.get('legacyPurge')).erased, 1);
});

test('the share-link service and the Telegram ID helper are gone; the Telegram archive stays', async () => {
  const { call, env } = await loadRelay({ VIA_TELEGRAM_BOT_TOKEN: 'fake', VIA_TELEGRAM_WEBHOOK_SECRET: 'secret', TELEGRAM_SHARE_CHAT_ID: '-1001' });
  for (const [path, method] of [['/v1/share/create', 'POST'], ['/v1/share/part', 'POST'], ['/v1/share/abcdefgh12', 'GET'], ['/v1/share/abcdefgh12/part/0', 'GET'], ['/v1/share/abcdefgh12/consume', 'POST']]) {
    const r = await call(path, { method, body: method === 'POST' ? { name: 'x' } : undefined });
    assert.equal(r.status, 403, path);
  }
  const hook = await call('/telegram/webhook', { method: 'POST', body: { update_id: 1, message: { chat: { id: 5, type: 'private' }, text: 'hola' } }, headers: { 'X-Telegram-Bot-Api-Secret-Token': 'secret' } });
  assert.equal(hook.status, 403);
  assert.equal(env.TELEGRAM_VAULT.objects.has('telegram-helper'), false, 'no update reaches a helper object');
  const helper = await call(`/v1/telegram/${'a'.repeat(64)}/helper`, { method: 'POST', body: {} });
  assert.equal(helper.status, 403);
  const health = await (await call('/health', { token: '' })).json();
  assert.equal(health.cloudShareConfigured, undefined);
  // The archive routes are still routed to the vault (which then asks for its signature).
  const archive = await call(`/v1/telegram/${'a'.repeat(64)}/snapshots`, { headers: { 'content-length': '0' } });
  assert.equal(archive.status, 401);
  const [worker, telegram] = await Promise.all(['worker.js', 'telegram.js'].map((f) => fs.readFile(new URL(`../infra/relay/${f}`, import.meta.url), 'utf8')));
  assert.doesNotMatch(worker + telegram, /viastoragebot|TELEGRAM_SHARE|\/v1\/share\/|telegram-helper-status|setWebhook/);
});
