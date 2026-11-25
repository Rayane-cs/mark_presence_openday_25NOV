# InfoBrains Open Day — Brand Palette & Design System

Tokens live in `frontend/src/styles/tokens.css` (and shadcn/Tailwind mappings in `frontend/src/index.css`).

## 1. Logo Color Extraction (`logo-icon.png`)

Sampled directly from the attached InfoBrains emblem (`500x500` RGBA):
- **Primary (Logo Cobalt Blue):** `#24528A` (dominant stroke clusters `#284878`–`#245894`)
- **Secondary (Ocean Azure):** `#2E6FC0` (transition strokes)
- **Accent (Electric Brain Cyan):** `#08B0F8` (brain crest and left pulse strokes)
- **Darkest Logo Tone:** `#21344E` (extended into deep navy `--brand-navy-950: #0B1628`)
- **Lightest Logo Tone:** `#58F0FF` (bright cyan highlight) pairing cleanly with neutral surface `#F8FAFC` / `#FFFFFF`

## 2. Full Scale & WCAG AA Verification

### Primary Scale (`--brand-primary-50` .. `900`)
`50: #EEF5FC` · `100: #DAE9F8` · `200: #B8D4F1` · `300: #8AB7E7` · `400: #5491D8` · `500: #2E6FC0` · `600: #24528A` · `700: #1D416E` · `800: #183358` · `900: #132744`

### Accent Scale (`--brand-accent-50` .. `900`)
`50: #ECFBFF` · `100: #D4F5FF` · `200: #AEEBFF` · `300: #76DFFF` · `400: #35CAFA` · `500: #08B0F8` · `600: #0284C7` · `700: #0369A1` · `800: #075985` · `900: #0C4A6E`

### Navy & Neutral Surfaces
- Dark Canvas (`--brand-navy-950`): `#0B1628`
- Dark Admin Card (`--brand-navy-900`): `#12203A`
- Dark Admin Input (`--brand-navy-800`): `#1A2B4C`
- Light Page/Card Background (`--background`): `#F8FAFC` / `#FFFFFF`

### Semantic Colors (AA-Adjusted Text Shades)
- **Success:** `#16A34A` (`--color-success-text: #15803D` on light `#FFFFFF` = 5.02:1; `#6EE7B7` on dark `#12203A` = 10.65:1)
- **Warning:** `#D97706` (`--color-warning-text: #92400E` on `#FFFBEB` = 6.84:1; `#FCD34D` on dark `#12203A` = 11.26:1)
- **Error / Destructive:** `#DC2626` (`--color-error-text: #B91C1C` on `#FEF2F2` = 5.91:1; `#FCA5A5` on dark `#12203A` = 8.55:1)

### Verified Text / Background Pairs
| Foreground | Background | Ratio | Usage |
| --- | --- | --- | --- |
| `#FFFFFF` | `#24528A` | **7.93:1** | Primary buttons & selected Level chips |
| `#FFFFFF` | `#1D416E` | **10.33:1** | Primary hover / pressed state |
| `#0F172A` | `#F8FAFC` / `#FFFFFF` | **17.06:1 / 17.85:1** | Form headings, labels, input values |
| `#475569` | `#F8FAFC` / `#FFFFFF` | **7.24:1 / 7.58:1** | Helper text, subtitles, muted copy |
| `#1D416E` | `#EEF5FC` | **9.39:1** | Secondary/selected option highlight |
| `#35CAFA` | `#0B1628` | **9.47:1** | Accent highlights on dark canvas |
| `#0369A1` | `#FFFFFF` | **5.93:1** | Accessible accent text on light cards |
| `#F8FAFC` | `#12203A` | **15.52:1** | Dark admin card headings & table rows |
| `#CBD5E1` | `#12203A` | **10.94:1** | Dark admin subtitles & table headers |
| `#78869B` (border) | `#FFFFFF` | **3.70:1** | Non-text input border contrast |

## 3. Typography & Assets

- **Font:** Single font family `'Plus Jakarta Sans'` (CSP-permitted Google Fonts host), with tabular numerals (`tabular-nums`) for IDs, timestamps, and metrics.
- **Logo Assets:** `frontend/src/assets/logo-icon.webp` (`4.8 KB`, `192x192` WebP) rendered in header, success confirmation, and admin sign-in; `frontend/public/favicon.webp` (`1.5 KB`, `64x64` WebP) wired as favicon.
