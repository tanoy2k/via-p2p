import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function stripJsoncComments(src) {
  return src.replace(/^\s*\/\/.*$/gm, '');
}

test('wrangler.jsonc defines isolated prod and staging relay environments with 30-day TTL on staging only', () => {
  const cfg = JSON.parse(stripJsoncComments(read('infra/relay/wrangler.jsonc')));
  assert.equal(cfg.name, 'via-relay');
  assert.equal(cfg.vars?.VIA_ACCOUNT_TTL_DAYS, undefined, 'production accounts must never auto-expire');

  const staging = cfg.env?.staging;
  assert.ok(staging, 'env.staging must exist in infra/relay/wrangler.jsonc');
  assert.equal(staging.name, 'via-relay-staging');
  assert.equal(staging.vars?.VIA_ACCOUNT_TTL_DAYS, '30');
  const prodBindings = (cfg.durable_objects?.bindings || []).map((b) => `${b.name}:${b.class_name}`).sort();
  const stagingBindings = (staging.durable_objects?.bindings || []).map((b) => `${b.name}:${b.class_name}`).sort();
  assert.deepEqual(stagingBindings, prodBindings);
});

test('package scripts keep prod and staging deploys explicit and separated', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['relay:deploy:prod'], 'npm --prefix infra/relay run deploy');
  assert.equal(pkg.scripts['relay:deploy:staging'], 'npm --prefix infra/relay run deploy:staging');
  assert.match(pkg.scripts['pages:deploy'], /--project-name via-p2p\b/);
  assert.match(pkg.scripts['pages:deploy:staging'], /VIA_PAGES_ENV=staging/);
  assert.match(pkg.scripts['pages:deploy:staging'], /--project-name via-p2p-staging\b/);

  const relayPkg = JSON.parse(read('infra/relay/package.json'));
  assert.match(relayPkg.scripts.deploy, /--env=""/);
  assert.match(relayPkg.scripts['deploy:staging'], /--env staging/);
});

test('build-pages.mjs accepts staging Pages origins in CORS and refuses staging builds without a staging token', () => {
  const src = read('scripts/build-pages.mjs');
  const m = /const ALLOWED_ORIGIN_RE = \/(.*)\/i;/.exec(src);
  assert.ok(m, 'ALLOWED_ORIGIN_RE must exist in scripts/build-pages.mjs');
  const re = new RegExp(m[1].replace(/\\\\/g, '\\'), 'i');
  assert.ok(re.test('https://via-p2p.pages.dev'));
  assert.ok(re.test('https://abc123.via-p2p.pages.dev'));
  assert.ok(re.test('https://via-p2p-staging.pages.dev'));
  assert.ok(re.test('https://abc123.via-p2p-staging.pages.dev'));
  assert.ok(!re.test('https://via-p2p-staging.pages.dev.evil.example'));

  const res = spawnSync(process.execPath, [path.join(root, 'scripts/build-pages.mjs')], {
    cwd: root,
    env: { ...process.env, VIA_PAGES_ENV: 'staging', VIA_PAGES_RELAY_TOKEN: '' },
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0, 'staging Pages build must fail closed when VIA_PAGES_RELAY_TOKEN is unset');
});

test('Android labels all test-network notifications and rejects cross-network invite links', () => {
  const viaService = read('android/app/src/main/java/app/via/android/ViaService.java');
  assert.match(viaService, /setContentTitle\(Network\.label\(title\)\)/);
  assert.match(viaService, /String notifTitle = Network\.label\(titleText\);/);
  assert.match(viaService, /setContentTitle\(Network\.label\("Archivo recibido · Listo para abrir"\)\)/);

  const updates = read('android/app/src/main/java/app/via/android/Updates.java');
  assert.match(updates, /setContentTitle\(Network\.label\("Vía " \+ m\.getString\("versionName"\) \+ " disponible"\)\)/);

  const activity = read('android/app/src/main/java/app/via/android/WebAppActivity.java');
  assert.match(activity, /String linkNet = InviteLink\.networkOf\(raw\);/);
  assert.match(activity, /!linkNet\.isEmpty\(\) && !linkNet\.equals\(Network\.NAME\)/);
});
