import { cleanRoomId } from './rooms.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { fileURLToPath } from 'node:url';
import { id, token, digest, createTotp, verifyTotp, totp, signature } from './identity.js';
import { safeName, fail, cleanText, publicPeer } from './http-utils.js';
import { parseViaUri } from './via-uri.js';
import { addressOf } from './remote-crypto.js';
import { REVIEW_GROUPS, REVIEW_ACTIONS, EVERYDAY_ACTIONS, AGENT_ROLES, AGENT_RPM_CHOICES, AGENT_DEFAULT_RPM, assertLive, channelScope, validateReview, publicResult } from './agent-policy.js';

const EMAIL_PAIRING_APPROVAL = Symbol('email pairing approval');

// '@nick' is a person (docs/sync.md). Chat actions take it as is; device actions (files, backfill, checks) go to that
// person's best device (online first); revoking a person removes all of their devices.
const PERSON_CHAT_ACTIONS = new Set(['chat.send', 'chat.read', 'chat.preferences', 'channel.clear', 'preferences.chat-peer', 'peer.message']);

export async function executeOwnerAction(core, action, p, auth) {
  if (p && typeof p === 'object' && core.chat?.devicesOf) {
    if (action === 'device.revoke' && String(p.id || '').startsWith('@')) {
      for (const d of core.chat.devicesOf(p.id)) await executeOwnerAction(core, action, { ...p, id: d.id }, auth);
      delete core.state.chatPreferences[p.id]; core.save(); return {};
    }
    if (String(p.peerId || '').startsWith('@') && !PERSON_CHAT_ACTIONS.has(action)) p = { ...p, peerId: core.chat.bestDevice(p.peerId)?.id || p.peerId };
  }
  switch (action) {
    case 'coordination.policy': { core.requireStepup(auth); const policy = core.coordination.policy(p); core.audit(policy.enabled ? 'Intercambio de trabajo habilitado' : 'Intercambio de trabajo pausado', policy.capability); return policy; }
    case 'update.publish': { core.requireStepup(auth); core.updateRelease = await core.updates.publish(p.manifestPath); core.audit('Actualización Android disponible', `Versión ${core.updateRelease.versionName} · solo equipos vinculados`); return core.updateRelease; }
    case 'update.withdraw': { core.requireStepup(auth); await core.updates.withdraw(); core.updateRelease = null; core.audit('Actualización retirada', 'No se ofrecen nuevas descargas del APK.'); return {}; }
    case 'archive.configure': core.requireStepup(auth); return core.telegramArchive.configure(p.channelId, p.chatId);
    case 'archive.backup': core.requireStepup(auth); return core.telegramArchive.backup(p.channelId);
    case 'archive.export-key': core.requireStepup(auth); return core.telegramArchive.exportKey(p.channelId);
    case 'archive.versions': core.requireStepup(auth); return core.telegramArchive.versions(p.channelId);
    case 'archive.inspect-version': core.requireStepup(auth); return core.telegramArchive.inspectVersion(p.channelId, p.snapshotId);
    case 'archive.restore-version': core.requireStepup(auth); return core.telegramArchive.restoreVersion(p.channelId, p.snapshotId);
    case 'archive.list': core.requireStepup(auth); return core.telegramArchive.list(p.recovery);
    case 'archive.restore': core.requireStepup(auth); return core.telegramArchive.restore(p.recovery, p.snapshotId);
    case 'bridge.configure': core.requireStepup(auth); return core.bridges.configure(p);
    case 'bridge.remove': core.requireStepup(auth); return core.bridges.remove(p);
    case 'bridge.list': return core.bridges.list(p?.channelId || null);
    case 'channel.configure': core.requireTrustedIfSecured(auth); return core.channels.configure(p);
    case 'channel.invite': core.requireStepupIfSecured(auth); return core.channels.inviteMember(p);
    case 'channel.member.update': core.requireStepup(auth); return core.channels.updateMember(p);
    case 'channel.member.remove': core.requireStepup(auth); return core.channels.removeMember(p);
    case 'channel.transferOwnership': core.requireStepup(auth); return core.channels.transferOwnership(p);
    case 'channel.update': {
      const c = core.channel(p.id);
      if (!c.remote && (p.visibility !== undefined || p.defaultPermissions !== undefined || p.rotatePublicToken || c.members?.length)) {
        core.requireStepup(auth);
      } else if (c.remote) {
        core.requireStepup(auth);
      }
      return core.channels.update(p);
    }
    case 'channel.hook.trigger': return core.channels.triggerHook(p);
    case 'channel.delete': {
      const c = core.channel(p.id);
      if (!c.remote && (c.members?.length || c.visibility === 'public' || core.state.files.some(f => f.channelId === c.id))) {
        core.requireStepup(auth);
      }
      return core.channels.remove(p);
    }
    case 'channel.join': return core.channels.joinPublicRemote(p);
    case 'channel.respond': if (p.accept) core.requireTrustedIfSecured(auth); return core.channels.respond(p);
    case 'channel.publish': return core.channels.publish(p);
    case 'channel.download': return core.channels.download(p);
    case 'channel.refresh': { const c = core.channel(p.id); if (c.remote) await core.channels.sync(c); return {}; }
    case 'preferences.chat-peer': {
      if (!core.chat.devicesOf(p.peerId).length) fail('Equipo no vinculado.', 404);
      if (core.state.lastChatPeer !== p.peerId) {
        core.state.lastChatPeer = p.peerId;
        core.save();
      }
      return {};
    }
    case 'preferences.attention': {
      if (typeof p.enabled !== 'boolean') fail('Preferencia inválida.');
      core.state.priorityIncoming = p.enabled; core.save(); core.emit('change'); return {};
    }
    case 'cache.clear': {
      // Settings → "Limpiar caché de vistas previas": saved link previews, thumbnails and cached videos.
      const out = core.mediaCache ? core.mediaCache.clearAll() : { removed: 0 };
      core.linkPreviews?.clear?.();
      return out;
    }
    case 'notifications.test': {
      // Settings → "Probar notificación": the same 'incoming' event a new message raises (app/main.js shows it).
      core.emit('incoming', { kind: 'test', title: 'Vía', body: 'Así te avisamos cuando llega un mensaje.' });
      return { ok: true, shown: core.listenerCount('incoming') > 0 };
    }
    case 'preferences.anonymous': {
      if (typeof p.enabled !== 'boolean') fail('Preferencia inválida.');
      core.state.preferences = { ...(core.state.preferences || {}), allowAnonymousMessages: p.enabled };
      core.save(); core.emit('change');
      core.remoteChat.close(); core.remoteChat.closed = false; core.remoteChat.tick();
      return {};
    }
    case 'preferences.ig-related': {
      if (typeof p.enabled !== 'boolean') fail('Preferencia inválida.');
      core.state.preferences = { ...(core.state.preferences || {}), igRelated: p.enabled };
      core.linkPreviews?.setIgRelatedEnabled?.(p.enabled);
      core.save(); core.emit('change');
      return { igRelated: p.enabled };
    }
    case 'discovery.set': {
      if (typeof p.enabled !== 'boolean') fail('Preferencia inválida.');
      return core.setDiscoveryEnabled(p.enabled);
    }
    case 'nearby.refresh': {
      await core.syncRelayNearby(true);
      return {
        nearby: core.collectNearbyPeers(),
        discovery: { enabled: core.isDiscoveryActive(), status: core.discoveryStatus }
      };
    }
    case 'remote.ensureDefault': {
      if (!core.remoteChat.settings().endpoint && !core.remoteChat.paused) {
        await core.remoteChat.useDefault();
      } else if (core.remoteChat.paused) {
        core.remoteChat.resume();
      } else {
        core.remoteChat.reconnectNow();
      }
      return core.remoteChat.snapshot();
    }
    case 'peer.add.nearby': {
      const pk = typeof p.publicKey === 'string' ? p.publicKey.trim() : '';
      if (!pk || !pk.includes('BEGIN PUBLIC KEY') || pk.length > 1024) {
        fail('El contacto cercano no tiene una clave pública válida.', 400);
      }
      let spkiDer;
      try {
        const keyObj = crypto.createPublicKey(pk);
        if (keyObj.asymmetricKeyType !== 'ed25519') throw new Error('Ed25519 required');
        spkiDer = keyObj.export({ type: 'spki', format: 'der' });
      } catch {
        fail('Clave pública Ed25519 inválida.', 400);
      }
      const reqId = cleanText(p.id || '', 80);
      const fp = digest(spkiDer);
      const selfNorm = String(core.me.publicKey || '').replace(/\s+/g, '');
      const pkNorm = pk.replace(/\s+/g, '');
      if (reqId === core.me.id || pkNorm === selfNorm) {
        fail('No podés agregarte a vos mismo.', 400);
      }
      const cleanHandle = cleanText(String(p.handle || p.nick || '').replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._-]/g, ''), 32);
      const cleanPerson = cleanText(p.person || p.name || '', 60);
      const displayName = cleanPerson || (cleanHandle ? `@${cleanHandle}` : 'Usuario Vía');
      const existing = core.state.peers.find(peer => (reqId && peer.id === reqId) || String(peer.publicKey || '').replace(/\s+/g, '') === pkNorm);
      if (existing) {
        let updated = false;
        // A self-declared handle is only a hint: via.nick is set after checking the directory's signed map.
        if (!existing.via && cleanHandle) void core.bindVerifiedNick?.(existing, cleanHandle);
        if (!existing.chatIdentity && (cleanHandle || cleanPerson)) {
          existing.chatIdentity = { ...(cleanHandle ? { handle: cleanHandle } : {}), ...(cleanPerson ? { person: cleanPerson } : {}) };
          updated = true;
        }
        if (updated) {
          core.save();
          core.emit('change');
        }
        return { peer: existing, existed: true };
      }
      const peer = {
        id: reqId || id(),
        name: displayName,
        chatAlias: cleanText(displayName, 80),
        platform: cleanText(p.platform || 'web', 20),
        publicKey: pk,
        fingerprint: digest(spkiDer),
        host: cleanText(p.host || '', 64),
        port: Number.isInteger(Number(p.port)) ? Number(p.port) : 0,
        ...(cleanHandle || cleanPerson ? { chatIdentity: { ...(cleanHandle ? { handle: cleanHandle } : {}), ...(cleanPerson ? { person: cleanPerson } : {}) } } : {}),
        secured: p.secured === true,
        addedAt: Date.now()
      };
      if (core.state.peers.some(x => x.id === peer.id)) fail('Ya hay otro equipo con ese identificador.', 409);
      core.state.peers.push(peer);
      if (cleanHandle) void core.bindVerifiedNick?.(peer, cleanHandle);
      core.nearby.delete(peer.id);
      core.relayNearby?.delete(peer.id);
      core.save();
      core.audit('Usuario cercano agregado', peer.name);
      if (!core.remoteChat.settings().endpoint && !core.remoteChat.paused && peer.relay?.endpoint && peer.relay?.accessKey) {
        await core.remoteChat.configure({ enabled: true, endpoint: peer.relay.endpoint, accessKey: peer.relay.accessKey });
      } else {
        core.remoteChat.tick();
      }
      core.emit('change');
      return { peer };
    }
    case 'message.read': return core.chat.read(p.id);
    case 'chat.read': if (String(p.peerId || '').startsWith('group:')) { const gid = String(p.peerId).slice(6); for (const m of core.state.messages) if (m.groupId === gid && m.direction === 'in' && !m.readAt) m.readAt = Date.now(); core.save(); core.emit('change'); return {}; } return core.chat.readPeer(p.peerId);
    // Groups (docs/groups.md): people-based, signed membership, messages fanned out to every member's devices.
    case 'group.list': return { groups: core.groups.view() };
    case 'group.create': return core.groups.create({ name: p.name, members: p.members });
    case 'group.invite': return core.groups.invite({ id: p.id, members: p.members });
    case 'group.accept': return core.groups.accept({ id: p.id });
    case 'group.leave': return core.groups.leave({ id: p.id });
    case 'group.edit': return core.groups.edit(String(p.id || '').replace(/^group:/, ''), { name: p.name, remove: Array.isArray(p.remove) ? p.remove : [], roles: p.roles && typeof p.roles === 'object' ? p.roles : {} });
    case 'group.send': return core.groups.send({ id: p.id, text: p.text });
    case 'group.block': return core.groups.block({ id: p.id });
    case 'link.preview-progress': {
      const message = p.id && (core.state.messages.find(m => m.id === p.id) ||
        core.state.channels.flatMap(c => c.catalog?.messages || []).find(m => m.id === p.id));
      const text = p.id ? message?.text : p.text;
      if (typeof text !== 'string' || text.length > 4000) return null;
      return core.linkPreviews.get(text, false, false, true);
    }
    case 'link.preview-draft': {
      const text = typeof p.text === 'string' ? p.text : (typeof p.url === 'string' ? p.url : (typeof p.params?.text === 'string' ? p.params.text : ''));
      if (!text || text.length > 4000) fail('Enlace no válido.');
      core.rate('link.preview-draft', 20);
      return p.force === true
        ? core.linkPreviews.get(text, p.detail === true, p.cover !== false, false, true)
        : core.linkPreviews.get(text, p.detail === true, p.cover !== false);
    }
    case 'link.preview': { const m = core.state.messages.find(m => m.id === p.id) || core.state.channels.flatMap(c => c.catalog?.messages || []).find(m => m.id === p.id); if (!m) fail('Mensaje no disponible.', 404); return core.linkPreviews.get(m.text, p.detail === true, p.cover === true); }
    case 'chat.history.dismiss': return core.chat.dismissHistory(p.id);
    case 'chat.remote.invite': core.requireStepup(auth); return core.remoteSetup.invite(p.peerId);
    case 'chat.remote.respond': if (p.accept) core.requireStepup(auth); return core.remoteSetup.respond(p, auth);
    case 'person.add': {
      // Add someone by @nick from an invite link: their devices come from the directory's verified map.
      const nick = String(p.nick || p.handle || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 32);
      if (!nick) fail('Ingresá un @apodo.');
      if (nick === String(core.state.chatIdentity?.handle || '').toLowerCase()) return { ok: true, own: true };
      core.personLookups?.delete(nick);
      await core.addPersonFromDirectory(nick);
      if (!core.chat.devicesOf(`@${nick}`).length) fail(`@${nick} todavía no tiene un equipo que pueda recibir mensajes cifrados.`, 404);
      return { ok: true, conv: `@${nick}` };
    }
    case 'call.ring.sign': return core.signRing(p);
    case 'call.ring.verify': return core.verifyRing(p);
    // Read-only: a profile's network is fixed when it is created (docs/test-network.md); testing uses a separate profile.
    case 'call.signalling': return core.remoteChat.signalling();
    case 'relay.environment': if (p.env) fail('La red no se cambia: para probar, abrí la red de pruebas (es un perfil aparte).', 400); return core.remoteChat.environment();
    case 'chat.remote.configure': core.requireStepup(auth); return core.remoteChat.configure(p);
    case 'chat.send': if (String(p.peerId || '').startsWith('group:')) return core.groups.send({ id: p.peerId, text: p.text }); return core.chat.send(p.peerId, p.text, p.kind, undefined, { replyTo: p.replyTo, preview: p.preview });
    case 'chat.react': return core.chat.reactMessage(p.id, p.emoji);
    case 'chat.pin': return core.chat.pinMessage(p.id, { pinned: p.pinned });
    case 'chat.delete':
    case 'message.delete': return core.chat.deleteMessage(p.id, { forEveryone: Boolean(p.forEveryone) });
    case 'chat.clear':
    case 'channel.clear': return core.chat.clearFeed({ peerId: p.peerId, channelId: p.channelId, forEveryone: Boolean(p.forEveryone) });
    case 'chat.backfill': return core.chat.requestBackfill(p.peerId, p);
    case 'chat.identity': {
      // A device that joined an account keeps the account's @nick: it is changed from the device with the key.
      const cur = String(core.state.chatIdentity?.handle || '');
      if (core.joinedAccount && p.handle !== undefined && String(p.handle || '').trim().toLowerCase().replace(/^@+/, '') !== cur)
        fail(`Este equipo es parte de @${cur}: el @apodo se cambia desde el equipo con la llave de la cuenta.`, 409);
      return core.chat.profile(p);
    }
    case 'remote.reconnect': {
      core.remoteChat.reconnectNow();
      return core.remoteChat.snapshot();
    }
    case 'chat.preferences': return core.chat.preferences(p.peerId, p);
    case 'chat.sticky': return core.chat.sticky(p.id, p.state);
    case 'device.check': { await core.probePeer(p.id, true); return core.presence.get(p.id) || {}; }
    case 'device.rename': {
      const name = cleanText(p.name, 60); if (!name) fail('Escribí un nombre.');
      core.identity.public.name = name; await core.vault.save(); core.announce(); core.audit('Nombre actualizado', name); return {};
    }
    case 'channel.create': {
      return core.channels.create(p);
    }
    case 'message.send': {
      if (core.channel(p.channelId).remote) return core.channels.note(p);
      const chan = core.channel(p.channelId);
      const text = cleanText(p.text || '', 4000);
      let image = '';
      let imageName = '';
      if (typeof p.imageBase64 === 'string' && p.imageBase64.trim()) {
        const rawB64 = p.imageBase64.trim();
        let ext = 'png';
        let b64Body = rawB64;
        const dm = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(rawB64);
        if (dm) {
          ext = dm[1].toLowerCase() === 'jpeg' ? 'jpg' : dm[1].toLowerCase();
          b64Body = dm[2].replace(/\s+/g, '');
        } else {
          const mime = String(p.imageMime || 'image/png').toLowerCase();
          if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
          else if (mime.includes('webp')) ext = 'webp';
          else if (mime.includes('gif')) ext = 'gif';
          b64Body = rawB64.replace(/\s+/g, '');
        }
        const buf = Buffer.from(b64Body, 'base64');
        if (buf.length > 0 && buf.length <= 4 * 1024 * 1024 && core.mediaCache?.thumbsDir) {
          const fileName = `usr_${id().replace(/[^a-z0-9]/gi, '').slice(0, 16)}.${ext}`;
          const dest = path.join(core.mediaCache.thumbsDir, fileName);
          await fsp.mkdir(core.mediaCache.thumbsDir, { recursive: true });
          await fsp.writeFile(dest, buf);
          image = `/api/cache/thumb/${fileName}`;
          imageName = cleanText(p.imageName || `captura.${ext}`, 120);
        }
      }
      if (!text && !image) fail('El mensaje está vacío.');
      const message = {
        id: id(),
        channelId: p.channelId,
        text,
        ...(image ? { image, imageName } : {}),
        author: core.displayName,
        authorId: core.me.id,
        direction: 'out',
        ...(cleanRoomId(p.room) ? { room: cleanRoomId(p.room) } : {}),
        at: Date.now(),
      };
      core.state.messages.push(message);
      core.save();
      core.audit('Nota publicada', chan.name);
      core.emit('change');
      void core.channels?.broadcastSync(chan).catch(() => {});
      void core.bridges?.notifyChannelMessage(chan, message).catch(() => {});
      return message;
    }
    case 'file.remove': {
      const file = core.resource(p.id); core.channels.cancelFile(file.id);
      core.state.files = core.state.files.filter(f => f.id !== file.id);
      for (const transfer of core.transfers.values()) if (transfer.fileId === file.id) core.cancelTransfer(transfer.id);
      core.filePreviews.revoke(file.id);
      for (const share of core.state.shares) if (share.fileIds.includes(file.id)) { share.revokedAt = Date.now(); core.abortDownloads(share.id); }
      await fsp.rm(path.dirname(core.storedPath(file)), { force: true, recursive: true }); core.audit('Copia de Vía borrada', file.name); return {};
    }
    case 'file.preview': return core.filePreviews.open(p.id);
    case 'file.preview.close': return core.filePreviews.close(p.key);
    case 'file.open': {
      const file = core.resource(p.id);
      if (core.listenerCount('open-file')) {
        await new Promise((resolve, reject) => core.emit('open-file', core.storedPath(file), error => error ? reject(new Error(error)) : resolve()));
      } else {
        const cmd = process.platform === 'darwin' ? '/usr/bin/open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
        const args = process.platform === 'win32' ? ['/c', 'start', '', core.storedPath(file)] : [core.storedPath(file)];
        execFile(cmd, args, () => {});
      }
      return {};
    }
    case 'url.open': {
      const url = typeof p.url === 'string' && p.url.length <= 4000 ? p.url : null;
      if (!url) fail('Enlace no válido.');
      try {
        const parsed = new URL(url);
        if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) fail('Protocolo no permitido.');
      } catch {
        fail('Enlace no válido.');
      }
      if (core.listenerCount('open-url')) {
        core.emit('open-url', url);
      } else {
        const cmd = process.platform === 'darwin' ? '/usr/bin/open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
        const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
        execFile(cmd, args, () => {});
      }
      return { ok: true };
    }
    case 'auth.approve-web': {
      const rawUrl = String(p.url || p.uri || '').trim();
      if (/^via:\/\/web-login/i.test(rawUrl)) {
        let u;
        try { u = new URL(rawUrl.replace(/^via:/i, 'https:')); } catch { fail('Enlace QR de Vía Web inválido.'); }
        const challengeId = u.searchParams.get('id') || '';
        const code = (u.searchParams.get('code') || '').toUpperCase();
        const targetHost = u.searchParams.get('host') || '';
        const wpub = u.searchParams.get('wpub') || u.searchParams.get('webPub') || '';
        const wname = u.searchParams.get('wname') || u.searchParams.get('webName') || 'Vía Web';
        if (!challengeId && !code) fail('El QR no contiene código de sesión válido.');
        // If this QR belongs to a remote Cloudflare Pages / Web origin, approve remotely with identity + peers + channels
        if (targetHost && targetHost.includes('.')) {
          // A browser that shows its own Ed25519 device key joins the account: the account key signs it into the
          // device map, and the browser verifies that map before adopting the account. Contacts and history then
          // reach it over the encrypted device sync, never through this approval (which only travels via Pages/relay).
          // Only Vía's own sites (or this machine, for development) receive approvals; the QR cannot pick a URL.
          let origin = '';
          try {
            const t = new URL(/^https?:\/\//i.test(targetHost) ? targetHost : `https://${targetHost}`);
            const loopback = ['127.0.0.1', 'localhost'].includes(t.hostname);
            if ((t.protocol === 'https:' && /^(?:[a-z0-9-]+\.)*via-p2p(?:-staging)?\.pages\.dev$/i.test(t.hostname)) || (loopback && ['http:', 'https:'].includes(t.protocol))) origin = t.origin;
          } catch {}
          if (!origin) fail('Ese QR no es de un sitio de Vía.', 400);
          let linked = null;
          if (wpub) {
            let webPem = '';
            try {
              const keyObj = crypto.createPublicKey({ key: Buffer.from(wpub.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), format: 'der', type: 'spki' });
              if (keyObj.asymmetricKeyType === 'ed25519') webPem = keyObj.export({ type: 'spki', format: 'pem' }).toString();
            } catch {}
            if (webPem) {
              // Adding a device gives it the whole history: the person confirms what they see on the other screen,
              // then proves it is them with the second factor (security review C3).
              if (p.confirmLink !== true) {
                const fp = crypto.createHash('sha256').update(Buffer.from(wpub, 'base64url')).digest('hex').slice(0, 12).toUpperCase().match(/.{4}/g).join(' ');
                throw Object.assign(new Error('Confirmá que querés sumar este equipo a tu cuenta.'), { status: 409, code: 'LINK_CONFIRM', details: { name: cleanText(wname, 60), code, host: new URL(origin).host, fingerprint: fp } });
              }
              // With a second factor set up it is required too; without one, the confirmation above is the check
              // (like WhatsApp/Telegram), and Vía Messenger suggests turning 2FA on.
              if (core.identity.private.totp || core.identity.private.systemApprovalEnabled) core.requireStepup(auth);
              linked = await core.linkDevice({ publicKey: webPem, name: cleanText(wname, 60), platform: 'web' });
            }
          }
          const myNick = String(core.state.chatIdentity?.handle || '').replace(/^@+/, '');
          const myPerson = cleanText(core.state.chatIdentity?.person || myNick || core.me.name || '', 60);
          const payload = {
            ...(challengeId ? { id: challengeId } : {}),
            ...(code ? { code } : {}),
            peerId: core.me.id,
            publicKey: core.me.publicKey,
            ...(myNick ? { nick: myNick } : {}),
            ...(myPerson ? { person: myPerson } : {}),
            device: cleanText(core.me.name || 'Escritorio', 60),
            ...(linked ? { linked: true } : {}),
          };
          const baseOrigin = origin;
          const resp = await fetch(`${baseOrigin}/api/auth/approve`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) fail(`El servidor web respondió HTTP ${resp.status}.`);
          core.audit('Sesión en Vía Web autorizada', `Host ${targetHost}`);
          return { ok: true, code, host: targetHost, ...(linked ? { linked } : {}) };
        }
        p = { ...p, challengeId, code };
      }
      const query = String(p.challengeId || p.code || '').trim().toUpperCase();
      const challenge = core.webLoginChallenges.get(query);
      if (!challenge || challenge.expiresAt < Date.now()) {
        fail('El código o solicitud web expiró o no existe.');
      }
      challenge.status = 'approved';
      challenge.sessionToken = core.ownerToken;
      core.audit('Sesión web autorizada', `Código ${challenge.code}`);
      return { ok: true, code: challenge.code };
    }
    case 'via.passport': {
      const via = core.snapshot().device.via;
      // The QR and the shared link are a web address: with Vía installed it opens the contact, without it the page
      // offers to talk from the browser or download Vía. via:// stays readable for older QRs.
      const site = core.remoteChat?.environment?.().env === 'staging' ? 'https://via-p2p-staging.pages.dev' : 'https://via-p2p.pages.dev';
      const uri = via.nick ? `${site}/@${via.nick}` : (via.connectUri || via.uri || 'via://@local');
      const qr = await QRCode.toDataURL(uri, { width: 360, margin: 3, errorCorrectionLevel: 'M' });
      if (!core.stunEndpoint) void core.refreshStun().catch(() => null);
      return { ...via, inviteUrl: uri, connectUri: uri, stun: core.stunEndpoint, qr };
    }
    case 'window.fullscreen': {
      const enable = Boolean(p.fullscreen);
      core.emit('fullscreen', enable);
      process.stdout.write(`VIA_FULLSCREEN:${enable}\n`);
      return { ok: true, fullscreen: enable };
    }
    case 'file.reveal': {
      const file = core.resource(p.id);
      let targetPath = core.storedPath(file);
      try {
        if (fs.existsSync(targetPath)) {
          targetPath = fs.realpathSync(targetPath);
        }
      } catch {}
      if (core.listenerCount('reveal')) {
        core.emit('reveal', targetPath);
      } else if (process.platform === 'darwin') {
        execFile('/usr/bin/open', ['-R', targetPath], () => {
          execFile('/usr/bin/osascript', ['-e', 'tell application "Finder" to activate'], () => {});
        });
      } else if (process.platform === 'win32') {
        execFile('explorer.exe', ['/select,', targetPath], () => {});
      } else if (process.platform === 'linux') {
        execFile('xdg-open', [path.dirname(targetPath)], () => {});
      }
      return {};
    }
    case 'security.setup': {
      if (core.identity.private.totp) fail('El autenticador ya está configurado.');
      core.rate('totp:setup', 5);
      core.pendingTotp = createTotp(); core.pendingTotpUntil = Date.now() + 5 * 60000;
      return { secret: core.pendingTotp, qr: await QRCode.toDataURL(totp(core.pendingTotp, core.me.name).toString(), { margin: 2, width: 250 }) };
    }
    case 'security.confirm': {
      core.rate('totp', 5);
      if (!core.pendingTotp || core.pendingTotpUntil < Date.now()) fail('La configuración venció. Empezá de nuevo.');
      const step = verifyTotp(core.pendingTotp, p.code); if (step === null) fail('Código inválido o vencido.');
      core.identity.private.totp = core.pendingTotp; core.identity.private.lastTotpStep = step; core.pendingTotp = null; await core.vault.save();
      const issued = core.issueApproval();
      core.audit('Segundo factor activado', 'Autenticador TOTP de administración local'); return issued;
    }
    case 'security.unlock': {
      core.rate('totp', 5);
      if (!core.identity.private.totp) fail('Primero configurá un autenticador.');
      const step = verifyTotp(core.identity.private.totp, p.code, core.identity.private.lastTotpStep);
      if (step === null) fail('Código inválido, vencido o ya utilizado. Esperá al siguiente código.');
      core.identity.private.lastTotpStep = step; await core.vault.save();
      core.remoteChat.resume();
      return core.issueApproval();
    }
    case 'security.trust-window': {
      core.requireStepup(auth);
      const minutes = Number(p.minutes);
      if (![5, 15, 60, 480].includes(minutes)) fail('Elegí 5 minutos, 15 minutos, 1 hora u 8 horas.');
      core.identity.private.trustMinutes = minutes; await core.vault.save(); core.trusted.clear();
      if (minutes > 5) core.trusted.set(auth, Date.now() + minutes * 60000);
      core.audit('Ventana de verificación cambiada', minutes === 5 ? '5 minutos (solo verificación reciente)' : `${minutes} minutos para tareas diarias`);
      return { trustMinutes: minutes };
    }
    case 'security.lock': {
      core.clearApprovals();
      core.remoteChat.pause();
      core.audit('Sesión bloqueada', 'Cierre de sesión local y pausa de conectividad');
      return { locked: true };
    }
    case 'security.resume': {
      core.remoteChat.resume();
      return { resumed: true, remote: core.remoteChat.snapshot() };
    }
    case 'identity.setupRecovery': case 'account.protect': {
      // Identity v2: the phrase wraps the SAME account key (no new device identity, peers keep working).
      core.requireStepupIfSecured(auth);
      const summary = await core.protectAccount(String(p.phrase || ''));
      core.audit('Cuenta protegida', 'Copia cifrada con frase; se libera con el autenticador');
      core.emit('change');
      return { success: true, account: summary };
    }
    case 'account.recover': {
      core.rate('account-recover', 5);
      return { success: true, account: await core.recoverAccount({ nick: p.nick, phrase: String(p.phrase || ''), code: p.code }) };
    }
    case 'account.status': {
      return { account: core.accountSummary(), directory: core.directoryStatus || null };
    }
    // Easy device linking (core/account-link.js). Approving is deliberately absent here: only the native process can
    // approve, with its own system prompt and a one-shot grant (app/main.js, Android WebAppActivity).
    case 'account.link.offer': core.rate('account-link-offer', 10); return core.accountLink.createOffer();
    case 'account.link.cancel': return core.accountLink.cancelOffer();
    case 'account.link.requests': return core.accountLink.requests();
    case 'account.link.reject': return core.accountLink.rejectRequest(p.id);
    case 'account.link.join': core.rate('account-link-join', 10); return core.accountLink.requestJoin({ url: p.url, confirm: p.confirm === true });
    case 'account.link.join-qr': return core.accountLink.joinQr();
    case 'account.link.confirm': return core.accountLink.confirmJoin({ confirm: p.confirm === true });
    case 'account.link.inspect': return core.accountLink.inspectJoin(p.url);
    case 'account.link.status': return core.accountLink.status();
    case 'account.link.leave': {
      core.requireStepupIfSecured(auth);
      if (p.confirm !== true) fail('Confirmá que querés sacar este equipo de la cuenta.');
      return core.accountLink.leave();
    }
    case 'account.device.remove': {
      core.requireStepupIfSecured(auth);
      return core.removeAccountDevice(String(p.id || ''));
    }
    case 'identity.recover': {
      // Older screens: now the same as account.recover (@nick + phrase + authenticator code).
      if (!p.nick || !p.code) fail('Ingresá tu @apodo, tu frase y un código del autenticador.');
      core.rate('account-recover', 5);
      return { success: true, account: await core.recoverAccount({ nick: p.nick, phrase: String(p.phrase || ''), code: p.code }) };
    }
    case 'backup.list': {
      return {
        destination: await core.backupVault.resolveDestination(),
        files: await core.backupVault.listBackups(p.customDir || ''),
      };
    }
    case 'backup.restore': {
      const result = await core.backupVault.restoreLatest(p.filePath || '');
      core.remoteChat.reconnectNow();
      core.announce();
      core.audit('Copia cifrada restaurada', `${result.restoredPeers} equipos · ${result.restoredMessages} mensajes · ${result.restoredFiles} archivos`);
      return result;
    }
    case 'backup.configure': {
      const cfg = core.backupVault.config();
      if (typeof p.enabled === 'boolean') cfg.enabled = p.enabled;
      if (['icloud', 'gdrive', 'custom'].includes(p.provider)) cfg.provider = p.provider;
      if (typeof p.customPath === 'string') cfg.customPath = p.customPath.trim();
      if (['text', 'media', 'all'].includes(p.scope)) cfg.scope = p.scope;
      await core.vault.save();
      core.emit('change');
      return cfg;
    }
    case 'backup.run': {
      const result = await core.backupVault.runBackup();
      if (!result) fail('El conector de respaldo no está listo o la ruta no es accesible.');
      core.emit('change');
      return result;
    }
    case 'file.toggleBackupExclude': {
      const file = core.state.files.find(f => f.id === p.id);
      if (!file) fail('Archivo no encontrado.', 404);
      file.excludeFromBackup = !file.excludeFromBackup;
      core.save();
      core.emit('change');
      return { id: file.id, excludeFromBackup: file.excludeFromBackup };
    }
    case 'pair.email.send': {
      if (p.operation === 'pair.accept') {
        const pair = core.incomingPair.get(p.payload?.id);
        if (!pair || pair.status !== 'pending' || pair.expiresAt <= Date.now()) fail('La solicitud venció.');
        if (p.payload.code !== pair.code) fail('Confirmá el código mostrado en ambos equipos.');
      }
      return core.pairingEmail.start(p.operation, p.payload);
    }
    case 'pair.email.confirm': {
      const { operation, payload } = core.pairingEmail.confirm(p.id, p.code);
      return core.action(operation, payload, EMAIL_PAIRING_APPROVAL);
    }
    case 'pair.invite': {
      if (auth !== EMAIL_PAIRING_APPROVAL) core.requireStepupIfSecured(auth);
      const host = core.addresses.includes(p.host) ? p.host : core.addresses[0];
      if (!host) fail('Conectate a la red local primero.');
      core.pairInvites.clear();
      const secret = token(), expiresAt = Date.now() + 3 * 60000;
      core.pairInvites.set(digest(secret), expiresAt);
      const params = new URLSearchParams({ v: '1', host, port: String(core.peerPort), id: core.me.id, pin: digest(new crypto.X509Certificate(core.me.cert).raw), invitation: secret, expires: String(expiresAt) });
      const url = `via://pair?${params}`;
      return { url, expiresAt, qr: await QRCode.toDataURL(url, { width: 360, margin: 3, errorCorrectionLevel: 'M' }) };
    }
    case 'pair.start': if (auth !== EMAIL_PAIRING_APPROVAL) core.requireStepupIfSecured(auth); return core.startPair(p);
    case 'pair.accept': {
      if (auth !== EMAIL_PAIRING_APPROVAL) core.requireStepupIfSecured(auth);
      const pairing = core.incomingPair.get(p.id);
      if (!pairing || pairing.expiresAt < Date.now() || pairing.status !== 'pending') fail('La solicitud venció.');
      if (p.code !== pairing.code) fail('Confirmá el código mostrado en ambos equipos.');
      if (pairing.peer.chatAlias) pairing.peer.chatAlias = cleanText(pairing.peer.chatAlias, 101);
      if (pairing.peer.chatIdentity) pairing.peer.chatIdentity = pairing.peer.chatIdentity;
      if (pairing.via === 'relay') {
        // The requester only learns about the approval through a signed relay reply.
        const requesterAddr = addressOf(pairing.peer.publicKey);
        const sig = signature(core.identity.private.signingKey, `via-pair-accept-v1\n${pairing.id}\n${requesterAddr}`);
        try { core.remoteChat.send({ type: 'relay', to: requesterAddr, payload: { type: 'pair.accept', id: pairing.id, peer: { ...core.me }, sig } }); }
        catch { fail('El Relay está desconectado. Reintentá cuando vuelva la conexión.', 503); }
      }
      delete core.state.chatPreferences[pairing.peer.id]; pairing.status = 'accepted'; core.state.peers = core.state.peers.filter(x => x.id !== pairing.peer.id && x.publicKey !== pairing.peer.publicKey); core.state.peers.push(pairing.peer);
      if (pairing.via === 'relay') {
        const circle = ['own', 'family', 'friends'].includes(pairing.circle) ? pairing.circle : 'own';
        core.state.chatPreferences[pairing.peer.id] = { circle, autoReceiveFiles: circle !== 'friends', allowSticky: circle !== 'friends', muted: false, receivePolicyVersion: 2 };
        core.remoteChat.tick();
      }
      core.persistPairs?.();
      core.audit('Dispositivo aprobado', pairing.peer.name); return {};
    }
    case 'pair.reject': { const pair = core.incomingPair.get(p.id); if (pair) pair.status = 'rejected'; core.persistPairs?.(); return {}; }
    case 'device.revoke': {
      core.channels.revokePeer(p.id);
      delete core.state.chatPreferences[p.id];
      core.state.peers = core.state.peers.filter(x => x.id !== p.id);
      for (const t of core.transfers.values()) if (t.peerId === p.id) core.cancelTransfer(t.id);
      core.audit('Dispositivo revocado', 'Se bloquearon nuevas conexiones de este equipo'); return {};
    }
    case 'share.create': {
      if (Number(p.minutes ?? 15) > 60) core.requireStepup(auth);
      return core.createShare(p);
    }
    case 'share.update': {
      if (p.permission && p.permission !== 'read') fail('Los invitados solo pueden descargar archivos.', 403);
      const share = core.state.shares.find(s => s.id === p.id);
      if (!share || share.revokedAt || share.expiresAt <= Date.now()) fail('El enlace ya no está activo.', 410);
      const minutes = Number(p.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) fail('Duración inválida.');
      if (minutes > 60) core.requireStepup(auth);
      share.expiresAt = Date.now() + minutes * 60000;
      core.audit('Duración del enlace actualizada', share.label);
      return { id: share.id, expiresAt: share.expiresAt, permission: 'read' };
    }
    case 'share.revoke': {
      const share = core.state.shares.find(s => s.id === p.id); if (!share) fail('El enlace no existe.', 404);
      share.revokedAt = Date.now(); core.abortDownloads(share.id); core.audit('Enlace revocado', share.label); return {};
    }
    case 'transfer.send': return core.sendFile(p);
    case 'mcp.toggle': {
      core.state.mcpEnabled = p.enabled !== undefined ? Boolean(p.enabled) : core.state.mcpEnabled === false;
      core.save();
      core.emit('change');
      core.audit('Servidor MCP ' + (core.state.mcpEnabled !== false ? 'activado' : 'pausado'), 'Control de integraciones');
      return { mcpEnabled: core.state.mcpEnabled !== false };
    }
    case 'transfer.accept': {
      const transfer = core.transfers.get(p.id); if (!transfer || transfer.direction !== 'in' || transfer.status !== 'pending') fail('Solicitud no disponible.');
      transfer.status = 'accepted'; return {};
    }
    case 'transfer.cancel': core.cancelTransfer(p.id); return {};
    case 'transfer.delete': return core.deleteTransfer(p.id, { forEveryone: Boolean(p.forEveryone) });
    case 'peer.message': {
      const peer = core.chat.devicesOf(p.peerId)[0]; if (!peer) fail('El equipo no está aprobado.');
      const text = cleanText(p.text, 4000); if (!text) fail('Escribí un mensaje.');
      core.chat.send(p.peerId, text);
      core.audit('Mensaje enviado', peer.name); return {};
    }
    case 'bot.create': {
      core.requireStepup(auth);
      const channel = core.channels.owned(p.channelId);
      if (!['reader', 'editor'].includes(p.role)) fail('Elegí el rol del bot.');
      const grant = await core.action('agent.create', { name: p.name, channelIds: [channel.id], hours: p.hours ?? 8,
        allowMessages: p.role === 'editor', allowReadMessages: true }, auth);
      core.state.agents.find(agent => agent.id === grant.id).bot = true;
      core.save();
      return { id: grant.id, token: grant.token, baseUrl: core.origin + '/api/bot/v1', channelId: channel.id };
    }
    case 'agent.create': {
      core.requireStepup(auth);
      const name = cleanText(p.name, 60); if (!name) fail('La integración necesita un nombre.');
      // A role is a preset of the grant's own permissions (it replaces any flags sent with it); without one, the
      // flags are taken one by one. Nothing else reads the role: the grant is what the core enforces.
      if (p.role !== undefined) {
        const preset = AGENT_ROLES[p.role]; if (!preset) fail('Elegí lector, editor u operador.');
        p = { ...p, ...preset };
      }
      const requestsPerMinute = Number(p.requestsPerMinute ?? AGENT_DEFAULT_RPM);
      if (!AGENT_RPM_CHOICES.includes(requestsPerMinute)) fail(`Elegí un límite de ${AGENT_RPM_CHOICES.join(', ')} solicitudes por minuto.`);
      const fullWorkspace = Boolean(p.fullWorkspace);
      const channelIds = fullWorkspace
        ? core.state.channels.map(x => x.id)
        : (p.channelIds || []).filter(c => core.state.channels.some(x => x.id === c));
      if (channelIds.length > 100) fail('Demasiados canales.');
      const roots = [];
      for (const root of (p.roots || []).slice(0, 5)) {
        try {
          const real = await fsp.realpath(root);
          if ((await fsp.stat(real)).isDirectory()) roots.push(real);
          else fail(`La ubicación "${root}" debe ser una carpeta.`);
        } catch (err) {
          if (err.status) throw err;
          fail(`La carpeta "${root}" no existe o no es accesible.`);
        }
      }
      const peerIds = fullWorkspace
        ? core.state.peers.map(peer => peer.id)
        : [...new Set((p.peerIds || []).filter(id => core.state.peers.some(peer => peer.id === id)))];
      const reviewGroups = fullWorkspace
        ? ['channels', 'messages', 'files', 'shares', 'receiving', 'transfers', 'devices', 'settings']
        : [...new Set((p.reviewGroups || []).filter(group => Object.hasOwn(REVIEW_GROUPS, group)))];
      const hours = Number(p.hours ?? 8); if (![0, 1, 8, 24, 168].includes(hours)) fail('Elegí una vigencia válida o sin vencimiento.');
      const coordination = core.coordination.grants({ ...p, channelIds, peerIds });
      const secret = token();
      const grant = { id: id(), name, fullWorkspace, channelIds, roots, peerIds, reviewGroups, ...coordination, expiresAt: hours === 0 ? null : Date.now() + hours * 3600000, allowSendFiles: fullWorkspace || Boolean(p.allowSendFiles), allowDirectMessages: fullWorkspace || Boolean(p.allowDirectMessages), allowReceiveRequests: fullWorkspace || Boolean(p.allowReceiveRequests), allowReadMessages: fullWorkspace || Boolean(p.allowReadMessages), allowReadShares: fullWorkspace || Boolean(p.allowReadShares), allowShareLinks: fullWorkspace || Boolean(p.allowShareLinks), allowMessages: fullWorkspace || Boolean(p.allowMessages), allowPublish: fullWorkspace || Boolean(p.allowPublish), allowShareRequests: fullWorkspace || Boolean(p.allowShareRequests), ...(p.role !== undefined ? { role: p.role } : {}), requestsPerMinute, createdAt: Date.now(), tokenHash: digest(secret) };
      core.coordination.bind(grant); core.state.agents.push(grant); core.audit('Integración autorizada', name);
      core.save(); core.emit('change');
      return { id: grant.id, token: secret, config: { command: process.execPath, args: [fileURLToPath(new URL('../app/mcp.js', import.meta.url)).replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), '--data-dir', core.directory], env: { VIA_MCP_TOKEN: secret, ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}) } } };
    }
    case 'agent.revoke': {
      const grant = core.state.agents.find(a => a.id === p.id); if (!grant) fail('La integración no existe.');
      grant.revokedAt = Date.now(); for (const t of core.transfers.values()) if (t.agentId === grant.id && !['completed', 'failed', 'cancelled'].includes(t.status)) core.cancelTransfer(t.id); for (const [id, result] of core.agentResults) if (result.agentId === grant.id) core.agentResults.delete(id); core.state.approvals = core.state.approvals.filter(a => a.agentId !== grant.id); core.audit('Integración revocada', grant.name);
      core.save(); core.emit('change');
      return {};
    }
    // Narrowing only: removing a channel from an integration. Adding goes through the native IPC (app/main.js).
    case 'agent.channel.remove': return core.setAgentChannel({ id: p.id, channelId: p.channelId, enabled: false });
    case 'agent.update': {
      core.requireStepup(auth);
      const grant = core.state.agents.find(a => a.id === p.id); if (!grant) fail('La integración no existe.');
      if (p.name) {
        const name = cleanText(p.name, 60);
        if (name) grant.name = name;
      }
      // Channels can only be taken away here; adding one needs the native grant (core.setAgentChannel).
      if (Array.isArray(p.channelIds)) {
        const keep = new Set(p.channelIds);
        grant.channelIds = (grant.channelIds || []).filter(c => keep.has(c));
      }
      if (Array.isArray(p.peerIds)) {
        grant.peerIds = [...new Set(p.peerIds.filter(id => core.state.peers.some(peer => peer.id === id)))];
      }
      if (Array.isArray(p.roots)) {
        const roots = [];
        for (const root of p.roots.slice(0, 5)) {
          try {
            const real = await fsp.realpath(root);
            if ((await fsp.stat(real)).isDirectory()) roots.push(real);
          } catch {}
        }
        grant.roots = roots;
      }
      if (Array.isArray(p.reviewGroups)) {
        grant.reviewGroups = [...new Set(p.reviewGroups.filter(group => Object.hasOwn(REVIEW_GROUPS, group)))];
      }
      if (p.hours !== undefined) {
        const hours = Number(p.hours);
        if ([0, 1, 8, 24, 168].includes(hours)) {
          grant.expiresAt = hours === 0 ? null : Date.now() + hours * 3600000;
        }
      }
      for (const key of ['allowSendFiles', 'allowDirectMessages', 'allowReceiveRequests', 'allowReadMessages', 'allowReadShares', 'allowShareLinks', 'allowMessages', 'allowPublish', 'allowShareRequests', 'allowTaskRequest', 'allowTaskRespond', 'allowTaskObserve']) {
        if (p[key] !== undefined) grant[key] = Boolean(p[key]);
      }
      core.audit('Integración actualizada', grant.name);
      core.save();
      core.emit('change');
      return { id: grant.id, agent: grant };
    }
    case 'agent.delete': {
      core.requireStepup(auth);
      const idx = core.state.agents.findIndex(a => a.id === p.id); if (idx === -1) fail('La integración no existe.');
      const [grant] = core.state.agents.splice(idx, 1);
      for (const t of core.transfers.values()) if (t.agentId === grant.id && !['completed', 'failed', 'cancelled'].includes(t.status)) core.cancelTransfer(t.id);
      for (const [id, result] of core.agentResults) if (result.agentId === grant.id) core.agentResults.delete(id);
      core.state.approvals = core.state.approvals.filter(a => a.agentId !== grant.id);
      core.audit('Integración eliminada', grant.name);
      core.save();
      core.emit('change');
      return { ok: true };
    }
    case 'approval.accept': {
      const pending = core.state.approvals.find(a => a.id === p.id);
      const isEveryday = pending && (pending.kind !== 'operation' || EVERYDAY_ACTIONS.has(pending.action));
      if (isEveryday) core.requireTrusted(auth);
      else core.requireStepup(auth);
      if (!pending || pending.expiresAt < Date.now() || pending.status && pending.status !== 'pending') fail('La solicitud venció o ya fue procesada.');
      const agent = core.state.agents.find(a => a.id === pending.agentId); assertLive(agent);
      if (pending.kind === 'operation') { const binding = await validateReview(core, agent, pending.action, pending.payload); if (JSON.stringify(binding) !== JSON.stringify(pending.binding)) fail('El recurso cambió desde la solicitud. Pedí una autorización nueva.', 409); }
      else { if (!agent.allowShareRequests) fail('Permiso de enlaces revocado.', 403); for (const id of pending.payload.fileIds) channelScope(core, agent, core.resource(id).channelId); }
      assertLive(agent);
      if (isEveryday) core.requireTrusted(auth);
      else core.requireStepup(auth);
      if (pending.expiresAt <= Date.now()) fail('La solicitud venció.');
      // Claim before awaiting: the same approval cannot execute twice.
      if (pending.status && pending.status !== 'pending') fail('La solicitud ya está en curso.', 409);
      pending.status = 'executing'; core.save(); core.emit('change');
      // Both checks above need an approval issued after the second factor (here or on the remote approver).
      core.recordHitl({
        kind: 'approval', approvalId: pending.id, agentId: agent.id, agentName: agent.name,
        channelId: pending.payload?.channelId || '', action: pending.action || 'share.create', role: agent.role || '',
        decision: 'approved', required2fa: !isEveryday, verified2fa: true, detail: pending.label || '', peerId: p.remotePeerId || '',
      });
      try {
        const result = pending.kind === 'operation' ? pending.action === 'file.import' ? await core.importApprovedAgentFile(pending, agent, auth) : await core.action(pending.action, pending.payload, auth) : await core.createShare(pending.payload, agent.name);
        // A channel the owner approved for this agent joins the agent's scope.
        if (pending.action === 'channel.create' && result?.id && !agent.channelIds.includes(result.id)) agent.channelIds.push(result.id);
        const pubRes = pending.kind === 'operation' ? publicResult(agent, pending.action, result) : { completed: true, linkDeliveredTo: 'owner_ui_only' };
        core.recordApprovalResult(pending.id, {
          agentId: agent.id,
          status: 'completed',
          result: pubRes,
          expiresAt: pending.expiresAt,
          ...(p.remotePeerId ? { resolvedByPeerId: p.remotePeerId, resolvedByName: p.remotePeerName || '', verified: true } : {}),
        });
        core.coordination?.emitOpenEvent?.({
          type: 'action.resolved',
          agentId: agent.id,
          peerId: p.remotePeerId || null,
          payload: { approvalId: pending.id, status: 'completed', action: pending.action || 'share', ...(p.remotePeerId ? { resolvedByPeerId: p.remotePeerId, verified: true } : {}) },
        });
        core.audit('Operación de agente aprobada', pending.label || 'Crear enlace', p.remotePeerName ? `${agent.name} · vía ${p.remotePeerName}` : agent.name);
        return { ...result, operationAction: pending.action };
      } catch (error) {
        core.recordApprovalResult(pending.id, { agentId: agent.id, status: 'failed', error: error.status ? error.message : 'La operación no pudo completarse.', expiresAt: pending.expiresAt });
        core.coordination?.emitOpenEvent?.({ type: 'action.resolved', agentId: agent.id, payload: { approvalId: pending.id, status: 'failed', action: pending.action || 'share' } });
        throw error;
      }
      finally { core.state.approvals = core.state.approvals.filter(a => a.id !== pending.id); core.save(); core.emit('change'); }
    }
    case 'peer.approver.set': {
      core.requireStepup(auth);
      const peer = core.state.peers.find(x => x.id === p.peerId);
      if (!peer) fail('Equipo no vinculado.', 404);
      peer.canApproveRemote = Boolean(p.enabled);
      core.save();
      core.emit('change');
      core.audit(peer.canApproveRemote ? 'Equipo autorizado como aprobador remoto' : 'Permiso de aprobador remoto revocado', peer.name);
      return { id: peer.id, canApproveRemote: peer.canApproveRemote };
    }
    case 'approval.remote.resolve': {
      const originPeer = core.state.peers.find(x => x.id === p.originPeerId);
      if (!originPeer) fail('Equipo de origen no vinculado.', 404);
      const offer = core.remoteApprovals.get(`${originPeer.id}:${p.id}`);
      const decision = p.decision === 'accept' ? 'accept' : p.decision === 'reject' ? 'reject' : '';
      if (!decision) fail('Indicá accept o reject.');
      if (decision === 'accept') {
        const isEveryday = offer && (offer.kind !== 'operation' || EVERYDAY_ACTIONS.has(offer.action));
        if (isEveryday) core.requireTrusted(auth);
        else core.requireStepup(auth);
      }
      const resolvedAt = Date.now();
      const deviceId = core.me.id;
      const sig = signature(core.identity.private.signingKey, `via.approval.v1|${p.id}|${decision}|${resolvedAt}|${deviceId}`);
      const body = { id: p.id, decision, resolvedAt, deviceId, signature: sig };
      if (typeof p.totpCode === 'string' && p.totpCode.trim()) body.totpCode = p.totpCode.trim();
      const res = await core.remoteChat.paired(originPeer, '/peer/approval/resolve', {
        identity: core.identity,
        method: 'POST',
        body,
      });
      core.remoteApprovals.delete(`${originPeer.id}:${p.id}`);
      core.recordHitl({
        kind: 'remote-approval', approvalId: p.id, agentName: offer?.agentName || '', action: offer?.action || '',
        decision: decision === 'accept' ? 'approved' : 'rejected', required2fa: decision === 'accept', verified2fa: decision === 'accept',
        detail: offer?.label || '', peerId: originPeer.id, answerSig: sig,
      });
      core.emit('change');
      return { ok: true, id: p.id, decision, remote: res };
    }
    case 'chat.decision.answer': {
      return core.chat.answerDecision(p.id, { optionId: p.optionId, note: p.note }, auth);
    }
    case 'approval.reject': {
      const pending = core.state.approvals.find(a => a.id === p.id);
      if (pending && pending.status === 'executing') fail('La operación ya está en curso.', 409);
      if (pending) {
        const agent = core.state.agents.find(a => a.id === pending.agentId);
        core.recordHitl({
          kind: 'approval', approvalId: pending.id, agentId: pending.agentId, agentName: agent?.name || '',
          channelId: pending.payload?.channelId || '', action: pending.action || 'share.create', role: agent?.role || '',
          decision: 'rejected', detail: pending.label || '', peerId: p.remotePeerId || '',
        });
        core.recordApprovalResult(p.id, { agentId: pending.agentId, status: 'rejected', expiresAt: pending.expiresAt, ...(p.remotePeerId ? { resolvedByPeerId: p.remotePeerId, verified: true } : {}) });
        core.coordination?.emitOpenEvent?.({ type: 'action.resolved', agentId: pending.agentId, payload: { approvalId: p.id, status: 'rejected', action: pending.action || 'share' } });
      }
      core.state.approvals = core.state.approvals.filter(a => a.id !== p.id); core.save(); core.emit('change'); return {};
    }
    default: fail('Operación desconocida.', 404);
  }
}
