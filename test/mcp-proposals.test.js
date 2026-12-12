import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { executeAgentAction } from '../core/agent-runtime.js';

const memProtect = {
  protect: s => Buffer.from(s, 'utf8'),
  unprotect: b => Buffer.from(b).toString('utf8'),
};

async function startCore(prefix = 'via-mcp-prop-') {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  const core = await new ViaCore({ directory: dir, storage: 'memory', discovery: false, tunnel: null, ...memProtect }).start();
  return {
    core,
    cleanup: async () => {
      await core.stop().catch(() => {});
      await fsp.rm(dir, { recursive: true, force: true });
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

test('MCP proposes improvements with HITL decision card, deduplication, bot/scope guards, and list_proposals', async () => {
  const { core, cleanup } = await startCore();
  try {
    const agent = {
      id: 'agent-improver',
      name: 'Asistente de código',
      channelIds: ['personal'],
      peerIds: [],
      allowMessages: true,
      allowReadMessages: true,
      allowDirectMessages: false,
      allowTaskObserve: true,
      taskPolicyIds: [],
    };
    core.state.agents.push(agent);

    const caps = await executeAgentAction(core, agent, 'list_capabilities', {});
    assert.equal(caps.proposals, true);

    const created = await executeAgentAction(core, agent, 'propose_improvement', {
      title: 'Reducir latencia en caché de thumbnails',
      summary: 'Reutilizar cabeceras ETag y limitar revalidación cuando el archivo ya existe localmente.',
      category: 'performance',
      priority: 'high',
      files: ['core/media-cache.js', '../secret.key', 'core/link-preview.js'],
      plan: ['Leer mtime antes de re-descargar', 'Agregar test unitario'],
      channelId: 'personal',
    });
    assert.equal(created.ok, true);
    assert.equal(created.status, 'pending');
    assert.ok(created.decisionId);

    const stored = core.state.proposals.find(p => p.id === created.id);
    assert.ok(stored);
    assert.deepEqual(stored.files, ['core/media-cache.js', 'core/link-preview.js']);
    assert.equal(stored.plan.length, 2);

    const decMsg = core.state.messages.find(m => m.id === created.decisionId);
    assert.equal(decMsg.kind, 'decision');
    assert.equal(decMsg.decision.proposalId, created.id);
    assert.equal(decMsg.decision.options.length, 3);

    // Deduplicate identical pending proposal within window
    const dup = await executeAgentAction(core, agent, 'propose_improvement', {
      title: 'Reducir latencia en caché de thumbnails',
      summary: 'Misma propuesta enviada de nuevo.',
      category: 'performance',
    });
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.id, created.id);

    // Reject bots & unauthorized channels
    await assert.rejects(
      () => executeAgentAction(core, { ...agent, bot: true }, 'propose_improvement', {
        title: 'Bot spam',
        summary: 'No debería poder enviar propuestas.',
      }),
      err => err.status === 403
    );
    await assert.rejects(
      () => executeAgentAction(core, agent, 'propose_improvement', {
        title: 'Canal ajeno',
        summary: 'Intento sobre canal sin permiso.',
        channelId: 'foreign-channel',
      }),
      err => err.status === 403
    );

    // Human answers decision card -> updates proposal status & emits proposal.reviewed event
    const verdict = core.chat.answerDecision(created.decisionId, {
      optionId: 'approve',
      note: 'Aprobado para PR siguiente',
    });
    assert.equal(verdict.ok, true);
    assert.equal(stored.status, 'approved');
    assert.equal(stored.review.note, 'Aprobado para PR siguiente');
    assert.ok(stored.review.signature);

    const listedApproved = await executeAgentAction(core, agent, 'list_proposals', { status: 'approved', category: 'performance' });
    assert.equal(listedApproved.proposals.length, 1);
    assert.equal(listedApproved.proposals[0].id, created.id);

    const eventsRes = await executeAgentAction(core, agent, 'wait_for_events', { timeoutMs: 20 });
    assert.ok((eventsRes.events || []).some(e => e.type === 'proposal.reviewed' && e.payload.proposalId === created.id && e.payload.status === 'approved'));
  } finally {
    await cleanup();
  }
});

test('Remote device Ed25519 decision answer updates linked agent proposal cleanly', async () => {
  const { core: macCore, cleanup: cleanA } = await startCore('via-mcp-mac-');
  const { core: phoneCore, cleanup: cleanB } = await startCore('via-mcp-phone-');
  try {
    macCore.state.peers.push({ ...phoneCore.me, host: '127.0.0.1', pairedAt: Date.now() });
    phoneCore.state.peers.push({ ...macCore.me, host: '127.0.0.1', pairedAt: Date.now() });

    const agent = {
      id: 'agent-remote-prop',
      name: 'Reviewer',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      allowMessages: true,
      allowDirectMessages: true,
      allowReadMessages: true,
      allowTaskObserve: true,
      taskPolicyIds: [],
    };
    macCore.state.agents.push(agent);

    const proposed = await executeAgentAction(macCore, agent, 'propose_improvement', {
      title: 'Modo oscuro adaptativo en lector',
      summary: 'Sincronizar el lector con el brillo del sistema al abrir enlaces largos.',
      category: 'ux',
      priority: 'medium',
      peerId: phoneCore.me.id,
    });
    assert.ok(proposed.decisionId);

    const phoneMsg = await waitFor(() =>
      phoneCore.state.messages.find(m => m.remoteId === proposed.decisionId && m.kind === 'decision')
    );
    assert.ok(phoneMsg);

    phoneCore.chat.answerDecision(phoneMsg.id, { optionId: 'defer', note: 'Lo vemos tras v1.0.2' });

    const reviewed = await waitFor(() => {
      const p = macCore.state.proposals.find(x => x.id === proposed.id);
      return p?.status === 'deferred' ? p : null;
    });
    assert.ok(reviewed);
    assert.equal(reviewed.review.verified, true);
    assert.equal(reviewed.review.note, 'Lo vemos tras v1.0.2');
  } finally {
    await cleanA();
    await cleanB();
  }
});

test('app/mcp.js registers propose_improvement and list_proposals tools', () => {
  const mcpSrc = fs.readFileSync(new URL('../app/mcp.js', import.meta.url), 'utf8');
  assert.match(mcpSrc, /server\.registerTool\('propose_improvement'/);
  assert.match(mcpSrc, /server\.registerTool\('list_proposals'/);
});
