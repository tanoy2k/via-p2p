import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { readLocalRuntime, mcpFailure } from '../app/mcp-runtime.js';
import { credentialStatus } from '../core/agent-status.js';
import { ViaCore } from '../core/service.js';

test('Missing or invalid runtime reports a recoverable action without raw paths', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-runtime-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let error; try { await readLocalRuntime(dir); } catch (e) { error = e; }
  const result = mcpFailure(error);
  assert.equal(result.structuredContent.code, 'VIA_APP_NOT_RUNNING'); assert.equal(result.structuredContent.retryable, true);
  assert.match(result.content[0].text, /Abrí la app/); assert.ok(!result.content[0].text.includes(dir));
  for (const body of ['not json', 'null', JSON.stringify({ port: -1 }), JSON.stringify({ port: '1234' })]) {
    await fs.writeFile(path.join(dir, 'runtime.json'), body);
    await assert.rejects(readLocalRuntime(dir), e => e.code === 'VIA_RUNTIME_UNAVAILABLE');
  }
  await fs.writeFile(path.join(dir, 'runtime.json'), JSON.stringify({ port: 12345, pid: 99 }));
  assert.equal((await readLocalRuntime(dir)).port, 12345);
});
test('Stale runtime connection errors tell the caller to open or restart Via', () => {
  const result = mcpFailure(Object.assign(Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
  assert.equal(result.structuredContent.code, 'VIA_APP_UNAVAILABLE'); assert.match(result.content[0].text, /reiniciá la app/);
  assert.equal(mcpFailure(Error('Permiso insuficiente')).content[0].text, 'Permiso insuficiente');
});
test('Credential descriptions distinguish permanent, expiring, expired and revoked without exposing credentials', async () => {
  const now = 1800000000000;
  assert.equal(credentialStatus({ expiresAt: null }, now).label, 'Sin vencimiento · Hasta revocar');
  const soon = credentialStatus({ expiresAt: now + 30 * 60000, tokenHash: 'NEVER_EXPORT_THIS' }, now);
  assert.equal(soon.expiresSoon, true); assert.equal(soon.expiresInSeconds, 1800); assert.equal(soon.label, 'Vence en 30 min');
  assert.ok(!JSON.stringify(soon).includes('NEVER_EXPORT_THIS'));
  assert.equal(credentialStatus({ expiresAt: now - 1 }, now).status, 'expired');
  assert.equal(credentialStatus({ revokedAt: now, expiresAt: null }, now).status, 'revoked');
  const grant = { id: 'diagnostic', expiresAt: Date.now() + 8 * 3600000, roots: [], channelIds: [], peerIds: [], reviewGroups: [] };
  const caps = await ViaCore.prototype.agentAction.call({}, grant, 'list_capabilities', {});
  assert.equal(caps.expiresAt, grant.expiresAt); assert.equal(caps.credential.status, 'active'); assert.match(caps.credential.label, /Vence en/);
  await assert.rejects(ViaCore.prototype.agentAction.call({}, { ...grant, expiresAt: 1 }, 'list_capabilities', {}), /venció/);
});
test('The real MCP stdio process returns a friendly missing-app error', async t => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-mcp-missing-'));
  const client = new Client({ name: 'diagnostic-test', version: '1' });
  t.after(async () => { await client.close(); await fs.rm(dir, { recursive: true, force: true }); });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../app/mcp.js', import.meta.url)), '--data-dir', dir], env: { VIA_MCP_TOKEN: 'fake-test-only-credential' }, stderr: 'pipe' }));
  const result = await client.callTool({ name: 'list_capabilities', arguments: {} });
  assert.equal(result.isError, true); assert.match(result.content[0].text, /VIA_APP_NOT_RUNNING/); assert.doesNotMatch(result.content[0].text, /ENOENT/);
});
