# Beez — approved owner brief (2026-12-15)

## Raw idea
An AI-powered learning platform built around the `/teach` skill. It teaches a topic, saves progress, quizzes the learner on what they learned on the previous day before moving to new material, and carries spaced-review corrections forward (+1d, +3d, +7d).

## Owner answers (locked)
- Product name: **Beez**
- Project root: `/Users/sambalicious/Desktop/codes/beez`
- V1 shape: **Desktop app** (local-first, single user, no login, no cloud hosting)
- Stack: **React + Vite + Hono + SQLite** (TypeScript)
- AI engine: **Ollama by default, hosted API optional**. Local Ollama is installed with `qwen2.5:7b`. Support an optional Anthropic or OpenAI-compatible endpoint via `.env`; when no model is reachable, the app must degrade clearly (read/browse/save still work, AI actions explain what is unavailable). No API key is configured on this machine.
- Enhancements for v1 (all selected):
  1. Daily recall of the previous day's session + spaced review of due corrections (+1d/+3d/+7d), with grading.
  2. Interactive graded quizzes: no-hints questions, grade answers, re-explain misses, update progress and records.
  3. Lesson reader + AI lesson generator: read existing HTML lessons in-app; generate a new lesson from mission and learning records; save it under `lessons/`.
  4. Progress dashboard: streak, due reviews, mastery by topic, learning timeline.
  5. Import an existing `/teach` workspace: `road-to-devops` at `/Users/sambalicious/Desktop/devops/road-to-devops` must be importable. **Never modify the original devops workspace.** Import copies or references it safely.

## Source skill and reference workspace (read-only)
- `/teach` skill: `/Users/sambalicious/Desktop/devops/.agents/skills/teach/` — read `SKILL.md` and the four `*-FORMAT.md` files.
- Real workspace example: `/Users/sambalicious/Desktop/devops/road-to-devops/` — `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `learning-records/*.md`, `lessons/*.html`, `reference/*`.
- The `REVIEW.md` in the example contains the owner's spaced-review rule: next-day retrieval for every correction, then +3d, +7d, retire on clean recall; reset to +1d on a miss. Corrections come from missed quiz answers. Daily recall is separate: all material from the previous calendar day's session, asked on a later calendar day only, never same-day.

## Key teaching rules the product must honour
- Mission grounds every lesson; learning records set the zone of proximal development.
- Lessons are single self-contained HTML files under `lessons/` (`NNNN-slug.html`), beautiful and printable, linked to references, with a primary source and a follow-up-question reminder.
- Knowledge acquisition first, then retrieval practice; no-hints quiz questions; answer options equal length where multiple choice.
- A learning record is written for demonstrated understanding, disclosed prior knowledge, corrected misconceptions, or mission shifts — not for mere coverage.
- Three files are the core state of a teach workspace: `MISSION.md`, `lessons/`, `learning-records/`, plus `NOTES.md`, `RESOURCES.md`, `reference/`, and the app-enhanced `REVIEW.md` and session log.
- Enhancements may add app-owned state but must keep teach workspace files as the durable, human-readable source of truth. The app's own additions should be additive and documented, never silently rewriting the owner's original notes.
