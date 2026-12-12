import { id } from './identity.js';
import { fail, cleanText } from './http-utils.js';

export const BRIDGE_PROVIDERS = Object.freeze(['telegram', 'slack']);
export const BRIDGE_SECURITY_BADGE = 'Puente externo activo · Sale del entorno cifrado E2E de Vía';
export const BRIDGE_RATE_LIMIT = 30;
export const BRIDGE_RATE_WINDOW_MS = 60_000;

const VALID_ID = /^[A-Za-z0-9_-]{1,100}$/;
const TELEGRAM_TARGET = /^(-?\d+|@[A-Za-z0-9_]{3,100})$/;

export class ChannelBridges {
  constructor(core, { fetchImpl = globalThis.fetch, now = () => Date.now() } = {}) {
    if (!core || typeof core !== 'object') fail('Instancia de núcleo requerida para ChannelBridges.');
    this.core = core;
    this.core.state ||= {};
    this.core.state.bridges ||= [];
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.rates = new Map();
  }

  bridges() {
    this.core.state ||= {};
    this.core.state.bridges ||= [];
    return this.core.state.bridges;
  }

  publicBridge(b) {
    if (!b || typeof b !== 'object') return null;
    return {
      id: b.id,
      channelId: b.channelId,
      provider: b.provider,
      enabled: Boolean(b.enabled),
      label: b.label || '',
      target: b.target,
      notifyMessages: Boolean(b.notifyMessages),
      notifyApprovals: Boolean(b.notifyApprovals),
      secretConfigured: Boolean(b.secret),
      securityBadge: BRIDGE_SECURITY_BADGE,
      leavesViaE2E: true,
      mode: 'external_bridge',
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  }

  list(channelId = null) {
    const items = this.bridges();
    const filtered = channelId ? items.filter(b => b.channelId === channelId) : items;
    return filtered.map(b => this.publicBridge(b));
  }

  configure(p = {}) {
    const channelId = cleanText(p.channelId, 100);
    if (!channelId || !VALID_ID.test(channelId)) {
      fail('Indicá un canal válido para configurar el puente externo.');
    }
    const provider = cleanText(p.provider, 32).toLowerCase();
    if (!BRIDGE_PROVIDERS.includes(provider)) {
      fail('Proveedor de puente inválido. Usá telegram o slack.');
    }
    const target = cleanText(p.target, 160);
    if (!target) {
      fail('Indicá el destino del puente externo (chat ID o canal).');
    }
    if (provider === 'telegram' && !TELEGRAM_TARGET.test(target)) {
      fail('Para Telegram indicá un chat ID numérico (ej. -100123456789) o @canal.');
    }

    const list = this.bridges();
    const existing = list.find(b => b.channelId === channelId && b.provider === provider);
    const rawSecret = typeof p.secret === 'string' ? p.secret.trim() : '';
    const secret = rawSecret || existing?.secret || '';
    if (!secret || secret.length > 512) {
      fail('Indicá el token de bot o URL de webhook para el puente externo.');
    }

    const timestamp = this.now();
    const defaultLabel = provider === 'telegram' ? 'Telegram' : 'Slack';
    const label = p.label !== undefined ? cleanText(p.label, 80) || defaultLabel : (existing?.label || defaultLabel);
    const enabled = p.enabled !== undefined ? Boolean(p.enabled) : (existing ? Boolean(existing.enabled) : true);
    const notifyMessages = p.notifyMessages !== undefined
      ? Boolean(p.notifyMessages)
      : (existing ? Boolean(existing.notifyMessages) : true);
    const notifyApprovals = p.notifyApprovals !== undefined
      ? Boolean(p.notifyApprovals)
      : (existing ? Boolean(existing.notifyApprovals) : true);

    let record;
    if (existing) {
      existing.enabled = enabled;
      existing.label = label;
      existing.target = target;
      existing.secret = secret;
      existing.notifyMessages = notifyMessages;
      existing.notifyApprovals = notifyApprovals;
      existing.updatedAt = timestamp;
      record = existing;
    } else {
      record = {
        id: id(),
        channelId,
        provider,
        enabled,
        label,
        target,
        secret,
        notifyMessages,
        notifyApprovals,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      list.push(record);
    }

    this.core.save?.();
    this.core.emit?.('change');
    this.core.audit?.('Puente externo configurado', `${provider} · ${channelId} (${target})`);
    return this.publicBridge(record);
  }

  remove({ id: bridgeId, channelId, provider } = {}) {
    const cleanId = cleanText(bridgeId, 100);
    const cleanChannel = cleanText(channelId, 100);
    const cleanProvider = cleanText(provider, 32).toLowerCase();
    if (!cleanId && !(cleanChannel && cleanProvider)) {
      fail('Indicá el identificador o el canal y proveedor del puente a eliminar.');
    }

    const list = this.bridges();
    const idx = list.findIndex(b =>
      (cleanId && b.id === cleanId) ||
      (cleanChannel && cleanProvider && b.channelId === cleanChannel && b.provider === cleanProvider)
    );
    if (idx === -1) {
      fail('El puente externo no existe.', 404);
    }

    const [removed] = list.splice(idx, 1);
    this.rates.delete(removed.id);
    this.core.save?.();
    this.core.emit?.('change');
    this.core.audit?.('Puente externo eliminado', `${removed.provider} · ${removed.channelId}`);
    return { removed: true, id: removed.id, bridge: this.publicBridge(removed) };
  }

   consumeRateSlot(bridgeId) {
    const now = this.now();
    const recent = (this.rates.get(bridgeId) || []).filter(ts => now - ts < BRIDGE_RATE_WINDOW_MS);
    if (recent.length >= BRIDGE_RATE_LIMIT) {
      this.rates.set(bridgeId, recent);
      return false;
    }
    recent.push(now);
    this.rates.set(bridgeId, recent);
    return true;
  }

  async dispatchBridgeText(bridge, text) {
    if (!this.consumeRateSlot(bridge.id)) {
      return {
        bridgeId: bridge.id,
        provider: bridge.provider,
        ok: false,
        rateLimited: true,
        error: 'Límite de 30 notificaciones por minuto alcanzado para este puente.',
      };
    }

    if (typeof this.fetchImpl !== 'function') {
      return {
        bridgeId: bridge.id,
        provider: bridge.provider,
        ok: false,
        error: 'Cliente HTTP no disponible para puente externo.',
      };
    }

    try {
      let url;
      let headers = { 'content-type': 'application/json; charset=utf-8' };
      let payload;

      if (bridge.provider === 'telegram') {
        url = `https://api.telegram.org/bot${bridge.secret}/sendMessage`;
        payload = {
          chat_id: bridge.target,
          text,
          disable_web_page_preview: true,
        };
      } else if (bridge.provider === 'slack') {
        if (/^https?:\/\//i.test(bridge.secret)) {
          url = bridge.secret;
          payload = { text, channel: bridge.target };
        } else {
          url = 'https://slack.com/api/chat.postMessage';
          headers = { ...headers, authorization: `Bearer ${bridge.secret}` };
          payload = { channel: bridge.target, text };
        }
      } else {
        return {
          bridgeId: bridge.id,
          provider: bridge.provider,
          ok: false,
          error: 'Proveedor de puente no soportado.',
        };
      }

      const response = await this.fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (response && response.ok === false) {
        return {
          bridgeId: bridge.id,
          provider: bridge.provider,
          ok: false,
          status: response.status || 502,
          error: `Error HTTP ${response.status || 502} del proveedor externo.`,
        };
      }

      return {
        bridgeId: bridge.id,
        provider: bridge.provider,
        ok: true,
        status: response?.status || 200,
      };
    } catch (error) {
      return {
        bridgeId: bridge.id,
        provider: bridge.provider,
        ok: false,
        error: error?.message || 'Fallo de red al contactar el puente externo.',
      };
    }
  }

  async notifyChannelMessage(channel, message) {
    const channelObj = typeof channel === 'string'
      ? (this.core.state?.channels?.find(c => c.id === channel) || { id: channel, name: channel })
      : (channel || {});
    const channelId = cleanText(channelObj.id, 100);
    if (!channelId || !message) return { sent: 0, results: [] };

    const channelName = cleanText(channelObj.name || channelId, 80) || 'Canal';
    const author = cleanText(message.author || 'Equipo', 80) || 'Equipo';
    const bodyText = cleanText(message.text, 3500);
    if (!bodyText) return { sent: 0, results: [] };

    const activeBridges = this.bridges().filter(
      b => b.channelId === channelId && b.enabled && b.notifyMessages && b.secret
    );
    if (activeBridges.length === 0) return { sent: 0, results: [] };

    const formatted = `[Vía · ${channelName}] ${author}: ${bodyText}\n⚠️ ${BRIDGE_SECURITY_BADGE}`;
    const results = [];
    let sent = 0;

    for (const bridge of activeBridges) {
      const outcome = await this.dispatchBridgeText(bridge, formatted);
      if (outcome.ok) sent += 1;
      results.push(outcome);
    }

    return { sent, results };
  }

  async notifyAgentApproval(approval, channelId = 'personal') {
    if (!approval || typeof approval !== 'object') return { sent: 0, results: [] };

    const agentName = cleanText(approval.agentName || approval.agent || 'Agente', 80) || 'Agente';
    const label = cleanText(approval.label || approval.action || 'Operación sensible', 200) || 'Operación sensible';

    const allApprovalBridges = this.bridges().filter(b => b.enabled && b.notifyApprovals && b.secret);
    if (allApprovalBridges.length === 0) return { sent: 0, results: [] };

    const specific = channelId ? allApprovalBridges.filter(b => b.channelId === channelId) : allApprovalBridges;
    const targets = specific.length > 0 ? specific : allApprovalBridges;

    const alertText = `🔐 [Vía · Aprobación 2FA requerida] Agente "${agentName}" solicita: ${label}. Revisá y aprobá con Touch ID / 2FA en tu app Vía.`;
    const results = [];
    let sent = 0;

    for (const bridge of targets) {
      const outcome = await this.dispatchBridgeText(bridge, alertText);
      if (outcome.ok) sent += 1;
      results.push(outcome);
    }

    return { sent, results };
  }
}
