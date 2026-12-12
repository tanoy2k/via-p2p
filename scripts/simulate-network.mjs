#!/usr/bin/env node
// Real multi-node Vía network simulator, strictly gated by VIA_SIMULATE_NETWORK=1.
// Spawns genuine ViaCore instances with real Ed25519 keys, TLS certs & UDP LAN/nearby announcements.

import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import dgram from 'node:dgram';
import { ViaCore } from '../core/service.js';

export const DEFAULT_SIM_PEERS = Object.freeze([
  { id: 'sim-martin', name: 'Mac Studio · Martín', person: 'Martín R.', handle: 'martin', platform: 'darwin', scope: 'lan' },
  { id: 'sim-sofia', name: 'Pixel 9 · Sofía', person: 'Sofía Méndez', handle: 'sofia', platform: 'android', scope: 'lan' },
  { id: 'sim-lucas', name: 'ThinkPad · Lucas', person: 'Lucas Vera', handle: 'lucas', platform: 'linux', scope: 'nearby' },
]);

export async function startSimulatedNetwork({
  env = process.env,
  discovery = true,
  peers = DEFAULT_SIM_PEERS,
} = {}) {
  if (String(env.VIA_SIMULATE_NETWORK || '') !== '1') {
    throw new Error('Simulador desactivado: definí VIA_SIMULATE_NETWORK=1 en las variables de entorno para instanciar nodos simulados.');
  }

  // The LAN discovery beacon of core/service.js: UDP port, multicast group and app tag.
  const udpPort = 47438;
  const mcastGroup = '239.255.47.37';
  const appTag = 'via-v1';

  const nodes = [];
  const tempDirs = [];
  let announceTimer = null;
  let udpSock = null;

  for (const spec of peers) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), `via-sim-${spec.handle}-`));
    tempDirs.push(dir);
    const core = new ViaCore({
      directory: dir,
      protect: b => b,
      unprotect: b => b,
      discovery: false,
      peerPort: 0,
      localPort: 0,
    });
    await core.start();
    core.me.name = spec.name;
    core.me.platform = spec.platform;
    core.state.chatIdentity = {
      person: spec.person,
      handle: spec.handle,
    };
    nodes.push({ spec, core, dir, port: core.peerPort, id: core.me.id });
  }

  if (discovery) {
    udpSock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udpSock.on('error', () => {});
    await new Promise(resolve => udpSock.bind(0, resolve));
    try { udpSock.setBroadcast(true); udpSock.setMulticastTTL(1); } catch {}

    const sendAll = () => {
      const ifaces = Object.values(os.networkInterfaces()).flat().filter(x => x && !x.internal && x.family === 'IPv4');
      for (const n of nodes) {
        const payload = Buffer.from(JSON.stringify({
          app: appTag,
          id: n.id,
          name: n.spec.name,
          platform: n.spec.platform,
          handle: n.spec.handle,
          person: n.spec.person,
          port: n.port,
          simulated: true,
          scope: n.spec.scope,
        }));
        for (const entry of ifaces) {
          try {
            udpSock.setMulticastInterface(entry.address);
            udpSock.send(payload, udpPort, mcastGroup, () => {});
            const ip = entry.address.split('.').map(Number);
            const mask = entry.netmask.split('.').map(Number);
            const bcast = ip.map((octet, i) => octet | (255 ^ mask[i])).join('.');
            if (bcast !== entry.address) udpSock.send(payload, udpPort, bcast, () => {});
          } catch {}
        }
      }
    };
    sendAll();
    announceTimer = setInterval(sendAll, 2500);
  }

  return {
    udpPort,
    nodes,
    async stop() {
      if (announceTimer) clearInterval(announceTimer);
      if (udpSock) { try { udpSock.close(); } catch {} }
      for (const n of nodes) {
        try { await n.core.stop(); } catch {}
      }
      for (const dir of tempDirs) {
        try { await fs.rm(dir, { recursive: true, force: true }); } catch {}
      }
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  startSimulatedNetwork().then(sim => {
    console.log(`[via-sim] ${sim.nodes.length} nodos reales activos (UDP ${sim.udpPort}):`);
    for (const n of sim.nodes) {
      console.log(`  - ${n.spec.name} (@${n.spec.handle}, ${n.spec.platform}, ${n.spec.scope}) → HTTPS :${n.port} [id=${n.id.slice(0, 8)}…]`);
    }
    console.log('[via-sim] Ctrl+C para detener y limpiar nodos temporales.');
    const shutdown = async () => {
      console.log('\n[via-sim] Deteniendo nodos simulados…');
      await sim.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }).catch(err => {
    console.error(`[via-sim] ${err.message}`);
    process.exit(1);
  });
}
