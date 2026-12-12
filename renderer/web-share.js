// A file sent browser to browser over a WebRTC data channel, encrypted with a key that travels only in the link's
// fragment; the relay's /v1/webrtc rooms carry the signalling.
const RTC_CHUNK_BYTES = 48 * 1024;

function toB64Url(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 8192) {
    bin += String.fromCharCode(...arr.subarray(i, i + 8192));
  }
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromB64Url(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const bin = atob(str.replaceAll('-', '+').replaceAll('_', '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function generateShareKey() {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return { raw, b64: toB64Url(raw), key };
}

export async function importShareKey(b64) {
  const raw = fromB64Url(String(b64 || '').trim());
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptShareChunk(key, partIndex, plainBuffer) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(`via-share-v1:${partIndex}`);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plainBuffer));
  const packed = new Uint8Array(12 + ct.byteLength);
  packed.set(iv, 0);
  packed.set(ct, 12);
  return packed;
}

export async function decryptShareChunk(key, partIndex, packedBuffer) {
  const packed = packedBuffer instanceof Uint8Array ? packedBuffer : new Uint8Array(packedBuffer);
  if (packed.byteLength < 28) throw new Error('Bloque cifrado inválido.');
  const iv = packed.subarray(0, 12);
  const ct = packed.subarray(12);
  const aad = new TextEncoder().encode(`via-share-v1:${partIndex}`);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, ct);
  return new Uint8Array(plain);
}

function wsUrlFromEndpoint(endpoint, roomId, role) {
  const u = new URL(endpoint);
  u.protocol = u.protocol === 'http:' ? 'ws:' : 'wss:';
  u.pathname = `/v1/webrtc/${roomId}`;
  u.search = `?role=${encodeURIComponent(role)}`;
  return u.toString();
}

export async function startWebRtcShare({ file, relayEndpoint, relayAccessKey, originUrl, senderNick = '', senderInvite = '', onStatus, onProgress }) {
  const { b64: keyB64, key } = await generateShareKey();
  const roomId = toB64Url(crypto.getRandomValues(new Uint8Array(12)));
  const shareUrl = `${originUrl}/?share=p2p:${roomId}#${keyB64}`;
  const ws = new WebSocket(wsUrlFromEndpoint(relayEndpoint, roomId, 'sender'), ['via.v1', `token.${relayAccessKey}`]);
  let pc = null;
  let closed = false;

  const cleanup = () => {
    closed = true;
    try { pc?.close(); } catch {}
    try { ws.close(); } catch {}
  };

  ws.addEventListener('open', () => {
    onStatus?.('waiting', 'Esperando a que el receptor abra el QR o enlace (mantené esta pestaña abierta)…');
  });

  ws.addEventListener('message', async event => {
    if (closed) return;
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    if (msg.type === 'peer-joined') {
      try { pc?.close(); } catch {}
      pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      const dc = pc.createDataChannel('via-file', { ordered: true });
      dc.binaryType = 'arraybuffer';
      dc.bufferedAmountLowThreshold = 256 * 1024;

      pc.onicecandidate = e => {
        if (e.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ice', candidate: e.candidate }));
        }
      };

      dc.onopen = async () => {
        try {
          onStatus?.('transferring', `Conectado P2P. Enviando ${file.name}…`);
          const totalChunks = Math.max(1, Math.ceil(file.size / RTC_CHUNK_BYTES));
          dc.send(JSON.stringify({ type: 'meta', name: file.name, size: file.size, mime: file.type || 'application/octet-stream', totalChunks, senderNick, senderInvite }));
          let sentBytes = 0;
          for (let i = 0; i < totalChunks; i++) {
            if (closed || dc.readyState !== 'open') return;
            const slice = file.slice(i * RTC_CHUNK_BYTES, Math.min(file.size, (i + 1) * RTC_CHUNK_BYTES));
            const buf = await slice.arrayBuffer();
            const packed = await encryptShareChunk(key, i, buf);
            if (dc.bufferedAmount > 1024 * 1024) {
              await new Promise(resolve => {
                const onLow = () => { dc.removeEventListener('bufferedamountlow', onLow); resolve(); };
                dc.addEventListener('bufferedamountlow', onLow);
              });
            }
            dc.send(packed);
            sentBytes += buf.byteLength;
            onProgress?.(sentBytes, file.size);
          }
          dc.send(JSON.stringify({ type: 'eof' }));
          onStatus?.('completed', 'Transferencia P2P completada. Ya podés cerrar esta ventana.');
        } catch (err) {
          onStatus?.('error', err?.message || 'Error en envío P2P.');
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      ws.send(JSON.stringify({ type: 'offer', sdp: pc.localDescription }));
    } else if (msg.type === 'answer' && pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
    } else if (msg.type === 'ice' && msg.candidate && pc) {
      try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
    }
  });

  ws.addEventListener('error', () => {
    if (!closed) onStatus?.('error', 'No se pudo conectar al señalizador P2P.');
  });

  return { url: shareUrl, roomId, keyB64, stop: cleanup };
}

export async function receiveWebRtcShare({ roomId, keyB64, relayEndpoint, relayAccessKey, onMeta, onProgress }) {
  const key = await importShareKey(keyB64);
  const ws = new WebSocket(wsUrlFromEndpoint(relayEndpoint, roomId, 'receiver'), ['via.v1', `token.${relayAccessKey}`]);
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });

  return new Promise((resolve, reject) => {
    let meta = null;
    const chunks = [];
    let partIndex = 0;
    let receivedBytes = 0;
    let done = false;

    const fail = err => {
      if (done) return;
      done = true;
      try { pc.close(); } catch {}
      try { ws.close(); } catch {}
      reject(err instanceof Error ? err : new Error(String(err || 'Error P2P')));
    };

    pc.onicecandidate = e => {
      if (e.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ice', candidate: e.candidate }));
      }
    };

    pc.ondatachannel = event => {
      const dc = event.channel;
      dc.binaryType = 'arraybuffer';
      dc.onmessage = async msgEv => {
        try {
          if (typeof msgEv.data === 'string') {
            const ctrl = JSON.parse(msgEv.data);
            if (ctrl.type === 'meta') {
              meta = ctrl;
              onMeta?.(meta);
            } else if (ctrl.type === 'eof') {
              done = true;
              const blob = new Blob(chunks, { type: meta?.mime || 'application/octet-stream' });
              try { pc.close(); } catch {}
              try { ws.close(); } catch {}
              resolve({
                blob,
                name: meta?.name || 'archivo',
                mime: meta?.mime || 'application/octet-stream',
                size: meta?.size || blob.size,
                senderNick: meta?.senderNick || '',
                senderInvite: meta?.senderInvite || '',
                mode: 'p2p',
              });
            }
            return;
          }
          const plain = await decryptShareChunk(key, partIndex, msgEv.data);
          partIndex++;
          chunks.push(plain);
          receivedBytes += plain.byteLength;
          onProgress?.(receivedBytes, meta?.size || receivedBytes);
        } catch (err) {
          fail(err);
        }
      };
    };

    ws.addEventListener('message', async event => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(JSON.stringify({ type: 'answer', sdp: pc.localDescription }));
        } else if (msg.type === 'ice' && msg.candidate) {
          try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
        }
      } catch (err) {
        fail(err);
      }
    });

    ws.addEventListener('error', () => fail('No se pudo conectar al canal P2P. Verificá que el emisor siga conectado.'));
    setTimeout(() => {
      if (!done && !meta) fail('El emisor no respondió. Asegurate de que mantenga la pestaña abierta.');
    }, 45000);
  });
}
