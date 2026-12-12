/**
 * Level 2 — WebRTC P2P DataChannel Engine for Vía.
 *
 * Negotiates direct peer-to-peer RTCDataChannels ('via-p2p', ordered) using
 * E2EE-sealed signaling frames (`rtc.offer`, `rtc.answer`, `rtc.ice`) over the
 * existing blind relay, then streams chat JSON and arbitrary-size (>5 MiB)
 * chunked binary files directly between peers with 0 data bytes through Cloudflare.
 *
 * Browser/Electron native (`globalThis.RTCPeerConnection`) and 100% unit-testable
 * in Node via `createPeerConnection` dependency injection.
 */

export const DEFAULT_ICE_SERVERS = Object.freeze([
  Object.freeze({ urls: 'stun:stun.cloudflare.com:3478' }),
  Object.freeze({ urls: 'stun:stun.l.google.com:19302' }),
  Object.freeze({ urls: 'stun:stun1.l.google.com:19302' }),
]);

export const RTC_CONNECT_TIMEOUT_MS = 5000;
export const RTC_CHUNK_BYTES = 64 * 1024;

const DATA_CHANNEL_LABEL = 'via-p2p';
const HIGH_WATER_MARK_BYTES = 1024 * 1024; // 1 MiB
const LOW_WATER_MARK_BYTES = 256 * 1024;   // 256 KiB
const VALID_SIGNAL_KINDS = new Set(['rtc.offer', 'rtc.answer', 'rtc.ice']);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Generates a signaling session ID matching `/^[A-Za-z0-9_-]{8,64}$/`.
 * @param {string} [prefix='rtc']
 * @returns {string}
 */
function generateSessionId(prefix = 'rtc') {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `${prefix}_${hex}`;
}

/**
 * Encodes a binary chunk frame:
 *   [2-byte uint16 BE metaLen][UTF-8 JSON meta][raw chunk bytes]
 * @param {object} meta
 * @param {Uint8Array} chunkBytes
 * @returns {Uint8Array}
 */
function encodeBinaryFrame(meta, chunkBytes) {
  const metaBytes = textEncoder.encode(JSON.stringify(meta));
  if (metaBytes.byteLength > 0xffff) {
    throw new Error('Binary frame metadata exceeds 65535 bytes.');
  }
  const frame = new Uint8Array(2 + metaBytes.byteLength + chunkBytes.byteLength);
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  view.setUint16(0, metaBytes.byteLength, false);
  frame.set(metaBytes, 2);
  frame.set(chunkBytes, 2 + metaBytes.byteLength);
  return frame;
}

/**
 * Decodes a binary chunk frame produced by `encodeBinaryFrame`.
 * @param {Uint8Array} frame
 * @returns {{ meta: object, bytes: Uint8Array }}
 */
function decodeBinaryFrame(frame) {
  if (frame.byteLength < 2) {
    throw new Error('Malformed WebRTC binary frame.');
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const metaLen = view.getUint16(0, false);
  if (2 + metaLen > frame.byteLength) {
    throw new Error('Truncated WebRTC binary frame metadata.');
  }
  const metaBytes = frame.subarray(2, 2 + metaLen);
  const meta = JSON.parse(textDecoder.decode(metaBytes));
  const bytes = frame.subarray(2 + metaLen);
  return { meta, bytes };
}

/**
 * Normalizes ArrayBuffer / TypedArray / Buffer into a Uint8Array view.
 * @param {ArrayBuffer | ArrayBufferView} data
 * @returns {Uint8Array}
 */
function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  throw new TypeError('Expected Uint8Array, ArrayBufferView, or ArrayBuffer.');
}

/**
 * Normalizes SDP payload from `rtc.offer` / `rtc.answer` into RTCSessionDescriptionInit.
 * Accepts `{ sdp: 'v=0...' }`, `{ type: 'offer', sdp: 'v=0...' }`, or `{ sdp: { type, sdp } }`.
 * @param {'offer'|'answer'} defaultType
 * @param {object} payload
 * @returns {{ type: string, sdp: string }}
 */
function normalizeSessionDescription(defaultType, payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error(`Invalid ${defaultType} signal payload.`);
  }
  if (typeof payload.sdp === 'string') {
    return { type: payload.type || defaultType, sdp: payload.sdp };
  }
  if (payload.sdp && typeof payload.sdp === 'object' && typeof payload.sdp.sdp === 'string') {
    return { type: payload.sdp.type || payload.type || defaultType, sdp: payload.sdp.sdp };
  }
  throw new Error(`Missing SDP string in ${defaultType} signal payload.`);
}

export class WebRtcPeerManager {
  /**
   * @param {object} options
   * @param {(peerId: string, signal: { kind: string, sid: string, at: number, payload: object }) => (void | Promise<void>)} options.sendSignal
   * @param {(peerId: string, payload: any) => void} [options.onMessage]
   * @param {(peerId: string, chunkInfo: object) => void} [options.onFileChunk]
   * @param {(peerId: string, fileInfo: { id: string, name: string, size: number, mime: string, bytesReceived: number, buffer: Uint8Array }) => void} [options.onFileComplete]
   * @param {(peerId: string, state: string, detail?: object) => void} [options.onStateChange]
   * @param {Array<RTCIceServer>} [options.iceServers]
   * @param {(config: RTCConfiguration) => RTCPeerConnection} [options.createPeerConnection]
   * @param {number} [options.connectTimeoutMs]
   * @param {number} [options.highWaterMarkBytes]
   * @param {number} [options.lowWaterMarkBytes]
   */
  constructor({
    sendSignal,
    onMessage = null,
    onFileChunk = null,
    onFileComplete = null,
    onStateChange = null,
    iceServers = DEFAULT_ICE_SERVERS,
    createPeerConnection = (cfg) => new globalThis.RTCPeerConnection(cfg),
    connectTimeoutMs = RTC_CONNECT_TIMEOUT_MS,
    highWaterMarkBytes = HIGH_WATER_MARK_BYTES,
    lowWaterMarkBytes = LOW_WATER_MARK_BYTES,
  } = {}) {
    if (typeof sendSignal !== 'function') {
      throw new TypeError('WebRtcPeerManager requires a sendSignal(peerId, signal) function.');
    }
    this._sendSignal = sendSignal;
    this._onMessage = onMessage;
    this._onFileChunk = onFileChunk;
    this._onFileComplete = onFileComplete;
    this._onStateChange = onStateChange;
    this._iceServers = Array.isArray(iceServers) ? iceServers : DEFAULT_ICE_SERVERS;
    this._createPeerConnection = createPeerConnection;
    this._connectTimeoutMs = Number.isFinite(connectTimeoutMs) && connectTimeoutMs > 0
      ? connectTimeoutMs
      : RTC_CONNECT_TIMEOUT_MS;
    this._highWaterMarkBytes = highWaterMarkBytes;
    this._lowWaterMarkBytes = lowWaterMarkBytes;

    /** @type {Map<string, object>} */
    this._peers = new Map();
    /** @type {Map<string, Array<{ sid: string, candidate: any }>>} */
    this._earlyIce = new Map();
  }

  /**
   * Returns true iff the direct DataChannel to `peerId` is currently open.
   * @param {string} peerId
   * @returns {boolean}
   */
  isOpen(peerId) {
    const entry = this._peers.get(peerId);
    return Boolean(entry && entry.channel && entry.channel.readyState === 'open');
  }

  /**
   * Returns current connection state for a peer (`'open' | 'connecting' | 'closed'`).
   * @param {string} peerId
   * @returns {string}
   */
  getState(peerId) {
    const entry = this._peers.get(peerId);
    if (!entry) return 'closed';
    if (entry.channel && entry.channel.readyState === 'open') return 'open';
    return entry.state || 'connecting';
  }

  /**
   * Initiates a direct WebRTC DataChannel connection to `peerId`.
   * Resolves `{ connected: true, sid }` when DataChannel opens, or
   * `{ connected: false, reason: 'ice_timeout' | ... }` on timeout/failure
   * so callers can seamlessly fall back to `blind_relay`.
   *
   * @param {string} peerId
   * @returns {Promise<{ connected: boolean, sid?: string, reused?: boolean, reason?: string, error?: Error }>}
   */
  async connect(peerId) {
    if (!peerId || typeof peerId !== 'string') {
      throw new TypeError('connect(peerId) requires a non-empty peerId string.');
    }

    const existing = this._peers.get(peerId);
    if (existing) {
      if (existing.channel && existing.channel.readyState === 'open') {
        return { connected: true, sid: existing.sid, reused: true };
      }
      if (existing.connectPromise) {
        return existing.connectPromise;
      }
      this.close(peerId, 'reconnect');
    }

    const sid = generateSessionId('rtc');
    const pc = this._createPeerConnection({ iceServers: this._iceServers });

    let resolveConnect;
    const connectPromise = new Promise((resolve) => {
      resolveConnect = resolve;
    });

    const entry = {
      peerId,
      sid,
      role: 'offerer',
      pc,
      channel: null,
      state: 'connecting',
      remoteDescriptionSet: false,
      pendingIce: [],
      incomingFiles: new Map(),
      connectTimer: null,
      connectPromise,
      resolveConnect,
      settled: false,
      drainWaiters: new Set(),
    };

    this._peers.set(peerId, entry);
    this._drainEarlyIce(peerId, entry);
    this._notifyState(peerId, 'connecting', { sid, role: 'offerer' });
    this._wirePeerConnection(peerId, entry);

    entry.connectTimer = setTimeout(() => {
      if (!entry.settled) {
        this._settleConnect(entry, { connected: false, reason: 'ice_timeout' });
        this.close(peerId, 'ice_timeout');
      }
    }, this._connectTimeoutMs);
    if (typeof entry.connectTimer.unref === 'function') {
      entry.connectTimer.unref();
    }

    try {
      const channel = pc.createDataChannel(DATA_CHANNEL_LABEL, { ordered: true });
      this._attachChannel(peerId, entry, channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const localDesc = pc.localDescription || offer;
      await this._emitSignal(peerId, 'rtc.offer', sid, {
        sdp: localDesc.sdp,
        type: localDesc.type || 'offer',
      });
    } catch (error) {
      this._settleConnect(entry, { connected: false, reason: 'offer_failed', error });
      this.close(peerId, 'offer_failed');
    }

    return connectPromise;
  }

  /**
   * Handles incoming E2EE-unwrapped signaling messages (`rtc.offer`, `rtc.answer`, `rtc.ice`).
   * @param {string} peerId
   * @param {{ kind: string, sid: string, payload: object }} signal
   * @returns {Promise<{ handled: boolean, reason?: string }>}
   */
  async handleSignal(peerId, signal) {
    if (!peerId || !signal || typeof signal !== 'object') {
      return { handled: false, reason: 'invalid_signal' };
    }
    const { kind, sid, payload } = signal;
    if (!VALID_SIGNAL_KINDS.has(kind)) {
      return { handled: false, reason: 'unknown_kind' };
    }

    if (kind === 'rtc.offer') {
      return this._handleOffer(peerId, sid, payload);
    }
    if (kind === 'rtc.answer') {
      return this._handleAnswer(peerId, sid, payload);
    }
    if (kind === 'rtc.ice') {
      return this._handleIce(peerId, sid, payload);
    }
    return { handled: false, reason: 'unhandled' };
  }

  /**
   * Sends a JSON frame directly over the open DataChannel (0 bytes via Cloudflare).
   * @param {string} peerId
   * @param {any} payload
   */
  sendJson(peerId, payload) {
    const entry = this._requireOpenEntry(peerId);
    entry.channel.send(JSON.stringify({ t: 'json', p: payload }));
  }

  /**
   * Streams an arbitrary-size file (>5 MiB supported) in 64 KiB binary chunks
   * over the direct DataChannel with backpressure awareness (`bufferedAmount`).
   *
   * @param {string} peerId
   * @param {{ id?: string, name: string, size?: number, mime?: string, buffer?: ArrayBuffer | ArrayBufferView, chunks?: Iterable<ArrayBuffer | ArrayBufferView> | AsyncIterable<ArrayBuffer | ArrayBufferView> }} file
   * @param {{ onProgress?: (progress: { id: string, sentBytes: number, totalBytes: number, chunkIndex: number, totalChunks: number, ratio: number }) => void, chunkBytes?: number }} [options]
   * @returns {Promise<{ id: string, bytesSent: number, totalChunks: number }>}
   */
  async sendFile(peerId, file, { onProgress = null, chunkBytes = RTC_CHUNK_BYTES } = {}) {
    const entry = this._requireOpenEntry(peerId);
    if (!file || typeof file !== 'object') {
      throw new TypeError('sendFile requires a file descriptor.');
    }

    const fileId = file.id || generateSessionId('file');
    const name = file.name || 'file.bin';
    const mime = file.mime || 'application/octet-stream';
    const step = Number.isFinite(chunkBytes) && chunkBytes > 0 ? Math.floor(chunkBytes) : RTC_CHUNK_BYTES;

    let totalSize = Number.isFinite(file.size) ? file.size : 0;
    let sourceBuffer = null;

    if (file.buffer !== undefined && file.buffer !== null) {
      sourceBuffer = toUint8Array(file.buffer);
      if (!totalSize) totalSize = sourceBuffer.byteLength;
    } else if (!file.chunks) {
      throw new TypeError('sendFile requires either `buffer` or `chunks`.');
    }

    const totalChunks = totalSize > 0 ? Math.ceil(totalSize / step) : 0;

    // 1. Announce file transfer start
    entry.channel.send(JSON.stringify({
      t: 'file.start',
      id: fileId,
      name,
      size: totalSize,
      mime,
      chunkSize: step,
      totalChunks,
    }));

    let bytesSent = 0;
    let chunkIndex = 0;

    const sendSingleChunk = async (slice) => {
      await this._waitForBackpressure(entry);
      if (!this.isOpen(peerId)) {
        throw new Error(`DataChannel closed while streaming file ${fileId} to ${peerId}.`);
      }
      const frame = encodeBinaryFrame(
        { t: 'file.chunk', id: fileId, index: chunkIndex, byteLength: slice.byteLength },
        slice,
      );
      entry.channel.send(frame);
      bytesSent += slice.byteLength;
      chunkIndex += 1;
      if (typeof onProgress === 'function') {
        onProgress({
          id: fileId,
          sentBytes: bytesSent,
          totalBytes: totalSize || bytesSent,
          chunkIndex,
          totalChunks: totalChunks || chunkIndex,
          ratio: totalSize > 0 ? Math.min(1, bytesSent / totalSize) : 1,
        });
      }
    };

    // 2. Stream chunks
    if (sourceBuffer !== null) {
      for (let offset = 0; offset < sourceBuffer.byteLength; offset += step) {
        const end = Math.min(offset + step, sourceBuffer.byteLength);
        await sendSingleChunk(sourceBuffer.subarray(offset, end));
      }
    } else {
      for await (const rawPart of file.chunks) {
        const part = toUint8Array(rawPart);
        for (let offset = 0; offset < part.byteLength; offset += step) {
          const end = Math.min(offset + step, part.byteLength);
          await sendSingleChunk(part.subarray(offset, end));
        }
      }
    }

    // 3. Finalize file transfer
    await this._waitForBackpressure(entry);
    if (!this.isOpen(peerId)) {
      throw new Error(`DataChannel closed before finalizing file ${fileId} to ${peerId}.`);
    }
    entry.channel.send(JSON.stringify({
      t: 'file.end',
      id: fileId,
      totalChunks: chunkIndex,
      bytesSent,
    }));

    return { id: fileId, bytesSent, totalChunks: chunkIndex };
  }

  /**
   * Cleanly closes timers, DataChannel, and RTCPeerConnection for a peer.
   * @param {string} peerId
   * @param {string} [reason='closed']
   */
  close(peerId, reason = 'closed') {
    const entry = this._peers.get(peerId);
    this._earlyIce.delete(peerId);
    if (!entry) return;

    this._peers.delete(peerId);

    if (entry.connectTimer) {
      clearTimeout(entry.connectTimer);
      entry.connectTimer = null;
    }

    this._settleConnect(entry, { connected: false, reason });

    for (const wake of entry.drainWaiters) {
      wake();
    }
    entry.drainWaiters.clear();
    entry.incomingFiles.clear();

    if (entry.channel) {
      try {
        entry.channel.onopen = null;
        entry.channel.onclose = null;
        entry.channel.onerror = null;
        entry.channel.onmessage = null;
        entry.channel.onbufferedamountlow = null;
        entry.channel.close();
      } catch {
        // Ignore close errors on already-closed channels.
      }
      entry.channel = null;
    }

    if (entry.pc) {
      try {
        entry.pc.onicecandidate = null;
        entry.pc.ondatachannel = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.oniceconnectionstatechange = null;
        entry.pc.close();
      } catch {
        // Ignore close errors on already-closed peer connections.
      }
      entry.pc = null;
    }

    const prevState = entry.state;
    entry.state = 'closed';
    if (prevState !== 'closed') {
      this._notifyState(peerId, 'closed', { sid: entry.sid, reason });
    }
  }

  /**
   * Closes all active peer connections and clears all pending buffers/timers.
   */
  closeAll() {
    for (const peerId of Array.from(this._peers.keys())) {
      this.close(peerId, 'close_all');
    }
    this._earlyIce.clear();
  }

  // ---------------------------------------------------------------------------
  // Internal signaling & connection handlers
  // ---------------------------------------------------------------------------

  async _handleOffer(peerId, sid, payload) {
    const sessionId = sid || generateSessionId('rtc');

    const existing = this._peers.get(peerId);
    if (existing && existing.sid !== sessionId) {
      this.close(peerId, 'superseded_by_offer');
    }

    const pc = this._createPeerConnection({ iceServers: this._iceServers });
    const entry = {
      peerId,
      sid: sessionId,
      role: 'answerer',
      pc,
      channel: null,
      state: 'connecting',
      remoteDescriptionSet: false,
      pendingIce: [],
      incomingFiles: new Map(),
      connectTimer: null,
      connectPromise: null,
      resolveConnect: null,
      settled: true,
      drainWaiters: new Set(),
    };

    this._peers.set(peerId, entry);
    this._drainEarlyIce(peerId, entry);
    this._notifyState(peerId, 'connecting', { sid: sessionId, role: 'answerer' });
    this._wirePeerConnection(peerId, entry);

    pc.ondatachannel = (event) => {
      const channel = event && event.channel ? event.channel : event;
      if (channel) {
        this._attachChannel(peerId, entry, channel);
      }
    };

    const remoteDesc = normalizeSessionDescription('offer', payload);
    await pc.setRemoteDescription(remoteDesc);
    entry.remoteDescriptionSet = true;
    await this._flushPendingIce(entry);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    const localDesc = pc.localDescription || answer;

    await this._emitSignal(peerId, 'rtc.answer', sessionId, {
      sdp: localDesc.sdp,
      type: localDesc.type || 'answer',
    });

    return { handled: true };
  }

  async _handleAnswer(peerId, sid, payload) {
    const entry = this._peers.get(peerId);
    if (!entry) {
      return { handled: false, reason: 'unknown_peer' };
    }
    if (sid && entry.sid && sid !== entry.sid) {
      return { handled: false, reason: 'session_mismatch' };
    }

    const remoteDesc = normalizeSessionDescription('answer', payload);
    await entry.pc.setRemoteDescription(remoteDesc);
    entry.remoteDescriptionSet = true;
    await this._flushPendingIce(entry);
    return { handled: true };
  }

  async _handleIce(peerId, sid, payload) {
    const candidate = payload && Object.prototype.hasOwnProperty.call(payload, 'candidate')
      ? payload.candidate
      : payload;
    if (!candidate) {
      return { handled: false, reason: 'empty_candidate' };
    }

    const entry = this._peers.get(peerId);
    if (!entry) {
      // Buffer ICE candidates that arrive before rtc.offer is processed.
      const list = this._earlyIce.get(peerId) || [];
      list.push({ sid: sid || null, candidate });
      this._earlyIce.set(peerId, list);
      return { handled: true, buffered: true };
    }

    if (sid && entry.sid && sid !== entry.sid) {
      return { handled: false, reason: 'session_mismatch' };
    }

    if (!entry.remoteDescriptionSet) {
      entry.pendingIce.push(candidate);
      return { handled: true, buffered: true };
    }

    await entry.pc.addIceCandidate(candidate);
    return { handled: true };
  }

  _drainEarlyIce(peerId, entry) {
    const buffered = this._earlyIce.get(peerId);
    if (!buffered || buffered.length === 0) return;
    this._earlyIce.delete(peerId);
    for (const item of buffered) {
      if (!item.sid || item.sid === entry.sid) {
        entry.pendingIce.push(item.candidate);
      }
    }
  }

  async _flushPendingIce(entry) {
    if (!entry.pc || !entry.remoteDescriptionSet || entry.pendingIce.length === 0) return;
    const queue = entry.pendingIce.splice(0, entry.pendingIce.length);
    for (const candidate of queue) {
      if (!entry.pc) break;
      await entry.pc.addIceCandidate(candidate);
    }
  }

  _wirePeerConnection(peerId, entry) {
    const { pc, sid } = entry;

    pc.onicecandidate = (event) => {
      const candidate = event && event.candidate;
      if (!candidate) return;
      const serialized = typeof candidate.toJSON === 'function' ? candidate.toJSON() : candidate;
      Promise.resolve(this._emitSignal(peerId, 'rtc.ice', sid, { candidate: serialized })).catch(() => {
        // Signaling delivery errors are surfaced via connection timeout / failure.
      });
    };

    const handleFailureState = () => {
      if (!this._peers.has(peerId) || this._peers.get(peerId) !== entry) return;
      const connState = pc.connectionState;
      const iceState = pc.iceConnectionState;
      if (connState === 'failed' || iceState === 'failed') {
        this._settleConnect(entry, { connected: false, reason: 'ice_failed' });
        this.close(peerId, 'ice_failed');
      } else if (connState === 'closed' || iceState === 'closed') {
        this._settleConnect(entry, { connected: false, reason: 'pc_closed' });
        this.close(peerId, 'pc_closed');
      }
    };

    pc.onconnectionstatechange = handleFailureState;
    pc.oniceconnectionstatechange = handleFailureState;
  }

  _attachChannel(peerId, entry, channel) {
    entry.channel = channel;

    try {
      channel.binaryType = 'arraybuffer';
    } catch {
      // Some mocks may define binaryType as read-only.
    }
    try {
      channel.bufferedAmountLowThreshold = this._lowWaterMarkBytes;
    } catch {
      // Ignore if unsupported by mock.
    }

    const markOpen = () => {
      if (this._peers.get(peerId) !== entry) return;
      if (entry.connectTimer) {
        clearTimeout(entry.connectTimer);
        entry.connectTimer = null;
      }
      entry.state = 'open';
      this._settleConnect(entry, { connected: true, sid: entry.sid });
      this._notifyState(peerId, 'open', { sid: entry.sid });
    };

    channel.onopen = markOpen;

    channel.onclose = () => {
      if (this._peers.get(peerId) === entry) {
        this.close(peerId, 'channel_closed');
      }
    };

    channel.onerror = (err) => {
      if (this._peers.get(peerId) === entry && !entry.settled) {
        this._settleConnect(entry, { connected: false, reason: 'channel_error', error: err });
        this.close(peerId, 'channel_error');
      }
    };

    channel.onbufferedamountlow = () => {
      for (const wake of entry.drainWaiters) {
        wake();
      }
      entry.drainWaiters.clear();
    };

    channel.onmessage = (event) => {
      const data = event && Object.prototype.hasOwnProperty.call(event, 'data') ? event.data : event;
      this._handleChannelData(peerId, entry, data);
    };

    // If channel was already open when attached (e.g. synchronous mock)
    if (channel.readyState === 'open') {
      markOpen();
    }
  }

  async _handleChannelData(peerId, entry, data) {
    if (typeof data === 'string') {
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.t === 'json') {
        if (typeof this._onMessage === 'function') {
          this._onMessage(peerId, msg.p);
        }
        return;
      }

      if (msg.t === 'file.start') {
        entry.incomingFiles.set(msg.id, {
          id: msg.id,
          name: msg.name || 'file.bin',
          size: Number(msg.size) || 0,
          mime: msg.mime || 'application/octet-stream',
          totalChunks: Number(msg.totalChunks) || 0,
          chunks: [],
          bytesReceived: 0,
        });
        return;
      }

      if (msg.t === 'file.end') {
        const transfer = entry.incomingFiles.get(msg.id);
        if (!transfer) return;
        entry.incomingFiles.delete(msg.id);

        const assembled = new Uint8Array(transfer.bytesReceived);
        let offset = 0;
        for (const chunk of transfer.chunks) {
          assembled.set(chunk, offset);
          offset += chunk.byteLength;
        }
        transfer.chunks.length = 0;

        if (typeof this._onFileComplete === 'function') {
          this._onFileComplete(peerId, {
            id: transfer.id,
            name: transfer.name,
            size: transfer.size || assembled.byteLength,
            mime: transfer.mime,
            bytesReceived: assembled.byteLength,
            buffer: assembled,
          });
        }
        return;
      }
      return;
    }

    // Binary frame (file.chunk)
    let rawBytes;
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      rawBytes = new Uint8Array(await data.arrayBuffer());
    } else {
      rawBytes = toUint8Array(data);
    }

    let decoded;
    try {
      decoded = decodeBinaryFrame(rawBytes);
    } catch {
      return;
    }

    const { meta, bytes } = decoded;
    if (!meta || meta.t !== 'file.chunk') return;

    const transfer = entry.incomingFiles.get(meta.id);
    if (!transfer) return;

    // Copy subarray so retaining chunks doesn't hold onto frame header memory
    const chunkCopy = new Uint8Array(bytes.byteLength);
    chunkCopy.set(bytes);
    transfer.chunks.push(chunkCopy);
    transfer.bytesReceived += chunkCopy.byteLength;

    if (typeof this._onFileChunk === 'function') {
      this._onFileChunk(peerId, {
        id: transfer.id,
        name: transfer.name,
        size: transfer.size,
        mime: transfer.mime,
        index: meta.index,
        totalChunks: transfer.totalChunks,
        bytesReceived: transfer.bytesReceived,
        chunk: chunkCopy,
      });
    }
  }

  async _waitForBackpressure(entry) {
    const channel = entry.channel;
    if (!channel) return;
    while (
      channel.readyState === 'open' &&
      typeof channel.bufferedAmount === 'number' &&
      channel.bufferedAmount >= this._highWaterMarkBytes
    ) {
      await new Promise((resolve) => {
        let done = false;
        const wake = () => {
          if (done) return;
          done = true;
          clearTimeout(poll);
          entry.drainWaiters.delete(wake);
          resolve();
        };
        entry.drainWaiters.add(wake);
        const poll = setTimeout(wake, 10);
        if (typeof poll.unref === 'function') {
          poll.unref();
        }
      });
    }
  }

  _requireOpenEntry(peerId) {
    const entry = this._peers.get(peerId);
    if (!entry || !entry.channel || entry.channel.readyState !== 'open') {
      throw new Error(`WebRTC DataChannel is not open for peer ${peerId}.`);
    }
    return entry;
  }

  _settleConnect(entry, result) {
    if (entry.settled) return;
    entry.settled = true;
    if (entry.connectTimer) {
      clearTimeout(entry.connectTimer);
      entry.connectTimer = null;
    }
    if (typeof entry.resolveConnect === 'function') {
      entry.resolveConnect(result);
    }
  }

  async _emitSignal(peerId, kind, sid, payload) {
    return this._sendSignal(peerId, {
      kind,
      sid,
      at: Date.now(),
      payload,
    });
  }

  _notifyState(peerId, state, detail) {
    if (typeof this._onStateChange === 'function') {
      this._onStateChange(peerId, state, detail);
    }
  }
}
