// A real ViaCore for agent host tests, with the network replaced: what the core would hand to each device is recorded
// instead of sent, and messages arrive through the core's own relay path (core/remote.js receive), as from the relay,
// with the E2EE layer stubbed. Nothing listens and nothing is fetched.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openCore } from '../../scripts/agent-host/host.mjs';
import { addressOf } from '../../core/remote-crypto.js';

export const devKey = () => crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });

// -> { core, deliveries, offline }: deliveries lists { to, text } for every message the core handed to a device;
// a device id in `offline` fails, as an unreachable device does (the message stays pending).
export async function openTestCore(dir, { nick = 'helper.bot' } = {}) {
  const core = await openCore({ profile: path.join(dir, 'profile'), network: 'canary', vaultKeysFile: path.join(dir, 'vault-keys.json') });
  core.chat.profile({ person: 'Helper', device: 'AI agent', handle: nick });
  const deliveries = [], offline = new Set();
  core.remoteChat.paired = async (peer, route, opts = {}) => {
    if (opts.guard && !opts.guard()) throw Error('guard');
    if (offline.has(peer.id)) throw Error('offline');
    if (route === '/peer/message') deliveries.push({ to: peer.id, text: opts.body?.text });
    return { ok: true };
  };
  core.remoteChat.relay = () => {};
  core.remoteChat.crypto = {
    sessions: new Map(),
    accept: () => false,
    hello: () => ({ type: 'hello' }),
    seal: () => ({}),
    open: (_peer, payload) => ({ kind: 'request', id: crypto.randomUUID(), op: 'chat.message', body: payload.body }),
  };
  return { core, deliveries, offline };
}

// A contact the core already knows, bound to @nick (as addPersonFromDirectory leaves the devices of a person).
export function nickPeer(core, pem, nick, name = 'Phone') {
  const peer = { id: addressOf(pem), name, chatAlias: nick, platform: 'android', publicKey: pem, fingerprint: '', host: '', port: 0, via: { nick, shortHandle: `@${nick}` }, addedAt: Date.now() };
  core.state.peers.push(peer);
  core.save();
  return peer;
}

// One direct message from the device with this key, as it comes from the relay. An unknown key becomes the anonymous
// peer core/remote.js makes for it.
export function relayMessage(core, pem, text, { handle = '' } = {}) {
  return core.remoteChat.receive({
    type: 'relay', from: addressOf(pem),
    payload: { type: 'msg', fromPublicKey: pem, fromName: 'Someone', fromHandle: handle, body: { id: crypto.randomUUID(), text } },
  });
}

// What is on disk: the core's state file, as a restart would read it.
export const savedState = (core) => JSON.parse(fs.readFileSync(path.join(core.directory, 'state.json'), 'utf8'));
