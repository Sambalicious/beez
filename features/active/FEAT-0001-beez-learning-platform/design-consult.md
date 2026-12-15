# Design consult — FEAT-0001-beez-learning-platform

> **Session note (decision D8):** This advisor-style consult was performed in the same consolidated planning session under owner decisions D3 and D8. Every finding below was audited against `prd.md` (Surfaces table and Acceptance criteria), `DESIGN.md`, and `specs/S01–S04`, and resolved directly in `design-spec.md`.

## Surface and state coverage audit

| PRD Surface | Required states (PRD) | Blueprint & slots verified | Result |
|---|---|---|---|
| Workspace hub | primary, empty, loading, error, success, permission | Blueprint at 375px & 1280px; all 6 states mapped in Feedback matrix & Copy slots | Pass |
| Today's session | primary, empty, loading, error, success | Blueprint at 375px/1280px; strict 3-stage order; same-day rule; skip confirmation; offline banner | Pass (after fix #1) |
| Graded quiz | primary, loading, error, success | Blueprint at 375px/1280px; no hints/peek; equal-length MCQ; post-quiz file summary | Pass (after fix #2) |
| Lesson library & generator | primary, empty, loading, error, success | Blueprint at 375px & 1280px; empty CTA; generation progress & error without partial files | Pass (after fix #3) |
| Lesson reader | primary, loading, error | Blueprint at 375px & 1280px; sandboxed iframe; Print; Q&A drawer; blocked link warning | Pass |
| Progress dashboard | primary, empty, loading, error | Blueprint at 375px & 1280px; streak, due/recall click-through, mastery, timeline, empty state | Pass |
| Workspace files & review tracker | primary, empty, loading, error, success | Blueprint at 375px & 1280px; file tree, editor, Review tracker tab, parse warning | Pass (after fix #4) |
| AI & app settings | primary, loading, error, success | Blueprint at 375px/1280px; Ollama default; env-only hosted keys (D5); Test connection | Pass |

## Findings and fixes applied

1. **Missing copy slot for `Today's session` `error` state** (`today.alert.error` was referenced in the blueprint reading order but omitted from the Copy slots table).
   - **Fix applied:** Added `today.alert.error` to `design-spec.md` Copy slots and filled it in `copy-deck.md`.
2. **Missing copy slots for `Graded quiz` navigation and grading loading state** (`quiz.action.back`, `quiz.loading.grading`).
   - **Fix applied:** Added both slots to `design-spec.md` so Frontend invents zero strings during quiz loading or exit.
3. **Missing copy slot for `Lesson library` AI-offline disabled explanation** (`lessons.offline.note`, required by S03_023 / AC08_03).
   - **Fix applied:** Added `lessons.offline.note` to `design-spec.md` and `copy-deck.md`.
4. **Missing copy slots for `Workspace files` `empty` and `error` states** (`files.empty.state`, `files.error.load`).
   - **Fix applied:** Added both slots to `design-spec.md` and `copy-deck.md`.

## Remaining checks

- **Contrast & tokens:** All colour tokens in `DESIGN.md` meet WCAG AA (`>= 4.5:1` for text, `>= 3:1` for UI borders). Statuses always pair tone, Lucide icon, and text label.
- **Overlays:** Create workspace dialog, Skip stage confirmation dialog, and Ask teacher drawer all specify a visible title (`<= 6` words), close control on the same line, no header description, and a divider between header and body.
- **Mobbin research:** The planning session could not load the Mobbin tools, so the lead ran the research directly on 2026-12-15 (7 queries, 33 screens) and replaced the placeholder references in `design-spec.md` with real Mobbin links, adopted patterns (ordered next-action plan, line-icon quiz cards, right-side reader/Q&A pane, exact-number progress bars, centered minimal create form) and explicit rejected patterns. The blueprints already matched the adopted patterns; no structural rewrite was needed. Re-checked: `References` now has one row per PRD surface, each citing two or three Mobbin screens.

## Blockers

None. Ready for API contract and Frontend implementation.
