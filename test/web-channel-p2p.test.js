import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureWebKeypair,
  WebRemoteCrypto,
  createWebRtcDirectTransport,
  RTC_CHUNK_BYTES,
} from '../renderer/web-relay.js';

/**
 * In-memory storage mock for browser localStorage in Node tests.
 */
function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/**
 * Simulated browser RTCDataChannel between two web peers (Alice Web & Bob Web).
 */
class MockWebRTCDataChannel {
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
      throw new Error('MockWebRTCDataChannel is not open');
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
 * Simulated browser RTCPeerConnection for Web Channel P2P tests.
 */
class MockWebRTCPeerConnection {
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
    const ch = new MockWebRTCDataChannel(label, {
      ordered: options.ordered !== false,
      simulateBackpressure: this._simulateBackpressure,
    });
    this._channels.push(ch);
    return ch;
  }

  async createOffer() {
    return { type: 'offer', sdp: `v=0\r\no=${this.peerName} 1 1 IN IP4 127.0.0.1\r\ns=via-web-offer\r\n` };
  }

  async createAnswer() {
    return { type: 'answer', sdp: `v=0\r\no=${this.peerName} 2 1 IN IP4 127.0.0.1\r\ns=via-web-answer\r\n` };
  }

  async setLocalDescription(desc) {
    this.localDescription = { type: desc.type, sdp: desc.sdp };
    if (!this._dropIce) {
      queueMicrotask(() => {
        if (this.closed) return;
        if (typeof this.onicecandidate === 'function') {
          this.onicecandidate({
            candidate: {
              candidate: `candidate:1 1 udp 2122260223 192.0.2.10 51000 typ host (${this.peerName})`,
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

function createMockWebNetwork({ dropIce = false, simulateBackpressure = false } = {}) {
  const pcs = new Map();
  let linked = false;

  const network = {
    pcs,
    register(peerName, pc) {
      pcs.set(peerName, pc);
    },
    factory(peerName) {
      return (cfg) => new MockWebRTCPeerConnection(cfg, {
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
      const answerCh = new MockWebRTCDataChannel(offerCh.label, {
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

test('Web Channel P2P: Alice Web & Bob Web exchange E2EE signaling (rtc.offer/answer/ice), chat with 0 relay data packets, and transfer >5 MiB file peer-to-peer', async () => {
  // 1. Generate sovereign Ed25519 WebCrypto keypairs for Alice Web and Bob Web
  const aliceIdentity = await ensureWebKeypair(createMemoryStorage());
  const bobIdentity = await ensureWebKeypair(createMemoryStorage());

  const alicePeerEntry = { id: aliceIdentity.id, publicKey: aliceIdentity.publicKeyPem };
  const bobPeerEntry = { id: bobIdentity.id, publicKey: bobIdentity.publicKeyPem };

  // 2. Establish E2EE session via WebRemoteCrypto (ECDH P-256 + Ed25519 signature + AES-256-GCM)
  const aliceCrypto = new WebRemoteCrypto(aliceIdentity);
  const bobCrypto = new WebRemoteCrypto(bobIdentity);

  const aliceHello = await aliceCrypto.hello(bobPeerEntry);
  const bobHello = await bobCrypto.hello(alicePeerEntry);

  await bobCrypto.accept(alicePeerEntry, aliceHello);
  await aliceCrypto.accept(bobPeerEntry, bobHello);

  assert.equal(aliceCrypto.has(bobIdentity.id), true);
  assert.equal(bobCrypto.has(aliceIdentity.id), true);

  // 3. Wire createWebRtcDirectTransport for Alice Web & Bob Web over the simulated E2EE relay
  const network = createMockWebNetwork({ simulateBackpressure: true });
  const relayFrames = [];
  const aliceRoutes = [];
  const bobRoutes = [];
  const aliceReceivedMessages = [];
  const bobReceivedMessages = [];
  const bobFileChunks = [];

  let resolveFileReceived;
  const fileReceivedPromise = new Promise((resolve) => {
    resolveFileReceived = resolve;
  });

  let aliceTransport;
  let bobTransport;

  aliceTransport = createWebRtcDirectTransport({
    createPeerConnection: network.factory('alice-web'),
    onRouteChange: (peerId, route, detail) => aliceRoutes.push({ peerId, route, detail }),
    onDirectMessage: (peerId, payload) => aliceReceivedMessages.push({ peerId, payload }),
    sendRelayFrame: async (peerId, signal) => {
      assert.equal(peerId, bobIdentity.id);
      // Seal signal with Alice's WebRemoteCrypto (just as WebRelayClient does)
      const sealed = await aliceCrypto.seal(bobPeerEntry, signal);
      relayFrames.push({ from: aliceIdentity.id, to: bobIdentity.id, kind: signal.kind, sealed });
      // Bob unseals E2EE frame and forwards to his WebRTC transport
      const opened = await bobCrypto.open(alicePeerEntry, sealed);
      await bobTransport.handleSignal(aliceIdentity.id, opened);
    },
  });

  bobTransport = createWebRtcDirectTransport({
    createPeerConnection: network.factory('bob-web'),
    onRouteChange: (peerId, route, detail) => bobRoutes.push({ peerId, route, detail }),
    onDirectMessage: (peerId, payload) => bobReceivedMessages.push({ peerId, payload }),
    onDirectFileChunk: (peerId, chunkInfo) => bobFileChunks.push({ peerId, index: chunkInfo.index, bytesReceived: chunkInfo.bytesReceived }),
    onDirectFile: (peerId, fileInfo) => resolveFileReceived({ peerId, ...fileInfo }),
    sendRelayFrame: async (peerId, signal) => {
      assert.equal(peerId, aliceIdentity.id);
      const sealed = await bobCrypto.seal(alicePeerEntry, signal);
      relayFrames.push({ from: bobIdentity.id, to: aliceIdentity.id, kind: signal.kind, sealed });
      const opened = await aliceCrypto.open(bobPeerEntry, sealed);
      await aliceTransport.handleSignal(bobIdentity.id, opened);
    },
  });

  // 4. Connect Alice Web -> Bob Web and verify rtc.offer, rtc.answer, and rtc.ice exchange
  const connectResult = await aliceTransport.connect(bobIdentity.id);
  assert.equal(connectResult.connected, true);
  assert.equal(connectResult.route, 'webrtc_direct');
  assert.equal(aliceTransport.isOpen(bobIdentity.id), true);
  assert.equal(bobTransport.isOpen(aliceIdentity.id), true);
  assert.equal(aliceTransport.getRoute(bobIdentity.id), 'webrtc_direct');
  assert.equal(bobTransport.getRoute(aliceIdentity.id), 'webrtc_direct');

  // Allow ICE candidate microtasks to complete
  await new Promise((r) => setTimeout(r, 15));

  const signalingKinds = relayFrames.map((f) => f.kind);
  assert.ok(signalingKinds.includes('rtc.offer'), 'Should exchange rtc.offer over encrypted relay');
  assert.ok(signalingKinds.includes('rtc.answer'), 'Should exchange rtc.answer over encrypted relay');
  assert.ok(signalingKinds.includes('rtc.ice'), 'Should exchange rtc.ice over encrypted relay');

  assert.ok(aliceRoutes.some((r) => r.peerId === bobIdentity.id && r.route === 'webrtc_direct'));
  assert.ok(bobRoutes.some((r) => r.peerId === aliceIdentity.id && r.route === 'webrtc_direct'));

  const relayCountAfterHandshake = relayFrames.length;

  // 5. Send bidirectional direct chat messages (sendChat) with 0 relay data packets
  const aliceChatMsg = { id: 'msg-alice-1', text: 'Hola Bob desde via-p2p.pages.dev directo por WebRTC!' };
  const bobChatMsg = { id: 'msg-bob-1', text: 'Recibido Alice! 0 bytes de chat pasaron por Cloudflare.' };

  const chatRes1 = await aliceTransport.sendChat(bobIdentity.id, aliceChatMsg);
  const chatRes2 = await bobTransport.sendChat(aliceIdentity.id, bobChatMsg);

  assert.deepEqual(chatRes1, { ok: true, route: 'webrtc_direct', fallback: false });
  assert.deepEqual(chatRes2, { ok: true, route: 'webrtc_direct', fallback: false });

  await new Promise((r) => setTimeout(r, 15));

  assert.equal(relayFrames.length, relayCountAfterHandshake, 'Zero relay packets must be sent for direct P2P chat');
  assert.deepEqual(bobReceivedMessages, [{ peerId: aliceIdentity.id, payload: aliceChatMsg }]);
  assert.deepEqual(aliceReceivedMessages, [{ peerId: bobIdentity.id, payload: bobChatMsg }]);

  // 6. Transfer a >5 MiB file (5.25 MiB) directly browser-to-browser via sendFile
  const fileSize = Math.floor(5.25 * 1024 * 1024); // 5,505,024 bytes (> 5 MiB)
  const fileBuffer = new Uint8Array(fileSize);
  for (let i = 0; i < fileSize; i += 1) {
    fileBuffer[i] = (i * 29 + (i >> 9) * 13 + 11) & 0xff;
  }

  const progressUpdates = [];
  const fileSendResult = await aliceTransport.sendFile(
    bobIdentity.id,
    {
      id: 'web-p2p-5mb-archive',
      name: 'dataset-soberano-5.25mb.bin',
      size: fileSize,
      mime: 'application/octet-stream',
      buffer: fileBuffer,
    },
    {
      onProgress: (p) => progressUpdates.push(p),
    },
  );

  const expectedChunks = Math.ceil(fileSize / RTC_CHUNK_BYTES);
  assert.equal(fileSendResult.ok, true);
  assert.equal(fileSendResult.route, 'webrtc_direct');
  assert.equal(fileSendResult.fallback, false);
  assert.equal(fileSendResult.bytesSent, fileSize);
  assert.equal(fileSendResult.totalChunks, expectedChunks);
  assert.equal(progressUpdates.length, expectedChunks);
  assert.equal(progressUpdates[progressUpdates.length - 1].ratio, 1);

  const receivedFile = await fileReceivedPromise;
  assert.equal(receivedFile.peerId, aliceIdentity.id);
  assert.equal(receivedFile.id, 'web-p2p-5mb-archive');
  assert.equal(receivedFile.name, 'dataset-soberano-5.25mb.bin');
  assert.equal(receivedFile.mime, 'application/octet-stream');
  assert.equal(receivedFile.bytesReceived, fileSize);
  assert.equal(bobFileChunks.length, expectedChunks);
  assert.equal(Buffer.compare(Buffer.from(receivedFile.buffer), Buffer.from(fileBuffer)), 0);

  // Verify zero relay data frames were emitted during the >5 MiB transfer
  assert.equal(relayFrames.length, relayCountAfterHandshake, 'Zero relay frames must be used during >5 MiB WebRTC P2P file transfer');

  aliceTransport.closeAll();
  bobTransport.closeAll();
  assert.equal(aliceTransport.getRoute(bobIdentity.id), 'blind_relay');
  assert.equal(bobTransport.getRoute(aliceIdentity.id), 'blind_relay');
});
