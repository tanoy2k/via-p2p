// What a remote device says about itself is never trusted for authority (docs/identity.md, security review C2):
// - "one of my devices" comes only from my signed device map (Chat.isOwn),
// - "a device of @nick" comes only from @nick's signed map in the directory (ViaCore.bindVerifiedNick).
// Peers built from pairing or nearby offers keep display and transport fields; everything else is dropped.
const KEEP = ['id', 'name', 'chatAlias', 'platform', 'publicKey', 'fingerprint', 'cert', 'host', 'port', 'chatIdentity', 'secured'];

export function cleanRemotePeer(raw, peers = []) {
  if (!raw || typeof raw !== 'object') throw Object.assign(new Error('Equipo inválido.'), { status: 400 });
  const out = {};
  for (const k of KEEP) if (raw[k] !== undefined) out[k] = raw[k];
  if (typeof out.id !== 'string' || !out.id || out.id.length > 128 || out.id.startsWith('@')) throw Object.assign(new Error('Identificador de equipo inválido.'), { status: 400 });
  if (out.chatIdentity && typeof out.chatIdentity === 'object') {
    out.chatIdentity = {
      ...(typeof out.chatIdentity.handle === 'string' ? { handle: out.chatIdentity.handle.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32) } : {}),
      ...(typeof out.chatIdentity.person === 'string' ? { person: out.chatIdentity.person.replace(/[\u0000-\u001f]/g, '').slice(0, 60) } : {}),
    };
  } else delete out.chatIdentity;
  out.secured = out.secured === true;
  const norm = (k) => String(k || '').replace(/\s+/g, '');
  // An id that already belongs to another key is a takeover attempt, not an update.
  if (peers.some(p => p.id === out.id && norm(p.publicKey) !== norm(out.publicKey))) throw Object.assign(new Error('Ya hay otro equipo con ese identificador.'), { status: 409 });
  return out;
}
