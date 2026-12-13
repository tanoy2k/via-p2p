// What the agent may do with each message (docs/agent-host.md, "Security model").
//
// - Owner only, by KEY: owner-<network>.json pins the owner's ACCOUNT key. A message counts as the owner's only when
//   the device key that sent it is in a device map that verifies against that pinned account (fetched from the
//   directory, cached). Nicks and display names never count.
// - Everyone else: one canned reply per sending device per 24 h (and a daily ceiling for all of them), then silence.
// - Limits: answered messages per hour, characters in, a daily USD budget (budget.json).
// - Kill switch: the file STOP in the agent's folder, checked on every message and again before every reply.
// - Logs: JSONL with time, sender key id, sizes, cost and outcome. Never message content. What anyone can cause at
//   will (strangers, a full queue, STOP) is logged at most noisyLogsPerHour times an hour each; logs older than
//   logKeepDays are deleted (pruneLogs).
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanNick, deviceIn, spkiB64, verifyDeviceMap } from '../../core/account-map.js';
import { HostError, appendLine, localDay, localMonth, readJson, writeJson, writeText } from './files.mjs';

// Every text the agent may send without its brain. {maxChars} is filled in from the limits.
export const TEXTS = {
  stranger: 'Hi, I am an AI agent on Vía. For now I only answer my owner.',
  attachments: 'I do not read attachments yet.',
  tooLong: 'That is too long for me: send it in parts of up to {maxChars} characters.',
  rate: 'We are going too fast: give me a while and we can continue.',
  budget: 'I reached my usage limit for today. We can continue tomorrow.',
  hold: 'One moment…',
  failed: 'Sorry, I could not think that through. Please try again in a while.',
  keyRemoved: '[key removed]',
  pathRemoved: '[path removed]',
};

export const LIMITS = {
  perHour: 20,
  maxChars: 4000,
  dailyUsd: 2,
  cannedEveryMs: 24 * 3600_000,
  cannedPerDay: 50,          // all strangers together: the canned reply is cheap, but not an amplifier
  entryTtlMs: 10 * 60_000,   // the owner's directory entry is trusted from cache this long
  refreshEveryMs: 60_000,    // a key missing from the cached entry fetches it again at most this often
  noisyLogsPerHour: 30,      // audit lines an hour for each outcome a stranger can cause at will
  logKeepDays: 90,           // audit lines older than this are deleted
};

const HOUR = 3600_000;
// Outcomes anyone can cause as often as they like: their audit lines are rate-limited.
const NOISY = new Set(['stranger-canned', 'stranger-silent', 'queue-full', 'stopped']);
const AUDIT = /^audit-(\d{4})-(\d{2})\.jsonl$/;
const TAG = /^[a-z0-9-]{1,32}$/;
// The network as files name it (owner-canary.json); a host may use its own names.
function tagOf(network) {
  const t = String(network ?? '');
  if (!TAG.test(t)) throw new HostError('bad-network', { network: t }, `"${t}" is not a valid network name.`);
  return t;
}
const needConf = (conf) => { if (!conf) throw Error('The agent folder (conf) is required.'); return conf; };

export const ownerFile = (network, conf) => path.join(needConf(conf), `owner-${tagOf(network)}.json`);
export const stopFile = (conf) => path.join(needConf(conf), 'STOP');
export const budgetFile = (conf) => path.join(needConf(conf), 'budget.json');
export const auditFile = (ms, conf) => path.join(needConf(conf), 'logs', `audit-${localMonth(ms)}.jsonl`);

// sha256 of the SPKI, hex: the same id the core gives keys (core/account-map.js keyId), computed synchronously.
export function keyIdOf(key) {
  try { return crypto.createHash('sha256').update(Buffer.from(spkiB64(key), 'base64')).digest('hex'); } catch { return ''; }
}

export function readOwnerPin(network, conf) {
  try { const p = readJson(ownerFile(network, conf)); return p?.account && cleanNick(p.nick) ? p : null; } catch { return null; }
}

// `--owner <nick>`: resolves the nick ONCE from the directory, checks its signed device map and pins the account key
// it was signed with. From then on the nick plays no part in deciding who the owner is.
export async function pinOwner({ nick, network, lookup, conf, now = Date.now }) {
  const n = cleanNick(nick);
  if (!n) throw new HostError('invalid-nick', { nick: String(nick ?? '') }, 'That @nick is not valid.');
  const entry = await lookup(n);
  if (!entry?.signed) throw new HostError('owner-not-found', { nick: n }, `@${n} has no verified account in the directory.`);
  const check = await verifyDeviceMap(entry.signed, { nick: n, account: entry.account || '' });
  if (!check.ok) throw new HostError('owner-map-invalid', { nick: n, error: check.error }, `The device map of @${n} does not verify: ${check.error}`);
  const pin = { v: 1, network: tagOf(network), nick: n, account: spkiB64(check.map.account), accountId: check.accountId,
    version: check.map.version, devices: check.map.devices.length, pinnedAt: now() };
  writeJson(ownerFile(network, conf), pin);
  return pin;
}

// Text that goes out: no private key, API key or path to the agent's own folders, whatever the model said.
const PEM = /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?(?:-----END [A-Z0-9 ]+-----|$)/g;
const API_KEY = /\b(?:sk-ant-|sk-proj-|sk-)[A-Za-z0-9_-]{16,}\b/g;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Each folder in every form a reply could spell it: absolute, from ~ or $HOME, or under any user's home folder.
export function pathPattern(dirs, home = os.homedir()) {
  const forms = [];
  for (const dir of dirs.filter(Boolean).map((d) => path.resolve(d))) {
    const rel = path.relative(home, dir);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      forms.push(`(?:~|\\$HOME|\\$\\{HOME\\}|${escapeRe(home)}|\\/(?:Users|home)\\/[^/\\s]+)\\/${escapeRe(rel.split(path.sep).join('/'))}`);
    } else forms.push(escapeRe(dir));
  }
  return forms.length ? new RegExp(`(?:${forms.join('|')})\\S*`, 'g') : null;
}
export function makeScrub({ dirs = [], texts = TEXTS, home } = {}) {
  return (text) => {
    let out = String(text ?? '').replace(PEM, texts.keyRemoved).replace(API_KEY, texts.keyRemoved);
    const paths = pathPattern(dirs, home);   // built per call: HOME may change (tests)
    return paths ? out.replace(paths, texts.pathRemoved) : out;
  };
}

const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));

export class Policy {
  // network: the name files use for it. conf: the agent's private folder. lookup(nick) -> the directory's public
  // entry for nick ({ account, signed, ... }) or null. scrubDirs: folders a reply must never name (conf by default).
  constructor({ network = 'canary', conf, lookup = async () => null, now = Date.now, limits = {}, texts = {}, scrubDirs } = {}) {
    this.network = tagOf(network);
    this.conf = needConf(conf);
    this.lookup = lookup;
    this.now = now;
    this.limits = { ...LIMITS, ...limits };
    this.texts = { ...TEXTS, ...texts };
    this.scrub = makeScrub({ dirs: scrubDirs || [conf], texts: this.texts });
    this.stateFile = path.join(conf, `policy-${this.network}.json`);
    this.cache = null;       // { entry, at } of the owner's directory entry
    this.inflight = null;    // { nick, promise }: one directory lookup at a time, shared by every caller
    this.noisy = new Map();  // outcome -> { at, n }: this hour's audit lines of a noisy outcome
  }

  stopped() { return fs.existsSync(stopFile(this.conf)); }
  pin() { return readOwnerPin(this.network, this.conf); }

  state() {
    let s = null;
    try { s = readJson(this.stateFile); } catch {}
    return { canned: {}, answered: [], rateNoticeAt: 0, minVersion: 0, ...(s && typeof s === 'object' ? s : {}) };
  }
  saveState(s) { writeJson(this.stateFile, s); }

  // The newest map version seen for the PINNED account. A version seen while another account was pinned is no floor
  // for this one: pinning a new owner never locks them out.
  minVersionOf(s, pin) { return s.minAccount === pin.accountId ? Number(s.minVersion) || 0 : 0; }

  // Does the pinned account's map in this directory entry list the key? true / false, or null when the entry proves
  // nothing (another account signed it, or it is older than a map already seen).
  async holds(entry, key, pin) {
    if (!entry?.signed) return null;
    const minVersion = Math.max(Number(pin.version) || 0, this.minVersionOf(this.state(), pin));
    const check = await verifyDeviceMap(entry.signed, { nick: pin.nick, account: pin.account, minVersion });
    if (!check.ok) return null;
    const s = this.state();   // read again after the await: another conversation may have written meanwhile
    if (check.map.version > this.minVersionOf(s, pin)) { s.minVersion = check.map.version; s.minAccount = pin.accountId; this.saveState(s); }
    return Boolean(deviceIn(check.map, key));
  }

  // The directory entry of the pinned nick. Concurrent callers (many strangers at once) share one lookup.
  fetchEntry(nick) {
    if (this.inflight?.nick !== nick) {
      const promise = Promise.resolve().then(() => this.lookup(nick)).catch(() => null)
        .finally(() => { if (this.inflight?.promise === promise) this.inflight = null; });
      this.inflight = { nick, promise };
    }
    return this.inflight.promise;
  }

  // 'owner': the sending device is in a map signed by the PINNED account. The map comes from the directory (by the
  // pinned nick: a stranger cannot make the host look up other names) and never rolls back to an older version than
  // one already seen. 'stranger': it is not (or no owner is pinned). 'unknown': the directory could not be reached or
  // proved nothing; nobody is the owner then (fail closed), but nobody is proven a stranger either.
  async ownerStatus(deviceKey) {
    const pin = this.pin();
    if (!pin) return 'stranger';
    let key;
    try { key = spkiB64(deviceKey); } catch { return 'stranger'; }
    const age = this.cache ? this.now() - this.cache.at : Infinity;
    if (age < this.limits.entryTtlMs) {
      const held = await this.holds(this.cache.entry, key, pin);
      if (held) return 'owner';
      if (age < this.limits.refreshEveryMs) return held === false ? 'stranger' : 'unknown';
    }
    const entry = await this.fetchEntry(pin.nick);
    if (!entry) return 'unknown';             // directory unreachable: fail closed
    this.cache = { entry, at: this.now() };
    const held = await this.holds(entry, key, pin);
    return held ? 'owner' : held === false ? 'stranger' : 'unknown';
  }
  async isOwner(deviceKey) { return deviceKey ? (await this.ownerStatus(deviceKey)) === 'owner' : false; }

  // One canned reply per stranger device per 24 h, and at most cannedPerDay of them for everyone together.
  cannedOnce(senderKeyId) {
    const s = this.state(), now = this.now();
    for (const [k, at] of Object.entries(s.canned)) if (now - at >= this.limits.cannedEveryMs) delete s.canned[k];
    const first = !s.canned[senderKeyId] && Object.keys(s.canned).length < this.limits.cannedPerDay;
    if (first) s.canned[senderKeyId] = now;
    this.saveState(s);
    return first;
  }

  // perHour answered messages per rolling hour; past that, one notice per hour and then silence.
  takeRate() {
    const s = this.state(), now = this.now();
    s.answered = (s.answered || []).filter((at) => now - at < HOUR);
    const ok = s.answered.length < this.limits.perHour;
    if (ok) s.answered.push(now);
    this.saveState(s);
    return ok;
  }
  rateNoticeOnce() {
    const s = this.state(), now = this.now();
    if (now - (s.rateNoticeAt || 0) < HOUR) return false;
    s.rateNoticeAt = now;
    this.saveState(s);
    return true;
  }

  // budget.json: { day, usd } spent today, and capUsd when the owner set a cap of their own.
  budget() {
    let b = null;
    try { b = readJson(budgetFile(this.conf)); } catch {}
    const day = localDay(this.now());
    const cap = Number(b?.capUsd) > 0 ? Number(b.capUsd) : this.limits.dailyUsd;
    return { day, usd: b?.day === day ? Number(b.usd) || 0 : 0, capUsd: cap, ...(Number(b?.capUsd) > 0 ? { pinnedCap: true } : {}) };
  }
  budgetLeft() { const b = this.budget(); return Math.max(0, b.capUsd - b.usd); }
  overBudget() { return this.budgetLeft() <= 0; }
  addCost(usd) {
    const n = Number(usd);
    if (!Number.isFinite(n) || n <= 0) return;
    const b = this.budget();
    writeJson(budgetFile(this.conf), { day: b.day, usd: Math.round((b.usd + n) * 1e6) / 1e6, ...(b.pinnedCap ? { capUsd: b.capUsd } : {}) });
  }

  // -> { action: 'brain' | 'reply' | 'silence', text?, outcome, senderKeyId, owner, status?, budgetLeft? }
  // status (not the owner): 'stranger' or 'unknown', as ownerStatus says; not looked up when STOP is on.
  async decide({ deviceKey, text = '', attachment = false }) {
    const senderKeyId = keyIdOf(deviceKey);
    const out = (action, outcome, extra = {}) => ({ action, outcome, senderKeyId, ...extra });
    const say = (key) => fill(this.texts[key], { maxChars: this.limits.maxChars });
    if (this.stopped()) return out('silence', 'stopped', { owner: false });
    const status = deviceKey ? await this.ownerStatus(deviceKey) : 'stranger';
    const owner = status === 'owner';
    if (!owner) return this.cannedOnce(senderKeyId) ? out('reply', 'stranger-canned', { text: say('stranger'), owner, status }) : out('silence', 'stranger-silent', { owner, status });
    if (!this.takeRate()) return this.rateNoticeOnce() ? out('reply', 'rate-limited', { text: say('rate'), owner }) : out('silence', 'rate-silent', { owner });
    if (attachment) return out('reply', 'attachment', { text: say('attachments'), owner });
    if (String(text).length > this.limits.maxChars) return out('reply', 'too-long', { text: say('tooLong'), owner });
    if (this.overBudget()) return out('reply', 'over-budget', { text: say('budget'), owner });
    return out('brain', 'answer', { owner, budgetLeft: this.budgetLeft() });
  }

  // Only these fields, typed: nothing a caller passes can put message text in the log. A noisy outcome past its hourly
  // allowance writes one '<outcome>-suppressed' line, then nothing until the hour is over.
  log({ senderKeyId = '', inChars = 0, outChars = 0, costUsd = 0, outcome = '', ms = 0 } = {}) {
    const now = this.now();
    if (NOISY.has(outcome)) {
      const w = this.noisy.get(outcome);
      if (!w || now - w.at >= HOUR) this.noisy.set(outcome, { at: now, n: 1 });
      else if (++w.n > this.limits.noisyLogsPerHour) {
        if (w.n > this.limits.noisyLogsPerHour + 1) return null;
        outcome = `${outcome}-suppressed`; senderKeyId = ''; inChars = 0; outChars = 0; costUsd = 0; ms = 0;
      }
    }
    const rec = {
      ts: new Date(now).toISOString(),
      sender: /^[a-f0-9]{16,64}$/.test(senderKeyId) ? senderKeyId.slice(0, 16) : '',
      in: Math.max(0, Math.trunc(Number(inChars) || 0)),
      out: Math.max(0, Math.trunc(Number(outChars) || 0)),
      cost: Math.round((Number(costUsd) || 0) * 1e6) / 1e6,
      outcome: /^[a-z-]{1,40}$/.test(outcome) ? outcome : 'other',
      ms: Math.max(0, Math.trunc(Number(ms) || 0)),
    };
    try { appendLine(auditFile(now, this.conf), rec); } catch {}
    return rec;
  }

  // Deletes audit lines older than keepDays: whole old months go, the month on the edge is rewritten without them.
  pruneLogs(keepDays = this.limits.logKeepDays) {
    const dir = path.dirname(auditFile(this.now(), this.conf));
    const cutoff = this.now() - keepDays * 86400_000;
    let removed = 0;
    let names = [];
    try { names = fs.readdirSync(dir).filter((f) => AUDIT.test(f)); } catch { return 0; }
    for (const name of names) {
      const [, y, m] = AUDIT.exec(name);
      const file = path.join(dir, name);
      if (new Date(Number(y), Number(m), 1).getTime() <= cutoff) { fs.rmSync(file, { force: true }); removed++; continue; }
      if (new Date(Number(y), Number(m) - 1, 1).getTime() >= cutoff) continue;
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      const keep = lines.filter((l) => { try { return Date.parse(JSON.parse(l).ts) >= cutoff; } catch { return false; } });
      if (keep.length === lines.length) continue;
      if (keep.length) writeText(file, `${keep.join('\n')}\n`); else fs.rmSync(file, { force: true });
      removed++;
    }
    return removed;
  }
}
