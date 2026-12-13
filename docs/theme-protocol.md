# Theme protocol (`via-theme/1`)

An open, declarative and verifiable format for official and third-party Vía themes, designed for human designers
and for AI agents alike.

**Status:** this page specifies the format and its validator. The apps do not load or let you pick themes yet; the
files in `themes/` are checked by the validator but not applied by any screen.

## 1. Rules

1. **No executable code.** A theme is a single `.via-theme.json` file. No JavaScript, no `url(...)`, no `@import`, no
   arbitrary CSS.
2. **WCAG AA contrast, checked automatically** in both `dark` and `light` modes:
   - `ink` on `canvas`, `surface` and `surfaceRaised`: **≥ 4.5:1**
   - `accentInk` on `accent`: **≥ 4.5:1**
   - `outgoingInk` on `outgoing`: **≥ 4.5:1**
   - `muted` on `surface` and `error` on `surface`: **≥ 3.0:1**
3. **Touch-friendly sizes:**
   - `metrics.controlHeight`: **44–56 px**.
   - `metrics.radiusControl`: **6–20 px**, `radiusCard`: **8–28 px**, `radiusDialog`: **12–32 px**.
4. **Security indicators stay visible.** No theme may hide, make transparent or change the visibility of encryption
   indicators, second-factor prompts, or approve/revoke buttons. Because a theme can only set the tokens and metrics
   above (no CSS), it has no way to target those elements; the screens that would apply themes must also keep them
   visible.
5. **Same tokens everywhere.** The 17 semantic color tokens are meant to map to `renderer/tokens.css` (desktop and
   web) and `ViaTokens.java` (Android); the Android file does not match them one to one yet.

## 2. File structure

```json
{
  "specVersion": "via-theme/1",
  "id": "my-theme",
  "name": "My Theme",
  "author": "Your name or agent",
  "description": "A short description of the style.",
  "layout": "classic",
  "density": "normal",
  "metrics": {
    "radiusControl": 12,
    "radiusCard": 16,
    "radiusDialog": 24,
    "controlHeight": 48
  },
  "modes": {
    "dark": {
      "canvas": "#101413",
      "surface": "#191f1c",
      "surfaceRaised": "#232b26",
      "sidebar": "#0d110f",
      "ink": "#f2f6f0",
      "muted": "#b4c1b8",
      "line": "#3b4940",
      "accent": "#d5ff5f",
      "accentHover": "#e3ff95",
      "accentLight": "#303d21",
      "accentInk": "#141e0b",
      "outgoing": "#193c52",
      "outgoingLine": "#3b647c",
      "outgoingInk": "#f1f8ff",
      "success": "#bce9b1",
      "warning": "#ffd19a",
      "error": "#ffc2b4"
    },
    "light": {
      "canvas": "#f4f6f4",
      "surface": "#ffffff",
      "surfaceRaised": "#eef2ee",
      "sidebar": "#eaefea",
      "ink": "#141a15",
      "muted": "#56645b",
      "line": "#d5ded7",
      "accent": "#2d7a00",
      "accentHover": "#236100",
      "accentLight": "#e3f3d6",
      "accentInk": "#ffffff",
      "outgoing": "#ddf2e3",
      "outgoingLine": "#a4d4b2",
      "outgoingInk": "#102216",
      "success": "#1b7a3d",
      "warning": "#9a5b00",
      "error": "#b42318"
    }
  }
}
```

### Allowed values

- `layout`: `"classic"` (sidebar with labels) or `"dock"` (compact side or bottom capsule).
- `density`: `"normal"` or `"compact"`.
- Every color is an exact `#RRGGBB` hex value (six digits, no alpha, no CSS functions).

## 3. Validation

```bash
npm run theme:validate themes/via-classic.via-theme.json themes/via-carbon-v2.via-theme.json themes/via-nordic.via-theme.json
```

The validator ([`core/theme-validator.js`](../core/theme-validator.js)) exits with `0` when the theme meets every rule,
`1` with the exact list of violations (contrast, unknown keys, size ranges or invalid formats), or `2` when no file is
given. The official themes
live in [`themes/`](../themes/).

## 4. Instructions for an AI agent

To have an external AI agent create a theme for Vía, give it this:

> Create a file `<id>.via-theme.json` that follows `docs/theme-protocol.md` exactly (`specVersion: "via-theme/1"`).
> Include both modes (`dark` and `light`), use only `#RRGGBB` colors, meet WCAG AA contrast (`>= 4.5:1` for text,
> accent and outgoing bubble, `>= 3.0:1` for muted and error), keep `controlHeight >= 44`, and make sure
> `npm run theme:validate <file>` exits with `0` before you hand it over.
