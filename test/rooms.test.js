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
