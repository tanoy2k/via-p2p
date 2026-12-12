import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SlidingWindowSender, SlidingWindowReceiver } from '../core/wire-v2.js';
import { AdaptiveKeepalive } from '../core/wire-v2-session.js';
import { RemoteChat } from '../core/remote.js';

test('SlidingWindowSender + SlidingWindowReceiver handle loss, out-of-order, and mid-transfer resume with exact SHA-256', () => {
  const payload = crypto.randomBytes(1024 * 1024 + 777); // ~1 MiB + odd tail
  const expectedHash = crypto.createHash('sha256').update(payload).digest('hex');
  const chunkSize = 24576;

  const sender = new SlidingWindowSender({ totalSize: payload.length, chunkSize, initialCwnd: 4, maxCwnd: 16 });
  const receiver = new SlidingWindowReceiver({ totalSize: payload.length, chunkSize, maxWindow: 16 });

  let step = 0;
  let resumedOnce = false;
  let totalTransmissions = 0;

  while (!sender.isComplete()) {
    const batch = sender.nextChunksToSend();
    assert.ok(batch.length > 0, 'sender must make progress');
    // Reverse order inside batch to simulate out-of-order delivery
    for (const idx of [...batch].reverse()) {
      step++;
      totalTransmissions++;
      // Simulate ~8% packet loss deterministically
      if (step % 13 === 0) {
        sender.markLost(idx);
        continue;
      }
      const start = idx * chunkSize;
      const chunk = payload.subarray(start, Math.min(payload.length, start + chunkSize));
      const sack = receiver.receiveChunk(idx, chunk);
      sender.onSack(sack);
    }

    // Simulate mid-transfer disconnect & resume at ~50%
    if (!resumedOnce && receiver.receivedBytes >= payload.length / 2) {
      resumedOnce = true;
      const resumeState = receiver.exportResumeState();
      const resumedSender = new SlidingWindowSender({ totalSize: payload.length, chunkSize, initialCwnd: 4, maxCwnd: 16 });
      resumedSender.applyResumeState(resumeState);
      // Verify resumed sender skips already-acknowledged chunks
      assert.ok(resumedSender.acked.size >= Math.floor(sender.totalChunks / 2) - 4);
      // Finish remaining chunks with resumedSender
      while (!resumedSender.isComplete()) {
        for (const idx of resumedSender.nextChunksToSend()) {
          const start = idx * chunkSize;
          const chunk = payload.subarray(start, Math.min(payload.length, start + chunkSize));
          resumedSender.onSack(receiver.receiveChunk(idx, chunk));
        }
      }
      break;
    }
  }

  assert.equal(receiver.isComplete(), true);
  assert.ok(totalTransmissions > 0);
  const assembled = receiver.assemble();
  assert.equal(crypto.createHash('sha256').update(assembled).digest('hex'), expectedHash);
});

test('RemoteChat upload uses pipelined v2 when receiver advertises proto:2 and falls back to v1 sequential for legacy peers', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'via-wire-v2-'));
  const filePath = path.join(tmpDir, 'sample.bin');
  const raw = crypto.randomBytes(120 * 1024); // 5 chunks of 24 KiB
  const sha = crypto.createHash('sha256').update(raw).digest('hex');
  fs.writeFileSync(filePath, raw);

  try {
    // 1) v2 pipelined mode (tracks peak concurrency > 1 and out-of-order chunk assembly)
    let ingestedBuf = null;
    const peer = { id: 'p1', name: 'Peer' };
    const transfer = { id: 't1', direction: 'in', peerId: 'p1', route: 'relay', name: 'sample.bin', size: raw.length, sha256: sha, status: 'accepted', bytes: 0, expiresAt: Date.now() + 60000 };
    const core = {
      state: { peers: [peer], preferences: {} },
      identity: { public: { id: 'me', name: 'Me', publicKey: '' }, private: {} },
      transfers: new Map([['t1', transfer]]),
      ingest: async stream => {
        const parts = [];
        for await (const c of stream) parts.push(c);
        ingestedBuf = Buffer.concat(parts);
        return { id: 'f1', name: 'sample.bin' };
      },
      resource: () => ({}),
      save: () => {},
      emit: () => {},
      chat: { event: () => {} },
    };
    const rc = new RemoteChat(core);
    let inFlight = 0;
    let peakConcurrency = 0;
    rc.request = async (_peer, op, body) => {
      inFlight++;
      peakConcurrency = Math.max(peakConcurrency, inFlight);
      // Reverse delay slightly so chunks arrive out of order on receiver
      const delay = op === 'file.chunk' ? (5 - (body.index % 5)) * 4 : 2;
      await new Promise(r => setTimeout(r, delay));
      try {
        return await rc.dispatch(peer, op, body);
      } finally {
        inFlight--;
      }
    };

    const progressMarks = [];
    await rc.upload(peer, 't1', { path: filePath, size: raw.length }, { onProgress: n => progressMarks.push(n) });
    assert.ok(peakConcurrency >= 2, `expected pipelined concurrency >= 2, got ${peakConcurrency}`);
    assert.equal(progressMarks.at(-1), raw.length);
    assert.deepEqual(ingestedBuf, raw);

    // 2) Legacy v1 fallback when receiver responds `{ ok: true }` without `proto: 2`
    const legacyChunks = [];
    const rcLegacy = new RemoteChat(core);
    let legacyPeak = 0;
    let legacyInFlight = 0;
    rcLegacy.request = async (_peer, op, body) => {
      legacyInFlight++;
      legacyPeak = Math.max(legacyPeak, legacyInFlight);
      await new Promise(r => setTimeout(r, 2));
      try {
        if (op === 'file.start') return { ok: true }; // v1 receiver
        if (op === 'file.chunk') { legacyChunks.push(Buffer.from(body.data, 'base64url')); return { offset: body.offset }; }
        return { ok: true };
      } finally {
        legacyInFlight--;
      }
    };
    await rcLegacy.upload(peer, 't1', { path: filePath, size: raw.length });
    assert.equal(legacyPeak, 1, 'legacy v1 peer must receive sequential stop-and-wait chunks');
    assert.deepEqual(Buffer.concat(legacyChunks), raw);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AdaptiveKeepalive backs off 30s -> 120s -> 300s while idle and resets on traffic', () => {
  const ka = new AdaptiveKeepalive();
  const t0 = 1_000_000;
  ka.noteTraffic(t0);
  assert.equal(ka.currentIntervalMs(t0 + 10_000), 30_000);
  assert.equal(ka.shouldPing(t0 + 20_000), false);
  assert.equal(ka.shouldPing(t0 + 30_000), true);
  ka.notePong(t0 + 30_100);
  // Warm idle (>= 5 min without traffic) -> 120s
  assert.equal(ka.currentIntervalMs(t0 + 6 * 60_000), 120_000);
  // Deep idle (>= 30 min without traffic) -> 300s
  assert.equal(ka.currentIntervalMs(t0 + 35 * 60_000), 300_000);
  // New traffic resets interval immediately to 30s
  ka.noteTraffic(t0 + 36 * 60_000);
  assert.equal(ka.currentIntervalMs(t0 + 36 * 60_000 + 5_000), 30_000);
});
