import { randomInt } from 'node:crypto';
import { digest, equal, token } from './identity.js';

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const ACTIONS = new Set(['pair.invite', 'pair.start', 'pair.accept']);
const VALIDITY = 120_000;
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

export class PairingEmail {
  constructor(env = process.env) {
    this.recipient = env.VIA_PAIRING_EMAIL?.trim() || '';
    this.sender = env.VIA_PAIRING_FROM?.trim() || '';
    this.key = env.VIA_PAIRING_RESEND_KEY?.trim() || '';
    this.nextSendAt = 0;
  }

  get available() {
    return EMAIL.test(this.recipient) && EMAIL.test(this.sender) && Boolean(this.key);
  }

  async start(operation, payload) {
    if (!this.available) fail('El código por correo todavía no está configurado.', 503);
    if (!ACTIONS.has(operation) || !payload || typeof payload !== 'object' ||
        Array.isArray(payload) || JSON.stringify(payload).length > 8192) fail('Solicitud de vinculación inválida.');
    if (Date.now() < this.nextSendAt) fail('Esperá un minuto antes de pedir otro código.', 429);

    this.nextSendAt = Date.now() + 60_000;
    this.challenge = null;
    const id = token();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const label = {
      'pair.invite': 'generar un QR de vinculación',
      'pair.start': 'solicitar una vinculación',
      'pair.accept': 'aprobar un equipo',
    }[operation];
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: this.sender, to: [this.recipient], subject: 'Código de vinculación de Vía',
          text: `Usá el código ${code} para ${label} en Vía. Vence en dos minutos. Si no lo pediste, ignorá este correo.`,
        }),
      });
      if (!response.ok) throw new Error('Email delivery failed');
      await response.body?.cancel();
    } catch {
      fail('No pudimos enviar el correo. Revisá la conexión o usá el autenticador.', 502);
    }

    this.challenge = { id, hash: digest(`${id}:${code}`), operation, payload, expiresAt: Date.now() + VALIDITY, attempts: 0 };
    const [name, domain] = this.recipient.split('@');
    return { id, recipient: `${name[0]}•••@${domain}` };
  }

  confirm(id, code) {
    const pending = this.challenge;
    if (!pending || pending.id !== id || pending.expiresAt <= Date.now()) fail('El código venció. Pedí uno nuevo.');
    if (++pending.attempts >= 5) this.challenge = null;
    if (typeof code !== 'string' || !/^\d{6}$/.test(code) ||
        !equal(pending.hash, digest(`${id}:${code}`))) fail('Código incorrecto. Si agotaste los intentos, pedí otro.');
    this.challenge = null;
    return { operation: pending.operation, payload: pending.payload };
  }
}
