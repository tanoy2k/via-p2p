// The agent host's shell scripts with stand-ins for claude, script and launchctl (test/helpers/agent-scripts.js):
// login.sh clears the screen and the scrollback after the token was shown and says so, tests the token the way the
// host runs claude, and saves it private; install.sh and login.sh refuse a --label that could name a file outside
// ~/Library/LaunchAgents.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeBin, runScript } from './helpers/agent-scripts.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOGIN = path.join(REPO, 'scripts', 'agent-host', 'login.sh');
const INSTALL = path.join(REPO, 'scripts', 'agent-host', 'install.sh');
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'via-agent-host-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const home = () => fs.mkdtempSync(path.join(ROOT, 'home-'));

test('login.sh: the token shown while signing in is cleared from the screen and the scrollback, then saved private', () => {
  const f = fakeBin(ROOT), h = home();
  const conf = path.join(h, 'conf');
  const r = runScript(LOGIN, ['pip', '--conf', conf, '--model', 'haiku'], { bin: f.bin, home: h });
  assert.equal(r.code, 0, r.out);
  const shown = r.out.indexOf(f.token);
  assert.ok(shown >= 0, 'setup-token shows it while signing in');
  const cleared = r.out.indexOf('\x1b[3J', shown);
  assert.ok(cleared > shown, 'then the scrollback is cleared (ESC [3J)');
  assert.ok(r.out.indexOf('\x1b[2J', shown) > shown, 'and the screen');
  assert.match(r.out.slice(cleared), /scrollback[\s\S]*tmux[\s\S]*log/, 'and the person is told to clear session logs');
  assert.ok(!r.out.slice(cleared).includes(f.token), 'never shown again');
  const file = path.join(conf, 'claude-oauth-token');
  assert.equal(fs.readFileSync(file, 'utf8').trim(), f.token);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(fs.statSync(conf).mode & 0o777, 0o700);
  assert.deepEqual(fs.readdirSync(conf), ['claude-oauth-token'], 'the screen recording is gone');
  assert.match(f.calls(), /claude -p .*--tools {2}--strict-mcp-config --setting-sources {2}--no-session-persistence/, 'checked as the host runs claude');
  assert.match(f.calls(), /launchctl kickstart -k gui\/\d+\/app\.via\.agent\.pip/);
});

test('login.sh refuses a --label with anything but letters, digits, dots, dashes and underscores', () => {
  for (const label of ['../../x', 'a/b', 'a b', '']) {
    const f = fakeBin(ROOT), h = home();
    const r = runScript(LOGIN, ['pip', '--conf', path.join(h, 'conf'), '--label', label], { bin: f.bin, home: h });
    assert.equal(r.code, 1, label);
    assert.equal(f.calls(), '', 'nothing runs');
    assert.ok(!fs.existsSync(path.join(h, 'conf', 'claude-oauth-token')));
  }
});

test('install.sh refuses such a --label, so --uninstall never removes a file outside ~/Library/LaunchAgents', () => {
  const f = fakeBin(ROOT), h = home();
  const outside = path.join(h, 'evil.plist');
  fs.writeFileSync(outside, 'keep me');
  for (const label of ['../../evil', '../evil', 'x/../../evil', 'a b']) {
    const r = runScript(INSTALL, ['pip', '--label', label, '--uninstall'], { bin: f.bin, home: h });
    assert.equal(r.code, 1, label);
    assert.match(r.out, /--label takes letters, digits, dots, dashes and underscores only/);
  }
  assert.equal(fs.readFileSync(outside, 'utf8'), 'keep me');
  assert.equal(f.calls(), '', 'launchctl is never called');
  // A valid label: --uninstall removes its own plist and nothing else.
  const agents = path.join(h, 'Library', 'LaunchAgents');
  fs.mkdirSync(agents, { recursive: true });
  fs.writeFileSync(path.join(agents, 'my.agent_1-x.plist'), 'x');
  fs.writeFileSync(path.join(agents, 'other.plist'), 'x');
  const r = runScript(INSTALL, ['pip', '--label', 'my.agent_1-x', '--uninstall'], { bin: f.bin, home: h });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(fs.readdirSync(agents), ['other.plist']);
  const dry = runScript(INSTALL, ['pip', '--dry-run'], { bin: f.bin, home: h });
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /<string>app\.via\.agent\.pip<\/string>/);
});
