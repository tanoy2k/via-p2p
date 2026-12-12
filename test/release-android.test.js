import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { androidVersion, assetlinksEntry, assetlinksFingerprint, mergeSums, parseSigner, updateManifest } from '../scripts/release-android.mjs';

const A = 'a'.repeat(64), B = 'b'.repeat(64), C = 'c'.repeat(64);

test('release-android merges the Android lines into an existing SHA256SUMS', () => {
  const existing = `${B}  Via-1.2.3-mac-arm64.dmg\n${C}  Via-1.2.3-android.apk\n${A}  Via-1.2.3-win-x64.exe\n`;
  const merged = mergeSums(existing, [{ name: 'Via-1.2.3-android.apk', sha256: A }, { name: 'update.json', sha256: B }]);
  assert.equal(merged, [
    `${A}  Via-1.2.3-android.apk`,
    `${B}  Via-1.2.3-mac-arm64.dmg`,
    `${A}  Via-1.2.3-win-x64.exe`,
    `${B}  update.json`,
  ].join('\n') + '\n');
  assert.equal(mergeSums('', [{ name: 'x.apk', sha256: A }]), `${A}  x.apk\n`);
  assert.throws(() => mergeSums('', [{ name: '../x.apk', sha256: A }]));
});

test('release-android writes the update manifest the updater accepts and the assetlinks entry', () => {
  const m = updateManifest({ versionName: '1.2.3', versionCode: 123, file: 'Via-1.2.3-android.apk', size: 10, sha256: A });
  assert.deepEqual(m, { schema: 1, platform: 'android', applicationId: 'app.via', versionCode: 123, versionName: '1.2.3', file: 'Via-1.2.3-android.apk', size: 10, sha256: A });
  assert.throws(() => updateManifest({ versionName: '1.2.3', versionCode: 123, file: 'x.zip', size: 10, sha256: A }));
  assert.throws(() => updateManifest({ versionName: '1.2.3', versionCode: 123, file: 'x.apk', size: 0, sha256: A }));

  assert.equal(assetlinksFingerprint('0a'.repeat(32)), Array(32).fill('0A').join(':'));
  assert.deepEqual(assetlinksEntry('0a'.repeat(32))[0].target, { namespace: 'android_app', package_name: 'app.via', sha256_cert_fingerprints: [Array(32).fill('0A').join(':')] });

  const signer = parseSigner(`Verifies\nSigner #1 certificate DN: CN=Android Debug, O=Android, C=US\nSigner #1 certificate SHA-256 digest: ${'AB'.repeat(32)}\n`);
  assert.deepEqual(signer, { sha256: 'ab'.repeat(32), dn: 'CN=Android Debug, O=Android, C=US' });
  assert.throws(() => parseSigner('DOES NOT VERIFY'));

  const { versionName, versionCode } = androidVersion(fs.readFileSync('android/app/build.gradle', 'utf8'));
  assert.match(versionName, /^\d+\.\d+\.\d+$/);
  assert.ok(versionCode > 0);
});
