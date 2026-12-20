import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const v2 = fs.readFileSync(new URL('../renderer/v2/v2.js', import.meta.url), 'utf8');

test('group hooks are a Labs feature: hidden unless Labs is on in Ajustes', () => {
  assert.match(v2, /labs: false,/, 'Labs is off by default');
  assert.match(v2, /\.\.\.\(appState\.labs === true \? \[row\(ICONS\.bolt \|\| ICONS\.shield, 'Reacciones y hooks programables'/, 'the group menu row needs Labs');
  assert.match(v2, /kind === 'group-hooks' && peer && appState\.labs === true/, 'the hooks view opens only with Labs');
  assert.match(v2, /const enabledHooks = appState\.labs === true \?/, 'no hook buttons in the chat header without Labs');
  assert.match(v2, /tog\(appState\.labs === true, 'toggle-labs'\)/, 'Ajustes has the Labs switch');
  assert.match(v2, /appState\.labs = localStorage\.getItem\('via_v2_labs'\) === '1';/, 'the choice is remembered on this device');
});
