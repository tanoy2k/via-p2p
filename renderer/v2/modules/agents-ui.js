// Vía v2: the Agents & MCP screen (tokens and client commands, pending approvals, remote approvers, trust window).
(() => {
  function formatAgentStatus(agent) {
    if (agent.revokedAt) return { label: 'Revocado', cls: 'is-muted' };
    if (agent.expiresAt && agent.expiresAt <= Date.now()) return { label: 'Vencido', cls: 'is-muted' };
    return { label: 'Activo', cls: 'is-live' };
  }

  const ROLE_LABELS = { reader: 'Lector', editor: 'Editor', operator: 'Operador' };

  function summarizeScopes(agent) {
    const flags = [];
    if (agent.allowDirectMessages) flags.push('DM');
    if (agent.allowMessages) flags.push('Canales');
    if (agent.allowPublish) flags.push('Archivos');
    if (agent.allowSendFiles) flags.push('Envíos');
    if (agent.allowShareRequests) flags.push('Enlaces');
    return flags.length ? flags.join(' · ') : 'Solo lectura';
  }

  function renderAgentsCard(appState, esc) {
    const mcp = appState.mcp;
    const agents = Array.isArray(appState.agents) ? appState.agents : [];
    const approvals = Array.isArray(appState.approvals) ? appState.approvals : [];
    const remoteApprovals = Array.isArray(appState.remoteApprovals) ? appState.remoteApprovals : [];
    const activeCount = agents.filter(a => !a.revokedAt && (!a.expiresAt || a.expiresAt > Date.now())).length;

    const approvalsHtml = approvals.length ? `
      <div class="v2-setting-line" style="flex-direction:column;align-items:stretch;gap:8px;">
        <div><strong>Aprobaciones pendientes (${approvals.length})</strong><small>Solicitudes de agentes esperando tu confirmación local.</small></div>
        ${approvals.map(ap => `
          <div class="v2-setting-line" style="padding:10px 12px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);">
            <div><strong>${esc(ap.label || ap.action || 'Operación de agente')}</strong><small>${esc((ap.details || []).join(' · ') || 'Revisión requerida')}</small></div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-agent-reject="${esc(ap.id)}">Rechazar</button>
              <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-agent-approve="${esc(ap.id)}">Aprobar</button>
            </div>
          </div>
        `).join('')}
      </div>` : '';

    const remoteApprovalsHtml = remoteApprovals.length ? `
      <div class="v2-setting-line" style="flex-direction:column;align-items:stretch;gap:8px;">
        <div><strong>Aprobaciones remotas (${remoteApprovals.length})</strong><small>Solicitudes de agentes en otros equipos vinculados que podés confirmar desde acá con firma Ed25519.</small></div>
        ${remoteApprovals.map(ap => `
          <div class="v2-setting-line" style="padding:10px 12px;border-radius:14px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);">
            <div>
              <strong>${esc(ap.label || ap.action || 'Operación remota')} <span class="v2-unscheduled-badge" style="margin-left:6px;">Desde ${esc(ap.originPeerName || 'otro equipo')}</span></strong>
              <small>${esc((ap.details || []).join(' · ') || 'Confirmación remota requerida')}</small>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-remote-reject="${esc(ap.originPeerId)}::${esc(ap.id)}">Rechazar</button>
              <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-remote-approve="${esc(ap.originPeerId)}::${esc(ap.id)}">Aprobar</button>
            </div>
          </div>
        `).join('')}
      </div>` : '';

    const agentsListHtml = agents.length ? agents.slice(0, 6).map(ag => {
      const st = formatAgentStatus(ag);
      return `
        <div class="v2-setting-line">
          <div>
            <strong>${esc(ag.name || 'Integración MCP')} <span class="v2-unscheduled-badge" style="margin-left:6px;${st.cls === 'is-live' ? 'background:rgba(163,230,53,0.16);color:var(--v2-accent-text);border-color:rgba(163,230,53,0.34);' : ''}">${st.label}</span></strong>
            <small>${esc(summarizeScopes(ag))}</small>
          </div>
          ${st.cls === 'is-live' ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-agent-revoke="${esc(ag.id)}">Revocar</button>` : ''}
        </div>`;
    }).join('') : `
      <div class="v2-setting-line">
        <div><strong>Sin agentes conectados aún</strong><small>Generá un token por agente y copiá el comando para Claude, Cursor, Codex o Gemini.</small></div>
        <button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-tab-jump="agents">Conectar agente</button>
      </div>`;

    const devices = (Array.isArray(appState.peers) ? appState.peers : []).filter(p => p.kind === 'person');
    const approversHtml = appState.coreConnected && devices.length ? `
      <div class="v2-setting-line" style="flex-direction:column;align-items:stretch;gap:8px;">
        <div><strong>Equipos aprobadores remotos</strong><small>Solo los equipos propios que marques explícitamente (con 2FA) reciben solicitudes de agentes y pueden aprobarlas a distancia.</small></div>
        ${devices.slice(0, 8).map(dev => `
          <div class="v2-setting-line" style="padding:8px 12px;border-radius:12px;background:var(--v2-surface-raised);border:1px solid var(--v2-line);">
            <div><strong>${esc(dev.name || 'Equipo vinculado')}</strong><small>${dev.canApproveRemote ? 'Autorizado para aprobar operaciones cotidianas' : 'Solo chat y archivos (sin permisos de aprobación)'}</small></div>
            <button type="button" class="v2-btn ${dev.canApproveRemote ? 'v2-btn-accent' : 'v2-btn-ghost'} v2-btn-sm" data-v2-peer-approver="${esc(dev.id)}" data-v2-peer-approver-next="${dev.canApproveRemote ? '0' : '1'}">${dev.canApproveRemote ? 'Aprobador ✓' : 'Autorizar'}</button>
          </div>
        `).join('')}
      </div>` : '';

    return `
      <article class="v2-bento-panel">
        <div class="v2-panel-head">
          <div>
            <h2>Agentes MCP y Bots</h2>
            <p>${mcp ? `Puente local activo · ${activeCount} agente(s) autorizado(s)` : 'Conectá agentes de IA y bots locales con permisos granulares'}</p>
          </div>
          ${mcp ? '<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-tab-jump="agents">Conectar agente</button>' : ''}
        </div>
        ${approvalsHtml}
        ${remoteApprovalsHtml}
        ${approversHtml}
        ${agentsListHtml}
      </article>`;
  }

  function renderTrustWindowLine(appState) {
    const cur = Number(appState.security?.trustMinutes) || 15;
    const opts = [
      [5, '5 min'],
      [15, '15 min'],
      [60, '1 h'],
      [480, '8 h'],
    ];
    return `
      <div class="v2-setting-line">
        <div>
          <strong>Ventana de verificación diaria</strong>
          <small>Aprobaciones diarias de agentes y canales sin volver a pedir código (lo sensible siempre exige 5 min frescos).</small>
        </div>
        <div class="v2-segmented" role="group" aria-label="Ventana de verificación diaria">
          ${opts.map(([min, lbl]) => `<button type="button" class="v2-seg-btn ${cur === min ? 'is-active' : ''}" data-v2-trust-window="${min}">${lbl}</button>`).join('')}
        </div>
      </div>`;
  }

  function renderDecisionCard(msg, esc) {
    const dec = msg?.decision;
    if (!dec) return '';
    const answered = dec.status === 'answered' && dec.answer;
    const opts = Array.isArray(dec.options) ? dec.options : [];
    return `
      <div class="v2-decision-card ${answered ? 'is-answered' : ''}">
        <div class="v2-decision-head">
          <span class="v2-unscheduled-badge" style="${answered ? 'background:rgba(163,230,53,0.16);color:var(--v2-accent-text);border-color:rgba(163,230,53,0.34);' : ''}">${answered ? 'Decisión respondida' : 'Decisión pendiente'}</span>
          ${msg.author ? `<small>${esc(msg.author)}</small>` : ''}
        </div>
        <strong class="v2-decision-title">${esc(dec.title)}</strong>
        ${dec.context ? `<p class="v2-decision-ctx">${esc(dec.context)}</p>` : ''}
        <div class="v2-decision-opts">
          ${opts.map(o => {
            const picked = answered && dec.answer.optionId === o.id;
            return `<button type="button" class="v2-btn ${picked ? 'v2-btn-accent' : 'v2-btn-glass'} v2-btn-sm v2-decision-opt" data-v2-decision-pick="${esc(msg.id)}::${esc(o.id)}" ${answered ? 'disabled' : ''}>${picked ? '✓ ' : ''}${esc(o.label)}</button>`;
          }).join('')}
        </div>
        ${answered ? `<small class="v2-decision-meta">Respondido por ${esc(dec.answer.answeredBy || 'vos')}${dec.answer.note ? ` · “${esc(dec.answer.note)}”` : ''}</small>` : ''}
      </div>`;
  }

  // The command that registers Vía as an MCP server in an agent client, built from what agent.create returns: the
  // absolute command, its arguments and its environment (the token, and ELECTRON_RUN_AS_NODE inside the desktop
  // app). '' when there is nothing to show yet (no token, or a core that cannot start the MCP server here).
  function buildClientSnippet(client, minted, serverName = 'via') {
    const config = minted?.config;
    if (!minted?.token || !config?.command || !Array.isArray(config.args)) return '';
    const command = String(config.command);
    const args = config.args.map(String);
    const env = { ...(config.env || {}), VIA_MCP_TOKEN: minted.token };
    const windows = /^[A-Za-z]:[\\/]/.test(command) || command.includes('\\');
    // POSIX shells take '…' literally ('\'' writes a quote); PowerShell too ('' writes a quote).
    const plain = windows ? /^[\w@%+=:,.\\/-]+$/ : /^[\w@%+=:,./-]+$/;
    const quote = value => (plain.test(value) ? value
      : windows ? `'${value.replace(/'/g, "''")}'` : `'${value.replace(/'/g, `'\\''`)}'`);
    const run = [command, ...args].map(quote).join(' ');
    const envFlags = flag => Object.entries(env).map(([k, v]) => `${flag} ${quote(`${k}=${v}`)}`).join(' ');
    const replace = remove => (windows ? `${remove} 2>$null; ` : `${remove} 2>/dev/null || true; `);
    if (client === 'cursor') return JSON.stringify({ mcpServers: { [serverName]: { command, args, env } } }, null, 2);
    // claude and codex: name, environment, then the command after --. gemini: user scope, so the token never lands in
    // a project's .gemini/settings.json, and the server's own arguments after -- so it does not parse them.
    if (client === 'claude') return `${replace(`claude mcp remove ${serverName}`)}claude mcp add ${serverName} ${envFlags('--env')} -- ${run}`;
    if (client === 'codex') return `${replace(`codex mcp remove ${serverName}`)}codex mcp add ${serverName} ${envFlags('--env')} -- ${run}`;
    if (client === 'gemini') return `${replace(`gemini mcp remove -s user ${serverName}`)}gemini mcp add -s user ${envFlags('-e')} ${serverName} ${quote(command)} -- ${args.map(quote).join(' ')}`;
    // A plain terminal: starts the MCP server on stdio.
    return windows
      ? `${Object.entries(env).map(([k, v]) => `$env:${k}=${quote(String(v))}`).join('; ')}; & ${run}`
      : `${Object.entries(env).map(([k, v]) => `${k}=${quote(String(v))}`).join(' ')} ${run}`;
  }

  // Channels an integration can read and write. Adding one asks for Touch ID / the system password (desktop only);
  // removing one is immediate. Other platforms list them read-only.
  function renderAgentChannels(ag, channels, esc) {
    if (!channels.length) return '';
    // Full-workspace (operator) integrations already reach every channel: there is nothing to toggle.
    if (ag.fullWorkspace || (Array.isArray(ag.channelIds) && ag.channelIds.includes('*'))) return `<details class="v2-agent-channels"><summary>Canales (todos)</summary><small>${esc(ag.name || 'Este agente')} tiene acceso a todo.</small></details>`;
    const scope = new Set(Array.isArray(ag.channelIds) ? ag.channelIds : []);
    const editable = Boolean(window.viaDesktop?.agentChannelAdd);
    const rows = channels.map(ch => {
      const on = scope.has(ch.id);
      const name = ch.name || ch.handle || 'Canal';
      return `<label class="v2-setting-line v2-agent-channel-row">
          <div><strong>${esc(name)}</strong><small>${on ? 'Puede leer y escribir acá' : `Este agente va a poder leer y escribir en «${esc(name)}»`}</small></div>
          <input type="checkbox" class="v2-switch" ${on ? 'checked' : ''} ${editable ? '' : 'disabled'} data-v2-agent-channel="${esc(ag.id)}::${esc(ch.id)}" aria-label="${esc(`Acceso de ${ag.name || 'el agente'} a ${name}`)}">
        </label>`;
    }).join('');
    return `<details class="v2-agent-channels"><summary>Canales (${scope.size})</summary>${rows}${editable ? '' : '<small>Para cambiar los canales usá Vía en la computadora donde corre el agente.</small>'}</details>`;
  }

  function renderAgentsPage(appState, esc) {
    const mcp = appState.mcp;
    const agents = Array.isArray(appState.agents) ? appState.agents : [];
    const approvals = Array.isArray(appState.approvals) ? appState.approvals : [];
    const remoteApprovals = Array.isArray(appState.remoteApprovals) ? appState.remoteApprovals : [];
    const channels = (Array.isArray(appState.peers) ? appState.peers : []).filter(p => p.kind === 'space');
    const devices = (Array.isArray(appState.peers) ? appState.peers : []).filter(p => p.kind === 'person');
    const minted = appState.mintedAgentToken || null;
    const cliTab = appState.agentCliClient || 'claude';
    const activeCount = agents.filter(a => !a.revokedAt && (!a.expiresAt || a.expiresAt > Date.now())).length;
    const totalPending = approvals.length + remoteApprovals.length;

    const clients = [
      ['claude', 'Claude'],
      ['cursor', 'Cursor'],
      ['codex', 'Codex'],
      ['gemini', 'Gemini'],
      ['cli', 'CLI'],
    ];
    const snippetText = buildClientSnippet(cliTab, minted);
    const snippetHint = !appState.coreConnected
      ? 'Abrí la app de Vía en la computadora donde corre el agente para generar el token.'
      : minted ? 'Este equipo no puede iniciar el servidor MCP: generá el token en la app de Vía de la computadora donde corre el agente.'
        : 'Generá un token arriba: el comando para el cliente aparece acá.';

    const pendingLocalHtml = approvals.map(ap => `
      <div class="v2-setting-line v2-agent-hitl-row">
        <div>
          <strong>${esc(ap.label || ap.action || 'Operación de agente')}</strong>
          <small>${esc((ap.details || []).join(' · ') || 'Revisión requerida')}</small>
        </div>
        <div class="v2-agent-actions-inline">
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-agent-reject="${esc(ap.id)}">Rechazar</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-agent-approve="${esc(ap.id)}">Aprobar</button>
        </div>
      </div>`).join('');

    const pendingRemoteHtml = remoteApprovals.map(ap => `
      <div class="v2-setting-line v2-agent-hitl-row">
        <div>
          <strong>${esc(ap.label || ap.action || 'Operación remota')} <span class="v2-unscheduled-badge">Desde ${esc(ap.originPeerName || 'otro equipo')}</span></strong>
          <small>${esc((ap.details || []).join(' · ') || 'Confirmación remota Ed25519 requerida')}</small>
        </div>
        <div class="v2-agent-actions-inline">
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-remote-reject="${esc(ap.originPeerId)}::${esc(ap.id)}">Rechazar</button>
          <button type="button" class="v2-btn v2-btn-accent v2-btn-sm" data-v2-remote-approve="${esc(ap.originPeerId)}::${esc(ap.id)}">Aprobar</button>
        </div>
      </div>`).join('');

    const agentsHtml = agents.length ? agents.map(ag => {
      const st = formatAgentStatus(ag);
      const expText = ag.expiresAt ? `Vence ${new Date(ag.expiresAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : 'Sin vencimiento';
      return `
        <div class="v2-setting-line">
          <div>
            <strong>${esc(ag.name || 'Integración MCP')} <span class="v2-unscheduled-badge ${st.cls === 'is-live' ? 'v2-badge-ok' : ''}">${st.label}</span></strong>
            <small>${ag.role ? `${esc(ROLE_LABELS[ag.role] || ag.role)} · ` : ''}${esc(summarizeScopes(ag))} · ${esc(expText)} · ${esc(String(ag.requestsPerMinute || 120))} solicitudes/min</small>
          </div>
          <div class="v2-agent-actions-inline">
            ${st.cls === 'is-live' ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-agent-revoke="${esc(ag.id)}">Revocar</button>` : ''}
          </div>
        </div>${st.cls === 'is-live' ? renderAgentChannels(ag, channels, esc) : ''}`;
    }).join('') : `
      <div class="v2-setting-line">
        <div><strong>Sin agentes MCP vinculados todavía</strong><small>Generá arriba una credencial con TTL (1 semana o sin vencimiento) para operar este equipo.</small></div>
      </div>`;

    const approversHtml = appState.coreConnected && devices.length ? `
      <div class="v2-setting-line" style="flex-direction:column;align-items:stretch;gap:8px;">
        <div><strong>Equipos aprobadores remotos</strong><small>Los equipos propios que marques pueden aprobar a distancia, con firma Ed25519, lo que piden los agentes de este equipo.</small></div>
        ${devices.slice(0, 8).map(dev => `
          <div class="v2-setting-line v2-agent-ledger-row">
            <div>
              <strong>${esc(dev.name || 'Equipo vinculado')}</strong>
              <small>${dev.canApproveRemote ? 'Autorizado para aprobar operaciones HITL remotas' : 'Sin permisos de aprobación remota'}</small>
            </div>
            <button type="button" class="v2-btn ${dev.canApproveRemote ? 'v2-btn-accent' : 'v2-btn-ghost'} v2-btn-sm" data-v2-peer-approver="${esc(dev.id)}" data-v2-peer-approver-next="${dev.canApproveRemote ? '0' : '1'}">${dev.canApproveRemote ? 'Aprobador ✓' : 'Autorizar'}</button>
          </div>
        `).join('')}
      </div>` : '';

    const ledger = appState.hitlLedger;
    const ledgerLabel = e => e.kind === 'decision' ? 'Respondida'
      : `${e.decision === 'rejected' ? '✕ Rechazada' : '✓ Aprobada'}${e.kind === 'remote-approval' ? ' a distancia' : ''}`;
    const ledgerRows = (ledger?.entries || []).slice(0, 12).map(e => `
      <div class="v2-setting-line v2-agent-ledger-row">
        <div>
          <strong>#${esc(String(e.seq))} · ${esc(ledgerLabel(e))} · ${esc(e.detail || e.action)}</strong>
          <small>${esc(e.agentName || 'Agente')}${e.verified2fa ? ' · Con segundo factor' : ''}${e.signed ? '' : ' · Registro anterior, sin firma verificable'}</small>
        </div>
        <small>${esc(String(e.at || '').slice(0, 16).replace('T', ' '))}</small>
      </div>`).join('');
    const ledgerNotes = ledger?.chainValid ? [
      ledger.legacy ? `${ledger.legacy} registro(s) anteriores se comprueban solo por hash` : '',
      ledger.otherKey ? `${ledger.otherKey} firmado(s) con otra clave (antes de recuperar la cuenta o copiados de otro equipo)` : '',
    ].filter(Boolean).join(' · ') : '';
    const ledgerHtml = ledger ? `
        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Registro firmado de decisiones</h2>
              <p>Aprobaciones, rechazos y respuestas a tarjetas de decisión, encadenadas y firmadas con la clave de este equipo · ${esc(String(ledger.total || 0))} registro(s)${ledgerNotes ? ` · ${esc(ledgerNotes)}` : ''}</p>
            </div>
            <span class="v2-unscheduled-badge ${ledger.chainValid ? 'v2-badge-ok' : 'v2-badge-warn'}">${ledger.chainValid ? 'Cadena íntegra ✓' : `Alterado en #${esc(String(ledger.brokenAt || '?'))}`}</span>
          </div>
          ${ledgerRows || '<div class="v2-setting-line"><div><strong>Sin registros aún</strong><small>Cada aprobación, rechazo o respuesta a una tarjeta de decisión queda acá, firmada por este equipo.</small></div></div>'}
        </article>` : '';

    return `
      <section class="v2-agents-page">
        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Agentes, MCP y Aprobaciones HITL</h2>
              <p>${mcp ? `Servidor MCP local activo · ${activeCount} agente(s) · ${channels.length} canal(es)` : 'Servidor MCP local: cada agente con su token, sus permisos y tu segundo factor para lo sensible'}</p>
            </div>
          </div>
          ${totalPending === 0 ? `<div class="v2-setting-line"><div><strong>Bandeja HITL al día</strong><small>No hay solicitudes pendientes de tus agentes.</small></div></div>` : ''}
          ${pendingLocalHtml}
          ${pendingRemoteHtml}
        </article>

        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Conectar agente (Claude, Cursor, Codex, Gemini)</h2>
              <p>El agente corre en esta computadora. Elegí qué puede hacer, cuántas solicitudes por minuto y por cuánto tiempo. Crear el token pide tu segundo factor.</p>
            </div>
          </div>
          <form id="v2-agent-mint-form" class="v2-agent-mint-grid">
            <label class="v2-agent-field">Nombre del agente
              <input type="text" name="name" class="v2-input" value="Claude Code" maxlength="48" required placeholder="Ej. Claude, Cursor, Codex">
            </label>
            <label class="v2-agent-field">Permisos
              <select name="role" class="v2-input">
                <option value="reader" selected>Lector (solo lectura)</option>
                <option value="editor">Editor (publica en canales)</option>
                <option value="operator">Operador (chats, canales, archivos y enlaces)</option>
              </select>
            </label>
            <label class="v2-agent-field">Límite de solicitudes
              <select name="requestsPerMinute" class="v2-input">
                <option value="30">30 por minuto</option>
                <option value="60">60 por minuto</option>
                <option value="120" selected>120 por minuto</option>
                <option value="300">300 por minuto</option>
              </select>
            </label>
            <label class="v2-agent-field">Vigencia (TTL)
              <select name="hours" class="v2-input">
                <option value="168" selected>7 días (1 semana)</option>
                <option value="0">Sin vencimiento (MCP permanente)</option>
                <option value="24">24 horas</option>
                <option value="8">8 horas</option>
                <option value="1">1 hora</option>
              </select>
            </label>
            <button type="submit" class="v2-btn v2-btn-accent v2-agent-mint-btn">Generar token y comando</button>
          </form>
          ${minted ? `
            <div class="v2-agent-token-banner">
              <div><strong>Token generado para ${esc(minted.name)}</strong> · <span style="color:#fbbf24;">Solo se muestra una vez</span> · Vigencia ${esc(minted.ttlLabel)} · ${esc(String(minted.requestsPerMinute || 120))} solicitudes/min</div>
              <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-v2-action="agent-hide-token">Ocultar token</button>
            </div>` : ''}
          <div class="v2-agent-cli-bar">
            <div class="v2-segmented" role="tablist" aria-label="Cliente MCP">
              ${clients.map(([k, lbl]) => `<button type="button" class="v2-seg-btn ${cliTab === k ? 'is-active' : ''}" data-v2-agent-cli-tab="${k}">${lbl}</button>`).join('')}
            </div>
            ${snippetText ? '<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-action="agent-copy-snippet">Copiar comando / JSON</button>' : ''}
          </div>
          ${snippetText ? `<pre id="v2-agent-cli-snippet" class="v2-agent-code">${esc(snippetText)}</pre>` : `<p class="v2-agent-snippet-hint"><small>${esc(snippetHint)}</small></p>`}
        </article>

        <article class="v2-bento-panel">
          <div class="v2-panel-head">
            <div>
              <h2>Agentes autorizados</h2>
              <p>Permisos y vigencia de cada agente, y los equipos propios que pueden aprobar a distancia.</p>
            </div>
          </div>
          ${agentsHtml}
          ${approversHtml}
        </article>
        ${ledgerHtml}
      </section>`;
  }

  window.ViaAgentsUi = {
    buildClientSnippet,
    renderAgentsCard,
    renderAgentsPage,
    renderTrustWindowLine,
    renderDecisionCard,
  };
})();
