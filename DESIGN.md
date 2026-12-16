# DESIGN.md — Beez

The approved design baseline for Beez. Roles treat this file as policy: the Designer composes inside it, the Frontend Engineer implements it, and a change to it is a product-owner decision, not a per-feature improvisation.

## Product voice in one line

Warm, quiet, editorial study desk: a focused desktop tool for deliberate daily retrieval and durable understanding, never a gamified dashboard or brochure.

## Typography

All font families are bundled locally via `@fontsource` packages so Beez renders identically offline with zero remote font requests.

| Role | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| Display | Newsreader (`@fontsource-variable/newsreader`, Georgia, serif) | 28px / 1.75rem | 600 | 1.2 | -0.02em |
| Heading 1 | Newsreader (`@fontsource-variable/newsreader`, Georgia, serif) | 22px / 1.375rem | 600 | 1.25 | -0.015em |
| Heading 2 | Inter (`@fontsource-variable/inter`, system-ui, sans-serif) | 16px / 1rem | 600 | 1.35 | -0.01em |
| Body | Inter (`@fontsource-variable/inter`, system-ui, sans-serif) | 14px / 0.875rem | 400 | 1.55 | 0em |
| Label / caption | Inter (`@fontsource-variable/inter`, system-ui, sans-serif) | 12px / 0.75rem | 500 | 1.4 | 0.01em |
| Numeric / tabular | JetBrains Mono (`@fontsource-variable/jetbrains-mono`, Menlo, monospace) | 13px / 0.8125rem | 500 | 1.4 | 0em |

Rules: no font family or size outside this table. All counts, streak days, review numbers (`#24`), dates (`YYYY-MM-DD`), latencies (`ms`), and percentages use `font-variant-numeric: tabular-nums`.

## Spacing and layout

- Spacing unit: `4px`; allowed steps: `4, 8, 12, 16, 24, 32, 48, 64`.
- Content max width: `960px` inside the main pane (`740px` for focused reading and quiz cards); desktop sidebar width `240px`.
- Gutters: `16px` at `375px`, `24px` at `768px`, `32px` at `1280px`.
- Grid: single-column reading spine (`740px`) for `Today's session`, `Graded quiz`, and `Lesson reader`; 2-column responsive grid (`minmax(0, 1fr)` with `16px` gap) for `Workspace hub`, `Lesson library & generator`, and `Progress dashboard` metric cards; split-pane (`260px` file tree + `minmax(0, 1fr)` editor) at desktop for `Workspace files & review tracker`, stacking vertically on mobile.
- Radii: `sm: 6px` (inputs, badges, buttons), `md: 10px` (cards, alert panels), `lg: 14px` (dialogs, drawers).
- Elevation: flat hairlines by default (`1px solid var(--border)`). Two shadows only:
  - `--shadow-card`: `0 1px 2px rgba(28, 26, 23, 0.06)` (raised interactive cards)
  - `--shadow-overlay`: `0 12px 32px rgba(28, 26, 23, 0.14)` (dialogs, drawers, toasts)

## Colour

Light theme is the v1 baseline (matching the Tufte-inspired archival paper aesthetic of `/teach` lessons). Dark theme tokens are reserved as `TBD — product owner (v2)`.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--surface` | `#FAF8F3` | `TBD — v2` | Page background (warm archival paper) |
| `--surface-raised` | `#FFFFFF` | `TBD — v2` | Cards, quiz panels, dialogs, editors |
| `--surface-subtle` | `#F2EDE2` | `TBD — v2` | App sidebar, recessed callouts, code pills |
| `--text` | `#1C1A17` | `TBD — v2` | Primary ink (16.5:1 on `--surface`) |
| `--text-muted` | `#59544B` | `TBD — v2` | Secondary copy, helpers, timestamps (7.2:1 on `--surface`) |
| `--border` | `#DFD9CC` | `TBD — v2` | Card hairlines, dividers |
| `--border-strong` | `#8C8475` | `TBD — v2` | Input borders, checkbox/radio outlines (3.4:1 on `--surface-raised`) |
| `--accent` | `#8C5A14` | `TBD — v2` | Primary action fill, active nav indicator, focus ring (5.6:1 vs white) |
| `--accent-hover` | `#70460E` | `TBD — v2` | Primary action hover |
| `--accent-soft` | `#F6ECD8` | `TBD — v2` | Active nav background, subtle highlight |
| `--accent-contrast` | `#FFFFFF` | `TBD — v2` | Text and icons on `--accent` |
| `--success` | `#235D33` | `TBD — v2` | Nailed grade, retired items, connected status (7.9:1 vs white) |
| `--success-soft` | `#E7F3EA` | `TBD — v2` | Success banner/badge fill |
| `--warning` | `#8F4B08` | `TBD — v2` | Overdue reviews, AI offline warning, skip caution (6.2:1 vs white) |
| `--warning-soft` | `#FDF1E1` | `TBD — v2` | Warning banner/badge fill |
| `--danger` | `#9E2A25` | `TBD — v2` | Missed/Shaky grade, errors, permission denied (6.8:1 vs white) |
| `--danger-soft` | `#FCEAE9` | `TBD — v2` | Error alert panel fill |
| `--info` | `#1F5673` | `TBD — v2` | Active stage, in-progress generation, informational status (7.8:1 vs white) |
| `--info-soft` | `#E7F1F6` | `TBD — v2` | Informational badge/callout fill |

Rules: a raw hex outside this table is a review finding. All text/background pairs meet WCAG AA (4.5:1 body, 3:1 large text and UI boundaries). Colour is never the only signal; every status pairs with a Lucide icon and a word.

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
- Icon set: `lucide-react` at `1.75px` stroke width; sizes `16px` (inline/badges/buttons) and `20px` (navigation/headers).
- Every interactive element has `:hover`, `:focus-visible` (`2px solid var(--accent)` with `2px` offset), `:active`, `:disabled` (`opacity: 0.55; cursor: not-allowed`), and a loading state. Focus rings are never removed.
- Overlays (modal, confirmation dialog, Q&A drawer, popover): visible title of 6 words or fewer in the header on the same line as the close control, header holds no description, and a `1px solid var(--border)` divider separates header from body.

## Motion

Follows the Animation Decision Framework: never animate frequent keyboard-initiated actions (navigation clicks, list row focus, quiz typing). Animate only occasional state transitions and overlays, staying under `250ms`.

| Purpose | Duration | Easing | Property |
|---|---|---|---|
| State change (hover, button press, toggle) | `120ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform`, `background-color` |
| Entrance (dialog, Q&A drawer, toast) | `200ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform` |
| Exit (dialog, Q&A drawer, toast) | `150ms` | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `opacity`, `transform` |
| Route change | `0ms` (instant) | none | none |

Rules: animate `transform` and `opacity` for motion (never layout properties like `height` or `width`). Honour `prefers-reduced-motion: reduce` by removing translation and keeping a subtle opacity fade. A spinner appears only after `400ms`; use skeletons for known layouts (workspace list, dashboard metrics, lesson library).

## Breakpoints

| Name | Width | Layout change |
|---|---|---|
| Base (mobile) | `375px` | Single-column layout; left sidebar collapses into a top bar with a slide-over navigation drawer; file tree stacks above editor; Q&A drawer opens full-width sheet. |
| Tablet | `768px` | 2-column metric/lesson grids; persistent compact navigation bar or collapsible sidebar; Q&A drawer opens as `360px` right sheet. |
| Desktop | `1280px` | Persistent `240px` left sidebar (workspace switcher, 5 primary nav links, bottom AI status pill) + fluid main pane (`max-width: 960px`); split-pane file browser + editor; side-by-side Q&A drawer in Lesson reader. |

Mobile responsiveness is required for every surface so narrow desktop windows and 375px viewports remain clean and functional.

## Accessibility baseline

- WCAG AA target across every surface; complete keyboard path in logical reading order (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- Focus moves to the main `<h1 tabindex="-1">` on route change, into overlays on open, and returns to the triggering control on close.
- Every icon-only control (close drawer, refresh, print, copy path) has an explicit `aria-label`. Every form input has a visible `<label>`, never placeholder-only.
- Live regions (`aria-live="polite"` for grading feedback/save toasts, `aria-live="assertive"` for blocking errors) announce state changes automatically.

## What this baseline refuses

- Generic purple/indigo SaaS gradients, glassmorphism, or dark-neon "AI sparkle" gimmicks.
- Gamified mascots, confetti explosions, or decorative emojis in headings and navigation.
- Colour-only status dots without an icon and label.
- Hints, peek toggles, or uneven-length formatting clues inside `Graded quiz`.
- Custom date pickers, competing button variants (more than primary / secondary / subtle-danger), or multiple competing card shadows.
