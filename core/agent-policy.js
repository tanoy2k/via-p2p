import fs from 'node:fs';
import { isAbsolute as pathIsAbsolute } from 'node:path';
export const REVIEW_SCHEMAS = JSON.parse(fs.readFileSync(new URL('./agent-actions.json', import.meta.url), 'utf8'));
// The MCP gateway has its own allowlist. An owner action is never exposed implicitly.
export const REVIEW_ACTIONS = {
  'channel.create': ['channels', 'Crear un canal'],
  'channel.update': ['channels', 'Actualizar un canal (nombre, visibilidad o permisos)'],
  'channel.delete': ['channels', 'Eliminar o salir de un canal'],
  'channel.configure': ['channels', 'Cambiar miembros de un canal'],
  'channel.invite': ['channels', 'Invitar un miembro a un canal'],
  'channel.member.update': ['channels', 'Actualizar permisos de un miembro del canal'],
  'channel.member.remove': ['channels', 'Retirar un miembro de un canal'],
  'channel.respond': ['channels', 'Responder una invitación de canal'],
  'channel.publish': ['channels', 'Publicar una copia en un canal'],
  'channel.download': ['channels', 'Descargar una copia de un canal'],
  'channel.refresh': ['channels', 'Actualizar el catálogo de un canal'],
  'message.send': ['channels', 'Publicar una nota en un canal compartido'],
  'message.read': ['messages', 'Marcar un mensaje como leído'],
  'file.import': ['files', 'Importar este archivo por única vez'],
  'file.remove': ['files', 'Borrar una copia de Vía y desactivar sus enlaces'],
  'file.open': ['files', 'Abrir un archivo con su aplicación'],
  'file.reveal': ['files', 'Mostrar una copia en su carpeta'],
  'share.create': ['shares', 'Crear un enlace temporal de descarga'],
  'share.update': ['shares', 'Cambiar la duración de un enlace'],
  'share.revoke': ['shares', 'Desactivar un enlace'],
  'transfer.accept': ['receiving', 'Aceptar un archivo entrante'],
  'transfer.cancel': ['transfers', 'Cancelar una transferencia'],
  'device.check': ['devices', 'Comprobar la conexión de un equipo'],
  'device.rename': ['settings', 'Cambiar el nombre visible de este equipo'],
  'device.revoke': ['devices', 'Revocar el vínculo con un equipo'],
  'pair.invite': ['pairing', 'Generar una invitación de vinculación'],
  'pair.start': ['pairing', 'Solicitar una nueva vinculación'],
  'pair.accept': ['pairing', 'Aprobar un nuevo equipo: comparar códigos antes de aceptar'],
  'pair.reject': ['pairing', 'Rechazar una vinculación'],
  'preferences.attention': ['settings', 'Cambiar la recepción prioritaria'],
  'update.publish': ['updates', 'Publicar una actualización Android firmada'],
  'update.withdraw': ['updates', 'Retirar la actualización Android ofrecida'],
  'agent.create': ['administration', 'Crear otra credencial con los permisos mostrados'],
  'agent.update': ['administration', 'Actualizar permisos de una integración'],
  'agent.revoke': ['administration', 'Revocar una credencial de agente'],
  'agent.delete': ['administration', 'Eliminar una credencial de agente'],
};
// Everyday operations: allowed inside the daily-tasks window the owner chooses.
// Everything else (agents, devices, pairings, updates, settings and deleting backups) always
// asks for a verification from the last 5 minutes.
export const EVERYDAY_ACTIONS = new Set([
  'channel.create', 'channel.configure', 'channel.respond', 'channel.publish', 'channel.download', 'channel.refresh',
  'message.send', 'message.read', 'file.import', 'file.open', 'file.reveal',
  'share.create', 'share.update', 'share.revoke', 'transfer.accept', 'transfer.cancel',
]);
// Agent roles offered by the Agents screen: presets of a grant's own permission flags (agent.create).
const NONE = { fullWorkspace: false, allowReadMessages: false, allowMessages: false, allowDirectMessages: false, allowPublish: false, allowSendFiles: false, allowReceiveRequests: false, allowReadShares: false, allowShareLinks: false, allowShareRequests: false };
export const AGENT_ROLES = Object.freeze({
  reader: Object.freeze({ ...NONE, allowReadMessages: true, reviewGroups: ['messages'] }),
  editor: Object.freeze({ ...NONE, allowReadMessages: true, allowMessages: true, reviewGroups: ['channels', 'messages'] }),
  operator: Object.freeze({ ...NONE, fullWorkspace: true }),
});
// Requests per minute an agent may make to /api/mcp.
export const AGENT_RPM_CHOICES = Object.freeze([30, 60, 120, 300]);
export const AGENT_DEFAULT_RPM = 120;

export const REVIEW_GROUPS = {
  channels: 'Canales, miembros y publicaciones', files: 'Importar con revisión, abrir, mostrar y borrar copias',
  shares: 'Crear, cambiar y desactivar enlaces', receiving: 'Solicitar aceptación de archivos',
  transfers: 'Cancelar transferencias', devices: 'Comprobar y revocar equipos',
  pairing: 'Nuevas vinculaciones (comparar códigos)', settings: 'Nombre y preferencias',
  messages: 'Marcar mensajes leídos', updates: 'Distribución de actualizaciones Android',
  administration: 'Administración de otras credenciales (nunca se entregan al agente)',
};
const deny = message => { throw Object.assign(new Error(message), { status: 403 }); };
export function assertLive(grant) {
  if (!grant || grant.revokedAt || grant.expiresAt && grant.expiresAt <= Date.now()) deny('La autorización del agente venció o fue revocada.');
}
export function channelScope(core, grant, id) {
  if (!grant.fullWorkspace && !grant.channelIds.includes('*') && !grant.channelIds.includes(id)) deny('El canal está fuera del permiso de esta integración.');
  return core.channel(id);
}
export function peerScope(core, grant, id) {
  if (!grant.fullWorkspace && !(grant.peerIds || []).includes('*') && !(grant.peerIds || []).includes(id)) deny('El dispositivo está fuera del permiso de esta integración.');
  const peer = core.state.peers.find(p => p.id === id); if (!peer) deny('El dispositivo ya no está vinculado.');
  return peer;
}
export function transferScope(core, grant, id) {
  const t = core.transfers.get(id); if (!t) deny('Transferencia no disponible.');
  peerScope(core, grant, t.peerId);
  if (t.direction === 'in') { if (!grant.allowReceiveRequests) deny('No se autorizó al agente a recibir archivos.'); }
  else if (t.agentId !== grant.id) deny('El agente solo puede controlar los envíos que inició.');
  return t;
}
export async function validateReview(core, grant, command, p) {
  assertLive(grant);
  if (!Object.hasOwn(REVIEW_ACTIONS, command) || !(grant.reviewGroups || []).includes(REVIEW_ACTIONS[command][0])) deny('Esta operación no está autorizada para el agente.');
  if (!p || typeof p !== 'object' || Array.isArray(p) || JSON.stringify(p).length > 8192) deny('Parámetros inválidos.');
  const schema = REVIEW_SCHEMAS[command];
  if (schema.required.some(k => p[k] === undefined) || Object.keys(p).some(k => !Object.hasOwn(schema.properties, k))) deny('Faltan parámetros o hay campos no permitidos.');
  for (const [key, value] of Object.entries(p)) {
    const rule = schema.properties[key], type = rule.type;
    if (type === 'array' ? !Array.isArray(value) || value.length > 100 || value.some(x => typeof x !== 'string')
      : type === 'object' ? (!value || typeof value !== 'object' || Array.isArray(value))
      : type === 'integer' ? !Number.isSafeInteger(value)
      : typeof value !== type) deny(`Tipo inválido: ${key}`);
    if (rule.enum && !rule.enum.includes(value) || rule.minimum !== undefined && value < rule.minimum || rule.maximum !== undefined && value > rule.maximum || rule.maxLength !== undefined && value.length > rule.maxLength) deny(`Valor inválido: ${key}`);
  }
  if (p.channelId) channelScope(core, grant, p.channelId);
  if (['channel.configure', 'channel.refresh', 'channel.update', 'channel.delete', 'channel.invite', 'channel.member.update', 'channel.member.remove'].includes(command)) channelScope(core, grant, p.id);
  if (command === 'channel.configure') {
    for (const id of p.peerIds || []) peerScope(core, grant, id);
    for (const member of core.channel(p.id).members || []) if (!(p.peerIds || []).includes(member.peerId)) peerScope(core, grant, member.peerId);
  }
  if (command === 'channel.invite') {
    const resolved = core.channels.findPeerByHandleOrId(p.peerId || p.handle);
    if (!resolved) deny('El dispositivo o usuario no está vinculado.');
    peerScope(core, grant, resolved.id);
  }
  if (['channel.member.update', 'channel.member.remove'].includes(command) && p.peerId) peerScope(core, grant, p.peerId);
  if (command === 'channel.respond') {
    const invite = core.state.channelInvites?.find(i => i.id === p.id); if (!invite) deny('Invitación no disponible.');
    peerScope(core, grant, invite.ownerId);
  }
  if (command === 'file.import') {
    if (!grant.allowPublish) deny('No se autorizó importar copias.');
    const channel = channelScope(core, grant, p.channelId);
    if (channel.remote || channel.members?.length) deny('Esta importación solo puede crear una copia en un canal privado.');
    if (!pathIsAbsolute(p.path)) deny('Indicá una ruta absoluta.');
    const io = await import('node:fs/promises');
    const real = await io.realpath(p.path), stat = await io.stat(real);
    if (!stat.isFile() || stat.size > 5 * 1024 ** 3) deny('Seleccioná un archivo regular de hasta 5 GB.');
    p.path = real;
    return { path: real, dev: stat.dev, ino: stat.ino, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs };
  }
  if (command.startsWith('file.')) channelScope(core, grant, core.resource(p.id).channelId);
  if (p.fileId && command !== 'channel.download') channelScope(core, grant, core.resource(p.fileId).channelId);
  if (command === 'share.create') for (const id of p.fileIds || []) channelScope(core, grant, core.resource(id).channelId);
  if (command === 'share.update' || command === 'share.revoke') {
    const share = core.state.shares.find(s => s.id === p.id); if (!share) deny('Enlace no disponible.');
    for (const id of share.fileIds) channelScope(core, grant, core.resource(id).channelId);
  }
  if (command.startsWith('transfer.')) transferScope(core, grant, p.id);
  if (command === 'device.check' || command === 'device.revoke') peerScope(core, grant, p.id);
  if (command === 'message.read') {
    const message = core.state.messages.find(m => m.id === p.id); if (!message) deny('Mensaje no disponible.');
    if (message.peerId) peerScope(core, grant, message.peerId); else channelScope(core, grant, message.channelId);
  }
  if (command === 'pair.accept' || command === 'pair.reject') {
    const pair = core.incomingPair.get(p.id); if (!pair || pair.expiresAt <= Date.now()) deny('Vinculación no disponible.');
  }
  if (command === 'update.publish') {
    const real = await core.realAgentPath(grant, p.manifestPath); p.manifestPath = real;
    // The APK itself must also stay inside the authorized root, including symlinks.
    const fs = await import('node:fs/promises'), path = await import('node:path');
    const stat = await fs.stat(real); if (stat.size > 16384) deny('Manifiesto inválido.');
    const manifest = JSON.parse(await fs.readFile(real, 'utf8'));
    if (typeof manifest.file !== 'string' || !/^[A-Za-z0-9._-]+\.apk$/.test(manifest.file)) deny('APK inválido.');
    await core.realAgentPath(grant, path.join(path.dirname(real), manifest.file));
    core.updates.validate(manifest);
    return { version: manifest.versionName, versionCode: manifest.versionCode, sha256: manifest.sha256, size: manifest.size, file: manifest.file };
  }
}
export function publicResult(grant, command, result) {
  if (command === 'agent.create') return { completed: true, credentialDeliveredTo: 'owner_ui_only' };
  if (command === 'pair.invite') return { completed: true, invitationDeliveredTo: 'owner_ui_only' };
  if (command === 'share.create' && !grant.allowShareLinks) return { completed: true, linkDeliveredTo: 'owner_ui_only' };
  return result ?? {};
}

export function describeReview(core, pending) {
  const p = pending.payload || {}, details = [];
  const share = pending.action.startsWith('share.') && p.id ? core.state.shares.find(s => s.id === p.id) : null;
  const fileIds = [...new Set([...(p.fileIds || []), ...(share?.fileIds || []), p.fileId, pending.action.startsWith('file.') && pending.action !== 'file.import' ? p.id : null].filter(Boolean))];
  if (share) details.push(`Enlace: ${share.label}`);
  if (pending.action === 'channel.configure') { const c = core.state.channels.find(c => c.id === p.id); for (const member of c?.members || []) if (!(p.peerIds || []).includes(member.peerId)) details.push(`Se retira del canal: ${core.state.peers.find(d => d.id === member.peerId)?.name || member.peerId}`); }
  if (pending.action.startsWith('transfer.')) { const t = core.transfers.get(p.id); if (t) details.push(`Transferencia: ${t.name} · ${t.peerName} · ${t.direction === 'in' ? 'Recibir' : 'Enviar'}`); }
  if (['agent.revoke', 'agent.delete', 'agent.update'].includes(pending.action)) { const a = core.state.agents.find(a => a.id === p.id); if (a) details.push(`Credencial: ${a.name}`); }
  if (pending.action === 'file.import') details.push(`Archivo de origen: ${p.path}`, `Tamaño: ${pending.binding?.size || 0} bytes`, 'Autoriza solo la copia de este archivo. No habilita su carpeta ni modifica el original.');
  if (pending.action === 'update.publish' && pending.binding) details.push(`Actualización: ${pending.binding.version} · ${pending.binding.file} · SHA-256 ${pending.binding.sha256}`);
  for (const id of fileIds) { const f = core.state.files.find(f => f.id === id); if (f) details.push(`Archivo: ${f.name}`); }
  const channels = [...new Set([...(p.channelIds || []), p.channelId, ['channel.configure', 'channel.refresh', 'channel.update', 'channel.delete', 'channel.invite', 'channel.member.update', 'channel.member.remove'].includes(pending.action) ? p.id : null].filter(Boolean))];
  for (const id of channels) { const c = core.state.channels.find(c => c.id === id); if (c) details.push(`Canal: ${c.name}`); }
  for (const id of [...new Set([...(p.peerIds || []), p.peerId, ['device.revoke', 'device.check'].includes(pending.action) ? p.id : null].filter(Boolean))]) { const peer = core.state.peers.find(d => d.id === id); if (peer) details.push(`Equipo: ${peer.name}`); }
  if (pending.action === 'file.remove') details.push('Borra la copia de Vía y desactiva sus enlaces. El original y las copias descargadas se conservan.');
  if (pending.action.startsWith('pair.') && p.id) { const pair = core.incomingPair.get(p.id); if (pair) details.push(`Compará el código ${pair.code} con ${pair.peer.name}. No apruebes si no coincide.`); }
  const agent = core.state.agents.find(a => a.id === pending.agentId);
  if (pending.action === 'share.create' && agent?.allowShareLinks) details.push('Este agente tiene permiso para recibir el enlace completo cuando lo apruebes.');
  return details;
}
