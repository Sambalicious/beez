# S04 — Progress dashboard, workspace files, and AI settings

Feature: FEAT-0001-beez-learning-platform · Stories: S7, S8 · Owner role: Spec Writer

## Criteria

| AC | Criterion (quoted from PRD) | Rules |
|---|---|---|
| AC07_01 | "Progress dashboard displays: (a) current study streak (consecutive local calendar days with at least one completed recall, review, or lesson session), (b) count of due/overdue REVIEW.md items and whether previous-day recall is pending, (c) mastery by topic (derived from learning records, completed lessons, and ratio of retired vs active REVIEW.md items), and (d) a reverse-chronological learning timeline of sessions, lessons, learning records, and retired corrections." | R04_01, R04_02, R04_03, R04_04 |
| AC07_02 | "Clicking due reviews or pending recall on Progress dashboard navigates directly into Today's session." | R04_05 |
| AC07_03 | "When a newly created workspace has no sessions, lessons, or reviews yet, Progress dashboard renders a clear empty state guiding the user to start their first session or generate their first lesson." | R04_06 |
| AC08_01 | "Workspace files & review tracker lets the user browse, read, and manually edit MISSION.md, NOTES.md, RESOURCES.md, REVIEW.md, learning-records/*.md, and reference/*, saving directly to the workspace files on disk and re-indexing SQLite on save." | R04_07 |
| AC08_02 | "AI & app settings defaults to local Ollama (http://localhost:11434, default model qwen2.5:7b) and supports selecting an optional Anthropic or OpenAI-compatible provider configured via .env (with base URL and model name visible and a 'Test connection' action)." | R04_08, R04_09 |
| AC08_03 | "When Ollama is stopped and no valid hosted API is configured, a non-blocking status indicator reflects 'AI offline', all non-AI features (workspace browsing, lesson reading, file editing, dashboard viewing) continue working without crashes, and every AI-powered button displays a clear explanation of what is unavailable and how to enable it." | R04_10 |

## Rules

| ID | Rule | AC | Cases |
|---|---|---|---|
| R04_01 | Study streak counts consecutive local calendar days ending today or yesterday with at least one completed recall, review, or lesson session, and tracks longest streak | AC07_01 | S04_001, S04_002, S04_003 |
| R04_02 | Dashboard surfaces exact due/overdue review count and whether previous-calendar-day recall is pending | AC07_01 | S04_001, S04_004 |
| R04_03 | Mastery by topic is computed deterministically from learning records, lessons, and retired-versus-active review ratio per topic | AC07_01 | S04_001, S04_005 |
| R04_04 | Learning timeline lists sessions, lessons, learning records, and retired corrections in reverse-chronological order | AC07_01 | S04_001, S04_006 |
| R04_05 | Activating due reviews or pending recall cards on Progress dashboard navigates directly to Today's session | AC07_02 | S04_007, S04_008 |
| R04_06 | Progress dashboard renders a guided empty state when a workspace has zero sessions, lessons, and reviews | AC07_03 | S04_009 |
| R04_07 | Saving an edited workspace file writes to disk and updates dashboard metrics on re-index | AC08_01 | S04_010, S04_011 |
| R04_08 | AI settings defaults to local Ollama with qwen2.5:7b and allows selecting env-configured Anthropic or OpenAI-compatible providers without exposing or collecting secrets | AC08_02 | S04_012, S04_013, S04_014 |
| R04_09 | Test connection checks the selected provider live and reports latency/model status or an actionable failure message | AC08_02 | S04_015, S04_016 |
| R04_10 | When no AI provider is reachable, the global status indicator shows AI offline, non-AI surfaces stay functional, and AI actions explain how to enable a model | AC08_03 | S04_017, S04_018 |

## Cases

| ID | Path | Title | Setup | Action | Expected |
|---|---|---|---|---|---|
| S04_001 | happy | Progress dashboard displays streak, due reviews, mastery by topic, and timeline for road-to-devops | Managed road-to-devops workspace has 14 session log dates (longest consecutive run 2026-07-08..2026-07-12 = 5 days), 10 due reviews, 15 retired reviews, 18 learning records, and 10 lessons; local date is 2026-12-15 | Learner opens Progress dashboard | Current streak shows 0 days and longest streak shows 5 days; due count shows 10 due and recall pending for 2026-08-16; topic mastery bars and reverse-chronological timeline render |
| S04_002 | boundary | Active streak counts consecutive days ending today or yesterday and resets after a 1-day gap | Workspace has completed sessions on 2026-12-13, 2026-12-14, and 2026-12-15; local date is 2026-12-15 | Learner opens Progress dashboard | Current streak shows 3 days; longest streak shows 3 days |
| S04_003 | boundary | Multiple sessions on the same local calendar day count as 1 streak day | Workspace has 3 completed sessions all dated 2026-12-15 | Learner opens Progress dashboard | Current streak shows 1 day (not 3) |
| S04_004 | boundary | Dashboard shows zero due reviews and recall complete after finishing Today's session | All review items have Next review > 2026-12-15 and daily recall is completed for today | Learner opens Progress dashboard | Due reviews card shows "0 due"; daily recall card shows "Up to date" |
| S04_005 | boundary | Topic mastery formula returns deterministic bounded percentage 0 to 100 | Topic "Linux & Shell" has 2 learning records, 1 lesson, 7 retired review items, and 2 active review items | Dashboard computes mastery for "Linux & Shell" | Score matches the deterministic formula in architecture.md clamped to 0..100 and displays the exact breakdown (records, lessons, retired/total reviews) |
| S04_006 | boundary | Timeline handles items without explicit dates without crashing | Workspace has 10 lessons (file mtime fallback) and 18 learning records (dated and undated) | Learner opens Progress dashboard | Reverse-chronological timeline orders dated entries newest-first and places undated entries deterministically without NaN dates |
| S04_007 | happy | Clicking due reviews card navigates directly into Today's session | Progress dashboard shows 10 due reviews | Learner activates the due reviews card | App navigates to Today's session with Stage 2 visible |
| S04_008 | sad | Progress dashboard handles API load failure with retry action | Local API returns HTTP 500 for dashboard endpoint | Learner opens Progress dashboard | Inline alert panel explains progress could not be loaded and provides a "Try again" button |
| S04_009 | empty | Newly created workspace shows guided empty state on Progress dashboard | Workspace "Rust CLI" has 0 sessions, 0 lessons, 0 learning records, and 0 reviews | Learner opens Progress dashboard | Empty state renders with actions to start Today's session or generate the first lesson |
| S04_010 | happy | Manually retiring a review item in Workspace files updates dashboard counts on save | road-to-devops has 10 active reviews; learner edits REVIEW.md in Workspace files to mark #24 retired | Learner activates Save and opens Progress dashboard | Active/due review count drops from 10 to 9 and retired count rises from 15 to 16 after SQLite re-index |
| S04_011 | concurrent | Re-index triggered by file save while dashboard is fetching returns consistent snapshot | File save for REVIEW.md and dashboard load fire concurrently | Both requests execute | SQLite re-index runs in a transaction; dashboard returns either the pre-save or post-save consistent counts without partial rows |
| S04_012 | happy | AI settings defaults to local Ollama with qwen2.5:7b | App starts with no hosted API env vars set | Learner opens AI & app settings | Active provider is Ollama, base URL shows http://127.0.0.1:11434, model shows qwen2.5:7b; Anthropic and OpenAI-compatible show "Not configured in environment" |
| S04_013 | happy | Selecting an env-configured Anthropic provider activates it without exposing the API key | Process env has ANTHROPIC_API_KEY set and BEEZ_ANTHROPIC_MODEL set | Learner selects Anthropic in AI & app settings and saves preference | Active provider switches to Anthropic; UI displays "API key configured via environment" and never renders or returns the raw secret |
| S04_014 | permission | Selecting an unconfigured hosted provider is blocked with env guidance | Process env has neither ANTHROPIC_API_KEY nor OPENAI_API_KEY set | Learner attempts to select Anthropic or OpenAI-compatible | Selection is disabled or rejected with guidance to set the corresponding environment variable and restart Beez; no secret input field is shown |
| S04_015 | happy | Test connection succeeds against reachable Ollama stub | Ollama stub is running at OLLAMA_BASE_URL with model qwen2.5:7b | Learner activates "Test connection" | Success status shows provider reachable, model qwen2.5:7b available, and round-trip latency in ms |
| S04_016 | sad | Test connection reports actionable error when Ollama is unreachable or model missing | Ollama is stopped or returns a model list without qwen2.5:7b | Learner activates "Test connection" | Error panel explains whether Ollama is not running or the model needs "ollama pull qwen2.5:7b" |
| S04_017 | sad | Global AI offline indicator appears while all non-AI surfaces stay usable | Ollama is stopped and no hosted API key is set | Learner navigates Workspace hub, Progress dashboard, Lesson reader, and Workspace files | Global status badge displays "AI offline"; all four non-AI surfaces load and save edits normally; AI actions show disabled state with actionable explanation |
| S04_018 | duplicate | Repeated Test connection clicks while a check is in flight do not stack duplicate requests | Ollama stub responds after 1,500 ms | Learner clicks "Test connection" twice within 200 ms | Button enters loading state on first click and ignores the second click until the first completes |

## Coverage

| Path | Cases | Not applicable because |
|---|---|---|
| happy | S04_001, S04_007, S04_010, S04_012, S04_013, S04_015 | |
| sad | S04_008, S04_016, S04_017 | |
| validation | | Input validation for workspace files is owned by S01_021 and S01_024; settings accepts no free-text secrets in v1 (D5) |
| boundary | S04_002, S04_003, S04_004, S04_005, S04_006 | |
| permission | S04_014 | |
| duplicate | S04_018 | |
| empty | S04_009 | |
| concurrent | S04_011 | |

## Manual checks

None.

## Gaps

None.

## TL;DR

- Criteria: 6 (6 with rules, 0 gaps) · Rules: 10 · Cases: 18 (18 automated, 0 manual)
- Gaps: None
