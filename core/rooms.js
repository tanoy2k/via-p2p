// Rooms ("salas") inside a channel and assistant personas/cards on messages.
// A room is a lightweight sub-thread: messages carry `room` and the UI filters by it, so rooms
// reuse the channel's existing encryption, permissions and P2P sync. Assistant channels
// (e.g. a team of AI agents) post messages with a `persona` (which expert spoke) and optional `card`
// (structured UI: approvals, roster). Everything here is sanitised: it comes from agents.

// Bidi overrides/isolates and zero-width marks can make agent text read differently than it is: always stripped.
const BIDI = /[\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const str = (v, max) => String(v ?? '').replace(BIDI, '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, max);
// Multi-line text (an approval's task): keeps line breaks and tabs, drops every other control character.
const block = (v, max) => String(v ?? '').replace(BIDI, '').replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
const strList = (v, n, max) => (Array.isArray(v) ? v : []).slice(0, n).map((x) => str(x, max)).filter(Boolean);
// Approval codes: the old 6-hex ones or a host's 10-character base32 (A–Z, 2–7).
const APPROVAL_CODE = /^(?:[0-9A-F]{6}|[A-Z2-7]{10})$/;

export const MAX_ROOMS = 30;

export function cleanRoomId(v) {
  const s = String(v ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  return s;
}

export function cleanRooms(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const r of list) {
    const name = str(r?.name, 40);
    const id = cleanRoomId(r?.id || name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, ...(r?.topic ? { topic: str(r.topic, 120) } : {}) });
    if (out.length >= MAX_ROOMS) break;
  }
  return out;
}

export function cleanPersona(p) {
  if (!p || typeof p !== 'object') return null;
  const id = cleanRoomId(p.id || p.name);
  const name = str(p.name, 40);
  if (!id || !name) return null;
  return {
    id,
    name,
    ...(p.role ? { role: str(p.role, 140) } : {}),
    ...(/^T[0-3]$/.test(p.level) ? { level: p.level } : {}),
    ...(p.model ? { model: str(p.model, 24) } : {}),
    ...(p.ephemeral ? { ephemeral: true } : {}),
    ...(p.coordinates ? { coordinates: true } : {}),
  };
}

const CARD_TYPES = new Set(['approval', 'roster', 'notice', 'question']);
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
const BILLING = new Set(['api', 'suscripcion']);

export function cleanCard(c) {
  if (!c || typeof c !== 'object' || !CARD_TYPES.has(c.type)) return null;
  if (c.type === 'approval') {
    const code = String(c.code || '').toUpperCase();
    if (!APPROVAL_CODE.test(code)) return null;
    // A task or context longer than the card holds is cut and flagged: the card then offers no one-tap Aprobar.
    const fullTask = block(c.task, 4001);
    const fullContext = block(c.context, 2001);
    const task = fullTask.slice(0, 4000);
    const context = fullContext.slice(0, 2000);
    const truncated = c.truncated === true || fullTask.length > 4000 || fullContext.length > 2000;
    const requester = str(c.requester, 160);
    const folders = strList(c.folders, 12, 160);
    const tools = strList(c.tools, 16, 80);
    const budget = str(c.budget, 60);
    const model = str(c.model, 40);
    return {
      type: 'approval',
      code,
      title: str(c.title, 160),
      risks: strList(c.risks, 6, 100),
      ...(requester ? { requester } : {}),
      ...(tools.length ? { tools } : {}),
      ...(folders.length ? { folders } : {}),
      ...(budget ? { budget } : {}),
      ...(model ? { model } : {}),
      ...(task ? { task } : {}),
      ...(context ? { context } : {}),
      ...(truncated ? { truncated: true } : {}),
      ...(/^T[0-3]$/.test(c.tier) ? { tier: c.tier } : {}),
      ...(Number.isFinite(c.expiresAt) ? { expiresAt: Number(c.expiresAt) } : {}),
    };
  }
  if (c.type === 'roster') {
    const crew = (Array.isArray(c.crew) ? c.crew : []).slice(0, 40).map((m) => {
      const persona = cleanPersona(m);
      if (!persona) return null;
      return {
        ...persona,
        ...(Number.isFinite(m.spentUsd) ? { spentUsd: Math.max(0, Number(m.spentUsd)) } : {}),
        ...(Number.isFinite(m.budgetUsd) ? { budgetUsd: Math.max(0, Number(m.budgetUsd)) } : {}),
        ...(m.origin ? { origin: str(m.origin, 40) } : {}),
        ...(EFFORTS.has(m.effort) ? { effort: m.effort } : {}),
        ...(Array.isArray(m.commands) ? { commands: m.commands.slice(0, 12).map((x) => String(x || '').toLowerCase()).filter((x) => /^[a-z0-9]{1,24}$/.test(x)) } : {}),
      };
    }).filter(Boolean);
    return { type: 'roster', crew, ...(BILLING.has(c.billing) ? { billing: c.billing } : {}) };
  }
  if (c.type === 'question') {
    // An agent asking the user to decide (human in the loop). The answer goes back to `room`.
    const question = str(c.question, 400);
    if (!question) return null;
    const options = (Array.isArray(c.options) ? c.options : []).slice(0, 6).map((o) => str(o, 100)).filter(Boolean);
    return { type: 'question', question, options, ...(c.multiple === true ? { multiple: true } : {}), room: cleanRoomId(c.room) };
  }
  return { type: 'notice', title: str(c.title, 160), ...(c.icon ? { icon: str(c.icon, 4) } : {}) };
}

// Optional message fields shared by every write path (owner, agent, remote peer).
export function messageExtras(p = {}) {
  const room = cleanRoomId(p.room);
  const persona = cleanPersona(p.persona);
  const card = cleanCard(p.card);
  return {
    ...(room ? { room } : {}),
    ...(persona ? { persona } : {}),
    ...(card ? { card } : {}),
  };
}
