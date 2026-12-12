import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Readable } from 'node:stream';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { archiveKeys, sealArchive, openArchive } from '../core/archive-crypto.js';
import { requestPeer } from '../core/transport.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-channel-test-'));
  const core = await new ViaCore({ directory, protect: value => Buffer.from(value), unprotect: value => value.toString(),
    discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  const setup = await core.action('security.setup', {});
  core.testApproval = (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  return core;
}
async function waitFor(read) {
  for (let i = 0; i < 100; i++) {
    const value = read();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  throw Error('Operación pendiente.');
}
test('El lector puede consultar y descargar, el editor publica y el cambio de rol corta nuevas escrituras', async t => {
  const host = await fixture(t), guest = await fixture(t);
  const pair = await host.action('pair.start', { host: '127.0.0.1', port: guest.peerPort }, host.testApproval);
  await guest.action('pair.accept', { id: pair.id, code: pair.code }, guest.testApproval);
  await waitFor(() => host.state.peers.length);
  const channel = await host.action('channel.create', { name: 'Proyecto' });
  await host.action('channel.configure', { id: channel.id, peerIds: [guest.me.id], roles: { [guest.me.id]: 'reader' } }, host.testApproval);
  await waitFor(() => guest.state.channelInvites.length);
  await guest.action('channel.respond', { id: guest.state.channelInvites[0].id, accept: true }, guest.testApproval);
  const peer = { ...host.me, host: '127.0.0.1' };
  const catalog = await requestPeer(peer, '/peer/channels/catalog/' + channel.id, { identity: guest.identity });
  assert.equal(catalog.canPublish, false);
  assert.equal(catalog.members.find(member => member.id === guest.me.id).role, 'reader');
  const publish = () => requestPeer(peer, '/peer/channels/note', { identity: guest.identity, method: 'POST',
    body: { channelId: channel.id, text: 'Mensaje de prueba' } });
  await assert.rejects(publish, /lectura/);
  await host.action('channel.configure', { id: channel.id, peerIds: [guest.me.id], roles: { [guest.me.id]: 'editor' } }, host.testApproval);
  assert.equal((await publish()).text, 'Mensaje de prueba');
  await host.action('channel.configure', { id: channel.id, peerIds: [guest.me.id], roles: { [guest.me.id]: 'reader' } }, host.testApproval);
  await assert.rejects(publish, /lectura/);
  const remote = guest.state.channels.find(channel => channel.remote);
  await guest.channels.sync(remote);
  await assert.rejects(guest.action('message.send', { channelId: remote.id, text: 'No permitido' }), /lectura/);
});

test('API de bots limita canal y rol, y una credencial revocada pierde acceso', async t => {
  const core = await fixture(t);
  const channel = await core.action('channel.create', { name: 'Con bot' });
  const bot = await core.action('bot.create', { name: 'Mi bot', channelId: channel.id, role: 'editor', hours: 1 }, core.testApproval);
  const request = (route, options = {}) => fetch(core.origin + '/api/bot/v1/' + route, {
    ...options, headers: { authorization: 'Bearer ' + bot.token, 'content-type': 'application/json' },
  });
  const sent = await request('channels/' + channel.id + '/messages', { method: 'POST', body: JSON.stringify({ text: 'Bot listo' }) });
  assert.equal(sent.status, 201);
  assert.equal((await sent.json()).bot, true);
  assert.equal((await request('channels/personal/messages')).status, 403);
  const botGrant = core.state.agents.find(agent => agent.id === bot.id);
  await assert.rejects(core.agentAction(botGrant, 'request_action', { action: 'channel.create' }), /permiso/);
  const reader = await core.action('bot.create', { name: 'Solo lectura', channelId: channel.id, role: 'reader' }, core.testApproval);
  const denied = await fetch(core.origin + '/api/bot/v1/channels/' + channel.id + '/messages', {
    method: 'POST', headers: { authorization: 'Bearer ' + reader.token, 'content-type': 'application/json' }, body: JSON.stringify({ text: 'No' }),
  });
  assert.equal(denied.status, 403);
  await core.action('agent.revoke', { id: bot.id });
  assert.equal((await request('me')).status, 401);
});

test('Los sobres cifrados rechazan cambios en contenido, identidad y llave', () => {
  const keys = archiveKeys(), record = 'c'.repeat(36), data = Buffer.from('Contenido privado');
  const envelope = sealArchive(keys.publicKey, data, record);
  assert.deepEqual(openArchive(keys, envelope, record), data);
  assert.throws(() => openArchive(archiveKeys(), envelope, record));
  assert.throws(() => openArchive(keys, { ...envelope, id: 'd'.repeat(36) }, record));
  const altered = Buffer.from(envelope.data, 'base64url'); altered[0] ^= 1;
  assert.throws(() => openArchive(keys, { ...envelope, data: altered.toString('base64url') }, record));
});

test('Copia y recuperación completas mediante el Worker, con Telegram simulado recibiendo solo ciphertext', async t => {
  const core = await fixture(t);
  const workerSource = (await fs.readFile(new URL('../infra/relay/telegram.js', import.meta.url), 'utf8'))
    .replace("import { DurableObject } from 'cloudflare:workers';",
      'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }');
  const { TelegramVault } = await import('data:text/javascript;base64,' + Buffer.from(workerSource).toString('base64'));
  const values = new Map(), stored = new Map(), sentBodies = [], requests = [];
  const storage = { get: async key => structuredClone(values.get(key)), put: async (key, value) => values.set(key, structuredClone(value)),
    transaction: async callback => callback(storage) };
  const worker = new TelegramVault({ storage }, { VIA_TELEGRAM_BOT_TOKEN: 'fake-for-test' });
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  globalThis.fetch = async (url, options) => {
    const address = String(url);
    if (address.startsWith('https://archive.invalid/')) {
      const request = new Request(url, options);
      requests.push(request.clone());
      return worker.fetch(request);
    }
    if (address.endsWith('/getChat')) return Response.json({ ok: true, result: { type: 'channel' } });
    if (address.endsWith('/sendDocument')) {
      const file = options.body.get('document');
      const bytes = Buffer.from(await file.arrayBuffer());
      sentBodies.push(bytes.toString());
      const id = String(stored.size);
      stored.set(id, bytes);
      return Response.json({ ok: true, result: { document: { file_id: id }, message_id: stored.size } });
    }
    if (address.endsWith('/getFile')) {
      const body = JSON.parse(options.body);
      return Response.json({ ok: true, result: { file_path: 'documents/' + body.file_id } });
    }
    if (address.includes('/documents/')) return new Response(stored.get(address.split('/').pop()));
    throw Error('Solicitud externa inesperada.');
  };
  core.remoteChat.settings = () => ({ endpoint: 'https://archive.invalid', accessKey: 'test-key' });
  const channel = await core.action('channel.create', { name: 'Notas privadas' });
  await core.action('message.send', { channelId: channel.id, text: 'Una nota que Telegram no ve' });
  const bytes = Buffer.alloc(1200000, 87);
  await core.ingest(Readable.from(bytes), { channelId: channel.id, name: 'archivo-privado.bin', size: bytes.length });
  await core.action('archive.configure', { channelId: channel.id, chatId: '-100123456789' }, core.testApproval);
  const copy = await core.action('archive.backup', { channelId: channel.id }, core.testApproval);
  assert.equal(copy.files, 1);
  assert.equal(copy.messages, 1);
  const versions=await core.action('archive.versions',{channelId:channel.id},core.testApproval);assert.equal(versions[0].id,copy.id);
  const inspected=await core.action('archive.inspect-version',{channelId:channel.id,snapshotId:copy.id},core.testApproval);assert.equal(inspected.files[0].name,'archivo-privado.bin');assert.equal(inspected.messages,1);
  const status=core.telegramArchive.snapshot().find(x=>x.channelId===channel.id);assert.deepEqual(status.lastBackupSummary,{id:copy.id,files:1,messages:1,bytes:bytes.length});
  assert.equal(status.included.files,1);await assert.rejects(core.action('archive.versions',{channelId:channel.id}),/identidad|autenticador|Verific|factor|código/i);
  await assert.rejects(core.action('archive.configure', { channelId: channel.id, chatId: '-100987654321' }, core.testApproval), /otro archivo/);
  assert.ok(sentBodies.length >= 3);
  assert.ok(sentBodies.every(body => !body.includes('Una nota que Telegram no ve') && !body.includes('archivo-privado.bin')));
  assert.equal((await worker.fetch(requests[0])).status, 403, 'Una solicitud firmada repetida debe rechazarse.');
  const recovery = await core.action('archive.export-key', { channelId: channel.id }, core.testApproval);
  const restored = await core.action('archive.restore-version', { channelId:channel.id, snapshotId: copy.id }, core.testApproval);
  const file = core.state.files.find(file => file.channelId === restored.channelId);
  assert.deepEqual(await fs.readFile(core.storedPath(file)), bytes);
  assert.equal(core.state.messages.find(message => message.channelId === restored.channelId).text, 'Una nota que Telegram no ve');
  const other = archiveKeys();
  await assert.rejects(core.action('archive.restore', { recovery: { ...recovery, ...other }, snapshotId: copy.id }, core.testApproval));
  const count = { files: core.state.files.length, channels: core.state.channels.length };
  const broken = JSON.parse(stored.get('0').toString());
  const encrypted = Buffer.from(broken.data, 'base64url');
  encrypted[0] ^= 1;
  broken.data = encrypted.toString('base64url');
  stored.set('0', Buffer.from(JSON.stringify(broken)));
  await assert.rejects(core.action('archive.restore', { recovery, snapshotId: copy.id }, core.testApproval));
  assert.equal(core.state.files.length, count.files);
  assert.equal(core.state.channels.length, count.channels, 'Una recuperación alterada debe retirar el canal parcial.');
  const manifestId = values.get('snapshots')[0].manifestId;
  values.set('snapshots', Array.from({ length: 100 }, (_, i) => ({ id: crypto.randomUUID(), manifestId, at: i })));
  const next = crypto.randomUUID();
  await core.telegramArchive.request(core.telegramArchive.config(channel.id), 'snapshots', { id: next, manifestId });
  assert.equal(values.get('snapshots').length, 100);
  assert.equal(values.get('snapshots').at(-1).id, next, 'El repositorio mantiene las últimas 100 copias sin detener el guardado automático.');
});

test('El estado de Telegram identifica cambios de notas, archivos y borrados desde la última copia', async t => {
  const core = await fixture(t);
  const c = await core.action('channel.create', { name: 'Estado de copia' });
  core.telegramArchive.configs()[c.id] = { id: 'a'.repeat(64), chatId: '-100123456789', lastBackup: Date.now() };
  const config = core.telegramArchive.configs()[c.id];
  config.lastContentHash = core.telegramArchive.contentHash(c.id);
  const status = () => core.telegramArchive.snapshot().find(x => x.channelId === c.id);
  assert.equal(status().chatId, '-100123456789'); assert.equal(status().hasChanges, false);
  await core.action('message.send', { channelId: c.id, text: 'Nota nueva' });
  assert.equal(status().hasChanges, true);
  config.lastContentHash = core.telegramArchive.contentHash(c.id);
  assert.equal(status().hasChanges, false);
  const bytes = Buffer.from('Copia nueva');
  await core.ingest(Readable.from(bytes), { channelId: c.id, name: 'prueba.txt', size: bytes.length });
  assert.equal(status().hasChanges, true);
  config.lastContentHash = core.telegramArchive.contentHash(c.id);
  core.state.files = core.state.files.filter(f => f.channelId !== c.id);
  assert.equal(status().hasChanges, true, 'Retirar un archivo también deja cambios pendientes.');
});

test('Configurar Telegram guarda automáticamente, agrupa cambios y reutiliza archivos cifrados sin cambios', async t => {
  const core = await fixture(t), stored = [], snapshots = [];
  core.telegramArchive.request = async (_config, route, body) => {
    if (route === 'configure') return { ready: true };
    if (route.startsWith('records/')) { stored.push(JSON.stringify(body)); return { id: body.id }; }
    if (route === 'snapshots') { snapshots.push(body); return { id: body.id }; }
    throw Error('Ruta inesperada');
  };
  const channel = await core.action('channel.create', { name: 'Automático' });
  const bytes = Buffer.from('Contenido que Telegram nunca lee');
  await core.ingest(Readable.from(bytes), { channelId: channel.id, name: 'archivo-secreto.txt', size: bytes.length });
  await core.action('archive.configure', { channelId: channel.id, chatId: '-100123456789' }, core.testApproval);
  await waitFor(() => core.telegramArchive.snapshot().find(x => x.channelId === channel.id)?.lastBackup);
  assert.equal(snapshots.length, 1); assert.equal(stored.length, 2);
  assert.ok(stored.every(body => !body.includes('archivo-secreto.txt') && !body.includes(bytes.toString())));
  await core.action('message.send', { channelId: channel.id, text: 'Nota uno' });
  await core.action('message.send', { channelId: channel.id, text: 'Nota dos' });
  await waitFor(() => snapshots.length === 2 && !core.telegramArchive.snapshot().find(x => x.channelId === channel.id).hasChanges);
  assert.equal(stored.length, 3, 'Una nueva nota solo necesita un manifiesto cifrado; no vuelve a subir el archivo.');
  core.audit('Evento sin cambio de contenido', 'Diagnóstico');
  await new Promise(resolve => setTimeout(resolve, 1700));
  assert.equal(snapshots.length, 2, 'Los eventos de la interfaz no generan copias duplicadas.');
});

test('Una caída se informa con reintento y el contenido pendiente se retoma después de reiniciar', async t => {
  const core = await fixture(t); let offline = true, snapshots = 0;
  const request = async (_config, route, body) => {
    if (route === 'configure') return { ready: true };
    if (offline) throw Error('Sin conexión');
    if (route === 'snapshots') snapshots++;
    return { id: body?.id };
  };
  core.telegramArchive.request = request;
  const channel = await core.action('channel.create', { name: 'Reintentar' });
  await core.action('archive.configure', { channelId: channel.id, chatId: '-100123456789' }, core.testApproval);
  await waitFor(() => core.telegramArchive.snapshot().find(x => x.channelId === channel.id)?.error);
  const status = core.telegramArchive.snapshot().find(x => x.channelId === channel.id);
  assert.equal(status.error, 'Sin conexión'); assert.ok(status.retryAt > Date.now()); assert.equal(status.hasChanges, true);
  await core.telegramArchive.stop(); assert.equal(core.telegramArchive.pending.size, 0);
  const { TelegramArchive } = await import('../core/telegram-archive.js');
  core.telegramArchive = new TelegramArchive(core); core.telegramArchive.request = request;
  offline = false; core.telegramArchive.start();
  await waitFor(() => core.telegramArchive.snapshot().find(x => x.channelId === channel.id)?.lastBackup);
  assert.equal(snapshots, 1); assert.equal(core.telegramArchive.snapshot().find(x => x.channelId === channel.id).error, null);
});
