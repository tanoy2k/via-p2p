import { desktopSession } from './desktop-session.js';
import { app, BrowserWindow, Tray, Menu, ShareMenu, nativeImage, safeStorage, shell, Notification, ipcMain, dialog, nativeTheme, screen, systemPreferences, powerMonitor, desktopCapturer, session } from 'electron';
import path from 'node:path';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { localVaultProtection } from '../core/local-vault.js';
import { createSystemAuth } from '../core/system-auth.js';
import { WindowLifecycle, recoverWindow } from './window-lifecycle.js';
import { GuestTunnel } from '../core/tunnel.js';
import { ViaCore } from '../core/service.js';
import { linksIn } from '../core/link-preview.js';
import { readPublicSocialEmbed } from './social-embed.js';
import { planLabsMigration, migrateLabs, LABS_HELPER_FLAG, encodeHelperReply, decodeHelperReply } from './labs-migration.js';
import os from 'node:os';

// Allow direct LAN IP ICE candidates so Mac <-> Android WebView connect over local Wi-Fi without NAT hairpinning
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');
// The name also names the macOS Keychain entry of the safeStorage key that wraps the vault: never change it.
// Exception: the hidden helper copy that reads a Vía Labs vault runs as "Via Labs" (app/labs-migration.js).
const LABS_HELPER = process.platform === 'darwin' && process.argv.includes(LABS_HELPER_FLAG);
app.setName(LABS_HELPER ? 'Via Labs' : 'Vía');
nativeTheme.themeSource = 'dark';
// Red de pruebas (docs/test-network.md): `--canary` opens a separate profile (its own folder, account, single-instance
// lock and port) stamped for the test network; it never shares data with the real profile and takes no via: links.
const isCanary = process.argv.includes('--canary') || process.env.VIA_NETWORK === 'canary';
const resolvedUserData = process.env.VIA_USER_DATA_DIR
  || path.join(app.getPath('appData'), 'Via', ...(isCanary ? ['canary'] : []));
app.setPath('userData', LABS_HELPER ? path.join(os.tmpdir(), `via-labs-helper-${process.pid}`) : resolvedUserData);
let core, window, tray, quitting = false;
let createMainWindow;
const windows = new WindowLifecycle({ create: () => createMainWindow?.(), canOpen: () => !quitting,
  closed: target => { if (window === target) { window = null; core?.clearApprovals(); } } });
function isSupportedViaDeepLink(url) {
  if (typeof url !== 'string' || url.length > 4096) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'via:';
  } catch {
    return false;
  }
}
let pendingPairInvitation = isCanary ? null : (process.argv.find(arg => isSupportedViaDeepLink(arg)) || null);
function receivePairInvitation(url) {
  if (isCanary || !isSupportedViaDeepLink(url)) return;
  pendingPairInvitation = url;
  if (windows.send('pair-invitation', url)) pendingPairInvitation = null;
}
app.on('open-url', (event, url) => { event.preventDefault(); receivePairInvitation(url); });
// The helper decrypts only the fixed Labs vault (never input from outside), only while Vía has no account of its
// own, answers on stdout and removes its throwaway profile; it never opens a window or a core.
function runLabsDecryptHelper() {
  app.dock?.hide?.();
  const scratch = app.getPath('userData');
  const viaData = path.join(app.getPath('appData'), 'Via', 'data');
  app.whenReady().then(async () => {
    let out;
    try {
      if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('El almacén seguro no está disponible.');
      let viaHasData = false;
      try { viaHasData = readdirSync(viaData).some(n => !n.startsWith('.')); } catch {}
      if (viaHasData) throw new Error('Vía ya tiene datos en este equipo; no se reemplazan.');
      const input = readFileSync(path.join(app.getPath('appData'), 'ViaLabs', 'data', 'vault'));
      out = { data: Buffer.from((await safeStorage.decryptStringAsync(input)).result, 'utf8').toString('base64') };
    } catch (error) { out = { error: String(error?.message || error) }; }
    process.stdout.write(encodeHelperReply(out), () => {
      try { rmSync(scratch, { recursive: true, force: true }); } catch {}
      app.exit(0);
    });
  });
}
// Runs the helper copy of this app and returns the plaintext of the Labs vault (only over the child's stdout pipe).
// The helper reads the vault itself; the bytes migrateLabs already read are not sent anywhere.
function decryptWithLabsKey() {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.VIA_USER_DATA_DIR; delete env.VIA_DATA_DIR;
    const args = app.isPackaged ? [LABS_HELPER_FLAG] : [app.getAppPath(), LABS_HELPER_FLAG];
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'ignore'], env });
    let stdout = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('La Mac no respondió a tiempo (¿quedó abierto el pedido de contraseña?).')); }, 180000);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', () => {
      clearTimeout(timer);
      try { rmSync(path.join(os.tmpdir(), `via-labs-helper-${child.pid}`), { recursive: true, force: true }); } catch {}
      try { resolve(decodeHelperReply(stdout)); } catch (error) { reject(error); } finally { stdout = ''; }
    });
  });
}
// First run after the Labs build: offer to bring the account over (never touches the Labs folder).
async function offerLabsMigration(userData) {
  let plan = planLabsMigration({ from: path.join(app.getPath('appData'), 'ViaLabs'), to: userData, canary: isCanary, dataDirOverride: process.env.VIA_DATA_DIR || process.env.VIA_USER_DATA_DIR || '' });
  if (!plan.offer) return;
  const { response } = await dialog.showMessageBox({
    type: 'question', message: 'Encontramos tu cuenta de Via Labs. ¿La traemos a Vía?',
    detail: 'Vas a ver tus chats y contactos. La Mac te va a pedir tu contraseña una vez. Via Labs queda como estaba.',
    buttons: ['Traer mi cuenta', 'Empezar de cero'], defaultId: 0, cancelId: 1
  });
  if (response !== 0) return;
  for (;;) {
    plan = planLabsMigration({ from: plan.from, to: plan.to, canary: isCanary });
    if (!plan.offer) return;
    if (plan.running) {
      const { response: r } = await dialog.showMessageBox({ type: 'warning', message: 'Cerrá Via Labs para traer tu cuenta',
        detail: 'Salí de Via Labs (Cmd+Q, también desde su ícono arriba) y tocá «Ya la cerré».', buttons: ['Ya la cerré', 'Empezar de cero'], defaultId: 0, cancelId: 1 });
      if (r !== 0) return;
      continue;
    }
    try {
      await migrateLabs(plan, { decryptLabs: decryptWithLabsKey, protect: text => safeStorage.encryptStringAsync(text), unprotect: async bytes => (await safeStorage.decryptStringAsync(bytes)).result,
        confirm: async ({ nick }) => (await dialog.showMessageBox({ type: 'question',
          message: nick ? `Vas a traer la cuenta @${nick}` : 'Vas a traer tu cuenta de Via Labs',
          detail: 'Se copian tus chats, contactos y equipos a Vía. Via Labs queda como estaba.',
          buttons: ['Traer', 'Empezar de cero'], defaultId: 0, cancelId: 1 })).response === 0 });
      await dialog.showMessageBox({ type: 'info', message: 'Ya no abras Via Labs: tu cuenta ahora está en Vía',
        detail: 'Via Labs quedó como estaba, como respaldo. Seguí usando Vía en esta Mac.', buttons: ['Entendido'] });
      return;
    } catch (error) {
      if (error?.code === 'CANCELLED') return;
      const { response: r } = await dialog.showMessageBox({ type: 'error', message: 'No pudimos traer tu cuenta',
        detail: `${error?.message || error} Via Labs quedó intacta.`, buttons: ['Reintentar', 'Empezar de cero', 'Salir'], defaultId: 0, cancelId: 2 });
      if (r === 0) continue;
      if (r === 2) { quitting = true; app.exit(0); }
      return;
    }
  }
}
const single = LABS_HELPER ? false : app.requestSingleInstanceLock();
if (LABS_HELPER) runLabsDecryptHelper();
else if (!single) app.quit();
else {
  app.on('second-instance', (_event, args) => { windows.show(); if (process.platform === 'darwin') app.focus({ steal: true }); const url = args.find(arg => isSupportedViaDeepLink(arg)); if (url) receivePairInvitation(url); });
  app.on('window-all-closed', () => {});
  app.on('activate', () => { windows.show(); if (process.platform === 'darwin') app.focus({ steal: true }); });
  app.on('before-quit', event => {
    if (quitting) return;
    quitting = true;
    if (!core) return;
    event.preventDefault();
    for (const w of BrowserWindow.getAllWindows()) {
      try { if (!w.isDestroyed()) w.destroy(); } catch {}
    }
    Promise.race([
      core.stop().catch(() => console.error('No se pudo completar el cierre de Vía.')),
      new Promise(resolve => setTimeout(resolve, 2500)),
    ]).finally(() => app.exit(0));
  });
  app.whenReady().then(async () => {
    if (process.platform !== 'linux' && !await safeStorage.isAsyncEncryptionAvailable()) throw new Error('Vía necesita el almacén seguro del sistema para guardar las claves.');
    if (process.platform !== 'linux') await offerLabsMigration(app.getPath('userData'));
    const directory = process.env.VIA_DATA_DIR || path.join(app.getPath('userData'), 'data');
    const profileSession = desktopSession(directory, async () => {
      const auth = createSystemAuth({ platform: process.platform, systemPreferences });
      while (!quitting) {
        try {
          if (await auth.available()) {
            await auth.prompt('volver a entrar a Vía en este equipo');
            return !quitting;
          }
        } catch { /* Cancellation keeps the profile offline. */ }
        if (quitting) return false;
        const { response } = await dialog.showMessageBox({
          type: 'warning', message: 'Vía sigue desconectada',
          detail: `Verificá tu identidad con ${auth.label || 'el sistema'} para volver a entrar.`,
          buttons: ['Reintentar', 'Salir'], defaultId: 0, cancelId: 1
        });
        if (response !== 0) return false;
      }
      return false;
    });
    core = await profileSession.start(async () => {
      const protection = process.platform === 'linux' ? await localVaultProtection(directory) : { protect: text => safeStorage.encryptStringAsync(text), unprotect: async bytes => (await safeStorage.decryptStringAsync(bytes)).result };
      const tunnelBinary = app.isPackaged ? path.join(process.resourcesPath, 'cloudflared', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared') : fileURLToPath(new URL(`../vendor/cloudflared/cloudflared-${process.platform}-${process.arch}${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url));
      return new ViaCore({ socialEmbed: readPublicSocialEmbed, tunnel: new GuestTunnel(tunnelBinary), directory, peerPort: isCanary ? 47457 : 47437, storage: 'os', network: isCanary ? 'canary' : 'production', ...protection }).start();
    });
    if (!core) { app.quit(); return; }
    app.setName(isCanary ? 'Vía · Red de pruebas' : 'Vía');
    if (app.isPackaged && !isCanary) app.setAsDefaultProtocolClient('via');
    // 'Abrir red de pruebas' (Settings): the same app, as a second, separate instance.
    ipcMain.handle('via:canary:open', event => {
      trustedRenderer(event);
      if (isCanary) return { ok: true, already: true };
      const args = process.argv.slice(1).filter(a => a !== '--canary' && !isSupportedViaDeepLink(a) && !a.startsWith('--remote-debugging-port'));
      const env = { ...process.env }; delete env.VIA_USER_DATA_DIR; delete env.VIA_DATA_DIR; delete env.VIA_NETWORK;
      spawn(process.execPath, [...args, '--canary'], { detached: true, stdio: 'ignore', env }).unref();
      return { ok: true };
    });
    app.setAboutPanelOptions({ applicationName: 'Vía', applicationVersion: `${app.getVersion()} Beta`, credits: 'De tu pantalla a la suya.' });
    const preferencesFile = path.join(app.getPath('userData'), 'appearance.json');
    let appearance = { scale: 1, detail: 'normal', chatLayout: 'auto' };
    let systemAuthSuggestionDismissed = false;
    try { const saved = JSON.parse(await fs.readFile(preferencesFile, 'utf8')); if ([1, 1.15, 1.3].includes(saved.scale)) appearance.scale = saved.scale; appearance.detail = saved.detail === 'minimal' ? 'minimal' : 'normal'; appearance.chatLayout = ['auto','side','compact'].includes(saved.chatLayout) ? saved.chatLayout : 'auto'; systemAuthSuggestionDismissed = saved.systemAuthSuggestionDismissed === true; } catch {}
    const workArea = screen.getPrimaryDisplay().workAreaSize;
    const icon = nativeImage.createFromPath(fileURLToPath(new URL('../assets/icon.png', import.meta.url)));
    if (process.platform === 'darwin') app.dock?.setIcon(icon);
    const trustedRenderer = event => {
      const target = windows.current();
      if (!target || event.sender.isDestroyed() || event.sender.id !== target.webContents.id || event.senderFrame !== target.webContents.mainFrame || new URL(event.senderFrame.url).origin !== core.origin) throw new Error('Origen no autorizado.');
    };
    const systemAuth = createSystemAuth({ platform: process.platform, systemPreferences });
    const canSystemAuth = async () => await systemAuth.available();
    void canSystemAuth().then(ok => {
      if (ok && core.identity.private.systemApprovalEnabled === undefined) {
        core.identity.private.systemApprovalEnabled = true;
        void core.vault.save().catch(() => {});
      }
    });
    let systemAuthBusy = false;
    ipcMain.handle('via:session:logout', async event => {
      trustedRenderer(event);
      if (systemAuthBusy || quitting) throw new Error('Hay una operación en curso.');
      systemAuthBusy = true;
      try {
        if (!core.identity.private.systemApprovalEnabled || !await canSystemAuth()) {
          throw new Error('Configurá la autenticación del sistema antes de cerrar sesión.');
        }
        trustedRenderer(event);
        await profileSession.lock();
        app.quit();
      } finally { systemAuthBusy = false; }
    });
    ipcMain.handle('via:system-auth:status', async event => { trustedRenderer(event); return { available: await canSystemAuth(), label: systemAuth.label, enabled: Boolean(core.identity.private.systemApprovalEnabled), suggestionDismissed: systemAuthSuggestionDismissed }; });
    ipcMain.handle('via:system-auth:dismiss-suggestion', async event => {
      trustedRenderer(event); systemAuthSuggestionDismissed = true;
      await fs.writeFile(preferencesFile, JSON.stringify({ ...appearance, systemAuthSuggestionDismissed }), { mode: 0o600 });
      return { dismissed: true };
    });
    ipcMain.handle('via:system-auth:unlock', async event => {
      trustedRenderer(event);
      if (!(await canSystemAuth()) || !core.identity.private.systemApprovalEnabled || systemAuthBusy) throw new Error(`${systemAuth.label || 'La autenticación del sistema'} no está disponible o habilitada.`);
      systemAuthBusy = true;
      try {
        await systemAuth.prompt('autorizar operaciones locales de Vía');
        trustedRenderer(event);
        return core.issueSystemApproval();
      } finally { systemAuthBusy = false; }
    });
    // One-tap approvals (an assistant's approval card): Touch ID confirms it is the owner before Vía sends "/aprobar".
    // Only a yes/no comes back; nothing is unlocked or stored. Without Touch ID the screen asks for a confirmation.
    ipcMain.handle('via:system-auth:confirm', async (event, reason) => {
      trustedRenderer(event);
      if (!(await canSystemAuth())) return { available: false, confirmed: false };
      if (systemAuthBusy) throw new Error('Ya hay una verificación en curso.');
      const text = String(reason || '').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160) || 'aprobar una acción';
      systemAuthBusy = true;
      try { await systemAuth.prompt(text); } catch { return { available: true, confirmed: false }; } finally { systemAuthBusy = false; }
      trustedRenderer(event);
      return { available: true, confirmed: true };
    });
    // Easy device linking (core/account-link.js): approving a new device of the account happens only here. The system
    // prompt (Touch ID / password) runs in this process and the core gets a one-shot grant bound to the request and
    // the device key; there is no HTTP/MCP route for it. Without system authentication it refuses (no PIN-only path).
    // Names shown in the system password sheet: no control or bidi characters, bounded length.
    const promptName = (name, fallback) => String(name || '').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 40) || fallback;
    const linkReason = name => `sumar ${promptName(name, 'un equipo')} a tu cuenta de Vía`;
    const linkPrompt = async (reason) => {
      if (!(await canSystemAuth())) throw Object.assign(new Error('Activá una contraseña o Touch ID en esta Mac para sumar equipos.'), { code: 'NATIVE_UNAVAILABLE' });
      if (systemAuthBusy) throw new Error('Ya hay una verificación en curso.');
      systemAuthBusy = true;
      try { await systemAuth.prompt(reason); } catch { throw Object.assign(new Error('No se confirmó la identidad: el equipo no se sumó.'), { code: 'NATIVE_CANCELLED' }); } finally { systemAuthBusy = false; }
    };
    ipcMain.handle('via:account-link:approve', async (event, value) => {
      trustedRenderer(event);
      const id = String(value?.id || '').slice(0, 64);
      const req = core.accountLink.requests().requests.find(r => r.id === id);
      const key = core.accountLink.pendingKey(id);
      if (!req || !key) throw new Error('La solicitud venció. Generá un código nuevo.');
      await linkPrompt(linkReason(req.name));
      trustedRenderer(event);
      const grant = core.accountLink.issueGrant('offer', id, key);
      return core.accountLink.approve({ id, pin: String(value?.pin || '').slice(0, 12), grant, totpCode: String(value?.totpCode || '').slice(0, 12) });
    });
    // Give an existing agent integration access to one more channel: system authentication, then a one-shot grant.
    ipcMain.handle('via:agent-channel:add', async (event, value) => {
      trustedRenderer(event);
      const id = String(value?.id || '').slice(0, 64), channelId = String(value?.channelId || '').slice(0, 128);
      const { grant: agent, channel } = core.agentChannelTarget(id, channelId);
      if (!(await canSystemAuth())) throw new Error('Activá una contraseña o Touch ID en esta Mac para dar acceso a un canal.');
      if (systemAuthBusy) throw new Error('Ya hay una verificación en curso.');
      systemAuthBusy = true;
      try { await systemAuth.prompt(`dejar que «${promptName(agent.name, 'el agente')}» lea y escriba en «${promptName(channel.name, 'el canal')}»`); }
      catch { throw new Error('No se confirmó la identidad: el canal no se agregó.'); }
      finally { systemAuthBusy = false; }
      trustedRenderer(event);
      return core.setAgentChannel({ id, channelId, enabled: true, grant: core.issueAgentChannelGrant(id, channelId) });
    });
    ipcMain.handle('via:account-link:approve-join', async (event, value) => {
      trustedRenderer(event);
      const url = String(value?.url || '').slice(0, 1200);
      const seen = core.accountLink.inspectJoin(url);
      await linkPrompt(linkReason(seen.name));
      trustedRenderer(event);
      const grant = core.accountLink.issueGrant('join', seen.n, seen.pub);
      return core.accountLink.approveJoin({ url, grant, totpCode: String(value?.totpCode || '').slice(0, 12) });
    });
    ipcMain.handle('via:system-auth:configure', async (event, value) => {
      trustedRenderer(event);
      if (typeof value?.enabled !== 'boolean' || systemAuthBusy) throw new Error('Preferencia inválida o autenticación en curso.');
      if (!value.enabled) core.requireStepup(value.approval);
      if (value.enabled && !(await canSystemAuth())) throw new Error(`Configurá ${systemAuth.label || 'la biometría del sistema'} para habilitarlo.`);
      systemAuthBusy = true;
      try {
        if (value.enabled) await systemAuth.prompt(`activar la aprobación con ${systemAuth.label || 'el sistema'} en Vía`);
        trustedRenderer(event); if (!value.enabled) core.requireStepup(value.approval);
        core.identity.private.systemApprovalEnabled = value.enabled;
        await core.vault.save(); core.clearApprovals();
        core.audit(value.enabled ? `${systemAuth.label || 'Biometría'} activada` : `${systemAuth.label || 'Biometría'} desactivada`, 'Aprobación local con autenticación del sistema');
        return { available: await canSystemAuth(), label: systemAuth.label, enabled: value.enabled, suggestionDismissed: systemAuthSuggestionDismissed, ...(value.enabled ? core.issueSystemApproval() : {}) };
      } finally { systemAuthBusy = false; }
    });
    powerMonitor.on('lock-screen', () => { core.clearApprovals(); const target = windows.current(); if (target) target.webContents.send('system-auth-locked'); });
    ipcMain.handle('via:pair-invitation:take', event => { trustedRenderer(event); const url = pendingPairInvitation; pendingPairInvitation = null; return url; });
    let pipWindow = null;
    const isTrustedPipSender = event => {
      if (event.sender.isDestroyed()) return false;
      try {
        if (new URL(event.senderFrame.url).origin !== core.origin) return false;
      } catch { return false; }
      if (pipWindow && !pipWindow.isDestroyed() && event.sender.id === pipWindow.webContents.id) return true;
      const target = windows.current();
      return Boolean(target && event.sender.id === target.webContents.id);
    };
    ipcMain.handle('via:pip:open', async (event, opts = {}) => {
      trustedRenderer(event);
      if (pipWindow && !pipWindow.isDestroyed()) {
        try { pipWindow.close(); } catch {}
        pipWindow = null;
      }
      const rawAr = Number(opts?.aspectRatio);
      const ar = Number.isFinite(rawAr) && rawAr > 0.3 && rawAr < 3 ? rawAr : null;
      let w = Math.max(200, Math.min(640, Math.round(Number(opts?.width) || 460)));
      let h = ar ? Math.round(w / ar) : Math.max(170, Math.min(680, Math.round(Number(opts?.height) || 320)));
      if (h > 680) {
        h = 680;
        if (ar) w = Math.round(h * ar);
      }
      const wa = screen.getPrimaryDisplay().workArea;
      const x = Math.max(wa.x + 12, wa.x + wa.width - w - 24);
      const y = Math.max(wa.y + 12, wa.y + wa.height - h - 24);
      const pw = new BrowserWindow({
        width: w,
        height: h,
        minWidth: 200,
        minHeight: 160,
        x,
        y,
        frame: false,
        alwaysOnTop: true,
        resizable: true,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        hasShadow: true,
        backgroundColor: '#090b0c',
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)),
        },
      });
      pipWindow = pw;
      try {
        if (ar) pw.setAspectRatio(ar);
        pw.setAlwaysOnTop(true, 'floating');
        pw.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      } catch {}
      pw.setMenuBarVisibility(false);
      pw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      pw.webContents.on('will-navigate', (navEvent, navUrl) => {
        try { if (new URL(navUrl).origin !== core.origin) navEvent.preventDefault(); } catch { navEvent.preventDefault(); }
      });
      pw.on('closed', () => { if (pipWindow === pw) pipWindow = null; });
      const payload = encodeURIComponent(JSON.stringify(opts || {}));
      await pw.loadURL(`${core.origin}/v2/pip.html#${payload}`);
      return { ok: true };
    });
    ipcMain.handle('via:pip:close', event => {
      if (!isTrustedPipSender(event)) throw new Error('Origen no autorizado.');
      if (pipWindow && !pipWindow.isDestroyed()) {
        try { pipWindow.close(); } catch {}
      }
      pipWindow = null;
      return { ok: true };
    });
    ipcMain.handle('via:pip:pin', (event, pinned = true) => {
      if (!isTrustedPipSender(event)) throw new Error('Origen no autorizado.');
      if (!pipWindow || pipWindow.isDestroyed()) return { ok: false, pinned: false };
      const on = Boolean(pinned);
      try {
        if (on) {
          pipWindow.setAlwaysOnTop(true, 'floating');
          pipWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        } else {
          pipWindow.setAlwaysOnTop(false);
          pipWindow.setVisibleOnAllWorkspaces(false);
        }
      } catch {}
      return { ok: true, pinned: on };
    });
    ipcMain.handle('via:pip:return', (event, info = {}) => {
      if (!isTrustedPipSender(event)) throw new Error('Origen no autorizado.');
      if (pipWindow && !pipWindow.isDestroyed()) {
        try { pipWindow.close(); } catch {}
      }
      pipWindow = null;
      const target = windows.show();
      if (target && !target.isDestroyed()) {
        if (process.platform === 'darwin') app.focus({ steal: true });
        if (info?.mode === 'fullscreen') {
          try { if (!target.isFullScreen()) target.setFullScreen(true); } catch {}
        }
        target.webContents.send('pip-return', info || {});
      }
      return { ok: true };
    });
    const provisionPath=path.join(app.getPath('userData'),'remote-provisioning.json');
    async function readProvision() {
      const stat=await fs.lstat(provisionPath);
      if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4096)throw Error('Configuración preparada inválida.');
      return JSON.parse(await fs.readFile(provisionPath,'utf8'));
    }
    ipcMain.handle('via:file:open-link',async(event,id,url)=>{trustedRenderer(event);const p=await core.filePreviews.open(id);if(!['text','markdown'].includes(p.kind)||!linksIn(p.text).some(x=>x.url===url))throw Error('Enlace no disponible.');await shell.openExternal(url);return {ok:true};});
    ipcMain.handle('via:draft-link:open', async (event, value) => {
      trustedRenderer(event);
      const url = typeof value === 'string' && value.length <= 4000 ? linksIn(value)[0]?.url : null;
      if (!url || url !== value) throw Error('Enlace no válido.');
      await shell.openExternal(url);
    });
    ipcMain.handle('via:share:native', async (event, item) => {
      trustedRenderer(event);
      if (process.platform !== 'darwin') throw Error('Compartir con el sistema está disponible en macOS.');
      let sharing;
      if (typeof item?.fileId === 'string') {
        const file = core.resource(item.fileId);
        const filePath = core.storedPath(file);
        if (!(await fs.stat(filePath)).isFile()) throw Error('El archivo no está disponible.');
        sharing = { filePaths: [filePath] };
      } else {
        const url = typeof item?.url === 'string' && item.url.length <= 4000 ? linksIn(item.url)[0]?.url : null;
        if (!url || url !== item.url) throw Error('Enlace no válido.');
        if (item.messageId) {
          const message = core.state.messages.find(m => m.id === item.messageId) ||
            core.state.channels.flatMap(c => c.catalog?.messages || []).find(m => m.id === item.messageId);
          if (!message || !linksIn(message.text).some(link => link.url === url)) throw Error('Enlace no disponible.');
        }
        sharing = { urls: [url] };
      }
      const menu = new ShareMenu(sharing);
      menu.popup({ browserWindow: window, callback: () => void menu });
    });
    ipcMain.handle('via:link:open',async(event,id,url)=>{trustedRenderer(event);const m=core.state.messages.find(x=>x.id===id)||core.state.channels.flatMap(c=>c.catalog?.messages||[]).find(x=>x.id===id);if(!m||!linksIn(m.text).some(x=>x.url===url))throw Error('Enlace no disponible.');await shell.openExternal(url);return {ok:true};});
    ipcMain.handle('via:remote:prepared', async event => {
      trustedRenderer(event);try {const c=await readProvision();return {available:true,endpoint:c.endpoint};}catch{return {available:false};}
    });
    ipcMain.handle('via:remote:activate-prepared',async(event,proof)=>{
      trustedRenderer(event);core.requireStepup(proof);const c=await readProvision();
      const result=await core.action('chat.remote.configure',{enabled:true,endpoint:c.endpoint,accessKey:c.accessKey},proof);
      await fs.unlink(provisionPath);return result;
    });
    ipcMain.handle('via:remote:import', async (event, proof) => {
      trustedRenderer(event); core.requireStepup(proof);
      const result=await dialog.showOpenDialog(window,{title:'Importar configuración privada del puente',filters:[{name:'Configuración de Vía',extensions:['json']}],properties:['openFile']});
      if(result.canceled)return null;
      const stat=await fs.stat(result.filePaths[0]);if(!stat.isFile()||stat.size>4096)throw Error('Archivo de configuración inválido.');
      const config=JSON.parse(await fs.readFile(result.filePaths[0],'utf8'));
      return core.action('chat.remote.configure',{enabled:true,endpoint:config.endpoint,accessKey:config.accessKey},proof);
    });
    ipcMain.handle('via:update:pick', async event => { trustedRenderer(event); const result = await dialog.showOpenDialog(window, { title: 'Publicar actualización Android en tu red', filters: [{ name: 'Manifiesto de actualización (update.json)', extensions: ['json'] }], properties: ['openFile'] }); return result.canceled ? null : result.filePaths[0]; });
    let activeCallNotif = null;
    let pendingScreenSourceId = '';
    try {
      session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
          const chosen = (pendingScreenSourceId && sources.find(s => s.id === pendingScreenSourceId)) || sources[0];
          pendingScreenSourceId = '';
          if (chosen) {
            callback({ video: chosen });
          } else {
            callback({});
          }
        } catch {
          pendingScreenSourceId = '';
          callback({});
        }
      });
    } catch {}
    ipcMain.handle('via:screen:sources', async event => {
      trustedRenderer(event);
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 190 },
        fetchWindowIcons: false,
      });
      return sources
        .filter(s => s && s.id && s.name)
        .map(s => ({
          id: s.id,
          name: s.name,
          kind: s.id.startsWith('screen:') ? 'screen' : 'window',
          thumbnail: s.thumbnail?.isEmpty?.() ? '' : s.thumbnail.toDataURL(),
        }));
    });
    ipcMain.handle('via:screen:select', (event, sourceId) => {
      trustedRenderer(event);
      pendingScreenSourceId = String(sourceId || '');
      return { ok: true };
    });
    // Ringing: a small card that floats over every app and every desktop (full screen ones too), top right, like
    // FaceTime or Meet. No script and no preload: its buttons are links that the main process catches.
    let ringWin = null;
    const closeRingWindow = () => { try { if (ringWin && !ringWin.isDestroyed()) ringWin.destroy(); } catch {} ringWin = null; };
    const openRingWindow = (caller, withVideo) => {
      closeRingWindow();
      const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const dark = nativeTheme.shouldUseDarkColors;
      const c = dark ? { bg: '#161616', line: '#393939', ink: '#f4f4f4', sub: '#a8a8a8', ghost: '#262626', ghostHover: '#333333' }
        : { bg: '#ffffff', line: '#e0e0e0', ink: '#161616', sub: '#525252', ghost: '#f4f4f4', ghostHover: '#e8e8e8' };
      const icon = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
      const phone = '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>';
      const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
*{box-sizing:border-box;margin:0}
html,body{height:100%;background:transparent;font:13px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI","IBM Plex Sans",sans-serif;color:${c.ink};-webkit-user-select:none;user-select:none;overflow:hidden}
.card{height:100%;display:flex;flex-direction:column;gap:12px;padding:14px 14px 12px;background:${c.bg};border:1px solid ${c.line};border-radius:12px;-webkit-app-region:drag}
.row{display:flex;align-items:center;gap:12px;min-width:0}
.ava{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;flex:none;background:#d5ff5f;color:#0b1208;font-weight:600;font-size:15px}
.copy{min-width:0;flex:1}
.name{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sub{margin-top:2px;font-size:12px;color:${c.sub};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#42be65;margin-right:6px;vertical-align:1px;animation:p 1.4s ease-in-out infinite}
@keyframes p{50%{opacity:.25}}
.actions{display:flex;gap:8px;-webkit-app-region:no-drag}
a{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;border-radius:8px;font-weight:600;font-size:13px;text-decoration:none;cursor:default}
.msg{background:${c.ghost};color:${c.ink};border:1px solid ${c.line}}.msg:hover{background:${c.ghostHover}}
.no{background:#da1e28;color:#fff}.no:hover{background:#b81921}
.yes{background:#d5ff5f;color:#0b1208}.yes:hover{background:#c4f03f}
.no svg{transform:rotate(135deg)}
</style></head><body><div class="card" role="alertdialog" aria-label="Llamada entrante de ${esc(caller)}">
<div class="row"><div class="ava">${esc((Array.from(caller.trim())[0] || 'V').toUpperCase())}</div><div class="copy"><div class="name">${esc(caller)}</div>
<div class="sub"><span class="dot"></span>${withVideo ? 'Videollamada entrante' : 'Llamada de voz entrante'}</div></div></div>
<div class="actions"><a class="msg" href="via-ring:reply-sheet" target="_blank">Mensaje</a><a class="no" href="via-ring:reject" target="_blank">${icon(phone)}Rechazar</a><a class="yes" href="via-ring:accept" target="_blank">${icon(phone)}Atender</a></div>
</div></body></html>`;
      const W = 360, H = 124, wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      ringWin = new BrowserWindow({
        width: W, height: H, x: wa.x + wa.width - W - 16, y: wa.y + 12, frame: false, transparent: true, resizable: false,
        movable: true, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: true,
        focusable: true, show: false, alwaysOnTop: true, title: 'Llamada entrante',
        // A panel (NSPanel) joins every desktop and full-screen space without turning Vía into a menu-bar process.
        ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, spellcheck: false },
      });
      ringWin.setAlwaysOnTop(true, 'screen-saver');
      ringWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
      ringWin.webContents.setWindowOpenHandler(({ url }) => {
        const cmd = String(url).replace(/^via-ring:/, '');
        if (['accept', 'reject', 'reply-sheet'].includes(cmd)) {
          closeRingWindow();
          if (cmd !== 'reject') { const t = windows.show(); if (t && process.platform === 'darwin') app.focus({ steal: true }); }
          windows.send('call-command', cmd);
        }
        return { action: 'deny' };
      });
      ringWin.webContents.on('will-navigate', (e) => e.preventDefault());
      ringWin.once('ready-to-show', () => { if (ringWin && !ringWin.isDestroyed()) ringWin.showInactive(); });
      // Never left behind: a ring ends by itself at 50 s (v2.js), the card a little later at the latest.
      const own = ringWin;
      setTimeout(() => { if (ringWin === own) closeRingWindow(); }, 60000);
      ringWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      if (tray && process.platform === 'darwin') tray.setTitle(' ● Llamada entrante');
    };
    ipcMain.handle('via:call:incoming', (event, info = {}) => {
      trustedRenderer(event);
      const caller = Array.from(String(info?.callerName || 'Contacto Vía').toWellFormed()).slice(0, 80).join('');
      const withVideo = Boolean(info?.withVideo);
      let card = false;
      try { openRingWindow(caller, withVideo); card = Boolean(ringWin); } catch (e) { console.warn('ring card:', e?.message || e); }
      try {
        if (process.platform === 'darwin') app.dock?.bounce?.('critical');
        const target = windows.current();
        if (target && !target.isDestroyed()) {
          if (!target.isFocused()) target.flashFrame(true);
        }
      } catch {}
      try {
        if (activeCallNotif) { activeCallNotif.close(); activeCallNotif = null; }
        if (Notification.isSupported()) {
          const n = new Notification({
            title: caller,
            body: withVideo ? 'Videollamada entrante' : 'Llamada de voz entrante',
            urgency: 'critical',
          });
          n.on('click', () => {
            const target = windows.show();
            if (target && process.platform === 'darwin') app.focus({ steal: true });
          });
          n.show();
          activeCallNotif = n;
        }
      } catch {}
      return { ok: true, card };
    });
    ipcMain.handle('via:call:clear', event => {
      trustedRenderer(event);
      closeRingWindow();
      try { if (tray && process.platform === 'darwin' && !callInfo.active) tray.setTitle(''); } catch {}
      try {
        if (activeCallNotif) { activeCallNotif.close(); activeCallNotif = null; }
        const target = windows.current();
        if (target && !target.isDestroyed()) target.flashFrame(false);
      } catch {}
      return { ok: true };
    });
    let savedCallWinBounds = null;
    let callPipWin = null; // the floating call window (v2.js openDesktopCallPip)
    let callWinHidden = false; // the main window stepped aside for the floating call window
    // The call outside the window: while a call runs, the menu bar (Mac) / tray (Windows) shows it with its time and
    // mute / hang up, and leaving Vía (another app, minimize) shrinks the call into the floating window, like Meet.
    let callInfo = { active: false }, callTicker = null, callFloating = false, floatTimer = null;
    const callClock = () => {
      if (!callInfo.connectedAt) return 'conectando…';
      const t = Math.max(0, Math.floor((Date.now() - callInfo.connectedAt) / 1000));
      return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    const baseTrayMenu = () => [
      { label: 'Abrir Vía', click: () => windows.show() },
      { label: 'Compartir rápido', click: () => windows.send('quick-share') },
      { type: 'separator' }, { label: 'Salir de Vía', click: () => app.quit() },
    ];
    // While the call floats (main window hidden), mute/camera/hang-up go to the page without showing the window.
    const callCommand = (cmd) => {
      const w = windows.current();
      if (callWinHidden && cmd !== 'show' && w && !w.isDestroyed()) { w.webContents.send('call-command', cmd); return true; }
      return windows.send('call-command', cmd);
    };
    const updateCallSurfaces = () => {
      if (!tray || tray.isDestroyed?.()) return;
      if (!callInfo.active) {
        clearInterval(callTicker); callTicker = null;
        if (process.platform === 'darwin') tray.setTitle('');
        tray.setToolTip('Vía · De tu pantalla a la suya.');
        tray.setContextMenu(Menu.buildFromTemplate(baseTrayMenu()));
        return;
      }
      const what = callInfo.video ? 'Videollamada' : 'Llamada';
      const line = `${what} con ${callInfo.peer} · ${callClock()}${callInfo.muted ? ' · micrófono apagado' : ''}`;
      if (process.platform === 'darwin') tray.setTitle(` ● ${callClock()}`, { fontType: 'monospacedDigit' });
      tray.setToolTip(line);
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: line, enabled: false },
        { label: 'Volver a la llamada', click: () => { windows.show(); callCommand('show'); } },
        { label: callInfo.muted ? 'Activar micrófono' : 'Silenciar micrófono', click: () => callCommand('mute') },
        { label: callInfo.video ? 'Apagar cámara' : 'Encender cámara', click: () => callCommand('video') },
        { label: 'Colgar', click: () => callCommand('hangup') },
        { type: 'separator' }, ...baseTrayMenu(),
      ]));
      if (!callTicker) callTicker = setInterval(() => {
        if (!callInfo.active) return;
        if (process.platform === 'darwin') tray.setTitle(` ● ${callClock()}`, { fontType: 'monospacedDigit' });
        tray.setToolTip(`${callInfo.video ? 'Videollamada' : 'Llamada'} con ${callInfo.peer} · ${callClock()}${callInfo.muted ? ' · micrófono apagado' : ''}`);
      }, 1000);
    };
    ipcMain.handle('via:call:state', (event, snap = {}) => {
      trustedRenderer(event);
      callInfo = {
        active: Boolean(snap.active), video: Boolean(snap.video), muted: Boolean(snap.muted),
        phase: String(snap.phase || '').slice(0, 20), peer: String(snap.peer || 'Contacto Vía').slice(0, 80),
        connectedAt: Number.isSafeInteger(snap.connectedAt) && snap.connectedAt <= Date.now() + 60000 ? snap.connectedAt : 0,
      };
      if (!callInfo.active) {
        callFloating = false;
        if (callWinHidden) { callWinHidden = false; const w = windows.current(); if (w && !w.isDestroyed()) w.show(); }
      }
      updateCallSurfaces();
      return { ok: true };
    });
    // Leaving Vía during a connected call: float it (unless it already floats or another Vía window took focus).
    const maybeFloatCall = (target, { minimized = false } = {}) => {
      if (!callInfo.active || callInfo.phase !== 'connected' || callFloating) return;
      clearTimeout(floatTimer);
      floatTimer = setTimeout(() => {
        if (!callInfo.active || callFloating || target.isDestroyed()) return;
        if (!minimized && BrowserWindow.getFocusedWindow()) return;
        if (minimized) target.restore();
        callCommand('float');
      }, minimized ? 50 : 300);
    };
    // Clicking Vía in the Dock while the call floats brings the call back to the main window.
    app.on('activate', () => { if (callWinHidden) callCommand('show'); });
    app.on('did-resign-active', () => { const w = windows.current(); if (w && !w.isDestroyed()) maybeFloatCall(w); });
    app.on('browser-window-created', (_e, w) => {
      // Leaving Vía floats the call: losing focus (switching app or desktop) or, on the Mac, Vía becoming inactive.
      w.on('blur', () => { if (w === windows.current()) maybeFloatCall(w); });
      w.on('minimize', () => { if (w === windows.current()) maybeFloatCall(w, { minimized: true }); });
    });
    ipcMain.handle('via:call:pip-mode', (event, arg) => {
      trustedRenderer(event);
      const target = windows.current();
      if (!target || target.isDestroyed()) return { ok: false };
      const enabled = typeof arg === 'boolean' ? arg : Boolean(arg?.enabled);
      callFloating = enabled;
      try {
        if (enabled && arg?.detached) {
          // The call floats in its own window (v2.js): this one steps aside until the call comes back or ends.
          // Its height follows the card (voice: one row; video: the picture), below Chromium's 100 px popup floor.
          const h = Math.round(Number(arg?.height) || 0);
          if (callPipWin && !callPipWin.isDestroyed() && h >= 60 && h <= 640) {
            const b = callPipWin.getBounds();
            callPipWin.setMinimumSize(240, Math.min(h, 64));
            callPipWin.setBounds({ x: b.x, y: b.y + b.height - h, width: b.width, height: h });
          }
          callWinHidden = true;
          if (target.isVisible()) target.hide();
        } else if (!enabled && callWinHidden) {
          callWinHidden = false;
          target.show();
        } else if (enabled) {
          if (!savedCallWinBounds) savedCallWinBounds = target.getBounds();
          if (target.isFullScreen()) target.setFullScreen(false);
          const wa = screen.getPrimaryDisplay().workArea;
          const w = Math.max(260, Math.min(640, Math.round(Number(arg?.width) || 390)));
          const h = Math.max(190, Math.min(640, Math.round(Number(arg?.height) || 250)));
          const x = Math.max(wa.x + 12, wa.x + wa.width - w - 24);
          const y = Math.max(wa.y + 12, wa.y + wa.height - h - 24);
          target.setMinimumSize(260, 190);
          target.setBounds({ x, y, width: w, height: h }, true);
          target.setAlwaysOnTop(true, 'floating');
          target.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        } else {
          target.setAlwaysOnTop(false);
          target.setVisibleOnAllWorkspaces(false);
          target.setMinimumSize(360, 480);
          if (savedCallWinBounds) {
            target.setBounds(savedCallWinBounds, true);
            savedCallWinBounds = null;
          }
        }
      } catch {}
      return { ok: true };
    });
    ipcMain.handle('via:appearance:get', event => { trustedRenderer(event); return appearance; });
    ipcMain.handle('via:appearance:set', async (event, value) => {
      trustedRenderer(event);
      const next = { scale: value?.scale ?? appearance.scale, detail: value?.detail ?? appearance.detail, chatLayout: value?.chatLayout ?? appearance.chatLayout };
      if (![1, 1.15, 1.3].includes(next.scale) || !['normal', 'minimal'].includes(next.detail) || !['auto','side','compact'].includes(next.chatLayout)) throw new Error('Preferencia de interfaz no permitida.');
      const zoomChanged = next.scale !== appearance.scale;
      appearance = next;
      await fs.writeFile(preferencesFile, JSON.stringify({ ...appearance, systemAuthSuggestionDismissed }), { mode: 0o600 });
      if (zoomChanged) windows.current()?.webContents.setZoomFactor(appearance.scale);
      return appearance;
    });
    createMainWindow = () => {
      const target = new BrowserWindow({ width: Math.min(1360, workArea.width - 40), height: Math.min(900, workArea.height - 50), minWidth: 360, minHeight: 480, title: `Vía ${app.getVersion()} Beta`, backgroundColor: '#101410', icon, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)) } });
      try {
        const cleanUa = target.webContents.getUserAgent().replace(/\s*Via\/[^\s]+/gi, '').replace(/\s*Electron\/[^\s]+/gi, '').trim();
        if (cleanUa) target.webContents.setUserAgent(cleanUa);
      } catch {}
      window = target;
      // Register close protection before loading: closing during startup must
      // hide the window rather than leave a destroyed handle in activate.
      target.on('close', event => { if (!quitting) { event.preventDefault(); target.hide(); } });
      target.on('focus', () => { if (!target.isDestroyed()) target.flashFrame(false); });
      target.webContents.on('did-finish-load', () => {
        if (target.isDestroyed() || target.webContents.isDestroyed()) return;
        target.webContents.setZoomFactor(appearance.scale);
        void target.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
      });
      target.setMenuBarVisibility(false);
      target.webContents.setWindowOpenHandler(({ url, frameName }) => {
        // The floating call (v2.js openDesktopCallPip): a small window with no frame, drawn by the page itself.
        if (url === 'about:blank' && frameName === 'via-call-pip') {
          return { action: 'allow', overrideBrowserWindowOptions: {
            frame: false, alwaysOnTop: true, resizable: true, minimizable: false, maximizable: false, fullscreenable: false,
            skipTaskbar: true, hasShadow: true, transparent: true, backgroundColor: '#00000000', title: 'Vía · llamada', minWidth: 240, minHeight: 64,
            ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
          } };
        }
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            void shell.openExternal(parsed.href).catch(() => {});
          }
        } catch {}
        return { action: 'deny' };
      });
      target.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== core.origin) event.preventDefault(); });
      target.webContents.on('did-create-window', (child, { frameName }) => {
        if (frameName !== 'via-call-pip') { child.destroy(); return; }
        callPipWin = child;
        child.on('closed', () => { if (callPipWin === child) callPipWin = null; });
        try {
          const wa = screen.getDisplayMatching(target.getBounds()).workArea;
          const [w, h] = child.getSize();
          child.setPosition(wa.x + wa.width - w - 24, wa.y + wa.height - h - 24);
          child.setAlwaysOnTop(true, 'floating');
          child.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
          child.setMenuBarVisibility(false);
        } catch {}
        child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        child.webContents.on('will-navigate', (e) => e.preventDefault());
      });
      recoverWindow(target, {
        canOpen: () => !quitting && window === target,
        load: () => target.loadURL(`${core.origin}/v2/#session=${core.ownerToken}${process.argv.includes('--show-agents') ? '&view=agents' : ''}`),
        decide: async () => (await dialog.showMessageBox(target, {
          type: 'error', message: 'No se pudo abrir Vía', detail: 'Podés volver a cargar la ventana o salir y abrir Vía más tarde.',
          buttons: ['Reintentar', 'Salir'], defaultId: 0, cancelId: 1
        })).response === 0,
        quit: () => app.quit()
      });
      return target;
    };
    windows.show({ focus: false });
    const trayIcon = nativeImage.createFromPath(fileURLToPath(new URL(process.platform === 'darwin' ? '../assets/tray.png' : '../assets/icon.png', import.meta.url))).resize({ width: 22, height: 22 });
    if (process.platform === 'darwin') trayIcon.setTemplateImage(false);
    tray = new Tray(trayIcon);
    tray.setToolTip('Vía · De tu pantalla a la suya.');
    tray.on('click', () => windows.send('quick-share'));
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Vía', click: () => windows.show() },
      { label: 'Compartir rápido', click: () => windows.send('quick-share') },
      { type: 'separator' }, { label: 'Salir de Vía', click: () => app.quit() },
    ]));
    updateCallSurfaces?.();
    const appLabel = 'Vía';
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: appLabel, submenu: [{ role: 'about', label: `Acerca de ${appLabel}` }, { label: 'Compartir archivos…', accelerator: 'CmdOrCtrl+K', click: () => windows.send('quick-share') }, { type: 'separator' }, { role: 'hide', label: `Ocultar ${appLabel}` }, { role: 'quit', label: `Salir de ${appLabel}` }] },
      { label: 'Edición', submenu: [{ role: 'undo', label: 'Deshacer' }, { role: 'redo', label: 'Rehacer' }, { type: 'separator' }, { role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }, { role: 'selectAll', label: 'Seleccionar todo' }] },
      { label: 'Ver', submenu: [{ role: 'reload', label: 'Recargar' }, { role: 'forceReload', label: 'Forzar recarga' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Pantalla completa' }] },
      { label: 'Ventana', submenu: [{ role: 'minimize', label: 'Minimizar' }, { role: 'zoom', label: 'Ajustar tamaño' }, { role: 'close', label: 'Cerrar ventana' }] },
    ]));
    core.on('reveal', file => shell.showItemInFolder(file));
    core.on('open-file', (file, done) => { shell.openPath(file).then(done, error => done(error.message)); });
    core.on('open-url', url => { shell.openExternal(url).catch(() => {}); });
    core.on('fullscreen', enable => {
      const target = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
      if (target && !target.isDestroyed()) target.setFullScreen(Boolean(enable));
    });
    core.on('incoming', ({ kind, id, peerId, title, body }) => {
      const priority = ['file','message'].includes(kind) && core.state.priorityIncoming !== false;
      const reveal = () => {
        const target = windows.show();
        if (!target) return;
        if (process.platform === 'darwin') app.focus({ steal: true });
        target.flashFrame(!target.isFocused());
        windows.send('incoming-attention');
      };
      if (kind === 'agent-review') windows.send('agent-review');
      if (priority) reveal();
      if (Notification.isSupported()) {
        const notification = new Notification({ title, body, ...(kind === 'message' ? { hasReply: true, replyPlaceholder: 'Escribí un mensaje…' } : {}), silent: !priority, urgency: priority ? 'critical' : 'normal' });
        if(kind === 'message' && peerId) notification.on('reply', (_event, reply) => { if(reply?.trim()) { try { core.chat.send(peerId, reply); } catch {} } });
        notification.on('click', () => { reveal(); if (kind === 'agent-review') windows.send('agent-review'); else windows.send('notification-open', { kind, id }); }); notification.show();
      }
    });
  }).catch(error => { console.error(error); app.exit(1); });
}
