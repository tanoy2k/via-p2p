import https from 'node:https';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { digest, token, signature } from './identity.js';

export function requestPeer(peer, route, { identity, method = 'GET', body, file, headers = {}, signal, onProgress, trusted = true, timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    let data = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    if (identity) {
      const timestamp = Date.now().toString();
      const nonce = token();
      const bodyHash = file ? file.sha256 : digest(data || '');
      Object.assign(headers, {
        'x-via-device': identity.public.id,
        'x-via-time': timestamp,
        'x-via-nonce': nonce,
        'x-via-hash': bodyHash,
        'x-via-signature': signature(identity.private.signingKey, `${method}\n${route}\n${timestamp}\n${nonce}\n${bodyHash}`),
      });
    }
    if (data) Object.assign(headers, { 'content-type': 'application/json', 'content-length': data.length });
    if (file) Object.assign(headers, { 'content-type': 'application/octet-stream', 'content-length': file.size });
    const tlsOptions = trusted ? {
      ca: peer.cert,
      checkServerIdentity: (_hostname, cert) => {
        const expected = new crypto.X509Certificate(peer.cert).fingerprint256;
        if (cert.fingerprint256 !== expected) return new Error('La identidad TLS del dispositivo cambió.');
      },
    } : { rejectUnauthorized: false };
    const req = https.request({ hostname: peer.host, port: peer.port, path: route, method, ...tlsOptions, headers, signal, timeout }, response => {
      const chunks = []; let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > 1024 * 1024) { response.destroy(new Error('Respuesta demasiado grande.')); return; }
        chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        let result;
        try { result = JSON.parse(Buffer.concat(chunks).toString()); } catch { return reject(new Error('Respuesta inválida del dispositivo.')); }
        if (response.statusCode >= 400) return reject(Object.assign(new Error(result.error || 'El equipo rechazó la solicitud.'), { status: response.statusCode }));
        resolve(result);
      });
    });
    req.on('timeout', () => req.destroy(new Error('El equipo no respondió a tiempo.')));
    req.on('error', reject);
    if (file) {
      const stream = fs.createReadStream(file.path); let sent = 0;
      stream.on('data', chunk => { sent += chunk.length; onProgress?.(sent); });
      stream.on('error', error => req.destroy(error));
      req.on('close', () => stream.destroy());
      stream.pipe(req);
    } else req.end(data);
  });
}
