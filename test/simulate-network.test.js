import test from 'node:test';
import assert from 'node:assert/strict';
import { startSimulatedNetwork } from '../scripts/simulate-network.mjs';

test('Network simulator refuses to start unless VIA_SIMULATE_NETWORK=1 is explicitly set', async () => {
  await assert.rejects(
    () => startSimulatedNetwork({ env: {}, discovery: false }),
    /VIA_SIMULATE_NETWORK=1/
  );
  await assert.rejects(
    () => startSimulatedNetwork({ env: { VIA_SIMULATE_NETWORK: '0' }, discovery: false }),
    /VIA_SIMULATE_NETWORK=1/
  );
});

test('Network simulator instantiates real ViaCore instances with Ed25519 keys & listening HTTPS ports when VIA_SIMULATE_NETWORK=1', async () => {
  const sim = await startSimulatedNetwork({
    env: { VIA_SIMULATE_NETWORK: '1' },
    discovery: false,
  });
  try {
    assert.equal(sim.nodes.length, 3);
    assert.equal(sim.udpPort, 47438);
    const ids = new Set(sim.nodes.map(n => n.id));
    assert.equal(ids.size, 3, 'Each simulated peer must have a distinct cryptographic identity');
    for (const n of sim.nodes) {
      assert.ok(n.port > 0, `${n.spec.name} must bind a real HTTPS peer port`);
      assert.ok(n.core.me.publicKey.includes('BEGIN PUBLIC KEY'));
    }
  } finally {
    await sim.stop();
  }
});
