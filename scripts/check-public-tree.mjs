#!/usr/bin/env node
// Public tree leak gate: checks every file tracked by the git repository in the current directory and fails if one
// looks like private data or build material that does not belong in a public repository.
//
//   node scripts/check-public-tree.mjs
//
// Rules (generic on purpose: nothing here names a person or an account):
//   forbidden-path  agent instructions, private notes and review documents, loose .txt files at the root
//   binary          compiled or packaged binaries, archives and signing material
//   large-file      files over 1 MiB, unless listed in LARGE_FILE_ALLOWLIST
//   email           e-mail addresses, except noreply, documentation (example.*) and reserved test domains
//   home-path       home folders (/Users/<name>/, C:\Users\<name>\, /home/<name>/), except placeholder names
//   lan-address     192.168.x.x and 10.x.x.x addresses outside test files
//   workers-dev     *.workers.dev hostnames outside WORKERS_DEV_ALLOWLIST (placeholder accounts are fine)
//
// Findings print as path:line:column with the rule, never the matched value, so the log does not repeat a leak.
// Exit code: 0 clean, 1 findings, 2 the check could not run.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_BYTES = 1024 * 1024;

// Tracked files allowed to exceed MAX_BYTES. Add a path only after checking that it really must be in the repository.
export const LARGE_FILE_ALLOWLIST = [];

// The files that define the public relay endpoints (*.workers.dev). Any other file must not name a workers.dev host.
export const WORKERS_DEV_ALLOWLIST = [
  'core/remote.js',
  'core/local-http.js',
  'renderer/v2/v2.js',
  'android/app/src/main/java/app/via/android/Network.java',
  'infra/relay/worker.js',
  'scripts/build-pages.mjs',
];

const FORBIDDEN_PATHS = [
  [/(^|\/)(AGENTS|CLAUDE)\.md$/i, 'agent instructions are not published'],
  [/(^|\/)VALIDATION[^/]*$/, 'validation notes are not published'],
  [/^[^/]+\.txt$/i, 'loose .txt notes at the repository root are not published'],
  [/^docs\/(.*\/)?[^/]*(DICTAMEN|REVISI[OÓ]N|PROPUESTA|PRUEBA|ROADMAP|EVALUACI[OÓ]N|COORDINACI[OÓ]N|SEGUIMIENTO|PILOTO)[^/]*$/i,
    'internal review and planning documents are not published'],
  [/(^|\/)\.env(\.(?!example$)[^/]+)?$/i, 'environment files can hold credentials'],
];

const BINARY_EXT = /\.(so|dylib|dll|exe|zip|jar|apk|aab|dmg|deb|keystore|jks|p12|pfx|pem)$/i;
const BINARY_ALLOWED = [/(^|\/)gradle\/wrapper\/gradle-wrapper\.jar$/];

const TEST_FILE = /(^|\/)(test|tests|__tests__|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$/i;
const LOCKFILE = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;

const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;
// RFC 2606 / RFC 6761 names, documentation domains and no-reply services.
const EMAIL_OK_DOMAIN = /(^|\.)(example\.(com|net|org)|example|test|invalid|localhost)$|noreply|no-reply/i;
const EMAIL_OK_LOCAL = /^(no-?reply|git)$/i;
// A "domain" ending in a file extension is a file name such as icon@2x.png, not an address.
const FILE_EXT_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|icns|js|mjs|cjs|ts|css|json|md|html?|map|woff2?|ttf|otf|txt|xml|ya?ml)$/i;

const HOME_PATHS = [
  /(?<![\w.:-])\/Users\/([A-Za-z0-9._-]+)/g,
  /(?<![\w.-])\/home\/([A-Za-z0-9._-]+)/g,
  /\b[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)([A-Za-z0-9._-]+)/gi,
];
const PLACEHOLDER_USER = /^(runner|user|username|usuario|tu-?usuario|name|nombre|you|your-?name|yourname|me|example|shared|public|default|ubuntu|vscode|node|root)$/i;

const LAN = /(?<![\w.])(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})(?!\.?\d)(\/\d{1,2})?/g;

const WORKERS_DEV = /\b((?:[a-z0-9-]+\.)+)workers\.dev\b/gi;
const PLACEHOLDER_ACCOUNT = /^(example|account|subdomain|your-?account|your-?subdomain|tu-?cuenta|mi-?cuenta|my-?account)$/i;

const norm = p => p.normalize('NFC').replace(/\\/g, '/');

/** Rules that depend only on the path and size. */
export function checkPath(file, size = 0) {
  const p = norm(file);
  const out = [];
  for (const [re, why] of FORBIDDEN_PATHS) if (re.test(p)) out.push({ rule: 'forbidden-path', message: why });
  if (BINARY_EXT.test(p) && !BINARY_ALLOWED.some(re => re.test(p))) {
    out.push({ rule: 'binary', message: 'binaries, archives and signing material are not tracked; build or fetch them instead' });
  }
  if (size > MAX_BYTES && !LARGE_FILE_ALLOWLIST.includes(p)) {
    out.push({ rule: 'large-file', message: `larger than ${MAX_BYTES} bytes (add it to LARGE_FILE_ALLOWLIST only if it must be tracked)` });
  }
  return out;
}

function position(text, index) {
  let line = 1, last = -1;
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) { line++; last = i; }
  return { line, column: index - last };
}

// URL credentials (scheme://user:pass@host) are not e-mail addresses; blank them out keeping offsets.
const URL_USERINFO = /\b[a-z][a-z0-9+.-]*:\/\/[^\s/?#@'"`<>]*@/gi;

/** Rules that look inside a text file. Returns findings with 1-based line and column. */
export function checkText(file, text) {
  const p = norm(file);
  const out = [];
  const add = (rule, index, message) => out.push({ rule, message, ...position(text, index) });

  if (!LOCKFILE.test(p)) {
    const scrubbed = text.replace(URL_USERINFO, m => ' '.repeat(m.length));
    for (const m of scrubbed.matchAll(EMAIL)) {
      const [address, domain] = [m[0], m[1]];
      const local = address.slice(0, address.length - domain.length - 1);
      if (EMAIL_OK_DOMAIN.test(domain) || EMAIL_OK_LOCAL.test(local) || FILE_EXT_TLD.test(address)) continue;
      add('email', m.index, 'e-mail address (use a noreply or example.com address)');
    }
  }

  for (const re of HOME_PATHS) {
    for (const m of text.matchAll(re)) {
      if (PLACEHOLDER_USER.test(m[1])) continue;
      add('home-path', m.index, 'path inside a personal home folder');
    }
  }

  if (!TEST_FILE.test(p)) {
    for (const m of text.matchAll(LAN)) {
      const octets = m[1].split('.').map(Number);
      if (octets.some(n => n > 255)) continue;
      // Network ranges (CIDR, .0 network or .255 broadcast) describe address space, not a machine.
      if (m[2] || octets[3] === 0 || octets[3] === 255) continue;
      add('lan-address', m.index, 'private LAN address outside tests (use 192.0.2.x from RFC 5737 in docs)');
    }
  }

  if (!WORKERS_DEV_ALLOWLIST.includes(p)) {
    for (const m of text.matchAll(WORKERS_DEV)) {
      const labels = m[1].split('.').filter(Boolean);
      // A real worker is <worker>.<account>.workers.dev; one label or a placeholder account is an example.
      if (labels.length < 2 || PLACEHOLDER_ACCOUNT.test(labels[labels.length - 1])) continue;
      add('workers-dev', m.index, 'workers.dev hostname outside the relay endpoint files (WORKERS_DEV_ALLOWLIST)');
    }
  }
  return out;
}

const isBinary = buf => buf.subarray(0, 8000).includes(0);

/** Checks one tracked file on disk. */
export function checkFile(root, file) {
  const full = path.join(root, file);
  let st;
  try { st = fs.lstatSync(full); } catch { return []; } // tracked but deleted in the working tree
  if (st.isDirectory()) return []; // submodule
  const findings = checkPath(file, st.size);
  if (st.isSymbolicLink()) return findings.concat(checkText(file, fs.readlinkSync(full)));
  const buf = fs.readFileSync(full);
  if (isBinary(buf)) return findings;
  return findings.concat(checkText(file, buf.toString('utf8')));
}

export function trackedFiles(root) {
  return execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\0').filter(Boolean);
}

export function checkTree(root, files = trackedFiles(root)) {
  const results = [];
  for (const file of files) {
    for (const f of checkFile(root, file)) results.push({ file: norm(file), ...f });
  }
  return results;
}

function main() {
  let root;
  try {
    root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  } catch {
    console.error('check-public-tree: not inside a git repository.');
    process.exit(2);
  }
  const files = trackedFiles(root);
  const results = checkTree(root, files);
  const gha = process.env.GITHUB_ACTIONS === 'true';
  // Workflow command property values escape %, CR, LF, ':' and ','.
  const prop = v => String(v).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A').replace(/:/g, '%3A').replace(/,/g, '%2C');
  for (const r of results) {
    const where = r.line ? `${r.file}:${r.line}:${r.column}` : r.file;
    console.log(`${where}: [${r.rule}] ${r.message}`);
    if (gha) console.log(`::error file=${prop(r.file)}${r.line ? `,line=${r.line},col=${r.column}` : ''},title=${prop(`public tree ${r.rule}`)}::${r.message}`);
  }
  if (results.length) {
    console.log(`\ncheck-public-tree: ${results.length} finding(s) in ${new Set(results.map(r => r.file)).size} of ${files.length} tracked files.`);
    process.exit(1);
  }
  console.log(`check-public-tree: ${files.length} tracked files, no findings.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
