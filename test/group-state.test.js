// docs/groups.md: the signed group chain, checked against the shared vectors (Java checks the same file).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canonical } from '../core/account-map.js';
import { canPost, canWrite, epochKeys, isEd25519Spki, openBlob, putMessage, sealBlob, signWithSeed, verifyChain, verifyStep } from '../core/group-state.js';

const V = JSON.parse(fs.readFileSync(new URL('./vectors/group-state.json', import.meta.url)));
const hex = (b) => Buffer.from(b).toString('hex');

test('the valid chain verifies version by version, with the same hashes and kinds', async () => {
  const r = await verifyChain(V.chain.map((c) => c.signed));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.steps.map((s) => s.hash), V.chain.map((c) => c.hash));
  assert.deepEqual(r.steps.map((s) => s.kind), ['create', 'accept', 'edit', 'leave', 'edit', 'edit', 'edit']);
  assert.deepEqual(r.steps.map((s) => s.state.rekey), [false, false, false, true, false, false, false]);
  assert.equal(r.head.epoch, 3);
});

test('a client that already holds a version only moves to descendants of it', async () => {
  const states = V.chain.map((c) => c.signed.state);
  const r = await verifyChain(V.chain.slice(4).map((c) => c.signed), { from: states[3] });
  assert.equal(r.ok, true, r.error);
  const back = await verifyChain([V.chain[2].signed], { from: states[3] });
  assert.equal(back.ok, false, 'an older version is never accepted');
});

for (const b of V.bad) {
  test(`rejects: ${b.name}`, async () => {
    const r = await verifyStep(b.from < 0 ? null : V.chain[b.from].signed.state, b.signed);
    assert.equal(r.ok, false);
    assert.equal(r.error, b.error);
  });
}

for (const e of V.extra) {
  test(`accepts: ${e.name}`, async () => {
    const r = await verifyStep(V.chain[e.from].signed.state, e.signed);
    assert.equal(r.ok, true, r.error);
    assert.equal(r.kind, e.kind);
    assert.equal(r.hash, e.hash);
  });
}

for (const m of V.mapCases) {
  test(`device maps: ${m.name}`, async () => {
    const latest = V.latestMaps[m.latest];
    const r = await verifyChain(m.chain || V.chain.slice(0, m.upTo).map((c) => c.signed), { latestMapOf: (a) => latest[a] || null });
    assert.equal(r.ok, m.ok);
    assert.equal(r.error || '', m.error);
  });
}

for (const t of V.rawText) {
  test(`raw JSON text: ${t.name}`, async () => {
    const r = await verifyStep(V.chain[t.from].signed.state, JSON.parse(t.text));
    assert.equal(r.ok, t.ok);
    assert.equal(r.error || '', t.error);
    assert.equal(r.hash || '', t.hash);
  });
}

test('epoch keys, per-epoch slots, relay blob and put signature match the vectors', async () => {
  const d = V.derived;
  assert.equal(new Set(d.keys.map((k) => k.slot)).size, d.keys.length, 'every epoch has its own slot');
  assert.equal(d.keys[0].slot, d.slot);
  for (const k of d.keys) {
    const got = await epochKeys(k.secret, d.group, k.epoch);
    assert.equal(got.slot, k.slot);
    assert.equal(isEd25519Spki(got.writeKey), true);
    assert.equal(hex(got.stateKey), k.stateKey);
    assert.equal(hex(got.writeSeed), k.writeSeed);
    assert.equal(got.writeKey, k.writeKey);
    assert.equal(got.writeKey, V.chain.find((c) => c.signed.state.epoch === k.epoch).signed.state.writeKey, 'the secret is bound to the signed state');
  }
  const k1 = await epochKeys(d.keys[0].secret, d.group, 1);
  const blob = await sealBlob(V.chain[0].signed, k1.stateKey, d.slot, 1, new Uint8Array(12).fill(7));
  assert.deepEqual(blob, d.blob.value);
  assert.equal(canonical(await openBlob(blob, k1.stateKey, d.slot, 1)), d.blob.plain);
  await assert.rejects(openBlob(blob, k1.stateKey, d.slot, 2), 'a blob cannot be replayed as another version');
  assert.equal(await putMessage(d.slot, 1, blob, k1.writeKey), d.put.message);
  assert.equal(await signWithSeed(k1.writeSeed, d.put.message), d.put.sig);
});

test('who may write: joined owner/admin/writer, never readers or invited', () => {
  const head = V.chain.at(-1).signed.state, a = V.accounts;
  assert.equal(canWrite(head, a.alice), true);
  assert.equal(canWrite(head, a.bob), true);
  assert.equal(canWrite(V.chain[0].signed.state, a.bob), false, 'invited');
  assert.equal(canWrite(head, a.dave), false, 'removed');
  // dave could write at v3 but was removed at v7: a late message citing v3 does not count
  assert.equal(canPost(V.chain[2].signed.state, head, a.dave), false);
  assert.equal(canPost(V.chain[2].signed.state, head, a.alice), true);
});

test('write keys must be 44-byte Ed25519 SPKI', () => {
  assert.equal(isEd25519Spki(V.chain[0].signed.state.writeKey), true);
  assert.equal(isEd25519Spki('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEawnzNBkvyQlmDMMtsH3yRRMNfZiWhiGyWkzHHvaN4yqi1ifhrGGBVaVGAv1CXTlxvqFmS7ojaFWIixuofr3hWw=='), false);
  assert.equal(isEd25519Spki(''), false);
});
