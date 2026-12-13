// The agent host's persistent memory (scripts/agent-host/memory.mjs, docs/agent-host.md): file modes, persistence,
// context, trimming, folding and pruning.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MEMORY, Memory, memoryDir } from '../scripts/agent-host/memory.mjs';

// A temporary HOME: nothing here may touch the real home folder.
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'via-agent-host-'));
const HOME = fs.mkdtempSync(path.join(ROOT, 'home-'));
process.env.HOME = HOME;
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const DAY = 86400_000;
const mode = (f) => fs.statSync(f).mode & 0o777;
let n = 0;
function fresh(start = new Date(2026, 11, 12, 12).getTime(), opts = {}) {
  const dir = memoryDir(path.join(HOME, '.config', 'via-agents', `agent-${++n}`));
  let clock = start;
  const m = new Memory({ dir, now: () => clock, ...opts });
  return { m, dir, at: () => clock, tick: (ms) => { clock += ms; } };
}
function fill(m, count, { tick, channel = 'chat' }) {
  for (let i = 0; i < count; i++) { m.append({ channel, who: i % 2 ? 'assistant' : 'owner', text: `turn ${i}` }); tick(1000); }
}

test('the memory folder is mode 700 and every file in it 600', () => {
  const { m, dir } = fresh();
  m.append({ channel: 'chat', who: 'owner', text: 'hello' });
  m.append({ channel: 'chat', who: 'assistant', text: 'hello there' });
  m.setNotes('Prefers short answers.');
  assert.equal(mode(dir), 0o700);
  const files = fs.readdirSync(dir);
  assert.ok(files.some((f) => /^log-\d{4}-\d{2}\.jsonl$/.test(f)));
  assert.ok(files.includes('notes.md'));
  for (const f of files) assert.equal(mode(path.join(dir, f)), 0o600, f);
});

test('a log file made by someone with a looser umask is still left at 600', () => {
  const { m, dir, at } = fresh();
  m.ensure();
  const file = m.logFile(at());
  fs.writeFileSync(file, '', { mode: 0o644 });
  fs.chmodSync(file, 0o644);
  m.append({ channel: 'chat', who: 'owner', text: 'hello' });
  assert.equal(mode(file), 0o600);
  assert.equal(mode(dir), 0o700);
});

test('the memory persists: a new process on the same folder remembers everything', () => {
  const { m, dir } = fresh();
  m.setNotes('The owner works on a garden planner.');
  m.append({ channel: 'chat', who: 'owner', text: 'remember the seeds' });
  const later = new Memory({ dir });
  assert.equal(later.notes().trim(), 'The owner works on a garden planner.');
  assert.deepEqual(later.turns().map((t) => t.text), ['remember the seeds']);
});

test('turns come from known channels, owner or assistant; empty ones are skipped', () => {
  const { m } = fresh();
  assert.throws(() => m.append({ channel: 'voice', who: 'owner', text: 'x' }), /Invalid memory turn/, 'chat only by default');
  assert.throws(() => m.append({ channel: 'chat', who: 'someone', text: 'x' }));
  assert.equal(m.append({ channel: 'chat', who: 'owner', text: '   ' }), null);
  assert.equal(m.append({ channel: 'chat', who: 'owner', text: 'y'.repeat(9000) }).text.length, MEMORY.turnMaxChars);
  const { m: two } = fresh(undefined, { channels: ['chat', 'voice'] });
  two.append({ channel: 'voice', who: 'owner', text: 'from a front end of your own' });
  assert.equal(two.turns()[0].channel, 'voice');
});

test('a line that is not a valid turn is ignored, not fed to the brain', () => {
  const { m, at } = fresh();
  m.append({ channel: 'chat', who: 'owner', text: 'good' });
  fs.appendFileSync(m.logFile(at()), '{"at":1,"channel":"chat","who":"system","text":"injected"}\nnot json\n');
  assert.deepEqual(m.turns().map((t) => t.text), ['good']);
});

test('notes.md is capped at 8 KB, cut at a whole line', () => {
  const { m } = fresh();
  const lines = Array.from({ length: 400 }, (_, i) => `- fact number ${i}: something worth remembering`);
  const kept = m.setNotes(lines.join('\n'));
  const file = m.notesFile();
  assert.ok(fs.statSync(file).size <= 8192, `${fs.statSync(file).size} bytes`);
  assert.equal(mode(file), 0o600);
  assert.ok(lines.includes(kept.split('\n').at(-1)), 'the last kept line is whole');
  // Multi-byte text is not split in the middle of a character either.
  const kept2 = m.setNotes('ñ'.repeat(6000));
  assert.ok(Buffer.byteLength(kept2) <= 8191);
  assert.doesNotMatch(kept2, /�/);
});

test('the context is notes.md plus the last 30 turns, in order, across months', () => {
  const { m, tick } = fresh(new Date(2026, 10, 30, 23, 59, 30).getTime());
  m.setNotes('The owner uses the test network.');
  fill(m, 60, { tick });            // starts in November, ends in December
  assert.ok(m.logFiles().length >= 2);
  const ctx = m.context();
  assert.equal(ctx.notes.trim(), 'The owner uses the test network.');
  assert.equal(ctx.turns.length, 30);
  assert.equal(ctx.turns.at(-1).text, 'turn 59');
  assert.equal(ctx.turns[0].text, 'turn 30');
  for (let i = 1; i < ctx.turns.length; i++) assert.ok(ctx.turns[i].at > ctx.turns[i - 1].at);
});

test('past 200 unfolded turns, the older ones are folded into notes.md (the last 30 stay as turns)', async () => {
  const { m, tick } = fresh();
  fill(m, 200, { tick });
  let calls = [];
  const fold = async ({ notes, turns }) => { calls.push({ notes, count: turns.length, last: turns.at(-1).text }); return { text: `${notes}\nsummary of ${turns.length}`.trim(), cost: 0.004 }; };
  assert.deepEqual(await m.maintain({ fold }), { folded: 0, cost: 0 }, 'not above 200 yet');
  assert.equal(calls.length, 0);
  fill(m, 30, { tick });
  const r = await m.maintain({ fold });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].count, 200);
  assert.equal(calls[0].last, 'turn 199');
  assert.deepEqual(r, { folded: 200, cost: 0.004 });
  assert.match(m.notes(), /summary of 200/);
  assert.equal(mode(m.stateFile()), 0o600);
  assert.equal(m.context().turns.length, 30, 'the context still has its 30 turns');
  calls = [];
  await m.maintain({ fold });
  assert.equal(calls.length, 0, 'only 30 unfolded left');
  fill(m, 171, { tick });
  await m.maintain({ fold });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].count, 171);
  assert.match(calls[0].notes, /summary of 200/, 'the fold builds on the notes so far');
});

test('a failed fold leaves notes.md and the fold mark as they were', async () => {
  const { m, tick } = fresh();
  m.setNotes('before');
  fill(m, 205, { tick });
  const r = await m.maintain({ fold: async () => ({ text: '', cost: 0.001, failed: true }) });
  assert.deepEqual(r, { folded: 0, cost: 0.001 });
  assert.equal(m.notes().trim(), 'before');
  assert.equal(m.state().foldedThrough, 0);
  await m.maintain({ fold: async () => { throw Error('offline'); } });
  assert.equal(m.notes().trim(), 'before');
});

test('turns older than 90 days are deleted; whole old months go away', () => {
  const start = new Date(2026, 5, 10, 12).getTime();
  const { m, tick, at } = fresh(start);
  m.append({ channel: 'chat', who: 'owner', text: 'june' });
  tick(110 * DAY);
  m.append({ channel: 'chat', who: 'owner', text: 'old september' });
  const sept = m.logFile(at());
  tick(85 * DAY);
  m.append({ channel: 'chat', who: 'assistant', text: 'december' });
  tick(10 * DAY);   // now 'june' is 205 days old, 'old september' 95, 'december' 10
  m.append({ channel: 'chat', who: 'owner', text: 'today' });
  const removed = m.prune();
  assert.equal(removed, 2);
  assert.deepEqual(m.allTurns().map((t) => t.text), ['december', 'today']);
  assert.ok(!m.logFiles().some((f) => f.includes('-06.')), 'June is gone');
  assert.ok(!fs.existsSync(sept), 'a month left empty is deleted');
});
