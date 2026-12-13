import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as gate from '../scripts/contribution-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Credential samples are assembled at run time so that no secret scanner mistakes this file for a leak.
const at = '@';
const AUTHOR = 'outside-dev';
const EMAIL = '1234+outside-dev' + at + 'users.noreply.github.com';
const GH_TOKEN = 'gh' + 'p_' + 'A1b2C3d4E5f6G7h8I9j0'.repeat(2);
const AWS_KEY = 'AK' + 'IA' + 'Z7Q4X2M9K5W3R8T6';
const PRIVATE_KEY = '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----';
const SK_KEY = 's' + 'k-' + 'proj-' + 'Zx81Qa72Ws63Ed54Rf45Tg36';
const RANDOM_B64 = createHash('sha256').update('not a real key').digest('base64'); // 44 random-looking characters

const pr = (over = {}) => ({
  number: 42, node_id: 'PR_test42', state: 'open', draft: false, user: { login: AUTHOR, type: 'User' },
  body: 'Fixes a typo.', labels: [], head: { sha: 'ab'.repeat(20) }, additions: 1, deletions: 1, changed_files: 1,
  commits: 1, ...over,
});
const commit = ({ sha = 'c0ffee'.padEnd(40, '0'), login = AUTHOR, email = EMAIL, verified = true, reason, message,
  parents = [{ sha: 'p'.repeat(40) }] } = {}) => ({
  sha, parents, author: login === null ? null : { login },
  commit: {
    author: { name: 'Outside Dev', email },
    message: message ?? `fix: typo\n\nSigned-off-by: Outside Dev <${email}>`,
    verification: { verified, reason: reason ?? (verified ? 'valid' : 'unsigned') },
  },
});
const file = (over = {}) => ({ filename: 'core/x.js', status: 'modified', additions: 1, deletions: 1, changes: 2,
  patch: '@@ -1,1 +1,1 @@\n-old\n+new', ...over });
const added = (lines, start = 1) => `@@ -0,0 +${start},${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}`;

const run = (over = {}) => gate.evaluate({ policy: gate.DEFAULT_POLICY, action: 'opened', pr: pr(), commits: [commit()],
  files: [file()], openPrs: [], docsUrl: 'https://github.com/example/repo/blob/HEAD/docs/agent-contributions.md', ...over });
const rules = (r) => r.findings.map((f) => f.rule);

test('contribution gate: a clean pull request passes and is labelled', () => {
  const r = run();
  assert.equal(r.decision, 'pass');
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.actions.addLabels, [gate.LABELS.pass]);
  assert.deepEqual(r.actions.removeLabels, []);
  assert.equal(r.actions.status.state, 'success');
  assert.equal(r.actions.convertToDraft, false);
  assert.equal(r.actions.close, false);
  assert.ok(r.actions.comment.startsWith(gate.STICKY_MARKER));
  const flipped = run({ pr: pr({ labels: [{ name: gate.LABELS.fail }, { name: gate.LABELS.pass }] }) });
  assert.deepEqual([flipped.actions.addLabels, flipped.actions.removeLabels], [[], [gate.LABELS.fail]]);
});

test('contribution gate: unsigned commit fails and converts to draft', () => {
  const r = run({ commits: [commit({ verified: false, reason: 'unsigned' })] });
  assert.deepEqual(rules(r), ['unsigned-commit']);
  assert.equal(r.decision, 'fail');
  assert.equal(r.actions.convertToDraft, true);
  assert.equal(r.actions.close, false);
  assert.deepEqual(r.actions.addLabels, [gate.LABELS.fail]);
  assert.equal(r.actions.status.state, 'failure');
  assert.match(r.actions.comment, /not marked Verified/);
  assert.equal(run({ pr: pr({ draft: true }), commits: [commit({ verified: false })] }).actions.convertToDraft, false, 'already a draft');
  const lenient = { ...gate.DEFAULT_POLICY, requireVerifiedSignature: false };
  assert.equal(run({ policy: lenient, commits: [commit({ verified: false })] }).decision, 'pass');
});

test('contribution gate: commit author must be the pull request author', () => {
  assert.deepEqual(rules(run({ commits: [commit({ login: 'someone-else' })] })), ['author-mismatch']);
  assert.deepEqual(rules(run({ commits: [commit({ login: null })] })), ['author-mismatch'], 'e-mail not linked to an account');
  assert.equal(run({ commits: [commit({ login: 'Outside-Dev' })] }).decision, 'pass', 'logins compare case-insensitively');
  // A merge commit (for example GitHub's "Update branch") only needs a verified signature.
  const merge = commit({ login: 'maintainer', message: 'Merge branch main', parents: [{ sha: '1' }, { sha: '2' }] });
  assert.equal(run({ commits: [commit(), merge], pr: pr({ commits: 2 }) }).decision, 'pass');
  const unsignedMerge = { ...merge, commit: { ...merge.commit, verification: { verified: false, reason: 'unsigned' } } };
  assert.deepEqual(rules(run({ commits: [unsignedMerge] })), ['unsigned-commit']);
});

test('contribution gate: DCO sign-off must match the commit author e-mail', () => {
  const other = 'someone' + at + 'example.com';
  assert.deepEqual(rules(run({ commits: [commit({ message: `fix: x\n\nSigned-off-by: Someone <${other}>` })] })), ['dco-mismatch']);
  assert.deepEqual(rules(run({ commits: [commit({ message: 'fix: x' })] })), ['dco-missing']);
  assert.deepEqual(rules(run({ commits: [commit({ message: `fix: x\n\nSigned-off-by: <${EMAIL}>` })] })), ['dco-missing'], 'a name is required');
  // Machine account plus its human owner: the line that matches the author is enough.
  const two = `feat: y\n\nAgent: example-agent 2.1\nSigned-off-by: Outside Dev <${EMAIL.toUpperCase()}>\nSigned-off-by: Jane <${other}>`;
  assert.equal(run({ commits: [commit({ message: two })] }).decision, 'pass');
  const lenient = { ...gate.DEFAULT_POLICY, requireDcoMatch: false };
  assert.equal(run({ policy: lenient, commits: [commit({ message: `fix: x\n\nSigned-off-by: Someone <${other}>` })] }).decision, 'pass');
  assert.deepEqual(gate.signOffEmails(`x\nSigned-off-by: A <A${at}Example.com>\nsigned-off-by: B <b${at}example.com> \nNot-Signed-off-by: C <c${at}example.com>`),
    ['a' + at + 'example.com', 'b' + at + 'example.com']);
});

test('contribution gate: forbidden paths and binary files', () => {
  for (const filename of ['.github/workflows/ci.yml', '.github/agent-contrib.json', 'package-lock.json',
    'infra/relay/package-lock.json', 'skills-lock.json', 'vendor/cloudflared/LICENSE', 'release/v1/notes.md',
    'release/v0.15.0/Via.dmg', 'certs/server.pem', 'id_ed25519.key', '.env', 'app/.env.local', '.GitHub/workflows/x.yml', '.github/workflows/a\nb.yml']) {
    assert.ok(rules(run({ files: [file({ filename })] })).includes('forbidden-path'), filename);
  }
  assert.ok(rules(run({ files: [file({ filename: '.github/CODEOWNERS', status: 'removed', patch: '@@ -1 +0,0 @@\n-x' })] })).includes('forbidden-path'), 'deleting counts');
  assert.ok(rules(run({ files: [file({ filename: 'docs/ci.md', previous_filename: '.github/workflows/ci.yml', status: 'renamed' })] })).includes('forbidden-path'), 'renaming out counts');
  for (const filename of ['docs/github.md', 'core/vendor.js', 'test/env.test.js', 'docs/release-notes.md', 'scripts/packaging.mjs']) {
    assert.deepEqual(rules(run({ files: [file({ filename })] })), [], filename);
  }
  const png = file({ filename: 'assets/new.png', status: 'added', changes: 0, additions: 0, deletions: 0, patch: undefined });
  assert.deepEqual(rules(run({ files: [png] })), ['binary-file']);
  assert.deepEqual(rules(run({ files: [{ ...png, status: 'removed' }] })), [], 'removing a binary is fine');
  assert.deepEqual(rules(run({ files: [file({ filename: 'tools/blob', status: 'added', changes: 0, patch: undefined })] })), ['binary-file'], 'no patch, no lines');
  assert.deepEqual(rules(run({ files: [file({ filename: 'core/huge.js', changes: 900, patch: undefined })] })), ['unscannable']);
  const relaxed = { ...gate.DEFAULT_POLICY, forbidBinaryFiles: false };
  assert.deepEqual(rules(run({ policy: relaxed, files: [png] })), []);
});

test('contribution gate: oversize diff', () => {
  assert.deepEqual(rules(run({ pr: pr({ changed_files: 21 }) })), ['too-many-files']);
  assert.deepEqual(rules(run({ pr: pr({ additions: 700, deletions: 101 }) })), ['too-many-lines']);
  assert.equal(run({ pr: pr({ changed_files: 20, additions: 400, deletions: 400 }) }).decision, 'pass', 'the caps are inclusive');
  const small = { ...gate.DEFAULT_POLICY, maxFiles: 2, maxChangedLines: 10 };
  const files = [file(), file({ filename: 'core/y.js' }), file({ filename: 'core/z.js', additions: 9, changes: 9 })];
  assert.deepEqual(rules(run({ policy: small, pr: pr({ changed_files: undefined, additions: undefined }), files })), ['too-many-files', 'too-many-lines'],
    'falls back to the files list');
  assert.deepEqual(rules(run({ pr: pr({ commits: 260 }) })), ['too-many-commits']);
});

test('contribution gate: secrets in added lines', () => {
  const patch = added(['const a = 1;', `const token = '${GH_TOKEN}';`, `aws = ${AWS_KEY}`, PRIVATE_KEY, `key: ${SK_KEY}`,
    `blob = "${RANDOM_B64}"`], 10);
  const r = run({ files: [file({ patch })] });
  assert.deepEqual(r.findings.map((f) => [f.rule, f.line]), [['secret', 11], ['secret', 12], ['secret', 13], ['secret', 14], ['high-entropy', 15]]);
  assert.equal(r.decision, 'fail');
  const everything = JSON.stringify(r);
  for (const value of [GH_TOKEN, AWS_KEY, SK_KEY, RANDOM_B64]) assert.ok(!everything.includes(value), 'the value is never repeated');
  // Removed lines and context lines are not scanned; line numbers follow the new file.
  const mixed = `@@ -5,3 +5,3 @@\n context\n-old ${GH_TOKEN}\n+new line\n ${GH_TOKEN}`;
  assert.deepEqual(gate.scanPatch(mixed), []);
  assert.deepEqual(gate.addedLines('@@ -1,2 +1,3 @@\n a\n+b\n c\n+d').map((l) => l.line), [2, 4]);
  // Not secrets: hex digests, long identifiers, word paths, CSS-like names, alphabets.
  const benign = ['e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'registerServiceWorkerForOfflineMode2024',
    'VIA_HOST/bin/aarch64-linux-android21-clang', 'class="sk-skeleton-loading-animation-wide"',
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'];
  assert.deepEqual(gate.scanPatch(added(benign)), []);
  // Test vectors may hold random-looking data, but never credentials.
  const vectors = file({ filename: 'test/vectors/x.json', patch: added([`"k": "${RANDOM_B64}"`, `"t": "${GH_TOKEN}"`]) });
  assert.deepEqual(run({ policy: { ...gate.DEFAULT_POLICY, entropyScanIgnorePaths: ['test/vectors/**'] }, files: [vectors] }).findings.map((f) => [f.rule, f.line]),
    [['secret', 2]]);
});

test('contribution gate: open pull request cap', () => {
  const others = (author, ...numbers) => numbers.map((number) => ({ number, user: { login: author } }));
  const over = run({ openPrs: [...others(AUTHOR, 7, 9, 12), ...others('someone-else', 1, 2, 3, 4)], pr: pr({ number: 42 }) });
  assert.equal(over.decision, 'closed-over-cap');
  assert.deepEqual(rules(over), ['open-pr-cap']);
  assert.equal(over.actions.close, true);
  assert.equal(over.actions.convertToDraft, false);
  assert.match(over.actions.comment, /limit for outside contributors is 3/);
  // The oldest three stay open; it is the newest that goes.
  assert.equal(run({ openPrs: others(AUTHOR, 42, 50, 51, 52), pr: pr({ number: 42 }) }).decision, 'pass');
  assert.equal(run({ openPrs: others(AUTHOR, 7, 9, 42) }).decision, 'pass', 'at the cap, not past it');
  assert.equal(run({ openPrs: others('someone-else', 1, 2, 3, 4, 5) }).decision, 'pass', 'other authors do not count');
});

test('contribution gate: Dependabot and collaborators with write access are exempt', () => {
  const failing = { commits: [commit({ verified: false, message: 'x' })], files: [file({ filename: '.github/workflows/ci.yml' })] };
  for (const r of [run({ ...failing, pr: pr({ user: { login: 'dependabot[bot]', type: 'Bot' } }) }), run({ ...failing, authorCanWrite: true })]) {
    assert.equal(r.decision, 'exempt');
    assert.deepEqual(r.findings, []);
    assert.equal(r.actions.comment, null);
    assert.deepEqual([r.actions.addLabels, r.actions.removeLabels, r.actions.close, r.actions.convertToDraft], [[], [], false, false]);
    assert.equal(r.actions.status.state, 'success', 'the required status still reports');
  }
  assert.equal(gate.hasWriteAccess({ permission: 'admin', role_name: 'admin' }), true);
  assert.equal(gate.hasWriteAccess({ permission: 'write', role_name: 'maintain' }), true);
  assert.equal(gate.hasWriteAccess({ permission: 'write', role_name: 'write' }), true);
  assert.equal(gate.hasWriteAccess({ permission: 'read', role_name: 'triage' }), false);
  assert.equal(gate.hasWriteAccess({ permission: 'read', role_name: 'read' }), false);
  assert.equal(gate.hasWriteAccess(null), false, 'not a collaborator');
  assert.equal(run({ ...failing, pr: pr({ user: { login: 'dependabot', type: 'User' } }) }).decision, 'fail', 'only the real bot login');
});

test('contribution gate: accepting false closes new pull requests politely', () => {
  const closed = { ...gate.DEFAULT_POLICY, accepting: false };
  for (const action of ['opened', 'reopened']) {
    const r = run({ policy: closed, action });
    assert.equal(r.decision, 'closed-not-accepting', action);
    assert.equal(r.actions.close, true);
    assert.match(r.actions.comment, /Thank you/);
    assert.match(r.actions.comment, /Issues are still open/);
  }
  assert.equal(run({ policy: closed, action: 'synchronize' }).decision, 'pass', 'pull requests already open are not closed');
  assert.equal(run({ policy: closed, authorCanWrite: true }).decision, 'exempt');
});

test('contribution gate: agent label and maintainer override', () => {
  const trailer = run({ commits: [commit({ message: `feat: z\n\nAgent: example-agent 2.1 (model-x)\nSigned-off-by: Outside Dev <${EMAIL}>` })] });
  assert.equal(trailer.agent, true);
  assert.deepEqual(trailer.actions.addLabels, ['agent', gate.LABELS.pass]);
  assert.equal(run({ pr: pr({ body: `Change.\n\n${gate.SUBMISSION_MARKER} v1 -->` }) }).agent, true);
  assert.equal(run({ pr: pr({ body: 'Made by an agent? Commits carry an `Agent:` trailer.' }) }).agent, false);
  assert.deepEqual(run({ pr: pr({ body: 'Agent: x', labels: [{ name: 'agent' }] }) }).actions.addLabels, [gate.LABELS.pass]);

  const failing = { commits: [commit({ verified: false })] };
  const overridden = run({ ...failing, action: 'ready_for_review', pr: pr({ labels: [{ name: gate.LABELS.override }] }) });
  assert.equal(overridden.decision, 'override');
  assert.equal(overridden.actions.convertToDraft, false);
  assert.equal(overridden.actions.status.state, 'success');
  assert.deepEqual(overridden.actions.addLabels, [gate.LABELS.fail]);
  const pushed = run({ ...failing, action: 'synchronize', pr: pr({ labels: [{ name: gate.LABELS.override }] }) });
  assert.equal(pushed.decision, 'fail', 'a new push needs a new look');
  assert.deepEqual(pushed.actions.removeLabels, [gate.LABELS.override]);
  assert.equal(pushed.actions.convertToDraft, true);
});

test('contribution gate: one sticky comment, found by a stable marker', () => {
  assert.equal(gate.STICKY_MARKER, '<!-- via-contribution-gate -->');
  const comments = [
    { id: 1, user: { login: AUTHOR, type: 'User' }, body: `${gate.STICKY_MARKER} fake` },
    { id: 2, user: { login: 'github-actions[bot]', type: 'Bot' }, body: 'Some other bot note' },
    { id: 3, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `${gate.STICKY_MARKER}\n### Contribution gate: passed` },
  ];
  assert.equal(gate.findStickyComment(comments).id, 3, 'only the bot comment with the marker');
  assert.equal(gate.findStickyComment(comments.slice(0, 2)), null);
  const cases = [run(), run({ commits: [commit({ verified: false })] }), run({ policy: { ...gate.DEFAULT_POLICY, accepting: false } }),
    run({ openPrs: [1, 2, 3].map((number) => ({ number, user: { login: AUTHOR } })) })];
  for (const r of cases) assert.ok(r.actions.comment.startsWith(`${gate.STICKY_MARKER}\n`), r.decision);
  assert.equal(run().actions.comment, run().actions.comment, 'same input, same comment: no edit when nothing changed');
});

test('contribution gate: untrusted names cannot break out of the comment', () => {
  const filename = '.github/x`](https://evil.example)\n@everyone\n<!-- via-contribution-gate -->.yml';
  const { comment } = run({ files: [file({ filename })] }).actions;
  const line = comment.split('\n').find((l) => l.includes('evil.example'));
  assert.ok(line.startsWith('- `') && !line.slice(3).includes('`](') && (line.match(/`/g) || []).length === 2, line);
  assert.ok(!comment.split('\n').some((l) => l.startsWith('@everyone')));
});

test('contribution gate: policy file and path patterns', () => {
  const policy = gate.parsePolicy(read('.github/agent-contrib.json'));
  assert.equal(policy.schema, 'via.agent-contrib/1');
  assert.deepEqual([policy.accepting, policy.maxOpenPrsPerAuthor, policy.maxFiles, policy.maxChangedLines,
    policy.requireVerifiedSignature, policy.requireDcoMatch], [true, 3, 20, 800, true, true]);
  for (const p of gate.DEFAULT_POLICY.forbiddenPaths) assert.ok(policy.forbiddenPaths.includes(p), p);
  assert.throws(() => gate.parsePolicy('{"schema":"via.agent-contrib/2"}'), /schema/);
  assert.throws(() => gate.parsePolicy('{"schema":"via.agent-contrib/1","accepting":"no"}'), /accepting/);
  assert.throws(() => gate.parsePolicy('{"schema":"via.agent-contrib/1","maxFiles":0}'), /maxFiles/);
  assert.throws(() => gate.parsePolicy('{"schema":"via.agent-contrib/1","forbiddenPaths":".github/**"}'), /forbiddenPaths/);
  assert.equal(gate.parsePolicy('{"schema":"via.agent-contrib/1","futureField":1}').accepting, true, 'unknown fields are allowed');

  const m = (glob, p) => gate.globToRegExp(glob).test(p);
  assert.ok(m('.github/**', '.github/workflows/ci.yml') && !m('.github/**', 'docs/.github/x'));
  assert.ok(m('*.pem', 'a/b/c.pem') && !m('*.pem', 'a/b/c.pem.txt'));
  assert.ok(m('docs/*.md', 'docs/a.md') && !m('docs/*.md', 'docs/sub/a.md'));
  assert.ok(m('**/fixtures/**', 'fixtures/a') && m('**/fixtures/**', 'x/fixtures/a/b'));
});

// ---- Static checks of the workflows ----------------------------------------------------------------------------------

/** The workflow without its comments (the explanations name things the workflow itself must not do). */
const stripComments = (yml) => yml.split('\n').filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/\s+#\s.*$/, '')).join('\n');

/** Every `run:` command of a workflow, inline or block. */
function runCommands(yml) {
  const lines = yml.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    if (m[2] && !/^[|>][+-]?$/.test(m[2])) { out.push(m[2]); continue; }
    const indent = m[1].length;
    const block = [];
    for (let j = i + 1; j < lines.length && (!lines[j].trim() || lines[j].search(/\S/) > indent); j++) block.push(lines[j]);
    out.push(block.join('\n'));
  }
  return out;
}

test('contribution-gate.yml never checks out or runs pull request code', () => {
  const yml = stripComments(read('.github/workflows/contribution-gate.yml'));
  assert.match(yml, /^\s*pull_request_target:/m);
  for (const needle of ['head.sha', 'head.ref', 'head.repo', 'head.label', 'head_ref', 'refs/pull/', 'merge_commit_sha']) {
    assert.ok(!yml.includes(needle), `references the pull request head (${needle})`);
  }
  assert.ok(!yml.includes('ref: ${{ github.event.pull_request.head.sha }}'));
  assert.doesNotMatch(yml, /^\s*ref:/m, 'the checkout keeps its default (base) ref');
  assert.match(yml, /persist-credentials: false/);
  assert.doesNotMatch(yml, /^\s*cache:/m, 'no cache in a privileged workflow');
  for (const banned of [/\bnpm\s+(ci|test|install|i|run|exec)\b/, /\bnpx\b/, /\byarn\b/, /\bpnpm\b/]) {
    assert.doesNotMatch(yml, banned);
  }
  const commands = runCommands(yml);
  assert.deepEqual(commands, ['node scripts/contribution-gate.mjs']);
  for (const cmd of commands) assert.ok(!cmd.includes('${{'), 'no expressions inside shell commands');
  assert.match(yml, /\/scripts\/contribution-gate\.mjs/);
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts/contribution-gate.mjs')));
});

test('workflows: pinned actions, CI stays on pull_request', () => {
  for (const name of ['ci.yml', 'contribution-gate.yml', 'stale.yml']) {
    const yml = read(`.github/workflows/${name}`);
    const uses = [...yml.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)(.*)$/gm)];
    assert.ok(uses.length > 0, name);
    for (const [, ref, rest] of uses) {
      assert.match(ref, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${name}: ${ref} is pinned by full commit SHA`);
      assert.match(rest, /#\s*v\d/, `${name}: ${ref} names its version in a comment`);
    }
    assert.match(yml, /^\s*timeout-minutes:/m, `${name} has a timeout`);
  }
  const ci = stripComments(read('.github/workflows/ci.yml'));
  assert.ok(!ci.includes('pull_request_target'), 'CI runs pull request code, so it must never get a write token');
  assert.match(ci, /group: ci-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}/);
  assert.match(ci, /ready_for_review/);
  assert.match(ci, /--test-reporter=dot|test:ci/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.test, 'node --test test/*.test.js', 'npm test stays as it is');
  assert.match(pkg.scripts['test:ci'], /--test-reporter=dot --test-reporter-destination=stdout/);
});
