// The agent's persistent memory (docs/agent-host.md, "Memory"). It survives restarts: an agent never starts clean.
//
//   <conf>/memory/                 mode 700
//     notes.md                     durable facts, at most 8 KB (mode 600)
//     log-YYYY-MM.jsonl            one turn per line: { at, channel, who: 'owner'|'assistant', text } (mode 600)
//     state.json                   how far the log has been folded into notes.md
//
// Each turn's context is notes.md plus the last 30 turns. Past 200 turns not yet folded, the brain's `fold` folds the
// older ones into notes.md. Turns older than 90 days are deleted.
import fs from 'node:fs';
import path from 'node:path';
import { appendLine, localMonth, privateDir, readJson, writeJson, writeText } from './files.mjs';

export const MEMORY = { notesMaxBytes: 8192, contextTurns: 30, foldAbove: 200, keepDays: 90, turnMaxChars: 4000 };
export const memoryDir = (conf) => path.join(conf, 'memory');
const WHO = new Set(['owner', 'assistant']);
const LOG = /^log-(\d{4})-(\d{2})\.jsonl$/;

// At most `max` bytes of UTF-8, cut at the last whole line that fits.
export function capBytes(text, max) {
  const s = String(text ?? '');
  if (Buffer.byteLength(s) <= max) return s;
  let cut = Buffer.from(s).subarray(0, max).toString('utf8').replace(/�+$/, '');
  const nl = cut.lastIndexOf('\n');
  if (nl > max / 2) cut = cut.slice(0, nl);
  return cut.trimEnd();
}

export class Memory {
  // channels: where turns may come from ('chat' for the host; a front end of your own can add its channel).
  constructor({ dir, channels = ['chat'], now = Date.now, limits = {} } = {}) {
    if (!dir) throw Error('The memory folder (dir) is required.');
    this.dir = dir;
    this.channels = new Set(channels);
    this.now = now;
    this.limits = { ...MEMORY, ...limits };
    this.maintaining = null;
  }

  ensure() { return privateDir(this.dir); }
  notesFile() { return path.join(this.dir, 'notes.md'); }
  stateFile() { return path.join(this.dir, 'state.json'); }
  logFile(at) { return path.join(this.dir, `log-${localMonth(at)}.jsonl`); }

  valid(t) { return Number.isFinite(t?.at) && this.channels.has(t.channel) && WHO.has(t.who) && typeof t.text === 'string'; }

  append({ channel, who, text, at = this.now() }) {
    if (!this.channels.has(channel) || !WHO.has(who)) throw Error('Invalid memory turn.');
    const t = String(text ?? '').trim();
    if (!t) return null;
    this.ensure();
    const turn = { at, channel, who, text: t.slice(0, this.limits.turnMaxChars) };
    appendLine(this.logFile(at), turn);
    return turn;
  }

  logFiles() {
    if (!fs.existsSync(this.dir)) return [];
    return fs.readdirSync(this.dir).filter((f) => LOG.test(f)).sort();
  }
  readFile(name) {
    const out = [];
    let raw = '';
    try { raw = fs.readFileSync(path.join(this.dir, name), 'utf8'); } catch { return out; }
    for (const line of raw.split('\n')) {
      if (!line) continue;
      try { const t = JSON.parse(line); if (this.valid(t)) out.push(t); } catch {}
    }
    return out;
  }
  allTurns() { return this.logFiles().flatMap((f) => this.readFile(f)).sort((a, b) => a.at - b.at); }

  // The last n turns, reading only the newest monthly files it needs.
  turns(n = this.limits.contextTurns) {
    const files = this.logFiles();
    let out = [];
    for (let i = files.length - 1; i >= 0 && out.length < n; i--) out = [...this.readFile(files[i]), ...out];
    return out.sort((a, b) => a.at - b.at).slice(-n);
  }

  notes() { try { return fs.readFileSync(this.notesFile(), 'utf8'); } catch { return ''; } }
  setNotes(text) {
    this.ensure();
    const capped = capBytes(String(text ?? '').trim(), this.limits.notesMaxBytes - 1);   // room for the final newline
    writeText(this.notesFile(), capped ? `${capped}\n` : '');
    return capped;
  }

  context() { return { notes: this.notes(), turns: this.turns(this.limits.contextTurns) }; }

  state() { try { return { foldedThrough: 0, ...(readJson(this.stateFile()) || {}) }; } catch { return { foldedThrough: 0 }; } }

  // Deletes turns older than keepDays: whole old months go, the month on the edge is rewritten without them.
  prune() {
    const cutoff = this.now() - this.limits.keepDays * 86400_000;
    let removed = 0;
    for (const name of this.logFiles()) {
      const [, y, m] = LOG.exec(name);
      const monthEnd = new Date(Number(y), Number(m), 1).getTime();     // first moment of the next month
      const monthStart = new Date(Number(y), Number(m) - 1, 1).getTime();
      const file = path.join(this.dir, name);
      if (monthEnd <= cutoff) { removed += this.readFile(name).length; fs.rmSync(file, { force: true }); continue; }
      if (monthStart >= cutoff) continue;
      const all = this.readFile(name), keep = all.filter((t) => t.at >= cutoff);
      if (keep.length === all.length) continue;
      removed += all.length - keep.length;
      if (!keep.length) fs.rmSync(file, { force: true });
      else writeText(file, keep.map((t) => JSON.stringify(t)).join('\n') + '\n');
    }
    return removed;
  }

  // fold({ notes, turns }) -> { text, cost, failed? }: the new notes.md. One at a time; returns { folded, cost }.
  maintain({ fold } = {}) {
    if (this.maintaining) return this.maintaining;
    this.maintaining = (async () => {
      this.prune();
      const st = this.state();
      const unfolded = this.allTurns().filter((t) => t.at > (Number(st.foldedThrough) || 0));
      if (!fold || unfolded.length <= this.limits.foldAbove) return { folded: 0, cost: 0 };
      const older = unfolded.slice(0, unfolded.length - this.limits.contextTurns);
      let r;
      try { r = await fold({ notes: this.notes(), turns: older }); } catch { r = null; }
      const cost = Number(r?.cost) || 0;
      if (!r?.text || r.failed) return { folded: 0, cost };
      this.setNotes(r.text);
      writeJson(this.stateFile(), { ...st, foldedThrough: older[older.length - 1].at, foldedAt: this.now() });
      return { folded: older.length, cost };
    })().finally(() => { this.maintaining = null; });
    return this.maintaining;
  }
}
