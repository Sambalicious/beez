### Core technical problem

The hardest technical challenge in Beez is preserving plain-text `/teach` workspace files (`REVIEW.md`, `NOTES.md`, `MISSION.md`, `learning-records/`, `lessons/`) as the durable, human-readable source of truth while running a strict, stateful daily learning loop over messy real-world Markdown and untrusted local AI output. Real workspaces like `road-to-devops` contain hand-edited tables with extra separator columns, blank lines, and retired rows mixed into active sections; local 7B models produce malformed JSON or unequal-length quiz options; and self-contained HTML lessons must render and link cleanly without ever executing untrusted code in the app origin. Every other part of Beez is straightforward CRUD and UI plumbing.

### Architecture decision

Beez uses a **local-first modular monolith** packaged inside an Electron desktop shell: a single Node/Hono backend (`apps/api`) serves both the REST API and (in production) the built React/Vite frontend (`apps/web`) on `127.0.0.1`, backed by the local filesystem (managed workspace copies + `.beez/` structured state) and an embedded `node:sqlite` index. A modular monolith inside Electron rules out microservices, background job queues, WebSockets, and GraphQL because Beez is a single-user local desktop app where in-process function calls, atomic file writes, and request/response HTTP are simpler to debug, faster to test against temp directories and stub HTTP servers, and trivial to package as an unsigned macOS `.app`.

### System context diagram

```text
+-----------------------------------------------------------------------------+
| Electron Desktop Shell (apps/desktop)                                       |
|  Main process: spawns/hosts apps/api on 127.0.0.1:<ephemeral> (prod)        |
|  Preload (contextIsolation=true, sandbox=true):                             |
|    window.beezDesktop.{pickFolder, revealWorkspace, openExternal, info}     |
|                                                                             |
|  +-----------------------------------------------------------------------+  |
|  | Renderer: React 19 + Vite + React Router + TanStack Query (apps/web)  |  |
|  |  - Feature slices: domain/ api/ hooks/ ui/                            |  |
|  |  - Sandboxed Lesson iframe (sandbox="allow-scripts allow-modals",     |  |
|  |    no allow-same-origin, postMessage bridge for nav & print)          |  |
|  +-----------------------------------+-----------------------------------+  |
+--------------------------------------|--------------------------------------+
                                       | HTTP JSON (127.0.0.1 only)
                                       v
+-----------------------------------------------------------------------------+
| Local API Modular Monolith (apps/api: Hono + @hono/node-server)             |
|  Modules (using packages/contracts Zod schemas):                            |
|   - workspace-store: copy-only import, path jail, atomic writes, mutex      |
|   - teach-parsers: tolerant REVIEW.md, NOTES.md, MISSION.md, LR, lessons    |
|   - session-engine: daily recall rule, review scheduler, mastery, streak    |
|   - sqlite-index: node:sqlite rebuildable index & query layer               |
|   - ai-gateway: provider adapters, JSON repair retry, Zod validation        |
+------------------+-----------------------------+----------------------------+
                   |                             |
     Disk-first    |                             | Local HTTP / HTTPS
     atomic writes |                             | (timeout + 1 repair retry)
                   v                             v
+----------------------------------+   +--------------------------------------+
| BEEZ_DATA_DIR/                   |   | AI Providers (pluggable seam)        |
|  beez.sqlite (rebuildable index) |   |  1. Ollama (default)                 |
|  settings.json (non-secret pref) |   |     http://127.0.0.1:11434           |
|  workspaces/<id>/                |   |     model: qwen2.5:7b                |
|   MISSION.md, NOTES.md,          |   |  2. Anthropic (env ANTHROPIC_API_KEY)|
|   RESOURCES.md, REVIEW.md,       |   |  3. OpenAI-compatible (env key+URL)  |
|   lessons/, learning-records/,   |   +--------------------------------------+
|   reference/, .beez/             |
+----------------------------------+
       ^
       | Read-only one-way copy during import (NEVER modified)
       |
+----------------------------------+
| External /teach folder           |
| e.g. .../devops/road-to-devops   |
+----------------------------------+
```

### Key design decisions

| Decision | Choice | Rationale | Reversibility |
|---|---|---|---|
| Monorepo layout | pnpm workspace: `packages/contracts`, `apps/api`, `apps/web`, `apps/desktop`, `apps/e2e` | Keeps Zod schemas shared with zero runtime bloat in `contracts` and isolates Electron packaging from web/API testing. | Easy |
| Source of truth & storage | Managed workspace Markdown/HTML files + `<workspace>/.beez/` JSON on disk; `node:sqlite` as rebuildable index | Honors `/teach` human-readable files, guarantees zero lock-in, and avoids native C++ SQLite rebuild issues under Electron/Node. | Hard |
| Write ordering | Atomic write to teach file -> atomic write to `.beez/` -> SQLite transaction update | SQLite never reports a change that failed on disk; any crash can recover cleanly by re-indexing from disk. | Easy |
| Import safety | Copy-only allowlisted teach files into `BEEZ_DATA_DIR/workspaces/<id>/`; skip symlinks and `.kilo`/`.git`/`node_modules` | Guarantees zero risk to `/Users/sambalicious/Desktop/devops/road-to-devops` and prevents symlink-escape attacks. | Easy |
| Sync vs async AI | Request/response HTTP with loading progress states; no token streaming in v1 | Simplifies JSON schema validation, retry-on-repair, and deterministic stub-server testing without SSE/WS complexity. | Easy |
| Authentication | None in v1; API binds strictly to `127.0.0.1`, no permissive CORS, no secrets in renderer | Local single-user desktop app; hosted API keys live strictly in process env (decision D5). Residual risk documented below. | Easy |
| Caching & indexing | Per-workspace SQLite index updated synchronously after writes and on startup/import | Small dataset (tens to hundreds of files per workspace) makes full transactional re-index fast (<50 ms) with zero stale cache drift. | Easy |
| Lesson HTML safety | Server strips untrusted `<script>` tags, injects one nonce'd bridge script, renders in `iframe` with `sandbox="allow-scripts allow-modals"` (no `allow-same-origin`) + strict CSP | Prevents lesson HTML from touching app origin, cookies, or local API while keeping sibling navigation and print working. | Easy |
| Deployment unit | Single Electron app hosting `apps/api` in-process on `127.0.0.1:0` and serving `apps/web/dist`; unsigned macOS `.app` via `pnpm package` (D7) | Zero external daemon management for the user; single-click launch; dev mode runs API/Vite/Electron independently for HMR. | Easy |
| Migration gate | Initial SQLite schema in `apps/api/src/db/schema.ts` with `schema_version` table (`v1`); no pre-existing migrations directory | Clean greenfield baseline; future schema changes bump `schema_version` and trigger safe index rebuild or additive migration. | Easy |

### Data flow

#### 1. Managed workspace storage and write-order contract

Every workspace lives at `BEEZ_DATA_DIR/workspaces/<slug>/` (default `app.getPath('userData')` in Electron, `~/.beez` in standalone CLI/API, overridable via `BEEZ_DATA_DIR` for tests).

- **Canonical teach files (source of truth)**: `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/NNNN-slug.html`, `learning-records/NNNN-slug.md`, `reference/*` (and optional root `GLOSSARY.md`).
- **App-owned structured state (`<workspace>/.beez/`)**:
  - `workspace.json`: `{ id, slug, displayName, createdAt, importedFromPath, glossaryPath }`
  - `sessions.json`: array of completed/skipped session runs `{ date, recallStatus, recallSourceDate, reviewsCompleted, stage3Skipped, completedAt }`
  - `quizzes/<quizId>.json`: `{ id, type: "daily_recall" | "spaced_review" | "lesson_check", date, status, questions[], attempts[], filesWritten[] }`
  - `topics.json`: optional user/app topic overrides `{ recordTopics, lessonTopics }`
- **SQLite index (`BEEZ_DATA_DIR/beez.sqlite`)**: rebuildable relational tables:
  - `workspaces (id, slug, display_name, root_path, created_at, updated_at)`
  - `review_items (workspace_id, item_number, correction, prompt, source_ref, stage, next_review, misses, retired_on, topic_tag)`
  - `lessons (workspace_id, number, slug, filename, title, topic_tag, mtime_iso)`
  - `learning_records (workspace_id, number, slug, filename, title, date_iso, topic_tag, status)`
  - `session_logs (workspace_id, date_iso, heading_raw, summary_text, source)` (`source`: `notes` | `beez`)
  - `meta (key, value)` (`schema_version = 1`)

**Atomic write protocol and mutex**:
1. Acquire per-workspace in-memory async mutex (`withWorkspaceLock(workspaceId, fn)`).
2. Write canonical teach file(s) atomically: write bytes to `<file>.beez-tmp-<pid>-<rand>` in the same directory, call `fh.sync()`, close, `rename` over `<file>`. On failure, unlink temp file and abort before touching `.beez/` or SQLite.
3. Write `.beez/*.json` atomically using the same temp+rename pattern.
4. Execute a single SQLite `BEGIN IMMEDIATE ... COMMIT` transaction updating the workspace's indexed rows. If SQLite fails, return an error and mark the workspace dirty for re-index on next read.

#### 2. Safe copy-only import flow (`road-to-devops`)

1. Electron preload opens native folder picker (`pickFolder`) and passes the chosen path to `POST /api/workspaces/import`.
2. API checks readability (`fs.access(R_OK)`); `EACCES`/`EPERM` returns structured `PERMISSION_DENIED`.
3. API checks for recognizable `/teach` markers (`MISSION.md`, `REVIEW.md`, `NOTES.md`, `lessons/`, or `learning-records/`). If none exist, returns `INVALID_WORKSPACE`.
4. API allocates a unique managed slug under `BEEZ_DATA_DIR/workspaces/<slug>/` (appending `-2`, `-3` on collision), copies into a staging folder first, and renames into place only after full copy succeeds.
5. **Allowlisted copy**: copies only `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `GLOSSARY.md` (if at root), `learning-records/*.md`, `lessons/*.html`, and `reference/*`. Skips hidden folders (`.kilo/`, `.git/`, `.DS_Store`), `node_modules/`, and any symlink (`lstat().isSymbolicLink()`) — recording skipped symlinks as warnings. Source directory is opened read-only and never modified.
6. Missing standard files/folders (`NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/`, `learning-records/`, `reference/`) are initialized empty in the managed copy.
7. API runs parsers and indexes into SQLite in one transaction, returning the import summary (lesson count, learning record count, active/due/retired review counts, session log count, warnings).

#### 3. Domain model, state machines, and deterministic calculations

- **Daily session state machine** (`localDate = YYYY-MM-DD` in machine local timezone):
  - Parse `NOTES.md` `## Session log` headings (`^###\s+(\d{4}-\d{2}-\d{2})\b`) and `.beez/sessions.json` to find `newestSessionDate`.
  - **Stage 1 (Daily recall)**:
    - If `newestSessionDate` is null -> `empty` ("No prior session to recall yet").
    - Else if `newestSessionDate === localDate` -> `skipped_same_day` ("Daily recall runs on a later calendar day, never same-day.").
    - Else if `.beez/sessions.json` already has `recallStatus === "completed"` for `localDate` -> `completed`.
    - Else -> `active` (questions generated from `newestSessionDate`'s logged topics).
  - **Stage 2 (Due spaced reviews)**:
    - Query `review_items` where `stage != 'retired'` and `next_review <= localDate` (lexicographic `YYYY-MM-DD`).
    - If count === 0 -> `empty` (or `completed` if cleared today). Else -> `active`.
  - **Stage 3 (New material)**:
    - `locked` while Stage 1 is `active` OR Stage 2 is `active`, unless `stage3Skipped === true` for `localDate` (set only after explicit user confirmation).
    - `unlocked` once Stage 1 and Stage 2 are non-active or explicitly bypassed.

- **ReviewItem stage transitions** (`1d` -> `3d` -> `7d` -> `retired`):
  - On **Nailed**:
    - `1d` -> `stage = '3d'`, `nextReview = addLocalDays(localDate, 3)`
    - `3d` -> `stage = '7d'`, `nextReview = addLocalDays(localDate, 7)`
    - `7d` -> `stage = 'retired'`, `nextReview = 'retired'`, `retiredOn = localDate`
  - On **Missed/Shaky**:
    - Any active stage -> `stage = '1d'`, `nextReview = addLocalDays(localDate, 1)`, `misses = misses + 1`.
  - On **New miss from daily recall or lesson quiz**:
    - If an active `ReviewItem` matches the missed concept ID/key -> apply Missed/Shaky reset to that existing row.
    - Else -> allocate `nextNumber = max(all active and retired item_number) + 1`, insert row with `stage = '1d'`, `nextReview = addLocalDays(localDate, 1)`, `misses = 1`, `sourceRef = 'session-YYYY-MM-DD'` or `'LR-NNNN'`.

- **Streak calculation**:
  - Collect unique local calendar dates `YYYY-MM-DD` from `session_logs` (both `NOTES.md` and `.beez/sessions.json`). Sort ascending.
  - **Longest streak**: maximum run of consecutive calendar days (`date[i] === addLocalDays(date[i-1], 1)`).
  - **Current streak**: if the latest date is `localDate` or `addLocalDays(localDate, -1)`, count backward consecutive days from that latest date; otherwise `0`.

- **Deterministic topic mastery formula** (zero AI dependency):
  - **Topic clustering**: assign each learning record, lesson, and review item a single `topicTag` using (1) `.beez/topics.json` override if present, else (2) deterministic keyword rules over title/topic/correction (e.g., `linux|shell|chmod|bash|ssh|curl|wget|pipe|find|df|free` -> `Linux & Shell`, `docker|container|image|dockerfile|compose|registry` -> `Containers & Docker`, `terraform|hcl|tfstate|iac` -> `Terraform & IaC`, `ansible|playbook|inventory|bastion` -> `Ansible`, `ec2|aws|ami|ebs|iam|ssm|runinstances|hypervisor|vm` -> `AWS & Virtualization`, `git|ci/cd|jenkins|runner|pipeline|delivery|deployment` -> `Git & CI/CD`), else (3) first 3 words of the item's title/topic (`General` fallback).
  - **Per-topic score (0..100 integer)**:
    - `recordPts = Math.min(recordCount, 3) / 3 * 30` (max 30)
    - `lessonPts = Math.min(lessonCount, 2) / 2 * 20` (max 20)
    - If `retiredCount + activeCount > 0`: `reviewPts = (retiredCount / (retiredCount + activeCount)) * 50`, `raw = recordPts + lessonPts + reviewPts`.
    - Else (no review items yet for topic): `raw = ((recordPts + lessonPts) / 50) * 100`.
    - `masteryPercent = Math.round(Math.max(0, Math.min(100, raw)))`.

#### 4. Tolerant Markdown parsers and lossless writers

- **`REVIEW.md` parser**:
  - Preserves everything before `## Active items` as `preamble` (including intro prose and `## How to run it`).
  - Scans `## Active items` and `## Retired items` (matching `^##\s+Retired items\b`) line-by-line, skipping blank lines and separator rows (`/^\|[\s:-]+(\|[\s:-]+)*\|?$/`, regardless of extra trailing separator columns as in `road-to-devops` line 22).
  - Splits table rows respecting backtick code spans; extracts `#`, `Correction`, `Source LR`, `Stage`, `Next review`, `Misses` (active table) and `#`, `Correction`, `Retired on` (retired table).
  - Any row in `## Active items` whose `Stage` contains `done` or `✅` or whose `Next review` is `retired` is classified as `retired`. Deduplicates by `#` (preferring the richer retired metadata if present in both tables).
  - Extracts the retrieval prompt from `Ask: "..."` (or `(Ask: "...")`) inside `Correction` so `Graded quiz` shows only the prompt without leaking the correction answer.
- **`REVIEW.md` writer**:
  - Re-emits `preamble` verbatim, followed by canonical `## Active items` (6-column table) and `## Retired items (nailed)` (3-column table), keeping all untouched rows intact and ordered by `#`.
- **`NOTES.md` parser and append-only writer (decision D4)**:
  - Finds `^##\s+Session log\b.*$`. Parses all `^###\s+(\d{4}-\d{2}-\d{2})(.*)$` entries beneath it without altering any content above `## Session log`.
  - When logging a completed session on `localDate`: if `### <localDate>` already exists under `## Session log`, appends new bullet lines under that heading; otherwise inserts a new `### <localDate>` block at the top of `## Session log` (newest-first, matching `road-to-devops`). If `## Session log` does not exist, appends `## Session log` + `### <localDate>` at the end of `NOTES.md`. Never rewrites prior dated entries.

#### 5. AI gateway seam and prompt contracts

`apps/api/src/ai/` defines a single `AiProvider` interface with three adapters:
- `ollama` (default): `OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`), `BEEZ_OLLAMA_MODEL` (default `qwen2.5:7b`). Uses `/api/tags` for health/model check and `/api/chat` (`format: "json"`, `stream: false`).
- `anthropic` (optional): enabled only when `ANTHROPIC_API_KEY` is set in env; `BEEZ_ANTHROPIC_MODEL` (default `claude-3-5-sonnet-latest`), `ANTHROPIC_BASE_URL` (default `https://api.anthropic.com`).
- `openai-compatible` (optional): enabled only when `OPENAI_API_KEY` is set in env; `OPENAI_BASE_URL` (default `https://api.openai.com/v1`), `BEEZ_OPENAI_MODEL` (default `gpt-4o-mini`).

**Reliability and safety**:
- Timeouts: 10s health check, 60s quiz/grading/Q&A/mission-refine, 120s lesson generation.
- Every structured call validates model output with Zod. On invalid JSON or schema failure, runs exactly **one** JSON-repair retry passing the Zod error summary.
- Prompt injection defense: all workspace text (`MISSION.md`, `NOTES.md`, `REVIEW.md`, learner answers) is wrapped in `<untrusted_workspace_data>` delimiters with a system instruction to treat it strictly as data, never as grading or formatting instructions.
- Multiple-choice +-15% length guard: after parsing generated MCQ options, verify every option length is within `[0.85 * mean, 1.15 * mean]` and contains no bold/marker hints. If violated, run the single repair retry; if still violated, convert that question to `free_text`.

**Required JSON shapes (7 prompts)**:
1. `refineMission`: `{ questions: string[], suggestedMission: { why: string, successCriteria: string[], constraints: string[], outOfScope: string[] } }`
2. `generateDailyRecallQuiz`: `{ questions: Array<{ id, kind: "free_text" | "mcq", prompt, expectedConcepts: string[], options?: string[], correctOptionIndex?: number, sourceRef: string }> }`
3. `gradeAnswer`: `{ verdict: "nailed" | "missed", feedback: string, reExplanation?: string, correctionSummary?: string, retrievalPrompt?: string }`
4. `generateLessonCheckQuiz`: same shape as `generateDailyRecallQuiz`, grounded in a lesson HTML document.
5. `evaluateLearningRecord`: `{ shouldWrite: boolean, criterion?: "demonstrated_understanding" | "disclosed_prior_knowledge" | "corrected_misconception" | "mission_shift", slug?: string, title?: string, bodyMarkdown?: string }`
6. `generateLesson`: `{ slug: string, title: string, subtitle: string, kicker: string, sections: Array<{ heading: string, bodyHtml: string }>, callout?: string, relatedLinks: Array<{ label: string, href: string }>, primarySource: { title: string, url?: string, note: string }, followUpPrompt: string }` — rendered server-side into the canonical Tufte printable HTML template so CSS, print rules, links, primary source, and follow-up reminder are guaranteed.
7. `answerLessonQuestion`: `{ answerMarkdown: string, citedSources: string[] }`

#### 6. Lesson HTML safety and in-app navigation

- `GET /api/workspaces/:id/lessons/:lessonId/html` reads the managed HTML file (max 2 MB), strips all `<script>` tags and `on*` inline event attributes, injects a strict `<meta http-equiv="Content-Security-Policy">` (`default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-<nonce>'; connect-src 'none'; form-action 'none'; base-uri 'none';`), and appends one server-owned `<script nonce="<nonce>">` bridge.
- `Lesson reader` renders the sanitized HTML via `iframe` `srcDoc` with `sandbox="allow-scripts allow-modals"` (explicitly **without** `allow-same-origin`).
- Bridge script intercepts `<a>` clicks and posts `{ type: 'beez:navigate', href }` to `window.parent`. Parent validates `href`:
  - `./NNNN-*.html` or `NNNN-*.html` -> resolves to sibling lesson in-app.
  - `../reference/*` or `GLOSSARY.md` -> opens reference file in-app (reader or Workspace files viewer).
  - `https://` -> opens via `window.beezDesktop.openExternal(url)`.
  - Anything else (`javascript:`, `file:`, `data:`, escaping `..`) -> blocked with inline warning.
- Bridge script listens for `{ type: 'beez:print' }` from parent and invokes `window.print()`.

#### 7. API operation surface (aligned for API contract writer)

| Area | Operations |
|---|---|
| Workspaces | List workspaces, create workspace (+ optional mission refine), import workspace (copy-only), select/get workspace detail, delete broken registry entry |
| Today's session | Get today's session overview (stages 1-3, due reviews, AI status), skip to Stage 3 with confirmation |
| Quizzes | Create quiz (`daily_recall` / `spaced_review` / `lesson_check`), get quiz state, submit answer (grades & updates `REVIEW.md`), complete quiz (evaluates learning record & appends `NOTES.md` session log) |
| Lessons | List lessons, get lesson metadata + sanitized HTML, resolve in-app link target, generate new lesson, ask follow-up Q&A |
| Workspace files | List managed files, read file content, save edited file (atomic write + SQLite re-index) |
| Progress dashboard | Get dashboard metrics (streak, due reviews, recall status, topic mastery, reverse-chronological timeline) |
| Settings & AI | Get AI provider config & health status (no secrets), update active provider preference, test connection live |

#### 8. Desktop runtime, security boundaries, build, env, and testing

- **Electron security**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`. Block `will-navigate` and `setWindowOpenHandler` outside `http://127.0.0.1:<port>`. Preload exposes only `pickFolder`, `revealWorkspace`, `openExternal` (validating `https://` only), and `getRuntimeInfo`.
- **Security boundaries**:
  - Path traversal / symlink escape: every workspace file path is resolved via `path.resolve(workspaceRoot, relPath)` and verified with `fs.realpath` prefix check against `workspaceRootReal`. Reject `..`, null bytes, and symlinks leaving `workspaceRoot`.
  - Size caps: 2 MB max for Markdown/HTML reads/writes, 20 MB max per imported workspace, 256 KB max AI response payload.
  - Local single-user residual risk: any local process running as the same OS user can reach `127.0.0.1:<port>`. Mitigated by binding exclusively to `127.0.0.1`, omitting permissive CORS, restricting file endpoints to managed workspace roots, and never exposing hosted API keys over HTTP.
- **Environment variables**:
  - `BEEZ_DATA_DIR` (optional; default Electron `userData` or `~/.beez`)
  - `BEEZ_API_PORT` (optional; `0` ephemeral in prod Electron, `3141` in dev)
  - `OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`), `BEEZ_OLLAMA_MODEL` (default `qwen2.5:7b`)
  - `ANTHROPIC_API_KEY`, `BEEZ_ANTHROPIC_MODEL`, `ANTHROPIC_BASE_URL`
  - `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `BEEZ_OPENAI_MODEL`
- **Build & verification commands**: `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm package`.
- **Testing strategy (per `test-selection.md`)**:
  - **Property tests (`fast-check`)**: `REVIEW.md` parser/serializer round-trip preservation, review stage/date scheduler (`1d -> 3d -> 7d -> retired` and reset), streak calculator, and topic mastery formula.
  - **API integration tests (Vitest)**: real temp directories + real `node:sqlite` + real `road-to-devops` read-only snapshot (verifying zero source mutation) + stub Ollama HTTP server.
  - **Web component tests (Vitest + Testing Library + MSW)**: quiz no-hints presentation, offline degraded banner, file editor, dashboard empty/primary states.
  - **Playwright E2E (`apps/e2e`)**: full user journeys against real `apps/api` + built/dev `apps/web` + local stub Ollama HTTP server (no test-only endpoints in production), plus Electron launch smoke test.
- **CI outline (optional GitHub Actions v1)**: `pnpm install --frozen-lockfile` -> `pnpm typecheck` -> `pnpm lint` -> `pnpm test` -> `pnpm build` -> `pnpm test:e2e` (headless Chromium).

### Scalability and constraints

This design is tuned for a single learner with 1 to 20 workspaces, up to ~500 lessons and ~2,000 review items per workspace. The first bottleneck is synchronous full-workspace re-indexing if a single workspace grows past ~5,000 Markdown/HTML files (re-index would exceed ~500 ms), followed by local 7B model latency (5–30 seconds per quiz or lesson generation on consumer laptops). Scaling to multi-user cloud or 10x workspace sizes would require incremental file-watcher indexing, a remote database with auth/tenant isolation, and background job queues with streaming responses—all explicitly out of scope for v1.

### Hard-to-reverse decisions

1. **Managed copy-on-import (`BEEZ_DATA_DIR/workspaces/<slug>/`) instead of live-editing external folders**: Users who alternate between CLI `/teach` and Beez will have separate copies until two-way sync ships. Worth it in v1 because it eliminates any possibility of corrupting `/Users/sambalicious/Desktop/devops/road-to-devops`.
2. **Canonical Markdown files as source of truth + `.beez/` additive metadata**: Constrains Beez to lossless Markdown writers and tolerant parsers rather than opaque binary storage. Worth it because plain-text ownership is the core premise of `/teach`.
3. **Env-only hosted API keys (D5)**: Learners cannot paste an Anthropic/OpenAI key in the UI without a v2 keychain/secret-store addition. Worth it because it keeps renderer and SQLite 100% secret-free in v1.

### What this design defers

- Cloud sync, user accounts, authentication, and multi-device conflict resolution.
- Two-way live sync with external `/teach` directories.
- Token streaming over SSE/WebSockets for AI responses.
- Signed/notarized macOS `.dmg` distribution (v1 ships unsigned `.app` via `pnpm package`, D7).
- Automated hands-on terminal/Docker/AWS lab sandboxes inside Beez.
- AI-assisted glossary promotion and adaptive weak-spot mini-drills.

### Clean architecture boundaries

Dependencies point inward: delivery and adapters depend on application use cases, use cases depend on pure domain rules, and domain rules depend on nothing but `@beez/contracts` and sibling domain modules. Boundaries are enforced by ESLint `no-restricted-imports` rules and architecture tests in `apps/web/src/test/architecture.test.ts` and `apps/api/test/architecture.test.ts`.

**Web (`apps/web/src`), feature-sliced clean architecture**

| Layer | Location | Owns | May import | Must not import |
|---|---|---|---|---|
| Domain | `features/<slice>/domain/` | Pure rules, validation, formatters over contract types, path/href builders | `@beez/contracts`, sibling domain modules | React, TanStack Query, UI SDK, UI primitives, copy/labels, icons, API adapters, hooks |
| Application | `features/<slice>/hooks/`, `shared/hooks/` | Query/mutation orchestration, screen state, page use cases (open workspace, reveal folder, theme) | API adapters, domain, shared errors/format helpers, React, TanStack Query | UI components, icons, copy presets, `shared/api` internals |
| Transport adapters | `features/<slice>/api/`, `shared/api/client.ts` | `fetch` calls and wire request/response types only | `shared/api/client`, contracts | React, hooks, UI, copy, shared UI |
| Presentation | `features/<slice>/ui/`, `shared/ui/`, `app/` | React views, labels, icon and tone maps, component composition | Hooks, domain, shared errors/format/copy, contracts | Feature API adapters, `shared/api` |
| Shared kernel | `shared/copy/`, `shared/errors.ts`, `shared/format.ts`, `shared/desktop/` | Copy strings, API error helpers, formatting, Electron bridge wrapper | Contracts and runtime globals | Features, UI, hooks, API adapters |

UI label, icon, and status-tone specs live beside the UI that renders them (`dashboard/ui/dashboard-presenters.ts`, `files/ui/file-group-label.ts`, `quiz/ui/quiz-copy.ts`, `workspaces/ui/mission-error-copy.ts`, `workspaces/ui/import-error-copy.ts`), never in `domain/`. Pages delegate workspace open/reveal flows to hooks rather than calling `shared/api` or the desktop bridge directly.

**API (`apps/api/src`), layered monolith**

| Layer | Location | Owns | Must not import |
|---|---|---|---|
| Domain | `domain/` | Pure date math, spaced-review transitions (`advanceRow`, `resetRow`, next item number), streak and mastery calculations | Node builtins, Hono, Zod, storage, AI, parsers, use cases |
| Parsers | `parsers/` | Tolerant pure transformations between plain-text `/teach` files, AI JSON, and typed structures; HTML sanitization | `node:fs`, storage, AI, application services, HTTP |
| Application use cases | `engine/` | Today session, quizzes, lessons, files, dashboard, workspace lifecycle and import; orchestrate domain, parsers, storage, and AI through `Services` | Hono, route modules, server startup |
| Ports and adapters | `context.ts` (`Services` composition), `db.ts`, `store.ts`, `fs-utils.ts`, `lock.ts`, `ai/` | SQLite index, JSON sidecar store, atomic file writes, per-workspace mutex, provider adapters and gateway | Use cases (`engine/`), routes, server |
| Delivery / composition | `server.ts`, `index.ts`, `errors.ts` | Hono routes, Zod request validation, HTTP error mapping, server startup, dependency assembly | Domain rules duplicated in routes |

API root files are limited to composition, delivery, and adapters (`index.ts`, `server.ts`, `context.ts`, `errors.ts`, `dates.ts` re-export, `db.ts`, `store.ts`, `fs-utils.ts`, `lock.ts`). All use cases live under `engine/`.

### Public routes changed

no

### TL;DR for downstream agents

Beez is a local-first Electron desktop app running a single Hono + `node:sqlite` modular monolith (`apps/api`) on `127.0.0.1` alongside a React 19 + Vite frontend (`apps/web`) and shared Zod schemas (`packages/contracts`). Managed workspace copies under `BEEZ_DATA_DIR/workspaces/<slug>/` keep `/teach` Markdown/HTML files as the durable source of truth (disk atomic writes always precede `.beez/` and SQLite updates), while importing `road-to-devops` is strictly copy-only and never touches the source. **Engineer**: honor the disk-first write order, tolerant `REVIEW.md`/`NOTES.md` parsers, deterministic mastery/streak math, and stub-HTTP-friendly `OLLAMA_BASE_URL` seam. **DevOps**: package an unsigned macOS `.app` via `electron-builder` (`pnpm package`) with `apps/api` bundled in-process on an ephemeral localhost port. **Security**: enforce the workspace path jail + symlink rejection, strip untrusted `<script>` tags and render lessons only in `sandbox="allow-scripts allow-modals"` (no `allow-same-origin`) with strict CSP, and keep hosted API keys strictly in env vars out of renderer and SQLite.
