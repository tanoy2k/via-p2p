#!/usr/bin/env node
/**
 * Vía — Release Code Signing & Notarization Inspector
 *
 * Checks:
 *  1. Presence and XML validity of `build/entitlements.mac.plist`
 *  2. macOS Developer ID signing & Apple Notarization environment variables:
 *     `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`
 *  3. Windows Authenticode environment variables:
 *     `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`
 *  4. Code signature status of `release/v<version>/mac-arm64/Via.app` via `codesign -dv` (if present)
 *
 * Modes:
 *  - Default (inspection): exits 0 and prints human-readable status table + JSON summary
 *  - `--strict`: exits 1 if entitlements are invalid or signing credentials are missing
 *  - `--json`: prints only the JSON summary
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const REQUIRED_ENTITLEMENTS = [
  'com.apple.security.cs.allow-jit',
  'com.apple.security.cs.allow-unsigned-executable-memory',
  'com.apple.security.cs.allow-dyld-environment-variables',
  'com.apple.security.network.client',
  'com.apple.security.network.server',
  'com.apple.security.device.camera',
  'com.apple.security.device.audio-input',
];

const MAC_SIGNING_VARS = ['CSC_LINK', 'CSC_KEY_PASSWORD'];
const MAC_NOTARIZE_VARS = ['APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID'];
const WIN_SIGNING_VARS = ['WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'];

function inspectEntitlements(plistPath) {
  if (!fs.existsSync(plistPath)) {
    return {
      exists: false,
      validXml: false,
      plutilValid: false,
      missingKeys: [...REQUIRED_ENTITLEMENTS],
      path: path.relative(ROOT_DIR, plistPath),
    };
  }

  const raw = fs.readFileSync(plistPath, 'utf8');
  const hasPlistHeader = raw.includes('<!DOCTYPE plist') && raw.includes('<plist') && raw.includes('<dict>');
  const missingKeys = REQUIRED_ENTITLEMENTS.filter(
    (key) => !new RegExp(`<key>\\s*${key.replace(/\./g, '\\.')}\\s*</key>\\s*<true\\s*/>`).test(raw),
  );

  let plutilValid = hasPlistHeader && missingKeys.length === 0;
  if (process.platform === 'darwin') {
    const res = spawnSync('plutil', ['-lint', plistPath], { encoding: 'utf8' });
    if (res.status === 0) {
      plutilValid = true;
    } else if (res.error == null) {
      plutilValid = false;
    }
  }

  return {
    exists: true,
    validXml: hasPlistHeader && missingKeys.length === 0,
    plutilValid,
    missingKeys,
    path: path.relative(ROOT_DIR, plistPath),
  };
}

function inspectEnvGroup(names, env = process.env) {
  const present = [];
  const missing = [];
  for (const name of names) {
    const val = env[name];
    if (typeof val === 'string' && val.trim().length > 0) {
      present.push(name);
    } else {
      missing.push(name);
    }
  }
  return {
    ready: missing.length === 0,
    present,
    missing,
  };
}

function inspectMacAppBundle(appPath) {
  const relPath = path.relative(ROOT_DIR, appPath);
  if (!fs.existsSync(appPath)) {
    return {
      exists: false,
      signed: false,
      authority: null,
      teamIdentifier: null,
      signatureType: 'not_built',
      path: relPath,
      detail: 'Bundle not present on disk',
    };
  }

  if (process.platform !== 'darwin') {
    return {
      exists: true,
      signed: false,
      authority: null,
      teamIdentifier: null,
      signatureType: 'skipped_non_darwin',
      path: relPath,
      detail: 'codesign inspection requires macOS',
    };
  }

  const res = spawnSync('codesign', ['-dv', '--verbose=4', appPath], { encoding: 'utf8' });
  const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();

  if (res.status !== 0) {
    return {
      exists: true,
      signed: false,
      authority: null,
      teamIdentifier: null,
      signatureType: 'unsigned',
      path: relPath,
      detail: output || 'codesign exited with non-zero status',
    };
  }

  const authorityMatch = output.match(/^Authority=(.+)$/m);
  const teamMatch = output.match(/^TeamIdentifier=(.+)$/m);
  const signatureMatch = output.match(/^Signature=(.+)$/m);
  const flagsMatch = output.match(/^CodeDirectory v=\d+\s+flags=0x[0-9a-fA-F]+\(([^)]+)\)/m);

  const authority = authorityMatch ? authorityMatch[1].trim() : null;
  const teamIdentifier = teamMatch ? teamMatch[1].trim() : null;
  const isAdhoc = output.includes('Signature=adhoc') || (!authority && teamIdentifier === 'not set');
  const hardenedRuntime = flagsMatch ? flagsMatch[1].includes('runtime') : false;

  return {
    exists: true,
    signed: true,
    signatureType: isAdhoc ? 'adhoc' : 'developer_id',
    hardenedRuntime,
    authority,
    teamIdentifier,
    signatureInfo: signatureMatch ? signatureMatch[1].trim() : null,
    path: relPath,
  };
}

export function runReleaseSigningVerification({ rootDir = ROOT_DIR, env = process.env } = {}) {
  const plistPath = path.join(rootDir, 'build', 'entitlements.mac.plist');
  const version = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')).version;
  const appPath = path.join(rootDir, 'release', `v${version}`, 'mac-arm64', 'Via.app');

  const entitlements = inspectEntitlements(plistPath);
  const macSigning = inspectEnvGroup(MAC_SIGNING_VARS, env);
  const macNotarization = inspectEnvGroup(MAC_NOTARIZE_VARS, env);
  const windowsAuthenticode = inspectEnvGroup(WIN_SIGNING_VARS, env);
  const macAppBundle = inspectMacAppBundle(appPath);

  const entitlementsOk = entitlements.exists && entitlements.validXml && entitlements.plutilValid;
  const macReleaseReady = entitlementsOk && macSigning.ready && macNotarization.ready;
  const winReleaseReady = windowsAuthenticode.ready;

  return {
    timestamp: new Date().toISOString(),
    entitlements,
    env: {
      macSigning,
      macNotarization,
      windowsAuthenticode,
    },
    artifacts: {
      macArm64App: macAppBundle,
    },
    readiness: {
      entitlementsOk,
      macReleaseReady,
      winReleaseReady,
      allReleaseCertsConfigured: macReleaseReady && winReleaseReady,
    },
  };
}

function formatTableRow(label, status, detail) {
  const padLabel = label.padEnd(36, ' ');
  const padStatus = status.padEnd(14, ' ');
  return `  ${padLabel} ${padStatus} ${detail}`;
}

function printReport(report, { jsonOnly = false } = {}) {
  if (jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const { entitlements, env, artifacts, readiness } = report;

  console.log('================================================================================');
  console.log(' Vía — Release Code Signing & Notarization Status');
  console.log('================================================================================');
  console.log(formatTableRow('CHECK', 'STATUS', 'DETAILS'));
  console.log('--------------------------------------------------------------------------------');

  console.log(
    formatTableRow(
      'macOS Entitlements Plist',
      readiness.entitlementsOk ? 'OK' : 'MISSING/ERR',
      readiness.entitlementsOk
        ? `${entitlements.path} (${REQUIRED_ENTITLEMENTS.length}/${REQUIRED_ENTITLEMENTS.length} keys valid)`
        : `Missing keys: ${entitlements.missingKeys.join(', ') || 'file not found'}`,
    ),
  );

  console.log(
    formatTableRow(
      'macOS Developer ID Env',
      env.macSigning.ready ? 'READY' : 'UNSET',
      env.macSigning.ready
        ? `Configured (${env.macSigning.present.join(', ')})`
        : `Missing: ${env.macSigning.missing.join(', ')}`,
    ),
  );

  console.log(
    formatTableRow(
      'macOS Apple Notarization Env',
      env.macNotarization.ready ? 'READY' : 'UNSET',
      env.macNotarization.ready
        ? `Configured (${env.macNotarization.present.join(', ')})`
        : `Missing: ${env.macNotarization.missing.join(', ')}`,
    ),
  );

  console.log(
    formatTableRow(
      'Windows Authenticode Env',
      env.windowsAuthenticode.ready ? 'READY' : 'UNSET',
      env.windowsAuthenticode.ready
        ? `Configured (${env.windowsAuthenticode.present.join(', ')})`
        : `Missing: ${env.windowsAuthenticode.missing.join(', ')}`,
    ),
  );

  const app = artifacts.macArm64App;
  let appStatus = 'NOT BUILT';
  let appDetail = app.path;
  if (app.exists) {
    appStatus = app.signatureType.toUpperCase();
    appDetail = `${app.path} (authority=${app.authority || 'none'}, team=${app.teamIdentifier || 'none'})`;
  }
  console.log(formatTableRow('Built Bundle (Via.app arm64)', appStatus, appDetail));
  console.log('--------------------------------------------------------------------------------');
  console.log('\nJSON Summary:');
  console.log(JSON.stringify(report, null, 2));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const strict = args.has('--strict');
  const jsonOnly = args.has('--json');

  const report = runReleaseSigningVerification();
  printReport(report, { jsonOnly });

  if (strict && (!report.readiness.entitlementsOk || !report.readiness.allReleaseCertsConfigured)) {
    process.exit(1);
  }
  process.exit(0);
}
