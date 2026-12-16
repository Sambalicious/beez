# DESIGN.md - Beez

The approved design baseline for Beez. Roles treat this file as policy: the Designer composes inside it, the Frontend Engineer implements it, and a change to it is a product-owner decision, not a per-feature improvisation.

## Product voice in one line

A quiet graphite desk for daily retrieval: flat surfaces, crisp type, a monochrome brand accent, and motion that responds to the hand. It should read as a focused native utility, not a marketing page or a template dashboard.

## Theme model

- **Dark is the default.** Root tokens in `apps/web/src/styles/index.css` define neutral graphite surfaces and text. No stored preference resolves to dark.
- **Light is an optional override.** `[data-theme="light"]` swaps to a neutral off-white surface set. The choice lives in `localStorage` under `beez.theme` (`dark`, `light`, or `system`); `system` resolves from `prefers-color-scheme` with dark as fallback.
- **No atmosphere layer.** The page background is a single solid token. There are no gradients, radial washes, dot grids, glow shadows, or translucent blurs on chrome, cards, buttons, tiles, or progress bars.
- **Theme controls.** The sidebar footer and mobile top bar expose a one-tap `ThemeToggle` (sun in dark mode, moon in light mode). Settings exposes a three-way `ThemeChooser` segmented control labelled `Appearance`. `index.html` declares one `theme-color` meta per color scheme, and `useTheme` updates every `theme-color` meta to the resolved surface when the theme changes.

## Typography

Two bundled families carry the whole interface: `Instrument Sans Variable` for headings, labels, and body, and `JetBrains Mono Variable` for paths, codes, and tabular numbers. No serif display face and no uppercase tracked eyebrows.

| Role | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| Display | Instrument Sans | `clamp(28px, 2vw + 18px, 36px)` | 680 | 1.08 | -0.032em |
| Heading 1 | Instrument Sans | 25px (20-26px in dense panels) | 660 | 1.18 | -0.022em |
| Heading 2 | Instrument Sans | 16px | 620 | 1.35 | -0.012em |
| Body | Instrument Sans | 15px | 430 | 1.55 | 0 |
| Label / caption | Instrument Sans | 12.5px | 540 | 1.4 | 0 |
| Mono / tabular | JetBrains Mono | 12.5px | 480 | 1.45 | 0 |

Rules: page titles and section headings use the same sans family; hierarchy comes from size, weight, and spacing, not a second display typeface. Labels are sentence case. Counts, dates, item numbers, and percentages use `.tabular` or `.type-mono`. Body and heading text remains selectable; only controls opt out of text selection.

## Spacing and layout

- Spacing unit: `4px`; steps used: `4, 8, 12, 16, 20, 24, 32, 40`.
- Content max width: `1040px` inside the main pane (`740px` for focused reading, quiz, today, and settings spines); desktop sidebar width `264px`.
- Gutters: `16px` at `375px`, `32px` at `768px`, `40px` at `1280px`.
- Grid: single-column reading spine for Today's session, Graded quiz, Lesson reader, and Settings; 2-column responsive grid (`minmax(0, 1fr)`, `16px` gap) for Workspace hub, Lesson library, and Progress metric cards; split-pane (`260px` file tree + `minmax(0, 1fr)` editor) on desktop for Files and Review tracker, stacking vertically below `1280px`.
- Radii: `sm: 8px` (inputs, chips, buttons, file rows), `md: 12px` (cards, alert panels, editor shell), `lg: 16px` (dialogs, drawers, paper frame), `pill: 999px` (status pills, segmented controls, progress tracks).
- Elevation: surfaces stay flat. Cards use a `1px` border on `--surface-raised` with no shadow. Depth appears only on overlays (dialogs, drawers, toasts) through `--shadow-overlay`.

## Colour

Dark theme is the baseline. Light theme is the alternate token set. Every token lives in `apps/web/src/styles/index.css`; raw hex outside that block is a review finding.

| Token | Dark (default) | Light override | Used for |
|---|---|---|---|
| `--surface` | `#0E0F11` | `#F6F6F4` | Page background, inputs, sidebar |
| `--surface-raised` | `#16171A` | `#FFFFFF` | Cards, dialogs, drawers, toasts, editor shell |
| `--surface-subtle` | `#1D1F23` | `#EDEDEB` | Recessed rows, icon tiles, segmented track, code pills |
| `--text` | `#F1F2F4` | `#17181A` | Primary ink |
| `--text-muted` | `#9A9DA4` | `#60636A` | Secondary copy, helpers, timestamps |
| `--border` | `#26282D` | `#DEDFDD` | Card borders, dividers |
| `--border-strong` | `#3D4047` | `#B4B6B3` | Input borders, active card outlines |
| `--accent` | `#F1F2F4` | `#17181A` | Primary action fill, active nav bar, links, focus ring, progress fill |
| `--accent-hover` | `#FFFFFF` | `#000000` | Primary action hover |
| `--accent-soft` | `#24262B` | `#E6E7E4` | Active nav background, selected option and file fill |
| `--accent-contrast` | `#0E0F11` | `#FFFFFF` | Text and icons on `--accent` |
| `--success` / `--success-soft` | `#5EC98E` / `#13251B` | `#1B6B43` / `#E5F3EA` | Nailed grade, retired items, connected status |
| `--warning` / `--warning-soft` | `#E6914C` / `#2A1D12` | `#9A5315` / `#FBEFDF` | Due and overdue reviews, offline notices |
| `--danger` / `--danger-soft` | `#F07272` / `#2B1617` | `#A9302C` / `#FBE8E6` | Missed or Shaky grade, errors, destructive confirmations |
| `--info` / `--info-soft` | `#74AEF5` / `#142033` | `#1D5A8A` / `#E6F0F9` | Active stage, in-progress generation, informational status |
| `--paper` | `#F6F6F4` | `#FFFFFF` | Lesson and reference iframe paper stock |

Rules: brand elements are strictly monochrome ink and surface. `--success`, `--warning`, `--danger`, and `--info` (and their soft fills) are reserved for semantic status only, never branding or decoration. Every text/background pair meets WCAG AA (`4.5:1` body, `3:1` large text and UI boundaries). Colour is never the only signal; every status pairs with a Lucide icon and a word. Do not hardcode theme-specific colours inside components.

## Status tones

| Status | Tone token | Icon (Lucide) | Weight |
|---|---|---|---|
| Settled / informational / retired | `--text-muted` or `--info` | `check-circle-2` or `info` | plain |
| In progress / active stage | `--info` | `loader-2` or `circle-dot` | outline |
| Needs user action / due / overdue / AI offline | `--warning` | `clock` or `alert-triangle` | strong |
| Failed / Missed or Shaky / permission denied | `--danger` | `x-circle` or `shield-alert` | strong |
| Succeeded / Nailed / connected | `--success` | `check-circle-2` | plain |

## Components

- Component library: Vercel UI SDK (`@ui-sdk/react`) for behavior and accessibility, composed shadcn-style with `cn` and `class-variance-authority`, styled with Tailwind v4 mapped to the tokens above. Dialogs and drawers use `@ui-sdk/react/dialog`; confirmations use `@ui-sdk/react/alert-dialog`; fields use `@ui-sdk/react/field`, `input`, `textarea`, and `select`; Files/Review switching and Appearance use `@ui-sdk/react/tabs`; notifications use `@ui-sdk/react/toast`.
- Brand mark: flat inline `BrandMark` SVG: a geometric `B` monogram knocked out of a solid rounded square in `currentColor` (ink), so it is white with a dark cutout on dark surfaces and black with a light cutout on light surfaces. Uses an SVG mask for a transparent cutout; no hexagon, honeycomb, bee motif, gradients, or decorative rings.
- Icon set: `lucide-react`, `1.75-1.8px` stroke; `16px` inline and in buttons, `18-20px` in icon tiles.
- Cards: `.card` is always flat (`background: var(--surface-raised)`, `1px solid var(--border)`, no shadow). `.card-interactive` changes only border and background colour on hover behind `@media (hover: hover) and (pointer: fine)`. `.stage-card` uses a solid `3px` left rail for stage tone and a stronger border for the active stage. `.icon-tile` is a flat solid tile with a muted border; tone variants tint border, soft background, and icon.
- Controls: buttons use `min-h-10`, icon controls are `40px x 40px`, inputs and select triggers are `min-h-11`. Press feedback is `scale(0.97)` through `:active`, with `140-150ms` ease-out on transform. There is no translate-on-press and no hover lift.
- Overlays: dialogs and confirms are centered with `max-h-[calc(100dvh-24px)]` and `w-[calc(100vw-24px)]`, solid `--surface-raised`, header divider, scrollable body with `overscroll-contain`. Side drawers are full height `100dvh`, include top and bottom safe-area padding, and scroll internally with `overscroll-contain`. Toast is a solid raised card with a tone-coloured border and status icon, not a tinted full background.
- Skeleton loading uses a solid token with an opacity pulse. No shimmer gradients.

## Motion

Principles from the design-engineering baseline: specify properties, use a strong custom ease-out curve, keep UI feedback fast, never animate from `scale(0)`, avoid animating keyboard-repeated navigation, and honour reduced motion.

| Purpose | Duration | Easing | Property |
|---|---|---|---|
| Button and control press | 140ms | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `transform` (`scale(0.97)`) |
| Hover and selection state | 140-150ms | `--ease-out` | `background-color`, `border-color`, `color` |
| Dialog and confirm entrance | 200ms | `--ease-out` | `opacity`, `scale` from `0.97` |
| Dialog and confirm exit | 150ms | `--ease-out` | `opacity`, `scale` to `0.98` |
| Drawer entrance and exit | 200ms / 150ms | `--ease-out` | `opacity`, `translate` by `1rem` |
| Toast entrance | 200ms | `--ease-out` | `opacity`, `translateY(8px)`, `scale(0.98)` |
| Progress fill change | 300ms | `--ease-out` | `transform: scaleX()` on a full-width fill |

Rules: route changes have no page-entrance animation because navigation repeats constantly. Card hover never translates or lifts. `prefers-reduced-motion: reduce` removes toast, skeleton, press-scale, and hover transitions, and slows the spinner to a calm rotation. A spinner appears only after `400ms` of pending work; skeletons hold known layouts.

## Mobile platform baseline

From the mobile-native baseline: `index.html` sets `viewport-fit=cover, interactive-widget=resizes-content` and `theme-color` metas for light and dark. CSS sets `-webkit-tap-highlight-color: transparent`, `-webkit-text-size-adjust: 100%`, `overscroll-behavior: none` on `html` and `body`, `touch-action: manipulation` and `user-select: none` on buttons and button-role controls (never on body text), `:active` feedback for touch, and `16px` minimum input font size under `(pointer: coarse)`. App shell uses `min-h-dvh`; drawers use `h-dvh` and safe-area padding. Sidebar nav, dialog bodies, drawer bodies, Q&A message lists, and open selects use `overscroll-contain`. Every custom `:hover` rule sits behind `@media (hover: hover) and (pointer: fine)`; Tailwind `hover:` utilities compile behind the hover capability query.

Hardware checks still required on a real phone for sticky-hover absence, tap delay, keyboard zoom, safe areas, pull-to-refresh, and status bar colour. Desktop Electron and browser emulation cover layout and code-level rules only.

## Breakpoints

| Name | Width | Layout change |
|---|---|---|
| Base (mobile) | `375px` | Single-column layout; left sidebar collapses into a top bar with a slide-over navigation drawer; file tree replaced by a grouped `Select` above the editor; Q&A opens as a full-width sheet. |
| Tablet | `768px` | 2-column metric, lesson, and workspace grids; Q&A opens as a `360px` right sheet. |
| Desktop | `1280px` | Persistent `264px` left sidebar (brand lockup, workspace switcher, nav, AI status pill, theme toggle) and fluid main pane (`max-width: 1040px`); split-pane file browser and editor. |

Narrow windows and `375x812` viewports must stay free of horizontal overflow and clipped dialog actions.

## Accessibility baseline

- WCAG AA target across every surface; complete keyboard path in logical order (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- Focus moves to the main `<h1 tabindex="-1">` on route change, into overlays on open, and returns to the trigger on close.
- Every icon-only control has an explicit `aria-label`; every form input has a visible label, never placeholder-only.
- Focus rings are `2px solid var(--accent)` with `2px` offset and are never removed.
