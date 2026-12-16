# DESIGN.md — Beez

The approved design baseline for Beez. Roles treat this file as policy: the Designer composes inside it, the Frontend Engineer implements it, and a change to it is a product-owner decision, not a per-feature improvisation.

## Product voice in one line

Nocturnal editorial study desk: a focused, warm-lit desktop workspace for deliberate daily retrieval and durable understanding. It should feel crafted and alive, never like a gamified dashboard or a generic AI template.

## Theme model

- **Dark is the default.** The root tokens in `apps/web/src/styles/index.css` are the dark "midnight apiary" surface: deep forest-black paper, honey light, and moss counter-glow. No stored preference resolves to dark.
- **Light is an optional override.** `[data-theme="light"]` swaps the token block to a sunlit parchment palette. The choice lives in `localStorage` under `beez.theme` (`dark`, `light`, or `system`), and `system` resolves from `prefers-color-scheme` with dark as the fallback.
- **Atmosphere is part of the surface.** A fixed `.app-atmosphere` layer paints warm honey light from the upper right, cool sage light from the lower left, and a faint dot grid masked toward the top of the page. It is decorative, non-interactive, and subdued in the light theme.
- **Theme controls.** The sidebar footer and mobile top bar expose a one-tap `ThemeToggle` (sun in dark mode, moon in light mode). Settings exposes a three-way `ThemeChooser` segmented control labelled `Appearance`. Theme changes never reload the page and are persisted immediately.

## Typography

All font families are bundled locally via `@fontsource-variable` packages so Beez renders identically offline with zero remote font requests. Display type uses `Fraunces Variable` with optical-size and softness axis tuning; UI and body copy use `Instrument Sans Variable`; numerals, paths, and code use `JetBrains Mono Variable`.

| Role | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| Display | Fraunces (`@fontsource-variable/fraunces`, Iowan Old Style, Georgia, serif) | `clamp(30px, 2.2vw + 20px, 40px)` | 560 | 1.06 | -0.035em |
| Heading 1 | Fraunces (`@fontsource-variable/fraunces`, Iowan Old Style, Georgia, serif) | 25px / 1.5625rem | 560 | 1.16 | -0.025em |
| Heading 2 | Instrument Sans (`@fontsource-variable/instrument-sans`, system-ui, sans-serif) | 16px / 1rem | 650 | 1.35 | -0.015em |
| Body | Instrument Sans (`@fontsource-variable/instrument-sans`, system-ui, sans-serif) | 15px / 0.9375rem | 420 | 1.55 | 0 |
| Label / caption | Instrument Sans (`@fontsource-variable/instrument-sans`, system-ui, sans-serif) | 12px / 0.75rem | 540 | 1.4 | 0.012em |
| Eyebrow | JetBrains Mono (`@fontsource-variable/jetbrains-mono`, Menlo, monospace) | 11px / 0.6875rem | 560 | 1.3 | 0.16em, uppercase |
| Numeric / tabular | JetBrains Mono (`@fontsource-variable/jetbrains-mono`, Menlo, monospace) | 12.5px / 0.78125rem | 480 | 1.4 | 0 |

Rules: no font family or size outside this table. Display serif is for page titles, section heroes, quiz prompts, and large metric values; body UI stays in Instrument Sans. All counts, streak days, review numbers (`#24`), dates (`YYYY-MM-DD`), latencies (`ms`), and percentages use `font-variant-numeric: tabular-nums` (`.tabular` or `.type-mono`).

## Spacing and layout

- Spacing unit: `4px`; allowed steps: `4, 8, 12, 16, 20, 24, 32, 40, 48, 64`.
- Content max width: `1040px` inside the main pane (`740px` for focused reading, quiz, and settings spines); desktop sidebar width `264px`.
- Gutters: `16px` at `375px`, `32px` at `768px`, `40px` at `1280px` and above.
- Grid: single-column reading spine (`740px`) for `Today's session`, `Graded quiz`, `Lesson reader`, and `AI & app settings`; 2-column responsive grid (`minmax(0, 1fr)` with `16px` gap) for `Workspace hub`, `Lesson library & generator`, and `Progress dashboard` metric cards; split-pane (`260px` file tree + `minmax(0, 1fr)` editor) at desktop for `Workspace files & review tracker`, stacking vertically on mobile.
- Radii: `sm: 8px` (inputs, chips, buttons), `md: 14px` (cards, alert panels, editor shell), `lg: 20px` (dialogs, drawers, paper frame), `pill: 999px` (status pills, segmented controls, progress tracks).
- Elevation: layered light on dark. `--shadow-card` carries a soft ambient drop plus a subtle top-edge sheen; `--shadow-overlay` lifts dialogs, drawers, and toasts; `--shadow-glow` wraps the honey accent around hovered interactive cards. Feature cards use `.card-feature` with a honey/sage radial wash and a hairline light seam along the top edge.

## Colour

Dark theme is the baseline. Light theme is the alternate `[data-theme="light"]` token set. All values live as CSS custom properties in `apps/web/src/styles/index.css`; a raw hex outside that token block is a review finding.

| Token | Dark (default) | Light override | Used for |
|---|---|---|---|
| `--surface` | `#0B0F0E` | `#F7F2E8` | Page background |
| `--surface-raised` | `#121916` | `#FFFDF9` | Cards, quiz panels, dialogs, editors |
| `--surface-sheen` | `#1C2823` | `#FFFFFF` | Card gradient top-light, inset panels |
| `--surface-subtle` | `#0E1512` | `#EEE6D7` | Sidebar, recessed callouts, code pills |
| `--text` | `#F3EFE4` | `#1C1E1A` | Primary ink |
| `--text-muted` | `#A1ADA5` | `#5F675F` | Secondary copy, helpers, timestamps |
| `--border` | `#25322C` | `#DDD4C4` | Card hairlines, dividers |
| `--border-strong` | `#566B61` | `#8B8375` | Input borders, radio outlines |
| `--accent` | `#F0BE6A` | `#965A12` | Primary action fill, active nav indicator, focus ring, mastery fill |
| `--accent-hover` | `#FFD58B` | `#74450B` | Primary action hover |
| `--accent-soft` | `#2B2212` | `#F4E7CF` | Active nav background, selected chat bubble, subtle highlight |
| `--accent-contrast` | `#1B1407` | `#FFFFFF` | Text and icons on `--accent` |
| `--accent-2` | `#79C9B3` | `#2F7E6B` | Moss/sage secondary glow, mastery gradient end |
| `--success` | `#74D7A1` | `#1F6A42` | Nailed grade, retired items, connected status |
| `--success-soft` | `#10261C` | `#E4F3EA` | Success banner/badge fill |
| `--warning` | `#F1B46C` | `#915012` | Overdue reviews, AI offline warning, skip caution |
| `--warning-soft` | `#2C2011` | `#FBEFDD` | Warning banner/badge fill |
| `--danger` | `#FB978E` | `#A62F28` | Missed/Shaky grade, errors, permission denied |
| `--danger-soft` | `#2F1716` | `#FBE6E3` | Error alert panel fill |
| `--info` | `#8AC9EC` | `#1C5B7B` | Active stage, in-progress generation, informational status |
| `--info-soft` | `#10232E` | `#E3F0F7` | Informational badge/callout fill |
| `--paper` | `#F7F2E8` | `#F7F2E8` | Lesson/reference iframe paper stock |

Rules: every text/background pair meets WCAG AA (`4.5:1` body, `3:1` large text and UI boundaries). Colour is never the only signal; every status pairs with a Lucide icon and a word. Theme tokens must stay readable in both themes; do not hardcode dark-only or light-only colours in components.

## Status tones

| Status | Tone token | Icon (Lucide) | Weight |
|---|---|---|---|
| Settled / informational / retired | `--text-muted` or `--info` | `check-circle-2` or `info` | plain |
| In progress / active stage | `--info` | `loader-2` or `circle-dot` | outline |
| Needs user action / due / overdue / AI offline | `--warning` | `clock` or `alert-triangle` | strong |
| Failed / Missed or Shaky / permission denied | `--danger` | `x-circle` or `shield-alert` | strong |
| Succeeded / Nailed / connected | `--success` | `check-circle-2` | plain |

## Components

- Component library: Vercel UI SDK (`@ui-sdk/react`) components for behavior and accessibility, composed shadcn-style with `cn` and `class-variance-authority`, styled with Tailwind CSS v4 tokens (`@theme` mapped to CSS variables above). Dialogs, drawers and confirmations use `@ui-sdk/react/dialog` and `@ui-sdk/react/alert-dialog`; fields use `@ui-sdk/react/field`, `input`, `textarea` and `select`; the Files/Review switcher uses `@ui-sdk/react/tabs`; notifications use `@ui-sdk/react/toast`.
- Brand mark: bespoke inline `BrandMark` SVG (faceted hexagon + honey cell + ring), used in the sidebar lockup and featured empty states.
- Icon set: `lucide-react` at `1.75px` stroke width; sizes `16px` (inline/badges/buttons), `20px` (navigation/headers), `22px` (hero tiles).
- Every interactive element has `:hover`, `:focus-visible` (`2px solid var(--accent)` with `2px` offset), `:active`, `:disabled` (`opacity: 0.55; cursor: not-allowed`), and a loading state. Focus rings are never removed.
- Overlays (modal, confirmation dialog, Q&A drawer, popover): centered with `max-h-[calc(100dvh-32px)]` and internal scroll so actions stay reachable at `375x812`; visible title of 6 words or fewer in the header on the same line as the close control, header holds no description, and a `1px solid var(--border)` divider separates header from body. Side drawers anchor full height on the left or right edge. Expandable selects use `overscroll-contain`.
- Card recipes: `.card` for quiet panels; `.card-feature` for generator, quiz question, summary, settings hero, and empty states; `.card-interactive` for clickable cards with hover lift and honey glow; `.metric-card` with `data-tone` for dashboard metrics; `.stage-card` with rail, watermark, and `data-active` for Today's stages; `.option-row` / radio labels for quiz choices; `.icon-tile` with tone for icon badges.
- Tap targets: every overlay control keeps at least a `32px x 32px` hit area (including toast dismiss), never shrinking below the WCAG 2.2 AA `24px` minimum.

## Motion

Follows the Animation Decision Framework: never animate frequent keyboard-driven actions (navigation clicks, list row focus, quiz typing). Animate only occasional state transitions and overlays, staying under `250ms`, and always animate `transform`/`opacity`/colour rather than layout properties.

| Purpose | Duration | Easing | Property |
|---|---|---|---|
| State change (hover, button press, toggle, card lift) | `140–160ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform`, `background-color`, `border-color`, `box-shadow` |
| Entrance (dialog, drawer, toast) | `200ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform` (`scale`/`translate`) |
| Exit (dialog, drawer, toast) | `150ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform` |
| Route change | `280ms` enter only | `cubic-bezier(0.23, 1, 0.32, 1)` | `opacity`, `translateY(6px)` |
| Progress bar width | `300ms` | `cubic-bezier(0.23, 1, 0.32, 1)` | `width` (single quiz/progress indicator only) |

Rules: honour `prefers-reduced-motion: reduce` by removing translation, scale, lift, shimmer, and spin; keep only a subtle opacity fade. A spinner appears only after `400ms`; use skeletons for known layouts (workspace list, dashboard metrics, lesson library, file editor).

## Breakpoints

| Name | Width | Layout change |
|---|---|---|
| Base (mobile) | `375px` | Single-column layout; left sidebar collapses into a top bar with a slide-over navigation drawer; file tree stacks above editor via `Select`; Q&A drawer opens full-width sheet. |
| Tablet | `768px` | 2-column metric/lesson grids; persistent compact top bar; Q&A drawer opens as a `360px` right sheet. |
| Desktop | `1280px` | Persistent `264px` left sidebar (brand lockup, workspace switcher, 5 primary nav links, AI status pill + theme toggle) + fluid main pane (`max-width: 1040px`); split-pane file browser + editor; side-by-side Q&A drawer in Lesson reader. |

Mobile responsiveness is required for every surface so narrow desktop windows and `375x812` viewports remain clean and functional.

## Accessibility baseline

- WCAG AA target across every surface; complete keyboard path in logical reading order (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- Focus moves to the main `<h1 tabindex="-1">` on route change, into overlays on open, and returns to the triggering control on close.
- Every icon-only control (close drawer, theme toggle, refresh, print, copy path) has an explicit `aria-label`. Every form input has a visible `<label>`, never placeholder-only.
- Live regions (`aria-live="polite"` for grading feedback/save toasts, `aria-live="assertive"` for blocking errors) announce state changes automatically.
- Theme preference is exposed as buttons (`aria-pressed`) with accessible names; the current resolved theme is reflected on `<html data-theme>` and `color-scheme`.

## What this baseline refuses

- Generic purple/indigo SaaS gradients, glassmorphism, or dark-neon "AI sparkle" gimmicks.
- Flat undifferentiated white/beige "AI default" dashboards, identical card walls with no focal hierarchy, or stock template hero copy.
- Gamified mascots, confetti explosions, or decorative emojis in headings and navigation.
- Colour-only status dots without an icon and label.
- Hints, peek toggles, or uneven-length formatting clues inside `Graded quiz`.
- Custom date pickers, competing button variants (more than primary / secondary / subtle-danger / ghost / link), or multiple competing card shadows.
- Unbounded text colour or background hexes outside the token blocks.
