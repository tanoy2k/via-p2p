import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkPath, checkText, MAX_BYTES, WORKERS_DEV_ALLOWLIST } from '../scripts/check-public-tree.mjs';

// This file is itself checked by the gate, so leak samples are assembled at run time and never appear literally.
const at = '@';
const personalEmail = 'jane.doe' + at + 'mail-provider.net';
const macHome = '/' + 'Users/' + 'jane/projects/via';
const linuxHome = '/' + 'home/' + 'jane/.config/via';
const winHome = 'C:' + '\\\\' + 'Users' + '\\\\' + 'jane' + '\\\\AppData';
const privateWorker = 'https://relay.acme-corp' + '.workers.dev/v1';
const rules = (findings) => findings.map(f => f.rule);

test('public tree gate: forbidden paths', () => {
  for (const p of ['AGENTS.md', 'sub/CLAUDE.md', 'VALIDATION.md', 'VALIDATION-2.md', 'NOTES.txt',
    'docs/ROADMAP-2027.md', 'docs/research/DICTAMEN-x.md', 'docs/REVISIO\u0301N-x.md', 'docs/PILOTO.md', '.env', 'app/.env.local']) {
    assert.ok(rules(checkPath(p)).includes('forbidden-path'), p);
  }
  for (const p of ['README.md', 'LICENSE', 'docs/groups.md', 'branding/via/START-HERE.txt', 'core/validation.js', '.env.example']) {
    assert.deepEqual(checkPath(p), [], p);
  }
});

test('public tree gate: binaries and large files', () => {
  for (const p of ['android/app/src/main/jniLibs/arm64-v8a/libx.so', 'kit.zip', 'lib/x.jar', 'Via.apk', 'release.keystore',
    'upload.jks', 'cert.p12', 'key.pem']) {
    assert.ok(rules(checkPath(p)).includes('binary'), p);
  }
  assert.deepEqual(checkPath('android/gradle/wrapper/gradle-wrapper.jar'), []);
  assert.deepEqual(rules(checkPath('assets/big.png', MAX_BYTES + 1)), ['large-file']);
  assert.deepEqual(checkPath('assets/small.png', MAX_BYTES), []);
});

test('public tree gate: e-mail addresses', () => {
  const hit = checkText('docs/a.md', `line one\ncontact: ${personalEmail}\n`);
  assert.deepEqual(hit.map(f => [f.rule, f.line, f.column]), [['email', 2, 10]]);
  const ok = [
    'Signed-off-by: Jane <jane' + at + 'users.noreply.github.com>',
    'noreply' + at + 'vendor.io', 'a' + at + 'example.com', 'b' + at + 'eval.invalid', 'c' + at + 'host.test',
    'git' + at + 'github.com:org/repo.git', 'icon' + at + '2x.png', '@noble/post-quantum' + at + '0.8.0',
    'https://user:pw' + at + 'via.example.org/x', 'https://evil.example' + at + 'other.net/',
  ].join('\n');
  assert.deepEqual(checkText('docs/b.md', ok), []);
  assert.deepEqual(checkText('package-lock.json', personalEmail), [], 'lockfiles carry registry text');
});

test('public tree gate: home folders', () => {
  const winSingle = 'C:' + '\\' + 'Users' + '\\' + 'jane' + '\\x';
  for (const sample of [macHome, linuxHome, winHome, winSingle, 'C:/' + 'Users/jane/x', 'file://' + macHome]) {
    assert.deepEqual(rules(checkText('scripts/x.mjs', `const p = '${sample}';`)), ['home-path'], sample);
  }
  for (const sample of ['/' + 'home/runner/work', '/' + 'Users/Shared/x', '/' + 'Users/<name>/', 'https://example.com/home/jane']) {
    assert.deepEqual(checkText('docs/x.md', sample), [], sample);
  }
});

test('public tree gate: LAN addresses outside tests', () => {
  assert.deepEqual(rules(checkText('docs/lan.md', 'open http://192.168.1.20:47890 or 10.0.0.7')), ['lan-address', 'lan-address']);
  assert.deepEqual(checkText('test/lan.test.js', '192.168.1.20 10.0.0.7'), []);
  assert.deepEqual(checkText('test/java-interop/trust.mjs', '192.168.1.20'), []);
  assert.deepEqual(checkText('core/ssrf.js', '10.0.0.0/8 192.168.0.0/16 192.168.1.255 192.0.2.10 v10.1.2.3 1.10.0.0.1'), []);
});

test('public tree gate: workers.dev hostnames', () => {
  assert.deepEqual(rules(checkText('docs/relay.md', privateWorker)), ['workers-dev']);
  assert.deepEqual(checkText(WORKERS_DEV_ALLOWLIST[0], privateWorker), []);
  const placeholders = ['https://via-relay.tucuenta' + '.workers.dev', 'https://x.example' + '.workers.dev',
    'https://mi-worker' + '.workers.dev', 'https://via-relay.your-account' + '.workers.dev'].join('\n');
  assert.deepEqual(checkText('renderer/v2/x.js', placeholders), []);
});

test('public tree gate: CLI checks the tracked files of the repository it runs in', (t) => {
  const script = path.resolve('scripts/check-public-tree.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'via-public-tree-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });
  git('init', '-q');
  fs.mkdirSync(path.join(dir, 'docs'));
  fs.writeFileSync(path.join(dir, 'README.md'), 'Write to a' + at + 'example.com\n');
  fs.writeFileSync(path.join(dir, 'untracked.md'), personalEmail + '\n');
  git('add', 'README.md');
  const clean = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /1 tracked files, no findings/);

  fs.writeFileSync(path.join(dir, 'docs', 'setup.md'), `Owner: ${personalEmail}\nPath: ${macHome}\n`);
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'rules\n');
  git('add', 'docs', 'AGENTS.md');
  const dirty = spawnSync(process.execPath, [script], { cwd: path.join(dir, 'docs'), encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true' } });
  assert.equal(dirty.status, 1);
  assert.match(dirty.stdout, /^AGENTS\.md: \[forbidden-path\]/m);
  assert.match(dirty.stdout, /^docs\/setup\.md:1:8: \[email\]/m);
  assert.match(dirty.stdout, /^docs\/setup\.md:2:7: \[home-path\]/m);
  assert.match(dirty.stdout, /^::error file=docs\/setup\.md,line=1,col=8,title=public tree email::/m);
  assert.doesNotMatch(dirty.stdout, /untracked\.md/, 'only tracked files are checked');
  assert.ok(!dirty.stdout.includes(personalEmail) && !dirty.stdout.includes('jane/projects'), 'the log never repeats the leaked value');
});
