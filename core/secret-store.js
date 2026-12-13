import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// The operating system's secret store, for the MCP and CLI token.
// It never writes the secret to disk in plain text, and never puts it on the
// command line when the system can take it on standard input.

const NAME = /^[A-Za-z0-9._-]{1,64}$/;
const SERVICE = 'via-mcp';
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

export function defaultRunner(file, args, { input = '', timeout = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let stdout = ''; let stderr = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error(`${file} no respondió a tiempo.`)); }, timeout);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

const encodePowerShell = script => Buffer.from(script, 'utf16le').toString('base64');
const powershell = script => ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)]];

// DPAPI: only the same Windows user on this machine can decrypt the blob.
const DPAPI_PROTECT = [
  '$ErrorActionPreference = "Stop"',
  '$plain = [Console]::In.ReadToEnd().Trim()',
  '$secure = ConvertTo-SecureString $plain -AsPlainText -Force',
  'ConvertFrom-SecureString $secure',
].join('\n');
const DPAPI_UNPROTECT = [
  '$ErrorActionPreference = "Stop"',
  '$blob = [Console]::In.ReadToEnd().Trim()',
  '$secure = ConvertTo-SecureString $blob',
  '$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)',
  'try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) }',
  'finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }',
].join('\n');

export function createSecretStore({ platform = process.platform, env = process.env, run = defaultRunner, files = fs } = {}) {
  const checkName = name => { if (!NAME.test(name || '')) fail('Nombre de secreto inválido.'); return name; };
  const checkValue = value => {
    if (typeof value !== 'string' || value.length < 16 || value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) fail('El token no tiene un formato válido.');
    return value;
  };

  if (platform === 'win32') {
    const root = env.VIA_SECRETS_DIR || path.join(env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Via', 'secrets');
    const file = name => path.join(root, `${checkName(name)}.dpapi`);
    return {
      backend: 'Windows DPAPI (cifrado para tu usuario)',
      async set(name, value) {
        const protectedBlob = await run(...powershell(DPAPI_PROTECT), { input: checkValue(value) });
        if (protectedBlob.code !== 0 || !protectedBlob.stdout.trim()) fail('No se pudo cifrar el token con DPAPI.', 500);
        await files.mkdir(root, { recursive: true });
        await files.writeFile(file(name), protectedBlob.stdout.trim(), { mode: 0o600 });
      },
      async get(name) {
        let blob;
        try { blob = await files.readFile(file(name), 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
        const result = await run(...powershell(DPAPI_UNPROTECT), { input: blob });
        if (result.code !== 0 || !result.stdout) fail('No se pudo descifrar el token. Guardalo de nuevo con «via auth set».', 500);
        return result.stdout;
      },
      async delete(name) { await files.rm(file(name), { force: true }); },
    };
  }

  if (platform === 'darwin') {
    // Interactive security mode reads the command from stdin; the secret never appears in argv.
    const account = name => checkName(name);
    return {
      backend: 'Llavero de macOS',
      async set(name, value) {
        const result = await run('/usr/bin/security', ['-i'], {input:`add-generic-password -a ${account(name)} -s ${SERVICE} -U -w ${checkValue(value)}\n`});
        if (result.code !== 0) fail('No se pudo guardar el token en el Llavero.', 500);
        const saved = await run('/usr/bin/security', ['find-generic-password', '-a', account(name), '-s', SERVICE, '-w']);
        if(saved.code!==0||saved.stdout.replace(/\r?\n$/,'')!==value)fail('No se pudo comprobar el token guardado en el Llavero.',500);
      },
      async get(name) {
        const result = await run('/usr/bin/security', ['find-generic-password', '-a', account(name), '-s', SERVICE, '-w']);
        return result.code === 0 ? result.stdout.replace(/\r?\n$/, '') : null;
      },
      async delete(name) { await run('/usr/bin/security', ['delete-generic-password', '-a', account(name), '-s', SERVICE]); },
    };
  }

  if (platform === 'linux') {
    return {
      backend: 'Secret Service (libsecret)',
      async set(name, value) {
        const result = await run('secret-tool', ['store', '--label=Via MCP', 'service', SERVICE, 'account', checkName(name)], { input: checkValue(value) });
        if (result.code !== 0) fail('No se pudo guardar el token. Instalá libsecret-tools y un llavero activo.', 500);
      },
      async get(name) {
        let result;
        try { result = await run('secret-tool', ['lookup', 'service', SERVICE, 'account', checkName(name)]); } catch { return null; }
        return result.code === 0 && result.stdout ? result.stdout.replace(/\r?\n$/, '') : null;
      },
      async delete(name) { await run('secret-tool', ['clear', 'service', SERVICE, 'account', checkName(name)]); },
    };
  }

  return {
    backend: null,
    async set() { fail('Este sistema no tiene un almacén seguro compatible. Usá la variable VIA_MCP_TOKEN solo para este proceso.', 501); },
    async get() { return null; },
    async delete() {},
  };
}
