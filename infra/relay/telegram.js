import { DurableObject } from 'cloudflare:workers';

const encoder = new TextEncoder();
const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const hex = value => [...new Uint8Array(value)].map(byte => byte.toString(16).padStart(2, '0')).join('');
const validId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
async function boundedBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1500000) {
        await reader.cancel();
        throw Object.assign(Error('Bloque demasiado grande.'), { status: 413 });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}
const response = (error, status) => Response.json({ error }, { status });

export class TelegramVault extends DurableObject {
  async telegram(method, body) {
    const result = await fetch(`https://api.telegram.org/bot${this.env.VIA_TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', body,
      headers: body instanceof FormData ? undefined : { 'content-type': 'application/json' } });
    const value = await result.json();
    if (!result.ok || !value.ok) throw Object.assign(Error('Telegram no pudo completar la operación.'), {
      status: result.status === 429 ? 429 : 502, retryAfter: value.parameters?.retry_after,
      telegramMethod: method, telegramStatus: result.status, telegramErrorCode: value.error_code });
    return value.result;
  }
  async fetch(request) {
    try {
      const url = new URL(request.url), parts = url.pathname.split('/');
      if (url.pathname === '/legacy/purge' && request.method === 'POST') {
        // Sent by the relay's legacy sweep to the 'telegram-helper' object only: the removed ID helper kept the update ids
        // it saw, its last event and a reply counter under each chat id it answered. Only the Worker reaches this path.
        const keys = await this.ctx.storage.list();
        if (keys.size) await this.ctx.storage.deleteAll();
        return Response.json({ ok: true, deleted: keys.size });
      }
      if (!this.env.VIA_TELEGRAM_BOT_TOKEN) return response('Configurá el bot de Telegram en el Worker.', 503);
      const publicKey = request.headers.get('x-via-public-key') || '';
      const at = request.headers.get('x-via-time') || '', nonce = request.headers.get('x-via-nonce') || '';
      const signature = request.headers.get('x-via-signature') || '';
      if (publicKey.length > 256 || signature.length > 128 || !validId(nonce) ||
          !Number.isSafeInteger(Number(at)) || Math.abs(Date.now() - Number(at)) > 120000) return response('Identidad inválida.', 401);
      const bytes = await boundedBody(request);
      if (bytes.byteLength > 1500000) return response('El bloque supera el límite.', 413);
      const keyBytes = decode(publicKey);
      const fingerprint = hex(await crypto.subtle.digest('SHA-256', keyBytes));
      const key = await crypto.subtle.importKey('spki', keyBytes, { name: 'Ed25519' }, false, ['verify']);
      const hash = hex(await crypto.subtle.digest('SHA-256', bytes));
      if (!await crypto.subtle.verify('Ed25519', key, decode(signature),
        encoder.encode(`via-telegram-v1\n${request.method}\n${url.pathname}\n${at}\n${nonce}\n${hash}`))) return response('Firma inválida.', 401);
      let body;
      try { body = bytes.byteLength ? JSON.parse(new TextDecoder().decode(bytes)) : {}; }
      catch { return response('JSON inválido.', 400); }
      const accepted = await this.ctx.storage.transaction(async tx => {
        const owner = await tx.get('owner');
        if (owner && owner !== fingerprint) return false;
        if (!owner && (parts[4] !== 'configure' || request.method !== 'POST')) return false;
        const now = Date.now();
        const replay = (await tx.get('nonces') || []).filter(item => item.at > now - 120000);
        if (replay.some(item => item.id === nonce) || replay.length >= 120) return false;
        replay.push({ id: nonce, at: now });
        if (!owner) await tx.put('owner', fingerprint);
        await tx.put('nonces', replay);
        return true;
      });
      if (!accepted) return response('Canal no autorizado, solicitud repetida o límite de uso.', 403);
      if (request.method === 'POST' && parts[4] === 'configure') {
        if (!/^-100[0-9]{5,18}$/.test(String(body.chatId))) return response('Usá el ID de un canal privado de Telegram.', 400);
        const chat = await this.telegram('getChat', JSON.stringify({ chat_id: body.chatId }));
        if (chat.type !== 'channel' || chat.username || chat.active_usernames?.length) return response('Elegí un canal privado de Telegram.', 400);
        const hasRecords = await this.ctx.storage.get('hasRecords');
        const old = await this.ctx.storage.get('chatId');
        if (old && old !== body.chatId && hasRecords) return response('Creá otro archivo para cambiar el canal de Telegram.', 409);
        await this.ctx.storage.put('chatId', body.chatId);
        return Response.json({ ready: true });
      }
      const chatId = await this.ctx.storage.get('chatId');
      if (!chatId) return response('Configurá primero el canal.', 409);
      const recordId = parts[5];
      if (parts[4] === 'records' && validId(recordId)) {
        const recordKey = 'record:' + recordId;
        const existing = await this.ctx.storage.get(recordKey);
        if (request.method === 'POST') {
          if (existing) {
            if (existing.hash !== hash) return response('Ese identificador ya contiene otro bloque.', 409);
            return Response.json({ id: recordId });
          }
          if (body.version !== 1 || body.id !== recordId || typeof body.data !== 'string' ||
              typeof body.ephemeral !== 'string' || typeof body.salt !== 'string' || typeof body.iv !== 'string') return response('Se requiere un sobre cifrado de Vía.', 400);
          const document = new FormData();
          document.set('chat_id', chatId);
          document.set('disable_notification', 'true');
          document.set('document', new Blob([bytes], { type: 'application/octet-stream' }), 'via-record.bin');
          const message = await this.telegram('sendDocument', document);
          await this.ctx.storage.put(recordKey, { fileId: message.document.file_id, messageId: message.message_id, bytes: bytes.byteLength, hash });
          await this.ctx.storage.put('hasRecords', true);
          return Response.json({ id: recordId }, { status: 201 });
        }
        if (request.method === 'GET') {
          if (!existing) return response('Bloque no encontrado.', 404);
          const file = await this.telegram('getFile', JSON.stringify({ file_id: existing.fileId }));
          if (!file.file_path || file.file_path.includes('..') || file.file_path.startsWith('/')) return response('Ruta de Telegram inválida.', 502);
          const download = await fetch(`https://api.telegram.org/file/bot${this.env.VIA_TELEGRAM_BOT_TOKEN}/${file.file_path}`);
          if (!download.ok) return response('No se pudo recuperar el bloque.', 502);
          return new Response(download.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
        }
      }
      if (parts[4] === 'snapshots') {
        const snapshots = await this.ctx.storage.get('snapshots') || [];
        if (request.method === 'GET') return Response.json(snapshots);
        if (request.method === 'POST' && validId(body.id) && validId(body.manifestId)) {
          if (!await this.ctx.storage.get('record:' + body.manifestId)) return response('Falta el manifiesto cifrado.', 409);
          if (!snapshots.some(item => item.id === body.id)) {
            snapshots.push({ id: body.id, manifestId: body.manifestId, at: Date.now() });
            await this.ctx.storage.put('snapshots', snapshots.slice(-100));
          }
          return Response.json({ id: body.id }, { status: 201 });
        }
      }
      return response('Ruta no disponible.', 404);
    } catch (error) {
      return Response.json({ error: 'El archivo de Telegram no pudo completar la operación.', retryAfter: error.retryAfter,
        operation: error.telegramMethod, upstreamStatus: error.telegramStatus, upstreamCode: error.telegramErrorCode },
        { status: error.status || 500 });
    }
  }
}
