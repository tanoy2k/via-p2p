import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { ViaCore } from '../core/service.js';
import { totp } from '../core/identity.js';
import { cleanCard, cleanPersona, cleanRooms, messageExtras } from '../core/rooms.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-rooms-'));
  const core = await new ViaCore({ directory, protect: text => Buffer.from(text), unprotect: data => data.toString(), discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  return core;
}
async function unlock(core) {
  const setup = await core.action('security.setup', {});
  return (await core.action('security.confirm', { code: totp(setup.secret).generate() })).approval;
}

test('rooms: sanitiza salas, personas y tarjetas que vienen de agentes', () => {
  assert.deepEqual(cleanRooms([{ name: 'Diseño UX' }, { name: 'diseño ux' }, { id: '', name: '' }]), [{ id: 'disenoux', name: 'Diseño UX' }]);
  assert.equal(cleanRooms(Array.from({ length: 50 }, (_, i) => ({ name: `s${i}` }))).length, 30);
  assert.deepEqual(cleanPersona({ id: 'Dev', name: 'Dev', level: 'T9', role: 'x'.repeat(500), evil: '<script>' }), { id: 'dev', name: 'Dev', role: 'x'.repeat(140) });
  assert.equal(cleanCard({ type: 'approval', code: 'nope' }), null);
  assert.equal(cleanCard({ type: 'html', body: '<img onerror>' }), null);
  assert.deepEqual(cleanCard({ type: 'approval', code: 'ab12cd', title: 't', risks: ['shell libre'] }), { type: 'approval', code: 'AB12CD', title: 't', risks: ['shell libre'] });
  assert.deepEqual(messageExtras({ room: '../../etc', persona: null }), { room: 'etc' });
});

test('rooms: un agente publica con persona, sala y tarjeta; el dueño crea salas y escribe en ellas', async t => {
  const core = await fixture(t); const auth = await unlock(core);
  const ch = await core.action('channel.create', { name: '@equipo#local' });
  const grant = await core.action('agent.create', { name: 'Equipo IA', channelIds: [ch.id], allowMessages: true, allowReadMessages: true }, auth);
  const agent = core.state.agents.find(a => a.id === grant.id);

  const sent = await core.agentAction(agent, 'send_message', {
    channelId: ch.id, text: 'PR revisado', room: 'dev',
    persona: { id: 'dev', name: 'Dev', level: 'T2', model: 'sonnet' },
    card: { type: 'roster', crew: [{ id: 'asesor', name: 'Asesor', coordinates: true }, { id: 'dev', name: 'Dev', spentUsd: 0.2, budgetUsd: 2 }] },
  });
  assert.equal(sent.room, 'dev');
  assert.equal(sent.persona.name, 'Dev');
  assert.equal(sent.card.crew.length, 2);
  const cardOnly = await core.agentAction(agent, 'send_message', { channelId: ch.id, card: { type: 'roster', crew: [] } });
  assert.equal(cardOnly.card.type, 'roster');
  await assert.rejects(core.agentAction(agent, 'send_message', { channelId: ch.id, card: { type: 'bogus' } }), /vacío/);

  await core.action('channel.update', { id: ch.id, rooms: [{ name: 'Ideas' }] });
  assert.deepEqual(core.channel(ch.id).rooms, [{ id: 'ideas', name: 'Ideas' }]);
  const mine = await core.action('message.send', { channelId: ch.id, text: 'hola sala', room: 'ideas' });
  assert.equal(core.state.messages.find(m => m.id === mine.id).room, 'ideas');

  const listed = await core.agentAction(agent, 'list_messages', { channelId: ch.id });
  assert.ok(listed.some(m => m.room === 'ideas' && m.text === 'hola sala'), 'the agent sees which room the user wrote in');
});

test('rooms-ui: arma expertos desde el roster y filtra el hilo por sala', async () => {
  const src = await fs.readFile(new URL('../renderer/v2/modules/rooms-ui.js', import.meta.url), 'utf8');
  const window = {};
  vm.runInNewContext(src, { window });
  const ui = window.ViaRoomsUi;
  const peer = { id: 'c1', kind: 'space', rooms: [] };
  const list = [
    { id: '1', text: 'hola', _at: 1 },
    { id: '2', text: 'te paso a Dev', persona: { id: 'asesor', name: 'Asesor', coordinates: true }, _at: 2 },
    { id: '3', text: 'PR ok', persona: { id: 'dev', name: 'Dev', level: 'T2' }, _at: 3 },
    { id: '4', text: 'directo a dev', room: 'dev', _at: 4 },
    { id: '5', card: { type: 'roster', crew: [{ id: 'asesor', name: 'Asesor', coordinates: true }, { id: 'dev', name: 'Dev' }, { id: 'chef', name: 'Chef', ephemeral: true }] }, _at: 5 },
    { id: '6', card: { type: 'approval', code: 'ABC123', title: 'Crear @infra' }, persona: { id: 'asesor', name: 'Asesor', coordinates: true }, _at: 6 },
  ];
  const inf = ui.info(peer, list);
  assert.equal(inf.kind, 'assistant');
  assert.equal(inf.main.name, 'Asesor');
  assert.deepEqual(JSON.parse(JSON.stringify(inf.rooms.map(r => r.id).sort())), ['chef', 'dev']);
  assert.equal(inf.pending.length, 1);
  const ids = (room) => JSON.parse(JSON.stringify(list.filter(m => ui.inRoom(m, room, inf)).map(m => m.id)));
  assert.deepEqual(ids(''), ['1', '2', '3', '6']); // main keeps the whole conversation with the Asesor (roster hidden)
  assert.deepEqual(ids('dev'), ['3', '4']); // Dev's room: what Dev did + what was said to Dev
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = ui.sidebarHtml(peer, inf, 'dev', true, esc);
  assert.match(html, /data-v2-room="dev"/);
  assert.match(html, /open-crew-panel/);
  const author = ui.authorHtml({ persona: { id: 'x', name: '<b>', ephemeral: true, level: 'T2', model: 'opus' } }, esc);
  assert.match(author, /&#60;b&#62;/);
  assert.doesNotMatch(author, /T2|opus/); // internal details never reach the conversation
  assert.match(ui.crewPanelHtml(peer, inf, esc), /\/persistir chef/);

  const plain = ui.info({ id: 'c2', kind: 'space', rooms: [{ id: 'ideas', name: 'Ideas' }] }, [{ id: 'a', text: 'x', room: 'ideas' }]);
  assert.equal(plain.kind, 'channel');
  assert.equal(plain.rooms[0].count, 1);
  assert.equal(ui.info({ id: 'c3', kind: 'space' }, [{ id: 'a', text: 'x' }]), null, 'channels without rooms stay flat');
});

test('roster card keeps billing, effort and command names, drops junk', async () => {
  const { cleanCard } = await import('../core/rooms.js');
  const c = cleanCard({ type: 'roster', billing: 'suscripcion', crew: [{ id: 'dev', name: 'Dev', effort: 'high', commands: ['tests', 'PR', '<x>', 'a'.repeat(40)] }, { id: 'x', name: 'X', effort: 'turbo' }] });
  assert.equal(c.billing, 'suscripcion');
  assert.equal(c.crew[0].effort, 'high');
  assert.deepEqual([...c.crew[0].commands], ['tests', 'pr']);
  assert.equal(c.crew[1].effort, undefined);
  assert.equal(cleanCard({ type: 'roster', billing: 'gratis', crew: [] }).billing, undefined);
});

test('question card (agent asks the user) keeps question, options and target room', async () => {
  const { cleanCard } = await import('../core/rooms.js');
  const c = cleanCard({ type: 'question', question: '¿Ejecuto este plan?', options: ['Ejecutar plan', 'Ajustar', '', 'x'.repeat(300)], room: 'Dev', extra: 'nope' });
  assert.equal(c.question, '¿Ejecuto este plan?');
  assert.equal(c.options.length, 3);
  assert.equal(c.room, 'dev');
  assert.equal(c.extra, undefined);
  assert.equal(cleanCard({ type: 'question', question: '' }), null);
});

test('approval card: base32 codes and the plain-Spanish fields, sanitised and capped', async () => {
  const { cleanCard } = await import('../core/rooms.js');
  const c = cleanCard({
    type: 'approval', code: 'upiimzukvi', title: 'Ejecutar @dev\u202e · nivel T2', requester: 'el dueño\u0007',
    tools: ['leer archivos', 'editar archivos\u200f', '', 'x'.repeat(200)], folders: ['~/proyectos/app', 7],
    budget: 'USD 2/día', model: 'sonnet', risks: ['escribe en disco'],
    task: 'Arreglá el test.\r\nDespués abrí el PR.\u0000\u2066oculto\u2069\n\n\n\n\n\nfin' + 'y'.repeat(5000),
    context: 'Plan: 1) tests', expiresAt: 123, agent: 'dev', taskHash: 'abc', extra: '<script>',
  });
  assert.equal(c.code, 'UPIIMZUKVI');
  assert.equal(c.title, 'Ejecutar @dev · nivel T2');
  assert.equal(c.requester, 'el dueño');
  assert.deepEqual([...c.tools], ['leer archivos', 'editar archivos', 'x'.repeat(80)]);
  assert.deepEqual([...c.folders], ['~/proyectos/app', '7']);
  assert.equal(c.budget, 'USD 2/día');
  assert.equal(c.model, 'sonnet');
  assert.equal(c.context, 'Plan: 1) tests');
  assert.ok(c.task.startsWith('Arreglá el test.\nDespués abrí el PR. oculto\n\n\nfin'), 'keeps line breaks, drops CR, control and bidi characters');
  assert.equal(c.task.length, 4000);
  assert.equal(c.expiresAt, 123);
  for (const k of ['agent', 'taskHash', 'extra']) assert.equal(c[k], undefined);
  // Codes: 6-hex or 10 base32 (A–Z, 2–7) only.
  for (const bad of ['UPIIMZUKV1', 'UPIIMZUKV', 'AB12C', '/aprobar X', 'UPIIMZUKVI ok']) assert.equal(cleanCard({ type: 'approval', code: bad }), null, bad);
  const bare = cleanCard({ type: 'approval', code: 'ABCDEFGH23', title: 't', tier: 'T9' });
  for (const k of ['task', 'tools', 'folders', 'requester', 'budget', 'model', 'context', 'truncated', 'tier']) assert.equal(bare[k], undefined, k);
  assert.equal(c.truncated, true, 'a task cut to fit is flagged');
  assert.equal(cleanCard({ type: 'approval', code: 'ABCDEFGH23', task: 'x'.repeat(4000), tier: 'T3' }).truncated, undefined, 'exactly 4000 fits');
  assert.equal(cleanCard({ type: 'approval', code: 'ABCDEFGH23', task: 'x', context: 'y'.repeat(2001) }).truncated, true);
  assert.equal(cleanCard({ type: 'approval', code: 'ABCDEFGH23', task: 'x', truncated: true }).truncated, true, 'the sender may flag it too');
  assert.equal(cleanCard({ type: 'approval', code: 'ABCDEFGH23', tier: 'T3' }).tier, 'T3');
});

test('approval card UI: Aprobar/Rechazar only on the account\'s own devices; elsewhere read-only', async () => {
  const src = await fs.readFile(new URL('../renderer/v2/modules/rooms-ui.js', import.meta.url), 'utf8');
  const window = {};
  vm.runInNewContext(src, { window, Date });
  const ui = window.ViaRoomsUi;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const card = { type: 'approval', code: 'UPIIMZUKVI', title: 'Crear @infra', requester: 'el dueño', tools: ['leer archivos', 'usar la terminal'], folders: ['~/app'], risks: ['shell libre'], task: 'Hacé <b>esto</b>', expiresAt: Date.now() + 9 * 60000 };
  const msg = { id: 'm1', authorId: 'agent-1', card, text: 'Pendiente de tu aprobación: Crear @infra' };
  const mine = { id: 'c1', kind: 'space', members: [] };
  const mirror = { id: 'c2', kind: 'space', remote: true, mirror: true, members: [{ id: 'bob', name: 'Bob' }] };
  const joined = { id: 'c3', kind: 'space', remote: true, members: [] };
  assert.equal(ui.canAnswerApproval(mine, msg), true, 'a channel this device hosts');
  assert.equal(ui.canAnswerApproval(mirror, msg), true, 'a channel another device of my account hosts');
  assert.equal(ui.canAnswerApproval(joined, msg), false, 'someone else\'s channel');
  assert.equal(ui.canAnswerApproval(mirror, { ...msg, authorId: 'bob' }), false, 'a card a member wrote');
  assert.equal(ui.canAnswerApproval({ id: 'd', kind: 'chat' }, msg), false, 'not in direct chats');

  const html = ui.cardHtml(msg, esc, 'c1', new Map(), '', { canAnswer: true, strongAuth: true });
  assert.match(html, /data-v2-appr-approve="UPIIMZUKVI"/);
  assert.match(html, /data-v2-appr-reject="UPIIMZUKVI"/);
  assert.match(html, />Aprobar</);
  assert.match(html, />Rechazar</);
  for (const t of ['Lo pidió', 'Puede', 'Carpetas', 'Riesgos', 'shell libre', 'usar la terminal', '~/app', 'vence en 9 min']) assert.ok(html.includes(t), t);
  assert.match(html, /Hacé &#60;b&#62;esto&#60;\/b&#62;/, 'the task text is escaped');
  const ro = ui.cardHtml(msg, esc, 'c3', new Map(), '', { canAnswer: false });
  assert.doesNotMatch(ro, /data-v2-appr-approve|data-v2-appr-reject/);
  assert.match(ro, /Solo el dueño/);
  assert.doesNotMatch(ui.cardHtml({ ...msg, card: { ...card, code: 'X Y' } }, esc, 'c1', new Map(), '', { canAnswer: true }), /data-v2-appr-approve/, 'a malformed code never gets buttons');
  assert.doesNotMatch(ui.cardHtml({ ...msg, card: { ...card, expiresAt: Date.now() - 1 } }, esc, 'c1', new Map(), '', { canAnswer: true }), /data-v2-appr-approve/);
  assert.match(ui.cardHtml(msg, esc, 'c1', new Map([['UPIIMZUKVI', '✅ Aprobaste']]), '', { canAnswer: true }), /✅ Aprobaste/);

  // Answered cards close (from this or another of my devices) and leave the pending list.
  const list = [msg, { id: 'm2', dir: 'out', text: '/rechazar upiimzukvi' }];
  assert.equal(ui.approvalAnswer(list, msg), '❌ Rechazaste');
  assert.equal(ui.approvalAnswer([msg, { id: 'm3', dir: 'in', text: '/aprobar UPIIMZUKVI' }], msg), '', 'only my own messages count');
  assert.equal(ui.info(mine, [{ id: 'r', card: { type: 'roster', crew: [] } }, ...list]).pending.length, 0);
  assert.equal(ui.expiresLabel(Date.now() + 42500), 'vence en 0:42');
  assert.equal(ui.expiresLabel(Date.now() - 1), '');
});

test('approval card: nothing approvable stays hidden (context open, long text read to the end, too long = no one-tap)', async () => {
  const src = await fs.readFile(new URL('../renderer/v2/modules/rooms-ui.js', import.meta.url), 'utf8');
  const window = {};
  vm.runInNewContext(src, { window, Date, globalThis, TextEncoder, Uint8Array });
  const ui = window.ViaRoomsUi;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const base = { type: 'approval', code: 'UPIIMZUKVI', title: 'Ejecutar @dev', expiresAt: Date.now() + 60000 };
  const view = (card, opts = {}) => ui.cardHtml({ id: 'm1', card: { ...base, ...card } }, esc, 'c1', new Map(), '', { canAnswer: true, strongAuth: true, ...opts });
  const approveBtn = (html) => html.match(/<button[^>]*data-v2-appr-approve[^>]*>/)?.[0] || '';

  // The context (for "Ejecutar plan", the plan itself) is shown, never behind a closed <details>.
  const plan = view({ task: 'Ejecutar plan', context: 'PLAN: borrar build/' });
  assert.doesNotMatch(plan, /<details/);
  assert.match(plan, /Sigue de su última respuesta<\/span><blockquote class="v2-appr-quote">PLAN: borrar build\//);
  assert.doesNotMatch(approveBtn(plan), /disabled/, 'a short text needs no extra step');
  assert.doesNotMatch(plan, /Leé hasta el final/);

  // A long text: all of it in a scroll box; Aprobar disabled until read to the end or "Ver todo".
  const longTask = Array.from({ length: 30 }, (_, i) => `paso ${i}`).join('\n') + '\nÚLTIMA LÍNEA';
  const long = view({ task: longTask });
  assert.ok(long.includes('ÚLTIMA LÍNEA'), 'the whole text is in the card');
  assert.match(long, /class="v2-appr-read is-scroll" data-v2-appr-read="UPIIMZUKVI"/);
  assert.match(approveBtn(long), /disabled/);
  assert.match(long, /Leé hasta el final para aprobar/);
  assert.match(long, /data-v2-appr-more="m1" data-v2-appr-code="UPIIMZUKVI">Ver todo/);
  for (const opts of [{ read: true }, { expanded: true }]) {
    const ok = view({ task: longTask }, opts);
    assert.doesNotMatch(approveBtn(ok), /disabled/, JSON.stringify(opts));
    assert.doesNotMatch(ok, /Leé hasta el final|data-v2-appr-read=/);
  }
  assert.doesNotMatch(view({ task: longTask }, { expanded: true }), /is-scroll|Ver todo/);

  // Cut to fit (the assistant's overflow): no one-tap Aprobar; Rechazar stays.
  for (const card of [{ task: 'x', truncated: true }, { task: 'x'.repeat(4001) }]) {
    const cut = view(card, { read: true });
    assert.equal(approveBtn(cut), '');
    assert.match(cut, /Muy largo para aprobar con un toque: revisalo en la terminal/);
    assert.match(cut, /data-v2-appr-reject="UPIIMZUKVI"/);
  }

  // Broad access (T3) from a browser, which only confirms: read-only plus Rechazar. With biometrics, one tap.
  const web = view({ task: 'x', tier: 'T3' }, { strongAuth: false });
  assert.equal(approveBtn(web), '');
  assert.match(web, /aprobalo desde la app de Vía en tu Mac o tu teléfono/);
  assert.notEqual(approveBtn(view({ task: 'x', tier: 'T3' })), '');
  assert.notEqual(approveBtn(view({ task: 'x', tier: 'T2' }, { strongAuth: false })), '', 'below T3 a browser confirmation is enough');

  // The hash of what is shown: sha256(JSON.stringify([task, context])) -> 6 hex, as the assistant computes it.
  const { createHash } = await import('node:crypto');
  const want = createHash('sha256').update(JSON.stringify(['Ejecutar plan', 'PLAN: borrar build/'])).digest('hex').slice(0, 6);
  assert.equal(await ui.approvalHash({ task: 'Ejecutar plan', context: 'PLAN: borrar build/' }), want);
  assert.notEqual(await ui.approvalHash({ task: 'Ejecutar planPLAN: borrar build/', context: '' }), want, 'text cannot move between task and context');
  assert.equal(await ui.approvalHash({ task: 'x' }), createHash('sha256').update(JSON.stringify(['x', ''])).digest('hex').slice(0, 6));
});
