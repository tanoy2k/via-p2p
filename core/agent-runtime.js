import { messageExtras } from './rooms.js';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { id } from './identity.js';
import { fail, cleanText } from './http-utils.js';
import { credentialStatus } from './agent-status.js';
import { REVIEW_ACTIONS, REVIEW_SCHEMAS, assertLive, peerScope, validateReview } from './agent-policy.js';
import { sealEphemeralSecret } from './ephemeral-secrets.js';
import { requestPeer } from './transport.js';

export async function importApprovedAgentFile(core, pending, agent, auth) {
  core.requireStepup(auth); assertLive(agent);
  const binding = pending.binding;
  const handle = await fsp.open(binding.path, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].some(key => stat[key] !== binding[key])) fail('El archivo cambió. Pedí una autorización nueva.', 409);
    assertLive(agent); core.requireStepup(auth);
    return await core.ingest(handle.createReadStream({ autoClose: false }), { channelId: pending.payload.channelId, name: path.basename(binding.path), size: stat.size, author: `Agente · ${agent.name}` });
  } finally { await handle.close(); }
}

export async function realAgentPath(core, agent, value) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) fail('Indicá una ruta absoluta.');
  const real = await fsp.realpath(value);
  if (!agent.roots.some(root => core.within(root, real))) fail('La ruta está fuera de las carpetas autorizadas.', 403);
  return real;
}

export async function executeAgentAction(core, agent, action, p, context = {}) {
  assertLive(agent);
  if (agent.bot && !['list_channels', 'list_files', 'list_messages', 'send_message', 'list_capabilities'].includes(action)) {
    fail('Operación fuera del permiso de este bot.', 403);
  }
  const peer = peerId => peerScope(core, agent, peerId);
  const assertChannel = channelId => { if (!agent.channelIds.includes(channelId)) fail('El canal está fuera del permiso de esta integración.', 403); };
  switch (action) {
    case 'list_task_policies': return core.coordination.data.policies.filter(policy => ['allowTaskRequest','allowTaskRespond','allowTaskObserve'].some(flag=>{try{core.coordination.authorize(agent,policy.id,flag);return true;}catch{return false;}}));
    case 'create_task': return core.coordination.create(agent,p);
    case 'list_tasks': return core.coordination.list(agent);
    case 'get_task': { const task=core.coordination.list(agent).find(t=>t.id===p.id); if(!task)fail('Tarea no disponible.',404);return task; }
    case 'update_task': return core.coordination.update(agent,p);
    case 'wait_for_events': return core.coordination.wait(agent,p,context);
    case 'list_capabilities': return { coordination: {request:agent.allowTaskRequest===true,respond:agent.allowTaskRespond===true,observe:agent.allowTaskObserve===true,policyIds:agent.taskPolicyIds||[],execution:false}, credential: credentialStatus(agent), direct: { send_file: !!agent.allowSendFiles, send_direct_message: !!agent.allowDirectMessages, read_messages: !!agent.allowReadMessages, read_shares: !!agent.allowReadShares, receiveRequests: !!agent.allowReceiveRequests }, proposals: !agent.bot && Boolean(agent.allowMessages || agent.allowDirectMessages || agent.allowTaskRequest || agent.allowTaskRespond), review: Object.entries(REVIEW_ACTIONS).filter(([, v]) => (agent.reviewGroups || []).includes(v[0])).map(([reviewAction, [group, label]]) => ({ action: reviewAction, group, label, requiresApproval: true, inputSchema: REVIEW_SCHEMAS[reviewAction] })), expiresAt: agent.expiresAt || null, roots: agent.roots, permissions: { publish: !!agent.allowPublish, notes: !!agent.allowMessages, shareRequests: !!agent.allowShareRequests, returnApprovedLinks: !!agent.allowShareLinks }, peerIds: agent.peerIds || [], channelIds: agent.channelIds, security: 'TOTP y credenciales de propietario nunca se entregan al agente.' };
    case 'list_devices': return core.snapshot().devices.filter(d => (agent.peerIds || []).includes(d.id));
    case 'list_transfers': return [...core.transfers.values()].filter(t => (agent.peerIds || []).includes(t.peerId) && (t.agentId === agent.id || t.direction === 'in' && agent.allowReceiveRequests)).map(({ controller, ...t }) => t);
    case 'list_messages': if (!agent.allowReadMessages) fail('No se autorizó leer mensajes.', 403); assertChannel(p.channelId); return core.state.messages.filter(m => m.channelId === p.channelId && (!m.peerId || (agent.peerIds || []).includes(m.peerId)));
    case 'list_shares': if (!agent.allowReadShares) fail('No se autorizó consultar enlaces.', 403); return core.state.shares.filter(s => s.fileIds.every(fileId => core.state.files.some(f => f.id === fileId && agent.channelIds.includes(f.channelId)))).map(({ tokenHash, ...s }) => s);
    case 'list_pairings': if (!(agent.reviewGroups || []).includes('pairing')) fail('No se autorizó administrar vínculos.', 403); return core.snapshot().pairings;
    case 'send_file': {
      if (!agent.allowSendFiles) fail('No se autorizó enviar archivos.', 403);
      peer(p.peerId); const file = core.resource(p.fileId); assertChannel(file.channelId);
      const result = await core.sendFile(p); const transfer = core.transfers.get(result.id); if (transfer) transfer.agentId = agent.id;
      core.audit('Archivo enviado por agente', `${file.name} → ${peer(p.peerId).name}`, agent.name); return result;
    }
    case 'send_direct_message': {
      if (!agent.allowDirectMessages) fail('No se autorizó enviar mensajes a equipos.', 403);
      const target = peer(p.peerId), text = cleanText(p.text, 4000); if (!text) fail('Mensaje vacío.');
      const message = core.chat.send(target.id, text, 'chat', agent.id);
      core.audit('Mensaje directo de agente', target.name, agent.name); return { id: message.id, status: message.status };
    }
    case 'send_decision': {
      const decPayload = { title: p.title, context: p.context, options: p.options, allowFreeText: Boolean(p.allowFreeText), requireStepup: Boolean(p.requireStepup) };
      if (p.peerId) {
        if (!agent.allowDirectMessages) fail('No se autorizó enviar decisiones a equipos.', 403);
        const target = peer(p.peerId);
        const message = core.chat.send(target.id, cleanText(p.title, 140) || 'Decisión pendiente', 'decision', agent.id, { decision: decPayload });
        core.audit('Tarjeta de decisión enviada', target.name, agent.name);
        return { id: message.id, status: message.status, decision: message.decision };
      }
      if (!agent.allowMessages) fail('No se autorizó publicar tarjetas de decisión en canales.', 403);
      const channelId = p.channelId || 'personal';
      assertChannel(channelId);
      const message = core.chat.postChannelDecision(channelId, decPayload, agent.id, agent.name);
      core.audit('Tarjeta de decisión publicada', channelId, agent.name);
      return { id: message.id, status: message.status, decision: message.decision };
    }
    case 'share_secret': {
      if (!agent.allowDirectMessages && !agent.allowSendFiles) fail('No se autorizó transmitir secretos entre equipos.', 403);
      const target = peer(p.peerId);
      if (!target) fail('Equipo no autorizado.', 404);
      const key = cleanText(p.key, 100);
      const value = String(p.value || '').slice(0, 8192);
      const ttl = Number.isInteger(p.ttlSeconds) ? Math.min(86400, Math.max(60, p.ttlSeconds)) : 3600;
      if (!key || !value) fail('Clave o valor de secreto inválido.');
      let recipientEncKey = target.encryptionKey;
      if (!recipientEncKey) {
        const info = await requestPeer(target, '/peer/info', { timeout: 3000 });
        if (info?.id !== target.id || typeof info?.encryptionKey !== 'string') fail('El equipo destino todavía no expone una clave X25519 para secretos E2E.', 409);
        recipientEncKey = info.encryptionKey;
        target.encryptionKey = recipientEncKey;
      }
      const envelope = sealEphemeralSecret({
        senderId: core.me.id,
        recipientId: target.id,
        key,
        value,
        ttlSeconds: ttl,
        senderSigningPrivateKey: core.identity.private.signingKey,
        recipientEncryptionPublicKey: recipientEncKey,
      });
      const delivery = await requestPeer(target, '/peer/secret', { identity: core.identity, method: 'POST', body: envelope, timeout: 5000 });
      core.audit('Secreto E2E transmitido por agente', `${key} → ${target.name}`, agent.name);
      return { ok: true, suite: envelope.suite, target: target.name, key, expiresAt: delivery.expiresAt || (Date.now() + ttl * 1000) };
    }
    case 'list_secrets': {
      if (!agent.allowReadMessages && !agent.allowDirectMessages && !agent.allowSendFiles) fail('No se autorizó consultar secretos en memoria.', 403);
      return { secrets: core.secretVault.list() };
    }
    case 'get_secret': {
      if (!agent.allowDirectMessages && !agent.allowSendFiles) fail('No se autorizó leer secretos en memoria.', 403);
      const key = cleanText(p.key, 100);
      if (!key) fail('Indicá la clave del secreto.');
      const entry = p.consume ? core.secretVault.consume(key) : core.secretVault.get(key);
      if (!entry) fail('El secreto no existe o ya venció.', 404);
      core.audit('Secreto E2E leído por agente', key, agent.name);
      return entry;
    }
    case 'request_action': {
      const payload = JSON.parse(JSON.stringify(p.payload || {}));
      const binding = await validateReview(core, agent, p.action, payload);
      assertLive(agent);
      if (core.state.approvals.filter(a => a.agentId === agent.id).length >= 10) fail('Hay demasiadas solicitudes pendientes.', 429);
      const pending = { id: id(), agentId: agent.id, agentName: agent.name, kind: 'operation', binding, action: p.action, label: REVIEW_ACTIONS[p.action][1], payload, status: 'pending', expiresAt: Date.now() + 10 * 60000 };
      core.state.approvals.push(pending); core.audit('Operación solicitada por agente', pending.label, agent.name);
      core.emit('incoming', { kind: 'agent-review', title: 'Aprobación pendiente', body: `${agent.name}: ${pending.label}` });
      core.broadcastApprovalOffer(pending);
      void core.bridges?.notifyAgentApproval(pending, p.payload?.channelId || agent.channelIds?.[0] || 'personal').catch(() => {});
      return { status: 'requires_human_approval', approvalId: pending.id, label: pending.label, expiresAt: pending.expiresAt };
    }
    case 'get_request_status': {
      const pending = core.state.approvals.find(a => a.id === p.id && a.agentId === agent.id);
      if (pending) {
        if (pending.expiresAt <= Date.now()) {
          core.recordApprovalResult(pending.id, { agentId: agent.id, status: 'expired', expiresAt: pending.expiresAt });
          core.state.approvals = core.state.approvals.filter(a => a.id !== pending.id);
          core.save();
          return { status: 'expired', expiresAt: pending.expiresAt };
        }
        return { status: pending.status || 'pending', expiresAt: pending.expiresAt };
      }
      const result = core.agentResults.get(p.id) || (core.state.approvalHistory || []).find(h => h.id === p.id && h.agentId === agent.id);
      if (!result || result.agentId !== agent.id) return { status: 'not_available' };
      const { agentId, ...publicValue } = result; return publicValue;
    }

    case 'list_channels': return core.state.channels.filter(c => agent.channelIds.includes(c.id)).map(c => c.catalog && !agent.allowReadMessages ? { ...c, catalog: { ...c.catalog, messages: [] } } : c);
    case 'list_files': assertChannel(p.channelId); return core.channel(p.channelId).remote ? core.channel(p.channelId).catalog?.files || [] : core.state.files.filter(f => f.channelId === p.channelId);
    case 'send_message': {
      if (!agent.bot && (core.channel(p.channelId).remote || core.channel(p.channelId).members?.length)) fail('El agente solo guarda notas en canales privados. Publicá el contenido compartido desde la app con revisión humana.', 403);
      assertChannel(p.channelId); if (!agent.allowMessages) fail('La integración no puede publicar mensajes.', 403);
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
          const fileName = `ag_${id().replace(/[^a-z0-9]/gi, '').slice(0, 16)}.${ext}`;
          const dest = path.join(core.mediaCache.thumbsDir, fileName);
          await fsp.mkdir(core.mediaCache.thumbsDir, { recursive: true });
          await fsp.writeFile(dest, buf);
          image = `/api/cache/thumb/${fileName}`;
          imageName = cleanText(p.imageName || `imagen.${ext}`, 120);
        }
      }
      const extras = messageExtras(p);
      // A structured card (e.g. an assistant's roster) is a valid message on its own.
      if (!text && !image && !extras.card) fail('Mensaje vacío.');
      const message = {
        id: id(),
        channelId: p.channelId,
        text,
        ...(image ? { image, imageName } : {}),
        author: `${agent.bot ? 'Bot' : 'Agente'} · ${agent.name}`,
        authorId: agent.id,
        bot: Boolean(agent.bot),
        ...extras,
        at: Date.now(),
      };
      core.state.messages.push(message);
      core.save();
      core.emit('change');
      core.audit('Nota de agente', core.channel(p.channelId).name, agent.name);
      void core.bridges?.notifyChannelMessage(core.channel(p.channelId), message).catch(() => {});
      return message;
    }
    case 'publish_file': {
      if (core.channel(p.channelId).remote || core.channel(p.channelId).members?.length) fail('El agente solo importa copias en canales privados. Publicá en el canal desde la app con revisión humana.', 403);
      assertChannel(p.channelId); if (!agent.allowPublish) fail('La integración no puede publicar archivos.', 403);
      if (typeof p.path !== 'string' || !path.isAbsolute(p.path)) fail('Indicá una ruta absoluta.');
      const requested = path.resolve(p.path);
      const real = await fsp.realpath(requested);
      if (!agent.roots.some(root => core.within(root, real))) {
        fail('El archivo está fuera de las carpetas autorizadas para este agente.', 403);
      }
      const handle = await fsp.open(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
      try {
        const stat = await handle.stat(); if (!stat.isFile()) fail('Solo se pueden publicar archivos regulares.');
        const result = await core.ingest(handle.createReadStream({ autoClose: false }), { channelId: p.channelId, name: path.basename(real), size: stat.size, author: `Agente · ${agent.name}` }); return result;
      } finally { await handle.close(); }
    }
    case 'propose_improvement': {
      const canPropose = Boolean(agent.allowMessages || agent.allowDirectMessages || agent.allowTaskRequest || agent.allowTaskRespond);
      if (!canPropose) fail('No se autorizó enviar propuestas de mejora desde este agente.', 403);
      const CATEGORIES = new Set(['ux', 'security', 'performance', 'protocol', 'feature', 'bugfix', 'docs']);
      const PRIORITIES = new Set(['low', 'medium', 'high']);
      const title = cleanText(p.title, 140);
      const summary = cleanText(p.summary, 2000);
      if (!title || title.length < 4) fail('Indicá un título descriptivo de al menos 4 caracteres.');
      if (!summary || summary.length < 10) fail('Indicá un resumen claro de al menos 10 caracteres.');
      const category = CATEGORIES.has(p.category) ? p.category : 'feature';
      const priority = PRIORITIES.has(p.priority) ? p.priority : 'medium';
      const files = (Array.isArray(p.files) ? p.files : [])
        .map(f => cleanText(f, 200))
        .filter(f => f && !/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(f))
        .slice(0, 20);
      const plan = (Array.isArray(p.plan) ? p.plan : [])
        .map(s => cleanText(s, 240))
        .filter(Boolean)
        .slice(0, 12);
      core.state.proposals ||= [];
      const now = Date.now();
      const dup = core.state.proposals.find(
        ex => ex.agentId === agent.id
          && ex.status === 'pending'
          && ex.title.toLowerCase() === title.toLowerCase()
          && (now - (ex.createdAt || 0)) < 3600000
      );
      if (dup) return { ok: true, ...dup, deduplicated: true };

      const targetPeer = p.peerId ? peer(p.peerId) : null;
      if (p.peerId && !agent.allowDirectMessages) fail('No se autorizó enviar propuestas a equipos.', 403);
      if (p.channelId) assertChannel(p.channelId);
      const autoChannelId = !targetPeer && p.channelId
        ? p.channelId
        : (!targetPeer && agent.allowMessages && Array.isArray(agent.channelIds) && agent.channelIds.length
          ? (agent.channelIds.includes('personal') ? 'personal' : agent.channelIds[0])
          : '');
      if (p.channelId && !agent.allowMessages) fail('La integración no puede publicar en canales.', 403);

      const proposal = {
        id: id(),
        agentId: agent.id,
        agentName: agent.name,
        title,
        summary,
        category,
        priority,
        files,
        plan,
        status: 'pending',
        createdAt: now,
        channelId: autoChannelId || null,
        peerId: targetPeer?.id || null,
        decisionId: null,
        review: null,
      };

      const ctxParts = [summary];
      if (plan.length) ctxParts.push(`Plan: ${plan.slice(0, 3).join(' → ')}`);
      if (files.length) ctxParts.push(`Archivos: ${files.slice(0, 4).join(', ')}${files.length > 4 ? ` (+${files.length - 4})` : ''}`);
      const decPayload = {
        title: cleanText(`[Mejora · ${category}/${priority}] ${title}`, 140),
        context: cleanText(ctxParts.join('\n'), 500),
        options: [
          { id: 'approve', label: 'Aprobar mejora' },
          { id: 'defer', label: 'Diferir / Revisar' },
          { id: 'reject', label: 'Rechazar' },
        ],
        allowFreeText: true,
        requireStepup: Boolean(p.requireStepup),
        proposalId: proposal.id,
      };

      if (targetPeer) {
        const msg = core.chat.send(targetPeer.id, decPayload.title, 'decision', agent.id, { decision: decPayload });
        proposal.decisionId = msg.id;
      } else if (autoChannelId) {
        const msg = core.chat.postChannelDecision(autoChannelId, decPayload, agent.id, agent.name);
        proposal.decisionId = msg.id;
      } else {
        core.emit('incoming', { kind: 'agent-review', title: 'Nueva propuesta de mejora', body: `${agent.name}: ${title}` });
      }

      core.state.proposals.push(proposal);
      if (core.state.proposals.length > 200) core.state.proposals = core.state.proposals.slice(-200);
      core.save();
      core.emit('change');
      core.audit('Propuesta de mejora de agente', `${category}/${priority} · ${title}`, agent.name);
      return { ok: true, id: proposal.id, status: proposal.status, category, priority, decisionId: proposal.decisionId, createdAt: proposal.createdAt };
    }
    case 'list_proposals': {
      const statusFilter = cleanText(p.status || 'all', 24).toLowerCase();
      const catFilter = cleanText(p.category || 'all', 24).toLowerCase();
      const all = Array.isArray(core.state.proposals) ? core.state.proposals : [];
      const visible = all
        .filter(item => item.agentId === agent.id || agent.allowReadMessages || agent.fullWorkspace)
        .filter(item => statusFilter === 'all' || item.status === statusFilter)
        .filter(item => catFilter === 'all' || item.category === catFilter)
        .slice(-100)
        .reverse();
      return { proposals: visible };
    }
    case 'create_share': {
      if (!agent.allowShareRequests) fail('La integración no puede solicitar enlaces.', 403);
      if (!Array.isArray(p.fileIds) || !p.fileIds.length) fail('Seleccioná archivos.');
      for (const fileId of p.fileIds) assertChannel(core.resource(fileId).channelId);
      if (core.state.approvals.filter(a => a.agentId === agent.id).length >= 10) fail('Hay demasiadas solicitudes pendientes.', 429);
      const payload = { fileIds: [...new Set(p.fileIds)], minutes: Number(p.minutes ?? 15) };
      if (!Number.isInteger(payload.minutes) || payload.minutes < 1 || payload.minutes > 1440) fail('Duración inválida.');
      const pending = { id: id(), agentId: agent.id, agentName: agent.name, action: 'share.create', payload, filenames: payload.fileIds.map(fileId => core.resource(fileId).name), expiresAt: Date.now() + 10 * 60000 };
      core.state.approvals.push(pending); core.audit('Enlace solicitado por agente', pending.filenames.join(', '), agent.name);
      core.emit('incoming', { kind: 'agent-review', title: 'Aprobación pendiente', body: `${agent.name} solicita compartir archivos.` });
      return { status: 'requires_human_approval', approvalId: pending.id, note: 'El enlace se entrega en la interfaz local al usuario que lo aprueba. No se publica automáticamente.' };
    }
    default: fail('Herramienta no permitida.', 403);
  }
}
