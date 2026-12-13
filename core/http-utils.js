import { digest, fingerprint } from './identity.js';

const BAD_NAME = /[\x00-\x1f<>:"/\\|?*]/g;

/**
 * Sanitize an arbitrary filename for safe local filesystem storage across platforms.
 * Strips control characters, path separators, trailing dots/spaces, and Windows reserved device names.
 * @param {unknown} value
 * @returns {string}
 */
export const safeName = value => {
  let name = String(value || '').replace(BAD_NAME, '_').replace(/[. ]+$/g, '').slice(0, 180);
  if (!name || /^\.+$/.test(name)) name = 'archivo';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `_${name}`;
  return name;
};

/**
 * Throw an HTTP-annotated Error with the given message and status code.
 * @param {string} message
 * @param {number} [status=400]
 * @returns {never}
 */
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

/**
 * Send a JSON HTTP response with no-store and nosniff headers.
 * Safely no-ops if the response stream is already destroyed.
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} value
 */
export function json(res, status, value) {
  if (res.destroyed) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(value));
}

/**
 * Read and parse a JSON HTTP request body (up to 64 KiB).
 * Attaches `req.bodyDigest` with the SHA-256 digest of the raw request bytes.
 * @param {import('node:http').IncomingMessage & { bodyDigest?: string }} req
 * @returns {Promise<any>}
 */
export async function readJson(req, maxBytes = 65536) {
  let size = 0;
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : 65536;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail('Solicitud demasiado grande.', 413);
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);
  req.bodyDigest = digest(raw);
  try {
    return JSON.parse(raw.toString() || '{}');
  } catch {
    fail('JSON inválido.');
  }
}

/**
 * Escape HTML special characters to prevent XSS in server-rendered fragments.
 * @param {unknown} value
 * @returns {string}
 */
export const esc = value =>
  String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Trim and truncate arbitrary user-supplied text to a maximum length.
 * @param {unknown} text
 * @param {number} [max=500]
 * @returns {string}
 */
export const cleanText = (text, max = 500) => String(text ?? '').trim().slice(0, max);

/**
 * Project a peer record to its safe public representation including its key fingerprint.
 * @param {Record<string, any>} peer
 * @returns {{ id: string, name: string, chatAlias?: string, viaHandle?: string, platform?: string, host?: string, port?: number, fingerprint: string }}
 */
export const publicPeer = peer => ({
  id: peer.id,
  name: peer.name,
  chatAlias: peer.chatAlias,
  viaHandle: peer.viaHandle || peer.chatIdentity?.handle || peer.via?.nick || undefined,
  secured: Boolean(peer.secured),
  platform: peer.platform,
  host: peer.host,
  port: peer.port,
  fingerprint: fingerprint(peer),
});
