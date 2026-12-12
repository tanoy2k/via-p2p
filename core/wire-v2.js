/**
 * Adaptive sliding-window file pipelining for relay transfers (core/remote.js, `file.start` with `proto: 2`).
 *
 * The receiver acknowledges with a cumulative chunk index plus a 64-bit selective-ack bitmap and its window; the
 * sender grows its congestion window on clean progress, halves it on loss, and can resume from a receiver's
 * exported state after a disconnect.
 */

export class SlidingWindowReceiver {
  constructor({ totalSize, chunkSize = 24576, maxWindow = 16 }) {
    if (!Number.isSafeInteger(totalSize) || totalSize < 0) throw new Error('Invalid totalSize.');
    if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) throw new Error('Invalid chunkSize.');
    this.totalSize = totalSize;
    this.chunkSize = chunkSize;
    this.totalChunks = totalSize === 0 ? 0 : Math.ceil(totalSize / chunkSize);
    this.maxWindow = maxWindow;
    this.chunks = new Map();
    this.cumChunkIndex = -1;
    this.receivedBytes = 0;
  }

  receiveChunk(chunkIndex, data) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= this.totalChunks) {
      throw new Error(`Chunk index out of bounds: ${chunkIndex}`);
    }
    const expectedLen = chunkIndex === this.totalChunks - 1
      ? this.totalSize - (chunkIndex * this.chunkSize)
      : this.chunkSize;
    if (raw.length !== expectedLen) {
      throw new Error(`Invalid chunk size at index ${chunkIndex} (expected ${expectedLen}, got ${raw.length}).`);
    }
    if (!this.chunks.has(chunkIndex)) {
      this.chunks.set(chunkIndex, raw);
      this.receivedBytes += raw.length;
      while (this.chunks.has(this.cumChunkIndex + 1)) {
        this.cumChunkIndex += 1;
      }
    }
    return this.buildSack();
  }

  buildSack() {
    let bitmap = 0n;
    for (let i = 0; i < 64; i++) {
      const idx = this.cumChunkIndex + 1 + i;
      if (idx >= this.totalChunks) break;
      if (this.chunks.has(idx)) {
        bitmap |= (1n << BigInt(i));
      }
    }
    return {
      cumChunkIndex: this.cumChunkIndex,
      sackBitmap: bitmap,
      recvWindow: this.maxWindow,
      complete: this.isComplete(),
      receivedBytes: this.receivedBytes,
    };
  }

  isComplete() {
    return this.totalChunks === 0 || (this.cumChunkIndex === this.totalChunks - 1 && this.receivedBytes === this.totalSize);
  }

  exportResumeState() {
    const sack = this.buildSack();
    return {
      cumChunkIndex: sack.cumChunkIndex,
      sackBitmap: sack.sackBitmap.toString(16),
      receivedBytes: this.receivedBytes,
    };
  }

  assemble() {
    if (!this.isComplete()) throw new Error('Transfer incomplete; missing chunks.');
    if (this.totalChunks === 0) return Buffer.alloc(0);
    const ordered = new Array(this.totalChunks);
    for (let i = 0; i < this.totalChunks; i++) {
      ordered[i] = this.chunks.get(i);
    }
    return Buffer.concat(ordered, this.totalSize);
  }
}

export class SlidingWindowSender {
  constructor({ totalSize, chunkSize = 24576, initialCwnd = 4, maxCwnd = 16, minCwnd = 2 }) {
    this.totalSize = totalSize;
    this.chunkSize = chunkSize;
    this.totalChunks = totalSize === 0 ? 0 : Math.ceil(totalSize / chunkSize);
    this.cwnd = Math.max(minCwnd, Math.min(maxCwnd, initialCwnd));
    this.maxCwnd = maxCwnd;
    this.minCwnd = minCwnd;
    this.acked = new Set();
    this.inFlight = new Set();
    this.cumAck = -1;
    this.peerWindow = maxCwnd;
  }

  applyResumeState({ cumChunkIndex = -1, sackBitmap = '0' } = {}) {
    const bm = typeof sackBitmap === 'bigint' ? sackBitmap : BigInt(`0x${String(sackBitmap || '0')}`);
    this.onSack({ cumChunkIndex, sackBitmap: bm, recvWindow: this.maxCwnd });
  }

  nextChunksToSend() {
    const effectiveWindow = Math.min(this.cwnd, this.peerWindow);
    const batch = [];
    for (let idx = this.cumAck + 1; idx < this.totalChunks && (this.inFlight.size + batch.length) < effectiveWindow; idx++) {
      if (this.acked.has(idx) || this.inFlight.has(idx)) continue;
      this.inFlight.add(idx);
      batch.push(idx);
    }
    return batch;
  }

  onSack({ cumChunkIndex, sackBitmap = 0n, recvWindow = this.maxCwnd }) {
    const prevCum = this.cumAck;
    for (let i = Math.max(0, this.cumAck + 1); i <= cumChunkIndex && i < this.totalChunks; i++) {
      this.acked.add(i);
      this.inFlight.delete(i);
    }
    if (cumChunkIndex > this.cumAck) this.cumAck = cumChunkIndex;

    const bm = typeof sackBitmap === 'bigint' ? sackBitmap : BigInt(sackBitmap);
    let hasGap = false;
    for (let bit = 0; bit < 64; bit++) {
      const idx = cumChunkIndex + 1 + bit;
      if (idx >= this.totalChunks) break;
      if (((bm >> BigInt(bit)) & 1n) === 1n) {
        this.acked.add(idx);
        this.inFlight.delete(idx);
        hasGap = true;
      }
    }
    this.peerWindow = Math.max(1, recvWindow);
    if (!hasGap && this.cumAck > prevCum) {
      this.cwnd = Math.min(this.maxCwnd, this.cwnd + 1);
    }
  }

  markLost(chunkIndex) {
    this.inFlight.delete(chunkIndex);
    this.cwnd = Math.max(this.minCwnd, Math.floor(this.cwnd / 2));
  }

  isComplete() {
    return this.totalChunks === 0 || this.acked.size >= this.totalChunks;
  }
}
