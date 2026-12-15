### UX flows

1. **First launch and workspace setup (S1, S2)**
   - **Happy path (import)**: Learner launches Beez with zero workspaces -> `Workspace hub` empty state -> clicks `Import existing workspace` -> Electron native folder picker opens -> selects `/Users/sambalicious/Desktop/devops/road-to-devops` -> loading state copies allowlisted `/teach` files -> `success` summary panel shows lesson/record/review/session counts -> learner clicks `Open Today's session`.
   - **Happy path (create)**: Learner clicks `Create workspace` -> fills Name, Why, Success looks like, Constraints, Out of scope -> optionally clicks `Refine mission with AI` -> reviews suggestions -> clicks `Save workspace` -> workspace initializes and opens.
   - **Most common failure paths**: Selected folder lacks OS read permission -> `permission` alert panel with OS folder-access guidance; selected folder has no `/teach` files -> `error` alert panel naming required files; AI offline during mission refine -> inline warning while `Save workspace` stays enabled.
   - **Prerequisites**: Local desktop app (no login/auth); read permission on source folder for import.

2. **Daily learning loop and spaced review (S3, S4, S5)**
   - **Happy path**: Learner opens `Today's session` -> Stage 1 (Daily recall of previous calendar day) is active -> clicks `Start daily recall` -> enters `Graded quiz` -> answers each no-hints question -> receives immediate `Nailed` or `Missed/Shaky` verdict + grounded re-explanation on miss -> completes quiz -> sees file-update summary (`REVIEW.md`, `NOTES.md`, optional `learning-records/NNNN-slug.md`) -> returns to `Today's session` -> Stage 2 (Due `REVIEW.md` items) is active -> completes due reviews one-by-one -> Stage 3 (New material) unlocks -> opens or generates a lesson.
   - **Most common failure paths**: Newest session log is today -> Stage 1 shows `Skipped` (same-day rule) and focus advances to Stage 2/3; Ollama stopped -> degraded-mode banner appears, quiz buttons disable with explanation, due reviews and existing lessons remain readable; AI grading times out -> inline error panel with `Try again` preserving typed answer.
   - **Prerequisites**: Active managed workspace.

3. **Lesson reading, generation, and AI Q&A (S6)**
   - **Happy path**: Learner opens `Lesson library & generator` -> selects an existing lesson -> `Lesson reader` opens sandboxed HTML -> clicks relative link to sibling lesson or glossary -> navigates in-app -> clicks `Print / Export PDF` or opens `Ask teacher` Q&A drawer -> asks grounded follow-up question. To create a new lesson, learner enters optional topic focus (or leaves blank for ZPD auto-select) -> clicks `Generate lesson` -> loading progress -> saved as next `lessons/NNNN-slug.html` and opens in `Lesson reader`.
   - **Most common failure paths**: AI generation fails or times out -> inline error panel with `Try again` and zero partial files written; missing lesson ID -> error state with link back to library; unsafe link inside lesson HTML -> blocked with inline warning.
   - **Prerequisites**: Active managed workspace; reachable AI provider for generation and Q&A only.

4. **Progress review, file editing, and AI configuration (S7, S8)**
   - **Happy path**: Learner opens `Progress dashboard` -> sees streak, due reviews, pending recall, topic mastery, and reverse-chronological timeline -> clicks due reviews card -> jumps straight to `Today's session`. Learner opens `Workspace files & review tracker` -> selects `MISSION.md` or `REVIEW.md` -> edits and clicks `Save` -> atomic disk write + SQLite re-index -> toast confirms save. Learner opens `AI & app settings` -> inspects active Ollama or env-configured hosted provider -> clicks `Test connection` -> sees reachable status and latency.
   - **Most common failure paths**: Unconfigured hosted provider selected -> disabled with `.env` instructions; malformed `REVIEW.md` saved -> saves raw Markdown to disk and shows non-blocking parse warning; API load error -> inline alert panel with `Try again`.
   - **Prerequisites**: Active managed workspace for dashboard/files; none for settings.

### References

> **Mobbin research (lead, 2026-12-15):** The consolidated planning session could not load the Mobbin tools, so the lead ran the research directly before contract handoff: 7 Mobbin web screen searches, 33 screens reviewed. The links below are real Mobbin results and the adopt/reject decisions were applied to the blueprints, feedback matrix, and copy deck. Line icons in the study surfaces and the quiet status-first hierarchy are the main adopted shifts from these references.

| Screen | Reference (Mobbin) | Adopt | Reject |
|---|---|---|---|
| Workspace hub | [Arcade — Create a new workspace](https://mobbin.com/screens/479c2b9c-9852-43fa-85a9-024e7ace70d4), [Grain — Name your workspace](https://mobbin.com/screens/8936a03b-f1c2-4140-b86a-e81cb0ebe55f), [Uxcel — Home sidebar](https://mobbin.com/screens/de53d532-f4ae-4d3a-a132-c601b845704b) | Centered single-column create form with visible labels and one primary action; persistent left workspace/sidebar frame from Uxcel | Public URL/slug field, team seats, invite prompts, in-product upgrade banners, Sketch's multi-section setup page |
| Today's session | [Babbel — Learning plan](https://mobbin.com/screens/a422a982-e18c-4b0a-9827-3edf3ddad400), [Uxcel — Continue learning](https://mobbin.com/screens/de53d532-f4ae-4d3a-a132-c601b845704b), [Codecademy — Follow your progress](https://mobbin.com/screens/1c9ca0fe-bb9a-4753-b41d-c4ef4f3a375c) | Ordered vertical plan with an explicit action on every row; visible progress bar; current stage reads as the next move, settled stages stay quiet | XP/league widgets, streak-fire gamification, promo carousels, multi-course noise |
| Graded quiz | [Canva — Design School quiz](https://mobbin.com/screens/37c478ff-1605-467c-9ddb-098aafc59d2d), [Gemini Notebook — Flashcards](https://mobbin.com/screens/dede2d43-2ea2-4b92-a227-98ee7db182ac), [Kajabi — Quiz builder](https://mobbin.com/screens/f4cae8cc-1685-4f0a-8d1e-7e0b397d4d78) | One question at a time, numbered progress, full-width selectable answer cards, immediate post-submit feedback panel, calm single-card focus | Media-heavy side-by-side split, "peek answer" gradient affordance, quiz-authoring chrome, publishing status controls |
| Lesson library & generator | [Circle — Learn Everyday course content](https://mobbin.com/screens/afde5712-b2c0-4fc1-be7b-4ac42446d642), [Babbel — Learning plan rows](https://mobbin.com/screens/a422a982-e18c-4b0a-9827-3edf3ddad400) | Compact numbered rows with title, status, and duration/date metadata; generator bar above the list; clear per-row action | Nested accordion course sections, cover-image grids that hide lesson numbers, community feed panes |
| Lesson reader | [Matter — Article reader with notebook pane](https://mobbin.com/screens/0ace1526-12c5-4a54-b135-e7d525e8c363), [Hashnode — Article with table of contents](https://mobbin.com/screens/e6c71473-167b-4a23-91ab-b2727852b8ef), [Superhuman Docs — AI side panel](https://mobbin.com/screens/52ca94a1-18f4-4beb-8ed7-1e0793f36b98) | Generous reading column, narrow right-side pane for notes and teacher Q&A, inline composer at the bottom of the pane, quiet metadata row | Table of contents as a large card before the content, author/hero chrome, requiring highlighted text before a question can be asked, full-height sidebars with multiple competing tools |
| Progress dashboard | [Codecademy — Follow your progress](https://mobbin.com/screens/1c9ca0fe-bb9a-4753-b41d-c4ef4f3a375c), [Grammarly — Writing progress metrics](https://mobbin.com/screens/bfd34564-42db-415e-9b66-e51ca6b32fb7), [Unity Learn — Activity progress bars](https://mobbin.com/screens/90e21642-8418-4035-a9d7-336a1fff4eb3) | Horizontal progress bars with exact counts and percentages; compact metric cards; tabular numbers; one dominant progress story per view | XP levels, badges, leaderboards, dark neon dashboards, multi-axis charts |
| Workspace files & review tracker | [Craft — Document editor with table of contents](https://mobbin.com/screens/2eed49ad-a75e-4ea2-9bc8-782c14bdee2d), [Semrush — Split-pane content editor](https://mobbin.com/screens/b49a82b8-6a1c-476a-a8e3-95626a2e96c5) | Narrow file list, calm editor pane, visible document metadata, explicit save state | Rich-text toolbars, AI rewrite panels, SEO scores, multi-tab IDE chrome, auto-save without re-index feedback |
| AI & app settings | [Twenty — AI settings](https://mobbin.com/screens/1d6ceb31-c5ac-47da-9822-f81bbac13093), [Google AI Studio — Run settings](https://mobbin.com/screens/bf2e395f-3037-4ee3-a4fc-07263eceab97), [Cofounder — AI settings](https://mobbin.com/screens/37801342-be92-4580-a24e-81e6c9f35b3a) | Single-column grouped status cards, read-only provider/model rows, explicit test/check action with visible result, environment-key guidance in helper text | API key text inputs saved in the app (prohibited by D5), model marketplace pickers, billing/plan upsells, long prompt-template editors |

### Screen blueprints

#### App shell (new product — marked for product-owner approval)

- **Desktop (1280px)**: Persistent `240px` left sidebar (`--surface-subtle`) with active workspace switcher at top, 5 navigation items (`Today's session`, `Lesson library`, `Progress`, `Workspace files`, `Settings`), and global AI status pill at bottom (`AI ready` / `AI offline`). Main pane (`--surface`) hosts the active screen (`max-width: 960px` centered).
- **Mobile (375px)**: `56px` top bar with menu button (opens slide-over navigation drawer), active workspace name, and compact AI status icon/pill.

#### 1. Workspace hub (`S1`, `S2` — states: `primary`, `empty`, `loading`, `error`, `success`, `permission`)

- **Goal**: Switch between managed `/teach` workspaces, create a new workspace with a mission, or safely copy-import an existing folder.
- **Primary action**: `Create workspace` (with `Import existing workspace` as secondary button in header; both equally prominent in `empty` state).
- **Reading order**: `hub.header.title` -> `hub.action.create` / `hub.action.import` -> `hub.status.feedback` (when `success`, `error`, or `permission`) -> `hub.list.card` (workspace cards or `hub.empty.heading` + `hub.empty.body` or `hub.loading.skeleton`).
- **Disclosure**: Create workspace modal (`Mission form` with optional `Refine mission with AI` panel); `Remove broken entry` confirmation dialog when a managed directory is missing.
- **Wireframe (375px)**:
```text
+-----------------------------------+
| [=] Beez               [AI ready] |
+-----------------------------------+
| Workspaces                        |
| [ Create workspace ]              |
| [ Import existing workspace ]     |
|                                   |
| [Success/Error/Permission panel]  |
|                                   |
| +-------------------------------+ |
| | road-to-devops       [Active] | |
| | 10 lessons · 10 due · 18 LR   | |
| | Last session: 2026-08-16      | |
| +-------------------------------+ |
| +-------------------------------+ |
| | Rust CLI                      | |
| | 0 lessons · 0 due · 0 LR      | |
| | No sessions yet               | |
| +-------------------------------+ |
+-----------------------------------+
```
- **Wireframe (1280px)**:
```text
+------------------+--------------------------------------------------------+
| Beez             | Workspaces         [Import existing] [Create workspace]|
| [road-to-devops] |--------------------------------------------------------|
|                  | [Optional import summary / error / permission panel]   |
| > Workspaces     |                                                        |
|   Today's session| +-------------------------+ +------------------------+ |
|   Lessons        | | road-to-devops [Active] | | Rust CLI               | |
|   Progress       | | 10 lessons · 18 records | | 0 lessons · 0 records  | |
|   Files & review | | 10 due · 15 retired     | | 0 due · 0 retired      | |
|   Settings       | | Last: 2026-08-16        | | No sessions yet        | |
|                  | +-------------------------+ +------------------------+ |
| [● Ollama ready] |                                                        |
+------------------+--------------------------------------------------------+
```

#### 2. Today's session (`S3`, `S4` — states: `primary`, `empty`, `loading`, `error`, `success`)

- **Goal**: Run the daily `/teach` loop in strict order: (1) previous-calendar-day recall -> (2) due `REVIEW.md` items -> (3) new material.
- **Primary action**: Contextual single primary button on the currently active stage (`Start daily recall`, `Start spaced review`, or `Continue to new material` / `Generate first lesson` in `empty`).
- **Reading order**: `today.header.title` + local date -> `today.banner.offline` (if AI offline) / `today.alert.error` (if `error`) / `today.banner.complete` (if `success`) -> Stage 1 card (`today.stage1.*`) -> Stage 2 card (`today.stage2.*`) -> Stage 3 card (`today.stage3.*`).
- **Disclosure**: `Skip to new material` link on locked Stage 3 opens confirmation dialog explaining spaced-retention impact; due review items list expands inline (read-only prompt list when AI offline).
- **Wireframe (375px & 1280px — single `740px` reading spine)**:
```text
+------------------------------------------------------+
| Today's session · 2026-12-15                         |
| [Degraded-mode banner if AI offline]                 |
|                                                      |
| 1. Daily recall                        [In progress] |
|    Cover topics from your 2026-08-16 session.        |
|    [ Start daily recall ]                            |
|                                                      |
| 2. Due spaced reviews                      [10 due]  |
|    #24 RunInstances error chain · Overdue 2026-08-17 |
|    #25 Jenkins vs platform-native · Overdue 08-17    |
|    + 8 more due items                                |
|    [ Start spaced review ] (queued after Stage 1)    |
|                                                      |
| 3. New material                             [Locked] |
|    Complete recall and due reviews first.            |
|    Skip to new material ->                           |
+------------------------------------------------------+
```

#### 3. Graded quiz (`S4`, `S5` — states: `primary`, `loading`, `error`, `success`)

- **Goal**: Answer one no-hints retrieval question at a time, receive immediate grading and re-explanation on misses, and review automatic file updates on completion.
- **Primary action**: `Submit answer` (pre-grade) -> `Next question` / `Finish quiz` (post-grade) -> `Back to Today's session` (on `success` summary).
- **Reading order**: `quiz.header.title` + `quiz.progress.counter` ("1 of 10") -> `quiz.question.prompt` (strictly no hints, no correction peek) -> `quiz.input.answer` (textarea for free-text OR equal-length radio cards for MCQ) -> `quiz.action.submit` -> `quiz.feedback.panel` (post-submit `Nailed` / `Missed/Shaky` + grounded re-explanation) OR `quiz.summary.panel` (on `success`, listing score and every file written/updated).
- **Disclosure**: Source reference badge (`LR-0018` or `session-2026-08-16`) shown only after grading; `Leave quiz` confirmation if mid-quiz.
- **Wireframe (375px & 1280px — focused `740px` card)**:
```text
+------------------------------------------------------+
| <- Today's session    Spaced review · 1 of 10        |
| [====------------------------------------]           |
|                                                      |
| Question 1                                           |
| Walk through the RunInstances error chain:           |
| Free Tier -> AMI -> SSM.                             |
|                                                      |
| Your answer                                          |
| +--------------------------------------------------+ |
| |                                                  | |
| |                                                  | |
| +--------------------------------------------------+ |
| [ Submit answer ]                                    |
|                                                      |
| (After submit:)                                      |
| +--------------------------------------------------+ |
| | [x] Missed/Shaky · Reset to 1d (due 2026-12-16)  | |
| | Re-explanation grounded in correction entry...   | |
| +--------------------------------------------------+ |
| [ Next question ]                                    |
+------------------------------------------------------+
```

#### 4. Lesson library & generator (`S6` — states: `primary`, `empty`, `loading`, `error`, `success`)

- **Goal**: Browse sequential HTML lessons (`0001`..`NNNN`) and generate a new mission-grounded lesson.
- **Primary action**: `Generate lesson` (or `Generate first lesson` in `empty`).
- **Reading order**: `lessons.header.title` -> `lessons.generator.card` (optional topic input + `Generate lesson` button + `loading` progress / `error` retry / `success` saved banner) -> `lessons.list` (numbered rows or `lessons.empty.*`).
- **Disclosure**: Topic focus input helper text explaining automatic ZPD selection when left blank.
- **Wireframe (375px)**:
```text
+-----------------------------------+
| Lessons                           |
| +-------------------------------+ |
| | Generate a new lesson         | |
| | Topic focus (optional)        | |
| | [ Leave blank for next ZPD  ] | |
| | [ Generate lesson ]           | |
| +-------------------------------+ |
|                                   |
| 0001 · Path to production      -> |
| 0002 · Virtual machines        -> |
| ...                               |
| 0010 · Docker Compose          -> |
+-----------------------------------+
```
- **Wireframe (1280px)**:
```text
+--------------------------------------------------------+
| Lessons                                                |
| +----------------------------------------------------+ |
| | Generate a new lesson                              | |
| | [ Optional topic focus (blank = next ZPD) ] [Gen.] | |
| +----------------------------------------------------+ |
|                                                        |
| +-------------------------+ +------------------------+ |
| | 0001                    | | 0002                   | |
| | Path to production      | | Virtual machines       | |
| | Saved · HTML            | | Saved · HTML           | |
| +-------------------------+ +------------------------+ |
+--------------------------------------------------------+
```

#### 5. Lesson reader (`S6` — states: `primary`, `loading`, `error`)

- **Goal**: Read a self-contained HTML lesson cleanly, navigate sibling links in-app, print/export PDF, and ask grounded AI follow-up questions.
- **Primary action**: `Ask teacher` (toggles Q&A drawer; `Print / Export PDF` and `Quiz this lesson` as secondary toolbar actions).
- **Reading order**: `reader.toolbar.back` + `reader.header.title` + toolbar actions (`Print`, `Quiz this lesson`, `Ask teacher`) -> `reader.alert.link` (if an unsafe link was blocked) -> `reader.frame.content` (sandboxed iframe, or `loading` skeleton, or `error` panel with back link) -> optional right-hand `reader.qa.drawer`.
- **Disclosure**: `Ask teacher` Q&A drawer is closed by default so reading stays distraction-free.
- **Wireframe (375px)**:
```text
+-----------------------------------+
| <- Lessons   [Print] [Ask]        |
| 0010 · Docker Compose             |
+-----------------------------------+
| [ Sandboxed Tufte HTML iframe   ] |
| [ full viewport height          ] |
+-----------------------------------+
(Ask opens full-width sheet drawer)
```
- **Wireframe (1280px)**:
```text
+-----------------------------------+--------------------+
| <- Lessons  0010 · Docker Compose | [Print] [Quiz][Ask]|
+-----------------------------------+--------------------+
|                                   | Ask teacher    [X] |
|   [ Sandboxed Tufte HTML iframe ] |--------------------|
|   [ centered reading width      ] | Grounded in Lesson |
|                                   | 0010 & MISSION.md  |
|                                   | [ Q&A messages   ] |
|                                   | [ Question input ] |
|                                   | [ Send ]           |
+-----------------------------------+--------------------+
```

#### 6. Progress dashboard (`S7` — states: `primary`, `empty`, `loading`, `error`)

- **Goal**: Gauge retention at a glance via streak, due/overdue reviews, recall status, deterministic topic mastery, and reverse-chronological timeline.
- **Primary action**: `Start Today's session` (also triggered by clicking the due reviews or pending recall metric cards).
- **Reading order**: `dashboard.header.title` -> `dashboard.metrics.grid` (Current & longest streak, Due reviews, Daily recall status, Retired reviews) -> `dashboard.mastery.section` (topic bars with exact counts) -> `dashboard.timeline.section` (reverse-chronological events), or `dashboard.empty.*` / `dashboard.error.*`.
- **Disclosure**: Topic mastery formula breakdown (`records · lessons · retired/total reviews`) shown as muted caption under each bar.
- **Wireframe (375px)**:
```text
+-----------------------------------+
| Progress                          |
| +---------------+ +-------------+ |
| | Streak        | | Due reviews | |
| | 0d (best 5d)  | | 10 due  ->  | |
| +---------------+ +-------------+ |
| +---------------+ +-------------+ |
| | Daily recall  | | Retired     | |
| | Pending   ->  | | 15 nailed   | |
| +---------------+ +-------------+ |
|                                   |
| Mastery by topic                  |
| Linux & Shell                 78% |
| [=============----] 2 LR · 7/9    |
|                                   |
| Learning timeline                 |
| 2026-08-16 · Session log          |
| 2026-08-15 · Session log          |
+-----------------------------------+
```
- **Wireframe (1280px)**:
```text
+--------------------------------------------------------+
| Progress                         [Start Today's session]|
| +-----------+ +-----------+ +-----------+ +----------+ |
| | Streak    | | Due review| | Recall    | | Retired  | |
| | 0d / 5d   | | 10 due -> | | Pending ->| | 15 items | |
| +-----------+ +-----------+ +-----------+ +----------+ |
|                                                        |
| +---------------------------+ +----------------------+ |
| | Mastery by topic          | | Learning timeline    | |
| | Linux & Shell        78%  | | 2026-08-16 · Session | |
| | [=============---]        | | 2026-08-15 · Session | |
| | Terraform & IaC      42%  | | 2026-08-12 · LR-0018 | |
| | [=======---------]        | | 2026-08-11 · Retired | |
| +---------------------------+ +----------------------+ |
+--------------------------------------------------------+
```

#### 7. Workspace files & review tracker (`S2`, `S8` — states: `primary`, `empty`, `loading`, `error`, `success`)

- **Goal**: Browse, inspect, and manually edit canonical workspace Markdown files and review tracker rows with atomic save and SQLite re-index.
- **Primary action**: `Save file` (enabled when editor has unsaved changes).
- **Reading order**: `files.header.title` -> `files.tabs` (`Files` / `Review tracker` table view) -> `files.tree` (grouped: Core files, Learning records, Reference) -> `files.editor.header` (filename + dirty badge + `Save file`) -> `files.editor.alert` (parse warning or `error` / `success` toast) -> `files.editor.textarea`.
- **Disclosure**: `Reveal in Finder` secondary action via Electron preload; unsaved-changes confirmation when switching files.
- **Wireframe (375px)**:
```text
+-----------------------------------+
| Workspace files   [Files][Reviews]|
| File: [ MISSION.md            v ] |
| [ Save file ]                     |
| +-------------------------------+ |
| | # Mission: Transition...      | |
| |                               | |
| +-------------------------------+ |
+-----------------------------------+
```
- **Wireframe (1280px)**:
```text
+--------------------------------------------------------+
| Workspace files        [Files] [Review tracker] [Finder]|
+------------------+-------------------------------------+
| CORE             | REVIEW.md           [Unsaved] [Save]|
|   MISSION.md     |-------------------------------------|
|   NOTES.md       | [Optional parse warning banner]     |
|   RESOURCES.md   | # Spaced Review Tracker             |
| > REVIEW.md      |                                     |
| LEARNING RECORDS | ## Active items                     |
|   0018-contain.. | | # | Correction | ...              |
| REFERENCE        |                                     |
|   GLOSSARY.md    |                                     |
+------------------+-------------------------------------+
```

#### 8. AI & app settings (`S8` — states: `primary`, `loading`, `error`, `success`)

- **Goal**: Inspect active AI provider configuration (Ollama default or env-configured hosted API), test live connectivity, and view local data directory info.
- **Primary action**: `Test connection`.
- **Reading order**: `settings.header.title` -> `settings.provider.section` (radio cards for Ollama, Anthropic, OpenAI-compatible with base URL, model, and env status) -> `settings.action.test` + `settings.status.result` (`loading`, `success` with latency, or `error` with actionable fix) -> `settings.storage.section` (managed workspaces directory path).
- **Disclosure**: `.env` setup instructions collapsed under `How to configure a hosted API key` disclosure.
- **Wireframe (375px & 1280px — single `740px` column)**:
```text
+------------------------------------------------------+
| AI & app settings                                    |
|                                                      |
| AI engine                                            |
| +--------------------------------------------------+ |
| | (•) Ollama (local default)            [Available]| |
| |     http://127.0.0.1:11434 · qwen2.5:7b          | |
| +--------------------------------------------------+ |
| | ( ) Anthropic (env)              [Not configured]| |
| |     Set ANTHROPIC_API_KEY in .env and restart.   | |
| +--------------------------------------------------+ |
| | ( ) OpenAI-compatible (env)      [Not configured]| |
| |     Set OPENAI_API_KEY in .env and restart.      | |
| +--------------------------------------------------+ |
| [ Test connection ]                                  |
| [ Success: Connected · qwen2.5:7b · 42 ms ]          |
|                                                      |
| Storage                                              |
| Managed workspaces: ~/Library/Application Support/.. |
+------------------------------------------------------+
```

### Screen and component inventory

| Screen/Component | Purpose | Key elements | Notes |
|---|---|---|---|
| App shell & sidebar | Persistent workspace navigation and global AI status | Workspace switcher, 5 nav links, AI status pill, mobile drawer | New shell; marked for owner approval |
| Workspace hub | List, switch, create, and copy-import workspaces | Workspace cards, Create modal, Import summary banner, empty/permission states | Never mutates source folder |
| Create workspace dialog | Capture `MISSION-FORMAT.md` fields + optional AI refine | Name, Why, Success, Constraints, Out of scope, AI refine panel | Header title + close + divider |
| Today's session | Enforce strict 3-stage `/teach` order | Stage 1/2/3 cards, overdue preview, offline banner, Skip dialog | Stage 3 locked until 1 & 2 clear |
| Skip stage confirmation dialog | Warn before bypassing recall/review | Title, retention warning body, Cancel / Skip anyway buttons | Header title + close + divider |
| Graded quiz | Distraction-free no-hints retrieval and grading | Progress bar, prompt, textarea or equal-length MCQ radios, verdict panel, summary | No hints/peek before submit |
| Lesson library & generator | List sequential lessons and generate new HTML lessons | Topic focus form, generation progress, 2-col lesson cards, empty state | Atomic write; zero partial files |
| Lesson reader | Sandboxed HTML reading, print, and AI Q&A | Toolbar, sandboxed iframe, blocked-link warning, slide-over Q&A drawer | No `allow-same-origin` |
| Progress dashboard | Retention metrics, mastery, and timeline | 4 metric cards, topic mastery bars, reverse-chronological feed, empty state | Due/recall cards navigate to Today |
| Workspace files & review tracker | Browse/edit Markdown files and inspect review rows | File tree, monospace editor, Save button, parse warning, Review table tab | Re-indexes SQLite on save |
| AI & app settings | View/select provider and test connection | Provider cards, Test connection button, latency/error panel, env disclosure | No secret inputs (D5) |

### Feedback matrix

| Event | Pattern | Tone | Weight | Icon | Copy slot ID | Recovery action |
|---|---|---|---|---|---|---|
| Workspace created | toast | `--success` | plain | `check-circle-2` | `hub.toast.created` | None (workspace opens) |
| Workspace imported | alert panel | `--success` | plain | `check-circle-2` | `hub.import.success` | Open Today's session |
| Import folder unreadable | alert panel | `--danger` | strong | `shield-alert` | `hub.import.permission` | Choose another folder |
| Import folder missing `/teach` files | alert panel | `--danger` | strong | `x-circle` | `hub.import.invalid` | Choose another folder |
| Managed folder missing on switch | alert panel | `--danger` | strong | `alert-triangle` | `hub.switch.missing` | Remove broken entry |
| Form field invalid (blank/too long) | inline | `--danger` | strong | `alert-circle` | `form.field.error` | Edit field |
| AI offline (global & Today's session) | alert panel | `--warning` | strong | `alert-triangle` | `today.banner.offline` | Open AI settings |
| Same-day recall skipped | status label | `--info` | plain | `info` | `today.stage1.sameday` | Proceed to Stage 2/3 |
| Skip to Stage 3 requested | confirmation dialog | `--warning` | strong | `alert-triangle` | `today.skip.body` | Cancel or confirm skip |
| Quiz answer graded Nailed | alert panel | `--success` | plain | `check-circle-2` | `quiz.verdict.nailed` | Next question |
| Quiz answer graded Missed/Shaky | alert panel | `--danger` | strong | `x-circle` | `quiz.verdict.missed` | Read re-explanation -> Next |
| Quiz grading or AI timeout | alert panel | `--danger` | strong | `x-circle` | `quiz.error.grade` | Try again (keeps answer) |
| Quiz completed + files written | alert panel | `--success` | plain | `check-circle-2` | `quiz.summary.files` | Back to Today's session |
| Lesson generated and saved | toast | `--success` | plain | `check-circle-2` | `lessons.toast.generated` | Opens Lesson reader |
| Lesson generation failed | alert panel | `--danger` | strong | `x-circle` | `lessons.error.generate` | Try again |
| Unsafe link blocked in Lesson reader | inline | `--warning` | strong | `shield-alert` | `reader.alert.blocked` | Dismiss |
| Markdown file saved + re-indexed | toast | `--success` | plain | `check-circle-2` | `files.toast.saved` | None |
| Malformed `REVIEW.md` saved | alert panel | `--warning` | strong | `alert-triangle` | `files.warning.parse` | Fix table row and re-save |
| Provider connection succeeded | alert panel | `--success` | plain | `check-circle-2` | `settings.test.success` | None |
| Provider connection failed | alert panel | `--danger` | strong | `x-circle` | `settings.test.error` | Start Ollama / check `.env` -> Try again |

### Status map

| Status | Weight | Tone | Icon | Why this weight |
|---|---|---|---|---|
| `Active` (workspace / current stage) | outline | `--info` | `circle-dot` | Indicates current focus without alarming the learner |
| `Due` / `Overdue` (review item) | strong | `--warning` | `clock` | Learner must act to prevent forgetting |
| `Pending` (daily recall) | strong | `--warning` | `clock` | Required first step before new material |
| `AI offline` | strong | `--warning` | `alert-triangle` | Explains why AI buttons are unavailable and needs action to restore |
| `AI ready` / `Connected` | plain | `--success` | `check-circle-2` | Settled healthy baseline; stays quiet |
| `Nailed` / `Completed` / `Retired` | plain | `--success` | `check-circle-2` | Settled positive outcome; secondary visual weight |
| `Missed/Shaky` / `Error` / `Permission denied` | strong | `--danger` | `x-circle` | Immediate attention and recovery needed |
| `Skipped (same-day)` / `Locked` / `Not configured` | plain | `--text-muted` | `info` | Secondary informational state; no urgent action required |

### Copy slots

| ID | Screen/Component | Situation | Condition | Intent | Budget | Spec case ID |
|---|---|---|---|---|---|---|
| `shell.nav.workspaces` | App shell | Nav item | Always | Navigate to Workspace hub | 2 words | S01_008 |
| `shell.nav.today` | App shell | Nav item | Always | Navigate to Today's session | 2 words | S02_001 |
| `shell.nav.lessons` | App shell | Nav item | Always | Navigate to Lesson library | 2 words | S03_008 |
| `shell.nav.progress` | App shell | Nav item | Always | Navigate to Progress dashboard | 2 words | S04_001 |
| `shell.nav.files` | App shell | Nav item | Always | Navigate to Workspace files | 2 words | S01_020 |
| `shell.nav.settings` | App shell | Nav item | Always | Navigate to AI & app settings | 2 words | S04_012 |
| `shell.ai.ready` | App shell | Status pill | Provider reachable | Confirm local/hosted AI is reachable | 2 words | S04_015 |
| `shell.ai.offline` | App shell | Status pill | No provider reachable | Indicate AI is offline while non-AI features work | 2 words | S04_017 |
| `hub.header.title` | Workspace hub | Page heading | Always | Name the workspace management screen | 2 words | S01_001 |
| `hub.action.create` | Workspace hub | Primary CTA | Always | Start creating a new workspace | 2 words | S01_001 |
| `hub.action.import` | Workspace hub | Secondary CTA | Always | Start copy-importing an existing `/teach` folder | 3 words | S01_011 |
| `hub.empty.heading` | Workspace hub | Empty heading | 0 workspaces | Welcome learner and state no workspaces exist | 6 words | S01_010 |
| `hub.empty.body` | Workspace hub | Empty body | 0 workspaces | Explain creating new vs safe copy-import | 22 words | S01_010 |
| `hub.create.title` | Create dialog | Overlay title | Dialog open | Name the create workspace dialog | 3 words | S01_001 |
| `hub.create.refine` | Create dialog | Secondary CTA | Dialog open | Trigger optional AI mission challenge | 4 words | S01_006 |
| `hub.create.save` | Create dialog | Primary CTA | Dialog open | Save new workspace and mission | 2 words | S01_001 |
| `hub.toast.created` | Workspace hub | Success toast | Workspace created | Confirm workspace initialized on disk | 8 words | S01_001 |
| `hub.import.success` | Workspace hub | Success panel | Import complete | Report safe copy-import counts without touching source | 24 words | S01_011 |
| `hub.import.permission` | Workspace hub | Permission panel | OS read denied | Explain folder read permission needed and retry path | 22 words | S01_018 |
| `hub.import.invalid` | Workspace hub | Error panel | No `/teach` files | Explain folder lacks teach files and suggest valid folder | 24 words | S01_019 |
| `hub.switch.missing` | Workspace hub | Error panel | Folder deleted | Explain managed folder missing and offer entry removal | 22 words | S01_009 |
| `today.header.title` | Today's session | Page heading | Always | Name the daily session surface | 3 words | S02_001 |
| `today.banner.offline` | Today's session | Warning banner | AI offline | Explain Ollama is unreachable, how to fix, and what still works | 25 words | S02_011 |
| `today.stage1.title` | Today's session | Stage 1 heading | Always | Label Stage 1 daily recall | 3 words | S02_001 |
| `today.stage1.sameday` | Today's session | Stage 1 note | Newest log is today | State exact no-same-day recall rule | 12 words | S02_005 |
| `today.stage1.empty` | Today's session | Stage 1 note | No prior sessions | State no prior session exists to recall | 8 words | S02_002 |
| `today.stage1.action` | Today's session | Stage 1 CTA | Stage 1 active | Start previous-day recall quiz | 3 words | S02_001 |
| `today.stage2.title` | Today's session | Stage 2 heading | Always | Label Stage 2 spaced reviews | 4 words | S02_001 |
| `today.stage2.empty` | Today's session | Stage 2 note | 0 due items | Confirm no reviews are due today | 7 words | S02_002 |
| `today.stage2.action` | Today's session | Stage 2 CTA | Stage 2 active | Start spaced-review quiz for due items | 3 words | S02_001 |
| `today.stage3.title` | Today's session | Stage 3 heading | Always | Label Stage 3 new material | 3 words | S02_001 |
| `today.stage3.locked` | Today's session | Stage 3 note | Stage 1 or 2 active | Explain Stage 3 unlocks after recall and reviews | 12 words | S02_009 |
| `today.stage3.skip` | Today's session | Secondary link | Stage 3 locked | Open skip confirmation dialog | 4 words | S02_010 |
| `today.skip.title` | Skip dialog | Overlay title | Dialog open | Name the skip confirmation dialog | 5 words | S02_010 |
| `today.skip.body` | Skip dialog | Dialog body | Dialog open | Warn that skipping weakens spaced retention | 20 words | S02_010 |
| `today.skip.confirm` | Skip dialog | Confirm CTA | Dialog open | Confirm bypassing recall/review | 3 words | S02_010 |
| `today.banner.complete` | Today's session | Success panel | All stages done | Confirm today's recall and reviews are complete | 14 words | S02_003 |
| `today.alert.error` | Today's session | Error panel | Load failed | Explain session could not load and offer Try again | 14 words | S02_011 |
| `quiz.header.title` | Graded quiz | Header title | Quiz active | Identify quiz mode (Daily recall / Spaced review / Lesson check) | 3 words | S02_012 |
| `quiz.action.back` | Graded quiz | Back link | Quiz active | Return to Today's session | 3 words | S02_012 |
| `quiz.loading.grading` | Graded quiz | Loading label | Grading in flight | Confirm answer is being graded by AI teacher | 5 words | S02_014 |
| `quiz.input.label` | Graded quiz | Input label | Free-text question | Label the answer textarea without hints | 2 words | S02_012 |
| `quiz.action.submit` | Graded quiz | Primary CTA | Unanswered | Submit learner answer for grading | 2 words | S02_014 |
| `quiz.action.next` | Graded quiz | Primary CTA | Graded | Advance to next question or summary | 2 words | S02_015 |
| `quiz.verdict.nailed` | Graded quiz | Success panel | Graded Nailed | Confirm Nailed verdict and next review stage/date | 12 words | S02_014 |
| `quiz.verdict.missed` | Graded quiz | Error panel | Graded Missed | Show Missed/Shaky verdict and reset to 1d | 12 words | S02_015 |
| `quiz.error.empty` | Graded quiz | Inline error | Blank submission | Prompt learner to enter an answer before submitting | 10 words | S02_023 |
| `quiz.error.grade` | Graded quiz | Error panel | AI grade failed | Explain grading failed, answer kept, offer Try again | 18 words | S02_016 |
| `quiz.summary.heading` | Graded quiz | Success heading | Quiz finished | Announce quiz completion | 4 words | S03_001 |
| `quiz.summary.files` | Graded quiz | Summary list | Quiz finished | List every workspace file written or updated | 18 words | S03_001 |
| `quiz.summary.no_lr` | Graded quiz | Summary note | No LR criterion met | State no new learning record was written | 10 words | S03_004 |
| `lessons.header.title` | Lesson library | Page heading | Always | Name the lessons screen | 2 words | S03_008 |
| `lessons.generator.heading` | Lesson library | Card heading | Always | Introduce lesson generation | 4 words | S03_018 |
| `lessons.generator.label` | Lesson library | Input label | Always | Label optional topic focus input | 3 words | S03_018 |
| `lessons.generator.action` | Lesson library | Primary CTA | AI ready | Generate and save next sequential lesson | 2 words | S03_018 |
| `lessons.empty.heading` | Lesson library | Empty heading | 0 lessons | State workspace has no lessons yet | 5 words | S03_010 |
| `lessons.empty.action` | Lesson library | Primary CTA | 0 lessons | Generate the first lesson | 3 words | S03_010 |
| `lessons.toast.generated` | Lesson library | Success toast | Lesson saved | Confirm new sequential lesson file saved | 8 words | S03_018 |
| `lessons.error.generate` | Lesson library | Error panel | Generation failed | Explain failure, confirm no partial file created, offer retry | 20 words | S03_022 |
| `lessons.offline.note` | Lesson library | Helper note | AI offline | Explain lesson generation needs an AI model while reading works | 18 words | S03_023 |
| `reader.action.print` | Lesson reader | Toolbar CTA | Primary | Print or export lesson to PDF | 3 words | S03_015 |
| `reader.action.ask` | Lesson reader | Primary CTA | Primary | Toggle grounded AI follow-up Q&A drawer | 2 words | S03_016 |
| `reader.qa.title` | Lesson reader | Drawer title | Drawer open | Name the AI Q&A drawer | 2 words | S03_016 |
| `reader.qa.offline` | Lesson reader | Drawer warning | AI offline | Explain Q&A needs an AI model while reading stays available | 18 words | S03_017 |
| `reader.alert.blocked` | Lesson reader | Inline warning | Unsafe link clicked | Explain link target is blocked outside workspace | 14 words | S03_014 |
| `reader.error.notfound` | Lesson reader | Error panel | Missing lesson | Explain lesson file was not found and link to library | 16 words | S03_015 |
| `dashboard.header.title` | Progress dashboard | Page heading | Always | Name the progress screen | 2 words | S04_001 |
| `dashboard.metric.streak` | Progress dashboard | Metric label | Primary | Label current and longest study streak | 2 words | S04_001 |
| `dashboard.metric.due` | Progress dashboard | Metric label | Primary | Label due/overdue review count | 2 words | S04_001 |
| `dashboard.metric.recall` | Progress dashboard | Metric label | Primary | Label previous-day recall status | 2 words | S04_001 |
| `dashboard.metric.retired` | Progress dashboard | Metric label | Primary | Label retired review items | 2 words | S04_001 |
| `dashboard.mastery.heading` | Progress dashboard | Section heading | Primary | Label deterministic topic mastery section | 3 words | S04_005 |
| `dashboard.timeline.heading` | Progress dashboard | Section heading | Primary | Label reverse-chronological timeline | 2 words | S04_006 |
| `dashboard.empty.heading` | Progress dashboard | Empty heading | 0 activity | State no learning activity recorded yet | 6 words | S04_009 |
| `dashboard.empty.body` | Progress dashboard | Empty body | 0 activity | Guide learner to start a session or generate a lesson | 18 words | S04_009 |
| `dashboard.error.load` | Progress dashboard | Error panel | Load failed | Explain progress could not load and offer Try again | 14 words | S04_008 |
| `files.header.title` | Workspace files | Page heading | Always | Name the workspace files surface | 3 words | S01_020 |
| `files.action.save` | Workspace files | Primary CTA | Editor dirty | Save edits to disk and re-index SQLite | 2 words | S01_020 |
| `files.toast.saved` | Workspace files | Success toast | Save complete | Confirm file saved and index updated | 8 words | S01_020 |
| `files.warning.parse` | Workspace files | Warning panel | Malformed table | State file saved with parse warning naming line | 18 words | S01_021 |
| `files.error.size` | Workspace files | Inline error | File > 2 MB | Explain 2 MB limit prevents saving | 12 words | S01_024 |
| `files.empty.state` | Workspace files | Empty note | No file selected | Prompt learner to pick a workspace file from the list | 10 words | S01_020 |
| `files.error.load` | Workspace files | Error panel | Read/save failed | Explain file could not be read or saved and offer Try again | 16 words | S01_023 |
| `settings.header.title` | AI & app settings | Page heading | Always | Name the settings screen | 3 words | S04_012 |
| `settings.action.test` | AI & app settings | Primary CTA | Primary | Run live connectivity check on active provider | 2 words | S04_015 |
| `settings.test.success` | AI & app settings | Success panel | Check passed | Show provider reachable, model name, and latency | 14 words | S04_015 |
| `settings.test.error` | AI & app settings | Error panel | Check failed | Show cause (Ollama stopped or missing model) and fix | 20 words | S04_016 |
| `settings.env.unconfigured` | AI & app settings | Helper text | No env key | Explain hosted key must be set in environment | 16 words | S04_014 |
| `form.field.error` | Shared form | Inline error | Validation fail | State which field is invalid and why | 12 words | S01_002 |

### Interaction patterns

- **Loading**: Use static warm-linen skeletons (`--surface-subtle`) for known layouts (workspace cards, dashboard metrics, lesson list, file tree) so layout never jumps. Show an inline spinner (`loader-2`, `16px`) inside buttons (`Submit answer`, `Generate lesson`, `Test connection`) only after `400ms` to avoid flash on fast local responses. Lesson generation displays a non-blocking progress card ("Generating lesson from MISSION.md and learning records...") while awaiting the single HTTP response.
- **Empty states**: Distinguish first-run (`Workspace hub`, `Progress dashboard`, `Lesson library` with guided primary CTAs) from settled-zero (`0 due reviews` in `Today's session`, which reads as calm success rather than emptiness).
- **Transitions and motion**: Per `DESIGN.md` and `emil-design-eng`: zero animation on route changes, sidebar clicks, or quiz keyboard typing. Dialogs, Q&A drawer, and toasts animate `opacity` + `transform` (`200ms` enter, `150ms` exit, `--ease-out`). Respect `prefers-reduced-motion: reduce`.
- **Real-time updates**: No WebSockets; TanStack Query invalidates workspace, today, dashboard, and file queries immediately after mutations (`save`, `grade`, `generate`, `import`).
- **Destructive / consequential confirmations**: `Skip to new material`, `Remove broken workspace entry`, and `Discard unsaved file edits` all use a standard confirmation dialog with visible header title, close button, divider, plain consequence body, and Cancel/Confirm actions.

### Style decisions

Per DESIGN.md.

### Worst-case data

| Component | Long text | Empty | Huge count | Missing field | Behaviour |
|---|---|---|---|---|---|
| Workspace hub card | 100-char workspace name wraps to 2 lines (`overflow-wrap: anywhere`), never clips badge | Guided empty state with Create + Import CTAs | 50 workspaces scroll cleanly in 2-col grid | Missing `lastSessionDate` renders `"No sessions yet"` (never `"—"` or `Invalid Date`) | `min-width: 0` on text column; `flex-shrink: 0` on `Active` badge |
| Today's session due list | 350-char `REVIEW.md` correction prompt clamps to 2 lines with `title` tooltip | `"No reviews due today"` settled state | 200 overdue items show first 5 + `"+ 195 more due items"` summary | Missing `sourceRef` omitted cleanly without orphan separator | Dates (`YYYY-MM-DD`) and `#NN` use `tabular-nums`, never truncated |
| Graded quiz card | 500-char prompt wraps naturally; 200-char MCQ options wrap cleanly inside full-width radio cards | Empty submission blocked inline before API call | 100-question review queue shows `"1 of 100"` in tabular monospace | Optional `reExplanation` omitted when graded `Nailed` | Answer textarea preserves input on API error; never truncates prompt |
| Lesson library row | 90-char lesson title wraps to 2 lines; long slug filename middle-truncated if shown | Guided empty state with `Generate first lesson` CTA | 500 lessons render cleanly with virtualized or paginated list (>100 rows) | Missing `<title>` falls back to humanized slug | 4-digit lesson number (`0010`) uses `flex-shrink: 0` and `tabular-nums` |
| Progress dashboard mastery bar | 60-char topic name truncates with `title` tooltip; percentage never truncates | Guided empty state when 0 sessions/lessons/reviews | 40 topics cap initial view at top 10 with `"Show all topics"` disclosure | 0 reviews for a topic omits review ratio text cleanly | Percentages clamped `0%–100%`; `Intl.PluralRules` prevents `"1 lessons"` |
| Workspace files tree & editor | Long filenames (`0017-chmod-permissions-and-linux-foundations.md`) middle-truncate with `title` tooltip | Empty workspace shows initialized core files | 200 learning records scroll independently inside file tree pane | Empty file opens blank editor cleanly | Editor uses monospace wrap; 2 MB cap enforced before upload |

### Accessibility requirements

- **Keyboard paths**: Full `Tab` / `Shift+Tab` / `Enter` / `Escape` navigation on all 8 surfaces. In `Graded quiz`, `Cmd+Enter` submits free-text answers and arrow keys select MCQ radio cards.
- **Screen reader labels**: Explicit `aria-label` on all icon-only buttons (`Close`, `Print`, `Reveal in Finder`, mobile menu toggle); `aria-live="polite"` region for grading verdicts and save toasts; `aria-live="assertive"` for blocking errors and permission denials.
- **Contrast**: Every token pair in `DESIGN.md` meets WCAG AA (`>= 4.5:1` body text, `>= 3:1` UI borders/controls). Statuses always combine icon + label + tone.
- **Focus management**: Route navigation focuses main `<h1 tabindex="-1">`; opening dialogs or the Q&A drawer traps focus inside and restores focus to the trigger button on `Escape` or close.

### Responsive behavior

- **`375px` (Base / mobile & narrow Electron window)**: Left sidebar collapses into a `56px` top header + slide-over navigation drawer. All 2-column grids stack to 1 column (`16px` gutter). Workspace files uses a file-selector dropdown above the editor. Lesson reader Q&A drawer opens as a full-width sheet.
- **`768px` (Tablet / half-screen desktop)**: 2-column metric and lesson grids (`24px` gutter). Q&A drawer opens as a `360px` right-side sheet.
- **`1280px` (Desktop)**: Persistent `240px` left sidebar + centered main pane (`max-width: 960px`, `32px` gutter). Workspace files shows `260px` file tree beside the editor. Lesson reader shows iframe alongside collapsible `360px` Q&A drawer.

### Open design questions

1. **App shell approval**: Beez is a greenfield product with no prior shell. The proposed `240px` left sidebar + warm archival paper (`#FAF8F3`) + honey-amber (`#8C5A14`) baseline in `DESIGN.md` is ready for product-owner sign-off.
2. **Dark theme timing**: Deferred to v2 (`TBD` in `DESIGN.md`) so v1 ships one cohesive, WCAG-verified editorial light theme matching the printable Tufte HTML lessons.

### TL;DR for downstream agents

- **8 surfaces covered**: Workspace hub, Today's session, Graded quiz, Lesson library & generator, Lesson reader, Progress dashboard, Workspace files & review tracker, and AI & app settings — every PRD surface and state has an explicit blueprint, feedback row, and copy slot.
- **Primary actions**: One clear primary action per screen (`Create workspace`, active stage CTA, `Submit answer`, `Generate lesson`, `Ask teacher`, `Start Today's session`, `Save file`, `Test connection`).
- **Feedback discipline**: Inline errors for field validation, persistent alert panels with recovery actions for AI offline / permission / grading failures, toasts only for low-risk saves, and confirmation dialogs for skipping recall/review.
- **Style & copy**: Strictly `Per DESIGN.md` (warm editorial study desk, local `@fontsource` fonts, WCAG AA); every UI string is keyed as `screen.element.state` for `copy-deck.md`.
- **Open questions**: Product-owner confirmation of the new app shell and v1 light-theme-only scope.
