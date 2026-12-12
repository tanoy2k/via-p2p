import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { androidVersion } from '../scripts/release-android.mjs';

// One version per release: the release workflow refuses a tag that differs from package.json, and
// scripts/release-android.mjs refuses a tag that differs from build.gradle's versionName.
test('package.json, the lockfile, the Android app and the settings screen carry the same version', () => {
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.match(version, /^\d+\.\d+\.\d+$/);

  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);

  assert.equal(androidVersion(fs.readFileSync('android/app/build.gradle', 'utf8')).versionName, version);

  const screen = /const VIA_APP_VERSION = '([^']+)';/.exec(fs.readFileSync('renderer/v2/v2.js', 'utf8'))?.[1];
  assert.equal(screen, version);
});
