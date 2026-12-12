// Via Theme Protocol v1 — Declarative, CSP-safe, WCAG-verified theme validator & compiler.
// Shared contract for built-in themes, 3rd-party creators, and AI agents.

export const THEME_SPEC_VERSION = 'via-theme/1';

export const REQUIRED_COLOR_KEYS = Object.freeze([
  'canvas',
  'surface',
  'surfaceRaised',
  'sidebar',
  'ink',
  'muted',
  'line',
  'accent',
  'accentHover',
  'accentLight',
  'accentInk',
  'outgoing',
  'outgoingLine',
  'outgoingInk',
  'success',
  'warning',
  'error',
]);

const COLOR_TO_CSS_VAR = Object.freeze({
  canvas: '--canvas',
  surface: '--surface',
  surfaceRaised: '--surface-raised',
  sidebar: '--sidebar',
  ink: '--ink',
  muted: '--muted',
  line: '--line',
  accent: '--accent',
  accentHover: '--accent-hover',
  accentLight: '--accent-light',
  accentInk: '--accent-ink',
  outgoing: '--outgoing',
  outgoingLine: '--outgoing-line',
  outgoingInk: '--outgoing-ink',
  success: '--success',
  warning: '--warning',
  error: '--error',
});

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channelLum(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channelLum(r) + 0.7152 * channelLum(g) + 0.0722 * channelLum(b);
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const CONTRAST_RULES = Object.freeze([
  ['ink', 'canvas', 4.5, 'Texto principal sobre fondo (WCAG AA ≥ 4.5:1)'],
  ['ink', 'surface', 4.5, 'Texto principal sobre tarjeta (WCAG AA ≥ 4.5:1)'],
  ['ink', 'surfaceRaised', 4.5, 'Texto principal sobre superficie elevada (WCAG AA ≥ 4.5:1)'],
  ['muted', 'surface', 3.0, 'Texto secundario sobre tarjeta (WCAG AA UI ≥ 3.0:1)'],
  ['accentInk', 'accent', 4.5, 'Texto sobre botón de acento (WCAG AA ≥ 4.5:1)'],
  ['outgoingInk', 'outgoing', 4.5, 'Texto de burbuja saliente (WCAG AA ≥ 4.5:1)'],
  ['error', 'surface', 3.0, 'Indicador de error/peligro sobre tarjeta (≥ 3.0:1)'],
]);

export function validateViaTheme(theme) {
  const errors = [];
  const warnings = [];
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    return { valid: false, errors: ['El theme debe ser un objeto JSON.'], warnings };
  }

  const allowedTopKeys = new Set(['specVersion', 'id', 'name', 'author', 'description', 'layout', 'density', 'metrics', 'modes']);
  for (const k of Object.keys(theme)) {
    if (!allowedTopKeys.has(k)) errors.push(`Propiedad raíz desconocida o no permitida: "${k}".`);
  }

  if (theme.specVersion !== THEME_SPEC_VERSION) {
    errors.push(`specVersion debe ser "${THEME_SPEC_VERSION}".`);
  }
  if (typeof theme.id !== 'string' || !ID_RE.test(theme.id)) {
    errors.push('id debe ser slug minúscula (a-z, 0-9, guiones, 2–48 chars).');
  }
  if (typeof theme.name !== 'string' || theme.name.trim().length < 2 || theme.name.trim().length > 48) {
    errors.push('name debe tener entre 2 y 48 caracteres.');
  }
  if (theme.layout !== undefined && !['classic', 'dock'].includes(theme.layout)) {
    errors.push('layout solo admite "classic" o "dock".');
  }
  if (theme.density !== undefined && !['compact', 'normal'].includes(theme.density)) {
    errors.push('density solo admite "compact" o "normal".');
  }

  // Ergonomic metrics invariants
  const metrics = theme.metrics || {};
  if (typeof metrics !== 'object' || Array.isArray(metrics)) {
    errors.push('metrics debe ser un objeto.');
  } else {
    const allowedMetrics = new Set(['radiusControl', 'radiusCard', 'radiusDialog', 'controlHeight']);
    for (const k of Object.keys(metrics)) {
      if (!allowedMetrics.has(k)) errors.push(`Métrica desconocida o no permitida: "${k}".`);
    }
    const checkRange = (key, min, max) => {
      if (metrics[key] === undefined) return;
      const v = Number(metrics[key]);
      if (!Number.isFinite(v) || v < min || v > max) {
        errors.push(`metrics.${key} debe estar entre ${min} y ${max} px (ergonomía y accesibilidad táctil).`);
      }
    };
    checkRange('radiusControl', 6, 20);
    checkRange('radiusCard', 8, 28);
    checkRange('radiusDialog', 12, 32);
    checkRange('controlHeight', 44, 56);
  }

  // Modes: dark & light mandatory
  if (!theme.modes || typeof theme.modes !== 'object') {
    errors.push('modes debe definir "dark" y "light".');
  } else {
    for (const modeName of ['dark', 'light']) {
      const palette = theme.modes[modeName];
      if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
        errors.push(`Falta el modo obligatorio modes.${modeName}.`);
        continue;
      }
      const allowedColors = new Set(REQUIRED_COLOR_KEYS);
      for (const k of Object.keys(palette)) {
        if (!allowedColors.has(k)) {
          errors.push(`Token de color desconocido o no permitido en modes.${modeName}: "${k}".`);
        }
      }
      let allHexValid = true;
      for (const k of REQUIRED_COLOR_KEYS) {
        const val = palette[k];
        if (typeof val !== 'string' || !HEX_RE.test(val)) {
          errors.push(`modes.${modeName}.${k} debe ser un color hex estricto #RRGGBB (sin CSS arbitrario).`);
          allHexValid = false;
        }
      }
      if (allHexValid) {
        for (const [fg, bg, minRatio, desc] of CONTRAST_RULES) {
          const ratio = contrastRatio(palette[fg], palette[bg]);
          if (ratio < minRatio) {
            errors.push(`Contraste insuficiente en modes.${modeName} (${fg} sobre ${bg}): ${ratio.toFixed(2)}:1 < ${minRatio}:1 — ${desc}.`);
          }
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function compileThemeCss(theme) {
  const check = validateViaTheme(theme);
  if (!check.valid) {
    throw new Error(`Theme inválido: ${check.errors.join(' ')}`);
  }
  const m = theme.metrics || {};
  const metricLines = [
    m.radiusControl !== undefined ? `--radius-control:${Math.round(m.radiusControl)}px;` : '',
    m.radiusCard !== undefined ? `--radius-card:${Math.round(m.radiusCard)}px;` : '',
    m.radiusDialog !== undefined ? `--radius-dialog:${Math.round(m.radiusDialog)}px;` : '',
    m.controlHeight !== undefined ? `--control-height:${Math.round(m.controlHeight)}px;` : '',
  ].filter(Boolean).join(' ');

  const renderPalette = (palette) =>
    REQUIRED_COLOR_KEYS.map(k => `${COLOR_TO_CSS_VAR[k]}:${palette[k]};`).join(' ')
    + ` --text:${palette.ink};`;

  return [
    `:root[data-via-theme="${theme.id}"] {`,
    `  ${renderPalette(theme.modes.dark)}`,
    metricLines ? `  ${metricLines}` : '',
    `}`,
    `:root[data-via-theme="${theme.id}"][data-theme="light"] {`,
    `  ${renderPalette(theme.modes.light)}`,
    `}`,
  ].filter(Boolean).join('\n');
}
