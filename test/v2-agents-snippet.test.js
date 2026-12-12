import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

async function loadAgentsUi() {
  const src = await fs.readFile(path.resolve('renderer/v2/modules/agents-ui.js'), 'utf8');
  const window = {};
  vm.runInNewContext(src, { window, location: { origin: 'http://127.0.0.1:1' } });
  return window.ViaAgentsUi;
}

// What agent.create returns inside the desktop app: absolute paths, possibly with spaces and quotes.
const minted = {
  token: 'tok_abc123',
  config: {
    command: "/Applications/Vía.app/Contents/MacOS/Vía",
    args: ["/Applications/Vía.app/Contents/Resources/app.asar.unpacked/app/mcp.js", '--data-dir', "/home/user/Application Support/Via/it's data"],
    env: { VIA_MCP_TOKEN: 'tok_abc123', ELECTRON_RUN_AS_NODE: '1' },
  },
};

// Runs a POSIX snippet with the client CLIs replaced by functions that print their arguments one per line.
function runPosix(snippet) {
  const shims = ['claude', 'codex', 'gemini'].map(cli => `${cli}() { [ "$2" = remove ] && return 1; printf '%s\\n' "${cli}" "$@"; }`).join('\n');
  return execFileSync('/bin/sh', ['-c', `${shims}\n${snippet}`], { encoding: 'utf8' }).trimEnd().split('\n');
}

test('agent client snippets come only from agent.create config and quote paths for the shell', async () => {
  const ui = await loadAgentsUi();
  const { command, args } = minted.config;

  // Nothing to show before a token exists, or from a core that cannot start the MCP server here.
  assert.equal(ui.buildClientSnippet('claude', null), '');
  assert.equal(ui.buildClientSnippet('claude', { token: 'x' }), '');
  assert.equal(ui.buildClientSnippet('claude', { token: '', config: minted.config }), '');

  for (const client of ['claude', 'codex', 'gemini', 'cli', 'cursor']) {
    const snippet = ui.buildClientSnippet(client, minted);
    assert.doesNotMatch(snippet, /npx|via-mcp|VIA_ENDPOINT|VIA_TARGET_PEER/, client);
  }

  assert.deepEqual(runPosix(ui.buildClientSnippet('claude', minted)),
    ['claude', 'mcp', 'add', 'via', '--env', 'VIA_MCP_TOKEN=tok_abc123', '--env', 'ELECTRON_RUN_AS_NODE=1', '--', command, ...args]);
  assert.deepEqual(runPosix(ui.buildClientSnippet('codex', minted)),
    ['codex', 'mcp', 'add', 'via', '--env', 'VIA_MCP_TOKEN=tok_abc123', '--env', 'ELECTRON_RUN_AS_NODE=1', '--', command, ...args]);
  assert.deepEqual(runPosix(ui.buildClientSnippet('gemini', minted, 'via-asistente')),
    ['gemini', 'mcp', 'add', '-s', 'user', '-e', 'VIA_MCP_TOKEN=tok_abc123', '-e', 'ELECTRON_RUN_AS_NODE=1', 'via-asistente', command, '--', ...args]);

  // The plain terminal form sets the environment for the server process itself.
  const cli = ui.buildClientSnippet('cli', minted).replace(/^(.*?) ('\/Applications)/, (_, env, rest) => `${env} /usr/bin/env printf '%s\\n' ${rest}`);
  const printed = execFileSync('/bin/sh', ['-c', `${cli}`], { encoding: 'utf8' }).trimEnd().split('\n');
  assert.deepEqual(printed, [command, ...args]);
  assert.match(ui.buildClientSnippet('cli', minted), /^VIA_MCP_TOKEN=tok_abc123 ELECTRON_RUN_AS_NODE=1 '/);

  const cursor = JSON.parse(ui.buildClientSnippet('cursor', minted));
  assert.deepEqual(cursor, { mcpServers: { via: { command, args, env: { VIA_MCP_TOKEN: 'tok_abc123', ELECTRON_RUN_AS_NODE: '1' } } } });

  // Windows paths get PowerShell quoting.
  const win = { token: 't', config: { command: 'C:\\Program Files\\Vía\\Vía.exe', args: ["C:\\x\\it's\\mcp.js", '--data-dir', 'C:\\d'], env: {} } };
  assert.equal(ui.buildClientSnippet('cli', win), "$env:VIA_MCP_TOKEN=t; & 'C:\\Program Files\\Vía\\Vía.exe' 'C:\\x\\it''s\\mcp.js' --data-dir C:\\d");
  assert.match(ui.buildClientSnippet('claude', win), /^claude mcp remove via 2>\$null; claude mcp add via --env VIA_MCP_TOKEN=t -- 'C:\\Program Files\\Vía\\Vía.exe' /);
});

test('the agents screen has no simulated approvals, demo receipts, remote MCP target or unenforced controls', async () => {
  const ui = await loadAgentsUi();
  const state = { coreConnected: false, peers: [{ id: 'p1', kind: 'person', name: 'Tel' }], agents: [{ id: 'a1', name: 'Claude', allowMessages: true }] };
  const page = ui.renderAgentsPage(state, v => String(v ?? ''));
  assert.doesNotMatch(page, /simulate-hitl-2fa|data-v2-hitl-approve|hitl-verify-receipt|data-v2-agent-target-device|Probar HITL/);
  // Role changes after creation, a per-agent 2FA switch and a rate-limit picker were stored but never enforced.
  assert.doesNotMatch(page, /data-v2-agent-rbac|rateLimitRpm|Circuit breaker/);
  assert.match(page, /Abrí la app de Vía en la computadora donde corre el agente/);
  const v2Js = await fs.readFile(path.resolve('renderer/v2/v2.js'), 'utf8');
  assert.doesNotMatch(v2Js, /simHitlApprovals|lastHitlReceipt|agentTargetDevice|Token de prueba|via_ag_created|npx via mcp-config|channel-rbac/);
  assert.doesNotMatch(await fs.readFile(path.resolve('core/local-http.js'), 'utf8'), /channel-rbac/);
});
