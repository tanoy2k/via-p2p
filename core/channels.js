import { cleanRoomId, cleanRooms, messageExtras } from './rooms.js';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { id, digest, token, signature, equal } from './identity.js';
import { requestPeer } from './transport.js';

const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
const clean = (value, n) => String(value ?? '').trim().slice(0, n);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const remoteId = (ownerId, channelId) => `remote_${digest(`${ownerId}\n${channelId}`).slice(0, 32)}`;
const VALID_COLORS = ['teal', 'blue', 'amber', 'rose'];
const DEFAULT_REACTION_EMOJIS = ['❤️', '🔥', '👏', '⚡', '🎉', '🙏'];
const VALID_HOOK_KINDS = ['donation', 'stream_alert', 'paid_subscription', 'custom_reaction'];

function normalizeReactions(input, base = null) {
  const prev = base && typeof base === 'object' ? base : {};
  const enabled = typeof input?.enabled === 'boolean' ? input.enabled : (typeof prev.enabled === 'boolean' ? prev.enabled : true);
  const allowCustom = typeof input?.allowCustom === 'boolean' ? input.allowCustom : (typeof prev.allowCustom === 'boolean' ? prev.allowCustom : true);
  const rawEmojis = Array.isArray(input?.emojis) ? input.emojis : (Array.isArray(prev.emojis) ? prev.emojis : DEFAULT_REACTION_EMOJIS);
  const emojis = [...new Set(rawEmojis.map(e => clean(e, 16)).filter(Boolean))].slice(0, 16);
  return { enabled, allowCustom, emojis: emojis.length ? emojis : [...DEFAULT_REACTION_EMOJIS] };
}

function normalizeHooks(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const h of input.slice(0, 12)) {
    if (!h || typeof h !== 'object') continue;
    const kind = VALID_HOOK_KINDS.includes(h.kind) ? h.kind : 'donation';
    const webhookUrl = clean(h.webhookUrl || '', 400);
    if (webhookUrl && !/^https?:\/\/.+/i.test(webhookUrl)) continue;
    out.push({
      id: validId(h.id) ? h.id : id(),
      kind,
      label: clean(h.label || '', 60) || (kind === 'donation' ? 'Donación' : kind === 'stream_alert' ? 'Alerta en stream' : kind === 'paid_subscription' ? 'Suscripción paga' : 'Reacción custom'),
      enabled: h.enabled !== false,
      webhookUrl,
      amountHint: clean(h.amountHint || '', 40),
      triggerEmoji: clean(h.triggerEmoji || '', 16),
    });
  }
  return out;
}

function recordChannelAction(c, action, detail = '', actor = 'Propietario') {
  c.recentActions = Array.isArray(c.recentActions) ? c.recentActions : [];
  c.recentActions.unshift({
    id: id(),
    at: Date.now(),
    actor: clean(actor, 60) || 'Propietario',
    action: clean(action, 80),
    detail: clean(detail, 240),
  });
  if (c.recentActions.length > 50) c.recentActions.length = 50;
}

export const CHANNEL_PERMISSION_KEYS = [
  'canRead',
  'canPostMessages',
  'canPublishFiles',
  'canDownloadFiles',
  'canDeleteOwn',
  'canInviteMembers',
  'canRemoveMembers',
  'canManageChannel',
  'canManagePermissions',
  'canAddAdmins',
];

export function rolePresetPermissions(role = 'editor') {
  if (role === 'owner' || role === 'admin') {
    return {
      canRead: true,
      canPostMessages: true,
      canPublishFiles: true,
      canDownloadFiles: true,
      canDeleteOwn: true,
      canInviteMembers: true,
      canRemoveMembers: true,
      canManageChannel: true,
      canManagePermissions: true,
      canAddAdmins: true,
    };
  }
  if (role === 'reader') {
    return {
      canRead: true,
      canPostMessages: false,
      canPublishFiles: false,
      canDownloadFiles: true,
      canDeleteOwn: false,
      canInviteMembers: false,
      canRemoveMembers: false,
      canManageChannel: false,
      canManagePermissions: false,
      canAddAdmins: false,
    };
  }
  return {
    canRead: true,
    canPostMessages: true,
    canPublishFiles: true,
    canDownloadFiles: true,
    canDeleteOwn: true,
    canInviteMembers: false,
    canRemoveMembers: false,
    canManageChannel: false,
    canManagePermissions: false,
    canAddAdmins: false,
  };
}

export function normalizePermissions(input, fallbackRole = 'editor', base = null) {
  const preset = rolePresetPermissions(fallbackRole);
  const src = { ...preset, ...(base && typeof base === 'object' ? base : {}) };
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const key of CHANNEL_PERMISSION_KEYS) {
      if (typeof input[key] === 'boolean') src[key] = input[key];
    }
  }
  const out = {};
  for (const key of CHANNEL_PERMISSION_KEYS) out[key] = Boolean(src[key]);
  return out;
}

export function deriveMemberRole(perms = {}) {
  const match = preset => CHANNEL_PERMISSION_KEYS.every(k => Boolean(perms[k]) === preset[k]);
  if (match(rolePresetPermissions('admin'))) return 'admin';
  if (match(rolePresetPermissions('editor'))) return 'editor';
  if (match(rolePresetPermissions('reader'))) return 'reader';
  return 'custom';
}

export function resolveMemberPermissions(member) {
  if (!member) return rolePresetPermissions('reader');
  const fallback = member.role === 'reader' ? 'reader' : (member.role === 'admin' || member.role === 'owner') ? 'admin' : 'editor';
  return normalizePermissions(member.permissions, fallback);
}

export class Channels {
  constructor(core) {
    this.core = core; this.running = true; this.polling = false; this.nextPoll = 0; this.uploads = new Map(); this.publications = new Map();
    core.state.channelInvites ||= [];
    for (const c of core.state.channels) {
      if (c.remote) c.remote.online = false;
      if (!c.remote) {
        c.ownerId ||= core.me.id;
        c.members ||= [];
        c.visibility = c.id === 'personal' ? 'private' : (c.visibility === 'public' ? 'public' : 'private');
        if (c.visibility === 'public' && !c.publicToken) c.publicToken = token();
        c.defaultPermissions = normalizePermissions(c.defaultPermissions, 'reader');
        c.members = c.members.map(m => {
          const perms = resolveMemberPermissions(m);
          const role = m.role === 'admin' ? 'admin' : (m.role === 'custom' ? 'custom' : deriveMemberRole(perms));
          return { ...m, permissions: perms, role };
        });
      }
      if (c.id === 'personal' && ['Mis dispositivos', 'Mis equipos'].includes(c.name)) {
        c.name = 'Privado';
        c.description = 'Solo en este equipo. No se comparte con los dispositivos vinculados.';
      }
      if (!c.remote && (c.systemGeneral || c.name === 'General' || c.name === 'Vía Messenger')) {
        c.systemGeneral = true;
        c.name = 'Vía Messenger';
        c.description = 'Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.';
        if (c.broadcastMode === undefined) c.broadcastMode = true;
      }
    }
    if (core.state.channels.length <= 1 && !core.state.channels.some(c => !c.remote && (c.systemGeneral || c.name === 'Vía Messenger' || c.name === 'General'))) {
      core.state.channels.push({
        id: id(), name: 'Vía Messenger', description: 'Novedades oficiales, guía rápida de funciones y primeros pasos en Vía.',
        color: 'blue', ownerId: core.me.id, visibility: 'private', broadcastMode: true,
        defaultPermissions: rolePresetPermissions('editor'), members: [], systemGeneral: true, createdAt: Date.now()
      });
    }
    // Auto-include linked peers as editors in the shared Vía Messenger channel so all devices see all updates
    const gen = core.state.channels.find(c => !c.remote && (c.systemGeneral || c.name === 'Vía Messenger' || c.name === 'General'));
    if (gen && Array.isArray(core.state.peers) && core.state.peers.length) {
      gen.members = Array.isArray(gen.members) ? gen.members : [];
      for (const peer of core.state.peers) {
        if (!peer?.id || gen.members.some(m => m.peerId === peer.id)) continue;
        gen.members.push({
          peerId: peer.id,
          name: peer.name || 'Equipo',
          status: 'pending',
          role: 'editor',
          permissions: rolePresetPermissions('editor'),
          nextInvite: 0,
        });
      }
    }
    core.save();
  }

  peer(peerId) { return this.core.state.peers.find(p => p.id === peerId); }

  findPeerByHandleOrId(ref) {
    const cleanRef = clean(ref, 100);
    if (!cleanRef) return null;
    const direct = this.peer(cleanRef);
    if (direct) return direct;
    const nick = cleanRef.replace(/^@+/, '').toLowerCase();
    return this.core.state.peers.find(p =>
      (p.via?.nick || '').toLowerCase() === nick
      || (p.chatIdentity?.handle || '').toLowerCase() === nick
      || (p.name || '').replace(/^@+/, '').toLowerCase() === nick
    ) || null;
  }

  owned(channelId) {
    const c = this.core.channel(channelId);
    if (c.remote) fail('Solo el anfitrión puede administrar este canal.', 403);
    return c;
  }

  // Another device of my own account acts as the owner of the channels I host (docs/sync.md §4): no member row, and
  // checked against my signed device map on every request, so a device taken out of the map loses access at once.
  ownDevice(c, peerId) {
    if (c.id === 'personal' || c.systemGeneral) return false;
    const peer = this.peer(peerId);
    return Boolean(peer && this.core.chat?.isOwn?.(peer));
  }

  authorize(channelId, peerId, requirement = false) {
    const c = this.owned(channelId);
    const own = this.ownDevice(c, peerId);
    const member = own ? null : c.members?.find(m => m.peerId === peerId && m.status === 'accepted');
    if (!own && !member) fail('Ya no tenés acceso a este canal.', 403);
    const perms = own ? rolePresetPermissions('owner') : resolveMemberPermissions(member);
    if (!perms.canRead) fail('Tu rol en este canal no tiene permiso de consulta (lectura desactivada).', 403);
    const key = requirement === true ? 'canPostMessages' : (typeof requirement === 'string' ? requirement : '');
    if (key && !perms[key]) {
      const messages = {
        canPostMessages: 'Tu rol en este canal permite solo lectura y no publicar mensajes.',
        canPublishFiles: 'Tu rol en este canal permite solo lectura y no subir archivos.',
        canDownloadFiles: 'Tu rol en este canal permite solo lectura en línea y no descargar archivos.',
        canDeleteOwn: 'Tu permiso en este canal no permite eliminar contenido.',
        canInviteMembers: 'Tu permiso en este canal no permite invitar miembros.',
        canRemoveMembers: 'Tu rol o permisos en este canal no permiten expulsar integrantes.',
        canManageChannel: 'Tu permiso en este canal no permite administrar la configuración.',
        canManagePermissions: 'Tu rol no permite editar permisos de integrantes.',
        canAddAdmins: 'Solo el propietario o un administrador autorizado puede gestionar otros administradores.',
      };
      fail(messages[key] || 'Tu rol en este canal permite solo lectura.', 403);
    }
    return { channel: c, member, permissions: perms };
  }

  summary(c) {
    const core = this.core;
    return {
      channelId: c.id,
      name: c.name,
      description: c.description || '',
      rooms: c.rooms || [],
      color: c.color || 'blue',
      visibility: c.id === 'personal' ? 'private' : (c.visibility === 'public' ? 'public' : 'private'),
      broadcastMode: c.broadcastMode !== false,
      reactions: normalizeReactions(c.reactions),
      welcomeMessage: c.welcomeMessage || '',
      discussionGroupId: c.discussionGroupId || null,
      hooks: Array.isArray(c.hooks) ? c.hooks : [],
      defaultPermissions: normalizePermissions(c.defaultPermissions, 'reader'),
      ownerId: c.ownerId || core.me.id,
      ownerName: core.displayName,
      deputies: (c.members || []).filter(m => m.status === 'accepted' && m.role === 'admin').map(m => m.peerId),
      groupName: 'Mis equipos',
      canPublish: true,
      members: [
        { id: core.me.id, name: core.displayName, status: 'accepted', role: 'owner', permissions: rolePresetPermissions('owner') },
        ...(c.members || []).map(m => {
          const perms = resolveMemberPermissions(m);
          return {
            id: m.peerId,
            name: this.peer(m.peerId)?.name || m.name || 'Equipo desvinculado',
            status: m.status,
            role: ['owner', 'admin', 'editor', 'reader', 'custom'].includes(m.role) ? m.role : deriveMemberRole(perms),
            hasException: Boolean(m.hasException || m.role === 'custom'),
            permissions: perms,
          };
        })
      ]
    };
  }

  group() {
    const devices = [{ id: this.core.me.id, name: this.core.me.name, self: true, direct: true }, ...this.core.state.peers.map(p => ({ id: p.id, name: p.name, direct: true }))];
    for (const c of this.core.state.channels) if (c.remote?.active) for (const m of c.catalog?.members || []) if (m.status === 'accepted' && !devices.some(d => d.id === m.id)) devices.push({ id: m.id, name: m.name, direct: false, viaHost: c.remote.ownerName, channelName: c.name });
    return { id: this.core.me.id, name: 'Mis equipos', devices, description: 'Vínculos directos y participantes de los canales aceptados. Cada canal define su acceso.' };
  }

  create(p = {}) {
    const name = clean(p.name, 60);
    if (!name) fail('El canal necesita un nombre.');
    const visibility = p.visibility === 'public' ? 'public' : 'private';
    const broadcastMode = p.broadcastMode !== false;
    const defaultPermissions = normalizePermissions(p.defaultPermissions, p.defaultRole || (broadcastMode ? 'reader' : 'editor'));
    const c = {
      id: id(),
      ownerId: this.core.me.id,
      members: [],
      name,
      description: clean(p.description, 200),
      color: VALID_COLORS.includes(p.color) ? p.color : 'blue',
      visibility,
      broadcastMode,
      reactions: normalizeReactions(p.reactions),
      welcomeMessage: clean(p.welcomeMessage || '', 300),
      discussionGroupId: validId(p.discussionGroupId) ? p.discussionGroupId : null,
      hooks: normalizeHooks(p.hooks),
      recentActions: [],
      defaultPermissions,
      ...(visibility === 'public' ? { publicToken: token() } : {}),
      createdAt: Date.now(),
    };
    recordChannelAction(c, 'Canal creado', `${name} (${visibility === 'public' ? 'Público' : 'Privado'} · ${broadcastMode ? 'Difusión' : 'Conversación'})`, this.core.me.name);
    this.core.state.channels.push(c);
    const initialPeerIds = Array.isArray(p.peerIds) && p.peerIds.length
      ? p.peerIds
      : (Array.isArray(p.members)
        ? p.members.map(m => (typeof m === 'string' ? m : (m?.peerId || m?.id))).filter(Boolean)
        : []);
    if (initialPeerIds.length) {
      this.configure({ id: c.id, peerIds: initialPeerIds, roles: p.roles, permissionsByPeer: p.permissionsByPeer });
    }
    this.core.save();
    this.core.audit('Canal creado', `${name} (${visibility === 'public' ? 'Público' : 'Privado'})`);
    this.core.emit('change');
    return c;
  }

  async update(p = {}) {
    const cur = this.core.channel(p.id);
    if (cur.remote) {
      if (!cur.remote.active) fail('El acceso a este canal terminó.', 403);
      const perms = cur.catalog?.permissions || {};
      if (p.defaultPermissions !== undefined && !perms.canManagePermissions && !perms.canManageChannel) {
        fail('Tu rol no permite editar permisos generales del canal.', 403);
      }
      if (p.defaultPermissions === undefined && !perms.canManageChannel) {
        fail('Tu permiso en este canal no permite administrar la configuración.', 403);
      }
      const peer = this.peer(cur.remote.ownerId);
      if (!peer) fail('El anfitrión no está vinculado.');
      await this.core.remoteChat.paired(peer, '/peer/channels/update', {
        identity: this.core.identity,
        method: 'POST',
        body: { ...p, id: cur.remote.channelId },
      });
      await this.sync(cur);
      return { channel: cur };
    }
    const c = this.owned(p.id);
    const changes = [];
    if (p.name !== undefined) {
      if (c.id === 'personal' && clean(p.name, 60) !== c.name) {
        fail('El nombre de Privado es reservado.', 400);
      }
      const nextName = clean(p.name, 60);
      if (!nextName) fail('El canal necesita un nombre.');
      if (nextName !== c.name) {
        const prev = c.name;
        c.name = nextName;
        changes.push(`nombre: ${prev} → ${nextName}`);
      }
    }
    if (p.rooms !== undefined) {
      const nextRooms = cleanRooms(p.rooms);
      if (JSON.stringify(nextRooms) !== JSON.stringify(c.rooms || [])) {
        c.rooms = nextRooms;
        changes.push(`salas: ${nextRooms.map(r => r.name).join(', ') || 'ninguna'}`);
      }
    }
    if (p.description !== undefined) {
      const nextDesc = clean(p.description, 200);
      if (nextDesc !== (c.description || '')) {
        c.description = nextDesc;
        changes.push('descripción');
      }
    }
    if (p.color !== undefined) {
      if (!VALID_COLORS.includes(p.color)) fail('Color de canal inválido.');
      c.color = p.color;
    }
    if (p.visibility !== undefined) {
      if (!['private', 'public'].includes(p.visibility)) fail('Visibilidad inválida (private o public).');
      if (c.id === 'personal' && p.visibility === 'public') fail('Privado no puede hacerse público.');
      if (c.visibility !== p.visibility) {
        c.visibility = p.visibility;
        if (c.visibility === 'public') {
          c.publicToken = c.publicToken || token();
        } else {
          delete c.publicToken;
        }
        changes.push(`acceso: ${c.visibility === 'public' ? 'público' : 'privado'}`);
      }
    }
    if (p.broadcastMode !== undefined) {
      const nextBroadcast = Boolean(p.broadcastMode);
      if (c.broadcastMode !== nextBroadcast) {
        c.broadcastMode = nextBroadcast;
        changes.push(nextBroadcast ? 'modo difusión (viewers)' : 'modo conversación abierta');
      }
    }
    if (p.reactions !== undefined) {
      c.reactions = normalizeReactions(p.reactions, c.reactions);
      changes.push(c.reactions.enabled ? `reacciones activas (${c.reactions.emojis.length})` : 'reacciones desactivadas');
    }
    if (p.welcomeMessage !== undefined) {
      const nextWelcome = clean(p.welcomeMessage, 300);
      if (nextWelcome !== (c.welcomeMessage || '')) {
        c.welcomeMessage = nextWelcome;
        changes.push(nextWelcome ? 'mensaje de bienvenida actualizado' : 'mensaje de bienvenida quitado');
      }
    }
    if (p.discussionGroupId !== undefined) {
      const nextGroup = p.discussionGroupId && validId(p.discussionGroupId) ? p.discussionGroupId : null;
      if (nextGroup && nextGroup === c.id) fail('El grupo de conversación no puede ser el mismo canal.');
      if (nextGroup !== (c.discussionGroupId || null)) {
        c.discussionGroupId = nextGroup;
        const target = nextGroup ? this.core.state.channels.find(x => x.id === nextGroup) : null;
        changes.push(target ? `grupo de conversación: ${target.name}` : 'grupo de conversación desvinculado');
      }
    }
    if (p.hooks !== undefined) {
      c.hooks = normalizeHooks(p.hooks);
      const enabledCount = c.hooks.filter(h => h.enabled).length;
      changes.push(`hooks programables (${enabledCount} activos)`);
    }
    if (p.rotatePublicToken === true && c.visibility === 'public') {
      c.publicToken = token();
      changes.push('enlace público renovado');
    }
    if (p.defaultPermissions !== undefined) {
      if (c.id === 'personal') fail('Privado no admite permisos externos.');
      c.defaultPermissions = normalizePermissions(p.defaultPermissions, 'reader', c.defaultPermissions);
      changes.push('permisos predeterminados');
    }
    c.updatedAt = Date.now();
    if (changes.length) {
      recordChannelAction(c, 'Configuración actualizada', changes.join(' · '), this.core.me.name);
    }
    this.core.save();
    this.core.audit('Canal actualizado', `${c.name}${changes.length ? ` · ${changes.join(', ')}` : ''}`);
    this.core.emit('change');
    void this.broadcastSync(c);
    return { channel: c };
  }

  async triggerHook(p = {}) {
    const c = this.core.channel(p.channelId || p.id);
    const hooks = Array.isArray(c.hooks) ? c.hooks : [];
    const hook = hooks.find(h => h.id === p.hookId);
    if (!hook) fail('Hook no encontrado en este canal.', 404);
    if (!hook.enabled) fail('Este hook está desactivado.', 400);
    const actor = clean(p.actor || this.core.me.name, 60) || this.core.me.name;
    const note = clean(p.note || '', 180);
    const amount = clean(p.amount || hook.amountHint || '', 40);
    const payload = {
      schema: 'via.channel.hook/1',
      eventId: id(),
      at: Date.now(),
      channelId: c.id,
      channelName: c.name,
      hook: { id: hook.id, kind: hook.kind, label: hook.label, triggerEmoji: hook.triggerEmoji || '' },
      actor,
      amount,
      note,
      test: Boolean(p.test),
    };
    const sig = signature(this.core.me.privateKey, JSON.stringify(payload));
    let delivered = false;
    let status = 0;
    let error = '';
    if (hook.webhookUrl) {
      try {
        const res = await fetch(hook.webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Via-Event': 'channel.hook',
            'X-Via-Signature': sig,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(4000),
        });
        status = res.status;
        delivered = res.ok;
      } catch (err) {
        error = err?.message || 'Error al contactar webhook';
      }
    }
    const detail = `${hook.label}${amount ? ` (${amount})` : ''}${note ? ` · ${note}` : ''}${hook.webhookUrl ? (delivered ? ` · webhook OK (${status})` : ` · webhook sin respuesta`) : ' · evento local'}`;
    recordChannelAction(c, p.test ? 'Prueba de hook' : 'Acción de canal disparada', detail, actor);
    this.core.save();
    this.core.audit('Hook de canal', `${c.name} · ${detail}`);
    this.core.emit('change');
    return { ok: true, delivered, status, error, event: payload };
  }

  async remove(p = {}) {
    if (!p?.id) fail('Indicá el canal.');
    if (p.id === 'personal') fail('El espacio Privado no se puede eliminar.', 400);
    const c = this.core.channel(p.id);
    if (c.remote) {
      this.core.state.channels = this.core.state.channels.filter(x => x.id !== c.id);
      this.core.save();
      this.core.audit('Saliste del canal', c.name);
      this.core.emit('change');
      return { ok: true, id: c.id, left: true };
    }
    const isCurrentOwner = !c.ownerId || c.ownerId === this.core.me.id;
    const activeMembers = (c.members || []).filter(m => m.status === 'accepted' && m.peerId !== this.core.me.id);
    if (isCurrentOwner && activeMembers.length > 0 && !p.forceDelete) {
      const hasDeputy = activeMembers.some(m => m.role === 'admin');
      fail(
        hasDeputy
          ? 'Sos el propietario de este grupo. Antes de salir debés transferir la propiedad a uno de los sustitutos (Admin) o a otro integrante.'
          : 'Sos el propietario de este grupo. Antes de salir debés designar un sustituto (Admin) y transferirle la propiedad.',
        409
      );
    }
    for (const m of (c.members || [])) {
      this.abort(c.id, m.peerId);
      void this.notifyRemoved(c.id, m.peerId);
    }
    const channelFiles = this.core.state.files.filter(f => f.channelId === c.id);
    const removedFileIds = new Set(channelFiles.map(f => f.id));
    for (const file of channelFiles) {
      this.cancelFile(file.id);
      for (const transfer of this.core.transfers.values()) {
        if (transfer.fileId === file.id) this.core.cancelTransfer(transfer.id);
      }
      this.core.filePreviews?.revoke(file.id);
      for (const share of this.core.state.shares) {
        if (share.fileIds.includes(file.id)) {
          share.revokedAt = Date.now();
          this.core.abortDownloads(share.id);
        }
      }
      await fs.rm(path.dirname(this.core.storedPath(file)), { force: true, recursive: true }).catch(() => {});
    }
    this.core.state.files = this.core.state.files.filter(f => !removedFileIds.has(f.id));
    const beforeMsgs = this.core.state.messages.length;
    this.core.state.messages = this.core.state.messages.filter(m => m.channelId !== c.id);
    const removedMessages = beforeMsgs - this.core.state.messages.length;
    if (Array.isArray(this.core.state.telegramArchives)) {
      this.core.state.telegramArchives = this.core.state.telegramArchives.filter(a => a.channelId !== c.id);
    }
    this.core.state.channels = this.core.state.channels.filter(x => x.id !== c.id);
    this.core.save();
    this.core.audit('Canal eliminado', `${c.name} · ${channelFiles.length} archivos · ${removedMessages} notas`);
    this.core.emit('change');
    return { ok: true, id: c.id, removedFiles: channelFiles.length, removedMessages };
  }

  configure(p = {}) {
    const c = this.owned(p.id);
    if (c.id === 'personal') fail('Privado no se comparte. Publicá una copia en Vía Messenger u otro canal.');
    const previous = c.members || [];
    const roles = { ...(p.roles || {}) };
    const permissionsByPeer = { ...(p.permissionsByPeer || {}) };
    let peerIds = Array.isArray(p.peerIds) ? p.peerIds : null;

    if (Array.isArray(p.members)) {
      if (!peerIds) peerIds = p.members.map(m => m?.peerId || m?.id).filter(Boolean);
      for (const entry of p.members) {
        const pid = entry?.peerId || entry?.id;
        if (!pid) continue;
        if (entry.role) roles[pid] = entry.role;
        if (entry.permissions && typeof entry.permissions === 'object') permissionsByPeer[pid] = entry.permissions;
      }
    }
    if (!Array.isArray(peerIds) || peerIds.length > 50) fail('Elegí hasta 50 equipos vinculados.');
    const ids = [...new Set(peerIds)];
    ids.forEach(pid => { if (!this.peer(pid)) fail('Primero vinculá el equipo que querés agregar.'); });

    for (const peerId of ids) {
      if (roles[peerId] && !['admin', 'editor', 'reader', 'custom'].includes(roles[peerId])) fail('Rol de participante inválido.');
    }
    for (const m of previous) {
      if (!ids.includes(m.peerId)) {
        this.abort(c.id, m.peerId);
        void this.notifyRemoved(c.id, m.peerId);
      }
    }
    c.members = ids.map(peerId => {
      const old = previous.find(m => m.peerId === peerId && m.status !== 'rejected');
      const requestedRole = roles[peerId] || old?.role || 'editor';
      const rawPerms = permissionsByPeer[peerId];
      const permissions = rawPerms
        ? normalizePermissions(rawPerms, requestedRole === 'custom' ? 'editor' : requestedRole)
        : (roles[peerId] && roles[peerId] !== 'custom'
          ? rolePresetPermissions(roles[peerId])
          : resolveMemberPermissions(old || { role: requestedRole }));
      if (!permissions.canDownloadFiles) this.abort(c.id, peerId);
      const role = rawPerms ? deriveMemberRole(permissions) : (roles[peerId] || deriveMemberRole(permissions));
      return {
        ...(old || { peerId, status: 'pending', nextInvite: 0 }),
        peerId,
        role,
        permissions,
      };
    });
    if (p.visibility !== undefined || p.defaultPermissions !== undefined) {
      this.update({
        id: c.id,
        ...(p.visibility !== undefined ? { visibility: p.visibility } : {}),
        ...(p.defaultPermissions !== undefined ? { defaultPermissions: p.defaultPermissions } : {}),
      });
    } else {
      this.core.save();
      this.core.emit('change');
    }
    this.core.audit('Miembros del canal actualizados', `${c.name} · ${ids.length} equipos seleccionados`);
    this.nextPoll = 0;
    void this.tick();
    void this.broadcastSync(c);
    return { channel: c };
  }

  inviteMember(p = {}) {
    const c = this.owned(p.id || p.channelId);
    if (c.id === 'personal') fail('Privado no admite invitados.');
    const peer = this.findPeerByHandleOrId(p.peerId || p.handle || p.nick);
    if (!peer) fail('No encontramos ese equipo o @usuario entre tus contactos vinculados.');
    if (p.role && !['admin', 'editor', 'reader', 'custom'].includes(p.role)) fail('Rol de participante inválido.');
    const previous = c.members || [];
    const old = previous.find(m => m.peerId === peer.id);
    const nextRole = p.role || old?.role || 'editor';
    const permissions = p.permissions
      ? normalizePermissions(p.permissions, nextRole === 'custom' ? 'editor' : nextRole, old?.permissions)
      : rolePresetPermissions(nextRole === 'custom' ? 'editor' : nextRole);
    const member = {
      ...(old && old.status !== 'rejected' ? old : { peerId: peer.id, status: 'pending', nextInvite: 0 }),
      peerId: peer.id,
      name: peer.name,
      role: p.permissions ? deriveMemberRole(permissions) : nextRole,
      permissions,
    };
    c.members = [...previous.filter(m => m.peerId !== peer.id), member];
    this.core.save();
    this.core.audit('Invitación a canal', `${peer.name} → ${c.name}`);
    this.core.emit('change');
    this.nextPoll = 0;
    void this.tick();
    void this.broadcastSync(c);
    return { channel: c, member };
  }

  transferOwnership(p = {}) {
    const c = this.owned(p.id || p.channelId);
    if (c.id === 'personal') fail('Privado no permite transferir propiedad.', 400);
    const nextOwnerId = clean(p.newOwnerPeerId || p.peerId, 100);
    if (!nextOwnerId) fail('Indicá el nuevo propietario del grupo.');
    const member = (c.members || []).find(m => m.peerId === nextOwnerId && m.status === 'accepted');
    if (!member) fail('El nuevo propietario debe ser un integrante activo del grupo (recomendado: Sustituto Admin).', 404);
    c.previousOwnerId = c.ownerId || this.core.me.id;
    c.ownerId = nextOwnerId;
    member.role = 'owner';
    member.permissions = rolePresetPermissions('owner');
    this.core.save();
    this.core.audit('Propiedad transferida', `${member.name || 'Integrante'} ahora es propietario de ${c.name}`);
    this.core.emit('change');
    void this.broadcastSync(c);
    return { ok: true, channel: c, newOwnerPeerId: nextOwnerId };
  }

  async updateMember(p = {}) {
    const c = this.core.channel(p.id);
    if (c.remote) {
      if (!c.remote.active) fail('El acceso a este canal terminó.', 403);
      const perms = c.catalog?.permissions || {};
      const targetMb = (c.catalog?.members || []).find(m => m.id === p.peerId);
      const touchesAdmin = p.role === 'admin' || targetMb?.role === 'admin';
      if (p.peerId === (c.remote.ownerId || '')) fail('No podés modificar al propietario del canal.', 403);
      if (touchesAdmin && !perms.canAddAdmins) fail('Solo el propietario o un administrador con poder para añadir admins puede editar administradores.', 403);
      if (!touchesAdmin && !perms.canManagePermissions && !perms.canManageChannel) fail('Tu rol o permisos en este canal no permiten editar integrantes.', 403);
      const peer = this.peer(c.remote.ownerId);
      if (!peer) fail('El anfitrión no está vinculado.');
      const res = await this.core.remoteChat.paired(peer, '/peer/channels/member', {
        identity: this.core.identity,
        method: 'POST',
        body: { id: c.remote.channelId, peerId: p.peerId, role: p.role, permissions: p.permissions, resetException: p.resetException, operation: 'update' },
      });
      await this.sync(c);
      return { channel: c, member: res?.member || null };
    }
    this.owned(p.id);
    if (p.peerId === (c.ownerId || this.core.me.id)) fail('No podés modificar al propietario del canal.', 403);
    const member = c.members?.find(m => m.peerId === p.peerId);
    if (!member) fail('Ese equipo no es miembro del canal.', 404);
    if (p.role && !['admin', 'editor', 'reader', 'custom'].includes(p.role)) fail('Rol de participante inválido.');
    const actorPerms = p.actorPerms || null;
    const touchesAdmin = p.role === 'admin' || member.role === 'admin';
    if (actorPerms) {
      if (touchesAdmin && !actorPerms.canAddAdmins) fail('Solo el propietario o un administrador con poder para añadir admins puede editar administradores.', 403);
      if (!touchesAdmin && !actorPerms.canManagePermissions && !actorPerms.canManageChannel) fail('Tu rol no permite editar permisos de integrantes.', 403);
    }
    if (p.resetException === true) {
      const defPerms = normalizePermissions(c.defaultPermissions, 'editor');
      member.permissions = defPerms;
      member.hasException = false;
      member.role = deriveMemberRole(defPerms);
    } else {
      const keepAdmin = p.role === 'admin' || (p.role === undefined && member.role === 'admin');
      const baseRole = p.role && p.role !== 'custom' ? p.role : (member.role === 'custom' ? 'editor' : (member.role || 'editor'));
      const nextPerms = p.permissions
        ? normalizePermissions(p.permissions, baseRole, p.role && p.role !== 'custom' ? null : member.permissions)
        : rolePresetPermissions(baseRole);
      member.permissions = nextPerms;
      if (keepAdmin) {
        member.role = 'admin';
        member.hasException = false;
      } else {
        member.role = p.role === 'custom' ? 'custom' : deriveMemberRole(nextPerms);
        member.hasException = member.role === 'custom' || Boolean(p.hasException);
      }
    }
    if (!member.permissions.canDownloadFiles) this.abort(c.id, member.peerId);
    this.core.save();
    this.core.audit('Permisos de miembro actualizados', `${this.peer(member.peerId)?.name || member.peerId} en ${c.name}`);
    this.core.emit('change');
    void this.broadcastSync(c);
    return { channel: c, member };
  }

  async removeMember(p = {}) {
    const c = this.core.channel(p.id);
    if (c.remote) {
      if (!c.remote.active) fail('El acceso a este canal terminó.', 403);
      const perms = c.catalog?.permissions || {};
      const targetMb = (c.catalog?.members || []).find(m => m.id === p.peerId);
      if (p.peerId === (c.remote.ownerId || '')) fail('No podés expulsar al propietario del canal.', 403);
      if (targetMb?.role === 'admin' && !perms.canAddAdmins) fail('Solo el propietario o un administrador autorizado puede expulsar a otro administrador.', 403);
      if (!perms.canRemoveMembers && !perms.canManageChannel) fail('Tu rol o permisos en este canal no permiten expulsar integrantes.', 403);
      const peer = this.peer(c.remote.ownerId);
      if (!peer) fail('El anfitrión no está vinculado.');
      await this.core.remoteChat.paired(peer, '/peer/channels/member', {
        identity: this.core.identity,
        method: 'POST',
        body: { id: c.remote.channelId, peerId: p.peerId, operation: 'remove' },
      });
      await this.sync(c);
      return { ok: true, channel: c };
    }
    this.owned(p.id);
    if (p.peerId === (c.ownerId || this.core.me.id)) fail('No podés expulsar al propietario del canal.', 403);
    const member = c.members?.find(m => m.peerId === p.peerId);
    if (!member) fail('Ese equipo no forma parte del canal.', 404);
    const actorPerms = p.actorPerms || null;
    if (actorPerms) {
      if (member.role === 'admin' && !actorPerms.canAddAdmins) fail('Solo el propietario o un administrador autorizado puede expulsar a otro administrador.', 403);
      if (!actorPerms.canRemoveMembers && !actorPerms.canManageChannel) fail('Tu rol o permisos en este canal no permiten expulsar integrantes.', 403);
    }
    c.members = (c.members || []).filter(m => m.peerId !== p.peerId);
    this.abort(c.id, p.peerId);
    void this.notifyRemoved(c.id, p.peerId);
    this.core.save();
    this.core.audit('Miembro retirado del canal', `${this.peer(p.peerId)?.name || p.peerId} ← ${c.name}`);
    this.core.emit('change');
    void this.broadcastSync(c);
    return { ok: true, channel: c };
  }

  joinPublicFromPeer(peer, p = {}) {
    const c = this.owned(p.channelId);
    if (c.visibility !== 'public' || !c.publicToken) fail('Este canal es privado y requiere invitación.', 403);
    if (!equal(digest(String(p.publicToken || '')), digest(c.publicToken))) fail('El enlace público del canal no es válido o fue renovado.', 403);
    const defaultPerms = normalizePermissions(c.defaultPermissions, 'reader');
    const old = c.members?.find(m => m.peerId === peer.id);
    if (!old) {
      c.members.push({
        peerId: peer.id,
        name: peer.name,
        status: 'accepted',
        role: deriveMemberRole(defaultPerms),
        permissions: defaultPerms,
      });
      this.core.save();
      this.core.audit('Nuevo miembro en canal público', `${peer.name} → ${c.name}`);
      this.core.emit('change');
    } else if (old.status !== 'accepted') {
      old.status = 'accepted';
      old.permissions = old.permissions || defaultPerms;
      old.role = deriveMemberRole(old.permissions);
      this.core.save();
      this.core.emit('change');
    }
    return this.catalog(c.id, peer.id);
  }

  async joinPublicRemote(p = {}) {
    const peer = this.peer(p.peerId);
    if (!peer) fail('Primero vinculá o agregá al anfitrión.', 400);
    const data = await this.core.remoteChat.paired(peer, '/peer/channels/join', {
      identity: this.core.identity,
      method: 'POST',
      body: { channelId: p.channelId, publicToken: p.publicToken }
    });
    const localId = remoteId(peer.id, p.channelId);
    const c = {
      id: localId,
      name: clean(data.name, 60) || 'Canal público',
      description: clean(data.description, 200),
      color: VALID_COLORS.includes(data.color) ? data.color : 'blue',
      visibility: 'public',
      members: [],
      remote: { ownerId: peer.id, channelId: p.channelId, ownerName: peer.name, active: true, online: true },
      catalog: data,
      createdAt: Date.now()
    };
    this.core.state.channels = [...this.core.state.channels.filter(x => x.id !== localId), c];
    await this.sync(c);
    this.core.audit('Te uniste a canal público', c.name);
    return { channel: c };
  }

  // A channel hosted by another device of my account, learned through the account sync (core/device-sync.js): a stub
  // like joinPublicRemote() but without the invitation, since the host lets my devices in by its signed map. Only what
  // the descriptor carries, cleaned like an invitation; the rest comes from the host's catalog.
  mirror(ownerId, d = {}) {
    if (!validId(d.channelId) || !clean(d.name, 60) || !validId(ownerId)) return null;
    const localId = remoteId(ownerId, d.channelId);
    let c = this.core.state.channels.find(x => x.id === localId);
    if (c && !c.remote) return null;
    const fields = {
      name: clean(d.name, 60), description: clean(d.description, 200), color: VALID_COLORS.includes(d.color) ? d.color : 'blue',
      visibility: d.visibility === 'public' ? 'public' : 'private', broadcastMode: d.broadcastMode !== false, rooms: cleanRooms(d.rooms),
    };
    if (c) { Object.assign(c, fields); c.remote.active = true; c.remote.mirror = true; }
    else {
      c = { id: localId, ...fields, members: [], remote: { ownerId, channelId: d.channelId, ownerName: clean(this.peer(ownerId)?.name, 60) || 'Mi equipo', active: true, online: false, mirror: true }, catalog: { files: [], messages: [], members: [] }, createdAt: Date.now() };
      this.core.state.channels.push(c);
    }
    this.core.state.channelInvites = (this.core.state.channelInvites || []).filter(i => i.id !== localId);
    void this.sync(c).catch(() => {});
    return c;
  }

  unmirror(ownerId, channelId, host = ownerId) {
    const ids = new Set([ownerId, host].filter(validId).map(o => remoteId(o, channelId)));
    const before = this.core.state.channels.length;
    this.core.state.channels = this.core.state.channels.filter(c => !(c.remote && ids.has(c.id)));
    return this.core.state.channels.length !== before;
  }

  async broadcastSync(c) {
    if (!c || c.remote) return;
    const accepted = (c.members || []).filter(m => m.status === 'accepted');
    if (!accepted.length) return;
    await Promise.allSettled(accepted.map(async m => {
      const peer = this.peer(m.peerId);
      if (!peer) return;
      try {
        await this.core.remoteChat.paired(peer, '/peer/channels/invite', { identity: this.core.identity, method: 'POST', body: this.summary(c) });
      } catch {}
    }));
  }

  async notifyRemoved(channelId, peerId) { const peer = this.peer(peerId); if (peer) try { await this.core.remoteChat.paired(peer, '/peer/channels/revoke', { identity: this.core.identity, method: 'POST', body: { channelId } }); } catch {} }

  async invite(c, member) {
    const peer = this.peer(member.peerId); if (!peer) return;
    member.nextInvite = Date.now() + 30000;
    try { await this.core.remoteChat.paired(peer, '/peer/channels/invite', { identity: this.core.identity, method: 'POST', body: this.summary(c) }); member.error = null; }
    catch (error) { member.error = error.status === 404 ? 'Actualizá Vía en ese equipo para usar canales compartidos.' : 'Esperando conexión con el equipo.'; }
  }

  receiveInvite(peer, p) {
    if (!validId(p.channelId) || !clean(p.name, 60) || !Array.isArray(p.members) || p.members.length > 51) fail('Invitación de canal inválida.');
    const localId = remoteId(peer.id, p.channelId), existing = this.core.state.channels.find(c => c.id === localId);
    const mappedMembers = p.members.map(m => ({
      id: clean(m.id, 100),
      name: clean(m.name, 60),
      status: clean(m.status, 20),
      role: ['owner', 'admin', 'editor', 'reader', 'custom'].includes(m.role) ? m.role : 'editor',
      permissions: resolveMemberPermissions(m),
    }));
    if (existing?.remote?.active) {
      existing.name = clean(p.name, 60);
      existing.description = clean(p.description, 200);
      if (VALID_COLORS.includes(p.color)) existing.color = p.color;
      existing.visibility = p.visibility === 'public' ? 'public' : 'private';
      existing.catalog = { ...(existing.catalog || {}), members: mappedMembers };
      this.core.save(); this.core.emit('change');
      void this.sync(existing).catch(() => {});
      return { ok: true };
    }
    const invites = this.core.state.channelInvites;
    if (invites.length >= 50 && !invites.some(i => i.id === localId)) fail('Hay demasiadas invitaciones pendientes.', 429);
    const invitation = {
      id: localId, ownerId: peer.id, ownerName: peer.name, channelId: p.channelId,
      name: clean(p.name, 60), description: clean(p.description, 200),
      color: VALID_COLORS.includes(p.color) ? p.color : 'blue',
      visibility: p.visibility === 'public' ? 'public' : 'private',
      members: mappedMembers,
      expiresAt: Date.now() + 7 * 86400000
    };
    this.core.state.channelInvites = [...invites.filter(i => i.id !== localId), invitation];
    this.core.save(); this.core.emit('change');
    if (!invites.some(i => i.id === localId)) this.core.emit('incoming', { title: 'Invitación a un canal', body: `${peer.name} te invita a ${invitation.name}.` });
    return { ok: true };
  }

  async respond(p) {
    const invitation = this.core.state.channelInvites.find(i => i.id === p.id && i.expiresAt > Date.now()); if (!invitation) fail('La invitación venció.');
    const peer = this.peer(invitation.ownerId); if (!peer) fail('El anfitrión ya no está vinculado.', 403);
    try {
      await this.core.remoteChat.paired(peer, '/peer/channels/respond', { identity: this.core.identity, method: 'POST', body: { channelId: invitation.channelId, accept: Boolean(p.accept) } });
    } catch (err) {
      fail(`No se pudo conectar con el anfitrión (${peer.name || 'equipo'}): ${err.message || 'sin respuesta'}. Verificá que esté en la misma red.`);
    }
    if (p.accept) {
      const c = {
        id: invitation.id, name: invitation.name, description: invitation.description,
        color: invitation.color || 'blue', visibility: invitation.visibility || 'private',
        members: [], remote: { ownerId: peer.id, channelId: invitation.channelId, ownerName: peer.name, active: true },
        catalog: { files: [], messages: [], members: invitation.members }, createdAt: Date.now()
      };
      this.core.state.channels = [...this.core.state.channels.filter(x => x.id !== c.id), c]; await this.sync(c);
    }
    this.core.state.channelInvites = this.core.state.channelInvites.filter(i => i.id !== p.id); this.core.audit(p.accept ? 'Canal aceptado' : 'Canal rechazado', invitation.name); return {};
  }

  async sync(c) {
    const peer = this.peer(c.remote.ownerId);
    // A mirrored channel whose host this device has not met yet (its device map is still on the way) waits for it.
    if (!peer && c.remote.mirror) { c.remote.online = false; return; }
    if (!peer) { c.remote.active = false; c.catalog = { files: [], messages: [], members: [] }; return; }
    try {
      const data = await this.core.remoteChat.paired(peer, `/peer/channels/catalog/${c.remote.channelId}`, { identity: this.core.identity });
      if (!Array.isArray(data.files) || !Array.isArray(data.messages) || data.files.length > 200 || data.messages.length > 100 || !Array.isArray(data.members) || data.members.length > 51) throw new Error('Catálogo inválido.');
      data.files.forEach(f => { if (!validId(f.id) || !Number.isSafeInteger(f.size) || f.size < 0 || f.size > 5 * 1024 ** 3 || !/^[a-f0-9]{64}$/.test(f.sha256)) throw new Error('Archivo de catálogo inválido.'); });
      c.name = clean(data.name, 60);
      c.description = clean(data.description, 200);
      if (VALID_COLORS.includes(data.color)) c.color = data.color;
      c.visibility = data.visibility === 'public' ? 'public' : 'private';
      c.rooms = cleanRooms(data.rooms);
      const selfPerms = normalizePermissions(data.permissions, data.canPublish === false ? 'reader' : 'editor');
      c.catalog = {
        canPublish: data.canPublish !== false,
        permissions: selfPerms,
        visibility: c.visibility,
        defaultPermissions: normalizePermissions(data.defaultPermissions, 'reader'),
        files: data.files.map(f => ({ id: f.id, name: clean(f.name, 180), size: f.size, sha256: f.sha256, createdAt: Number(f.createdAt) || 0, author: clean(f.author, 60) })),
        messages: data.messages.map(m => ({ id: clean(m.id, 100), text: clean(m.text, 4000), author: clean(m.author, 60), authorId: clean(m.authorId, 100), at: Number(m.at) || 0, ...messageExtras(m) })),
        members: data.members.map(m => ({ id: clean(m.id, 100), name: clean(m.name, 60), status: clean(m.status, 20), role: ['owner', 'admin', 'editor', 'reader', 'custom'].includes(m.role) ? m.role : 'editor', hasException: Boolean(m.hasException || m.role === 'custom'), permissions: resolveMemberPermissions(m) })),
        totalFiles: Number(data.totalFiles) || data.files.length,
        totalMessages: Number(data.totalMessages) || data.messages.length
      };
      c.remote.ownerName = clean(data.ownerName, 60) || peer.name; c.remote.active = true; c.remote.online = true; c.remote.error = null; c.remote.updatedAt = Date.now();
    } catch (error) {
      c.remote.online = false; c.remote.error = error.status === 403 ? 'El anfitrión retiró tu acceso.' : 'El anfitrión no está disponible. Volvé a intentar cuando esté conectado.';
      if ([401, 403, 404].includes(error.status)) { c.remote.active = false; c.catalog = { files: [], messages: [], members: [] }; }
    }
    this.core.save(); this.core.emit('change');
  }

  async tick() {
    if (!this.running || this.polling || Date.now() < this.nextPoll) return;
    this.polling = true; this.nextPoll = Date.now() + 7000;
    try { await Promise.allSettled(this.core.state.channels.flatMap(c => c.remote ? (c.remote.active && this.dueForSync(c) ? [this.sync(c)] : []) : (c.members || []).filter(m => m.status === 'pending' && (m.nextInvite || 0) < Date.now()).map(m => this.invite(c, m)))); }
    finally { this.polling = false; }
  }

  // Owners reachable only through the relay are polled less often to stay within its daily budget.
  dueForSync(c) {
    if (this.core.remoteChat?.isPeerReachableLocally?.(c.remote.ownerId)) return true;
    this.relaySyncAt ||= new Map();
    if (Date.now() - (this.relaySyncAt.get(c.id) || 0) < 30000) return false;
    this.relaySyncAt.set(c.id, Date.now());
    return true;
  }

  catalog(channelId, peerId) {
    const { channel: c, permissions } = this.authorize(channelId, peerId, 'canRead');
    const files = this.core.state.files.filter(f => f.channelId === c.id);
    const messages = this.core.state.messages.filter(m => m.channelId === c.id);
    const canPublish = Boolean(permissions.canPostMessages || permissions.canPublishFiles);
    return {
      ...this.summary(c),
      canPublish,
      permissions,
      files: files.slice(0, 200).map(({ id, name, size, sha256, createdAt, author }) => ({ id, name, size, sha256, createdAt, author })),
      messages: messages.slice(-50),
      totalFiles: files.length,
      totalMessages: messages.length
    };
  }

  async publish(p) {
    const c = this.core.channel(p.channelId), file = this.core.resource(p.fileId);
    if (file.channelId === c.id && !c.remote) return file;
    if (c.remote) {
      if (!c.remote.active) fail('El acceso a este canal terminó.', 403);
      const perms = c.catalog?.permissions || rolePresetPermissions(c.catalog?.canPublish === false ? 'reader' : 'editor');
      if (!perms.canPublishFiles) fail('Tu rol en este canal permite solo lectura y no subir archivos.', 403);
      const peer = this.peer(c.remote.ownerId); if (!peer) fail('El anfitrión no está vinculado.');
      if (this.publications.has(file.id)) fail('Esta copia ya se está publicando. Esperá a que termine.', 429);
      const controller = new AbortController(); this.publications.set(file.id, controller);
      let result; try { result = await requestPeer(peer, `/peer/channels/upload/${c.remote.channelId}`, { identity: this.core.identity, method: 'POST', file: { ...file, path: this.core.storedPath(file) }, headers: { 'x-filename': encodeURIComponent(file.name) }, signal: controller.signal }); } finally { this.publications.delete(file.id); }
      await this.sync(c); this.core.audit('Copia publicada en canal', `${file.name} → ${c.name}`); return result;
    }
    return this.core.ingest((await import('node:fs')).default.createReadStream(this.core.storedPath(file)), { channelId: c.id, name: file.name, size: file.size, sha256: file.sha256 });
  }

  async note(p) {
    const c = this.core.channel(p.channelId); if (!c.remote) return null;
    if (!c.remote.active) fail('El acceso a este canal terminó.', 403);
    const perms = c.catalog?.permissions || rolePresetPermissions(c.catalog?.canPublish === false ? 'reader' : 'editor');
    if (!perms.canPostMessages) fail('Tu rol en este canal permite solo lectura.', 403);
    const peer = this.peer(c.remote.ownerId); if (!peer) fail('El anfitrión no está vinculado.');
    const result = await this.core.remoteChat.paired(peer, '/peer/channels/note', { identity: this.core.identity, method: 'POST', body: { channelId: c.remote.channelId, text: clean(p.text, 4000), ...(cleanRoomId(p.room) ? { room: cleanRoomId(p.room) } : {}) } });
    await this.sync(c);
    return result;
  }

  async download(p) {
    const c = this.core.channel(p.channelId); if (!c.remote?.active) fail('Este canal no está disponible.');
    const perms = c.catalog?.permissions || rolePresetPermissions(c.catalog?.canPublish === false ? 'reader' : 'editor');
    if (!perms.canDownloadFiles) fail('Tu rol en este canal no permite descargar archivos.', 403);
    const file = c.catalog?.files.find(f => f.id === p.fileId); if (!file) fail('Archivo no encontrado en el canal.');
    const peer = this.peer(c.remote.ownerId); if (!peer) fail('El anfitrión no está vinculado.');
    const route = `/peer/channels/file/${c.remote.channelId}/${file.id}`, now = String(Date.now()), nonce = token(), hash = digest('');
    return new Promise((resolve, reject) => {
      const req = https.request({ hostname: peer.host, port: peer.port, path: route, method: 'GET', ca: peer.cert, checkServerIdentity: (_host, cert) => cert.fingerprint256 === new crypto.X509Certificate(peer.cert).fingerprint256 ? undefined : new Error('La identidad TLS cambió.'), headers: { 'x-via-device': this.core.me.id, 'x-via-time': now, 'x-via-nonce': nonce, 'x-via-hash': hash, 'x-via-signature': signature(this.core.identity.private.signingKey, `GET\n${route}\n${now}\n${nonce}\n${hash}`) }, timeout: 15000 }, response => {
        if (response.statusCode !== 200 || Number(response.headers['content-length']) !== file.size) { response.destroy(); return reject(new Error('El anfitrión no pudo entregar el archivo.')); }
        this.core.ingest(response, { channelId: 'personal', name: file.name, size: file.size, sha256: file.sha256, author: peer.name }).then(resolve, reject);
      }); req.on('timeout', () => req.destroy(new Error('Se interrumpió la descarga.'))); req.on('error', reject); req.end();
    });
  }

  cancelFile(fileId) { this.publications.get(fileId)?.abort(); }
  abort(channelId, peerId) { this.core.abortDownloads(`channel:${channelId}:${peerId}`); this.uploads.get(`${channelId}:${peerId}`)?.destroy(); }

  revokePeer(peerId) {
    for (const c of this.core.state.channels) { if (!c.remote) { c.members = (c.members || []).filter(m => m.peerId !== peerId); this.abort(c.id, peerId); } else if (c.remote.ownerId === peerId) { c.remote.active = false; c.catalog = { files: [], messages: [], members: [] }; } }
    this.core.state.channelInvites = this.core.state.channelInvites.filter(i => i.ownerId !== peerId);
  }

  async handle(req, res, url, peer, p, json) {
    const pathname = url.pathname;
    if (req.method === 'POST' && pathname === '/peer/channels/invite') return json(res, 200, this.receiveInvite(peer, p));
    if (req.method === 'POST' && pathname === '/peer/channels/join') return json(res, 200, this.joinPublicFromPeer(peer, p));
    if (req.method === 'POST' && pathname === '/peer/channels/respond') {
      const c = this.owned(p.channelId), member = c.members?.find(m => m.peerId === peer.id); if (!member) fail('La invitación fue retirada.', 403);
      member.status = p.accept ? 'accepted' : 'rejected'; member.error = null; this.core.save(); this.core.emit('change'); return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/peer/channels/revoke') {
      this.core.state.channelInvites = this.core.state.channelInvites.filter(i => !(i.ownerId === peer.id && i.channelId === p.channelId));
      this.core.save();
      const c = this.core.state.channels.find(c => c.remote?.ownerId === peer.id && c.remote.channelId === p.channelId);
      if (c) { c.remote.active = false; c.catalog = { files: [], messages: [], members: [] }; this.core.save(); this.core.emit('change'); }
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && pathname.startsWith('/peer/channels/catalog/')) return json(res, 200, this.catalog(pathname.split('/').pop(), peer.id));
    if (req.method === 'GET' && pathname.startsWith('/peer/channels/file/')) {
      const [, , , , channelId, fileId] = pathname.split('/');
      this.authorize(channelId, peer.id, 'canDownloadFiles');
      const file = this.core.resource(fileId);
      if (file.channelId !== channelId) fail('Archivo fuera del canal.', 403);
      return this.core.serveFile(req, res, file, { id: `channel:${channelId}:${peer.id}`, downloads: 0 });
    }
    if (req.method === 'POST' && pathname === '/peer/channels/note') {
      const { channel: c } = this.authorize(p.channelId, peer.id, 'canPostMessages');
      const text = clean(p.text, 4000); if (!text) fail('Escribí una nota.');
      // A note from another device of my account is mine (same as writing here): agents on this device (e.g. an
      // assistant that waits for the owner's /aprobar) see it as the account's own message, not a member's.
      const own = this.ownDevice(c, peer.id);
      const message = { id: id(), channelId: c.id, text, ...(own ? { author: this.core.displayName, authorId: this.core.me.id, direction: 'out', viaDevice: peer.id } : { author: peer.name, authorId: peer.id }), ...(cleanRoomId(p.room) ? { room: cleanRoomId(p.room) } : {}), at: Date.now() };
      this.core.state.messages.push(message);
      this.core.audit('Nota del canal recibida', c.name, peer.name);
      return json(res, 200, message);
    }
    if (req.method === 'POST' && pathname === '/peer/channels/message-delete') {
      const { channel: c, permissions } = this.authorize(p.channelId, peer.id, 'canDeleteOwn');
      const msgIdx = this.core.state.messages.findIndex(m => m.id === p.messageId && m.channelId === c.id);
      if (msgIdx === -1) fail('Mensaje no encontrado.', 404);
      const msg = this.core.state.messages[msgIdx];
      if (!permissions.canManageChannel && msg.authorId !== peer.id) fail('Solo podés eliminar tus propios mensajes.', 403);
      this.core.state.messages.splice(msgIdx, 1);
      this.core.save(); this.core.emit('change');
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/peer/channels/update') {
      const { permissions } = this.authorize(p.id, peer.id, 'canRead');
      if (p.defaultPermissions !== undefined && !permissions.canManagePermissions && !permissions.canManageChannel) {
        this.authorize(p.id, peer.id, 'canManagePermissions');
      }
      if (p.defaultPermissions === undefined) this.authorize(p.id, peer.id, 'canManageChannel');
      return json(res, 200, await this.update(p));
    }
    if (req.method === 'POST' && pathname === '/peer/channels/member') {
      const op = p.operation || 'update';
      if (op === 'invite') { this.authorize(p.id, peer.id, 'canInviteMembers'); return json(res, 200, this.inviteMember(p)); }
      const { permissions } = this.authorize(p.id, peer.id, 'canRead');
      if (op === 'remove') {
        return json(res, 200, await this.removeMember({ ...p, actorPerms: permissions }));
      }
      return json(res, 200, await this.updateMember({ ...p, actorPerms: permissions }));
    }
    fail('Ruta de canal no encontrada.', 404);
  }

  async upload(req, res, url, peer, json) {
    const channelId = url.pathname.split('/').pop();
    const { channel: c } = this.authorize(channelId, peer.id, 'canPublishFiles');
    const key = `${channelId}:${peer.id}`;
    if (this.uploads.has(key)) fail('Esperá a que termine la publicación anterior.', 429);
    this.uploads.set(key, req);
    try {
      const file = await this.core.ingest(req, { channelId: c.id, name: decodeURIComponent(req.headers['x-filename'] || 'archivo'), size: Number(req.headers['content-length']), sha256: req.headers['x-via-hash'], author: peer.name });
      try { this.authorize(channelId, peer.id, 'canPublishFiles'); } catch (error) { await this.core.action('file.remove', { id: file.id }); throw error; }
      return json(res, 200, file);
    } finally { this.uploads.delete(key); }
  }

  stop() { this.running = false; for (const controller of this.publications.values()) controller.abort(); for (const req of this.uploads.values()) req.destroy(); }
}
