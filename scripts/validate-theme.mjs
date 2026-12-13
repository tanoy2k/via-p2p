#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { validateViaTheme, compileThemeCss } from '../core/theme-validator.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Uso: node scripts/validate-theme.mjs <archivo.via-theme.json> [...]');
  process.exit(2);
}

let failed = 0;
for (const file of files) {
  const abs = path.resolve(file);
  try {
    const raw = JSON.parse(await fs.readFile(abs, 'utf8'));
    const res = validateViaTheme(raw);
    if (res.valid) {
      compileThemeCss(raw);
      console.log(`✔ ${file} (${raw.id} · "${raw.name}") — VÁLIDO (WCAG AA + CSP + Ergonomía)`);
    } else {
      failed++;
      console.error(`✖ ${file} — INVÁLIDO:`);
      for (const err of res.errors) console.error(`  - ${err}`);
    }
  } catch (err) {
    failed++;
    console.error(`✖ ${file} — Error leyendo/parseando JSON: ${err.message}`);
  }
}

process.exit(failed ? 1 : 0);
