import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ensureWebKeypair,
  rawPubKeyB64UrlFromKeypair,
  publicKeyPemFromParam,
  parseMagicInviteInput,
  addressFromPem,
  WebRemoteCrypto,
  WebRelayClient,
} from '../renderer/web-relay.js';
import { RemoteCrypto, addressOf } from '../core/remote-crypto.js';
import { createIdentity } from '../core/identity.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
  };
}

function installFakeRelayNetwork() {
  const mailboxes = new Map();
  const sockets = new Set();

  class FakeRelaySocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      const m = /\/v1\/connect\/([a-f0-9]{64})$/.exec(url);
      this.address = m ? m[1] : '';
      this.readyState = 1;
      this.authorized = false;
      this.allowed = [];
      this.allowAnonymous = true;
      this.nonce = crypto.randomUUID();
      sockets.add(this);

      queueMicrotask(() => {
        if (this.readyState !== 1) return;
        this.emitMessage({ type: 'challenge', nonce: this.nonce });
      });
    }

    emitMessage(objOrText) {
      if (this.readyState !== 1) return;
      const ev = new Event('message');
      ev.data = typeof objOrText === 'string' ? objOrText : JSON.stringify(objOrText);
      this.dispatchEvent(ev);
    }

    send(raw) {
      if (this.readyState !== 1) throw new Error('closed');
      if (raw === 'ping') {
        queueMicrotask(() => this.emitMessage('pong'));
        return;
      }
      const data = JSON.parse(raw);
      if (!this.authorized) {
        if (data.type !== 'auth') { this.close(); return; }
        this.authorized = true;
        this.allowed = data.allowed || [];
        this.allowAnonymous = data.allowAnonymous !== false;
        let box = mailboxes.get(this.address);
        if (!box) {
          box = { sockets: new Set(), queue: [] };
          mailboxes.set(this.address, box);
        }
        box.sockets.add(this);
        queueMicrotask(() => {
          this.emitMessage({ type: 'ready' });
          const pending = box.queue.splice(0);
          for (const frame of pending) {
            if (this.allowed.includes(frame.from) || this.allowAnonymous) {
              this.emitMessage(frame);
            }
          }
        });
        return;
      }

      if (data.type !== 'relay' || (!this.allowed.includes(data.to) && !this.allowAnonymous)) {
        this.close();
        return;
      }

      const frame = { type: 'relay', from: this.address, payload: data.payload };
      let dest = mailboxes.get(data.to);
      if (!dest) {
        dest = { sockets: new Set(), queue: [] };
        mailboxes.set(data.to, dest);
      }
      let delivered = false;
      for (const targetWs of dest.sockets) {
        if (targetWs.authorized && (targetWs.allowed.includes(frame.from) || targetWs.allowAnonymous)) {
          queueMicrotask(() => targetWs.emitMessage(frame));
          delivered = true;
        }
      }
      if (!delivered) dest.queue.push(frame);
    }

    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      sockets.delete(this);
      mailboxes.get(this.address)?.sockets.delete(this);
      queueMicrotask(() => this.dispatchEvent(new Event('close')));
    }
  }

  return {
    FakeRelaySocket,
    closeAll: () => {
      for (const s of [...sockets]) s.close();
    },
  };
}

test('Magic Invite QR: Web<->Web one-sided QR delivers E2EE chat without tearing down socket on onUnknownPeer', async t => {
  const prevWs = globalThis.WebSocket;
  const network = installFakeRelayNetwork();
  globalThis.WebSocket = network.FakeRelaySocket;
  t.after(() => {
    network.closeAll();
    globalThis.WebSocket = prevWs;
  });

  const aliceKp = await ensureWebKeypair(createMemoryStorage());
  const bobKp = await ensureWebKeypair(createMemoryStorage());
  const alicePkParam = rawPubKeyB64UrlFromKeypair(aliceKp);
  const magicUrl = `https://via-p2p.pages.dev/#invite=%40alice&pk=${alicePkParam}&n=Alice`;

  // Bob scans/opens Magic Invite QR -> only knows Alice's publicKey & derives id = addressFromPem(pk)
  const parsed = parseMagicInviteInput(magicUrl);
  assert.ok(parsed?.pk);
  const alicePem = publicKeyPemFromParam(parsed.pk);
  const aliceAddr = await addressFromPem(alicePem);

  const alicePeers = []; // Alice initially has ZERO peers!
  const bobPeers = [{ id: aliceAddr, name: 'Alice', publicKey: alicePem }];

  const aliceInbox = [];
  const bobInbox = [];

  let aliceClient;
  let bobClient;

  aliceClient = new WebRelayClient({
    identity: { ...aliceKp, name: 'Alice', alias: 'alice@Mac' },
    endpoint: 'https://relay.example.invalid',
    accessKey: 'a'.repeat(43),
    getPeers: () => alicePeers,
    getAllowAnonymous: () => true,
    onUnknownPeer: async info => {
      const peer = {
        id: info.id,
        name: info.name,
        chatAlias: info.alias,
        platform: info.platform,
        publicKey: info.publicKey,
      };
      alicePeers.push(peer);
      await aliceClient.syncPeers();
      return peer;
    },
    onMessage: async (peer, body) => {
      aliceInbox.push({ peer, body });
      return { ok: true, id: body.id, alias: 'alice@Mac', readAt: Date.now() };
    },
  });

  bobClient = new WebRelayClient({
    identity: { ...bobKp, name: 'Bob', alias: 'bob@Android' },
    endpoint: 'https://relay.example.invalid',
    accessKey: 'a'.repeat(43),
    getPeers: () => bobPeers,
    getAllowAnonymous: () => true,
    onMessage: async (peer, body) => {
      bobInbox.push({ peer, body });
      return { ok: true, id: body.id, alias: 'bob@Android', readAt: Date.now() };
    },
  });
  t.after(() => {
    aliceClient.close();
    bobClient.close();
  });

  const receipt = await bobClient.request(bobPeers[0], 'chat.message', {
    id: 'msg-qr-1',
    text: 'Hola Alice desde QR',
    kind: 'chat',
    alias: 'bob@Android',
    at: Date.now(),
  });
  assert.equal(receipt.ok, true);
  assert.equal(aliceInbox.length, 1);
  assert.equal(aliceInbox[0].body.text, 'Hola Alice desde QR');
  assert.equal(alicePeers.length, 1);

  // Reply from Alice back to Bob over the same live socket
  const replyReceipt = await aliceClient.request(alicePeers[0], 'chat.message', {
    id: 'msg-qr-2',
    text: 'Hola Bob, llegó perfecto!',
    kind: 'chat',
    alias: 'alice@Mac',
    at: Date.now(),
  });
  assert.equal(replyReceipt.ok, true);
  assert.equal(bobInbox.length, 1);
  assert.equal(bobInbox[0].body.text, 'Hola Bob, llegó perfecto!');
});

test('Desktop RemoteCrypto <-> WebRemoteCrypto cross-client QR E2EE handshake & crossed hello converge cleanly', async () => {
  const desktopId = await createIdentity('Desktop Mac');
  const webId = await ensureWebKeypair(createMemoryStorage());

  const desktopAddr = addressOf(desktopId.public.publicKey);
  const webAddr = await addressFromPem(webId.publicKeyPem);

  // Case A: QR-derived peers (peer.id === sha256(spki), while each identity has its own UUID)
  const webViewOfDesktop = { id: desktopAddr, publicKey: desktopId.public.publicKey };
  const desktopViewOfWeb = { id: webAddr, publicKey: webId.publicKeyPem };

  const dCrypto = new RemoteCrypto(desktopId);
  const wCrypto = new WebRemoteCrypto(webId);

  const wHello1 = await wCrypto.hello(webViewOfDesktop);
  assert.equal(wHello1.from, webAddr);
  assert.equal(wHello1.to, desktopAddr);

  const dChanged = dCrypto.accept(desktopViewOfWeb, wHello1);
  assert.equal(dChanged, true);

  const dHello1 = dCrypto.hello(desktopViewOfWeb);
  assert.equal(dHello1.from, desktopAddr);
  assert.equal(dHello1.to, webAddr);

  const wChanged = await wCrypto.accept(webViewOfDesktop, dHello1);
  assert.equal(wChanged, true);

  const sealedFromWeb = await wCrypto.seal(webViewOfDesktop, { kind: 'request', id: crypto.randomUUID(), op: 'chat.message', body: { text: 'De Web a Mac' } });
  const openedByDesktop = dCrypto.open(desktopViewOfWeb, sealedFromWeb);
  assert.equal(openedByDesktop.body.text, 'De Web a Mac');

  const sealedFromDesktop = dCrypto.seal(desktopViewOfWeb, { kind: 'response', id: openedByDesktop.id, body: { ok: true } });
  const openedByWeb = await wCrypto.open(webViewOfDesktop, sealedFromDesktop);
  assert.equal(openedByWeb.body.ok, true);

  // Case B: Simultaneous crossed hello where one side used UUID and the other used address
  const dCrypto2 = new RemoteCrypto(desktopId);
  const wCrypto2 = new WebRemoteCrypto(webId);
  const dPeerUuid = { id: webId.id, publicKey: webId.publicKeyPem };
  const wPeerAddr = { id: desktopAddr, publicKey: desktopId.public.publicKey };

  // Both initiate before receiving each other
  const dInit = dCrypto2.hello(dPeerUuid); // (desktopId.id -> webId.id)
  const wInit = await wCrypto2.hello(wPeerAddr); // (webAddr -> desktopAddr)

  // Both accept initial hellos & emit replies
  assert.equal(dCrypto2.accept(dPeerUuid, wInit), true);
  assert.equal(await wCrypto2.accept(wPeerAddr, dInit), true);
  const dReply = dCrypto2.hello(dPeerUuid);
  const wReply = await wCrypto2.hello(wPeerAddr);

  // Deliver crossed replies -> exactly one side upgrades to match the canonical smaller pair
  dCrypto2.accept(dPeerUuid, wReply);
  await wCrypto2.accept(wPeerAddr, dReply);

  const s1 = await wCrypto2.seal(wPeerAddr, { ping: 'converged' });
  const o1 = dCrypto2.open(dPeerUuid, s1);
  assert.equal(o1.ping, 'converged');

  const s2 = dCrypto2.seal(dPeerUuid, { pong: 'symmetric' });
  const o2 = await wCrypto2.open(wPeerAddr, s2);
  assert.equal(o2.pong, 'symmetric');
});

test('Nearby goes straight to the relay, which reads only Cloudflare\'s view of the caller', async () => {
  const [pagesSrc, workerSrc] = await Promise.all([
    fs.readFile(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../infra/relay/worker.js', import.meta.url), 'utf8'),
  ]);

  // The Pages proxy would make every browser look like the same network and place: it forwards no nearby or geo.
  assert.doesNotMatch(pagesSrc, /x-via-client-geo|\/api\/nearby|\/api\/geo-catalog/);
  assert.match(workerSrc, /handleNearby\(/);
  assert.match(workerSrc, /cf: request\.cf/);
  assert.doesNotMatch(workerSrc, /x-via-client-geo|normalizeZoneKey|geo-catalog/);
});
