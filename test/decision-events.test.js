import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { executeAgentAction } from '../core/agent-runtime.js';

const memProtect = {
  protect: s => Buffer.from(s, 'utf8'),
  unprotect: b => Buffer.from(b).toString('utf8'),
};

async function startPairedCores() {
  const dirA = await fsp.mkdtemp(path.join(os.tmpdir(), 'via-dec-mac-'));
  const dirB = await fsp.mkdtemp(path.join(os.tmpdir(), 'via-dec-phone-'));
  const macCore = await new ViaCore({ directory: dirA, storage: 'memory', discovery: false, tunnel: null, ...memProtect }).start();
  const phoneCore = await new ViaCore({ directory: dirB, storage: 'memory', discovery: false, tunnel: null, ...memProtect }).start();

  macCore.state.peers.push({ ...phoneCore.me, host: '127.0.0.1', pairedAt: Date.now() });
  phoneCore.state.peers.push({ ...macCore.me, host: '127.0.0.1', pairedAt: Date.now() });

  return {
    macCore,
    phoneCore,
    cleanup: async () => {
      await macCore.stop().catch(() => {});
      await phoneCore.stop().catch(() => {});
      await fsp.rm(dirA, { recursive: true, force: true });
      await fsp.rm(dirB, { recursive: true, force: true });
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

test('Two-core HTTPS round-trip: Mac agent sends decision -> Phone answers with Ed25519 signature -> Mac agent receives message.delivered & decision.answered', async () => {
  const { macCore, phoneCore, cleanup } = await startPairedCores();
  try {
    const agent = {
      id: 'agent-claude-mac',
      name: 'Claude Code',
      channelIds: ['personal'],
      peerIds: [phoneCore.me.id],
      allowMessages: true,
      allowReadMessages: true,
      allowDirectMessages: true,
      allowTaskObserve: false,
      taskPolicyIds: [],
    };
    macCore.state.agents.push(agent);

    // 1. Agent on Mac posts a direct Decision Card to Phone
    const posted = await executeAgentAction(macCore, agent, 'send_decision', {
      peerId: phoneCore.me.id,
      title: '¿Desplegamos v0.11.1 ahora?',
      context: 'Todos los checks pasaron en CI.',
      options: [
        { id: 'deploy', label: 'Desplegar ahora' },
        { id: 'wait', label: 'Esperar a mañana' },
      ],
      allowFreeText: true,
    });
    assert.ok(posted.id);
    assert.equal(posted.decision.status, 'pending');

    // 2. Wait until Phone receives the native decision card over real HTTPS
    const phoneMsg = await waitFor(() =>
      phoneCore.state.messages.find(m => m.remoteId === posted.id && m.kind === 'decision')
    );
    assert.ok(phoneMsg, 'Phone core must receive the decision card with options');
    assert.equal(phoneMsg.decision.title, '¿Desplegamos v0.11.1 ahora?');
    assert.equal(phoneMsg.decision.options.length, 2);
    assert.equal(phoneMsg.agent?.name, 'Claude Code', 'Agent authorship must propagate over wire(m)');
    assert.ok(phoneMsg.author.startsWith('Claude Code · agente de '), `Expected agent-attributed author, got: ${phoneMsg.author}`);

    // 2b. Human direct message (without agentId) must NOT carry agent metadata
    const humanSent = macCore.chat.send(phoneCore.me.id, 'Hola desde Ana, humana', 'chat', null);
    const humanReceived = await waitFor(() =>
      phoneCore.state.messages.find(m => m.remoteId === humanSent.id)
    );
    assert.ok(humanReceived, 'Human DM must arrive on Phone');
    assert.equal(humanReceived.agent, undefined, 'Human DM must not carry agent metadata');
    assert.ok(!humanReceived.author.includes('agente de'), 'Human DM author must not be labeled as agent');

    // 3. Mac agent receives message.delivered via wait_for_events
    const ev1 = await executeAgentAction(macCore, agent, 'wait_for_events', { timeoutMs: 1500 });
    const deliveredEv = ev1.events.find(e => e.type === 'message.delivered' && e.messageId === posted.id);
    assert.ok(deliveredEv, 'Mac agent must receive message.delivered event');

    // 4. Owner answers the decision card on Phone (different core!)
    const answeredOnPhone = await phoneCore.action('chat.decision.answer', {
      id: phoneMsg.id,
      optionId: 'deploy',
      note: 'Mandale nomás',
    });
    assert.equal(answeredOnPhone.ok, true);
    assert.ok(answeredOnPhone.decision.answer.signature, 'Answer must carry Ed25519 signature');

    // 5. Mac agent waits on wait_for_events using cursor from step 3 -> receives verified decision.answered
    const ev2 = await executeAgentAction(macCore, agent, 'wait_for_events', { cursor: ev1.cursor, timeoutMs: 3000 });
    const answeredEv = ev2.events.find(e => e.type === 'decision.answered' && e.messageId === posted.id);
    assert.ok(answeredEv, 'Mac agent must wake up with decision.answered from Phone');
    assert.equal(answeredEv.payload.answer.optionId, 'deploy');
    assert.equal(answeredEv.payload.answer.optionLabel, 'Desplegar ahora');
    assert.equal(answeredEv.payload.answer.note, 'Mandale nomás');
    assert.equal(answeredEv.payload.answer.verified, true);
    assert.equal(answeredEv.payload.answer.deviceId, phoneCore.me.id);

    // 6. Verify Mac local message state was updated too
    const macMsg = macCore.state.messages.find(m => m.id === posted.id);
    assert.equal(macMsg.decision.status, 'answered');
    assert.equal(macMsg.decision.answer.verified, true);
  } finally {
    await cleanup();
  }
});

test('Forged or tampered decision answer signature is rejected with 403 and never emits decision.answered', async () => {
  const { macCore, phoneCore, cleanup } = await startPairedCores();
  try {
    const m = macCore.chat.send(phoneCore.me.id, '¿Borrar caché?', 'decision', null, {
      decision: {
        title: '¿Borrar caché?',
        options: [{ id: 'yes', label: 'Sí' }, { id: 'no', label: 'No' }],
      },
    });
    const phonePeerOnMac = macCore.state.peers.find(p => p.id === phoneCore.me.id);

    assert.throws(() => {
      macCore.chat.applyRemoteDecisionAnswer(phonePeerOnMac, {
        id: m.id,
        optionId: 'yes',
        note: '',
        answeredBy: 'Atacante',
        deviceId: phoneCore.me.id,
        answeredAt: Date.now(),
        signature: 'invalid-forged-signature',
      });
    }, err => err.status === 403);

    assert.equal(m.decision.status, 'pending');
  } finally {
    await cleanup();
  }
});

test('Decision card with requireStepup=true enforces fresh 5m stepup approval before answering', async () => {
  const { macCore, phoneCore, cleanup } = await startPairedCores();
  try {
    phoneCore.identity.private.systemApprovalEnabled = true;
    const m = phoneCore.chat.postChannelDecision('personal', {
      title: '¿Rotar clave de producción?',
      options: [{ id: 'rotate', label: 'Rotar' }, { id: 'cancel', label: 'Cancelar' }],
      requireStepup: true,
    }, 'agent-1', 'Claude Code');

    // Without approval -> 403
    await assert.rejects(
      phoneCore.action('chat.decision.answer', { id: m.id, optionId: 'rotate' }),
      err => err.status === 403
    );

    // With fresh stepup approval -> succeeds with Ed25519 signature
    const { approval } = phoneCore.issueSystemApproval();
    const res = await phoneCore.action('chat.decision.answer', { id: m.id, optionId: 'rotate' }, approval);
    assert.equal(res.ok, true);
    assert.equal(res.decision.status, 'answered');
    assert.ok(res.decision.answer.signature);
  } finally {
    await cleanup();
  }
});
