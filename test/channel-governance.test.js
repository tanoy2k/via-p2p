import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Readable } from 'node:stream';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { requestPeer } from '../core/transport.js';
import { callApi } from '../app/cli.js';
import { rolePresetPermissions, normalizePermissions, deriveMemberRole, resolveMemberPermissions } from '../core/channels.js';

async function createAuthedCore(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-ch-gov-'));
  const core = await new ViaCore({
    directory,
    protect: v => Buffer.from(v),
    unprotect: v => v.toString(),
    discovery: false,
    peerPort: 0,
  }).start();
  t.after(async () => {
    await core.stop();
    await fs.rm(directory, { recursive: true, force: true });
  });
  const setup = await core.action('security.setup', {});
  core.testApproval = (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  return core;
}

async function pairTwo(a, b) {
  const pair = await a.action('pair.start', { host: '127.0.0.1', port: b.peerPort }, a.testApproval);
  await b.action('pair.accept', { id: pair.id, code: pair.code }, b.testApproval);
  for (let i = 0; i < 80; i++) {
    if (a.state.peers.some(p => p.id === b.me.id) && b.state.peers.some(p => p.id === a.me.id)) return;
    await new Promise(r => setTimeout(r, 25));
  }
  throw Error('No se emparejaron en el tiempo esperado.');
}

test('Channel rename, public/private visibility toggle, public token rotation, and delete via Owner + REST APIs', async t => {
  const core = await createAuthedCore(t);

  // Guard system 'personal' channel
  await assert.rejects(core.action('channel.update', { id: 'personal', visibility: 'public' }, core.testApproval), /privado|público/i);
  await assert.rejects(core.action('channel.delete', { id: 'personal' }, core.testApproval), /eliminar/i);

  // Create via Owner API
  const created = await core.action('channel.create', {
    name: 'Equipazo',
    description: 'Docs y fotos',
    color: 'teal',
    visibility: 'private',
  });
  assert.equal(created.visibility, 'private');
  assert.equal(created.publicToken, undefined);

  // Rename via REST PATCH /api/channels/:id
  const hdrs = { authorization: `Bearer ${core.ownerToken}`, 'content-type': 'application/json' };
  const renameRes = await fetch(`${core.origin}/api/channels/${created.id}`, {
    method: 'PATCH',
    headers: hdrs,
    body: JSON.stringify({ name: 'Equipazo Pro', description: 'Actualizado', color: 'amber' }),
  });
  assert.equal(renameRes.status, 200);
  const { channel: renamed } = await renameRes.json();
  assert.equal(renamed.name, 'Equipazo Pro');
  assert.equal(renamed.color, 'amber');

  // Switch to public (with stepup header) and inspect public guest preview /c/:token
  const pubRes = await fetch(`${core.origin}/api/channels/${created.id}`, {
    method: 'PATCH',
    headers: { ...hdrs, 'x-via-approval': core.testApproval },
    body: JSON.stringify({ visibility: 'public', defaultPermissions: { canRead: true, canDownloadFiles: true, canPostMessages: false } }),
  });
  assert.equal(pubRes.status, 200);
  const { channel: pubChan } = await pubRes.json();
  assert.equal(pubChan.visibility, 'public');
  assert.ok(pubChan.publicToken);

  const filePayload = Buffer.from('Contenido público de prueba');
  await core.ingest(Readable.from(filePayload), { channelId: created.id, name: 'folleto.txt', size: filePayload.length });
  await core.action('message.send', { channelId: created.id, text: 'Bienvenidos al canal público' });

  const guestHtml = await fetch(`${core.guestOrigin}/c/${pubChan.publicToken}`);
  assert.equal(guestHtml.status, 200);
  const htmlText = await guestHtml.text();
  assert.match(htmlText, /Equipazo Pro/);
  assert.match(htmlText, /Bienvenidos al canal público/);

  // Switch back to private revokes guest access (410)
  const oldTok = pubChan.publicToken;
  await core.action('channel.update', { id: created.id, visibility: 'private' }, core.testApproval);
  const revokedGuest = await fetch(`${core.guestOrigin}/c/${oldTok}`);
  assert.equal(revokedGuest.status, 410);

  // Delete channel via REST DELETE /api/channels/:id cleans channel, messages, and files
  const delRes = await fetch(`${core.origin}/api/channels/${created.id}`, {
    method: 'DELETE',
    headers: { ...hdrs, 'x-via-approval': core.testApproval },
  });
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.removedFiles, 1);
  assert.equal(delBody.removedMessages, 1);
  assert.equal(core.state.channels.some(c => c.id === created.id), false);
  assert.equal(core.state.files.some(f => f.channelId === created.id), false);
  assert.equal(core.state.messages.some(m => m.channelId === created.id), false);
});

test('Granular member permissions enforce per-action access (chat vs file upload vs file download) & public join', async t => {
  const host = await createAuthedCore(t);
  const guest = await createAuthedCore(t);
  await pairTwo(host, guest);

  const channel = await host.action('channel.create', {
    name: 'Granular Lab',
    visibility: 'public',
    defaultPermissions: { canRead: true, canPostMessages: true, canPublishFiles: false, canDownloadFiles: false },
  });

  const sample = Buffer.from('Archivo secreto del canal');
  const uploadedHostFile = await host.ingest(Readable.from(sample), { channelId: channel.id, name: 'spec.txt', size: sample.length });

  // Peer joins public channel using publicToken via action 'channel.join' (and /peer/channels/join)
  const hostPeer = { ...host.me, host: '127.0.0.1' };
  guest.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  const { channel: remoteChan } = await guest.action('channel.join', {
    peerId: host.me.id,
    channelId: channel.id,
    publicToken: channel.publicToken,
  });
  assert.equal(remoteChan.visibility, 'public');
  assert.equal(remoteChan.catalog.permissions.canPostMessages, true);
  assert.equal(remoteChan.catalog.permissions.canPublishFiles, false);
  assert.equal(remoteChan.catalog.permissions.canDownloadFiles, false);

  // Guest can post a message because canPostMessages is true
  const note = await requestPeer(hostPeer, '/peer/channels/note', {
    identity: guest.identity,
    method: 'POST',
    body: { channelId: channel.id, text: 'Puedo escribir pero no subir ni bajar' },
  });
  assert.equal(note.text, 'Puedo escribir pero no subir ni bajar');

  // Guest CANNOT download files because canDownloadFiles is false
  await assert.rejects(
    guest.action('channel.download', { channelId: remoteChan.id, fileId: uploadedHostFile.id }),
    /descargar/i
  );

  // Host grants canDownloadFiles & canPublishFiles via channel.member.update (REST PATCH /members/:id)
  const hdrs = { authorization: `Bearer ${host.ownerToken}`, 'content-type': 'application/json', 'x-via-approval': host.testApproval };
  const patchRes = await fetch(`${host.origin}/api/channels/${channel.id}/members/${guest.me.id}`, {
    method: 'PATCH',
    headers: hdrs,
    body: JSON.stringify({ permissions: { canRead: true, canPostMessages: false, canPublishFiles: true, canDownloadFiles: true } }),
  });
  assert.equal(patchRes.status, 200);
  await guest.channels.sync(remoteChan);
  assert.equal(remoteChan.catalog.permissions.canPostMessages, false);
  assert.equal(remoteChan.catalog.permissions.canPublishFiles, true);
  assert.equal(remoteChan.catalog.permissions.canDownloadFiles, true);

  // Now posting a note fails, but downloading succeeds!
  await assert.rejects(
    requestPeer(hostPeer, '/peer/channels/note', { identity: guest.identity, method: 'POST', body: { channelId: channel.id, text: 'Bloqueado' } }),
    /lectura|mensajes/i
  );
  const dl = await guest.action('channel.download', { channelId: remoteChan.id, fileId: uploadedHostFile.id });
  assert.equal(dl.name, 'spec.txt');
  assert.equal(dl.size, sample.length);

  // Remove member revokes all access
  await host.action('channel.member.remove', { id: channel.id, peerId: guest.me.id }, host.testApproval);
  await assert.rejects(
    requestPeer(hostPeer, `/peer/channels/catalog/${channel.id}`, { identity: guest.identity }),
    /acceso/i
  );

  // Authorized admin (with canRemoveMembers) can kick another member remotely, while unauthorized member cannot
  const admin = await createAuthedCore(t);
  const member2 = await createAuthedCore(t);
  await pairTwo(host, admin);
  await pairTwo(host, member2);
  host.state.peers.find(p => p.id === admin.me.id).host = '127.0.0.1';
  host.state.peers.find(p => p.id === member2.me.id).host = '127.0.0.1';
  await host.action('channel.invite', { id: channel.id, peerId: admin.me.id, role: 'admin' }, host.testApproval);
  await host.action('channel.invite', { id: channel.id, peerId: member2.me.id, role: 'editor' }, host.testApproval);

  const adminInvite = await (async () => {
    for (let i = 0; i < 80; i++) {
      await host.channels.tick();
      const inv = admin.state.channelInvites.find(x => x.channelId === channel.id);
      if (inv) return inv;
      await new Promise(r => setTimeout(r, 25));
    }
    throw Error('admin invite timeout');
  })();
  const member2Invite = await (async () => {
    for (let i = 0; i < 80; i++) {
      await host.channels.tick();
      const inv = member2.state.channelInvites.find(x => x.channelId === channel.id);
      if (inv) return inv;
      await new Promise(r => setTimeout(r, 25));
    }
    throw Error('member2 invite timeout');
  })();
  admin.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  member2.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  const adminRemoteId = adminInvite.id;
  await admin.action('channel.respond', { id: adminRemoteId, accept: true }, admin.testApproval);
  await member2.action('channel.respond', { id: member2Invite.id, accept: true }, member2.testApproval);

  // Editor cannot kick admin
  await assert.rejects(
    member2.action('channel.member.remove', { id: member2Invite.id, peerId: admin.me.id }, member2.testApproval),
    /expulsar/i
  );
  // Admin cannot kick channel owner
  await assert.rejects(
    admin.action('channel.member.remove', { id: adminRemoteId, peerId: host.me.id }, admin.testApproval),
    /propietario/i
  );
  // Authorized admin kicks member2 remotely
  await admin.action('channel.member.remove', { id: adminRemoteId, peerId: member2.me.id }, admin.testApproval);
  assert.equal(host.channel(channel.id).members.some(m => m.peerId === member2.me.id), false);

  // Limited Admin vs God Admin hierarchy + Exception reset
  const limitedAdmin = await createAuthedCore(t);
  const regularUser = await createAuthedCore(t);
  await pairTwo(host, limitedAdmin);
  await pairTwo(host, regularUser);
  host.state.peers.find(p => p.id === limitedAdmin.me.id).host = '127.0.0.1';
  host.state.peers.find(p => p.id === regularUser.me.id).host = '127.0.0.1';
  await host.action('channel.invite', { id: channel.id, peerId: limitedAdmin.me.id, role: 'admin' }, host.testApproval);
  await host.action('channel.invite', { id: channel.id, peerId: regularUser.me.id, role: 'editor' }, host.testApproval);

  const laInv = await (async () => {
    for (let i = 0; i < 80; i++) {
      await host.channels.tick();
      const inv = limitedAdmin.state.channelInvites.find(x => x.channelId === channel.id);
      if (inv) return inv;
      await new Promise(r => setTimeout(r, 25));
    }
    throw Error('limitedAdmin invite timeout');
  })();
  const ruInv = await (async () => {
    for (let i = 0; i < 80; i++) {
      await host.channels.tick();
      const inv = regularUser.state.channelInvites.find(x => x.channelId === channel.id);
      if (inv) return inv;
      await new Promise(r => setTimeout(r, 25));
    }
    throw Error('regularUser invite timeout');
  })();
  limitedAdmin.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  regularUser.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  await limitedAdmin.action('channel.respond', { id: laInv.id, accept: true }, limitedAdmin.testApproval);
  await regularUser.action('channel.respond', { id: ruInv.id, accept: true }, regularUser.testApproval);

  // Owner limits limitedAdmin (canManagePermissions: true, canRemoveMembers: true, canAddAdmins: false, canManageChannel: false) -> keeps role 'admin'!
  const updLa = await host.action('channel.member.update', {
    id: channel.id,
    peerId: limitedAdmin.me.id,
    role: 'admin',
    permissions: { canRead: true, canPostMessages: true, canPublishFiles: true, canDownloadFiles: true, canDeleteOwn: true, canInviteMembers: false, canRemoveMembers: true, canManageChannel: false, canManagePermissions: true, canAddAdmins: false },
  }, host.testApproval);
  assert.equal(updLa.member.role, 'admin');
  assert.equal(updLa.member.permissions.canAddAdmins, false);
  await limitedAdmin.action('channel.refresh', { id: laInv.id });

  // Limited admin CAN edit regular user's exception...
  await limitedAdmin.action('channel.member.update', {
    id: laInv.id,
    peerId: regularUser.me.id,
    role: 'custom',
    permissions: { canPostMessages: false },
  }, limitedAdmin.testApproval);
  const ruAfterEx = host.channel(channel.id).members.find(m => m.peerId === regularUser.me.id);
  assert.equal(ruAfterEx.permissions.canPostMessages, false);
  assert.equal(ruAfterEx.hasException, true);

  // ...and resetException restores defaultPermissions
  await limitedAdmin.action('channel.member.update', {
    id: laInv.id,
    peerId: regularUser.me.id,
    resetException: true,
  }, limitedAdmin.testApproval);
  const ruAfterReset = host.channel(channel.id).members.find(m => m.peerId === regularUser.me.id);
  assert.equal(ruAfterReset.hasException, false);

  // Limited admin CANNOT edit or kick another admin (`admin`), but God admin (`admin` with canAddAdmins: true) CAN edit limitedAdmin!
  await assert.rejects(
    limitedAdmin.action('channel.member.update', { id: laInv.id, peerId: admin.me.id, role: 'editor' }, limitedAdmin.testApproval),
    /admin/i
  );
  await assert.rejects(
    limitedAdmin.action('channel.member.remove', { id: laInv.id, peerId: admin.me.id }, limitedAdmin.testApproval),
    /admin/i
  );
  await admin.action('channel.member.update', {
    id: adminRemoteId,
    peerId: limitedAdmin.me.id,
    role: 'admin',
    permissions: { canManageChannel: true, canAddAdmins: false },
  }, admin.testApproval);
  assert.equal(host.channel(channel.id).members.find(m => m.peerId === limitedAdmin.me.id).permissions.canManageChannel, true);
});

test('Agent/MCP API accepts channel.update / member permissions through review workflow', async t => {
  const core = await createAuthedCore(t);
  const ch = await core.action('channel.create', { name: 'MCP Canal' });
  const grant = await core.action('agent.create', {
    name: 'Gestor',
    channelIds: [ch.id],
    reviewGroups: ['channels'],
  }, core.testApproval);

  const req = await callApi({
    dataDir: core.directory,
    token: grant.token,
    action: 'request_action',
    payload: { action: 'channel.update', payload: { id: ch.id, name: 'MCP Renombrado', visibility: 'public' } },
  });
  assert.equal(req.status, 'requires_human_approval');
  await core.action('approval.accept', { id: req.approvalId }, core.testApproval);
  assert.equal(core.channel(ch.id).name, 'MCP Renombrado');
  assert.equal(core.channel(ch.id).visibility, 'public');
});

test('v2 channel permission helpers match backend presets', async () => {
  const src = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  const from = src.indexOf('function resolveMemberRolePreset(');
  const to = src.indexOf('function isLimitedAdminMember(', from);
  assert.ok(from >= 0 && to > from, 'v2 permission helpers not found');
  const ui = new Function(`${src.slice(from, to)}\nreturn { resolveMemberRolePreset, resolveMemberUiPerms, deriveUiMemberRole };`)();
  for (const role of ['owner', 'admin', 'editor', 'reader']) {
    assert.deepEqual(ui.resolveMemberRolePreset(role), rolePresetPermissions(role), role);
  }
  const custom = normalizePermissions({ canInviteMembers: true }, 'editor');
  assert.equal(deriveMemberRole(custom), 'custom');
  assert.equal(ui.deriveUiMemberRole(custom), 'custom');
  assert.equal(ui.deriveUiMemberRole(normalizePermissions(null, 'reader')), 'reader');
  const member = { role: 'editor', permissions: { canPostMessages: false } };
  assert.deepEqual(ui.resolveMemberUiPerms(member), resolveMemberPermissions(member));
});

test('remote members keep the channel rooms and each message persona/room/card (Crew on another device)', async t => {
  const host = await createAuthedCore(t);
  const guest = await createAuthedCore(t);
  await pairTwo(host, guest);
  const channel = await host.action('channel.create', { name: 'Crew', visibility: 'public', defaultPermissions: { canRead: true, canPostMessages: true } });
  await host.action('channel.update', { id: channel.id, rooms: [{ id: 'dev', name: 'Dev' }] }).catch(() => {});
  host.state.messages.push({ id: 'agent-1', channelId: channel.id, text: 'Listo', author: 'Crew', room: 'dev', persona: { id: 'dev', name: 'Dev', role: 'programa', private: 'x' }, card: { type: 'notice', title: 'Trabajando' }, at: Date.now() });
  guest.state.peers.find(p => p.id === host.me.id).host = '127.0.0.1';
  const { channel: remote } = await guest.action('channel.join', { peerId: host.me.id, channelId: channel.id, publicToken: channel.publicToken });
  const m = remote.catalog.messages.find(x => x.id === 'agent-1');
  assert.equal(m.room, 'dev');
  assert.deepEqual(m.persona, { id: 'dev', name: 'Dev', role: 'programa' });
  assert.equal(m.card.type, 'notice');
});
