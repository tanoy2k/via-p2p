// Files and folders of the Vía agent host (docs/agent-host.md). Each agent keeps its own private folder (mode 700),
// every file in it mode 600, and refuses to read a JSON file that other users could read. Nothing here resolves a
// path when the module loads, so a test can point HOME at a temporary folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// An error the command line can show as it is, or translate by its code.
export class HostError extends Error {
  constructor(code, params = {}, message = code) {
    super(message);
    this.code = code;
    this.params = params;
  }
}

// An agent's name: it names its folders and its launchd label (app.via.agent.<name>).
export const AGENT_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
export function checkName(name) {
  const n = String(name ?? '');
  if (!AGENT_NAME.test(n)) throw new HostError('bad-name', { name: n }, `"${n}" is not a valid agent name: lower-case letters, digits and dashes, up to 40.`);
  return n;
}

// The two networks of a Vía core (docs/test-network.md): 'canary' is the test network.
export const NETWORKS = ['canary', 'production'];

export const defaultConfDir = (name) => path.join(os.homedir(), '.config', 'via-agents', name);
export function defaultProfileDir(name, network) {
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'ViaAgents', name, network);
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'via-agents', name, network);
}

export function privateDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  return dir;
}

// Owner-only: no permission bit for the group or for others.
export const ownerOnly = (st) => (st.mode & 0o077) === 0;

// A JSON file that only this user may read, or null when it does not exist. A file others can read is refused.
export function readJson(file) {
  if (!fs.existsSync(file)) return null;
  if (!ownerOnly(fs.statSync(file))) throw new HostError('file-mode', { file }, `${file} must be readable by its owner only (chmod 600).`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Written to a temporary file and renamed, so a reader never sees half a file.
export function writeText(file, text) {
  privateDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, file);
}
export const writeJson = (file, data) => writeText(file, JSON.stringify(data, null, 1));

// One JSON object per line. appendFileSync's mode only applies when it creates the file, hence the chmod.
export function appendLine(file, value) {
  privateDir(path.dirname(file));
  fs.appendFileSync(file, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}

// 'YYYY-MM-DD' / 'YYYY-MM' in local time: the daily budget and the monthly files follow the machine's calendar.
const pad = (n) => String(n).padStart(2, '0');
export const localDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const localMonth = (ms) => localDay(ms).slice(0, 7);
