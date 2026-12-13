import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { Readable } from 'node:stream';
import { ViaCore, safeName } from '../core/service.js';
import { digest, token, totp, signature, createTotp, verifyTotp, pairCode } from '../core/identity.js';
import { requestPeer } from '../core/transport.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-test-'));
  const core = await new ViaCore({ directory, protect: text => Buffer.from(text), unprotect: data => data.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  return core;
}
async function unlock(core) {
  if (core.identity.private.totp) { const existing = [...core.stepups.entries()].find(([, until]) => until > Date.now()); if (existing) return existing[0]; }
  const setup = await core.action('security.setup', {});
  return (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
}
async function publish(core, text = 'Contenido privado', name = 'informe.txt', channelId = 'personal') {
  return core.ingest(Readable.from(Buffer.from(text)), { channelId, name, size: Buffer.byteLength(text) });
}
function guest(url) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url); parsed.hostname = '127.0.0.1';
    const req = https.get(parsed, { rejectUnauthorized: false }, res => {
      const chunks = []; res.on('data', chunk => chunks.push(chunk)); res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString(), headers: res.headers })); res.on('error', reject);
    }); req.on('error', reject);
  });
}
async function waitFor(predicate) {
  const end = Date.now() + 7000;
  while (!predicate()) { if (Date.now() > end) throw new Error('La operación no terminó.'); await new Promise(resolve => setTimeout(resolve, 25)); }
}
async function pair(a, b) {
  const [authA, authB] = await Promise.all([unlock(a), unlock(b)]);
  const request = await a.action('pair.start', { host: '127.0.0.1', port: b.peerPort }, authA);
  const incoming = b.incomingPair.get(request.id);
  assert.equal(request.code, incoming.code);
  await b.action('pair.accept', { id: request.id, code: request.code }, authB);
  await waitFor(() => a.state.peers.length === 1);
  return { authA, authB };
}

test('El API local exige sesión y rechaza orígenes ajenos', async t => {
  const core = await fixture(t);
  const noToken = await fetch(`${core.origin}/api/state`); assert.equal(noToken.status, 401);
  const crossOrigin = await fetch(`${core.origin}/api/state`, { headers: { authorization: `Bearer ${core.ownerToken}`, origin: 'https://untrusted.invalid' } }); assert.equal(crossOrigin.status, 403);
  const result = await fetch(`${core.origin}/api/state`, { headers: { authorization: `Bearer ${core.ownerToken}` } }); assert.equal(result.status, 200);
  const state = await result.json(); assert.equal(state.device.id, core.me.id); assert.equal('private' in state.device, false);
});

test('Una publicación crea una copia con nombre original e integridad SHA-256', async t => {
  const core = await fixture(t); const file = await publish(core);
  assert.equal(await fs.readFile(core.storedPath(file), 'utf8'), 'Contenido privado'); assert.equal(file.sha256, digest('Contenido privado')); assert.equal(path.basename(core.storedPath(file)), 'informe.txt');
  const malformed = core.ingest(Readable.from(Buffer.from('incompleto')), { channelId: 'personal', name: 'bad.txt', size: 100 });
  await assert.rejects(malformed, /integridad/); assert.equal(core.state.files.length, 1);
  assert.deepEqual(await fs.readdir(path.join(core.directory, 'tmp')), []);
});

test('No se publica un archivo con hash alterado', async t => {
  const core = await fixture(t);
  await assert.rejects(core.ingest(Readable.from(Buffer.from('abc')), { channelId: 'personal', name: '../x.txt', size: 3, sha256: digest('def') }), /integridad/);
  assert.equal(core.state.files.length, 0);
});

test('Los nombres se normalizan para Windows y macOS', () => {
  assert.equal(safeName('../CON.txt'), '.._CON.txt'); assert.equal(safeName('NUL.txt'), '_NUL.txt'); assert.equal(safeName('a\\b/c?.txt'), 'a_b_c_.txt'); assert.equal(safeName('...'), 'archivo');
});

test('El autenticador rechaza códigos inválidos y su reutilización', async t => {
  const secret = createTotp(); const code = totp(secret).generate(); const step = verifyTotp(secret, code);
  assert.ok(Number.isInteger(step)); assert.equal(verifyTotp(secret, code, step), null); assert.equal(verifyTotp(secret, 'abcdef'), null);
  const core = await fixture(t); await assert.rejects(core.action('agent.create', {}), /segundo factor/);
  await unlock(core); await assert.rejects(core.action('security.confirm', { code: '123456' }), /venció/);
});

test('Los enlaces locales cortos nacen de solo lectura y solo exponen los archivos elegidos', async t => {
  const core = await fixture(t); const file = await publish(core); const privateFile = await publish(core, 'No compartir', 'privado.txt');
  const share = await core.action('share.create', { fileIds: [file.id] });
  assert.equal(share.permission, 'read');
  assert.equal(core.state.shares[0].expiresAt - core.state.shares[0].createdAt, 15 * 60000);
  assert.equal(core.snapshot().security.enabled, false);
  const page = await guest(share.url); assert.equal(page.status, 200); assert.match(page.text, /informe.txt/); assert.doesNotMatch(page.text, /privado.txt/);
  const download = await guest(`${share.url}/${file.id}`); assert.equal(download.status, 200); assert.equal(download.text, 'Contenido privado');
  assert.equal((await guest(`${share.url}/${privateFile.id}`)).status, 403);
  assert.equal(JSON.stringify(core.snapshot()).includes(new URL(share.url).pathname.split('/').pop()), false);
  assert.equal(core.state.shares[0].downloads, 1);
});

test('Revocar y vencer impide abrir el enlace y descargar', async t => {
  const core = await fixture(t); const file = await publish(core); const auth = await unlock(core);
  const a = await core.action('share.create', { fileIds: [file.id] }, auth); await core.action('share.revoke', { id: a.id }); assert.equal((await guest(`${a.url}/${file.id}`)).status, 410);
  const b = await core.action('share.create', { fileIds: [file.id] }, auth); core.state.shares.find(s => s.id === b.id).expiresAt = Date.now() - 1;
  assert.equal((await guest(b.url)).status, 410);
});

test('Eliminar un archivo revoca los enlaces que lo incluían', async t => {
  const core = await fixture(t); const file = await publish(core); const auth = await unlock(core); const share = await core.action('share.create', { fileIds: [file.id] }, auth);
  await core.action('file.remove', { id: file.id }); assert.equal((await guest(share.url)).status, 410); assert.equal(core.state.files.length, 0);
});

test('Los permisos MCP se aplican a cada canal y se revocan', async t => {
  const core = await fixture(t); const auth = await unlock(core); const other = await core.action('channel.create', { name: 'Privado' });
  const grant = await core.action('agent.create', { name: 'Asistente', channelIds: ['personal'], allowMessages: true }, auth);
  const call = async (action, payload = {}) => fetch(`${core.origin}/api/mcp`, { method: 'POST', headers: { authorization: `Bearer ${grant.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ action, payload }) });
  const channels = await (await call('list_channels')).json(); assert.equal(channels.length, 1); assert.equal(channels[0].id, 'personal');
  assert.equal((await call('list_files', { channelId: other.id })).status, 403);
  assert.equal((await call('send_message', { channelId: 'personal', text: 'Una nota' })).status, 200);
  assert.equal((await call('device.rename', { name: 'Intrusión' })).status, 403);
  await core.action('agent.revoke', { id: grant.id }); assert.equal((await call('list_channels')).status, 401);
});

test('MCP solo importa archivos dentro de sus raíces y bloquea symlinks de escape', async t => {
  const core = await fixture(t); const auth = await unlock(core); const root = path.join(core.directory, 'autorizada'); await fs.mkdir(root);
  const outside = path.join(core.directory, 'secreto.txt'); await fs.writeFile(outside, 'SECRETO'); await fs.writeFile(path.join(root, 'permitido.txt'), 'Compartible'); await fs.symlink(outside, path.join(root, 'escape.txt'));
  const grant = await core.action('agent.create', { name: 'Importador', channelIds: ['personal'], allowPublish: true, roots: [root] }, auth); const agent = core.state.agents.find(a => a.id === grant.id);
  const file = await core.agentAction(agent, 'publish_file', { channelId: 'personal', path: path.join(root, 'permitido.txt') }); assert.equal(await fs.readFile(core.storedPath(file), 'utf8'), 'Compartible');
  await assert.rejects(core.agentAction(agent, 'publish_file', { channelId: 'personal', path: outside }), /fuera/);
  await assert.rejects(core.agentAction(agent, 'publish_file', { channelId: 'personal', path: path.join(root, 'escape.txt') }), /fuera/);
});

test('Un agente solo solicita un enlace; la creación requiere aprobación humana', async t => {
  const core = await fixture(t); const auth = await unlock(core); const file = await publish(core);
  const grant = await core.action('agent.create', { name: 'Asistente', channelIds: ['personal'], allowShareRequests: true }, auth); const agent = core.state.agents.find(a => a.id === grant.id);
  const result = await core.agentAction(agent, 'create_share', { fileIds: [file.id], minutes: 15 }); assert.equal(result.status, 'requires_human_approval'); assert.equal(core.state.shares.length, 0);
  await assert.rejects(core.action('approval.accept', { id: result.approvalId }), /autenticador/);
  const share = await core.action('approval.accept', { id: result.approvalId }, auth); assert.ok(share.url); assert.equal(core.state.shares.length, 1); assert.equal(core.state.approvals.length, 0);
});

test('Dos instancias se vinculan con el mismo código y transfieren un archivo íntegro', async t => {
  const a = await fixture(t); const b = await fixture(t); await pair(a, b);
  const file = await publish(a, 'Archivo real entre instancias', 'envio.txt'); const outgoing = await a.action('transfer.send', { fileId: file.id, peerId: b.me.id });
  await waitFor(() => [...b.transfers.values()].some(t => t.direction === 'in'));
  const incoming = [...b.transfers.values()][0];
  if (incoming.status === 'pending') {
    await b.action('transfer.accept', { id: incoming.id });
  }
  await waitFor(() => a.transfers.get(outgoing.id).status === 'completed' || a.transfers.get(outgoing.id).status === 'failed');
  assert.equal(a.transfers.get(outgoing.id).status, 'completed', a.transfers.get(outgoing.id).error); assert.equal(incoming.status, 'completed');
  const received = b.state.files[0]; assert.equal(received.sha256, file.sha256); assert.equal(await fs.readFile(b.storedPath(received), 'utf8'), 'Archivo real entre instancias');
});

test('Un equipo no aprobado no puede enviar mensajes y uno revocado pierde acceso', async t => {
  const a = await fixture(t); const b = await fixture(t);
  const peer = { ...a.me, host: '127.0.0.1' };
  await assert.rejects(requestPeer(peer, '/peer/message', { identity: b.identity, method: 'POST', body: { text: 'No autorizado' } }), /no aprobado/);
  await pair(a, b);
  await requestPeer(peer, '/peer/message', { identity: b.identity, method: 'POST', body: { text: 'Autorizado' } }); assert.equal(a.state.messages[0].text, 'Autorizado');
  await a.action('device.revoke', { id: b.me.id });
  await assert.rejects(requestPeer(peer, '/peer/message', { identity: b.identity, method: 'POST', body: { text: 'Revocado' } }), /no aprobado/);
});

test('Las solicitudes firmadas no admiten repetición ni cuerpos alterados', async t => {
  const a = await fixture(t); const b = await fixture(t); await pair(a, b);
  const timestamp = Date.now().toString(); const nonce = token(); const hash = digest(JSON.stringify({ text: 'original' }));
  const headers = { 'x-via-device': b.me.id, 'x-via-time': timestamp, 'x-via-nonce': nonce, 'x-via-hash': hash, 'x-via-signature': signature(b.identity.private.signingKey, `POST\n/peer/message\n${timestamp}\n${nonce}\n${hash}`) };
  const peer = { ...a.me, host: '127.0.0.1' };
  await assert.rejects(requestPeer(peer, '/peer/message', { method: 'POST', body: { text: 'alterado' }, headers }), /modificada/);
  await assert.rejects(requestPeer(peer, '/peer/message', { method: 'POST', body: { text: 'original' }, headers }), /repetida/);
});

test('Cambiar la identidad cambia el código de comparación', async t => {
  const a = await fixture(t); const b = await fixture(t); const nonce = token();
  assert.equal(pairCode(a.me, b.me, nonce), pairCode(b.me, a.me, nonce));
  assert.notEqual(pairCode(a.me, b.me, nonce), pairCode({ ...a.me, id: 'otra-identidad' }, b.me, nonce));
});

test('El servidor MCP stdio real lista herramientas y respeta su credencial', async t => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const { fileURLToPath } = await import('node:url');
  const core = await fixture(t); const auth = await unlock(core);
  const grant = await core.action('agent.create', { name: 'Cliente de prueba', channelIds: ['personal'] }, auth);
  const client = new Client({ name: 'via-integration-test', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.env.VIA_MCP_COMMAND || process.execPath, args: [process.env.VIA_MCP_SCRIPT || fileURLToPath(new URL('../app/mcp.js', import.meta.url)), '--data-dir', core.directory], env: { VIA_MCP_TOKEN: grant.token, ...(process.env.VIA_MCP_COMMAND ? { ELECTRON_RUN_AS_NODE: '1' } : {}) }, stderr: 'pipe' });
  t.after(() => client.close());
  await client.connect(transport);
  const tools = await client.listTools(); assert.ok(tools.tools.length >= 5);
  const result = await client.callTool({ name: 'list_channels', arguments: {} }); assert.equal(JSON.parse(result.content[0].text)[0].id, 'personal');
  const denied = await client.callTool({ name: 'send_message', arguments: { channelId: 'personal', text: 'Sin permiso' } }); assert.equal(denied.isError, true);
  await core.action('agent.revoke', { id: grant.id });
  const revoked = await client.callTool({ name: 'list_channels', arguments: {} }); assert.equal(revoked.isError, true);
});

test('La revocación corta una descarga que está en curso', async t => {
  const core = await fixture(t); const auth = await unlock(core);
  const file = await core.ingest(Readable.from(Buffer.alloc(32 * 1024 * 1024, 1)), { channelId: 'personal', name: 'grande.bin', size: 32 * 1024 * 1024 });
  const share = await core.action('share.create', { fileIds: [file.id], minutes: 15 }, auth);
  const url = new URL(`${share.url}/${file.id}`); url.hostname = '127.0.0.1';
  await new Promise((resolve, reject) => {
    const req = https.get(url, { rejectUnauthorized: false }, res => {
      res.once('data', async () => {
        res.pause();
        try {
          const responses = [...core.activeDownloads.get(share.id)];
          await core.action('share.revoke', { id: share.id });
          assert.equal(core.activeDownloads.has(share.id), false);
          assert.ok(responses.every(response => response.destroyed));
          res.destroy(); resolve();
        } catch (error) { reject(error); }
      });
      res.on('error', () => {});
    }); req.on('error', reject);
  });
});

test('Cancelar una oferta entrante impide que empiece a enviarse', async t => {
  const a = await fixture(t); const b = await fixture(t); await pair(a, b);
  await b.action('chat.preferences', { peerId: a.me.id, autoReceiveFiles: false });
  const file = await publish(a);
  const out = await a.action('transfer.send', { fileId: file.id, peerId: b.me.id });
  await waitFor(() => b.transfers.size > 0); const incoming = [...b.transfers.values()][0];
  await b.action('transfer.cancel', { id: incoming.id });
  await waitFor(() => a.transfers.get(out.id).status === 'failed'); assert.equal(b.state.files.length, 0);
});

test('Static files are served from the allowlist only, without opening other paths', async t => {
  const core = await fixture(t);
  const tokens = await fetch(`${core.origin}/tokens.css`);
  assert.equal(tokens.status, 200);
  assert.equal(tokens.headers.get('content-type'), 'text/css');
  for (const route of ['/fonts/dm-sans-latin-wght-normal.woff2', '/brand/../../package.json', '/v2/../../package.json', '/package.json']) {
    assert.equal((await fetch(`${core.origin}${route}`)).status, 404, route);
  }
});

test('El QR del autenticador puede identificar cada equipo por su nombre', () => {
  const secret = createTotp();
  const pc = totp(secret, 'PC Windows');
  const mac = totp(secret, 'Mac de Fede');
  assert.notEqual(pc.toString(), mac.toString());
  assert.equal(pc.generate(), mac.generate());
  assert.equal(pc.label, 'PC Windows');
});

test('No se puede conceder escritura y compartir más de una hora exige segundo factor', async t => {
  const core = await fixture(t); const file = await publish(core);
  await assert.rejects(core.action('share.create', { fileIds: [file.id], permission: 'write' }), /solo pueden descargar/);
  await assert.rejects(core.action('share.create', { fileIds: [file.id], minutes: 240 }), /segundo factor/);
  const share = await core.action('share.create', { fileIds: [file.id] });
  await assert.rejects(core.action('share.update', { id: share.id, minutes: 15, permission: 'write' }), /solo pueden descargar/);
  await assert.rejects(core.action('share.update', { id: share.id, minutes: 240 }), /segundo factor/);
  const auth = await unlock(core); await core.action('share.update', { id: share.id, minutes: 240 }, auth);
  assert.ok(core.state.shares[0].expiresAt - Date.now() > 239 * 60000);
});

test('El destinatario invitado no puede subir, cambiar ni borrar archivos', async t => {
  const core = await fixture(t); const file = await publish(core); const share = await core.action('share.create', { fileIds: [file.id] });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const status = await new Promise((resolve, reject) => {
      const url = new URL(`${share.url}/${file.id}`); url.hostname = '127.0.0.1';
      const req = https.request(url, { rejectUnauthorized: false, method }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }); req.on('error', reject); req.end();
    });
    assert.equal(status, 405);
  }
  assert.equal((await guest(`${share.url}/${file.id}`)).text, 'Contenido privado');
});

test('Acortar la duración conserva el enlace y un acceso revocado no se puede reactivar', async t => {
  const core = await fixture(t); const file = await publish(core); const share = await core.action('share.create', { fileIds: [file.id], minutes: 60 });
  await core.action('share.update', { id: share.id, minutes: 1 }); assert.equal((await guest(share.url)).status, 200);
  assert.ok(core.state.shares[0].expiresAt - Date.now() <= 60000);
  await core.action('share.revoke', { id: share.id }); await assert.rejects(core.action('share.update', { id: share.id, minutes: 15 }), /no está activo/);
});

test('Un vinculado responde sin anuncios multicast y sigue visible al desconectarse', async t => {
  const a = await fixture(t), b = await fixture(t); await pair(a, b);
  await a.probePeer(b.me.id, true);
  assert.equal(a.nearby.size, 0);
  assert.equal(a.snapshot().devices[0].online, true);
  assert.equal(a.snapshot().devices[0].connection, 'online');
  const peer = a.state.peers[0]; peer.port = 1;
  await a.probePeer(peer.id, true);
  assert.equal(a.snapshot().devices.length, 1);
  assert.equal(a.snapshot().devices[0].online, false);
  assert.equal(a.snapshot().devices[0].connection, 'offline');
  assert.match(a.snapshot().devices[0].connectionError, /Sin respuesta/);
});

test('Una dirección descubierta debe comprobar identidad antes de actualizar al vinculado', async t => {
  const a = await fixture(t), b = await fixture(t), impostor = await fixture(t); await pair(a, b);
  const peer = a.state.peers[0], savedPort = peer.port;
  a.nearby.set(peer.id, { ...peer, host: '127.0.0.1', port: impostor.peerPort, seenAt: Date.now() });
  await a.probePeer(peer.id, true);
  assert.equal(a.snapshot().devices[0].online, false);
  assert.equal(peer.port, savedPort);
  a.nearby.set(peer.id, { ...peer, host: '127.0.0.1', port: b.peerPort, seenAt: Date.now() });
  await a.probePeer(peer.id, true);
  assert.equal(a.snapshot().devices[0].online, true);
});

test('Enviar a un equipo sin respuesta produce un estado fallido visible', async t => {
  const a = await fixture(t), b = await fixture(t); await pair(a, b);
  a.state.peers[0].port = 1;
  const file = await publish(a, 'Prueba sin destinatario', 'sin-respuesta.txt');
  const outgoing = await a.action('transfer.send', { fileId: file.id, peerId: b.me.id });
  await waitFor(() => a.transfers.get(outgoing.id).status === 'failed');
  assert.match(a.transfers.get(outgoing.id).error, /(?:No se pudo conectar|sin conexión)/);
});

test('Renovar TLS exige una firma de la identidad vinculada y el pin anterior exacto', async t => {
  const a = await fixture(t), b = await fixture(t), renewed = await fixture(t); await pair(a, b);
  const old = a.state.peers[0].cert;
  const crypto = await import('node:crypto');
  const previous = digest(new crypto.X509Certificate(old).raw), current = digest(new crypto.X509Certificate(renewed.me.cert).raw);
  renewed.identity.public.id = b.me.id;
  renewed.identity.public.publicKey = b.me.publicKey;
  renewed.identity.public.tlsRotation = { previous, signature: 'invalid' };
  a.nearby.set(b.me.id, { host: '127.0.0.1', port: renewed.peerPort, seenAt: Date.now() });
  await a.probePeer(b.me.id, true);
  assert.equal(a.state.peers[0].cert, old);
  renewed.identity.public.tlsRotation.signature = signature(b.identity.private.signingKey, `fyu-tls-rotation-v1\n${b.me.id}\n${previous}\n${current}`);
  await a.probePeer(b.me.id, true);
  assert.equal(a.snapshot().devices[0].online, true);
  assert.equal(a.state.peers[0].cert, renewed.me.cert);
});

async function downloadAs(core, client, route) {
  const time = Date.now().toString(), nonce = token(), hash = digest('');
  const headers = { 'x-via-device': client.me.id, 'x-via-time': time, 'x-via-nonce': nonce, 'x-via-hash': hash, 'x-via-signature': signature(client.identity.private.signingKey, `GET\n${route}\n${time}\n${nonce}\n${hash}`) };
  return await new Promise((resolve, reject) => {
    const request = https.get({host:'127.0.0.1',port:core.peerPort,path:route,ca:core.me.cert,checkServerIdentity:()=>undefined,headers}, response => {
      const chunks=[];response.on('data',c=>chunks.push(c));response.on('end',()=>resolve({status:response.statusCode,body:Buffer.concat(chunks)}));response.on('error',reject);
    });request.on('error',reject);
  });
}

test('El receptor consulta y acepta una copia sin conexión entrante al móvil', async t => {
  const a=await fixture(t), b=await fixture(t); await pair(a,b);
  const peer={...a.me,host:'127.0.0.1'};
  assert.deepEqual((await requestPeer(peer,'/peer/inbox',{identity:b.identity})).offers,[]);
  const file=await publish(a,'Vía P2P por conexión iniciada desde Android','receptor.txt');
  const result=await a.action('transfer.send',{fileId:file.id,peerId:b.me.id});
  assert.equal(a.transfers.get(result.id).mode,'pull');
  assert.equal(a.snapshot().devices[0].online,true);
  const offers=(await requestPeer(peer,'/peer/inbox',{identity:b.identity})).offers;
  assert.equal(offers.length,1);assert.equal(offers[0].id,result.id);
  await assert.rejects(requestPeer(peer,`/peer/outbox/${result.id}/receipt`,{identity:b.identity,method:'POST',body:{sha256:file.sha256}}),/verificada/);
  const download=await downloadAs(a,b,`/peer/outbox/${result.id}`);
  assert.equal(download.status,200);assert.equal(digest(download.body),file.sha256);
  await waitFor(() => a.transfers.get(result.id).status === 'verifying');
  await requestPeer(peer,`/peer/outbox/${result.id}/receipt`,{identity:b.identity,method:'POST',body:{sha256:file.sha256}});
  assert.equal(a.transfers.get(result.id).status,'completed');
  await requestPeer(peer,`/peer/outbox/${result.id}/receipt`,{identity:b.identity,method:'POST',body:{sha256:file.sha256}});
});

test('La recepción iniciada por móvil respeta destinatario, cancelación y desvinculación', async t => {
  const a=await fixture(t), b=await fixture(t), stranger=await fixture(t); await pair(a,b); await pair(a,stranger);
  const peer={...a.me,host:'127.0.0.1'};
  await requestPeer(peer,'/peer/inbox',{identity:b.identity});
  const file=await publish(a,'Solo para el destinatario');
  const offer=await a.action('transfer.send',{fileId:file.id,peerId:b.me.id});
  assert.equal((await downloadAs(a,stranger,`/peer/outbox/${offer.id}`)).status,403);
  assert.equal((await requestPeer(peer,'/peer/inbox',{identity:stranger.identity})).offers.length,0);
  a.cancelTransfer(offer.id);
  assert.equal((await downloadAs(a,b,`/peer/outbox/${offer.id}`)).status,403);
  const next=await a.action('transfer.send',{fileId:file.id,peerId:b.me.id});
  await a.action('device.revoke',{id:b.me.id});
  assert.equal((await downloadAs(a,b,`/peer/outbox/${next.id}`)).status,401);
});

test('La presencia firmada actualiza puerto y TLS sin conceder confianza a otra identidad', async t => {
  const a=await fixture(t), b=await fixture(t), renewed=await fixture(t); await pair(a,b);
  const peer={...a.me,host:'127.0.0.1'}, stored=a.state.peers[0], oldCert=stored.cert;
  const crypto=await import('node:crypto');
  const previous=digest(new crypto.X509Certificate(oldCert).raw), current=digest(new crypto.X509Certificate(renewed.me.cert).raw);
  const info={...b.me,cert:renewed.me.cert,port:renewed.peerPort,tlsRotation:{previous,signature:'incorrecta'}};
  await assert.rejects(requestPeer(peer,'/peer/inbox',{identity:b.identity,method:'POST',body:{peer:info}}),/Renovación/);
  assert.equal(stored.cert,oldCert);
  info.tlsRotation.signature=signature(b.identity.private.signingKey,`fyu-tls-rotation-v1\n${b.me.id}\n${previous}\n${current}`);
  const result=await requestPeer(peer,'/peer/inbox',{identity:b.identity,method:'POST',body:{peer:info}});
  assert.deepEqual(result.offers,[]);assert.equal(stored.cert,renewed.me.cert);assert.equal(stored.port,renewed.peerPort);
  await assert.rejects(requestPeer(peer,'/peer/inbox',{identity:b.identity,method:'POST',body:{peer:{...info,publicKey:renewed.me.publicKey}}}),/identidad/);
});
