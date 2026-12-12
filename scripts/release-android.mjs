#!/usr/bin/env node
// Builds, verifies and (optionally) uploads the release-signed Android APK. Run it on the maintainer's computer: the
// release key never goes to GitHub.
//
//   VIA_KEYSTORE_PATH=… VIA_KEYSTORE_PASSWORD=… VIA_KEY_ALIAS=… VIA_KEY_PASSWORD=… \
//     node scripts/release-android.mjs [--upload vX.Y.Z] [--repo owner/name]
//
// 1. Builds the prod release with scripts/build-android.mjs --release (Gradle signs it with the variables above).
// 2. Verifies the signature with apksigner, refuses a debug-signed APK, and prints the signing certificate's SHA-256,
//    also as the assetlinks.json entry that verifies https://via-p2p.pages.dev/@nick links for app.via.
// 3. Writes release/android/v<version>/Via-<version>-android.apk, its .sha256 and update.json (the manifest the app's
//    updater and the desktop's "publish Android update" read).
// 4. With --upload <tag>: adds those files to that existing GitHub release with `gh release upload --clobber`, after
//    merging their lines into the release's SHA256SUMS. The tag must be v<versionName> from android/app/build.gradle.
//
// The variables' values are never printed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ANDROID_APPLICATION_ID, AndroidUpdates } from '../core/updates.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const DEFAULT_REPO = 'tanoy2k/via-p2p';
const SIGNING_VARS = ['VIA_KEYSTORE_PATH', 'VIA_KEYSTORE_PASSWORD', 'VIA_KEY_ALIAS', 'VIA_KEY_PASSWORD'];

/** android/app/build.gradle's versionName and versionCode. */
export function androidVersion(gradle) {
  const name = /versionName\s+'([^']+)'/.exec(gradle)?.[1];
  const code = Number(/versionCode\s+(\d+)/.exec(gradle)?.[1]);
  if (!name || !Number.isSafeInteger(code)) throw new Error('android/app/build.gradle has no versionName/versionCode.');
  return { versionName: name, versionCode: code };
}

/** 64 hex digits → the AA:BB:… form assetlinks.json uses. */
export function assetlinksFingerprint(hex) {
  if (!/^[a-f0-9]{64}$/i.test(hex)) throw new Error('Not a SHA-256 digest.');
  return hex.toUpperCase().match(/../g).join(':');
}

export function assetlinksEntry(hex, packageName = ANDROID_APPLICATION_ID) {
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: [assetlinksFingerprint(hex)] },
  }];
}

/** The update.json the app's updater reads (android/.../Updates.java) and core/updates.js validates. */
export function updateManifest({ versionName, versionCode, file, size, sha256 }) {
  const manifest = { schema: 1, platform: 'android', applicationId: ANDROID_APPLICATION_ID, versionCode, versionName, file, size, sha256 };
  new AndroidUpdates(os.tmpdir()).validate(manifest);
  if (!/^[A-Za-z0-9._-]+\.apk$/.test(file)) throw new Error('Invalid APK file name.');
  return manifest;
}

/**
 * SHA256SUMS in `sha256sum` format with the given files' lines replaced or added, sorted by file name like the
 * release workflow's `sha256sum -- *`.
 */
export function mergeSums(existing, entries) {
  const lines = new Map();
  for (const line of String(existing || '').split('\n')) {
    const m = /^([a-f0-9]{64}) [ *](.+)$/.exec(line.trim());
    if (m) lines.set(m[2], m[1]);
  }
  for (const { name, sha256 } of entries) {
    if (!/^[a-f0-9]{64}$/.test(sha256) || !name || /[\n/]/.test(name)) throw new Error('Invalid SHA256SUMS entry.');
    lines.set(name, sha256);
  }
  return [...lines].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, sum]) => `${sum}  ${name}`).join('\n') + '\n';
}

/** The first signer's certificate SHA-256 and subject from `apksigner verify --print-certs`. */
export function parseSigner(output) {
  const sha256 = /Signer #1 certificate SHA-256 digest: ([a-f0-9]{64})/i.exec(output)?.[1]?.toLowerCase();
  const dn = /Signer #1 certificate DN: (.+)/.exec(output)?.[1]?.trim() || '';
  if (!sha256) throw new Error('apksigner did not report a signing certificate.');
  return { sha256, dn };
}

function toolEnv() {
  const env = { ...process.env };
  const bundledJdk = '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!env.JAVA_HOME && fs.existsSync(bundledJdk)) env.JAVA_HOME = bundledJdk;
  if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT && fs.existsSync(path.join(root, '.android-toolchain/sdk'))) env.ANDROID_HOME = path.join(root, '.android-toolchain/sdk');
  return env;
}

function apksigner(env) {
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
  const tools = sdk ? path.join(sdk, 'build-tools') : '';
  const versions = tools && fs.existsSync(tools) ? fs.readdirSync(tools).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : [];
  for (const v of versions.reverse()) {
    const bin = path.join(tools, v, process.platform === 'win32' ? 'apksigner.bat' : 'apksigner');
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('apksigner not found: set ANDROID_HOME to an SDK with build-tools.');
}

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(cmd)} ${args[0] || ''} failed (exit ${result.status}).${result.stderr ? `\n${result.stderr.trim()}` : ''}`);
  return result.stdout || '';
}

const sha256File = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function parseArgs(argv) {
  const out = { upload: '', repo: DEFAULT_REPO };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--upload') out.upload = argv[++i] || '';
    else if (argv[i] === '--repo') out.repo = argv[++i] || '';
    else if (argv[i] === '--help' || argv[i] === '-h') out.help = true;
    else throw new Error(`Unknown option: ${argv[i]}`);
  }
  if (argv.includes('--upload') && !/^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(out.upload)) throw new Error('--upload needs a release tag such as v1.2.3.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(out.repo)) throw new Error('--repo needs owner/name.');
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    const head = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1).filter(l => l.startsWith('//'));
    console.log(head.map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
    return;
  }
  const missing = SIGNING_VARS.filter(name => !process.env[name]);
  if (missing.length) throw new Error(`Set the release signing variables first (missing: ${missing.join(', ')}).`);
  if (!fs.existsSync(process.env.VIA_KEYSTORE_PATH)) throw new Error('VIA_KEYSTORE_PATH does not point to a file.');

  const { versionName, versionCode } = androidVersion(fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8'));
  if (args.upload && args.upload !== `v${versionName}`) throw new Error(`The APK is version ${versionName}; it belongs to release v${versionName}, not ${args.upload}.`);

  // 1. Build (Gradle reads the signing variables from the environment).
  const built = spawnSync(process.execPath, [path.join(root, 'scripts/build-android.mjs'), '--release'], { stdio: 'inherit', env: process.env });
  if (built.error) throw built.error;
  if (built.status !== 0) throw new Error('The release build failed.');
  const dir = path.join(root, `release/android/v${versionName}`);
  const builtApk = path.join(dir, `Via-${versionName}-android-release.apk`);
  if (!fs.existsSync(builtApk)) throw new Error('The signed release APK was not produced.');

  // 2. Verify the signature and show the certificate.
  const env = toolEnv();
  const report = run(apksigner(env), ['verify', '--verbose', '--print-certs', builtApk], { env });
  const signer = parseSigner(report);
  if (/CN=Android Debug/i.test(signer.dn)) throw new Error('The APK is signed with the Android debug key; refusing to release it.');

  // 3. Release files.
  const file = `Via-${versionName}-android.apk`;
  const apk = path.join(dir, file);
  fs.renameSync(builtApk, apk);
  fs.rmSync(`${builtApk}.sha256`, { force: true });
  const sha256 = sha256File(apk);
  fs.writeFileSync(`${apk}.sha256`, `${sha256}  ${file}\n`);
  const manifest = updateManifest({ versionName, versionCode, file, size: fs.statSync(apk).size, sha256 });
  const manifestPath = path.join(dir, 'update.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`\nSigned APK:  ${path.relative(root, apk)}`);
  console.log(`SHA-256:     ${sha256}`);
  console.log(`update.json: ${path.relative(root, manifestPath)}`);
  console.log(`Signer:      ${signer.dn}`);
  console.log(`Certificate SHA-256: ${signer.sha256}`);
  console.log(`assetlinks fingerprint: ${assetlinksFingerprint(signer.sha256)}`);
  console.log('renderer/.well-known/assetlinks.json for app.via:');
  console.log(JSON.stringify(assetlinksEntry(signer.sha256), null, 2));

  if (!args.upload) return;
  // 4. Upload to the existing release, with its SHA256SUMS updated.
  const tag = args.upload;
  run('gh', ['release', 'view', tag, '--repo', args.repo, '--json', 'tagName'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'via-release-android-'));
  try {
    const got = spawnSync('gh', ['release', 'download', tag, '--repo', args.repo, '--pattern', 'SHA256SUMS', '--dir', tmp], { encoding: 'utf8' });
    const sumsPath = path.join(tmp, 'SHA256SUMS');
    const existing = got.status === 0 && fs.existsSync(sumsPath) ? fs.readFileSync(sumsPath, 'utf8') : '';
    if (!existing) console.warn(`${tag} has no SHA256SUMS yet; starting one with the Android files.`);
    fs.writeFileSync(sumsPath, mergeSums(existing, [{ name: file, sha256 }, { name: 'update.json', sha256: sha256File(manifestPath) }]));
    run('gh', ['release', 'upload', tag, apk, `${apk}.sha256`, manifestPath, sumsPath, '--repo', args.repo, '--clobber'], { stdio: 'inherit' });
    console.log(`Uploaded ${file}, its .sha256, update.json and SHA256SUMS to ${args.repo} ${tag}.`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(err => { console.error(`release-android: ${err.message}`); process.exit(1); });
}
