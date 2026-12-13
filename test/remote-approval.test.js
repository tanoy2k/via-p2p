import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { executeAgentAction } from '../core/agent-runtime.js';
import { signature, createTotp, totp } from '../core/identity.js';

const memProtect = {
  protect: s => Buffer.from(s, 'utf8'),
  unprotect: b => Buffer.from(b).toString('utf8'),
};

async function startPairedCores(includeContact = false) {
  const dirs = [];
  const cores = [];
  const mk = async (prefix) => {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
    dirs.push(dir);
    const core = await new ViaCore({ directory: dir, storage: 'memory', discovery: false, tunnel: null, ...memProtect }).start();
    cores.push(core);
    return { dir, core };
  };
  const { dir: dirA, core: legionCore } = await mk('via-rap-legion-');
  const { dir: dirB, core: phoneCore } = await mk('via-rap-phone-');
  const contact = includeContact ? await mk('via-rap-contact-') : null;

  legionCore.state.peers.push({ ...phoneCore.me, host: '127.0.0.1', pairedAt: Date.now() });
  phoneCore.state.peers.push({ ...legionCore.me, host: '127.0.0.1', pairedAt: Date.now() });
  if (contact) {
    legionCore.state.peers.push({ ...contact.core.me, host: '127.0.0.1', pairedAt: Date.now() });
    contact.core.state.peers.push({ ...legionCore.me, host: '127.0.0.1', pairedAt: Date.now() });
  }

  return {
    dirA,
    dirB,
    legionCore,
    phoneCore,
    contactCore: contact?.core || null,
    cleanup: async () => {
      for (const c of cores) await c.stop().catch(() => {});
      for (const d of dirs) await fsp.rm(d, { recursive: true, force: true });
    },
  };
}

async function waitFor(fn, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = fn();
    if (val) return val;
    await new Promise(r => setTimeout(r, 40));
  }
  return null;
}

test('Authorized remote approver executes everyday action via Ed25519 signature, notifies agent & persists final state across restart', async () => {
  const { dirA, legionCore, phoneCore, cleanup } = await startPairedCores();
  try {
    legionCore.identity.private.systemApprovalEnabled = true;
    phoneCore.identity.private.systemApprovalEnabled = true;

    // Explicit opt-in required: peer.approver.set requires fresh step-up on Legion
    await assert.rejects(
      legionCore.action('peer.approver.set', { peerId: phoneCore.me.id, enabled: true }),
      err => err.status === 403
    );
    const { approval: legionAuth } = legionCore.issueSystemApproval();
    const approverRes = await legionCore.action('peer.approver.set', { peerId: phoneCore.me.id, enabled: true }, legionAuth);
    assert.equal(approverRes.canApproveRemote, true);

    const agent = {
      id: 'agent-legion',
      name: 'Claude Legion',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      reviewGroups: ['channels'],
      allowMessages: true,
      allowReadMessages: true,
      allowDirectMessages: true,
      allowTaskObserve: false,
      taskPolicyIds: [],
    };
    legionCore.state.agents.push(agent);
    legionCore.save();

    // 1. Agent on Legion requests everyday action (channel.create)
    const req = await executeAgentAction(legionCore, agent, 'request_action', {
      action: 'channel.create',
      payload: { name: 'Aprobado Remoto', description: 'Creado desde el teléfono' },
    });
    assert.equal(req.status, 'requires_human_approval');
    assert.ok(req.approvalId);

    // 2. Authorized Phone receives remote approval offer over real HTTPS
    const offer = await waitFor(() =>
      phoneCore.snapshot().remoteApprovals.find(a => a.id === req.approvalId && a.originPeerId === legionCore.me.id)
    );
    assert.ok(offer, 'Authorized Phone must receive remote approval offer from Legion');
    assert.equal(offer.agentName, 'Claude Legion');

    // 3. Owner on Phone cannot approve without local unlock -> 403
    await assert.rejects(
      phoneCore.action('approval.remote.resolve', { id: req.approvalId, originPeerId: legionCore.me.id, decision: 'accept' }),
      err => err.status === 403
    );

    // 4. Owner unlocks on Phone and sends Ed25519-signed resolution to Legion
    const { approval } = phoneCore.issueSystemApproval();
    const resolved = await phoneCore.action('approval.remote.resolve', {
      id: req.approvalId,
      originPeerId: legionCore.me.id,
      decision: 'accept',
    }, approval);
    assert.equal(resolved.ok, true);

    // 5. Verify Legion executed channel.create and emitted action.resolved to agent
    assert.ok(legionCore.state.channels.some(c => c.name === 'Aprobado Remoto'), 'Channel must be created on Legion');
    const ev = await executeAgentAction(legionCore, agent, 'wait_for_events', { timeoutMs: 500 });
    const resolvedEv = ev.events.find(e => e.type === 'action.resolved' && e.payload?.approvalId === req.approvalId);
    assert.ok(resolvedEv, 'Legion agent must receive action.resolved event');
    assert.equal(resolvedEv.payload.status, 'completed');
    assert.equal(resolvedEv.payload.verified, true);

    // 6. Restart Legion core from disk -> get_request_status STILL returns persisted 'completed' state
    await legionCore.stop();
    const restartedLegion = await new ViaCore({ directory: dirA, storage: 'memory', discovery: false, tunnel: null, ...memProtect }).start();
    try {
      const persistedStatus = await executeAgentAction(restartedLegion, agent, 'get_request_status', { id: req.approvalId });
      assert.equal(persistedStatus.status, 'completed');
      assert.equal(persistedStatus.verified, true);
    } finally {
      await restartedLegion.stop().catch(() => {});
    }
  } finally {
    await cleanup();
  }
});

test('Non-approver paired peer does NOT receive offers and gets 403 when attempting to resolve', async () => {
  const { legionCore, phoneCore, contactCore, cleanup } = await startPairedCores(true);
  try {
    legionCore.identity.private.systemApprovalEnabled = true;
    contactCore.identity.private.systemApprovalEnabled = true;

    // Authorize ONLY phoneCore, NOT contactCore (by default neither is authorized)
    const { approval: legionAuth } = legionCore.issueSystemApproval();
    await legionCore.action('peer.approver.set', { peerId: phoneCore.me.id, enabled: true }, legionAuth);

    const agent = {
      id: 'agent-legion',
      name: 'Claude Legion',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      reviewGroups: ['channels'],
      allowMessages: true,
      allowReadMessages: true,
      allowDirectMessages: true,
      allowTaskObserve: false,
      taskPolicyIds: [],
    };
    legionCore.state.agents.push(agent);
    legionCore.save();

    const req = await executeAgentAction(legionCore, agent, 'request_action', {
      action: 'channel.create',
      payload: { name: 'Secreto de Trabajo', description: 'Solo para aprobadores' },
    });
    assert.equal(req.status, 'requires_human_approval');

    // Authorized Phone receives the offer
    const phoneOffer = await waitFor(() =>
      phoneCore.snapshot().remoteApprovals.find(a => a.id === req.approvalId)
    );
    assert.ok(phoneOffer, 'Authorized approver must receive offer');

    // Non-approver contactCore must NOT receive the offer
    await new Promise(r => setTimeout(r, 250));
    assert.equal(
      contactCore.snapshot().remoteApprovals.length,
      0,
      'Non-approver peer must NEVER receive approval offers or action details'
    );

    // Even if a modified non-approver signs a valid Ed25519 payload directly, Legion rejects with 403
    const resolvedAt = Date.now();
    const sig = signature(
      contactCore.identity.private.signingKey,
      `via.approval.v1|${req.approvalId}|accept|${resolvedAt}|${contactCore.me.id}`
    );
    const contactPeerOnLegion = legionCore.state.peers.find(p => p.id === contactCore.me.id);
    await assert.rejects(
      legionCore.applyRemoteApprovalResolution(contactPeerOnLegion, {
        id: req.approvalId,
        decision: 'accept',
        resolvedAt,
        deviceId: contactCore.me.id,
        signature: sig,
      }),
      err => err.status === 403
    );
    assert.ok(!legionCore.state.channels.some(c => c.name === 'Secreto de Trabajo'));
  } finally {
    await cleanup();
  }
});

test('Non-everyday sensitive action cannot be approved with Ed25519 signature alone (403); requires origin-verified TOTP', async () => {
  const { legionCore, phoneCore, cleanup } = await startPairedCores();
  try {
    // Configure TOTP on executing core (Legion)
    const secret = createTotp();
    legionCore.identity.private.totp = secret;
    legionCore.identity.private.systemApprovalEnabled = true;
    phoneCore.identity.private.systemApprovalEnabled = true;

    const { approval: legionAuth } = legionCore.issueSystemApproval();
    await legionCore.action('peer.approver.set', { peerId: phoneCore.me.id, enabled: true }, legionAuth);

    const targetAgent = {
      id: 'agent-target',
      name: 'Bot Target',
      channelIds: ['personal'],
      peerIds: [],
      reviewGroups: [],
      allowMessages: false,
      allowReadMessages: true,
    };
    const adminAgent = {
      id: 'agent-admin',
      name: 'Admin Agent',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      reviewGroups: ['administration'],
      allowMessages: true,
      allowReadMessages: true,
    };
    legionCore.state.agents.push(targetAgent, adminAgent);
    legionCore.save();

    // agent.revoke is NOT in EVERYDAY_ACTIONS (sensitive operation)
    const req = await executeAgentAction(legionCore, adminAgent, 'request_action', {
      action: 'agent.revoke',
      payload: { id: targetAgent.id },
    });
    assert.equal(req.status, 'requires_human_approval');

    const { approval: phoneAuth } = phoneCore.issueSystemApproval();

    // 1. Authorized Phone sends Ed25519 signature WITHOUT origin TOTP -> rejected 403 by Legion
    await assert.rejects(
      phoneCore.action('approval.remote.resolve', {
        id: req.approvalId,
        originPeerId: legionCore.me.id,
        decision: 'accept',
      }, phoneAuth),
      err => err.status === 403 || /403|TOTP|sensibles/i.test(err.message)
    );
    assert.equal(Boolean(legionCore.state.agents.find(a => a.id === targetAgent.id)?.revokedAt), false);

    // 2. With valid origin TOTP code verified on Legion -> succeeds!
    const validTotp = totp(secret).generate();
    const res = await phoneCore.action('approval.remote.resolve', {
      id: req.approvalId,
      originPeerId: legionCore.me.id,
      decision: 'accept',
      totpCode: validTotp,
    }, phoneAuth);
    assert.equal(res.ok, true);
    assert.ok(legionCore.state.agents.find(a => a.id === targetAgent.id)?.revokedAt, 'Sensitive action succeeds only when origin verifies TOTP');
  } finally {
    await cleanup();
  }
});

test('Stale timestamp, forged Ed25519 signature, or string auth spoof is rejected with 403', async () => {
  const { legionCore, phoneCore, cleanup } = await startPairedCores();
  try {
    legionCore.identity.private.systemApprovalEnabled = true;
    const { approval: legionAuth } = legionCore.issueSystemApproval();
    await legionCore.action('peer.approver.set', { peerId: phoneCore.me.id, enabled: true }, legionAuth);

    const phonePeer = legionCore.state.peers.find(p => p.id === phoneCore.me.id);

    // String spoofing must NEVER bypass requireStepup / requireTrusted
    assert.throws(() => legionCore.requireStepup('REMOTE_EVERYDAY_APPROVAL'), err => err.status === 403);
    assert.throws(() => legionCore.requireTrusted('REMOTE_EVERYDAY_APPROVAL'), err => err.status === 403);
    assert.throws(() => legionCore.requireStepup('REMOTE_STEPUP_APPROVAL'), err => err.status === 403);

    const agent = {
      id: 'agent-legion',
      name: 'Claude Legion',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      reviewGroups: ['channels'],
      allowMessages: true,
    };
    legionCore.state.agents.push(agent);
    const req = await executeAgentAction(legionCore, agent, 'request_action', {
      action: 'channel.create',
      payload: { name: 'Stale Test', description: '' },
    });

    // Stale resolvedAt (5 minutes old, even with valid signature) -> 403
    const staleAt = Date.now() - 5 * 60_000;
    const staleSig = signature(
      phoneCore.identity.private.signingKey,
      `via.approval.v1|${req.approvalId}|accept|${staleAt}|${phoneCore.me.id}`
    );
    await assert.rejects(
      legionCore.applyRemoteApprovalResolution(phonePeer, {
        id: req.approvalId,
        decision: 'accept',
        resolvedAt: staleAt,
        deviceId: phoneCore.me.id,
        signature: staleSig,
      }),
      err => err.status === 403
    );

    // Invalid Ed25519 signature -> 403
    await assert.rejects(
      legionCore.applyRemoteApprovalResolution(phonePeer, {
        id: req.approvalId,
        decision: 'accept',
        resolvedAt: Date.now(),
        deviceId: phoneCore.me.id,
        signature: 'forged-sig',
      }),
      err => err.status === 403
    );
  } finally {
    await cleanup();
  }
});
