// Runs the agent host's shell scripts (login.sh, install.sh) with stand-ins first in PATH: `claude` (setup-token
// prints a made-up token; -p answers like a working login only when it gets that token, an empty config folder of
// its own and no settings), `script` (runs the command and keeps what it printed), `launchctl` (records its arguments)
// and HOME pointing at a throwaway folder. Nothing real is signed in to, loaded or removed.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function fakeBin(root) {
  const bin = fs.mkdtempSync(path.join(root, 'bin-'));
  const token = `sk-ant-oat01-${crypto.randomBytes(30).toString('base64url')}`;
  const calls = path.join(bin, 'calls.log');
  const write = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
  write('claude', `echo "claude $*" >> "${calls}"
if [[ "$1" == setup-token ]]; then echo "Your token:"; echo "${token}"; exit 0; fi
cfg_ok=0; [[ -n "$CLAUDE_CONFIG_DIR" && -d "$CLAUDE_CONFIG_DIR" && -z "$(ls -A "$CLAUDE_CONFIG_DIR")" ]] && cfg_ok=1
src_ok=0; prev=""; for a in "$@"; do [[ "$prev" == --setting-sources && -z "$a" ]] && src_ok=1; prev="$a"; done
if [[ "$CLAUDE_CODE_OAUTH_TOKEN" == "${token}" && $cfg_ok == 1 && $src_ok == 1 ]]; then echo '{"type":"result","is_error":false,"result":"ok"}'; else echo '{"type":"result","is_error":true}'; exit 1; fi`);
  // macOS: script -q <file> <command...>; elsewhere: script -q -c <command> <file>
  write('script', `shift
if [[ "$1" == -c ]]; then cmd="$2"; file="$3"; /bin/bash -c "$cmd" | tee "$file"; else file="$1"; shift; "$@" | tee "$file"; fi`);
  write('launchctl', `echo "launchctl $*" >> "${calls}"; exit 1`);
  return { bin, token, calls: () => (fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8') : '') };
}

export function runScript(script, args, { bin, home, env = {} }) {
  const r = spawnSync('bash', [script, ...args], {
    encoding: 'utf8',
    env: { PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin:${path.dirname(process.execPath)}`, HOME: home, TERM: 'dumb', ...env },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
