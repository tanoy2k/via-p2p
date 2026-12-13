import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_PROVIDERS,
  BRIDGE_SECURITY_BADGE,
  BRIDGE_RATE_LIMIT,
  ChannelBridges,
} from '../core/channel-bridges.js';

function createMockCore() {
  let saves = 0;
  const audits = [];
  return {
    state: {
      channels: [
        { id: 'personal', name: 'Privado' },
        { id: 'ops', name: 'Operaciones' },
      ],
      bridges: [],
    },
    get saves() {
      return saves;
    },
    audits,
    save() {
      saves += 1;
    },
    audit(title, detail) {
      audits.push({ title, detail });
    },
  };
}

test('configure, list and remove enforce secret stripping and external E2E warning badge', () => {
  const core = createMockCore();
  const bridges = new ChannelBridges(core);

  assert.deepEqual(BRIDGE_PROVIDERS, ['telegram', 'slack']);

  const tg = bridges.configure({
    channelId: 'ops',
    provider: 'telegram',
    label: 'Alertas Ops TG',
    target: '-100123456789',
    secret: '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11',
    notifyMessages: true,
    notifyApprovals: true,
  });

  assert.equal('secret' in tg, false);
  assert.equal(tg.secretConfigured, true);
  assert.equal(tg.leavesViaE2E, true);
  assert.equal(tg.mode, 'external_bridge');
  assert.equal(tg.securityBadge, BRIDGE_SECURITY_BADGE);
  assert.equal(tg.provider, 'telegram');
  assert.equal(tg.channelId, 'ops');
  assert.equal(core.saves, 1);
  assert.equal(core.audits.length, 1);
  assert.equal(core.audits[0].title, 'Puente externo configurado');

  // Updating existing (channelId, provider) preserves or updates config without duplicating
  const tgUpdated = bridges.configure({
    channelId: 'ops',
    provider: 'telegram',
    target: '-100987654321',
  });
  assert.equal(tgUpdated.id, tg.id);
  assert.equal(tgUpdated.target, '-100987654321');
  assert.equal('secret' in tgUpdated, false);

  const slack = bridges.configure({
    channelId: 'personal',
    provider: 'slack',
    target: '#via-approvals',
    secret: 'https://hooks.slack.com/services/T000/B000/XXXX',
  });
  assert.equal('secret' in slack, false);
  assert.equal(slack.leavesViaE2E, true);
  assert.equal(slack.securityBadge, BRIDGE_SECURITY_BADGE);

  const all = bridges.list();
  assert.equal(all.length, 2);
  for (const item of all) {
    assert.equal('secret' in item, false);
    assert.equal(item.secretConfigured, true);
    assert.equal(item.leavesViaE2E, true);
    assert.equal(item.securityBadge, BRIDGE_SECURITY_BADGE);
    assert.equal(item.mode, 'external_bridge');
  }

  const opsOnly = bridges.list('ops');
  assert.equal(opsOnly.length, 1);
  assert.equal(opsOnly[0].id, tg.id);

  const removed = bridges.remove({ id: tg.id });
  assert.equal(removed.removed, true);
  assert.equal(removed.id, tg.id);
  assert.equal('secret' in removed.bridge, false);
  assert.equal(bridges.list().length, 1);
});

test('notifyChannelMessage sends formatted messages with security badge to Telegram and Slack', async () => {
  const core = createMockCore();
  const requests = [];
  const mockFetch = async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200 };
  };

  const bridges = new ChannelBridges(core, { fetchImpl: mockFetch });
  bridges.configure({
    channelId: 'ops',
    provider: 'telegram',
    target: '-100555666',
    secret: '999888:BOT_SECRET_TOKEN',
  });
  bridges.configure({
    channelId: 'ops',
    provider: 'slack',
    target: '#ops-feed',
    secret: 'https://hooks.slack.com/services/T111/B222/S333',
  });

  const outcome = await bridges.notifyChannelMessage(
    { id: 'ops', name: 'Operaciones' },
    { author: 'MacBook Pro', text: 'Despliegue completado con éxito.' }
  );

  assert.equal(outcome.sent, 2);
  assert.equal(outcome.results.length, 2);
  assert.equal(requests.length, 2);

  const expectedText = `[Vía · Operaciones] MacBook Pro: Despliegue completado con éxito.\n⚠️ ${BRIDGE_SECURITY_BADGE}`;

  const tgReq = requests.find(r => r.url.includes('api.telegram.org'));
  assert.ok(tgReq);
  assert.equal(tgReq.url, 'https://api.telegram.org/bot999888:BOT_SECRET_TOKEN/sendMessage');
  assert.equal(tgReq.body.chat_id, '-100555666');
  assert.equal(tgReq.body.text, expectedText);

  const slackReq = requests.find(r => r.url.includes('hooks.slack.com'));
  assert.ok(slackReq);
  assert.equal(slackReq.url, 'https://hooks.slack.com/services/T111/B222/S333');
  assert.equal(slackReq.body.channel, '#ops-feed');
  assert.equal(slackReq.body.text, expectedText);
});

test('notifyAgentApproval sends 2FA prompt without leaking tokens and skips disabled bridges', async () => {
  const core = createMockCore();
  const requests = [];
  const mockFetch = async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200 };
  };

  const bridges = new ChannelBridges(core, { fetchImpl: mockFetch });
  bridges.configure({
    channelId: 'personal',
    provider: 'telegram',
    target: '12345678',
    secret: '111222:TG_APPROVAL_BOT',
    enabled: true,
    notifyApprovals: true,
  });
  bridges.configure({
    channelId: 'personal',
    provider: 'slack',
    target: '#security',
    secret: 'https://hooks.slack.com/services/T0/B0/DISABLED',
    enabled: false,
    notifyApprovals: true,
  });

  const approval = {
    id: 'appr_secret_999',
    agentName: 'Claude Code',
    label: 'Exportar archivo confidencial.pdf',
    token: 'SUPER_SECRET_APPROVAL_TOKEN_DO_NOT_LEAK',
    privateKey: 'PRIVATE_KEY_MATERIAL_DO_NOT_LEAK',
  };

  const res = await bridges.notifyAgentApproval(approval, 'personal');
  assert.equal(res.sent, 1);
  assert.equal(requests.length, 1);

  const sentText = requests[0].body.text;
  assert.equal(
    sentText,
    '🔐 [Vía · Aprobación 2FA requerida] Agente "Claude Code" solicita: Exportar archivo confidencial.pdf. Revisá y aprobá con Touch ID / 2FA en tu app Vía.'
  );
  assert.equal(sentText.includes('SUPER_SECRET_APPROVAL_TOKEN_DO_NOT_LEAK'), false);
  assert.equal(sentText.includes('PRIVATE_KEY_MATERIAL_DO_NOT_LEAK'), false);

  // Disabling the remaining bridge results in 0 requests
  bridges.configure({
    channelId: 'personal',
    provider: 'telegram',
    target: '12345678',
    secret: '111222:TG_APPROVAL_BOT',
    enabled: false,
  });

  const resDisabled = await bridges.notifyAgentApproval(approval, 'personal');
  assert.equal(resDisabled.sent, 0);
  assert.equal(requests.length, 1);
});

test('per-bridge rate limiter rejects notifications beyond 30 requests per minute', async () => {
  const core = createMockCore();
  let fetchCount = 0;
  let currentTime = 1_700_000_000_000;

  const bridges = new ChannelBridges(core, {
    now: () => currentTime,
    fetchImpl: async () => {
      fetchCount += 1;
      return { ok: true, status: 200 };
    },
  });

  bridges.configure({
    channelId: 'ops',
    provider: 'telegram',
    target: '-100777888',
    secret: '555666:RATE_LIMIT_BOT',
  });

  for (let i = 0; i < BRIDGE_RATE_LIMIT; i += 1) {
    const res = await bridges.notifyChannelMessage(
      { id: 'ops', name: 'Operaciones' },
      { author: 'Nodo', text: `Mensaje #${i + 1}` }
    );
    assert.equal(res.sent, 1);
  }
  assert.equal(fetchCount, 30);

  // 31st request within the same minute must be rate-limited cleanly without calling fetchImpl
  const overLimit = await bridges.notifyChannelMessage(
    { id: 'ops', name: 'Operaciones' },
    { author: 'Nodo', text: 'Mensaje #31' }
  );
  assert.equal(overLimit.sent, 0);
  assert.equal(overLimit.results.length, 1);
  assert.equal(overLimit.results[0].ok, false);
  assert.equal(overLimit.results[0].rateLimited, true);
  assert.equal(fetchCount, 30);

  // Advancing clock past 60s window allows sending again
  currentTime += 60_001;
  const afterWindow = await bridges.notifyChannelMessage(
    { id: 'ops', name: 'Operaciones' },
    { author: 'Nodo', text: 'Mensaje tras ventana' }
  );
  assert.equal(afterWindow.sent, 1);
  assert.equal(fetchCount, 31);
});
