# UI Component Credits (Uiverse.io)

Adapted components from [Uiverse.io](https://uiverse.io) / [`uiverse-io/galaxy`](https://github.com/uiverse-io/galaxy) (MIT License), restyled into our light InfoBrains design tokens (`--color-primary`, `--bg-surface`, WCAG AA contrast, accessible focus rings, and `prefers-reduced-motion`):

| Local Component | Uiverse Component | Author | Adaptations Made |
| --- | --- | --- | --- |
| `TextField` / `SelectField` | [honest-goat-49](https://uiverse.io/Alien14k/honest-goat-49) | `Alien14k` | Kept crisp bordered input look; switched to static accessible `<label htmlFor>`, `--border-input` contrast, cobalt focus ring, and field error state. |
| `ChoiceGroup` | [rude-mouse-79](https://uiverse.io/Yaya12085/rude-mouse-79) | `Yaya12085` | Kept segmented pill selector style; replaced `display: none` radio inputs with visually-hidden inputs and `:focus-visible` ring so keyboard navigation works. |
| `SubmitButton` | [tiny-wasp-99](https://uiverse.io/Mhyar-nsi/tiny-wasp-99) | `Mhyar-nsi` | Kept rounded button with subtle outer ring on hover/focus; used solid WCAG AA primary cobalt (`#1d4ed8`) + white text and loading/disabled state. |
| `Loader` | [hungry-elephant-87](https://uiverse.io/AbanoubMagdy1/hungry-elephant-87) | `AbanoubMagdy1` | Kept dual-transparent-arc ring spinner; added compact size variants, theme token color, `role="status"`, and `prefers-reduced-motion` support. |
| `Card` | [afraid-octopus-75](https://uiverse.io/ahmed150up/afraid-octopus-75) | `ahmed150up` | Kept clean white rounded container and subtle header divider; applied `--border-subtle`, `--shadow-card`, and responsive padding. |
