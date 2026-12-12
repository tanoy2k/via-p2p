#!/usr/bin/env node
// Contribution gate: checks pull requests from outside contributors (people and AI agents alike) against the policy in
// .github/agent-contrib.json, then keeps one comment up to date, sets labels and the `contribution-gate` commit status,
// and converts the pull request to a draft or closes it when the policy says so. Guide: docs/agent-contributions.md.
//
//   node scripts/contribution-gate.mjs             in GitHub Actions (.github/workflows/contribution-gate.yml)
//   node scripts/contribution-gate.mjs --dry-run   same reads, prints the decision and changes nothing
//
// Environment: GITHUB_TOKEN, GITHUB_REPOSITORY and GITHUB_EVENT_PATH (a pull_request_target event); GITHUB_API_URL,
// GITHUB_GRAPHQL_URL, GITHUB_SERVER_URL and GITHUB_RUN_ID when present.
//
// Security: the workflow runs on pull_request_target with a write token, so this file always comes from the base branch.
// It never checks out, imports, installs or runs anything from the pull request. Everything it learns about the pull
// request (commits, files, patches, text) comes from the GitHub API and is handled as data. Node built-ins only.
//
// The decision is a pure function (evaluate) of the policy and API metadata, so test/contribution-gate.test.js can
// cover it without network access.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const POLICY_SCHEMA = 'via.agent-contrib/1';
export const POLICY_FILE = '.github/agent-contrib.json';
export const STATUS_CONTEXT = 'contribution-gate';
// Hidden marker that identifies the gate's one comment per pull request. Never change it: older comments would be
// orphaned and a second comment would appear.
export const STICKY_MARKER = '<!-- via-contribution-gate -->';
// Marker a submitting client may put in the pull request body to declare an agent submission.
export const SUBMISSION_MARKER = '<!-- via-submission:';
export const BOT_LOGIN = 'github-actions[bot]';
export const DEPENDABOT = 'dependabot[bot]';
export const LABELS = Object.freeze({
  pass: 'contribution-gate: pass',
  fail: 'contribution-gate: fail',
  // Only people with triage access or more can add labels, so an outside author cannot set this one.
  override: 'contribution-gate: override',
  agent: 'agent',
});

export const DEFAULT_POLICY = Object.freeze({
  schema: POLICY_SCHEMA,
  accepting: true,
  maxOpenPrsPerAuthor: 3,
  maxFiles: 20,
  maxChangedLines: 800,
  forbiddenPaths: Object.freeze(['.github/**', 'package-lock.json', 'skills-lock.json', 'vendor/**', 'release/**',
    '*.pem', '*.key', '.env*']),
  forbidBinaryFiles: true,
  requireVerifiedSignature: true,
  requireDcoMatch: true,
  entropyScanIgnorePaths: Object.freeze([]),
});

const lower = (s) => String(s ?? '').toLowerCase();
const shortSha = (sha) => String(sha ?? '').slice(0, 7);
const normPath = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^\.\//, '');

// ---- Policy ---------------------------------------------------------------------------------------------------------

/** Parses and validates the policy file. Unknown fields are kept (other readers may use them); known ones must be valid. */
export function parsePolicy(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('policy: not a JSON object');
  if (raw.schema !== POLICY_SCHEMA) throw new Error(`policy: "schema" must be "${POLICY_SCHEMA}"`);
  const p = { ...DEFAULT_POLICY, ...raw };
  for (const k of ['accepting', 'forbidBinaryFiles', 'requireVerifiedSignature', 'requireDcoMatch']) {
    if (typeof p[k] !== 'boolean') throw new Error(`policy: "${k}" must be true or false`);
  }
  for (const k of ['maxOpenPrsPerAuthor', 'maxFiles', 'maxChangedLines']) {
    if (!Number.isInteger(p[k]) || p[k] < 1) throw new Error(`policy: "${k}" must be a positive integer`);
  }
  for (const k of ['forbiddenPaths', 'entropyScanIgnorePaths']) {
    if (!Array.isArray(p[k]) || !p[k].every((s) => typeof s === 'string' && s.trim())) {
      throw new Error(`policy: "${k}" must be a list of path patterns`);
    }
  }
  return p;
}

export function loadPolicy(file) {
  if (!fs.existsSync(file)) return { ...DEFAULT_POLICY };
  return parsePolicy(fs.readFileSync(file, 'utf8'));
}

// ---- Paths ----------------------------------------------------------------------------------------------------------

/**
 * Turns a path pattern into a case-insensitive RegExp, gitignore style: a pattern without "/" matches the file name at
 * any depth (`*.pem`, `package-lock.json`); one with "/" is anchored at the repository root (`.github/**`).
 * `*` stays inside one path segment, `**` crosses segments.
 */
export function globToRegExp(glob) {
  const g = normPath(glob);
  let src = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') {
      if (g[i + 2] === '/') { src += '(?:.*/)?'; i += 2; } else { src += '.*'; i += 1; }
    } else if (c === '*') src += '[^/]*';
    else if (c === '?') src += '[^/]';
    else src += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  // dotAll: git allows newlines in file names, and `**` must still cover them.
  return new RegExp(`${g.includes('/') ? '^' : '(?:^|/)'}${src}$`, 'is');
}

export const matchesAny = (file, globs) => globs.some((g) => globToRegExp(g).test(normPath(file)));

// Extensions that are binary for review purposes. The API also sends no patch for a binary file.
const BINARY_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|tiff?|ico|icns|pdf|zip|gz|tgz|bz2|xz|zst|7z|rar|tar|jar|war|aar|apk|aab|so|dylib|dll|exe|msi|dmg|pkg|deb|rpm|bin|o|a|lib|class|dex|wasm|node|keystore|jks|p12|pfx|der|cer|crt|woff2?|ttf|otf|eot|mp3|mp4|m4a|aac|wav|flac|ogg|opus|webm|mov|avi|mkv|sqlite3?|db)$/i;

/** True when a changed file (an entry of GET /pulls/{n}/files) adds or changes binary content. Removals are fine. */
export function isBinaryChange(file) {
  if (file.status === 'removed') return false;
  if (BINARY_EXT.test(file.filename || '')) return true;
  // A text change always counts lines; no patch and no lines means binary (or an empty file: the API cannot tell).
  return typeof file.patch !== 'string' && !(file.changes > 0) && ['added', 'modified', 'copied', 'changed'].includes(file.status);
}

// ---- Secret scan ----------------------------------------------------------------------------------------------------

/** Well-known credential shapes. `needsDigit` drops words such as sk-some-long-css-class-name. */
export const SECRET_PATTERNS = Object.freeze([
  { kind: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}/ },
  { kind: 'GitHub token', re: /\bgithub_pat_[A-Za-z0-9_]{40,}/ },
  { kind: 'API key (sk-)', re: /\bsk-[A-Za-z0-9_-]{20,}/, needsDigit: true },
  { kind: 'Stripe key', re: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/ },
  { kind: 'Slack token', re: /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/ },
  { kind: 'AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { kind: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}/ },
  { kind: 'private key', re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
]);

export const ENTROPY_MIN_LENGTH = 32;
export const ENTROPY_MIN_BITS = 4.5;
const ENTROPY_TOKEN = new RegExp(`[A-Za-z0-9+/=_-]{${ENTROPY_MIN_LENGTH},}`, 'g');

/** Shannon entropy in bits per character. */
export function shannonEntropy(s) {
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) || 0) + 1);
  let h = 0;
  for (const n of counts.values()) { const p = n / s.length; h -= p * Math.log2(p); }
  return h;
}

/**
 * A long token that mixes cases and digits and looks random, like an encoded key. Not flagged: hex digests, alphabet
 * tables, and paths, URLs or slugs made of words (`VIA_HOST/bin/aarch64-linux-android-clang`).
 */
export function isHighEntropyToken(token) {
  if (token.length < ENTROPY_MIN_LENGTH) return false;
  if (/^[0-9a-f]+$/i.test(token)) return false;
  if (!(/[a-z]/.test(token) && /[A-Z]/.test(token) && /[0-9]/.test(token))) return false;
  if (/ABCDEFGH|abcdefgh|01234567/.test(token)) return false;
  const parts = token.split(/[/_-]+/).filter(Boolean);
  if (parts.length >= 3 && parts.filter((s) => /^(?:[A-Z]?[a-z0-9]+|[A-Z0-9]+)$/.test(s)).length >= parts.length * 0.75) return false;
  // Short random strings cannot reach the full threshold (32 characters top out at 5 bits), so it scales with length.
  return shannonEntropy(token) >= Math.min(ENTROPY_MIN_BITS, Math.log2(token.length) - 0.9);
}

/** Added lines of a unified diff hunk list (the `patch` field), with their line numbers in the new file. */
export function addedLines(patch) {
  const out = [];
  let line = 0;
  for (const raw of String(patch ?? '').split('\n')) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) { line = Number(hunk[1]); continue; }
    if (raw.startsWith('+')) { out.push({ line, text: raw.slice(1) }); line++; }
    else if (raw.startsWith('-') || raw.startsWith('\\')) continue; // removed line, "\ No newline at end of file"
    else line++;
  }
  return out;
}

/** Scans the added lines of one patch. Hits carry the line and the kind, never the matched text. */
export function scanPatch(patch, { entropy = true } = {}) {
  const hits = [];
  for (const { line, text } of addedLines(patch)) {
    const known = SECRET_PATTERNS.find((p) => { const m = p.re.exec(text); return m && (!p.needsDigit || /\d/.test(m[0])); });
    if (known) { hits.push({ rule: 'secret', line, detail: known.kind }); continue; }
    if (entropy && [...text.matchAll(ENTROPY_TOKEN)].some((m) => isHighEntropyToken(m[0]))) {
      hits.push({ rule: 'high-entropy', line });
    }
  }
  return hits;
}

// ---- Checks ---------------------------------------------------------------------------------------------------------

/** E-mail addresses of the `Signed-off-by: Name <email>` lines of a commit message, lowercased. */
export function signOffEmails(message) {
  const out = [];
  for (const m of String(message ?? '').matchAll(/^signed-off-by:[ \t]*[^\s<][^\n<]*<([^<>\s]+@[^<>\s]+)>[ \t]*$/gim)) {
    out.push(m[1].toLowerCase());
  }
  return out;
}

/** Commit checks over GET /pulls/{n}/commits entries. Merge commits only need a verified signature. */
export function checkCommits(commits, pr, policy = DEFAULT_POLICY) {
  const findings = [];
  const author = lower(pr.user?.login);
  for (const c of commits) {
    const commit = shortSha(c.sha);
    const verification = c.commit?.verification;
    if (policy.requireVerifiedSignature && verification?.verified !== true) {
      findings.push({ rule: 'unsigned-commit', commit, detail: verification?.reason || 'unsigned' });
    }
    if ((c.parents || []).length > 1) continue;
    if (!c.author?.login) findings.push({ rule: 'author-mismatch', commit, detail: null });
    else if (lower(c.author.login) !== author) findings.push({ rule: 'author-mismatch', commit, detail: c.author.login });
    const signOffs = signOffEmails(c.commit?.message);
    if (!signOffs.length) findings.push({ rule: 'dco-missing', commit });
    else if (policy.requireDcoMatch && !signOffs.includes(lower(c.commit?.author?.email))) {
      findings.push({ rule: 'dco-mismatch', commit });
    }
  }
  // The commits endpoint lists at most 250 commits; whatever it did not return was not checked.
  if (Number.isInteger(pr.commits) && pr.commits > commits.length) {
    findings.push({ rule: 'too-many-commits', detail: `${pr.commits} commits, ${commits.length} checked` });
  }
  return findings;
}

/** Size caps, from the pull request totals when present (the files list may be truncated). */
export function checkSize(pr, files, policy = DEFAULT_POLICY) {
  const findings = [];
  const changedFiles = Number.isInteger(pr.changed_files) ? pr.changed_files : files.length;
  const changedLines = Number.isInteger(pr.additions) && Number.isInteger(pr.deletions)
    ? pr.additions + pr.deletions
    : files.reduce((n, f) => n + (f.additions || 0) + (f.deletions || 0), 0);
  if (changedFiles > policy.maxFiles) findings.push({ rule: 'too-many-files', detail: `${changedFiles} files, limit ${policy.maxFiles}` });
  if (changedLines > policy.maxChangedLines) {
    findings.push({ rule: 'too-many-lines', detail: `${changedLines} changed lines, limit ${policy.maxChangedLines}` });
  }
  return findings;
}

/** Path, binary and secret checks over GET /pulls/{n}/files entries. */
export function checkFiles(files, policy = DEFAULT_POLICY) {
  const findings = [];
  for (const f of files) {
    const forbidden = [f.filename, f.previous_filename].filter(Boolean).find((p) => matchesAny(p, policy.forbiddenPaths));
    if (forbidden) findings.push({ rule: 'forbidden-path', file: normPath(forbidden) });
    const binary = policy.forbidBinaryFiles && isBinaryChange(f);
    if (binary) findings.push({ rule: 'binary-file', file: f.filename });
    if (f.status === 'removed') continue;
    if (typeof f.patch === 'string') {
      const entropy = !matchesAny(f.filename, policy.entropyScanIgnorePaths);
      for (const hit of scanPatch(f.patch, { entropy })) findings.push({ ...hit, file: f.filename });
    } else if (!binary && f.changes > 0) {
      findings.push({ rule: 'unscannable', file: f.filename });
    }
  }
  return findings;
}

/** Where this pull request stands among its author's open pull requests, oldest first. */
export function openPrRank(pr, openPrs) {
  const author = lower(pr.user?.login);
  const mine = openPrs.filter((p) => lower(p.user?.login) === author).map((p) => p.number);
  if (!mine.includes(pr.number)) mine.push(pr.number);
  mine.sort((a, b) => a - b);
  return { count: mine.length, rank: mine.indexOf(pr.number) + 1 };
}

/** Self-declared agent submission: an `Agent:` trailer in a commit or the body, or the submission marker in the body. */
export function isAgentSubmission(pr, commits = []) {
  const body = String(pr.body ?? '');
  const trailer = /^agent:[ \t]*\S/im;
  return body.includes(SUBMISSION_MARKER) || trailer.test(body) || commits.some((c) => trailer.test(c.commit?.message ?? ''));
}

/** Write access from GET /collaborators/{user}/permission (null when the user is not a collaborator). */
export function hasWriteAccess(permission) {
  if (!permission) return false;
  return ['admin', 'write'].includes(permission.permission) || ['admin', 'maintain', 'write'].includes(permission.role_name);
}

// ---- Decision -------------------------------------------------------------------------------------------------------

/**
 * The whole decision, without network access.
 *   pr      GET /pulls/{n}          commits  GET /pulls/{n}/commits     files  GET /pulls/{n}/files
 *   openPrs GET /pulls?state=open   action   the event action (opened, synchronize, ...)
 *   authorCanWrite  hasWriteAccess() of the pull request author
 * Returns { decision, exempt, findings, agent, actions: { comment, addLabels, removeLabels, status, convertToDraft, close } }.
 */
export function evaluate({ policy = DEFAULT_POLICY, action = 'opened', pr, commits = [], files = [], openPrs = [],
  authorCanWrite = false, docsUrl = '' }) {
  const labels = new Set((pr.labels || []).map((l) => (typeof l === 'string' ? l : l.name)));
  const actions = { comment: null, addLabels: [], removeLabels: [], status: null, convertToDraft: false, close: false };
  const result = { decision: null, exempt: null, findings: [], agent: false, actions };
  const login = pr.user?.login || '';

  if (login === DEPENDABOT || authorCanWrite) {
    result.decision = 'exempt';
    result.exempt = login === DEPENDABOT ? 'dependabot' : 'collaborator';
    actions.status = { state: 'success', description: `Not checked: ${result.exempt === 'dependabot' ? 'Dependabot' : 'a collaborator with write access'} opened it` };
    return result;
  }

  // A maintainer's override covers the commits it was given for: a new push removes it and the gate looks again.
  const overrideLabel = labels.has(LABELS.override);
  if (overrideLabel && action === 'synchronize') actions.removeLabels.push(LABELS.override);
  const override = overrideLabel && action !== 'synchronize';

  result.agent = isAgentSubmission(pr, commits);
  if (result.agent && !labels.has(LABELS.agent)) actions.addLabels.push(LABELS.agent);
  const ctx = { policy, pr, docsUrl, override, agent: result.agent };

  if (!policy.accepting && (action === 'opened' || action === 'reopened') && !override) {
    result.decision = 'closed-not-accepting';
    result.findings = [{ rule: 'not-accepting' }];
    actions.close = true;
    actions.status = { state: 'failure', description: 'Not accepting pull requests from outside contributors right now' };
    actions.comment = renderComment({ ...ctx, decision: result.decision, findings: result.findings });
    return result;
  }

  const { count, rank } = openPrRank(pr, openPrs);
  if (rank > policy.maxOpenPrsPerAuthor && !override) {
    result.decision = 'closed-over-cap';
    result.findings = [{ rule: 'open-pr-cap', detail: `${count} open, limit ${policy.maxOpenPrsPerAuthor}` }];
    actions.close = true;
    actions.status = { state: 'failure', description: `Over the limit of ${policy.maxOpenPrsPerAuthor} open pull requests per author` };
    actions.comment = renderComment({ ...ctx, decision: result.decision, findings: result.findings, openCount: count });
    return result;
  }

  result.findings = [...checkCommits(commits, pr, policy), ...checkSize(pr, files, policy), ...checkFiles(files, policy)];
  const passed = result.findings.length === 0;
  result.decision = passed ? 'pass' : override ? 'override' : 'fail';
  const [add, remove] = passed ? [LABELS.pass, LABELS.fail] : [LABELS.fail, LABELS.pass];
  if (!labels.has(add)) actions.addLabels.push(add);
  if (labels.has(remove)) actions.removeLabels.push(remove);
  actions.convertToDraft = result.decision === 'fail' && !pr.draft;
  const n = result.findings.length;
  actions.status = passed
    ? { state: 'success', description: 'Signed, signed off, within limits, no forbidden paths or secrets' }
    : override
      ? { state: 'success', description: `Accepted by a maintainer despite ${n} finding${n === 1 ? '' : 's'}` }
      : { state: 'failure', description: `${n} finding${n === 1 ? '' : 's'}: see the gate comment on the pull request` };
  actions.comment = renderComment({ ...ctx, decision: result.decision, findings: result.findings });
  return result;
}

// ---- Comment --------------------------------------------------------------------------------------------------------

// Untrusted text (file names, logins, API reasons) only ever appears inside a code span, on one line, without backticks.
const code = (s) => `\`${String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/`/g, "'").slice(0, 200)}\``;

const RULES = {
  'unsigned-commit': (f) => `commit ${code(f.commit)} is not marked Verified by GitHub (reason: ${code(f.detail)}). Sign commits with an SSH or GPG key registered on your account.`,
  'author-mismatch': (f) => (f.detail
    ? `commit ${code(f.commit)} belongs to GitHub user ${code(f.detail)}, not to the author of this pull request.`
    : `commit ${code(f.commit)} has an author e-mail that is not linked to any GitHub account; use an address of the account that opens the pull request.`),
  'dco-missing': (f) => `commit ${code(f.commit)} has no \`Signed-off-by: Name <email>\` line (\`git commit -s\`).`,
  'dco-mismatch': (f) => `commit ${code(f.commit)} is signed off, but no \`Signed-off-by\` e-mail equals the commit author e-mail.`,
  'too-many-commits': (f) => `too many commits to check (${f.detail}); squash them.`,
  'too-many-files': (f) => `the pull request is too large (${f.detail}); split it.`,
  'too-many-lines': (f) => `the pull request is too large (${f.detail}); split it.`,
  'forbidden-path': (f) => `${code(f.file)} is a path only maintainers change.`,
  'binary-file': (f) => `${code(f.file)} adds or changes binary content (or is an empty file).`,
  'unscannable': (f) => `${code(f.file)} has no diff in the API (too large), so it could not be scanned; split the change.`,
  'secret': (f) => `${code(`${f.file}:${f.line}`)} looks like a ${f.detail}. If it is real, revoke it now: removing it in a new commit does not unpublish it.`,
  'high-entropy': (f) => `${code(`${f.file}:${f.line}`)} has a long random-looking string, like an encoded key. Explain it in the description if it is not a secret.`,
  'open-pr-cap': (f) => `too many open pull requests by the same author (${f.detail}).`,
  'not-accepting': () => 'the project is not accepting pull requests from outside contributors right now.',
};

export const describeFinding = (f) => (RULES[f.rule] ? RULES[f.rule](f) : code(f.rule));

const MAX_LISTED = 25;

/** The sticky comment. It always starts with STICKY_MARKER so the next run finds and edits it. */
export function renderComment({ decision, findings = [], policy = DEFAULT_POLICY, pr = {}, docsUrl = '', override = false,
  agent = false, openCount = 0 }) {
  const guide = docsUrl ? `[contributing with AI agents](${docsUrl})` : 'docs/agent-contributions.md';
  const out = [STICKY_MARKER];
  const list = () => {
    const shown = findings.slice(0, MAX_LISTED).map((f) => `- ${describeFinding(f)}`);
    if (findings.length > MAX_LISTED) shown.push(`- … and ${findings.length - MAX_LISTED} more.`);
    return shown.join('\n');
  };
  if (decision === 'closed-not-accepting') {
    out.push('### Contribution gate: not accepting pull requests right now', '',
      'Thank you for taking the time. Vía is not accepting pull requests from outside contributors at the moment, so this ' +
      'one was closed automatically. Nothing about the change itself was judged.', '',
      'Issues are still open: if the change fixes a bug or adds something useful, please describe it in an issue so it is not lost.');
  } else if (decision === 'closed-over-cap') {
    out.push('### Contribution gate: too many open pull requests', '',
      `You have ${openCount} open pull requests in this repository and the limit for outside contributors is ` +
      `${policy.maxOpenPrsPerAuthor}, so this one was closed. It was not reviewed, and nothing is wrong with it: open it ` +
      'again when fewer of yours are open.');
  } else if (decision === 'pass') {
    out.push('### Contribution gate: passed', '',
      'Thanks for the pull request. Its commits are signed and signed off by their author, it is within the size limits, and ' +
      'no forbidden paths or secrets were found.', '',
      'Next: a maintainer approves the CI run (required for outside contributors) and reviews the change.');
  } else {
    out.push(`### Contribution gate: ${override ? 'findings accepted by a maintainer' : 'changes needed'}`, '',
      'Outside contributions, from people and AI agents alike, go through an automated gate before review. It reads the ' +
      'pull request through the GitHub API and never runs its code.', '',
      `It found ${findings.length} problem${findings.length === 1 ? '' : 's'}:`, '', list(), '');
    if (override) {
      out.push(`A maintainer applied ${code(LABELS.override)}, so these findings do not block this pull request. The next ` +
        'push removes the label and the gate checks again.');
    } else {
      out.push('This pull request is now a **draft**. Fix the problems (rewriting the commits is fine: rebase, then ' +
        '`git push --force-with-lease`); the gate runs again on every push. Mark it ready for review once this comment says ' +
        'the gate passed.');
    }
  }
  if (agent && !decision.startsWith('closed')) {
    out.push('', 'Marked as an agent submission. The sign-off is a human certification: the person responsible for the agent ' +
      'signs off as well.');
  }
  out.push('', `How each check works and how to fix it: ${guide}.`, '',
    `<sub>Commit status ${code(STATUS_CONTEXT)} · head ${code(shortSha(pr.head?.sha))} · policy ${code(policy.schema || POLICY_SCHEMA)} · ` +
    'this comment is updated in place.</sub>');
  return out.join('\n');
}

/** The gate's own comment among GET /issues/{n}/comments: posted by the Actions bot and carrying the marker. */
export function findStickyComment(comments) {
  return comments.find((c) => c?.user?.login === BOT_LOGIN && String(c.body ?? '').includes(STICKY_MARKER)) || null;
}

// ---- GitHub API -----------------------------------------------------------------------------------------------------

function github({ token, repo, apiUrl, graphqlUrl }) {
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'x-github-api-version': '2022-11-28',
    'user-agent': 'via-contribution-gate',
  };
  async function call(method, route, body, { allow404 = false } = {}) {
    const url = route.startsWith('/repos/') ? `${apiUrl}${route}` : `${apiUrl}/repos/${repo}${route}`;
    const res = await fetch(url, {
      method,
      headers: body === undefined ? headers : { ...headers, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (allow404 && res.status === 404) return null;
    if (!res.ok) {
      const err = new Error(`${method} ${route}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }
  async function list(route, maxPages) {
    const out = [];
    for (let page = 1; page <= maxPages; page++) {
      const items = await call('GET', `${route}${route.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      out.push(...items);
      if (items.length < 100) break;
    }
    return out;
  }
  async function graphql(query, variables) {
    const res = await fetch(graphqlUrl, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.errors) throw new Error(`GraphQL: HTTP ${res.status} ${JSON.stringify(data.errors || data).slice(0, 300)}`);
    return data.data;
  }
  return { call, list, graphql };
}

const CONVERT_TO_DRAFT = 'mutation($id: ID!) { convertPullRequestToDraft(input: { pullRequestId: $id }) { pullRequest { isDraft } } }';

async function applyActions(gh, pr, result, targetUrl) {
  const { actions } = result;
  if (actions.comment) {
    const comments = await gh.list(`/issues/${pr.number}/comments`, 10);
    const existing = findStickyComment(comments);
    if (!existing) await gh.call('POST', `/issues/${pr.number}/comments`, { body: actions.comment });
    else if (existing.body !== actions.comment) await gh.call('PATCH', `/issues/comments/${existing.id}`, { body: actions.comment });
  }
  for (const name of actions.removeLabels) {
    await gh.call('DELETE', `/issues/${pr.number}/labels/${encodeURIComponent(name)}`, undefined, { allow404: true });
  }
  if (actions.addLabels.length) await gh.call('POST', `/issues/${pr.number}/labels`, { labels: actions.addLabels });
  if (actions.status && pr.head?.sha) {
    try {
      await gh.call('POST', `/statuses/${pr.head.sha}`, { state: actions.status.state, context: STATUS_CONTEXT,
        description: actions.status.description.slice(0, 140), ...(targetUrl ? { target_url: targetUrl } : {}) });
    } catch (err) {
      // Runs started by Dependabot may get a read-only token; nothing else depends on an exempt pull request's status.
      if (result.decision !== 'exempt') throw err;
      console.log(`::warning::Could not set the ${STATUS_CONTEXT} status: ${err.message}`);
    }
  }
  if (actions.convertToDraft) await gh.graphql(CONVERT_TO_DRAFT, { id: pr.node_id });
  if (actions.close) await gh.call('PATCH', `/pulls/${pr.number}`, { state: 'closed' });
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const env = process.env;
  for (const k of ['GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'GITHUB_EVENT_PATH']) {
    if (!env[k]) throw new Error(`${k} is not set`);
  }
  const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  const number = event.pull_request?.number;
  if (!Number.isInteger(number)) throw new Error('the event has no pull request');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const policy = loadPolicy(path.join(root, POLICY_FILE));
  const server = env.GITHUB_SERVER_URL || 'https://github.com';
  const apiUrl = env.GITHUB_API_URL || 'https://api.github.com';
  const gh = github({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY, apiUrl,
    graphqlUrl: env.GITHUB_GRAPHQL_URL || `${apiUrl}/graphql` });

  // Fresh state: the event payload may be older than the pull request (labels, draft, head).
  const pr = await gh.call('GET', `/pulls/${number}`);
  if (pr.state !== 'open') { console.log(`Pull request #${number} is ${JSON.stringify(pr.state)}; nothing to do.`); return; }
  const login = pr.user?.login || '';
  const authorCanWrite = login !== DEPENDABOT &&
    hasWriteAccess(await gh.call('GET', `/collaborators/${encodeURIComponent(login)}/permission`, undefined, { allow404: true }));
  let commits = [], files = [], openPrs = [];
  if (login !== DEPENDABOT && !authorCanWrite) {
    [commits, files, openPrs] = await Promise.all([
      gh.list(`/pulls/${number}/commits`, 3), // the API stops at 250 commits
      gh.list(`/pulls/${number}/files`, 5),   // over the file cap long before 500 files
      gh.list('/pulls?state=open&sort=created&direction=asc', 10),
    ]);
  }
  const docsUrl = `${server}/${env.GITHUB_REPOSITORY}/blob/HEAD/docs/agent-contributions.md`;
  const result = evaluate({ policy, action: event.action, pr, commits, files, openPrs, authorCanWrite, docsUrl });

  // Untrusted strings go to the log JSON-encoded, so a crafted file name cannot start a workflow command line.
  console.log(`Pull request #${number} by ${JSON.stringify(login)} (${event.action}): ${result.decision}` +
    `${result.exempt ? ` (${result.exempt})` : ''}${result.agent ? ', agent submission' : ''}`);
  for (const f of result.findings) {
    console.log(`  ${f.rule}${f.commit ? ` ${f.commit}` : ''}${f.file ? ` ${JSON.stringify(f.file)}` : ''}${f.line ? `:${f.line}` : ''}`);
  }
  if (env.GITHUB_STEP_SUMMARY && result.actions.comment) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${result.actions.comment}\n`);
  if (dryRun) {
    console.log(JSON.stringify({ ...result.actions, comment: undefined }, null, 2));
    if (result.actions.comment) console.log(`\n${result.actions.comment}`);
    return;
  }
  const targetUrl = env.GITHUB_RUN_ID ? `${server}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : undefined;
  await applyActions(gh, pr, result, targetUrl);
  if (result.decision === 'fail') {
    console.log(`::error::Contribution gate: ${result.findings.length} finding(s). The pull request comment explains each one.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(`contribution-gate: ${err.message}`); process.exit(2); });
}
