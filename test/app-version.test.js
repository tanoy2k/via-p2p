import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { androidVersion } from '../scripts/release-android.mjs';

const read = file => fs.readFileSync(file, 'utf8');
const packageVersion = () => JSON.parse(read('package.json')).version;

// One version per release: the release workflow refuses a tag that differs from package.json, and
// scripts/release-android.mjs refuses a tag that differs from build.gradle's versionName.
test('package.json, the lockfile, the Android app, the web app and the settings screen carry the same version', () => {
  const version = packageVersion();
  assert.match(version, /^\d+\.\d+\.\d+$/);

  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);

  assert.equal(androidVersion(read('android/app/build.gradle')).versionName, version);

  const screen = /const VIA_APP_VERSION = '([^']+)';/.exec(read('renderer/v2/v2.js'))?.[1];
  assert.equal(screen, version);

  for (const file of ['renderer/v2/modules/browser-core.js', 'scripts/build-pages.mjs']) {
    const versions = [...read(file).matchAll(/appVersion: '([^']+)'/g)].map(m => m[1]);
    assert.ok(versions.length > 0, `${file} names no appVersion`);
    for (const v of versions) assert.equal(v, version, `${file} says appVersion ${v}`);
  }
});

test('the changelog has a section for the version, which the release notes are taken from', () => {
  const version = packageVersion();
  const heading = new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm');
  assert.match(read('CHANGELOG.md'), heading);
});

// The 1.x preview builds reached versionCode 202; Android and the updater only accept a higher code.
test('the Android versionCode stays above every build already shipped', () => {
  assert.ok(androidVersion(read('android/app/build.gradle')).versionCode > 202);
});

// Until 1.0.0, the first stable release, the apps call the version Beta.
test('a 0.x version is labelled Beta on the settings screen', () => {
  const version = packageVersion();
  if (!version.startsWith('0.')) return;
  assert.match(read('renderer/v2/v2.js'), /const VIA_APP_CHANNEL = 'Beta';/);
  assert.match(read('renderer/v2/index.html'), /class="v2-beta-tag"[^>]*>Beta</);
});
