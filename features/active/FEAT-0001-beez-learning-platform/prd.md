### Problem statement
Self-directed learners using the `/teach` skill rely on manual chat prompts and hand-edited Markdown files to run daily recall, track spaced-review corrections, generate lessons, and record progress. Without a dedicated workflow layer, it is easy to skip previous-day retrieval, lose track of due `REVIEW.md` items, accidentally quiz same-day material, or let progress across multiple learning topics fragment across scattered folders. **Beez** solves this by providing a local-first Electron desktop app that wraps the `/teach` workspace model in a structured daily learning loop—enforcing previous-day recall, spaced-review grading (+1d/+3d/+7d), no-hints quizzes, in-app lesson reading and generation, and progress visibility—while keeping the workspace's Markdown and HTML files as the durable, human-readable source of truth.

### Goals
- Enforce the complete `/teach` daily learning loop in one desktop workflow: previous-calendar-day recall (never same-day) → due `REVIEW.md` spaced-review corrections → new mission-grounded material.
- Deliver interactive, no-hints graded quizzes (free-text and equal-length multiple choice) that re-explain misses and automatically update `REVIEW.md`, `learning-records/`, and the session log without overwriting prior notes.
- Enable in-app reading of self-contained HTML lessons (`lessons/NNNN-slug.html`) and AI-powered generation of new lessons grounded in `MISSION.md`, `learning-records/`, `RESOURCES.md`, and `NOTES.md`.
- Safely import existing `/teach` workspaces—specifically `road-to-devops`—without modifying the original directory, alongside creating and switching between multiple local workspaces.
- Run local-first with Ollama (`qwen2.5:7b` default) and optional hosted APIs (Anthropic or OpenAI-compatible via `.env`), degrading clearly so browsing, reading, and editing still work when no model is reachable.

### Non-goals
- Cloud sync, user accounts, authentication, multi-user collaboration, or hosted web deployment.
- Mobile or tablet apps (iOS/Android) or cross-device push notifications.
- Community integrations (Discord/Reddit/forum posting), public lesson publishing, or marketplace sharing.
- Audio/video lesson recording, playback hosting, or automated hands-on lab execution sandboxes (e.g., running Docker/AWS CLI inside Beez).

### Future backlog
- **Optional encrypted cloud sync & multi-device backup** — Sync local teach workspaces and SQLite telemetry across desktop machines via Git or user-owned object storage.
  - **Why it was deferred** — Adds conflict resolution, auth, and storage infrastructure beyond a single-user local-first v1.
  - **Why it's worth picking up** — Lets learners study on both a work laptop and personal machine without manual file copying.
  - **Rough prerequisite** — Stable workspace file schema and deterministic SQLite re-indexing from workspace files.
- **Interactive glossary & reference generator** — AI-assisted promotion of demonstrated concepts into `reference/GLOSSARY.md` (with aliases to avoid) and printable `reference/*.html` cheat sheets.
  - **Why it was deferred** — v1 focuses on the core recall/review/lesson loop; manual editing of `reference/` files covers early needs.
  - **Why it's worth picking up** — Completes the `/teach` philosophy of compressing lessons into durable quick-reference artifacts.
  - **Rough prerequisite** — Reliable learning-record creation and glossary parsing from v1.
- **Automated hands-on lab runner & grader** — Guided terminal or local command verification for skills-based labs (e.g., shell, Docker, Terraform drills).
  - **Why it was deferred** — High security and OS-environment complexity; outside v1 scope.
  - **Why it's worth picking up** — Bridges conceptual retrieval with real-world skill execution for technical topics.
  - **Rough prerequisite** — Mature lesson format with structured lab step metadata.
- **Two-way external workspace sync (linked mode)** — Live-sync a workspace folder outside Beez's managed directory with conflict detection and backup snapshots.
  - **Why it was deferred** — Copy-on-import guarantees zero risk to existing workspaces like `road-to-devops` in v1.
  - **Why it's worth picking up** — Lets CLI `/teach` users alternate between terminal agents and the Beez desktop UI seamlessly.
  - **Rough prerequisite** — Proven lossless Markdown round-trip writers for `REVIEW.md` and `NOTES.md`.
- **Adaptive interleaving & weak-spot mini-drills** — Automatically cluster repeatedly missed `REVIEW.md` items (e.g., 3+ misses) into targeted cross-topic interleaved drills.
  - **Why it was deferred** — Requires historical miss-rate data accumulated across multiple weeks of v1 usage.
  - **Why it's worth picking up** — Directly attacks persistent misconceptions (like recurring Terraform or SSH permission slips) for higher storage strength.
  - **Rough prerequisite** — v1 `REVIEW.md` miss tracking and topic tagging in SQLite.

### Target users
- **Primary persona — Self-directed technical learner**: An experienced practitioner (such as a senior engineer transitioning into DevOps, or a developer learning a new domain over 5–15 hours/week) who studies alongside courses, docs, or books. They value deep long-term retention (storage strength) over passive consumption, want full ownership of plain-text Markdown/HTML learning artifacts on their own machine, and prefer a focused local desktop tool that holds them accountable to daily recall and spaced review.

### User stories
- **S1 — Create workspace & mission** (`Workspace hub`): As a learner, I want to create a new teach workspace and define my `MISSION.md` (with AI-guided refinement when available, or a structured form offline) so that every lesson and quiz is grounded in a concrete real-world goal.
- **S2 — Safely import an existing `/teach` workspace** (`Workspace hub`, `Workspace files & review tracker`): As a learner with an existing `/teach` folder (such as `road-to-devops`), I want to import it into Beez without modifying the original directory so that I can continue my streak, due reviews, lessons, and learning records in the app with zero risk to my source files.
- **S3 — Run Today's session in strict `/teach` order** (`Today's session`): As a learner, I want Today's session to guide me step-by-step through (1) daily recall of my previous calendar day's learning (never same-day), (2) due `REVIEW.md` corrections, and (3) new material so that I always reinforce prior knowledge before adding new concepts.
- **S4 — Complete spaced-review retrieval for due corrections** (`Today's session`, `Graded quiz`): As a learner, I want to answer due `REVIEW.md` items one-by-one with no hints, receive immediate grading and a concise re-explanation when I miss, and have my review schedule automatically advance (`1d → 3d → 7d → retired`) or reset to `1d` so that misconceptions are systematically eliminated.
- **S5 — Take graded no-hints quizzes with automatic record updates** (`Graded quiz`): As a learner, I want to take graded no-hints quizzes (free-text or equal-length multiple choice) on recalled or newly studied material so that misses are automatically added to `REVIEW.md`, genuine understanding or corrected misconceptions are saved as sequentially numbered `learning-records/NNNN-slug.md` files, and the session is logged.
- **S6 — Read and generate self-contained HTML lessons** (`Lesson library & generator`, `Lesson reader`): As a learner, I want to browse and read existing `lessons/NNNN-slug.html` files in-app (with working links to sibling lessons/references, print support, and AI follow-up Q&A) and generate new mission-aligned lessons saved into `lessons/` so that all study material stays clean, printable, and tied to my zone of proximal development.
- **S7 — Track retention and mastery on a progress dashboard** (`Progress dashboard`): As a learner, I want to see my study streak, due reviews and pending daily recall count, mastery by topic, and chronological learning timeline so that I can gauge real retention and spot weak areas at a glance.
- **S8 — Inspect workspace files and configure the AI engine** (`Workspace files & review tracker`, `AI & app settings`): As a learner, I want to inspect and edit my workspace Markdown files directly, switch between local Ollama (`qwen2.5:7b` default) and an optional Anthropic/OpenAI-compatible endpoint, and continue reading and editing with clear status feedback when no AI model is reachable.

### Surfaces
| Surface | Stories | States | New/Changed |
|---|---|---|---|
| Workspace hub | S1, S2 | primary, empty, loading, error, success, permission | New |
| Today's session | S3, S4 | primary, empty, loading, error, success | New |
| Graded quiz | S4, S5 | primary, loading, error, success | New |
| Lesson library & generator | S6 | primary, empty, loading, error, success | New |
| Lesson reader | S6 | primary, loading, error | New |
| Progress dashboard | S7 | primary, empty, loading, error | New |
| Workspace files & review tracker | S2, S8 | primary, empty, loading, error, success | New |
| AI & app settings | S8 | primary, loading, error, success | New |

### Acceptance criteria
**S1 — Create workspace & mission**
- [ ] User can create a new named workspace from `Workspace hub`; Beez initializes a workspace directory with `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/`, `learning-records/`, and `reference/`.
- [ ] New workspace flow captures `Why`, `Success looks like`, `Constraints`, and `Out of scope` following `MISSION-FORMAT.md`; when AI is reachable, an optional "Refine mission with AI" step challenges vague goals before saving.
- [ ] User can switch between multiple workspaces from `Workspace hub`, and all views (`Today's session`, `Lesson library & generator`, `Progress dashboard`, `Workspace files & review tracker`) immediately reflect the active workspace.
- [ ] Empty state is shown on first launch when no workspaces exist, offering both "Create workspace" and "Import existing `/teach` workspace".

**S2 — Safely import an existing `/teach` workspace**
- [ ] User can select a local directory (including `/Users/sambalicious/Desktop/devops/road-to-devops`) from `Workspace hub`; Beez copies the workspace into its managed local workspace directory and never writes to, renames, or deletes any file in the source directory (verifiable via directory mtime/checksum comparison).
- [ ] Import parses `MISSION.md`, `NOTES.md` (including `## Session log` dated entries), `RESOURCES.md`, `REVIEW.md` (tolerating real-world table variations such as extra separator columns, blank lines, and `✅ done` rows in `## Active items` or `## Retired items`), `learning-records/*.md`, `lessons/*.html`, and `reference/*` (including `reference/GLOSSARY.md` or root `GLOSSARY.md`).
- [ ] Imported workspace displays an import summary (counts of lessons, learning records, active/due/retired review items, and session log entries) and opens cleanly in `Workspace files & review tracker` and `Progress dashboard`.
- [ ] If the chosen folder is unreadable due to OS permissions (`permission` state) or lacks recognizable `/teach` structure (`error` state), Beez surfaces a clear actionable message without creating a corrupt workspace.

**S3 — Run Today's session in strict `/teach` order**
- [ ] `Today's session` displays three ordered stages: (1) Daily recall of previous calendar day's learning, (2) Due `REVIEW.md` corrections, and (3) New material.
- [ ] Daily recall checks the newest session log date against today's local calendar date (`YYYY-MM-DD`): if the newest session is dated **earlier** than today and has not yet been recalled today, Stage 1 is active and queues recall questions covering that prior session's logged topics.
- [ ] If the newest session log entry is dated **today** (same calendar day), Stage 1 is skipped with an explicit explanation ("Daily recall runs on a later calendar day—never same-day"), and the user proceeds directly to Stage 2 (if items are due) or Stage 3.
- [ ] Stage 2 lists all `REVIEW.md` items whose `Next review` date is `<= today` and status is not retired; Stage 3 is unlocked once Stage 1 and Stage 2 are completed (or explicitly bypassed with a confirmation warning if the learner chooses to skip).
- [ ] When no AI model is reachable, `Today's session` shows a clear degraded-mode banner explaining how to start Ollama or configure an API key, while still letting the user view due `REVIEW.md` items and open existing lessons.

**S4 — Complete spaced-review retrieval for due corrections**
- [ ] Due `REVIEW.md` items are presented one-by-one in `Graded quiz` with no hints and no peek at the correction text before submission.
- [ ] Upon submission, the AI teacher grades the response as **Nailed** or **Missed/Shaky**; on a miss, it displays a concise re-explanation grounded in the correction entry.
- [ ] On **Nailed**, Beez advances the item's stage (`1d → 3d`, `3d → 7d`, `7d → retired/done`), computes the new `Next review` date (`YYYY-MM-DD`), and updates `REVIEW.md` (moving or marking retired items consistently) and SQLite.
- [ ] On **Missed/Shaky**, Beez resets the item's stage to `1d`, sets `Next review` to `today + 1 day`, increments `Misses` by 1, and updates `REVIEW.md` and SQLite.
- [ ] Updating `REVIEW.md` preserves existing table prose, headers, and untouched rows without corrupting other entries.

**S5 — Take graded no-hints quizzes with automatic record updates**
- [ ] `Graded quiz` supports both free-text retrieval questions and multiple-choice questions; generated multiple-choice options are constrained to equal word/character length (within ±15% character tolerance) and contain no formatting hints.
- [ ] After grading each question, Beez provides immediate feedback and re-explains any missed concept before advancing.
- [ ] Every missed concept in a daily recall or lesson quiz appends a new row to `REVIEW.md` with sequential `#`, concise correction + retrieval prompt, source reference (`LR-NNNN` or `session-YYYY-MM-DD`), stage `1d`, `Next review = tomorrow`, and `Misses = 1` (or resets an already-active matching item).
- [ ] At quiz completion, Beez evaluates whether to write a new `learning-records/NNNN-slug.md` (scanning for highest existing `NNNN + 1`) strictly when one of the four `/teach` criteria is met—demonstrated understanding, disclosed prior knowledge, corrected misconception, or confirmed mission shift—and never for mere exposure; the user sees a confirmation summary of every file written or updated.
- [ ] Completing a session appends a new dated `YYYY-MM-DD` entry to the session log without overwriting or mutating prior session entries.

**S6 — Read and generate self-contained HTML lessons**
- [ ] `Lesson library & generator` lists all `lessons/NNNN-slug.html` files in sequential order with title, number, and status, and shows an empty state with a "Generate first lesson" CTA when no lessons exist.
- [ ] Clicking a lesson opens `Lesson reader`, rendering the self-contained HTML cleanly inside a sandboxed view; relative links to sibling lessons (`./NNNN-*.html`) and references (`../reference/*.html`, `GLOSSARY.md`) navigate in-app rather than breaking or leaving the app.
- [ ] `Lesson reader` provides a working Print / Export PDF action and an AI teacher follow-up Q&A drawer grounded in the active lesson, `MISSION.md`, and `learning-records/`.
- [ ] Generating a new lesson from `Lesson library & generator` accepts an optional topic focus (or auto-selects from `MISSION.md` + `learning-records/` ZPD), streams/shows loading progress, saves the output as the next sequential `lessons/NNNN-slug.html`, and includes: clean Tufte-inspired printable CSS, links to related lessons/references when present, a primary source recommendation (preferring `RESOURCES.md`), and a follow-up-question reminder.
- [ ] If AI generation fails or no model is reachable, `Lesson library & generator` shows an actionable error state without creating a partial or broken `.html` file.

**S7 — Track retention and mastery on a progress dashboard**
- [ ] `Progress dashboard` displays: (a) current study streak (consecutive local calendar days with at least one completed recall, review, or lesson session), (b) count of due/overdue `REVIEW.md` items and whether previous-day recall is pending, (c) mastery by topic (derived from learning records, completed lessons, and ratio of retired vs active `REVIEW.md` items), and (d) a reverse-chronological learning timeline of sessions, lessons, learning records, and retired corrections.
- [ ] Clicking due reviews or pending recall on `Progress dashboard` navigates directly into `Today's session`.
- [ ] When a newly created workspace has no sessions, lessons, or reviews yet, `Progress dashboard` renders a clear empty state guiding the user to start their first session or generate their first lesson.

**S8 — Inspect workspace files and configure the AI engine**
- [ ] `Workspace files & review tracker` lets the user browse, read, and manually edit `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `learning-records/*.md`, and `reference/*`, saving directly to the workspace files on disk and re-indexing SQLite on save.
- [ ] `AI & app settings` defaults to local Ollama (`http://localhost:11434`, default model `qwen2.5:7b`) and supports selecting an optional Anthropic or OpenAI-compatible provider configured via `.env` (with base URL and model name visible and a "Test connection" action).
- [ ] When Ollama is stopped and no valid hosted API is configured, a non-blocking status indicator reflects "AI offline", all non-AI features (workspace browsing, lesson reading, file editing, dashboard viewing) continue working without crashes, and every AI-powered button displays a clear explanation of what is unavailable and how to enable it.

### Assumptions
- **Managed copy on import**: Importing an existing `/teach` workspace copies its contents into Beez's local managed workspaces directory (e.g., Electron `userData/workspaces/<slug>`) so the original directory (such as `/Users/sambalicious/Desktop/devops/road-to-devops`) is never modified.
- **Glossary location**: Beez detects `GLOSSARY.md` at either `reference/GLOSSARY.md` (matching `road-to-devops`) or workspace root, and defaults to `reference/GLOSSARY.md` for new workspaces.
- **Source of truth**: Markdown and HTML files inside each managed workspace are the canonical source of truth; SQLite stores derived indexes, session/quiz run telemetry, streak calculations, and app preferences, and can be rebuilt from the workspace files.
- **Local calendar day**: All "same-day vs later-day" daily recall checks and `REVIEW.md` due dates use the user's local machine timezone in `YYYY-MM-DD` format.
- **Single-user desktop architecture**: Electron hosts the React + Vite frontend and local Hono + SQLite backend on localhost; no remote server or internet connection is required when using Ollama.

### Open questions
1. **[Resolved — owner, 2026-12-15]** New dated session entries append under `## Session log` inside the managed workspace's `NOTES.md`, matching `/teach` and `road-to-devops`. Prior entries are never rewritten; the imported source directory is never modified.
2. **[Resolved — lead, 2026-12-15]** Hosted API keys are read from `.env` / environment only in v1. The settings surface shows provider, model, base URL and connection status and tests the connection; it does not collect or store secrets.
3. **[Resolved — lead, 2026-12-15]** Learning records are written automatically only when a `/teach` criterion is met, and the post-quiz summary lists every file written or updated. Files remain editable in the workspace files surface.
4. **[Resolved — lead, 2026-12-15]** v1 ships a local dev/start script and an unsigned packaged macOS `.app` directory (`pnpm package`). Signing, notarization and a `.dmg` installer are deferred.

### TL;DR for downstream agents
Beez is a local-first Electron desktop app (React + Vite + Hono + SQLite, TypeScript) that turns the `/teach` skill into a structured daily learning platform while keeping workspace Markdown and HTML files as the durable source of truth. Users can create multiple workspaces or safely copy-import existing ones (like `road-to-devops` without touching the original folder), run a strict three-stage Today's session (previous-calendar-day recall—never same-day → due `REVIEW.md` +1d/+3d/+7d spaced review → new material), take graded no-hints quizzes that automatically update `REVIEW.md` and `learning-records/`, read and AI-generate self-contained printable HTML lessons, and track streaks, due reviews, mastery, and timelines on a progress dashboard. Local Ollama (`qwen2.5:7b`) is the default AI engine with optional Anthropic/OpenAI-compatible `.env` support, and every non-AI feature degrades gracefully when no model is reachable.
