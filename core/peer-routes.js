import fs from 'node:fs';
import crypto from 'node:crypto';
import { id, token, digest, equal, pairCode, verifySignature } from './identity.js';
import { safeName, fail, json, readJson, esc, cleanText } from './http-utils.js';
import { openEphemeralSecret } from './ephemeral-secrets.js';
import { cleanRemotePeer } from './peer-trust.js';

const MAX_FILE = 5 * 1024 ** 3;

export function renderGuestPage(wordmark, title, body) {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Vía · Archivos compartidos</title><style>*{box-sizing:border-box}body{margin:0;background:#101413;color:#f1f5ed;font:16px system-ui;padding:24px 20px}main{max-width:680px;margin:32px auto}header{font-weight:800;color:#d5ff5f;letter-spacing:-1.5px;font-size:34px}header svg{display:block;width:100px;height:68px}h1{font-size:clamp(30px,7vw,42px);line-height:1.2;letter-spacing:-1.4px;margin-top:32px}p{line-height:1.6;color:#bac6b6}.file{display:flex;justify-content:space-between;align-items:center;background:#191f1c;border:1px solid #3b4940;padding:20px;border-radius:16px;text-decoration:none;color:#f1f5ed;margin:14px 0;gap:18px;overflow-wrap:anywhere;transition:background .16s,transform .16s}.file:hover{background:#293324;transform:translateY(-2px)}.file:focus-visible{outline:2px solid #d5ff5f;outline-offset:4px}.file:active{transform:none}.file small{display:block;margin-top:8px}small{color:#acbca5;line-height:1.8;font-size:13px}b{color:#15200d;background:#d5ff5f;border-radius:10px;padding:13px 16px;font-size:16px;white-space:nowrap}.guest-permissions{display:flex;gap:10px;flex-wrap:wrap;margin:25px 0}.guest-permissions span{background:#26351c;border:1px solid #435235;color:#d5ff91;border-radius:25px;padding:9px 13px;font-size:14px}@media(max-width:480px){.file{align-items:stretch;flex-direction:column}b{text-align:center}}@media(prefers-reduced-motion:reduce){*{transition:none!important}}</style><main><header>${wordmark}</header><h1>${title}</h1>${body}</main></html>`;
}

export async function serveManagedFile(core, req, res, file, share) {
  if (req.method !== 'GET') fail('Método no permitido.', 405);
  let start = 0; let end = file.size - 1; let status = 200;
  if (req.headers.range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!match) fail('Rango no admitido.', 416);
    start = Number(match[1]); end = match[2] ? Number(match[2]) : end; status = 206;
    if (start > end || end >= file.size) fail('Rango inválido.', 416);
  }
  const headers = { 'content-type': 'application/octet-stream', 'content-length': Math.max(0, end - start + 1), 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' };
  if (status === 206) headers['content-range'] = `bytes ${start}-${end}/${file.size}`;
  res.writeHead(status, headers);
  const stream = fs.createReadStream(core.storedPath(file), file.size ? { start, end } : {});
  if (share) {
    const downloads = core.activeDownloads.get(share.id) || new Set(); downloads.add(res); core.activeDownloads.set(share.id, downloads);
    res.on('close', () => { stream.destroy(); downloads.delete(res); });
    res.on('finish', () => { if (status === 200) { share.downloads++; core.save(); } });
  } else res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy()); stream.pipe(res);
}

export async function handlePeerRequest(core, req, res) {
  const url = new URL(req.url, 'https://via.local');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if (url.pathname.startsWith('/s/')) {
    if (req.method !== 'GET') fail('Método no permitido.', 405);
    core.rate(`guest:${req.socket.remoteAddress}`, 120);
    const [, , secret, resourceId] = url.pathname.split('/');
    const share = core.state.shares.find(s => equal(s.tokenHash, digest(secret || '')));
    if (!share || share.revokedAt || share.expiresAt < Date.now()) {
      res.writeHead(410, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(core.guestPage('Este enlace ya no está disponible', '<p>El permiso venció o fue revocado. Pedile un enlace nuevo a quien lo compartió.</p>'));
    }
    if (resourceId) { if (!share.fileIds.includes(resourceId)) fail('Archivo no autorizado.', 403); return core.serveFile(req, res, core.resource(resourceId), share); }
    const list = share.fileIds.map(fileId => core.resource(fileId)).map(file => `<a class="file" href="/s/${esc(secret)}/${file.id}"><span>${esc(file.name)}<small>${file.size < 1024 ? `${file.size} B` : file.size < 1024 ** 2 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1024 ** 2).toFixed(1)} MB`}</small></span><b>Descargar ↓</b></a>`).join('');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(core.guestPage('Tenés archivos para descargar', `<div class="guest-permissions"><span>↓ Solo descargar</span><span>◷ Vence en ${Math.max(1, Math.ceil((share.expiresAt - Date.now()) / 60000))} min</span></div><p>Elegí un archivo y descargalo. No necesitás instalar Vía ni crear una cuenta.</p>${list}<small>Solo tenés acceso a estos archivos. El anfitrión debe seguir encendido y conectado.${share.access === 'internet' ? ' Enlace externo con HTTPS mediante Cloudflare.' : ' Conectate a su misma red.'}</small><details><summary>Ver origen y detalles</summary><p>Compartido desde ${esc(core.me.name)} · Solo lectura · Acceso temporal.</p></details>`));
  }
  if (url.pathname.startsWith('/c/')) {
    if (req.method !== 'GET') fail('Método no permitido.', 405);
    core.rate(`guest-chan:${req.socket.remoteAddress}`, 120);
    const [, , channelTok, resourceId] = url.pathname.split('/');
    const chan = core.state.channels.find(c => !c.remote && c.visibility === 'public' && c.publicToken && equal(digest(c.publicToken), digest(channelTok || '')));
    if (!chan) {
      res.writeHead(410, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(core.guestPage('Canal privado o no disponible', '<p>Este canal pasó a privado, renovó su enlace o fue eliminado.</p>'));
    }
    const perms = chan.defaultPermissions || {};
    if (perms.canRead === false) {
      res.writeHead(403, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(core.guestPage('Acceso restringido', '<p>El anfitrión restringió la lectura pública de este canal.</p>'));
    }
    const chanFiles = core.state.files.filter(f => f.channelId === chan.id);
    if (resourceId) {
      if (perms.canDownloadFiles === false) fail('Las descargas están desactivadas en este canal público.', 403);
      const file = chanFiles.find(f => f.id === resourceId);
      if (!file) fail('Archivo no encontrado en el canal.', 404);
      return core.serveFile(req, res, file);
    }
    const notes = core.state.messages.filter(m => m.channelId === chan.id).slice(-25).reverse();
    const notesHtml = notes.length
      ? notes.map(m => `<div class="file" style="display:block;"><strong>${esc(m.author || core.me.name)}</strong><p style="margin:6px 0 0;">${esc(m.text)}</p></div>`).join('')
      : '<p>Todavía no hay mensajes en este canal público.</p>';
    const filesHtml = perms.canDownloadFiles === false
      ? '<p>Descarga de archivos desactivada por el anfitrión.</p>'
      : chanFiles.map(file => `<a class="file" href="/c/${esc(channelTok)}/${file.id}"><span>${esc(file.name)}<small>${file.size < 1024 ? `${file.size} B` : file.size < 1024 ** 2 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1024 ** 2).toFixed(1)} MB`}</small></span><b>Descargar ↓</b></a>`).join('');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(core.guestPage(`Canal público · ${esc(chan.name)}`, `<div class="guest-permissions"><span>🌐 Público</span><span>${perms.canDownloadFiles === false ? 'Solo lectura' : '↓ Descargas habilitadas'}</span></div>${chan.description ? `<p>${esc(chan.description)}</p>` : ''}${filesHtml}${notesHtml}`));
  }
  if (req.method === 'GET' && url.pathname === '/peer/info') {
    core.rate(`info:${req.socket.remoteAddress}`, 30);
    return json(res, 200, {
      ...core.me,
      encryptionKey: core.x25519.publicKey,
      updates: {
        android: core.updateRelease ? { versionName: core.updateRelease.versionName, sha256: core.updateRelease.sha256, size: core.updateRelease.size, notes: core.updateRelease.notes } : null
      }
    });
  }
  if (req.method === 'POST' && url.pathname === '/peer/pair') {
    core.rate(`pair:${req.socket.remoteAddress}`, 5);
    if (core.incomingPair.size >= 20) fail('Hay demasiadas solicitudes pendientes.', 429);
    const p = await readJson(req); core.validatePeer(p.peer);
    if (!core.sameNetwork(p.peer)) fail('Este equipo es de otra red (real o de pruebas): no se vincula.', 403);
    if (p.peer.id === core.me.id || typeof p.nonce !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(p.nonce)) fail('Solicitud inválida.');
    if (p.invitation !== undefined) {
      if (typeof p.invitation !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(p.invitation)) fail('Invitación inválida.', 403);
      const key = digest(p.invitation);
      if ((core.pairInvites.get(key) || 0) <= Date.now()) fail('El QR venció o ya se usó. Generá otro.', 410);
      core.pairInvites.delete(key);
    }
    let trusted;
    try { trusted = cleanRemotePeer(p.peer, core.state.peers); } catch (e) { fail(e.message, e.status || 400); }
    const peer = {
      ...trusted,
      name: cleanText(p.peer.name, 60),
      chatAlias: p.peer.chatAlias ? cleanText(p.peer.chatAlias, 101) : undefined,
      chatIdentity: p.peer.chatIdentity || undefined,
      host: req.socket.remoteAddress.replace('::ffff:', '')
    };
    const pairing = { id: token(), peer, code: pairCode(core.me, peer, p.nonce), status: 'pending', expiresAt: Date.now() + 10 * 60000 };
    core.incomingPair.set(pairing.id, pairing);
    core.persistPairs?.();
    core.emit('incoming', { kind: 'pair', id: pairing.id, title: 'Nuevo dispositivo', body: `${peer.name} quiere vincularse.` });
    return json(res, 200, { id: pairing.id, expiresAt: pairing.expiresAt });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/peer/pair/')) {
    core.rate(`pair-status:${req.socket.remoteAddress}`, 100);
    const pair = core.incomingPair.get(url.pathname.split('/').pop()); if (!pair || pair.expiresAt < Date.now()) fail('Solicitud vencida.', 410);
    return json(res, 200, { status: pair.status });
  }
  const peer = core.authenticatePeer(req);
  if (req.method === 'GET' && url.pathname === '/peer/updates/android') { core.rate(`update-check:${peer.id}`, 30); return json(res, 200, { release: await core.updates.current() }); }
  if (req.method === 'GET' && /^\/peer\/updates\/android\/[a-f0-9]{64}\.apk$/.test(url.pathname)) { core.rate(`update-download:${peer.id}`, 6); return core.updates.serve(req, res, url.pathname.split('/').pop().slice(0, -4)); }
  if (req.method === 'GET' && url.pathname === '/peer/inbox') {
    const offers = [...core.transfers.values()].filter(t => t.peerId === peer.id && t.mode === 'pull' && t.status === 'pending' && t.expiresAt > Date.now()).map(t => ({ id: t.id, name: t.name, size: t.size, sha256: core.resource(t.fileId).sha256, expiresAt: t.expiresAt }));
    return json(res, 200, {
      offers,
      remoteSetup: core.remoteSetup.offers(peer.id),
      messages: core.chat.pending(peer.id),
      receipts: core.chat.receipts(peer.id),
      alias: core.chat.alias(),
      updates: {
        android: core.updateRelease
      }
    });
  }
  if (req.method === 'GET' && /^\/peer\/outbox\/[^/]+$/.test(url.pathname)) {
    const transfer = core.transfers.get(url.pathname.split('/').pop());
    if (!transfer || transfer.peerId !== peer.id || transfer.mode !== 'pull' || transfer.status !== 'pending' || transfer.expiresAt < Date.now()) fail('Envío no autorizado.', 403);
    if (req.headers.range) fail('Esta transferencia no admite rangos.', 416);
    const file = core.resource(transfer.fileId);
    transfer.status = 'transferring'; transfer.bytes = 0;
    const controller = core.controllers.get(transfer.id);
    const abort = () => res.destroy(); controller?.signal.addEventListener('abort', abort, { once: true });
    const stream = fs.createReadStream(core.storedPath(file));
    stream.on('data', chunk => { transfer.bytes += chunk.length; });
    res.on('finish', () => { if (transfer.status === 'transferring') { transfer.status = 'verifying'; transfer.expiresAt = Date.now() + 120000; } });
    res.on('close', () => { stream.destroy(); controller?.signal.removeEventListener('abort', abort); if (transfer.status === 'transferring') { transfer.status = 'failed'; transfer.error = 'La conexión se interrumpió antes de entregar el archivo.'; } });
    stream.on('error', () => res.destroy());
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': file.size, 'cache-control': 'no-store' }); stream.pipe(res); return;
  }
  if (req.method === 'POST' && url.pathname.startsWith('/peer/channels/upload/')) return core.channels.upload(req, res, url, peer, json);
  if (req.method === 'POST' && url.pathname.startsWith('/peer/upload/')) {
    const transfer = core.transfers.get(url.pathname.split('/').pop());
    if (!transfer || transfer.peerId !== peer.id || transfer.status !== 'accepted' || transfer.expiresAt < Date.now()) fail('Transferencia no autorizada.', 403);
    if (req.headers['x-via-hash'] !== transfer.sha256 || Number(req.headers['content-length']) !== transfer.size) fail('El archivo no coincide con la autorización.', 403);
    transfer.status = 'transferring'; transfer.bytes = 0;
    const abort = new AbortController(); core.controllers.set(transfer.id, abort);
    abort.signal.addEventListener('abort', () => req.destroy(), { once: true });
    try {
      const result = await core.ingest(req, { channelId: 'personal', name: transfer.name, size: transfer.size, sha256: transfer.sha256, author: peer.name, onProgress: bytes => { transfer.bytes = bytes; } });
      Object.assign(core.resource(result.id), { receivedFrom: peer.name, receivedFromId: peer.id, receivedAt: Date.now(), transferId: transfer.id, autoReceived: transfer.autoReceived===true }); core.save(); transfer.status = 'completed'; transfer.fileId = result.id; core.emit('incoming', { kind: 'download', id: result.id, title: 'Archivo recibido', body: result.name }); return json(res, 200, { ok: true });
    } catch (error) { transfer.status = transfer.status === 'cancelled' ? 'cancelled' : 'failed'; transfer.error = error.message;
      if (['EHOSTUNREACH', 'ENETUNREACH', 'ECONNREFUSED', 'ETIMEDOUT'].includes(error.code)) transfer.error = 'No se pudo conectar con el equipo. Abrí Vía allí y revisá el Wi-Fi, el permiso de red local y el firewall.'; throw error; }
    finally { core.controllers.delete(transfer.id); }
  }
  let p = {};
  if (req.method === 'POST') { p = await readJson(req); if (!equal(req.bodyDigest, req.headers['x-via-hash'])) fail('La solicitud fue modificada.', 403); }
  if (req.method === 'POST' && url.pathname === '/peer/coordination') { core.rate(`coordination:${peer.id}`, 60); return json(res, 200, core.coordination.receive(peer, p)); }
  if (req.method === 'POST' && /^\/peer\/outbox\/[^/]+\/(receipt|reject)$/.test(url.pathname)) {
    const parts = url.pathname.split('/'), transfer = core.transfers.get(parts[3]);
    if (!transfer || transfer.peerId !== peer.id || transfer.mode !== 'pull' || (transfer.expiresAt < Date.now() && !['transferring', 'verifying', 'completed'].includes(transfer.status))) fail('Envío no autorizado.', 403);
    if (parts[4] === 'reject') { core.cancelTransfer(transfer.id); return json(res, 200, { ok: true }); }
    if (!['transferring', 'verifying', 'completed'].includes(transfer.status) || !equal(p.sha256, core.resource(transfer.fileId).sha256)) fail('Recepción no verificada.', 403);
    if (transfer.status !== 'completed') { transfer.status = 'completed'; core.controllers.delete(transfer.id); core.resource(transfer.fileId).lastSent = { peerName: peer.name, at: Date.now() }; core.audit('Archivo enviado', `${transfer.name} → ${peer.name}`); }
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/peer/inbox') {
    const info = p.peer; core.validatePeer(info);
    if (info.id !== peer.id || info.publicKey !== peer.publicKey) fail('La identidad no coincide.', 403);
    if (info.cert !== peer.cert) {
      const previous = digest(new crypto.X509Certificate(peer.cert).raw), current = digest(new crypto.X509Certificate(info.cert).raw);
      if (info.tlsRotation?.previous !== previous || !verifySignature(peer.publicKey, `fyu-tls-rotation-v1\n${peer.id}\n${previous}\n${current}`, info.tlsRotation.signature)) fail('Renovación TLS no autorizada.', 403);
      peer.cert = info.cert; core.audit('Certificado del equipo renovado', peer.name);
    }
    const host = req.socket.remoteAddress.replace('::ffff:', '');
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) peer.host = host;
    peer.port = info.port;
    const offers = [...core.transfers.values()].filter(t => t.peerId === peer.id && t.mode === 'pull' && t.status === 'pending' && t.expiresAt > Date.now()).map(t => ({ id: t.id, name: t.name, size: t.size, sha256: core.resource(t.fileId).sha256, expiresAt: t.expiresAt }));
    return json(res, 200, { offers, remoteSetup: core.remoteSetup.offers(peer.id), messages: core.chat.pending(peer.id), receipts: core.chat.receipts(peer.id), alias: core.chat.alias() });
  }
  if (req.method === 'POST' && /^\/peer\/remote-setup\/(offer|claim|reject)$/.test(url.pathname)) { core.rate(`remote-setup:${peer.id}`, 30); return json(res, 200, core.remoteSetup.handle(peer, url.pathname.split('/').pop(), p)); }
  if (req.method === 'POST' && url.pathname === '/peer/auth/approve-web') {
    const query = String(p.challengeId || p.code || '').trim().toUpperCase();
    const challenge = core.webLoginChallenges.get(query);
    if (!challenge || challenge.expiresAt < Date.now()) fail('El código web expiró o no existe.', 404);
    challenge.status = 'approved';
    challenge.sessionToken = core.ownerToken;
    core.audit('Sesión web autorizada desde teléfono', `${peer.name} · Código ${challenge.code}`);
    return json(res, 200, { ok: true, code: challenge.code });
  }
  if (url.pathname.startsWith('/peer/channels/')) return core.channels.handle(req, res, url, peer, p, json);
  if (req.method === 'POST' && url.pathname === '/peer/message') return json(res, 200, core.chat.receive(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/receipts') return json(res, 200, core.chat.receipt(peer.id, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/delete') return json(res, 200, core.chat.applyRemoteDelete(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/react') return json(res, 200, core.chat.applyRemoteReaction(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/pin') return json(res, 200, core.chat.applyRemotePin(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/decision-answer') return json(res, 200, core.chat.applyRemoteDecisionAnswer(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/approval/offer') return json(res, 200, core.receiveRemoteApprovalOffer(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/approval/resolve') return json(res, 200, await core.applyRemoteApprovalResolution(peer, p));
  if (req.method === 'POST' && url.pathname === '/peer/chat/ack') return json(res, 200, core.chat.delivered(peer.id, p.ids));
  if (req.method === 'POST' && url.pathname === '/peer/chat/backfill') {
    core.rate(`chat-backfill:${peer.id}`, 10);
    return json(res, 200, core.chat.exportHistory(peer.id, p));
  }
  if (req.method === 'POST' && url.pathname === '/peer/secret') {
    const opened = openEphemeralSecret({
      envelope: p,
      expectedRecipientId: core.me.id,
      expectedSenderId: peer.id,
      senderSigningPublicKey: peer.publicKey,
      recipientEncryptionPrivateKey: core.x25519.privateKey,
    });
    const entry = core.secretVault.set(opened.key, opened.value, { fromPeerId: peer.id, fromName: peer.name, ttlSeconds: opened.ttlSeconds });
    core.audit('Secreto E2E recibido en memoria', `${opened.key} ← ${peer.name}`);
    return json(res, 200, { ok: true, key: entry.key, expiresAt: entry.expiresAt });
  }
  if (req.method === 'POST' && url.pathname === '/peer/offer') {
    if (!Number.isSafeInteger(p.size) || p.size < 0 || p.size > MAX_FILE || !/^[a-f0-9]{64}$/.test(p.sha256)) fail('Archivo inválido.');
    if ([...core.transfers.values()].filter(t => t.peerId === peer.id && ['pending', 'accepted', 'transferring'].includes(t.status)).length >= 5) fail('Hay demasiadas transferencias pendientes.', 429);
    const transfer = { id: id(), direction: 'in', peerId: peer.id, peerName: peer.name, name: safeName(p.name), size: p.size, sha256: p.sha256, status: 'pending', bytes: 0, createdAt: Date.now(), expiresAt: Date.now() + 5 * 60000 };
    core.transfers.set(transfer.id, transfer); await core.incomingFile(transfer); return json(res, 200, { id: transfer.id });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/peer/offer/')) {
    const transfer = core.transfers.get(url.pathname.split('/').pop()); if (!transfer || transfer.peerId !== peer.id) fail('Transferencia no encontrada.', 404);
    return json(res, 200, { status: transfer.expiresAt < Date.now() && transfer.status === 'pending' ? 'expired' : transfer.status });
  }
  fail('Ruta no encontrada.', 404);
}
