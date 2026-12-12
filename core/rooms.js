// Rooms ("salas") inside a channel and assistant personas/cards on messages.
// A room is a lightweight sub-thread: messages carry `room` and the UI filters by it, so rooms
// reuse the channel's existing encryption, permissions and P2P sync. Assistant channels
// (e.g. a team of AI agents) post messages with a `persona` (which expert spoke) and optional `card`
// (structured UI: approvals, roster). Everything here is sanitised: it comes from agents.

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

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
    if (!/^[0-9A-F]{6}$/.test(code)) return null;
    return {
      type: 'approval',
      code,
      title: str(c.title, 160),
      risks: (Array.isArray(c.risks) ? c.risks : []).slice(0, 6).map((r) => str(r, 100)).filter(Boolean),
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
