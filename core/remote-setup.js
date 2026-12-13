import { token, digest } from './identity.js';
import { requestPeer } from './transport.js';
import { remoteConfig } from './remote.js';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
// Offers are volatile and contain no credentials. Only the authenticated recipient
// can claim the current configuration, after its local owner approves.
export class RemoteSetup {
  constructor(core) { this.core = core; this.outgoing = new Map(); this.incoming = new Map(); }
  clean() {
    for (const map of [this.incoming, this.outgoing]) for (const [id, x] of map)
      if (x.expiresAt < Date.now() || !this.core.state.peers.some(p => p.id === x.peerId)) map.delete(id);
  }
  snapshot() { this.clean(); return { incoming: [...this.incoming.values()], outgoing: [...this.outgoing.values()].map(({ fingerprint, ...x }) => x) }; }
  offers(peerId) { this.clean(); return [...this.outgoing.values()].filter(x => x.peerId === peerId && x.status === 'pending').map(({ id, endpoint, expiresAt }) => ({ id, endpoint, expiresAt })); }
  async invite(peerId) {
    this.clean(); const peer = this.core.state.peers.find(p => p.id === peerId);
    if (!peer) fail('Primero vinculá ese equipo.');
    const c = this.core.remoteChat.settings(); if (!c.endpoint || !c.accessKey) fail('Primero activá la conexión por Internet en este equipo.'); remoteConfig(c.endpoint, c.accessKey);
    for (const [id, x] of this.outgoing) if (x.peerId === peerId) this.outgoing.delete(id);
    if (this.outgoing.size >= 20) fail('Hay demasiadas invitaciones pendientes.', 429);
    const offer = { id: token(), peerId, peerName: peer.name, endpoint: c.endpoint, expiresAt: Date.now() + 180000, status: 'pending', fingerprint: digest(JSON.stringify(c)) };
    this.outgoing.set(offer.id, offer); this.core.emit('change');
    try { await requestPeer(peer, '/peer/remote-setup/offer', { identity: this.core.identity, method: 'POST', body: { id: offer.id, endpoint: offer.endpoint, expiresAt: offer.expiresAt }, timeout: 2500 }); }
    catch (e) { if (e.status) { this.outgoing.delete(offer.id); fail(e.status === 404 ? 'Actualizá Vía en el otro equipo para activar esta conexión.' : e.message, e.status); } /* The recipient can pull the offer through its LAN inbox. */ }
    return { id: offer.id, expiresAt: offer.expiresAt };
  }
  receive(peer, p) {
    this.clean(); remoteConfig(p.endpoint, 'a'.repeat(43));
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(p.id) || !Number.isSafeInteger(p.expiresAt) || p.expiresAt <= Date.now() || p.expiresAt > Date.now() + 185000) fail('La invitación no es válida o venció.');
    const old = this.incoming.get(p.id); if (old) { if (old.peerId !== peer.id || old.endpoint !== p.endpoint) fail('La invitación cambió.', 403); return { ok: true }; }
    if (this.incoming.size >= 20) fail('Hay demasiadas invitaciones pendientes.', 429);
    this.incoming.set(p.id, { id: p.id, peerId: peer.id, peerName: peer.name, endpoint: p.endpoint, expiresAt: p.expiresAt, status: 'pending' });
    this.core.emit('change'); this.core.emit('incoming', { kind: 'remote-setup', id: p.id, title: 'Conectar también fuera de tu red', body: `${peer.name} quiere habilitar la conexión por Internet.` }); return { ok: true };
  }
  handle(peer, op, p) {
    this.clean(); if (op === 'offer') return this.receive(peer, p);
    const x = this.outgoing.get(p.id);
    if (!x || x.peerId !== peer.id || x.status !== 'pending') fail('La invitación venció o ya se usó.', 410);
    if (op === 'reject') { x.status = 'rejected'; this.core.emit('change'); return { ok: true }; }
    if (op !== 'claim') fail('Operación no disponible.', 404);
    const c = this.core.remoteChat.settings();
    if (digest(JSON.stringify(c)) !== x.fingerprint) { this.outgoing.delete(x.id); fail('La configuración cambió. Pedí una invitación nueva.', 410); }
    x.status = 'accepted'; this.core.emit('change');
    return remoteConfig(c.endpoint, c.accessKey);
  }
  async respond(p, proof) {
    this.clean(); const x = this.incoming.get(p.id), peer = x && this.core.state.peers.find(q => q.id === x.peerId);
    if (!peer || x.status !== 'pending') fail('La invitación venció o ya se usó.', 410);
    if (!p.accept) { x.status = 'rejected'; this.core.emit('change'); try { await requestPeer(peer, '/peer/remote-setup/reject', { identity: this.core.identity, method: 'POST', body: { id: x.id }, timeout: 2500 }); } catch {} return { ok: true }; }
    x.status = 'connecting'; this.core.emit('change');
    try {
      const c = await requestPeer(peer, '/peer/remote-setup/claim', { identity: this.core.identity, method: 'POST', body: { id: x.id } });
      if (c.endpoint !== x.endpoint || !this.core.state.peers.some(q => q.id === peer.id)) fail('La invitación cambió o el equipo fue desvinculado.', 403);
      this.core.requireStepup(proof); remoteConfig(c.endpoint, c.accessKey); await this.core.remoteChat.configure({ enabled: true, ...c }); x.status = 'accepted';
      this.core.audit('Conexión remota autorizada', `Configurada desde ${peer.name}`); return { ok: true };
    } catch (e) { x.status = 'failed'; throw e; } finally { this.core.emit('change'); }
  }
}
