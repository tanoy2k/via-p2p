import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { AGENT_DEFAULT_RPM } from '../core/agent-policy.js';

async function start(t, directory) {
  const core = await new ViaCore({ directory, protect: v => Buffer.from(v), unprotect: v => v.toString(), discovery: false, peerPort: 0 }).start();
  t.after(() => core.stop());
  return core;
}

async function authedCore(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-agent-roles-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const core = await start(t, directory);
  const setup = await core.action('security.setup', {});
  core.testApproval = (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  return core;
}

const FLAGS = ['allowReadMessages', 'allowMessages', 'allowDirectMessages', 'allowPublish', 'allowSendFiles', 'allowReceiveRequests', 'allowReadShares', 'allowShareLinks', 'allowShareRequests'];
const flagsOf = grant => Object.fromEntries(FLAGS.map(f => [f, grant[f]]));

test('agent.create turns the role into the grant permissions the core enforces', async t => {
  const core = await authedCore(t);
  const create = p => core.action('agent.create', { channelIds: ['personal'], ...p }, core.testApproval);
  const grantOf = async p => core.state.agents.find(a => a.id === (p).id);

  // A reader cannot be widened by flags sent next to the role.
  const reader = await grantOf(await create({ name: 'Lector', role: 'reader', allowSendFiles: true, allowDirectMessages: true, fullWorkspace: true }));
  assert.equal(reader.role, 'reader');
  assert.equal(reader.fullWorkspace, false);
  assert.deepEqual(flagsOf(reader), { ...Object.fromEntries(FLAGS.map(f => [f, false])), allowReadMessages: true });
  assert.deepEqual(reader.channelIds, ['personal']);

  const editor = await grantOf(await create({ name: 'Editor', role: 'editor' }));
  assert.deepEqual(flagsOf(editor), { ...Object.fromEntries(FLAGS.map(f => [f, false])), allowReadMessages: true, allowMessages: true });
  assert.deepEqual(editor.reviewGroups, ['channels', 'messages']);

  const operator = await grantOf(await create({ name: 'Operador', role: 'operator' }));
  assert.equal(operator.fullWorkspace, true);
  assert.ok(FLAGS.every(f => operator[f] === true));

  // Without a role the flags still apply one by one, as before.
  const custom = await grantOf(await create({ name: 'A medida', allowMessages: true }));
  assert.equal(custom.role, undefined);
  assert.equal(custom.allowMessages, true);
  assert.equal(custom.allowSendFiles, false);
  assert.equal(custom.requestsPerMinute, AGENT_DEFAULT_RPM);

  await assert.rejects(create({ name: 'X', role: 'admin' }), /lector, editor u operador/);
  await assert.rejects(create({ name: 'X', requestsPerMinute: 45 }), /solicitudes por minuto/);
});

test('/api/mcp enforces each agent its own requests-per-minute limit', async t => {
  const core = await authedCore(t);
  const slow = await core.action('agent.create', { name: 'Lento', role: 'reader', requestsPerMinute: 30, channelIds: ['personal'] }, core.testApproval);
  const fast = await core.action('agent.create', { name: 'Rápido', role: 'reader', requestsPerMinute: 60, channelIds: ['personal'] }, core.testApproval);
  const call = grant => fetch(`${core.origin}/api/mcp`, {
    method: 'POST',
    headers: { authorization: `Bearer ${grant.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'list_capabilities', payload: {} }),
  });
  for (let i = 0; i < 30; i++) assert.equal((await call(slow)).status, 200, `request ${i + 1}`);
  assert.equal((await call(slow)).status, 429);
  // The other agent keeps its own budget.
  for (let i = 0; i < 31; i++) assert.equal((await call(fast)).status, 200, `request ${i + 1}`);
});

test('settings an earlier version stored per agent but never enforced are dropped on start', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-agent-legacy-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const first = await start(t, directory);
  first.state.agents.push({ id: 'a1', name: 'Viejo', channelIds: [], createdAt: 1, rbacRole: 'admin', require2fa: true, rateLimitRpm: 30, circuitBreaker: true });
  first.save();
  await first.stop();
  const second = await start(t, directory);
  assert.deepEqual(second.state.agents.find(a => a.id === 'a1'), { id: 'a1', name: 'Viejo', channelIds: [], createdAt: 1 });
});
