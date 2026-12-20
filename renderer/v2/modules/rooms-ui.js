// Rooms ("salas") inside a channel, and an Assistant with its expert agents.
// Both are the same mechanism: messages carry an optional `room`; the sidebar nests rooms
// under their channel and the thread filters by the active room. An assistant channel
// (e.g. a team of AI agents) additionally sends `persona` on each message and a `roster` card with its
// team, so each expert becomes a room and the team gets its own panel.
(function () {
  const MAIN = '';
  // Approval codes: 6-hex (older) or 10-character base32. Anything else never gets buttons.
  const CODE_RE = /^(?:[0-9A-F]{6}|[A-Z2-7]{10})$/;

  const lastRosterCard = (list) => {
    for (let i = (list || []).length - 1; i >= 0; i -= 1) {
      if (list[i]?.card?.type === 'roster') return list[i].card;
    }
    return null;
  };
  const lastRoster = (list) => lastRosterCard(list)?.crew || (lastRosterCard(list) ? [] : null);

  // How the account already answered an approval card in this thread ('' = not yet): a later message of mine
  // "/aprobar CODE" or "/rechazar CODE" (from this or another of my devices).
  function approvalAnswer(list, m) {
    const code = m?.card?.code;
    if (!CODE_RE.test(code || '')) return '';
    const re = new RegExp(`^\\s*/(aprobar|rechazar)\\s+${code}\\b`, 'i');
    for (let i = (list || []).indexOf(m) + 1; i > 0 && i < list.length; i += 1) {
      const x = list[i];
      if (x?.dir !== 'out') continue;
      const hit = String(x.text || '').match(re);
      if (hit) return hit[1].toLowerCase() === 'aprobar' ? '✅ Aprobaste' : '❌ Rechazaste';
    }
    return '';
  }

  // Summary of a channel's rooms. Returns null when the channel has none.
  function info(peer, list = []) {
    if (!peer || (peer.kind !== 'space' && peer.kind !== 'channel')) return null;
    const roster = lastRoster(list);
    const personas = new Map();
    for (const m of list) if (m?.persona?.id && !personas.has(m.persona.id)) personas.set(m.persona.id, m.persona);
    const isAssistant = Boolean(roster) || personas.size > 0;

    const rooms = new Map();
    const add = (id, data) => { if (id && !rooms.has(id)) rooms.set(id, { id, count: 0, lastTime: '', preview: '', _at: 0, ...data }); };
    let advisor = null;
    if (isAssistant) {
      for (const p of roster || []) {
        if (p.coordinates) { advisor = p; continue; }
        add(p.id, { name: p.name, persona: p });
      }
      for (const p of personas.values()) {
        if (p.coordinates) { advisor = advisor || p; continue; }
        add(p.id, { name: p.name, persona: p, gone: Boolean(roster) });
      }
    } else {
      for (const r of peer.rooms || []) add(r.id, { name: r.name, topic: r.topic || '' });
    }
    for (const m of list) if (m?.room) add(m.room, { name: m.room });
    if (!rooms.size && !isAssistant) return null;

    const mainState = { lastDir: '', _at: 0, lastTime: '', preview: '' };
    for (const m of list) {
      if (!visible(m)) continue;
      const target = rooms.get(m.room) || (isAssistant && rooms.get(m.persona?.id));
      if (!target) {
        if (isAssistant && (m._at || 0) >= mainState._at) Object.assign(mainState, { lastDir: m.dir || '', _at: m._at || 0, lastTime: m.time || '', preview: String(m.card?.question || m.card?.title || m.text || '').replace(/[*`#>_-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) });
        continue;
      }
      if ((m._at || 0) >= (target._dirAt || 0)) { target._dirAt = m._at || 0; target.lastDir = m.dir || ''; }
      target.count += 1;
      if ((m._at || 0) >= target._at) {
        target._at = m._at || 0;
        target.lastTime = m.time || '';
        target.preview = String(m.card?.question || m.card?.title || m.text || '').replace(/[*`#>_-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
      }
    }
    const pending = isAssistant ? list.filter(m => m?.card?.type === 'approval' && !(m.card.expiresAt && m.card.expiresAt < Date.now()) && !approvalAnswer(list, m)) : [];
    return {
      kind: isAssistant ? 'assistant' : 'channel',
      main: { id: MAIN, name: isAssistant ? (advisor?.name || 'Asesor') : 'General', persona: advisor, ...mainState, working: isWorking(mainState) },
      rooms: [...rooms.values()].map(r => Object.assign(r, { working: isWorking({ lastDir: r.lastDir, _at: r._dirAt }) })).sort((a, b) => Number(Boolean(a.gone)) - Number(Boolean(b.gone)) || (b._at - a._at) || a.name.localeCompare(b.name)),
      roster: roster || [...personas.values()],
      billing: lastRosterCard(list)?.billing || '',
      pending,
    };
  }

  // The user wrote last (in the last 20 min) and nobody answered yet: the agent is on it.
  function isWorking(r) {
    return r?.lastDir === 'out' && (!r._at || Date.now() - r._at < 20 * 60_000);
  }

  // Roster cards are panel state, never conversation bubbles.
  function visible(m) {
    return m?.card?.type !== 'roster';
  }

  function inRoom(m, roomId, inf) {
    if (!visible(m)) return false;
    if (!inf || roomId === undefined) return true;
    if (roomId === MAIN) return !m.room;
    return m.room === roomId || (inf.kind === 'assistant' && m.persona?.id === roomId);
  }

  const levelLabel = { T0: 'solo lectura', T1: 'edita', T2: 'edita + herramientas', T3: 'requiere aprobación' };

  // Agent avatars: a soft blob with eyes, shape/colour/gaze derived from the agent id (stable per agent).
  const BLOB_COLORS = ['#d5ff5f', '#34d399', '#3b82f6', '#f59e0b', '#f472b6', '#a78bfa', '#22d3ee', '#fb7185', '#9ca3af', '#84cc16'];
  const BLOB_SHAPES = [
    'M50 6C76 6 94 24 94 50S76 94 50 94 6 76 6 50 24 6 50 6Z',
    'M52 5C80 7 96 30 92 56 88 82 64 97 40 92 16 87 3 66 7 42 11 18 28 3 52 5Z',
    'M47 4C70 2 92 18 95 44 98 70 80 95 52 96 24 97 4 78 5 50 6 26 24 6 47 4Z',
    'M50 8C70 4 90 16 94 38 98 60 90 86 64 93 38 100 10 86 6 60 2 34 26 12 50 8Z',
    'M30 10C46 2 72 4 86 18 100 34 98 64 84 80 70 96 38 98 22 86 6 74 2 50 8 34 12 22 20 15 30 10Z',
    'M50 3C62 3 70 14 80 22 92 32 97 48 92 66 86 86 68 97 48 96 26 95 8 82 5 60 2 40 14 26 28 16 36 10 42 3 50 3Z',
    'M20 30C20 12 40 4 52 12 62 2 84 8 88 28 98 46 96 74 78 88 60 100 30 98 14 82 2 68 4 44 20 30Z',
    'M50 2L60 14C78 12 94 26 94 48 94 76 74 96 48 96 22 96 6 76 6 50 6 28 22 14 40 14Z',
  ];
  const hash = (v) => { let h = 2166136261; for (const c of String(v || '')) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };

  function blobSvg(p) {
    const h = hash(p?.id || p?.name);
    const color = p?.coordinates ? '#d5ff5f' : BLOB_COLORS[h % BLOB_COLORS.length];
    const shape = BLOB_SHAPES[(h >>> 4) % BLOB_SHAPES.length];
    const gx = [-3, 0, 3][(h >>> 8) % 3];
    const gy = [-2, 0, 2][(h >>> 10) % 3];
    const eye = (x) => `<ellipse cx="${x}" cy="44" rx="8.5" ry="11" fill="#fff"/><circle cx="${x + gx}" cy="${45 + gy}" r="4.6" fill="#0b0f0c"/>`;
    const mark = p?.coordinates ? '<path d="M50 66l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#0b0f0c" opacity=".75"/>' : '';
    const tilt = ((h >>> 13) % 31) - 15;
    return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${shape}" fill="${color}" transform="rotate(${tilt} 50 50)"/>${eye(37)}${eye(63)}${mark}</svg>`;
  }

  function personaAvatar(p, esc, extra = '') {
    return `<span class="v2-persona-av is-blob ${p?.coordinates ? 'is-advisor' : ''} ${p?.ephemeral ? 'is-ephemeral' : ''} ${extra}" aria-hidden="true">${blobSvg(p)}</span>`;
  }

  // Team view: replaces the chats column while an assistant channel is open.
  // Header = team name; then the advisor and one row per agent (Dots-style list).
  function teamPaneHtml(peer, inf, activeRoomId, esc, icons = {}) {
    const agents = inf.rooms.filter(r => r.persona && !r.gone);
    const row = (id, p, name, sub, time, working) => `
      <button type="button" class="v2-contact-card v2-team-card ${activeRoomId === id ? 'is-active' : ''}" data-v2-select-room="${esc(peer.id)}" data-v2-room="${esc(id)}">
        <div class="v2-team-blob">${personaAvatar(p, esc)}${working ? '<span class="v2-team-working" aria-label="Trabajando"></span>' : ''}</div>
        <div class="v2-contact-meta">
          <div class="v2-contact-top">
            <div class="v2-contact-name-wrap"><strong>${esc(name)}</strong></div>
            <time>${esc(time || '')}</time>
          </div>
          <div class="v2-contact-sub"><span>${working ? 'Trabajando…' : esc(sub)}</span></div>
        </div>
      </button>`;
    const adv = inf.main.persona || { name: inf.main.name, coordinates: true, id: 'asesor' };
    const n = agents.length;
    return `
      <div class="v2-contacts-head">
        <div class="v2-contacts-title-row">
          <div class="v2-team-title">
            <button type="button" class="v2-icon-sm" data-v2-action="team-back" title="Volver a chats" aria-label="Volver a chats">${icons.back || '‹'}</button>
            <h2>${esc(peer.name)}</h2>
          </div>
          <div class="v2-contacts-icon-bar" role="group" aria-label="Acciones del equipo">
            <button type="button" class="v2-icon-sm is-accent" data-v2-action="new-agent" data-v2-peer="${esc(peer.id)}" title="Nuevo agente" aria-label="Nuevo agente">${icons.plus || '+'}</button>
            <button type="button" class="v2-icon-sm" data-v2-action="open-crew-panel" title="Equipo y actividad" aria-label="Equipo y actividad">${icons.sliders || '⚙︎'}</button>
          </div>
        </div>
        <p class="v2-team-sub">${n ? `${n} ${n === 1 ? 'agente' : 'agentes'}` : 'Sin agentes todavía'}</p>
        ${inf.pending.length ? `<button type="button" class="v2-team-pending" data-v2-action="open-crew-panel"><span class="v2-unread-pill">${inf.pending.length}</span> ${inf.pending.length === 1 ? 'Una acción espera tu aprobación' : 'Acciones esperan tu aprobación'}</button>` : ''}
      </div>
      <div class="v2-contact-list" id="v2-contact-list">
        ${row(MAIN, adv, inf.main.name, inf.main.preview || 'Contale qué necesitás', inf.main.lastTime, inf.main.working)}
        ${n ? '<div class="v2-team-sep">Agentes</div>' : ''}
        ${agents.map(r => row(r.id, r.persona, r.name, r.preview || r.persona.role || '', r.lastTime, r.working)).join('')}
      </div>`;
  }

  function sidebarHtml(peer, inf, activeRoomId, isActivePeer, esc, newRoomOpen = false) {
    if (!inf) return '';
    const unit = inf.kind === 'assistant' ? 'expertos' : 'salas';
    if (!isActivePeer) {
      return inf.rooms.length ? `<div class="v2-room-collapsed" aria-hidden="true">${inf.rooms.length} ${unit}${inf.pending.length ? ` · ${inf.pending.length} por aprobar` : ''}</div>` : '';
    }
    const row = (id, name, sub, time, icon, extraClass = '') => `
      <button type="button" class="v2-room-row ${activeRoomId === id ? 'is-active' : ''} ${extraClass}" data-v2-select-room="${esc(peer.id)}" data-v2-room="${esc(id)}">
        ${icon}
        <span class="v2-room-copy"><strong>${esc(name)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
        ${time ? `<time>${esc(time)}</time>` : ''}
      </button>`;
    const mainIcon = inf.kind === 'assistant' ? personaAvatar(inf.main.persona || { name: inf.main.name, coordinates: true }, esc) : '<span class="v2-room-hash" aria-hidden="true">#</span>';
    const rows = [row(MAIN, inf.main.name, inf.kind === 'assistant' ? 'Puerta de entrada · delega y arma el equipo' : 'Conversación principal', '', mainIcon)];
    // Assistants: only experts in use (or created on demand) get a row; the full team lives in "Equipo".
    const shown = inf.kind === 'assistant'
      ? inf.rooms.filter(r => r.count > 0 || r.id === activeRoomId || r.persona?.ephemeral || (r.persona?.origin && r.persona.origin !== 'catalogo'))
      : inf.rooms;
    const hidden = inf.rooms.length - shown.length;
    for (const r of shown) {
      const p = r.persona;
      const sub = p ? [p.role, p.ephemeral ? 'efímero' : '', r.gone ? 'ya no está en el equipo' : ''].filter(Boolean).join(' · ') : (r.preview || r.topic || '');
      const icon = p ? personaAvatar(p, esc) : '<span class="v2-room-hash" aria-hidden="true">#</span>';
      rows.push(row(r.id, r.name, sub, r.lastTime, icon, r.gone ? 'is-gone' : ''));
    }
    const tools = inf.kind === 'assistant'
      ? `<button type="button" class="v2-room-tool" data-v2-action="open-crew-panel">Equipo · ${inf.rooms.length}${hidden ? ` (${hidden} sin usar)` : ''}${inf.pending.length ? ` <span class="v2-unread-pill">${inf.pending.length}</span>` : ''}</button>`
      : (!peer.remote
        ? (newRoomOpen
          ? `<form class="v2-new-room-form" data-v2-peer="${esc(peer.id)}"><input type="text" maxlength="40" placeholder="Nombre de la sala" aria-label="Nombre de la sala" required><button type="submit" class="v2-btn v2-btn-accent">Crear</button></form>`
          : '<button type="button" class="v2-room-tool" data-v2-action="new-room">+ Nueva sala</button>')
        : '');
    return `<div class="v2-room-tree" role="group" aria-label="${inf.kind === 'assistant' ? 'Asistente y expertos' : 'Salas del canal'}">${rows.join('')}${tools ? `<div class="v2-room-tools">${tools}</div>` : ''}</div>`;
  }

  function collapsedCountLabel(inf) {
    if (!inf || !inf.rooms.length) return '';
    return `${inf.rooms.length} ${inf.kind === 'assistant' ? 'expertos' : 'salas'}`;
  }

  // Author line for a message that came from an assistant persona.
  function authorHtml(m, esc) {
    const p = m?.persona;
    if (!p) return '';
    return `<div class="v2-msg-author v2-persona-line">${personaAvatar(p, esc, 'is-sm')}<strong>${esc(p.name)}</strong></div>`;
  }

  // Agent activity ("creé un agente", "corriendo tests") is a quiet system line, not a bubble.
  function noticeLineHtml(m, esc) {
    const c = m.card || {};
    return `<div class="v2-crew-sysline" role="status">${m.persona ? personaAvatar(m.persona, esc, 'is-xs') : ''}<span>${esc(c.title || '')}</span></div>`;
  }

  // Approval card buttons only on this account's own devices: a channel this device hosts or mirrors (another device
  // of the account hosts it), never a channel joined from someone else, and never a card a member wrote.
  function canAnswerApproval(peer, m) {
    if (!peer || (peer.kind !== 'space' && peer.kind !== 'channel')) return false;
    if (peer.remote && !peer.mirror) return false;
    const from = m?.authorId;
    if (from && (peer.members || []).some(x => x && !x.isSelf && (x.id === from || x.peerId === from))) return false;
    return true;
  }

  // "vence en 9 min" / "vence en 0:42"; '' once past.
  function expiresLabel(at, now = Date.now()) {
    const left = Math.floor((Number(at) - now) / 1000);
    if (!Number.isFinite(left) || left <= 0) return '';
    if (left < 120) return `vence en ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return `vence en ${Math.ceil(left / 60)} min`;
  }

  // The 6-hex hash of what the card shows (task and context, as displayed): Aprobar/Rechazar send it with the code so
  // the assistant can refuse an answer given to a card that is not its own (another local agent reusing a real code
  // with harmless text). sha256 of JSON.stringify([task, context]) — the array keeps text from moving between the two.
  async function approvalHash(card) {
    const shown = JSON.stringify([String(card?.task || '').slice(0, 4000), String(card?.context || '').slice(0, 2000)]);
    const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(shown));
    return [...new Uint8Array(buf)].slice(0, 3).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Long enough that it may not fit the reading box: Aprobar waits until it was read to the end (or "Ver todo").
  const approvalIsLong = (c) => {
    const text = `${c.context || ''}\n${c.task || ''}`;
    return text.length > 420 || text.split('\n').length > 10;
  };

  // An assistant asks the owner to approve an action: what, who asked, what it may touch, the risks and the exact
  // text it continues from and will run, always visible. Aprobar / Rechazar send "/aprobar CODE #hash" /
  // "/rechazar CODE #hash" from the account (Aprobar after the biometric check).
  // opts: { canAnswer, strongAuth, read, expanded, answered }
  //   strongAuth: this screen can check identity with biometrics (desktop app, Android); a browser only confirms.
  //   read: the reading box was scrolled to its end (or fits); expanded: "Ver todo" was tapped.
  function approvalHtml(m, esc, peerId, doneCodes, opts) {
    const c = m.card;
    const cap = (v, n) => String(v || '').slice(0, n);
    const expired = c.expiresAt && c.expiresAt < Date.now();
    const done = doneCodes?.get?.(c.code) || opts.answered || '';
    const closed = Boolean(expired || done);
    const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).map(x => cap(x, 160)).filter(Boolean);
    const tools = list(c.tools, 16), folders = list(c.folders, 12), risks = list(c.risks, 6);
    const fact = (label, value) => (value ? `<div class="v2-appr-fact"><dt>${label}</dt><dd>${value}</dd></div>` : '');
    const facts = [
      fact('Lo pidió', esc(cap(c.requester, 160))),
      fact('Puede', tools.map(esc).join(', ')),
      fact('Carpetas', folders.map(f => `<span class="v2-appr-path">${esc(f)}</span>`).join('')),
      fact('Presupuesto', esc([cap(c.budget, 60), cap(c.model, 40)].filter(Boolean).join(' · '))),
    ].join('');
    const task = cap(c.task, 4000);
    const context = cap(c.context, 2000);
    const truncated = c.truncated === true || String(c.task || '').length > 4000 || String(c.context || '').length > 2000;
    const long = approvalIsLong({ task, context });
    const expanded = Boolean(opts.expanded);
    const read = !long || expanded || Boolean(opts.read);
    const timer = !closed && c.expiresAt ? expiresLabel(c.expiresAt) : '';
    const code = esc(c.code);
    const reject = `<button type="button" class="v2-btn is-danger" data-v2-appr-reject="${code}" data-v2-appr-msg="${esc(m.id || '')}" data-v2-crew-peer="${esc(peerId)}">Rechazar</button>`;
    let foot;
    if (done) foot = `<div class="v2-crew-card-state">${esc(done)}</div>`;
    else if (expired) foot = '<div class="v2-crew-card-state">Venció sin respuesta</div>';
    else if (!opts.canAnswer || !CODE_RE.test(c.code || '')) foot = '<div class="v2-crew-card-state">Solo el dueño de la cuenta puede aprobar esto.</div>';
    else if (truncated) {
      foot = `<div class="v2-crew-card-state">Muy largo para aprobar con un toque: revisalo en la terminal y aprobalo ahí.</div>
        <div class="v2-crew-card-actions v2-appr-actions">${reject}</div>`;
    } else if (c.tier === 'T3' && !opts.strongAuth) {
      foot = `<div class="v2-crew-card-state">Acceso amplio: aprobalo desde la app de Vía en tu Mac o tu teléfono (con huella).</div>
        <div class="v2-crew-card-actions v2-appr-actions">${reject}</div>`;
    } else {
      foot = `${read ? '' : '<div class="v2-appr-hint" data-v2-appr-hint>Leé hasta el final para aprobar</div>'}
      <div class="v2-crew-card-actions v2-appr-actions">
        <button type="button" class="v2-btn v2-btn-accent" data-v2-appr-approve="${code}" data-v2-appr-msg="${esc(m.id || '')}" data-v2-crew-peer="${esc(peerId)}" data-v2-appr-title="${esc(cap(c.title, 160))}" ${read ? '' : 'disabled'}>Aprobar</button>
        ${reject}
      </div>`;
    }
    const body = [
      context ? `<span class="v2-appr-label">Sigue de su última respuesta</span><blockquote class="v2-appr-quote">${esc(context)}</blockquote>` : '',
      task ? `<span class="v2-appr-label">Encargo, texto exacto</span><blockquote class="v2-appr-quote">${esc(task)}</blockquote>` : '',
    ].join('');
    return `<div class="v2-crew-card is-approval v2-appr ${closed ? 'is-closed' : ''}" data-v2-appr-code="${code}">
      <div class="v2-appr-head">
        <span class="v2-appr-badge">Pide tu aprobación</span>
        ${timer ? `<span class="v2-appr-timer" data-v2-appr-expires="${Number(c.expiresAt)}">${timer}</span>` : ''}
      </div>
      <strong class="v2-appr-title">${esc(cap(c.title, 160) || 'Aprobación requerida')}</strong>
      ${facts ? `<dl class="v2-appr-facts">${facts}</dl>` : ''}
      ${risks.length ? `<div class="v2-appr-risks" role="note"><strong>Riesgos</strong><ul>${risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
      ${body ? `<div class="v2-appr-read ${long && !expanded ? 'is-scroll' : ''}" ${long && !read ? `data-v2-appr-read="${code}" tabindex="0"` : ''}>${body}</div>
        ${long && !expanded ? `<button type="button" class="v2-appr-more" data-v2-appr-more="${esc(m.id || '')}" data-v2-appr-code="${code}">Ver todo</button>` : ''}` : ''}
      ${foot}
    </div>`;
  }

  function cardHtml(m, esc, peerId, doneCodes) {
    const c = m?.card;
    if (!c) return '';
    if (c.type === 'approval') return approvalHtml(m, esc, peerId, doneCodes, arguments[5] || {});
    if (c.type === 'question') {
      const answered = Boolean(arguments[4]);
      const opts = (c.options || []).map((o, i) => c.multiple
        ? `<label class="v2-crew-q-opt"><input type="checkbox" value="${esc(o)}"> ${esc(o)}</label>`
        : `<button type="button" class="v2-crew-q-row" data-v2-crew-answer="${esc(o)}" data-v2-crew-peer="${esc(peerId)}" data-v2-room="${esc(c.room || '')}"><span>${esc(o)}</span>${i === 0 && (c.options || []).length > 1 ? '<em>Recomendada</em>' : ''}</button>`).join('');
      return `<div class="v2-crew-card is-question ${answered ? 'is-closed' : ''}">
        <div class="v2-crew-card-head"><span aria-hidden="true">❓</span><strong>${esc(c.question)}</strong></div>
        ${answered ? `<div class="v2-crew-card-state">Respondiste: <strong>${esc(String(arguments[4]).slice(0, 120))}</strong></div>` : `
          <div class="v2-crew-q-list ${c.multiple ? 'is-multi' : ''}">${opts}
            ${c.multiple ? `<button type="button" class="v2-btn v2-btn-accent" data-v2-crew-answer-multi="1" data-v2-crew-peer="${esc(peerId)}" data-v2-room="${esc(c.room || '')}">Responder</button>` : ''}
          </div>
          <small class="v2-crew-q-hint">…o escribí tu respuesta abajo.</small>`}
      </div>`;
    }
    if (c.type === 'notice') {
      return `<div class="v2-crew-card is-notice"><span aria-hidden="true">${esc(c.icon || '✨')}</span><span>${esc(c.title || '')}</span></div>`;
    }
    return '';
  }

  // Team panel (opened from the header or the sidebar "Equipo" button).
  function crewPanelHtml(peer, inf, esc, opts = {}) {
    const money = (v) => (Number.isFinite(v) ? `USD ${v.toFixed(2)}` : '');
    const sub = inf.billing !== 'api';
    const can = { T0: 'Consulta y lee', T1: 'Puede editar archivos', T2: 'Edita, compila y prueba', T3: 'Acceso amplio · pide aprobación' };
    const card = (p, isAdvisor = false) => {
      const over = Number.isFinite(p.spentUsd) && Number.isFinite(p.budgetUsd) && p.budgetUsd > 0 && p.spentUsd >= p.budgetUsd;
      const pct = Number.isFinite(p.spentUsd) && p.budgetUsd > 0 ? Math.min(100, Math.round((p.spentUsd / p.budgetUsd) * 100)) : null;
      const meta = [can[p.level], p.ephemeral ? 'Temporal' : ''].filter(Boolean).join(' · ');
      return `<div class="v2-crew-member">
        <div class="v2-team-blob">${personaAvatar(p, esc)}</div>
        <div class="v2-crew-member-copy">
          <strong>${esc(p.name)}</strong>
          <small>${esc(p.role || '')}</small>
          ${meta ? `<small class="v2-crew-meta">${esc(meta)}</small>` : ''}
          ${pct !== null ? `<div class="v2-crew-usage ${over ? 'is-over' : ''}" title="${sub ? 'Consumo de hoy, equivalente a precio de API (no se cobra)' : 'Gasto de hoy'}"><span style="width:${pct}%"></span></div><small class="v2-crew-meta">${sub ? '≈ ' : ''}${money(p.spentUsd)} hoy${over ? (sub ? ' · pasó su tope (solo aviso)' : ' · llegó al tope') : ''}</small>` : ''}
          ${Array.isArray(p.commands) && p.commands.length ? `<div class="v2-crew-commands">${p.commands.map(c => `<button type="button" class="v2-agent-prompt is-chip" data-v2-crew-fill="/${esc(c)} " data-v2-crew-peer="${esc(peer.id)}" data-v2-room="${isAdvisor ? '' : esc(p.id)}">/${esc(c)}</button>`).join('')}</div>` : ''}
          <div class="v2-crew-member-actions">
            ${isAdvisor ? '' : `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-select-room="${esc(peer.id)}" data-v2-room="${esc(p.id)}" data-v2-close-dialog="1">Abrir</button>`}
            ${p.ephemeral ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm" data-v2-crew-cmd="/persistir ${esc(p.id)}" data-v2-crew-peer="${esc(peer.id)}">Conservar</button>` : ''}
            ${!isAdvisor && p.origin && p.origin !== 'catalogo' ? `<button type="button" class="v2-btn v2-btn-glass v2-btn-sm is-danger" data-v2-crew-cmd="/descartar ${esc(p.id)}" data-v2-crew-peer="${esc(peer.id)}">Quitar</button>` : ''}
          </div>
        </div>
      </div>`;
    };
    const advisor = inf.roster.find(p => p.coordinates);
    const others = inf.roster.filter(p => !p.coordinates);
    const pend = inf.pending.length
      ? `<section class="v2-crew-section"><h4>Pendientes de aprobación</h4>${inf.pending.map(m => cardHtml(m, esc, peer.id, null, '', { canAnswer: canAnswerApproval(peer, m), ...(opts.approval || {}), read: Boolean(opts.approval?.read?.has?.(m.card.code)) })).join('')}</section>` : '';
    const billing = inf.billing
      ? `<p class="v2-crew-billing ${sub ? '' : 'is-api'}">${sub ? '💳 Suscripción de Claude: los montos son lo que costaría a precio de API y no se cobran. Pasar el tope solo avisa.' : '💳 API: los montos se cobran por uso. Al llegar al tope el asistente se frena.'}</p>` : '';
    return `<div class="v2-crew-panel">
      ${billing}
      ${pend}
      ${advisor ? `<section class="v2-crew-section"><h4>Asesor</h4>${card(advisor, true)}</section>` : ''}
      <section class="v2-crew-section"><h4>Agentes</h4>${others.map(p => card(p)).join('') || '<p class="v2-crew-empty">Todavía no hay agentes. Pedile al asesor un encargo y arma el equipo.</p>'}</section>
      <section class="v2-crew-section"><h4>Actividad</h4>
        <div class="v2-crew-member-actions">
          <button type="button" class="v2-btn" data-v2-crew-cmd="/costos" data-v2-crew-peer="${esc(peer.id)}" data-v2-close-dialog="1">Consumo</button>
          <button type="button" class="v2-btn" data-v2-crew-cmd="/estado" data-v2-crew-peer="${esc(peer.id)}" data-v2-close-dialog="1">Estado</button>
          <button type="button" class="v2-btn" data-v2-crew-cmd="/registro 15" data-v2-crew-peer="${esc(peer.id)}" data-v2-close-dialog="1">Ver registro</button>
          <button type="button" class="v2-btn" data-v2-crew-cmd="/verificar" data-v2-crew-peer="${esc(peer.id)}" data-v2-close-dialog="1">Verificar registro</button>
          <button type="button" class="v2-btn" data-v2-crew-cmd="/memoria" data-v2-crew-peer="${esc(peer.id)}" data-v2-close-dialog="1">Ver memoria</button>
        </div>
      </section>
    </div>`;
  }

  function title(inf, roomId) {
    if (!inf || roomId === undefined || roomId === MAIN) return inf?.kind === 'assistant' ? inf.main.name : '';
    const r = inf.rooms.find(x => x.id === roomId);
    return r ? r.name : roomId;
  }

  window.ViaRoomsUi = { MAIN, info, teamPaneHtml, blobSvg, personaAvatar, noticeLineHtml, visible, inRoom, sidebarHtml, collapsedCountLabel, authorHtml, cardHtml, crewPanelHtml, title, canAnswerApproval, expiresLabel, approvalAnswer, approvalHash };
})();
