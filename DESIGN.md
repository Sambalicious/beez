# DESIGN.md - Beez

The approved design baseline for Beez. Roles treat this file as policy: the Designer composes inside it, the Frontend Engineer implements it, and a change to it is a product-owner decision, not a per-feature improvisation.

## Product voice in one line

A quiet Apple-style study desk: system typography, grouped surfaces, translucent materials over content, and one monochrome ink accent. It should read as a focused native app, not a marketing page or a template dashboard.

The visual direction applies the `apple-design` skill: typography responds to size (tight tracking on display, neutral tracking on body), hierarchy comes from weight and spacing, materials separate floating chrome from content, and every control answers on pointer-down.

## Theme model

- **Dark is the default.** Root tokens in `apps/web/src/styles/index.css` define graphite surfaces, text, fills, materials, and status tones.
- **Light is an optional override.** `[data-theme="light"]` swaps to neutral grouped surfaces (`#F2F2F7` page, white cards). The choice lives in `localStorage` under `beez.theme` (`dark`, `light`, or `system`); `system` resolves from `prefers-color-scheme` with dark as fallback.
- **No atmosphere layer.** The page background is a single solid token. There are no decorative gradients, radial washes, dot grids, glow shadows, or colored glass panels.
- **Theme controls.** The sidebar footer and mobile top bar expose a one-tap `ThemeToggle` (sun in dark mode, moon in light mode). Settings exposes a three-way `ThemeChooser` segmented control labelled `Appearance`. `index.html` declares one `theme-color` meta per color scheme, and `useTheme` updates every `theme-color` meta to the resolved surface when the theme changes.

## Typography

The interface uses the platform system font stack first: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", "Helvetica Neue", Arial, sans-serif`. Mono text uses `ui-monospace, "SF Mono", Menlo, Monaco, "Cascadia Mono", monospace`. No bundled webfonts and no serif display face.

| Role | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| Display | System | `clamp(1.9rem, 1.4vw + 1.35rem, 2.45rem)` | 700 | 1.06 | -0.03em |
| Heading 1 | System | 22px (20-26px in dense panels) | 700 | 1.18 | -0.022em |
| Heading 2 | System | 17px | 600 | 1.3 | -0.014em |
| Body | System | 15px | 400 | 1.47 | -0.005em |
| Label / caption | System | 13px | 500 | 1.35 | -0.002em |
| Mono / tabular | Mono | 12px | 500 | 1.4 | -0.01em |

Rules: tracking tightens as type grows, leading loosens on body copy, and hierarchy comes from weight, size, and spacing as a set. Labels are sentence case. Counts, dates, item numbers, and percentages use `.tabular` or `.type-mono`. Body and heading text remains selectable; only controls opt out of text selection.

## Spacing and layout

- Spacing unit: `4px`; steps used: `4, 8, 12, 16, 20, 24, 32, 40`.
- Content max width: `1040px` inside the main pane (`740px` for focused reading, quiz, today, and settings spines); desktop sidebar width `272px`.
- Gutters: `16px` at `375px`, `32px` at `768px`, `40px` at `1280px`.
- Grid: single-column reading spine for Today's session, Graded quiz, Lesson reader, and Settings; two-column responsive grid (`16px` gap) for Workspace hub, Lesson library, and Progress metric cards; Mastery and Learning timeline sit side by side from `1280px`; split-pane (`260px` file tree plus fluid editor) on desktop for Files, stacking vertically below `1280px`.
- Radii: `10px` (`--radius-sm`: small inline items, link controls, skeletons), `16px` (`--radius-md`: cards, inputs, option rows, alert panels, code blocks), `22px` (`--radius-lg`: paper frame), `24px` (dialogs and bottom sheets), `pill` (`999px`: buttons, chips, status pills, segmented controls, progress tracks).
- Elevation: cards sit on the page as grouped raised surfaces with a hairline border, a soft shadow, and a top inset highlight. Overlays add frosted material and a deeper overlay shadow.

## Colour

Dark theme is the baseline. Light theme is the alternate token set. Every token lives in `apps/web/src/styles/index.css`; raw hex outside that block is a review finding.

| Token | Dark (default) | Light override | Used for |
|---|---|---|---|
| `--surface` | `#0B0B0D` | `#F2F2F7` | Page background, sidebar fallback, main canvas |
| `--surface-raised` | `#1C1C1E` | `#FFFFFF` | Cards, focused inputs, dialogs fallback, editor shell |
| `--surface-subtle` | `#2C2C2E` | `#E5E5EA` | Code blocks, recessed surfaces |
| `--text` | `#F5F5F7` | `#1C1C1E` | Primary ink |
| `--text-muted` | `#A1A1A6` | `#636366` | Secondary copy, helpers, timestamps |
| `--border` | `rgba(255,255,255,0.1)` | `rgba(60,60,67,0.14)` | Hairlines, card borders, dividers |
| `--border-strong` | `rgba(255,255,255,0.22)` | `rgba(60,60,67,0.28)` | Stronger borders and states |
| `--fill` | `rgba(118,118,128,0.24)` | `rgba(118,118,128,0.12)` | Inputs, segmented track, icon tiles, chips, assistant bubbles |
| `--fill-hover` | `rgba(118,118,128,0.34)` | `rgba(118,118,128,0.2)` | Secondary control hover |
| `--segmented-selected` | `#5A5A5E` | `#FFFFFF` | Selected segmented thumb |
| `--accent` | `#F5F5F7` | `#1C1C1E` | Primary action fill, progress fill, focus ring, active stage edge |
| `--accent-hover` | `#FFFFFF` | `#000000` | Primary action hover |
| `--accent-soft` | `rgba(255,255,255,0.12)` | `rgba(60,60,67,0.1)` | Active nav and file selection, focus ring halo, inline code |
| `--accent-contrast` | `#111113` | `#FFFFFF` | Text and icons on `--accent` |
| `--success` / `--success-soft` | `#30D158` / `rgba(48,209,88,0.16)` | `#248A3D` / `rgba(52,199,89,0.18)` | Nailed grade, retired items, connected status |
| `--warning` / `--warning-soft` | `#FF9F0A` / `rgba(255,159,10,0.16)` | `#C93400` / `rgba(255,149,0,0.16)` | Due and overdue reviews, offline notices (Apple system Orange dark, accessible Orange light) |
| `--danger` / `--danger-soft` | `#FF453A` / `rgba(255,69,58,0.16)` | `#D70015` / `rgba(255,59,48,0.14)` | Missed or Shaky grade, errors, destructive actions |
| `--info` / `--info-soft` | `#0A84FF` / `rgba(10,132,255,0.18)` | `#0066CC` / `rgba(0,122,255,0.12)` | Active stage, in-progress generation, active status |
| `--material-chrome` | `rgba(18,18,20,0.72)` | `rgba(248,248,250,0.72)` | Translucent sidebar and mobile top bar |
| `--material-panel` | `rgba(28,28,30,0.88)` | `rgba(250,250,252,0.9)` | Dialogs, bottom sheets, drawers |
| `--material-thick` | `rgba(28,28,30,0.94)` | `rgba(255,255,255,0.97)` | Toasts, sticky dialog footers |
| `--material-border` | `rgba(255,255,255,0.14)` | `rgba(60,60,67,0.16)` | Panel and toast edges over blur |
| `--material-highlight` | `rgba(255,255,255,0.07)` | `rgba(255,255,255,0.7)` | Top edge highlight on translucent chrome |
| `--overlay` | `rgba(0,0,0,0.56)` | `rgba(0,0,0,0.28)` | Dialog and drawer scrim |
| `--paper` | `#1C1C1E` | `#FFFFFF` | Lesson and reference iframe stock behind loaded content |

Rules: brand elements are strictly monochrome ink and surface. `--success`, `--warning`, `--danger`, and `--info` (and their soft fills) are reserved for semantic status only, never branding or decoration. Every text/background pair meets WCAG AA (`4.5:1` body, `3:1` large text and UI boundaries). Colour is never the only signal; every status pairs with a Lucide icon and a word. Do not hardcode theme-specific colours inside components.

## Status tones

| Status | Tone token | Icon (Lucide) | Weight |
|---|---|---|---|
| Settled / informational / retired | `--text-muted` or `--info` | `check-circle-2` or `info` | plain |
| In progress / active stage | `--info` | `loader-2` or `circle-dot` | plain |
| Needs user action / due / overdue / AI offline | `--warning` | `clock` or `alert-triangle` | strong |
| Failed / Missed or Shaky / permission denied | `--danger` | `x-circle` or `shield-alert` | strong |
| Succeeded / Nailed / connected | `--success` | `check-circle-2` | plain |

Status chips are borderless soft-tinted pills (`rounded-full`, `type-label`). Alert panels are borderless soft-tinted rounded panels with a leading tone icon, optional bold title, message body, and an optional action.

## Components

- Component library: Vercel UI SDK (`@ui-sdk/react`) for behavior and accessibility, composed shadcn-style with `cn` and `class-variance-authority`, styled with Tailwind v4 mapped to the tokens above. Dialogs and drawers use `@ui-sdk/react/dialog`; confirmations use `@ui-sdk/react/alert-dialog`; fields use `@ui-sdk/react/field`, `input`, `textarea`, and `select`; Files/Review switching and Appearance use `@ui-sdk/react/tabs`; notifications use `@ui-sdk/react/toast`.
- Brand mark: flat inline `BrandMark` SVG: a geometric `B` monogram knocked out of a solid rounded square in `currentColor` (ink), so it is white with a dark cutout on dark surfaces and black with a light cutout on light surfaces. Uses an SVG mask for a transparent cutout; no hexagon, honeycomb, bee motif, gradients, or decorative rings.
- Icon set: `lucide-react` at `2px` stroke (slightly lighter in dense icons); `16px` inline and in buttons, `18-20px` in icon tiles, `14-15px` in chips and badges.
- Cards: `.card` is a grouped raised surface (`background: var(--surface-raised)`, `1px solid var(--border)`, radius `16px`, `--shadow-card` plus top highlight). `.card-interactive` changes only border and background colour on hover behind `@media (hover: hover) and (pointer: fine)`; it never lifts or translates. `.stage-card` marks the active stage with a tone-tinted border and a `3px` accent-soft halo instead of a side rail. `.icon-tile` is a `40px` rounded-square (`12px` radius) filled tile with no border; tone variants use a soft tone fill and tone icon.
- Controls: buttons are pills (`rounded-full`, `min-h-11` = `44px`, `px-5`) with immediate press feedback `scale(0.97)`. Primary is ink/surface (`--accent` with `--accent-contrast`); secondary is `--fill` with hover `--fill-hover`; danger is `--danger-soft` with danger text; ghost is transparent; subtle-danger is transparent with danger text and a soft danger hover. Icon buttons are `44px x 44px`. Link buttons keep underline decoration and zero horizontal padding. Fields are filled controls (`--fill`, radius `12px`, `min-h-11`, transparent border, no placeholder-only labels); focus switches to `--surface-raised` with an `--accent` border and a `3px` `--accent-soft` ring. Select popups are raised, radius `14px`, with scale/fade entry and inset check indicators. Segmented controls sit on a `--fill` track with radius `12px` and a selected thumb at `--segmented-selected` with a soft shadow.
- Overlays: dialogs and confirms are centered on desktop (`md`) with `24px` radius, `max-h-[calc(100dvh-32px)]`, material panel blur (`36px`, `saturate(180%)`) over a dimmed blurred backdrop. Below `md`, dialogs become bottom sheets attached to the bottom edge with top radius `24px`, a drag handle, top and bottom safe-area padding, and slide-in/slide-out from the bottom edge. Confirm dialogs are centered alerts with a warning icon in a `--warning-soft` circle, centered title and body, and a two-column button row from `sm`. Side drawers are full height `100dvh` with material panel blur, header divider, and internal `overscroll-contain` scrolling.
- Toasts: floating top-layer material cards (`--material-thick`, blur `28px`, radius `18px`) with tone status icon, title, and dismiss button; they enter from the bottom edge with fade, `translateY(10px)`, and `scale(0.97)`.
- Lesson reader and reference content: iframes sit in a raised `.paper-frame` (radius `22px`, `8px` padding) with theme-matched stock. Beez-generated lessons use the built-in Apple-style template: system typography, tight display tracking, grouped callout, source, related, and follow-up blocks, and dark/light tokens that follow the app theme through the sandboxed `beez:theme` bridge. Legacy Beez-generated lesson files are restyled in memory on read without changing workspace files; imported `/teach` lessons keep their own embedded styles. Print always renders Beez-generated lessons on white paper with dark ink. Markdown prose uses system body type, tight headings, `--accent-soft` inline code, recessed code blocks, and `--text-muted` blockquotes. Q&A messages use iMessage-style bubbles: the user bubble is filled `--accent` with `--accent-contrast` text and a tight bottom-right corner; the assistant bubble is filled `--fill` with ink text and a tight bottom-left corner. Source citations are raised pills.
- Skeleton loading uses `--fill` with an opacity pulse. No shimmer gradients.

## Motion

Motion follows the design-engineering and Apple motion baseline: specify properties, use a strong custom ease-out curve, respond on pointer-down, keep UI feedback fast, never animate from `scale(0)`, avoid animating keyboard-repeated navigation, and honor reduced motion. The app uses CSS transitions and one short keyframe; no animation dependency is added.

| Purpose | Duration | Easing | Property |
|---|---|---|---|
| Button and control press | 140ms | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-out`) | `transform` (`scale(0.97)`) via `:active` |
| Hover and selection state | 140-180ms | `--ease-out` | `background-color`, `border-color`, `color` |
| Card and stage state | 160-180ms | `--ease-out` | `border-color`, `background-color`, `box-shadow` |
| Dialog backdrop entrance/exit | 240ms / 180ms | `--ease-out` | `opacity` |
| Dialog panel entrance/exit | 240ms / 180ms | `--ease-out` | `opacity`, desktop `scale` from `0.97` to `0.98`; mobile `translate-y-full` sheet slide |
| Confirm dialog entrance/exit | 200ms / 150ms | `--ease-out` | `opacity`, `scale` from `0.95` / to `0.98` |
| Drawer entrance/exit | 260ms / 200ms | `cubic-bezier(0.32, 0.72, 0, 1)` (`--ease-ios`) | `opacity`, `translate-x` to/from the anchored edge |
| Toast entrance | 220ms | `--ease-out` | `opacity`, `translateY(10px)`, `scale(0.97)` |
| Progress fill change | 300ms | `--ease-out` | `transform: scaleX()` on a full-width fill |
| Env disclosure chevron | 200ms | `--ease-out` | `transform: rotate(90deg)` |

Rules: route changes have no page-entrance animation because navigation repeats constantly. Card hover never translates or lifts. `prefers-reduced-motion: reduce` replaces motion with static or opacity-only state: toast animation is off, skeletons do not pulse, press scale is removed, interactive and progress transitions are removed, and the spinner slows to a calm rotation. Spinners appear only after `400ms` of pending work; skeletons hold known layouts. `prefers-reduced-transparency: reduce` swaps translucent chrome, dialogs, drawers, and toasts to solid `--surface-raised` surfaces and removes blur. `prefers-contrast: more` uses stronger borders and solid surfaces.

## Mobile platform baseline

From the mobile-native baseline: `index.html` sets `viewport-fit=cover, interactive-widget=resizes-content` and `theme-color` metas for light and dark. CSS sets `-webkit-tap-highlight-color: transparent`, `-webkit-text-size-adjust: 100%`, `overscroll-behavior: none` on `html` and `body`, `touch-action: manipulation` and `user-select: none` on buttons and button-role controls (never on body text), `:active` feedback for touch, and `16px` minimum input font size under `(pointer: coarse)`. App shell uses `min-h-dvh`; mobile top bar and dialogs apply top safe-area padding; drawers and bottom sheets apply bottom safe-area padding. Sidebar nav, dialog bodies, drawer bodies, Q&A message lists, and open selects use `overscroll-contain`. Every custom `:hover` rule sits behind `@media (hover: hover) and (pointer: fine)`; Tailwind `hover:` utilities compile behind the hover capability query.

Hardware checks still required on a real phone for sticky-hover absence, tap delay, keyboard zoom, safe areas, pull-to-refresh, and status bar colour. Desktop Electron and browser emulation cover layout and code-level rules only.

## Breakpoints

| Name | Width | Layout change |
|---|---|---|
| Base (mobile) | `375px` | Single-column layout; left sidebar collapses into a translucent top bar (menu, workspace name, AI status pill, theme toggle) with a slide-over navigation drawer; file tree replaced by a grouped `Select` above the editor; Q&A opens as a full-width sheet; dialogs become bottom sheets. |
| Tablet | `768px` | Two-column metric, lesson, and workspace grids; centered dialogs with `24px` radius; Q&A opens as a `360px` right sheet. |
| Desktop | `1280px` | Persistent `272px` translucent left sidebar (brand lockup, workspace switcher, nav, AI status pill, theme toggle) and fluid main pane (`max-width: 1040px`); split-pane file browser and editor; Mastery and Learning timeline side by side. |

Narrow windows and `375x812` viewports must stay free of horizontal overflow and clipped dialog actions.

## Accessibility baseline

- WCAG AA target across every surface; complete keyboard path in logical order (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- Focus moves to the main `<h1 tabindex="-1">` on route change, into overlays on open, and returns to the trigger on close.
- Every icon-only control has an explicit `aria-label`; every form input has a visible label, never placeholder-only.
- Focus rings are `2px solid var(--accent)` with `2px` offset and are never removed; h1 focus moves programmatically without a ring.
- Text over translucent material stays readable because panels use thick materials (`0.88-0.97` alpha) with blur; dimmed backdrops are never the only separation for text.
