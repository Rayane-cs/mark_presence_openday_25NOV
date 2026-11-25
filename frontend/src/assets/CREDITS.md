# UI Component & Icon Credits

Components in `frontend/src/components/ui/` were installed from the official [`shadcn/ui`](https://ui.shadcn.com) registry (`new-york` style, MIT License) using `shadcn@latest` and adapted to the InfoBrains logo brand tokens (`--brand-primary-50..900`, `--brand-accent-50..900`, `--brand-navy-950..700`), WCAG AA contrast ratios, 44px+ touch targets, and `prefers-reduced-motion`. *(Note: 21st.dev MCP was not connected in this environment, so official `shadcn/ui` catalog primitives were used instead.)*

| Local Component | Source / Primitive | Package / Origin | Adaptations Made |
| --- | --- | --- | --- |
| `ui/button.jsx` + `SubmitButton` | `shadcn/ui` Button (`Slot`) | `ui.shadcn.com` / `radix-ui` | Adapted height (`48px`), `12px` radius, subtle hover/active press feedback, loading spinner, and reduced-motion support. |
| `ui/card.jsx` + `Card` | `shadcn/ui` Card | `ui.shadcn.com` | Mapped surface tokens (`#FFFFFF`/`#F8FAFC` light student card vs `#12203A` dark admin mode) and `16px` card radius. |
| `ui/input.jsx` + `TextField` | `shadcn/ui` Input | `ui.shadcn.com` | Configured `48px` height, `12px` radius, `1px` WCAG AA non-text border (`#78869B`), `2px` primary ring, valid check icon, and error alert+icon. |
| `ui/label.jsx` | `shadcn/ui` Label (`LabelPrimitive`) | `ui.shadcn.com` / `radix-ui` | Linked cleanly to inputs, Radix Select trigger, and field groups. |
| `ui/select.jsx` + `SelectField` | `shadcn/ui` Select (`SelectPrimitive`) | `ui.shadcn.com` / `radix-ui` | `48px` trigger, rotating chevron (`150ms`), `8px`-offset floating popover, `44px` option items, full keyboard nav, and automatic native `<select>` fallback on mobile overflow. |
| `ui/toggle.jsx` / `ui/toggle-group.jsx` + `ChoiceGroup` | `shadcn/ui` Toggle & ToggleGroup | `ui.shadcn.com` / `radix-ui` | Combined `toggleVariants` pill visuals (`44px` touch target, `12px` radius, cobalt selected fill + check icon) over accessible native `<input type="radio">` elements. |
| `ui/alert.jsx` + `Alert` | `shadcn/ui` Alert | `ui.shadcn.com` | Added WCAG AA light and dark semantic variants (`info`, `success`, `warning`, `error`). |
| `ui/badge.jsx` | `shadcn/ui` Badge | `ui.shadcn.com` / `radix-ui` | Adapted status variants (`info`, `success`, `warning`, `error`, `accent`) for email status pills, stat rates, and live NEW rows. |
| `ui/table.jsx` | `shadcn/ui` Table | `ui.shadcn.com` | Styled for dark admin table with responsive `<=640px` stacked mobile cards. |
| `ui/dialog.jsx` + `AttendanceDetailModal` | `shadcn/ui` Dialog (`DialogPrimitive`) | `ui.shadcn.com` / `radix-ui` | Adapted focus-trapped modal (`16px` card radius) to `.ib-admin-dark` tokens with accessible close controls. |
| `ui/chart.jsx` + `AdminCharts` | Brand Chart Wrapper | Local SVG + `shadcn/ui` Card | Lightweight accessible SVG donut and vertical bar charts wrapped in branded dark cards without adding heavy charting or animation libraries. |
| Inline Icons | `lucide-react` & `Icons.jsx` | MIT License | Tree-shaken inline SVG stroke icons with zero external image/script requests (CSP-safe). |
