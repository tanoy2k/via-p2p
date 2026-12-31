import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';

async function core(t) {
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'via-agent-scope-'));
  const c = await new ViaCore({ directory, protect: v => Buffer.from(v), unprotect: v => v.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await c.stop(); await fsp.rm(directory, { recursive: true, force: true }); });
  const setup = await c.action('security.setup', {});
  c.testApproval = (await c.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
  return c;
}

test('agent channels: adding needs a native one-shot grant bound to agent+channel; removing needs none', async t => {
  const c = await core(t);
  const created = await c.action('agent.create', { name: 'Asistente', role: 'editor', channelIds: ['personal'] }, c.testApproval);
  const agent = c.state.agents.find(a => a.id === created.id);
  const extra = await c.action('channel.create', { name: 'Equipo', visibility: 'private' });
  const other = await c.action('channel.create', { name: 'Otro', visibility: 'private' });
  const names = async () => (await c.agentAction(agent, 'list_channels', {})).map(ch => ch.id);
  assert.deepEqual(await names(), ['personal']);

  // No grant, a generic step-up approval, or a grant for another channel/agent: refused.
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true }), /Confirmá tu identidad/);
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true, grant: c.testApproval }), /Confirmá tu identidad/);
  const wrong = c.issueAgentChannelGrant(agent.id, other.id);
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true, grant: wrong }), /Confirmá tu identidad/);
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: other.id, enabled: true, grant: wrong }), /Confirmá tu identidad/, 'the failed try burned it');

  // The right grant adds the channel once, and the agent's existing token now lists it.
  const ok = c.issueAgentChannelGrant(agent.id, extra.id);
  c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true, grant: ok });
  assert.deepEqual((await names()).sort(), ['personal', extra.id].sort());
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true, grant: ok }), /Confirmá/, 'one-shot');

  // An expired grant is refused.
  const late = c.issueAgentChannelGrant(agent.id, other.id);
  c.scopeGrants.get(late).until = Date.now() - 1;
  assert.throws(() => c.setAgentChannel({ id: agent.id, channelId: other.id, enabled: true, grant: late }), /Confirmá/);

  // Removing is a plain owner action and only narrows.
  await c.action('agent.channel.remove', { id: agent.id, channelId: extra.id });
  assert.deepEqual(await names(), ['personal']);
  // Adding is not an owner action at all (so not reachable over HTTP with the owner token).
  await assert.rejects(c.action('agent.channel.add', { id: agent.id, channelId: extra.id }), /./);
  const res = await fetch(`${c.origin}/api/action`, { method: 'POST', headers: { authorization: `Bearer ${c.ownerToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'agent.channel.add', payload: { id: agent.id, channelId: extra.id } }) }).catch(() => null);
  if (res) assert.notEqual(res.status, 200);
  assert.deepEqual(await names(), ['personal']);
  // Revoked integrations can't get channels.
  await c.action('agent.revoke', { id: agent.id });
  assert.throws(() => c.issueAgentChannelGrant && c.setAgentChannel({ id: agent.id, channelId: extra.id, enabled: true, grant: c.issueAgentChannelGrant(agent.id, extra.id) }), /revocada/);
});

test('agent channels: never exposed to agents; desktop add goes through native auth; UI wiring', () => {
  const actions = JSON.parse(fs.readFileSync(new URL('../core/agent-actions.json', import.meta.url), 'utf8'));
  for (const name of ['agent.channel.add', 'agent.channel.remove', 'agent.update']) assert.equal(Object.hasOwn(actions, name), false, name);
  const main = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const h = main.slice(main.indexOf("'via:agent-channel:add'"));
  assert.ok(h.indexOf('systemAuth.prompt') > 0 && h.indexOf('systemAuth.prompt') < h.indexOf('issueAgentChannelGrant'), 'prompt before the grant');
  assert.match(h.slice(0, 1200), /canSystemAuth\(\)/);
  const preload = fs.readFileSync(new URL('../app/preload.cjs', import.meta.url), 'utf8');
  assert.match(preload, /agentChannelAdd: value => ipcRenderer\.invoke\('via:agent-channel:add'/);
  const ui = fs.readFileSync(new URL('../renderer/v2/modules/agents-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /Este agente va a poder leer y escribir en «/);
  assert.match(ui, /data-v2-agent-channel=/);
  const v2 = fs.readFileSync(new URL('../renderer/v2/v2.js', import.meta.url), 'utf8');
  const sel = v2.slice(v2.indexOf("t.closest('[data-v2-agent-channel]')"), v2.indexOf("t.closest('[data-v2-agent-revoke]')"));
  assert.match(sel, /viaDesktop\.agentChannelAdd/);
  assert.match(sel, /callCoreAction\('agent\.channel\.remove'/);
  assert.doesNotMatch(sel, /callCoreAction\('agent\.(update|channel\.add)'/, 'adding never goes through an owner action');
});

test('agent channels: agent.update can only narrow the channel list, never widen it', async t => {
  const c = await core(t);
  const a = await c.action('channel.create', { name: 'Uno', visibility: 'private' });
  const b = await c.action('channel.create', { name: 'Dos', visibility: 'private' });
  const created = await c.action('agent.create', { name: 'Asistente', role: 'editor', channelIds: ['personal', a.id] }, c.testApproval);
  const agent = () => c.state.agents.find(x => x.id === created.id);
  await c.action('agent.update', { id: created.id, channelIds: ['personal', a.id, b.id, '*'] }, c.testApproval);
  assert.deepEqual([...agent().channelIds].sort(), ['personal', a.id].sort(), 'no new channel and no wildcard through update');
  await c.action('agent.update', { id: created.id, channelIds: ['personal'] }, c.testApproval);
  assert.deepEqual(agent().channelIds, ['personal'], 'narrowing works');
  const ui = fs.readFileSync(new URL('../renderer/v2/modules/agents-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /ag\.fullWorkspace[\s\S]{0,200}tiene acceso a todo/, 'full-workspace integrations show no toggles');
  const main = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  assert.match(main, /systemAuth\.prompt\(`dejar que «\$\{promptName\(agent\.name/, 'names in the system sheet are sanitized');
});
