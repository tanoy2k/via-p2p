import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const MAX_EVENTS = 500;

function sanitizeHost(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    return u.hostname.toLowerCase().slice(0, 96);
  } catch {
    return trimmed.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 96);
  }
}

function cleanField(val, max = 160) {
  return String(val ?? '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/(?:token|secret|password|authorization|bearer|key|cookie)=[^&\s]+/gi, '$1=[REDACTED]')
    .replace(/https?:\/\/[^\s]+/gi, (m) => {
      try { const u = new URL(m); return `${u.hostname}${u.pathname.slice(0, 60)}`; } catch { return '[url]'; }
    })
    .trim()
    .slice(0, max);
}

/**
 * Privacy-first local ring-buffer diagnostics & error trace with opt-in reporting.
 * Never stores message contents, auth tokens, or full query strings.
 */
export class Diagnostics {
  constructor(dataDir, { appVersion = '0.11.0' } = {}) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'diagnostics.jsonl');
    this.appVersion = appVersion;
    this.events = [];
    this.flushTimer = null;
    this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.file)) return;
      const lines = fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean);
      for (const line of lines.slice(-MAX_EVENTS)) {
        try {
          const parsed = JSON.parse(line);
          if (parsed && typeof parsed === 'object') this.events.push(parsed);
        } catch {}
      }
    } catch {}
  }

  _scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushSync();
    }, 500);
    this.flushTimer.unref?.();
  }

  flushSync() {
    try {
      const slice = this.events.slice(-MAX_EVENTS);
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, slice.map(e => JSON.stringify(e)).join('\n') + (slice.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    } catch {}
  }

  record({ level = 'info', category = 'app', event = 'event', host = '', code = '', detail = '', durationMs = null, source = 'core' } = {}) {
    const entry = {
      at: new Date().toISOString(),
      level: ['info', 'warn', 'error'].includes(level) ? level : 'info',
      source: source === 'renderer' ? 'renderer' : 'core',
      category: cleanField(category, 40) || 'app',
      event: cleanField(event, 64) || 'event',
      ...(host ? { host: sanitizeHost(host) } : {}),
      ...(code !== '' && code !== null && code !== undefined ? { code: String(code).slice(0, 24) } : {}),
      ...(detail ? { detail: cleanField(detail, 200) } : {}),
      ...(Number.isFinite(Number(durationMs)) && durationMs !== null ? { durationMs: Math.round(Number(durationMs)) } : {}),
    };
    this.events.push(entry);
    if (this.events.length > MAX_EVENTS) this.events = this.events.slice(-MAX_EVENTS);
    this._scheduleFlush();
    return entry;
  }

  clear() {
    this.events = [];
    this.flushSync();
    return { ok: true, cleared: true };
  }

  getReport({ optIn = false } = {}) {
    const byCategory = {};
    let errors = 0;
    let warnings = 0;
    for (const e of this.events) {
      byCategory[e.category] = (byCategory[e.category] || 0) + 1;
      if (e.level === 'error') errors++;
      else if (e.level === 'warn') warnings++;
    }
    return {
      schema: 'via.diagnostics/1',
      generatedAt: new Date().toISOString(),
      optIn: Boolean(optIn),
      appVersion: this.appVersion,
      platform: `${process.platform}-${process.arch}`,
      nodeVersion: process.version,
      osRelease: os.release(),
      summary: {
        total: this.events.length,
        errors,
        warnings,
        byCategory,
      },
      events: this.events.slice(-MAX_EVENTS),
    };
  }
}
