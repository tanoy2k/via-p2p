import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const target = path.join(os.homedir(), 'Applications', 'Via.app');
const executable = path.join(target, 'Contents', 'MacOS', 'Via');
const runtimeFile = path.join(process.env.VIA_DATA_DIR || path.join(os.homedir(), 'Library', 'Application Support', 'Via', 'data'), 'runtime.json');
async function plist(bundle, key) {
  return (await exec('/usr/libexec/PlistBuddy', ['-c', `Print:${key}`, path.join(bundle, 'Contents', 'Info.plist')])).stdout.trim();
}
async function isMainProcess(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { return (await exec('ps', ['-p', String(pid), '-o', 'command='])).stdout.trim() === executable; }
  catch { return false; }
}
async function mainProcesses() {
  const output = (await exec('ps', ['-axo', 'pid=,command='])).stdout;
  return output.split('\n').flatMap(line => {
    const match = /^\s*(\d+)\s+(.*)$/.exec(line);
    return match?.[2] === executable ? [Number(match[1])] : [];
  });
}
async function healthy() {
  const runtime = JSON.parse(await fs.readFile(runtimeFile, 'utf8'));
  if (!await isMainProcess(runtime.pid) || !Number.isInteger(runtime.port) || runtime.port < 1 || runtime.port > 65535) throw Error('El runtime no corresponde a un proceso activo de Vía.');
  const origin = `http://127.0.0.1:${runtime.port}`;
  const ui = await fetch(origin, { signal: AbortSignal.timeout(1500) });
  await ui.arrayBuffer();
  const guarded = await fetch(origin + '/api/state', { signal: AbortSignal.timeout(1500) });
  await guarded.arrayBuffer();
  if (ui.status !== 200 || ![401, 403].includes(guarded.status)) throw Error('La interfaz o la protección de la API no pasó la verificación.');
  return { pid: runtime.pid, version: await plist(target, 'CFBundleShortVersionString') };
}
async function until(check, timeout = 15000) {
  const end = Date.now() + timeout; let lastError;
  do { try { const value = await check(); if (value) return value; } catch (error) { lastError = error; } await pause(250); } while (Date.now() < end);
  throw lastError || Error('Vía no completó el cambio de estado dentro del plazo.');
}
if (process.platform !== 'darwin') throw Error('Este instalador es para macOS.');
if (process.argv[2] === '--check') console.log(JSON.stringify({ healthy: true, ...await healthy() }));
else {
  if (!process.argv[2]) throw Error('Uso: node scripts/install-mac.mjs /ruta/al/nuevo/Via.app');
  const source = await fs.realpath(process.argv[2]);
  if (source === target) throw Error('Elegí el paquete compilado como origen.');
  if (await plist(source, 'CFBundleIdentifier') !== await plist(target, 'CFBundleIdentifier')) throw Error('El paquete no corresponde a la app instalada.');
  const appId = await plist(target, 'CFBundleIdentifier');
  if ((await mainProcesses()).length > 0) {
    await exec('osascript', ['-e', `tell application id "${appId}" to quit`]).catch(() => {});
  }
  // Electron can remain alive while it closes servers and flushes the vault.
  // Never replace its resources or send a new activation during that interval.
  await until(async () => (await mainProcesses()).length === 0);
  const backupRoot = path.resolve('release', 'install-backups');
  await fs.mkdir(backupRoot, { recursive: true });
  const backup = path.join(backupRoot, `Via-${Date.now()}.app`);
  await exec('ditto', [target, backup]);
  // Keep only the single newest backup to prevent multi-GB accumulation in release/install-backups
  const existingBackups = (await fs.readdir(backupRoot)).filter(n => /^Via-\d+\.app$/.test(n) && path.join(backupRoot, n) !== backup);
  for (const old of existingBackups) {
    await fs.rm(path.join(backupRoot, old), { recursive: true, force: true }).catch(() => {});
  }
  await exec('ditto', [source, target]);
  // Remove any stale hot-OTA renderer overlay so the newly installed app bundle always takes effect.
  await fs.rm(path.join(path.dirname(runtimeFile), 'runtime', 'renderer'), { recursive: true, force: true }).catch(() => {});
  await exec('open', [target]);
  console.log(JSON.stringify({ installed: true, healthy: true, ...await until(healthy), backup }));
}
