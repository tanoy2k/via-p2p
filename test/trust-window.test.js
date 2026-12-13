import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';
import { createSystemAuth } from '../core/system-auth.js';

test('Two-tier trust window: everyday approvals last trustMinutes (default 15m) while sensitive actions require fresh 5m stepup', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'via-trust-win-'));
  const core = new ViaCore({ directory: dir, storage: 'memory', discovery: false, tunnel: null, protect: s => Buffer.from(s, 'utf8'), unprotect: b => Buffer.from(b).toString('utf8') });
  await core.ready;
  try {
    core.identity.private.systemApprovalEnabled = true;
    assert.equal(core.trustMinutes(), 15);
    const issued = core.issueSystemApproval();
    assert.ok(issued.approval);
    assert.equal(issued.trustMinutes, 15);
    assert.ok(issued.trustedUntil > issued.stepupUntil);

    // Expire fresh 5m stepup while keeping 15m everyday trust window alive
    core.stepups.set(issued.approval, Date.now() - 1000);
    assert.doesNotThrow(() => core.requireTrusted(issued.approval));
    assert.throws(() => core.requireStepup(issued.approval), err => err.status === 403 && err.code === 'FRESH_VERIFICATION');

    // Fresh approval can update trust window to 60m
    core.stepups.set(issued.approval, Date.now() + 60_000);
    const updated = await core.action('security.trust-window', { minutes: 60 }, issued.approval);
    assert.equal(updated.trustMinutes, 60);
    assert.equal(core.trustMinutes(), 60);

    // Clearing approvals wipes both tiers
    core.clearApprovals();
    assert.throws(() => core.requireTrusted(issued.approval), err => err.status === 403);
  } finally {
    await core.stop?.().catch(() => {});
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('createSystemAuth supports Windows Hello availability and prompt via runner without shell interpolation', async () => {
  const calls = [];
  const auth = createSystemAuth({
    platform: 'win32',
    run: async (file, args, opts) => {
      calls.push({ file, args, opts });
      return { code: 0, stdout: calls.length === 1 ? 'Available\n' : 'Verified\n', stderr: '' };
    },
  });
  assert.equal(auth.label, 'Windows Hello');
  assert.equal(await auth.available(), true);
  await auth.prompt('Aprobar en Vía');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].opts.input, 'Aprobar en Vía');
});
