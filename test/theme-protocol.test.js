import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { validateViaTheme, compileThemeCss, contrastRatio } from '../core/theme-validator.js';

const THEMES_DIR = path.resolve('themes');

test('All official built-in themes pass Via Theme Spec v1 validation (WCAG AA + CSP + ergonomics)', async () => {
  const files = ['via-classic.via-theme.json', 'via-carbon-v2.via-theme.json', 'via-nordic.via-theme.json'];
  for (const file of files) {
    const raw = JSON.parse(await fs.readFile(path.join(THEMES_DIR, file), 'utf8'));
    const result = validateViaTheme(raw);
    assert.equal(result.valid, true, `${file} should be valid, errors: ${JSON.stringify(result.errors)}`);
    const css = compileThemeCss(raw);
    assert.ok(css.includes('--canvas:'), `${file} compiled CSS must include --canvas`);
    assert.ok(css.includes('[data-theme="light"]'), `${file} compiled CSS must include light mode`);
    assert.ok(!/url\s*\(|@import|javascript:|<script/i.test(css), `${file} compiled CSS must be CSP-safe`);
  }
});

test('Via Theme Validator rejects WCAG AA contrast violations', async () => {
  const classic = JSON.parse(await fs.readFile(path.join(THEMES_DIR, 'via-classic.via-theme.json'), 'utf8'));
  const bad = structuredClone(classic);
  bad.id = 'bad-contrast';
  bad.modes.dark.ink = '#202623'; // almost same as dark surface #191f1c
  const res = validateViaTheme(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some(e => /contraste|WCAG/i.test(e)), `Expected WCAG error, got: ${JSON.stringify(res.errors)}`);
  assert.ok(contrastRatio('#f2f6f0', '#101413') >= 14);
});

test('Via Theme Validator rejects CSS injection, unknown keys & unsafe touch targets', async () => {
  const classic = JSON.parse(await fs.readFile(path.join(THEMES_DIR, 'via-classic.via-theme.json'), 'utf8'));

  // 1. CSS injection attempt in a color value
  const injected = structuredClone(classic);
  injected.modes.dark.canvas = '#101413; } .security-badge { display: none !important; } /*';
  const rInj = validateViaTheme(injected);
  assert.equal(rInj.valid, false);
  assert.ok(rInj.errors.some(e => /hex|color/i.test(e)));

  // 2. Touch target below 44px
  const tiny = structuredClone(classic);
  tiny.metrics.controlHeight = 28;
  const rTiny = validateViaTheme(tiny);
  assert.equal(rTiny.valid, false);
  assert.ok(rTiny.errors.some(e => /controlHeight|44/i.test(e)));

  // 3. Unknown / smuggled CSS key
  const unknown = structuredClone(classic);
  unknown.modes.dark.customDisplay = 'none';
  const rUnk = validateViaTheme(unknown);
  assert.equal(rUnk.valid, false);
  assert.ok(rUnk.errors.some(e => /desconocid|no permitido/i.test(e)));
});
