import crypto from 'node:crypto';
import dgram from 'node:dgram';
import { addressOf } from './remote-crypto.js';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const STUN_MAGIC_COOKIE = 0x2112a442;
const DEFAULT_STUN_SERVERS = [
  { host: 'stun.cloudflare.com', port: 3478 },
  { host: 'stun.l.google.com', port: 19302 },
];

export function normalizeNick(raw, fallback = 'usuario') {
  const cleaned = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);
  if (cleaned.length >= 2) return cleaned;
  const fb = String(fallback || 'usuario')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);
  return fb.length >= 2 ? fb : 'usuario';
}

export function publicKeyToRawBase64Url(publicKeyPem) {
  const der = crypto.createPublicKey(publicKeyPem).export({ type: 'spki', format: 'der' });
  if (der.length !== 44 || !der.subarray(0, 12).equals(ED25519_SPKI_PREFIX)) {
    throw Object.assign(new Error('La clave pública debe ser Ed25519.'), { status: 400 });
  }
  return der.subarray(12).toString('base64url');
}

export function rawBase64UrlToPublicKeyPem(rawB64) {
  if (typeof rawB64 !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(rawB64)) {
    throw Object.assign(new Error('Identificador de clave pública via:// inválido.'), { status: 400 });
  }
  const raw = Buffer.from(rawB64, 'base64url');
  if (raw.length !== 32) {
    throw Object.assign(new Error('Longitud de clave pública via:// inválida.'), { status: 400 });
  }
  const der = Buffer.concat([ED25519_SPKI_PREFIX, raw]);
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' }).export({ type: 'spki', format: 'pem' });
}

export function formatViaUri({ nick, publicKey, id = '', host = '', port = '', stun = '' }) {
  const cleanNick = normalizeNick(nick);
  const pubkey = publicKeyToRawBase64Url(publicKey);
  const uri = `via://@${cleanNick}#${pubkey}`;
  const params = new URLSearchParams();
  if (id) params.set('id', String(id));
  if (host && port) params.set('h', `${host}:${port}`);
  if (stun) params.set('s', String(stun));
  const query = params.toString();
  return {
    nick: cleanNick,
    pubkey,
    shortHandle: `@${cleanNick}#${addressOf(publicKey).slice(0, 6)}`,
    uri,
    connectUri: query ? `via://@${cleanNick}?${query}#${pubkey}` : uri,
  };
}

export function parseViaUri(input) {
  const raw = String(input ?? '').trim();
  const match = /^(?:via:\/\/)?@?([a-z0-9](?:[a-z0-9._-]{0,30}[a-z0-9])?)(?:\?([^#]*))?#([A-Za-z0-9_-]{43})$/i.exec(raw);
  if (!match) {
    throw Object.assign(new Error('Formato via:// inválido. Usá via://@nick#<pubkey>.'), { status: 400 });
  }
  const nick = normalizeNick(match[1]);
  const params = new URLSearchParams(match[2] || '');
  const pubkey = match[3];
  const publicKeyPem = rawBase64UrlToPublicKeyPem(pubkey);
  const address = addressOf(publicKeyPem);

  const hintMatch = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/.exec(params.get('h') || '');
  const port = hintMatch && Number(hintMatch[2]) >= 1 && Number(hintMatch[2]) <= 65535 ? Number(hintMatch[2]) : null;
  const host = port ? hintMatch[1] : '';

  const stunMatch = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/.exec(params.get('s') || '');
  const stunPort = stunMatch && Number(stunMatch[2]) >= 1 && Number(stunMatch[2]) <= 65535 ? Number(stunMatch[2]) : null;
  const stun = stunPort ? `${stunMatch[1]}:${stunPort}` : '';

  const peerId = params.get('id');
  return {
    nick,
    pubkey,
    publicKeyPem,
    address,
    id: peerId && /^[A-Za-z0-9_-]{1,80}$/.test(peerId) ? peerId : '',
    host,
    port,
    stun,
  };
}

function queryStunServer({ host, port }, timeout = 2500) {
  return new Promise((resolve) => {
    let settled = false;
    const socket = dgram.createSocket('udp4');
    const txId = crypto.randomBytes(12);
    const req = Buffer.alloc(20);
    req.writeUInt16BE(0x0001, 0);
    req.writeUInt16BE(0x0000, 2);
    req.writeUInt32BE(STUN_MAGIC_COOKIE, 4);
    txId.copy(req, 8);

    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.close(); } catch {}
      resolve(value);
    };

    const timer = setTimeout(() => finish(null), timeout);
    timer.unref?.();

    socket.on('error', () => finish(null));
    socket.on('message', (buf) => {
      if (buf.length < 20 || buf.readUInt16BE(0) !== 0x0101 || buf.readUInt32BE(4) !== STUN_MAGIC_COOKIE) return;
      if (!buf.subarray(8, 20).equals(txId)) return;
      const msgLen = Math.min(buf.length, 20 + buf.readUInt16BE(2));
      let offset = 20;
      let fallbackMapped = null;
      while (offset + 4 <= msgLen) {
        const type = buf.readUInt16BE(offset);
        const len = buf.readUInt16BE(offset + 2);
        const valStart = offset + 4;
        if (valStart + len > msgLen) break;
        if (type === 0x0020 && len >= 8 && buf[valStart + 1] === 0x01) {
          const xPort = buf.readUInt16BE(valStart + 2) ^ (STUN_MAGIC_COOKIE >>> 16);
          const xIpNum = (buf.readUInt32BE(valStart + 4) ^ STUN_MAGIC_COOKIE) >>> 0;
          const ip = `${(xIpNum >>> 24) & 0xff}.${(xIpNum >>> 16) & 0xff}.${(xIpNum >>> 8) & 0xff}.${xIpNum & 0xff}`;
          return finish({ ip, port: xPort, server: `${host}:${port}`, at: Date.now() });
        }
        if (type === 0x0001 && len >= 8 && buf[valStart + 1] === 0x01) {
          const mPort = buf.readUInt16BE(valStart + 2);
          const ip = `${buf[valStart + 4]}.${buf[valStart + 5]}.${buf[valStart + 6]}.${buf[valStart + 7]}`;
          fallbackMapped = { ip, port: mPort, server: `${host}:${port}`, at: Date.now() };
        }
        offset = valStart + len + ((4 - (len % 4)) % 4);
      }
      if (fallbackMapped) finish(fallbackMapped);
    });

    socket.send(req, port, host, (err) => {
      if (err) finish(null);
    });
  });
}

export async function discoverStunEndpoint({ timeout = 2500, servers = DEFAULT_STUN_SERVERS } = {}) {
  for (const server of servers) {
    const result = await queryStunServer(server, timeout);
    if (result) return result;
  }
  return null;
}
