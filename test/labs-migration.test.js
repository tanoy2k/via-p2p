import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planLabsMigration, migrateLabs, checkLabsVault, encodeHelperReply, decodeHelperReply, LABS_HELPER_FLAG } from '../app/labs-migration.js';

// Fake keys: "Labs" and "Vía" wrap with different prefixes, so a vault wrapped for one never opens with the other.
const wrap = (tag, text) => Buffer.from(`${tag}:${Buffer.from(text, 'utf8').toString('base64')}`);
const open = (tag, bytes) => {
  const s = Buffer.from(bytes).toString('utf8');
  if (!s.startsWith(`${tag}:`)) throw new Error(`not wrapped for ${tag}`);
  return Buffer.from(s.slice(tag.length + 1), 'base64').toString('utf8');
};
const viaKeys = { protect: async t => wrap('via', t), unprotect: async b => open('via', b) };
const labsDecrypt = async bytes => Buffer.from(open('labs', bytes), 'utf8');

function setup({ vault = { private: { signingKey: 'k', network: 'production' }, public: { id: 'me' } }, toFiles = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'labs-mig-'));
  const from = path.join(root, 'ViaLabs'), to = path.join(root, 'Via');
  const fromData = path.join(from, 'data');
  fs.mkdirSync(path.join(fromData, 'files'), { recursive: true });
  fs.writeFileSync(path.join(fromData, 'vault'), wrap('labs', JSON.stringify(vault)));
  fs.writeFileSync(path.join(fromData, 'state.json'), JSON.stringify({ peers: [1, 2], dir: path.join(fromData, 'files') }));
  fs.writeFileSync(path.join(fromData, 'files', 'a.bin'), 'hola');
  fs.writeFileSync(path.join(fromData, 'runtime.json'), JSON.stringify({ pid: 999999999, port: 1 }));
  fs.writeFileSync(path.join(from, 'appearance.json'), '{"scale":1}');
  for (const [rel, body] of Object.entries(toFiles)) { fs.mkdirSync(path.dirname(path.join(to, rel)), { recursive: true }); fs.writeFileSync(path.join(to, rel), body); }
  return { root, from, to, fromData, toData: path.join(to, 'data') };
}
const snapshot = dir => fs.readdirSync(dir, { recursive: true }).sort().map(r => {
  const p = path.join(dir, r); return fs.statSync(p).isFile() ? `${r}=${fs.readFileSync(p).toString('base64')}` : r;
}).join('|');

test('Labs move: offered only on a Mac, real profile, Labs vault present and Vía empty', () => {
  const s = setup();
  assert.equal(planLabsMigration({ from: s.from, to: s.to }).offer, process.platform === 'darwin');
  assert.equal(planLabsMigration({ from: s.from, to: s.to, platform: 'darwin' }).offer, true);
  assert.equal(planLabsMigration({ from: s.from, to: s.to, platform: 'win32' }).reason, 'platform');
  assert.equal(planLabsMigration({ from: s.from, to: s.to, platform: 'darwin', canary: true }).reason, 'canary');
  assert.equal(planLabsMigration({ from: s.from, to: s.to, platform: 'darwin', dataDirOverride: '/x' }).reason, 'data-dir-override');
  assert.equal(planLabsMigration({ from: path.join(s.root, 'nada'), to: s.to, platform: 'darwin' }).reason, 'no-labs-vault');
  const busy = setup({ toFiles: { 'data/vault': 'x' } });
  assert.equal(planLabsMigration({ from: busy.from, to: busy.to, platform: 'darwin' }).reason, 'via-has-data');
  const ds = setup({ toFiles: { 'data/.DS_Store': 'x' } });
  assert.equal(planLabsMigration({ from: ds.from, to: ds.to, platform: 'darwin' }).offer, true, 'a lone .DS_Store is still empty');
});

test('Labs move: re-wraps the vault for Vía, copies the rest, rewrites paths, leaves Labs untouched', async () => {
  const s = setup();
  const before = snapshot(s.from);
  const plan = planLabsMigration({ from: s.from, to: s.to, platform: 'darwin' });
  assert.equal(plan.running, 0);
  const res = await migrateLabs(plan, { decryptLabs: labsDecrypt, ...viaKeys });
  assert.equal(res.moved, true);
  assert.equal(snapshot(s.from), before, 'the Labs folder is byte-for-byte the same');
  const vault = JSON.parse(open('via', fs.readFileSync(path.join(s.toData, 'vault'))));
  assert.equal(vault.public.id, 'me');
  assert.throws(() => open('labs', fs.readFileSync(path.join(s.toData, 'vault'))), 'no longer wrapped with the Labs key');
  assert.equal(fs.readFileSync(path.join(s.toData, 'files', 'a.bin'), 'utf8'), 'hola');
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.toData, 'state.json'), 'utf8')).dir, path.join(s.toData, 'files'));
  assert.equal(fs.existsSync(path.join(s.toData, 'runtime.json')), false, 'the old pid/port file is not copied');
  assert.equal(fs.readFileSync(path.join(s.to, 'appearance.json'), 'utf8'), '{"scale":1}');
  assert.equal(fs.readdirSync(s.to).some(n => n.startsWith('.data-migrating-')), false);
  assert.equal(planLabsMigration({ from: s.from, to: s.to, platform: 'darwin' }).offer, false, 'never offered twice');
});

test('Labs move: any failure leaves Vía empty and Labs untouched', async () => {
  const cases = {
    'decrypt fails (Keychain denied)': { decryptLabs: async () => { throw new Error('denied'); }, ...viaKeys },
    'wrong key': { decryptLabs: async b => Buffer.from(open('via', b)), ...viaKeys },
    'readback mismatch': { decryptLabs: labsDecrypt, protect: viaKeys.protect, unprotect: async () => 'otra cosa' },
  };
  for (const [name, keys] of Object.entries(cases)) {
    const s = setup();
    const before = snapshot(s.from);
    await assert.rejects(migrateLabs(planLabsMigration({ from: s.from, to: s.to, platform: 'darwin' }), keys), undefined, name);
    assert.equal(snapshot(s.from), before, name);
    assert.equal(fs.existsSync(s.toData) && fs.readdirSync(s.toData).length > 0, false, name);
    assert.equal(fs.existsSync(s.to) && fs.readdirSync(s.to).some(n => n.startsWith('.data-migrating-')), false, name);
  }
  // A test-network vault is never brought into the real profile.
  const t = setup({ vault: { private: { signingKey: 'k', network: 'canary' }, public: { id: 'me' } } });
  await assert.rejects(migrateLabs(planLabsMigration({ from: t.from, to: t.to, platform: 'darwin' }), { decryptLabs: labsDecrypt, ...viaKeys }), /red de pruebas/);
  // Vía got data between the dialog and the move: nothing is replaced.
  const r = setup();
  const plan = planLabsMigration({ from: r.from, to: r.to, platform: 'darwin' });
  fs.mkdirSync(r.toData, { recursive: true }); fs.writeFileSync(path.join(r.toData, 'vault'), 'mine');
  await assert.rejects(migrateLabs(plan, { decryptLabs: labsDecrypt, ...viaKeys }), /no se reemplazan/);
  assert.equal(fs.readFileSync(path.join(r.toData, 'vault'), 'utf8'), 'mine');
});

test('Labs move: refuses while Via Labs is running', async () => {
  const s = setup();
  fs.writeFileSync(path.join(s.fromData, 'runtime.json'), JSON.stringify({ pid: process.ppid }));
  const plan = planLabsMigration({ from: s.from, to: s.to, platform: 'darwin' });
  assert.equal(plan.running, process.ppid);
  await assert.rejects(migrateLabs(plan, { decryptLabs: labsDecrypt, ...viaKeys }), /sigue abierta/);
});

test('Labs move: vault shape check and helper reply protocol', () => {
  assert.throws(() => checkLabsVault(Buffer.from('nope')), /no se pudo leer/);
  assert.throws(() => checkLabsVault(Buffer.from('{"private":{}}')), /no parece/);
  const reply = encodeHelperReply({ data: Buffer.from('secreto').toString('base64') });
  assert.equal(decodeHelperReply(`ruido\n${reply}`).toString(), 'secreto');
  assert.throws(() => decodeHelperReply(encodeHelperReply({ error: 'denied' })), /denied/);
  assert.throws(() => decodeHelperReply('nada'), /no respondió/);
  const main = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  assert.match(main, /app\.setName\(LABS_HELPER \? 'Via Labs' : 'Vía'\)/, 'only the helper runs under the Labs name');
  assert.match(main, /LABS_HELPER \? false : app\.requestSingleInstanceLock\(\)/, 'the helper never takes the app lock');
  assert.ok(main.includes(LABS_HELPER_FLAG.replace(/^--/, '')) || main.includes('LABS_HELPER_FLAG'));
  assert.doesNotMatch(main.slice(main.indexOf('function decryptWithLabsKey')), /console\.(log|error)\([^)]*stdout/, 'plaintext is never logged');
});

test('Labs move: dotfile-only Vía folder, stale staging, nick confirmation and helper hardening', async () => {
  const labsDecrypt = async b => Buffer.from(open('labs', b));
  const viaKeys = { protect: async text => wrap('via', text), unprotect: async b => open('via', b) };
  const t = setup({ toFiles: { 'data/.DS_Store': 'x', 'data/._junk': 'y', '.data-migrating-old/vault': 'viejo' } });
  fs.writeFileSync(path.join(t.fromData, 'state.json'), JSON.stringify({ chatIdentity: { handle: 'ana\u202e' } }));
  let plan = planLabsMigration({ from: t.from, to: t.to, platform: 'darwin' });
  assert.equal(plan.offer, true, 'only dotfiles: still empty');
  assert.equal(plan.nick, 'ana', 'nick is shown cleaned');
  assert.equal(fs.existsSync(path.join(t.to, '.data-migrating-old')), false, 'stale staging is removed');
  assert.equal(planLabsMigration({ from: t.from, to: t.to, platform: 'darwin', dataDirOverride: '/x' }).reason, 'data-dir-override');
  // Saying no at the "Vas a traer la cuenta @nick" step writes nothing.
  await assert.rejects(migrateLabs(plan, { decryptLabs: labsDecrypt, ...viaKeys, confirm: async () => false }), e => e.code === 'CANCELLED');
  assert.equal(fs.existsSync(path.join(t.toData, 'vault')), false);
  let asked = '';
  plan = planLabsMigration({ from: t.from, to: t.to, platform: 'darwin' });
  await migrateLabs(plan, { decryptLabs: labsDecrypt, ...viaKeys, confirm: async ({ nick }) => { asked = nick; return true; } });
  assert.equal(asked, 'ana');
  assert.ok(fs.existsSync(path.join(t.toData, 'vault')));
  const main = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const helper = main.slice(main.indexOf('function runLabsDecryptHelper'), main.indexOf('function decryptWithLabsKey'));
  assert.match(main, /const LABS_HELPER = process\.platform === 'darwin' && /, 'the helper exists only on a Mac');
  assert.match(helper, /'ViaLabs', 'data', 'vault'/, 'the helper reads only the fixed Labs vault');
  assert.doesNotMatch(helper, /process\.stdin/, 'no outside ciphertext');
  assert.match(helper, /no se reemplazan/, 'refuses when Vía already has data');
  assert.match(helper, /rmSync\(scratch/, 'removes its throwaway profile');
  assert.match(main, /VIA_DATA_DIR \|\| process\.env\.VIA_USER_DATA_DIR/, 'a custom data folder never gets the offer');
  assert.match(main, /Ya no abras Via Labs: tu cuenta ahora está en Vía/);
  fs.rmSync(t.root, { recursive: true, force: true });
});
