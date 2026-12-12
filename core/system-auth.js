import { defaultRunner } from './secret-store.js';

// System authentication to approve local operations:
// Touch ID on macOS and Windows Hello (fingerprint, face or PIN) on Windows.

const encode = script => Buffer.from(script, 'utf16le').toString('base64');
const POWERSHELL = script => ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode(script)]];

const WINRT = [
  '$ErrorActionPreference = "Stop"',
  'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
  '[void][Windows.Security.Credentials.UI.UserConsentVerifier, Windows.Security.Credentials.UI, ContentType = WindowsRuntime]',
  '$asTask = [System.RuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq \'AsTask\' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' } | Select-Object -First 1',
  'function Await($operation, [Type]$type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation)); [void]$task.Wait(-1); $task.Result }',
].join('\n');

const AVAILABILITY = `${WINRT}
$result = Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()) ([Windows.Security.Credentials.UI.UserConsentVerifierAvailability])
[Console]::Out.Write($result.ToString())`;

// The text the person sees goes in on standard input: it is never interpolated into the script.
const VERIFY = `${WINRT}
$reason = [Console]::In.ReadToEnd().Trim()
$result = Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync($reason)) ([Windows.Security.Credentials.UI.UserConsentVerificationResult])
[Console]::Out.Write($result.ToString())`;

const WINDOWS_MESSAGES = {
  DeviceNotPresent: 'Este equipo no tiene Windows Hello configurado.',
  NotConfiguredForUser: 'Configurá Windows Hello (PIN, huella o rostro) en Configuración → Cuentas → Opciones de inicio de sesión.',
  DisabledByPolicy: 'Una política del equipo desactiva Windows Hello.',
  DeviceBusy: 'El lector biométrico está ocupado. Probá de nuevo.',
  RetriesExhausted: 'Demasiados intentos fallidos con Windows Hello.',
  Canceled: 'Cancelaste la verificación de Windows Hello.',
};

export function createSystemAuth({ platform = process.platform, systemPreferences = null, run = defaultRunner, cacheMs = 30_000, now = Date.now } = {}) {
  if (platform === 'darwin' && systemPreferences) {
    return {
      label: 'Touch ID',
      async available() { return Boolean(systemPreferences.canPromptTouchID()); },
      async prompt(reason) { await systemPreferences.promptTouchID(reason); },
    };
  }

  if (platform === 'win32') {
    let cached = null;
    return {
      label: 'Windows Hello',
      async available() {
        if (cached && cached.until > now()) return cached.value;
        let value = false;
        try {
          const result = await run(...POWERSHELL(AVAILABILITY), { timeout: 15_000 });
          value = result.code === 0 && result.stdout.trim() === 'Available';
        } catch { value = false; }
        cached = { value, until: now() + cacheMs };
        return value;
      },
      async prompt(reason) {
        const text = String(reason || 'Autorizar una operación en Vía').slice(0, 200);
        const result = await run(...POWERSHELL(VERIFY), { input: text, timeout: 120_000 });
        const outcome = result.stdout.trim();
        if (result.code === 0 && outcome === 'Verified') return;
        throw new Error(WINDOWS_MESSAGES[outcome] || 'Windows Hello no verificó la identidad.');
      },
      forget() { cached = null; },
    };
  }

  return {
    label: null,
    async available() { return false; },
    async prompt() { throw new Error('La autenticación del sistema no está disponible en esta plataforma.'); },
  };
}
