import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { HitlLedger, evaluateHitlPolicy, verifyHitlReceipt } from '../core/hitl-ledger.js';
import { ViaCore } from '../core/service.js';

test('evaluateHitlPolicy enforces 2FA on admin roles and sensitive channel actions', () => {
  assert.equal(evaluateHitlPolicy({ role: 'reader', action: 'channel.read' }).required2fa, false);
  assert.equal(evaluateHitlPolicy({ role: 'editor', action: 'channel.delete' }).required2fa, true);
  assert.equal(evaluateHitlPolicy({ role: 'admin', action: 'channel.read' }).required2fa, true);
  assert.equal(evaluateHitlPolicy({ role: 'operator', action: 'chat.send', require2fa: true }).required2fa, true);
});

test('HitlLedger maintains tamper-evident hash chain and issues verifiable ephemeral Vía network certificates', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-hitl-'));
  try {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    const rootPubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const device = () => ({ public: { publicKey: rootPubPem }, private: { signingKey: privateKey } });
    const ledger = new HitlLedger(dir, device);

    const { entry, receipt } = ledger.recordDecision({
      approvalId: 'ap-001',
      agentId: 'ag-claude',
      agentName: 'Claude MCP',
      channelId: 'general',
      action: 'channel.update',
      role: 'admin',
      decision: 'approved',
      required2fa: true,
      verified2fa: true,
    });

    assert.equal(entry.seq, 1);
    assert.equal(entry.prevHash, 'GENESIS');
    assert.equal(receipt.schema, 'via.hitl.receipt/1');
    // Privacy check: raw root public key is NOT embedded in the receipt
    assert.ok(!JSON.stringify(receipt).includes(rootPubPem.split('\n')[1]));

    // Cryptographic verification succeeds with and without issuer root key
    const v1 = verifyHitlReceipt(receipt);
    assert.equal(v1.valid, true);
    assert.equal(v1.verified2fa, true);
    const v2 = verifyHitlReceipt(receipt, rootPubPem);
    assert.equal(v2.valid, true);
    assert.equal(v2.issuerVerified, true);

    // Tampering with decision invalidates receipt signature
    const tampered = { ...receipt, decision: 'rejected' };
    assert.equal(verifyHitlReceipt(tampered, rootPubPem).valid, false);

    // Reload from disk and verify hash chain integrity
    const ledger2 = new HitlLedger(dir, device);
    assert.equal(ledger2.verifyChain().valid, true);
    assert.equal(ledger2.verifyChain().count, 1);

    // Tampering with local entry breaks chain verification
    ledger2.entries[0].decision = 'rejected';
    assert.equal(ledger2.verifyChain().valid, false);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

// Old ledgers: entries chained by hash only, signed with a throwaway per-run key that was never recorded.
function legacyEntry(prev, fields) {
  const core = { seq: (prev?.seq || 0) + 1, prevHash: prev?.entryHash || 'GENESIS', at: new Date(0).toISOString(), approvalId: 'old', agentId: '', agentName: 'Agente MCP', channelId: '', action: 'channel.update', role: 'operator', decision: 'approved', required2fa: true, verified2fa: true, receiptId: 'rcpt_old', certFingerprint: 'x', ...fields };
  const canonical = v => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  const entryHash = crypto.createHash('sha256').update(canonical(core)).digest('hex');
  return { ...core, entryHash, entrySig: 'unverifiable' };
}

test('HitlLedger signs with the device key, verifies every signature and keeps legacy entries readable', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-hitl-sig-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const key = () => { const k = crypto.generateKeyPairSync('ed25519'); return { public: { publicKey: k.publicKey.export({ type: 'spki', format: 'pem' }) }, private: { signingKey: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) } }; };
  const device = key();

  // No identity yet: nothing is signed with a made-up key.
  assert.throws(() => new HitlLedger(dir, () => null).recordDecision({ decision: 'approved' }), /identidad/);

  const a = legacyEntry(null, {}), b = legacyEntry(a, { decision: 'rejected', approvalId: 'old2' });
  await fs.writeFile(path.join(dir, 'hitl-ledger.jsonl'), `${JSON.stringify(a)}\n${JSON.stringify(b)}\n`);
  const ledger = new HitlLedger(dir, () => device);
  assert.deepEqual(ledger.verifyChain(), { valid: true, count: 2, signed: 0, legacy: 2, otherKey: 0 });
  const { entry } = ledger.recordDecision({ kind: 'approval', approvalId: 'ap1', decision: 'approved', verified2fa: true });
  assert.equal(entry.signerKey, device.public.publicKey);
  assert.equal(entry.prevHash, b.entryHash);
  ledger.recordDecision({ kind: 'decision', approvalId: 'd1', decision: 'answered', detail: '¿Publicar? → Sí' });
  assert.deepEqual(ledger.verifyChain(), { valid: true, count: 4, signed: 2, legacy: 2, otherKey: 0 });
  const summary = ledger.getSummary();
  assert.deepEqual(summary.entries.map(e => [e.seq, e.signed]), [[4, true], [3, true], [2, false], [1, false]]);
  assert.ok(!JSON.stringify(summary).includes('PRIVATE KEY'));

  // Rewriting a signed entry and re-linking the chain without the key fails on its signature.
  const forged = new HitlLedger(dir, () => device);
  const { entryHash, entrySig, ...body } = forged.entries[2];
  const canonical = v => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  const rewritten = { ...body, decision: 'rejected' };
  forged.entries[2] = { ...rewritten, entryHash: crypto.createHash('sha256').update(canonical(rewritten)).digest('hex'), entrySig };
  forged.entries[3] = { ...forged.entries[3], prevHash: forged.entries[2].entryHash };
  const { entryHash: h4, entrySig: s4, ...body4 } = forged.entries[3];
  forged.entries[3] = { ...body4, entryHash: crypto.createHash('sha256').update(canonical(body4)).digest('hex'), entrySig: s4 };
  assert.deepEqual(forged.verifyChain(), { valid: false, brokenAt: 3, reason: 'signature' });

  // An unsigned entry after a signed one is not accepted as legacy.
  const tail = new HitlLedger(dir, () => device);
  tail.entries.push(legacyEntry(tail.entries[3], { seq: 5 }));
  assert.equal(tail.verifyChain().reason, 'unsigned');

  // Entries signed before an identity change stay valid and are counted apart.
  const recovered = new HitlLedger(dir, () => key());
  assert.deepEqual(recovered.verifyChain(), { valid: true, count: 4, signed: 2, legacy: 2, otherKey: 2 });
});

test('the core records rejected approvals and answered decision cards, signed with its identity', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-hitl-core-'));
  const core = await new ViaCore({ directory, protect: v => Buffer.from(v), unprotect: v => v.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });

  core.state.approvals.push({ id: 'req1', agentId: 'ag1', kind: 'operation', action: 'channel.create', payload: { channelId: 'personal' }, label: 'Crear canal', expiresAt: Date.now() + 60000 });
  await core.action('approval.reject', { id: 'req1' });
  const card = core.chat.postChannelDecision('personal', { title: '¿Publicar el informe?', options: ['Sí', 'No'] }, 'ag1', 'Claude');
  await core.action('chat.decision.answer', { id: card.id, optionId: 'opt_1' });

  const entries = core.hitlLedger.entries;
  assert.deepEqual(entries.map(e => [e.kind, e.decision, e.approvalId]), [['approval', 'rejected', 'req1'], ['decision', 'answered', card.id]]);
  assert.equal(entries[1].detail, '¿Publicar el informe? → Sí');
  assert.ok(entries[1].answerSig);
  assert.ok(entries.every(e => e.signerKey === core.identity.public.publicKey));
  assert.deepEqual(core.hitlLedger.verifyChain(), { valid: true, count: 2, signed: 2, legacy: 0, otherKey: 0 });
});
