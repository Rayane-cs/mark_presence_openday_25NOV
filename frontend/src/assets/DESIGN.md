# InfoBrains Open Day — UI Design System

Extracted from the 5 UI reference screens (`public-desktop`, `public-mobile`, `success-mobile`, `admin-login`, `admin-dashboard`). Tokens live in `frontend/src/styles/tokens.css`.

## 1. Color Palette (WCAG AA Checked)

| Token | Hex / Value | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#0b1026` | Deep midnight navy canvas for all views |
| `--bg-canvas-elevated` | `#111838` | Header / footer translucent backdrop |
| `--bg-dark-surface` | `#131b40` | Admin stat cards, chart panels, records card |
| `--bg-dark-glass` | `rgba(30, 38, 66, 0.88)` | Centered admin sign-in frosted card |
| `--bg-dark-input` | `#232c49` | Dark-theme password & filter inputs |
| `--bg-light-card` | `#f8f9fd` / `#ffffff` | Public registration & confirmation summary card |
| `--bg-light-input` | `#ffffff` | Inputs inside crisp white student card |
| `--text-on-dark` | `#f8fafc` | Primary headings & body text on midnight navy (16.4:1 contrast) |
| `--text-muted-dark` | `#cbd5e1` | Secondary labels & subtitles on dark surfaces (11.2:1 contrast) |
| `--text-on-light` | `#0f172a` | Labels, values, titles inside white card (17.5:1 contrast) |
| `--text-muted-light` | `#475569` | Hints, placeholders, metadata inside white card (7.2:1 contrast) |
| `--color-primary` | `#4f46e5` | Primary action fill & active pills (6.3:1 vs `#ffffff`) |
| `--color-primary-bright` | `#6062f4` | Indigo gradient peak on primary buttons & active states |
| `--color-accent` | `#22d3ee` | Cyan tech highlight, "Open Day" gradient, live indicator |
| `--color-accent-on-light` | `#0e7490` | High-contrast cyan variant when placed on white (`>= 5.3:1`) |
| `--color-violet` | `#a855f7` | Neural network / donut segment secondary accent |

### Semantic Status Badges

- **Sent / Success:** Dark surface pill `#064e3b` / text `#6ee7b7`; light alert `#ecfdf5` / text `#065f46`
- **Pending / Warning:** Dark surface pill `#451a03` / text `#fcd34d`; light alert `#fffbeb` / text `#92400e`
- **Failed / Error:** Dark surface pill `#450a0a` / text `#fca5a5`; light alert `#fef2f2` / text `#991b1b`
- **NEW live pill:** `#22d3ee` background with `#082f49` dark bold label (11.2:1 contrast)

## 2. Typography

- **Primary Sans:** `'Plus Jakarta Sans'`, system fallback (already permitted in CSP via `fonts.googleapis.com` / `fonts.gstatic.com`)
- **Monospace:** `'JetBrains Mono'` for registration numbers, stat counters, and timestamps
- **Display Scale:** Hero heading `clamp(2rem, 4vw, 3.25rem)` (`700–800`), Card heading `1.375rem` (`700`), Stat values `1.75rem` (`700`), Table headers `0.75rem` uppercase tracking `0.06em`

## 3. Radii, Spacing & Shadows

- **Radii:** `--radius-sm: 8px`, `--radius-md: 10px`, `--radius-lg: 16px`, `--radius-xl: 18px`, `--radius-pill: 999px`
- **Spacing Scale:** `4px` base (`--space-1` `0.25rem` through `--space-8` `2rem`)
- **Elevation:** Glow-bordered cards (`0 20px 50px rgba(3, 7, 18, 0.55), 0 0 0 1px rgba(99, 102, 241, 0.22)`) replacing flat drop shadows

## 4. Assets & Iconography

- `frontend/src/assets/infobrains-logo.svg` — Vector InfoBrains neural brain emblem (cyan → indigo → violet gradient, explicit width/height)
- `frontend/src/assets/hero-brain.webp` — Compressed transparent WebP hero illustration extracted from the desktop reference (`416x200`, lazy-loaded on non-critical placement)
- `frontend/src/assets/circuit-pattern.svg` — Lightweight decorative blueprint circuit background layer
- `frontend/src/components/Icons.jsx` — Minimal inline `1.75px` stroke UI icons (`24x24` viewBox, explicit dimensions, `aria-hidden="true"`, zero external dependencies)
