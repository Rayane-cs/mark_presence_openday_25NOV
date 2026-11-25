# InfoBrains Open Day — UI Design System

Tokens live in `frontend/src/styles/tokens.css`.

## 1. Color Palette (WCAG AA Checked)

| Token | Hex / Value | Usage |
| --- | --- | --- |
| `--color-navy` / `--bg-page` | `#0b1230` | Navy structural canvas and dark shell |
| `--bg-dark-surface` | `#131b40` | Dark-mode admin cards, panels, and login container |
| `--bg-dark-input` | `#1b254b` | Dark-mode inputs inside the admin area only |
| `--bg-surface` | `#f8fafc` | Public attendance form and confirmation card surface |
| `--bg-input` | `#ffffff` | Crisp light inputs and floating dropdown menu panel |
| `--text-primary` | `#0f172a` | Primary headings, labels, and values on light surfaces (17.06:1 on `#f8fafc`) |
| `--text-muted` | `#475569` | Helpers, placeholders, and secondary copy on light surfaces (7.24:1 on `#f8fafc`) |
| `--text-on-dark` | `#f8fafc` | Primary copy on navy and dark admin surfaces (15.95:1 on `#131b40`) |
| `--text-muted-dark` | `#cbd5e1` | Secondary labels on dark admin surfaces (11.24:1 on `#131b40`) |
| `--color-primary` | `#5b5bf0` | Primary buttons and selected level chips (`#ffffff` text = 5.00:1) |
| `--color-primary-hover` | `#4b4be5` | Primary hover fill (`#ffffff` text = 6.11:1) |
| `--color-primary-text` | `#4338ca` | Active dropdown label/check on `#eef2ff` tint (7.07:1) |
| `--color-accent` | `#22d3ee` | High-contrast tech highlight and dark-mode focus ring (10.16:1 on `#0b1230`) |
| `--color-success` / `--color-success-text` | `#16a34a` / `#15803d` | Valid field checkmark (`5.02:1` on `#ffffff`) and confirmation alerts (`4.76:1` on `#ecfdf5`) |
| `--color-warning` / `--color-warning-text` | `#d97706` / `#92400e` | Delay/queue warnings (`>= 7:1` on `#fffbeb`) |
| `--color-error` / `--color-error-text` | `#dc2626` / `#b91c1c` | Field error border/text (`4.62:1` on `#f8fafc`) and alert text (`5.91:1` on `#fef2f2`) |

## 2. Typography

- **Single Font Family:** `'Plus Jakarta Sans'`, system fallback (permitted via CSP `fonts.googleapis.com` / `fonts.gstatic.com`), using `font-variant-numeric: tabular-nums` (`.ib-mono`) for registration codes and metrics.

## 3. Radii, Spacing & Controls

- **Spacing Scale:** `4px` base (`--space-1: 4px` through `--space-8: 32px`).
- **Radii:** `--radius-control: 12px` for inputs, select trigger, dropdown panel, level chips, and buttons; `--radius-card: 16px` for cards and modals.
- **Form Controls:** `48px` input/trigger/submit height, `1px` borders (`#8391a6`, 3.06:1 non-text contrast), `2px` primary focus ring, `44px` minimum chip and dropdown option targets, `150ms` dropdown transition (disabled under `prefers-reduced-motion`).
- **Dark Mode:** Applied strictly to the admin area (`.ib-card--dark`) using the same token system.

## 4. Assets & Iconography

- `frontend/src/assets/logo-icon.png` — Club emblem displayed in the header and admin sign-in.
- `frontend/src/assets/hero-brain.webp` — Compressed transparent WebP hero illustration (`416x200`, lazy-loaded).
- `frontend/src/components/Icons.jsx` — Inline `1.8px` stroke icons (`aria-hidden="true"`, zero external icon scripts).
