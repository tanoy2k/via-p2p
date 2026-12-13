import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ICE_SERVERS,
  RTC_CONNECT_TIMEOUT_MS,
  RTC_CHUNK_BYTES,
  WebRtcPeerManager,
} from '../renderer/webrtc-p2p.js';

/**
 * In-memory mock RTCDataChannel pair with optional backpressure simulation.
 */
class MockRTCDataChannel {
  constructor(label, { ordered = true, simulateBackpressure = false } = {}) {
    this.label = label;
    this.ordered = ordered;
    this.readyState = 'connecting';
    this.binaryType = 'arraybuffer';
    this.bufferedAmount = 0;
    this.bufferedAmountLowThreshold = 0;
    this.onopen = null;
    this.onclose = null;
    this.onerror = null;
    this.onmessage = null;
    this.onbufferedamountlow = null;
    this._remote = null;
    this._simulateBackpressure = simulateBackpressure;
    this._drainScheduled = false;
  }

  _open() {
    if (this.readyState === 'open' || this.readyState === 'closed') return;
    this.readyState = 'open';
    if (typeof this.onopen === 'function') {
      this.onopen();
    }
  }

  send(data) {
    if (this.readyState !== 'open') {
      throw new Error('MockRTCDataChannel is not open');
    }
    const payload = typeof data === 'string'
      ? data
      : new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)).buffer;

    const byteLen = typeof data === 'string' ? data.length : data.byteLength;
    if (this._simulateBackpressure) {
      this.bufferedAmount += byteLen;
      if (!this._drainScheduled) {
        this._drainScheduled = true;
        setTimeout(() => {
          this._drainScheduled = false;
          this.bufferedAmount = 0;
          if (typeof this.onbufferedamountlow === 'function') {
            this.onbufferedamountlow();
          }
        }, 2);
      }
    }

    const remote = this._remote;
    if (remote && remote.readyState === 'open') {
      queueMicrotask(() => {
        if (remote.readyState === 'open' && typeof remote.onmessage === 'function') {
          remote.onmessage({ data: payload });
        }
      });
    }
  }

  close() {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    const remote = this._remote;
    this._remote = null;
    if (typeof this.onclose === 'function') {
      this.onclose();
    }
    if (remote && remote.readyState !== 'closed') {
      remote._remote = null;
      remote.close();
    }
  }
}

/**
 * In-memory mock RTCPeerConnection that enforces real WebRTC invariants
 * (e.g., addIceCandidate throws if called before setRemoteDescription).
 */
class MockRTCPeerConnection {
  constructor(config, { peerName, network, dropIce = false, simulateBackpressure = false }) {
    this.config = config;
    this.peerName = peerName;
    this._network = network;
    this._dropIce = dropIce;
    this._simulateBackpressure = simulateBackpressure;

    this.localDescription = null;
    this.remoteDescription = null;
    this.connectionState = 'new';
    this.iceConnectionState = 'new';
    this.addedIceCandidates = [];
    this.closed = false;

    this.onicecandidate = null;
    this.ondatachannel = null;
    this.onconnectionstatechange = null;
    this.oniceconnectionstatechange = null;

    this._channels = [];
    network.register(peerName, this);
  }

  createDataChannel(label, options = {}) {
    const ch = new MockRTCDataChannel(label, {
      ordered: options.ordered !== false,
      simulateBackpressure: this._simulateBackpressure,
    });
    this._channels.push(ch);
    return ch;
  }

  async createOffer() {
    return { type: 'offer', sdp: `v=0\r\no=${this.peerName} 1 1 IN IP4 127.0.0.1\r\ns=via-offer\r\n` };
  }

  async createAnswer() {
    return { type: 'answer', sdp: `v=0\r\no=${this.peerName} 2 1 IN IP4 127.0.0.1\r\ns=via-answer\r\n` };
  }

  async setLocalDescription(desc) {
    this.localDescription = { type: desc.type, sdp: desc.sdp };
    if (!this._dropIce) {
      queueMicrotask(() => {
        if (this.closed) return;
        if (typeof this.onicecandidate === 'function') {
          this.onicecandidate({
            candidate: {
              candidate: `candidate:1 1 udp 2122260223 192.0.2.1 50000 typ host (${this.peerName})`,
              sdpMid: '0',
              sdpMLineIndex: 0,
            },
          });
        }
      });
    }
    this._network.maybeConnect();
  }

  async setRemoteDescription(desc) {
    this.remoteDescription = { type: desc.type, sdp: desc.sdp };
    this._network.maybeConnect();
  }

  async addIceCandidate(candidate) {
    if (!this.remoteDescription) {
      throw new Error('InvalidStateError: Cannot add ICE candidate before remoteDescription is set.');
    }
    this.addedIceCandidates.push(candidate);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.connectionState = 'closed';
    this.iceConnectionState = 'closed';
    for (const ch of this._channels) {
      ch.close();
    }
    this._channels = [];
  }
}

/**
 * Coordinates two MockRTCPeerConnections (offerer & answerer) so that once both
 * have local+remote descriptions, their DataChannels link and open.
 */
function createMockRtcNetwork({ dropIce = false, simulateBackpressure = false } = {}) {
  const pcs = new Map();
  let linked = false;

  const network = {
    pcs,
    register(peerName, pc) {
      pcs.set(peerName, pc);
    },
    factory(peerName) {
      return (cfg) => new MockRTCPeerConnection(cfg, {
        peerName,
        network,
        dropIce,
        simulateBackpressure,
      });
    },
    maybeConnect() {
      if (linked || dropIce) return;
      const list = Array.from(pcs.values());
      if (list.length < 2) return;
      const [a, b] = list;
      if (a.closed || b.closed) return;
      if (!a.localDescription || !a.remoteDescription || !b.localDescription || !b.remoteDescription) {
        return;
      }

      const offerer = a._channels.length > 0 ? a : b;
      const answerer = offerer === a ? b : a;
      const offerCh = offerer._channels[0];
      if (!offerCh) return;

      linked = true;
      const answerCh = new MockRTCDataChannel(offerCh.label, {
        ordered: offerCh.ordered,
        simulateBackpressure,
      });
      answerer._channels.push(answerCh);

      offerCh._remote = answerCh;
      answerCh._remote = offerCh;

      offerer.connectionState = 'connected';
      offerer.iceConnectionState = 'connected';
      answerer.connectionState = 'connected';
      answerer.iceConnectionState = 'connected';

      queueMicrotask(() => {
        if (offerer.closed || answerer.closed) return;
        if (typeof answerer.ondatachannel === 'function') {
          answerer.ondatachannel({ channel: answerCh });
        }
        offerCh._open();
        answerCh._open();
      });
    },
  };

  return network;
}

test('exports expected constants', () => {
  assert.ok(Array.isArray(DEFAULT_ICE_SERVERS) && DEFAULT_ICE_SERVERS.length >= 1);
  assert.equal(RTC_CONNECT_TIMEOUT_MS, 5000);
  assert.equal(RTC_CHUNK_BYTES, 64 * 1024);
});

test('1. Full offer -> answer -> ICE handshake opens direct DataChannel', async () => {
  const network = createMockRtcNetwork();
  const signals = [];
  const aliceStates = [];
  const bobStates = [];

  let alice;
  let bob;

  alice = new WebRtcPeerManager({
    createPeerConnection: network.factory('alice'),
    onStateChange: (peerId, state) => aliceStates.push({ peerId, state }),
    sendSignal: async (peerId, signal) => {
      signals.push({ from: 'alice', to: peerId, signal });
      await bob.handleSignal('alice', signal);
    },
  });

  bob = new WebRtcPeerManager({
    createPeerConnection: network.factory('bob'),
    onStateChange: (peerId, state) => bobStates.push({ peerId, state }),
    sendSignal: async (peerId, signal) => {
      signals.push({ from: 'bob', to: peerId, signal });
      await alice.handleSignal('bob', signal);
    },
  });

  const result = await alice.connect('bob');
  assert.equal(result.connected, true);
  assert.match(result.sid, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(alice.isOpen('bob'), true);
  assert.equal(bob.isOpen('alice'), true);

  // Verify signaling contract kinds
  const kinds = signals.map((s) => s.signal.kind);
  assert.ok(kinds.includes('rtc.offer'));
  assert.ok(kinds.includes('rtc.answer'));
  assert.ok(kinds.includes('rtc.ice'));

  // Re-calling connect() while already open reuses channel without new signaling
  const countBefore = signals.length;
  const reused = await alice.connect('bob');
  assert.equal(reused.connected, true);
  assert.equal(reused.reused, true);
  assert.equal(signals.length, countBefore);

  assert.ok(aliceStates.some((s) => s.state === 'open'));
  assert.ok(bobStates.some((s) => s.state === 'open'));

  alice.closeAll();
  bob.closeAll();
  assert.equal(alice.isOpen('bob'), false);
  assert.equal(bob.isOpen('alice'), false);
});

test('2. Direct JSON chat delivery uses 0 signaling messages after handshake', async () => {
  const network = createMockRtcNetwork();
  let signalCount = 0;
  const receivedByBob = [];
  const receivedByAlice = [];

  let alice;
  let bob;

  alice = new WebRtcPeerManager({
    createPeerConnection: network.factory('alice'),
    onMessage: (peerId, payload) => receivedByAlice.push({ peerId, payload }),
    sendSignal: async (_peerId, signal) => {
      signalCount += 1;
      await bob.handleSignal('alice', signal);
    },
  });

  bob = new WebRtcPeerManager({
    createPeerConnection: network.factory('bob'),
    onMessage: (peerId, payload) => receivedByBob.push({ peerId, payload }),
    sendSignal: async (_peerId, signal) => {
      signalCount += 1;
      await alice.handleSignal('bob', signal);
    },
  });

  const res = await alice.connect('bob');
  assert.equal(res.connected, true);

  // Allow any trailing ICE candidate microtasks to settle
  await new Promise((r) => setTimeout(r, 10));
  const signalsAfterHandshake = signalCount;
  assert.ok(signalsAfterHandshake >= 2, 'Expected handshake signals');

  const msg1 = { id: 'm1', kind: 'chat', text: 'Hola directo por WebRTC P2P!' };
  const msg2 = { id: 'm2', kind: 'chat', text: '0 bytes por Cloudflare!' };

  alice.sendJson('bob', msg1);
  bob.sendJson('alice', msg2);

  await new Promise((r) => setTimeout(r, 10));

  assert.equal(signalCount, signalsAfterHandshake, 'Data messages must not invoke sendSignal');
  assert.deepEqual(receivedByBob, [{ peerId: 'alice', payload: msg1 }]);
  assert.deepEqual(receivedByAlice, [{ peerId: 'bob', payload: msg2 }]);

  alice.closeAll();
  bob.closeAll();
});

test('3. Large file (>5 MiB) chunked streaming & exact byte-for-byte reassembly with backpressure', async () => {
  const network = createMockRtcNetwork({ simulateBackpressure: true });
  let signalCount = 0;
  let receivedChunkCount = 0;
  let completedFile = null;

  let resolveComplete;
  const completePromise = new Promise((resolve) => {
    resolveComplete = resolve;
  });

  let alice;
  let bob;

  alice = new WebRtcPeerManager({
    createPeerConnection: network.factory('alice'),
    highWaterMarkBytes: 256 * 1024,
    lowWaterMarkBytes: 64 * 1024,
    sendSignal: async (_peerId, signal) => {
      signalCount += 1;
      await bob.handleSignal('alice', signal);
    },
  });

  bob = new WebRtcPeerManager({
    createPeerConnection: network.factory('bob'),
    onFileChunk: () => {
      receivedChunkCount += 1;
    },
    onFileComplete: (peerId, fileInfo) => {
      completedFile = { peerId, ...fileInfo };
      resolveComplete(completedFile);
    },
    sendSignal: async (_peerId, signal) => {
      signalCount += 1;
      await alice.handleSignal('bob', signal);
    },
  });

  const res = await alice.connect('bob');
  assert.equal(res.connected, true);
  await new Promise((r) => setTimeout(r, 10));

  const signalsBeforeFile = signalCount;

  // Build a deterministic 5.5 MiB payload (> 5 MiB Cloudflare relay limit)
  const fileSize = Math.floor(5.5 * 1024 * 1024);
  const source = new Uint8Array(fileSize);
  for (let i = 0; i < fileSize; i += 1) {
    source[i] = (i * 31 + (i >> 8) * 17 + 7) & 0xff;
  }

  const progressEvents = [];
  const sendSummary = await alice.sendFile(
    'bob',
    {
      id: 'big_video_001',
      name: 'demo-5.5mb.bin',
      size: fileSize,
      mime: 'application/octet-stream',
      buffer: source,
    },
    {
      onProgress: (p) => progressEvents.push(p),
    },
  );

  const expectedChunks = Math.ceil(fileSize / RTC_CHUNK_BYTES);
  assert.equal(sendSummary.id, 'big_video_001');
  assert.equal(sendSummary.bytesSent, fileSize);
  assert.equal(sendSummary.totalChunks, expectedChunks);
  assert.equal(progressEvents.length, expectedChunks);
  assert.equal(progressEvents[progressEvents.length - 1].ratio, 1);

  const reassembled = await completePromise;
  assert.equal(reassembled.peerId, 'alice');
  assert.equal(reassembled.id, 'big_video_001');
  assert.equal(reassembled.name, 'demo-5.5mb.bin');
  assert.equal(reassembled.mime, 'application/octet-stream');
  assert.equal(reassembled.bytesReceived, fileSize);
  assert.equal(receivedChunkCount, expectedChunks);
  assert.equal(Buffer.compare(Buffer.from(reassembled.buffer), Buffer.from(source)), 0);

  // Zero signaling messages sent during 5.5 MiB transfer
  assert.equal(signalCount, signalsBeforeFile);

  alice.closeAll();
  bob.closeAll();
});

test('4. ICE timeout fallback cleanly closes and resolves ice_timeout without hanging', async () => {
  const network = createMockRtcNetwork({ dropIce: true });
  const states = [];

  const alice = new WebRtcPeerManager({
    createPeerConnection: network.factory('alice'),
    connectTimeoutMs: 50,
    onStateChange: (_peerId, state, detail) => states.push({ state, detail }),
    sendSignal: async () => {
      // Peer is unreachable / behind symmetric NAT and never responds.
    },
  });

  const startedAt = Date.now();
  const result = await alice.connect('unreachable-peer');
  const elapsed = Date.now() - startedAt;

  assert.equal(result.connected, false);
  assert.equal(result.reason, 'ice_timeout');
  assert.ok(elapsed >= 40 && elapsed < 1000, `Expected ~50ms timeout, got ${elapsed}ms`);
  assert.equal(alice.isOpen('unreachable-peer'), false);
  assert.equal(alice.getState('unreachable-peer'), 'closed');
  assert.equal(network.pcs.get('alice').closed, true);
  assert.ok(states.some((s) => s.state === 'closed' && s.detail?.reason === 'ice_timeout'));
});

test('5. Early ICE candidates arriving before setRemoteDescription are buffered and flushed cleanly', async () => {
  const network = createMockRtcNetwork();
  const bobReceivedIceBeforeOffer = [];

  let alice;
  let bob;

  const pendingOfferToBob = [];

  alice = new WebRtcPeerManager({
    createPeerConnection: network.factory('alice'),
    sendSignal: async (_peerId, signal) => {
      if (signal.kind === 'rtc.offer') {
        // Delay offer so early ICE arrives at Bob BEFORE offer & setRemoteDescription!
        pendingOfferToBob.push(signal);
        return;
      }
      await bob.handleSignal('alice', signal);
    },
  });

  bob = new WebRtcPeerManager({
    createPeerConnection: network.factory('bob'),
    sendSignal: async (_peerId, signal) => {
      await alice.handleSignal('bob', signal);
    },
  });

  // Start Alice's connect (offer is held back; Alice's ICE candidate is emitted immediately)
  const connectPromise = alice.connect('bob');

  // Wait for offer to be captured
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(pendingOfferToBob.length, 1);
  const heldOffer = pendingOfferToBob[0];

  // Inject an additional early ICE candidate for Bob before Bob ever sees rtc.offer
  const earlyRes1 = await bob.handleSignal('alice', {
    kind: 'rtc.ice',
    sid: heldOffer.sid,
    payload: {
      candidate: { candidate: 'candidate:early-before-offer', sdpMid: '0', sdpMLineIndex: 0 },
    },
  });
  assert.equal(earlyRes1.handled, true);
  assert.equal(earlyRes1.buffered, true);
  bobReceivedIceBeforeOffer.push(earlyRes1);

  // Inject an early ICE candidate for Alice BEFORE Alice receives rtc.answer (remoteDescription === null)
  const earlyRes2 = await alice.handleSignal('bob', {
    kind: 'rtc.ice',
    sid: heldOffer.sid,
    payload: {
      candidate: { candidate: 'candidate:early-before-answer', sdpMid: '0', sdpMLineIndex: 0 },
    },
  });
  assert.equal(earlyRes2.handled, true);
  assert.equal(earlyRes2.buffered, true);

  // Now deliver the held offer to Bob; MockRTCPeerConnection.addIceCandidate throws if
  // remoteDescription isn't set, so clean completion proves proper buffering + flushing.
  await bob.handleSignal('alice', heldOffer);

  const result = await connectPromise;
  assert.equal(result.connected, true);
  assert.equal(alice.isOpen('bob'), true);
  assert.equal(bob.isOpen('alice'), true);

  const alicePc = network.pcs.get('alice');
  const bobPc = network.pcs.get('bob');

  assert.ok(
    bobPc.addedIceCandidates.some((c) => c.candidate === 'candidate:early-before-offer'),
    'Bob must flush early ICE candidate queued before rtc.offer',
  );
  assert.ok(
    alicePc.addedIceCandidates.some((c) => c.candidate === 'candidate:early-before-answer'),
    'Alice must flush early ICE candidate queued before rtc.answer',
  );

  alice.closeAll();
  bob.closeAll();
});
