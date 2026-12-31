// First-run move of a "Vía Labs" profile into Vía on macOS.
//
// The Labs build kept its account in ~/Library/Application Support/ViaLabs/data, with the vault encrypted by Electron
// safeStorage under the Keychain entry "Via Labs Safe Storage". Vía uses .../Via/data and "Vía Safe Storage", so a
// plain copy would not open. The app asks once, then: decrypts the Labs vault in a helper copy of itself named
// "Via Labs" (plaintext only over a private pipe), encrypts it again with Vía's key, reads it back, copies the rest
// of the folder into a staging folder and renames it into place. The Labs folder is only read, never changed.
// Anything unexpected aborts and leaves Vía's folder as it was (empty).
import fs from 'node:fs';
import path from 'node:path';

const SKIP = new Set(['runtime.json', 'tmp']);   // the old process's port/pid; scratch space
const HELPER_MARK = 'VIA-LABS-HELPER:';

// Dotfiles (.DS_Store and friends) don't count as data.
const nonEmptyDir = dir => {
  try { return fs.readdirSync(dir).some(n => !n.startsWith('.')); } catch { return false; }
};
const clearDotfiles = dir => { try { for (const n of fs.readdirSync(dir)) if (n.startsWith('.')) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); } catch {} };
/** The @nick of a Labs profile, from its state.json (empty when unknown). */
export function labsNick(fromData) {
  try { return String(JSON.parse(fs.readFileSync(path.join(fromData, 'state.json'), 'utf8'))?.chatIdentity?.handle || '').replace(/[^a-z0-9._-]/gi, '').slice(0, 32); } catch { return ''; }
}

/** Pid of a running Labs core (from its runtime.json), or 0. */
export function labsRunning(fromData, kill = process.kill.bind(process)) {
  try {
    const { pid } = JSON.parse(fs.readFileSync(path.join(fromData, 'runtime.json'), 'utf8'));
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) { kill(pid, 0); return pid; }
  } catch {}
  return 0;
}

/**
 * Decides whether to offer the move. `from`/`to` are the profile folders (ViaLabs, Via). Returns
 * { offer: false, reason } or { offer: true, fromData, toData, entries, mentions, copyAppearance, running }.
 */
export function planLabsMigration({ from, to, platform = process.platform, canary = false, dataDirOverride = '' }) {
  if (platform !== 'darwin') return { offer: false, reason: 'platform' };
  if (canary) return { offer: false, reason: 'canary' };
  if (dataDirOverride) return { offer: false, reason: 'data-dir-override' };
  if (path.resolve(from) === path.resolve(to)) return { offer: false, reason: 'same-folder' };
  const fromData = path.join(from, 'data'), toData = path.join(to, 'data');
  if (!fs.existsSync(path.join(fromData, 'vault'))) return { offer: false, reason: 'no-labs-vault' };
  if (nonEmptyDir(toData)) return { offer: false, reason: 'via-has-data' };
  // Leftovers of an interrupted earlier try are never live data: clear them.
  try { for (const n of fs.readdirSync(to)) if (n.startsWith('.data-migrating-')) fs.rmSync(path.join(to, n), { recursive: true, force: true }); } catch {}
  const entries = [];
  (function walk(rel) {
    for (const name of fs.readdirSync(path.join(fromData, rel))) {
      if (!rel && SKIP.has(name)) continue;
      const r = path.join(rel, name);
      const st = fs.lstatSync(path.join(fromData, r));
      if (st.isDirectory()) { entries.push({ r, dir: true }); walk(r); }
      else if (st.isFile()) entries.push({ r, size: st.size });
    }
  })('');
  const mentions = new Set(entries.filter(e => !e.dir && e.r.endsWith('.json') && e.size < 64 * 1024 ** 2
    && fs.readFileSync(path.join(fromData, e.r), 'utf8').includes(fromData)).map(e => e.r));
  const appearance = path.join(from, 'appearance.json');
  return {
    offer: true, from, to, fromData, toData, entries, mentions, nick: labsNick(fromData),
    copyAppearance: fs.existsSync(appearance) && !fs.existsSync(path.join(to, 'appearance.json')),
    running: labsRunning(fromData),
  };
}

/** Checks that decrypted bytes are a real-account Vía vault. Throws with a plain message otherwise. */
export function checkLabsVault(plain) {
  let vault;
  try { vault = JSON.parse(Buffer.from(plain).toString('utf8')); } catch { throw new Error('La bóveda de Via Labs no se pudo leer.'); }
  if (!vault?.private?.signingKey || !vault?.public?.id) throw new Error('La bóveda de Via Labs no parece de Vía.');
  if ((vault.private.network || 'production') !== 'production') throw new Error('Esa bóveda es de la red de pruebas, no de tu cuenta real.');
  return vault;
}

/**
 * Runs the move. decryptLabs(bytes) → plaintext Buffer (Labs key); protect(text) → Buffer and unprotect(bytes) →
 * text (Vía key). Returns { moved: true, files }. On any error nothing is left in plan.toData.
 */
export async function migrateLabs(plan, { decryptLabs, protect, unprotect, confirm = async () => true }) {
  if (!plan?.offer) throw new Error('Nada para traer.');
  if (labsRunning(plan.fromData)) throw new Error('Via Labs sigue abierta. Cerrala y volvé a intentar.');
  if (nonEmptyDir(plan.toData)) throw new Error('Vía ya tiene datos en este equipo; no se reemplazan.');
  const plain = Buffer.from(await decryptLabs(fs.readFileSync(path.join(plan.fromData, 'vault'))));
  checkLabsVault(plain);
  // Last word before anything is written: the person sees which account is coming over.
  if (!await confirm({ nick: plan.nick })) throw Object.assign(new Error('No se trajo la cuenta.'), { code: 'CANCELLED' });
  if (nonEmptyDir(plan.toData)) throw new Error('Vía ya tiene datos en este equipo; no se reemplazan.');
  const text = plain.toString('utf8');
  const wrapped = Buffer.from(await protect(text));
  if (await unprotect(wrapped) !== text) throw new Error('La bóveda nueva no se pudo leer de vuelta.');
  fs.mkdirSync(plan.to, { recursive: true, mode: 0o700 });
  let staging = fs.mkdtempSync(path.join(plan.to, '.data-migrating-'));
  try {
    let files = 0;
    for (const e of plan.entries) {
      const src = path.join(plan.fromData, e.r), dest = path.join(staging, e.r);
      if (e.dir) { fs.mkdirSync(dest, { recursive: true, mode: 0o700 }); continue; }
      files++;
      if (e.r === 'vault') { fs.writeFileSync(dest, wrapped, { mode: 0o600 }); continue; }
      if (plan.mentions.has(e.r)) { fs.writeFileSync(dest, fs.readFileSync(src, 'utf8').split(plan.fromData).join(plan.toData), { mode: 0o600 }); continue; }
      fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(dest, fs.statSync(src).mode & 0o777);
    }
    // Verify the staged copy opens with Vía's key before it goes live.
    if (await unprotect(fs.readFileSync(path.join(staging, 'vault'))) !== text) throw new Error('La copia de la bóveda no abre.');
    if (fs.existsSync(path.join(staging, 'state.json'))) JSON.parse(fs.readFileSync(path.join(staging, 'state.json'), 'utf8'));
    if (fs.existsSync(plan.toData)) { clearDotfiles(plan.toData); fs.rmdirSync(plan.toData); }   // empty (checked); fails if that changed meanwhile
    fs.renameSync(staging, plan.toData);
    staging = null;
    if (plan.copyAppearance) fs.copyFileSync(path.join(plan.from, 'appearance.json'), path.join(plan.to, 'appearance.json'), fs.constants.COPYFILE_EXCL);
    return { moved: true, files };
  } finally {
    if (staging) fs.rmSync(staging, { recursive: true, force: true });
  }
}

// ---- Helper process protocol (the decrypting copy of the app talks over its stdout pipe) -------------------------
export const LABS_HELPER_FLAG = '--via-labs-decrypt-helper';
export const encodeHelperReply = out => `\n${HELPER_MARK}${JSON.stringify(out)}\n`;
export function decodeHelperReply(stdout) {
  const line = String(stdout).split('\n').find(l => l.startsWith(HELPER_MARK));
  if (!line) throw new Error('La copia auxiliar no respondió.');
  const out = JSON.parse(line.slice(HELPER_MARK.length));
  if (out.error) throw new Error(out.error);
  return Buffer.from(out.data, 'base64');
}
