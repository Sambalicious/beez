# Beez API Contract Handoff

- **Contract version:** `v1.0.0`
- **Feature:** `FEAT-0001-beez-learning-platform`
- **Status:** Published (Contract mode — Backend Engineer advisor)
- **Last updated:** 2026-12-15
- **Audience:** Frontend Engineer, Backend Worker, QA Engineer, Security Reviewer, DevOps

---

## 1. Base URL, Transport, and Auth

| Environment | Base URL | Binding |
|---|---|---|
| Local development | `http://127.0.0.1:3141/v1` | `127.0.0.1` only (`BEEZ_API_PORT`, default `3141`) |
| Packaged Electron (production) | Same-origin `/v1` (hosted on `http://127.0.0.1:<ephemeral>/v1`) | `127.0.0.1` only (`BEEZ_API_PORT=0`) |

> **Note on prefix:** This contract establishes `/v1` as the canonical versioned API base path, superseding the informal `/api/` prefix used in early architecture prose.

- **Authentication:** None in v1. Beez is a local single-user desktop application bound strictly to `127.0.0.1`. No login, session cookie, or Bearer token is required or accepted. Every endpoint is callable by the local renderer on `127.0.0.1` only.
- **CORS:** Disabled (no permissive `Access-Control-Allow-Origin: *`). In local dev, Vite proxies `/v1` to `http://127.0.0.1:3141/v1` or restricts CORS strictly to `http://127.0.0.1:<vitePort>` / `http://localhost:<vitePort>`.
- **Protocol:** Synchronous request/response HTTP JSON only. No SSE, WebSockets, or token streaming.
- **Content-Type:** All request bodies must send `Content-Type: application/json`. All responses return `Content-Type: application/json; charset=utf-8`.
- **Common response rules:** **No outer `{ data }` wrapper envelope.** Success responses return the resource JSON object directly at top level. Error responses always return the canonical `ApiError` object defined in Section 2.
- **Dates & timezones:** Calendar dates are `YYYY-MM-DD` strings computed in the host machine's local timezone (no test-only HTTP clock override; tests inject a clock via the server factory / process env). Timestamps are ISO 8601 UTC strings (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **IDs:**
  - `workspaceId`: URL-safe lowercase ASCII slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, length `1..64`. Derived from display name (truncated to 60 chars before optional `-2`, `-3` collision suffix). Equals the directory name under `BEEZ_DATA_DIR/workspaces/<workspaceId>/`.
  - `quizId`: Opaque URL-safe string `qz_<ulid-or-uuid-hex>` matching `^[a-zA-Z0-9_-]{8,64}$`.
  - `questionId`: Opaque URL-safe string `q_<index-or-id>` matching `^[a-zA-Z0-9_-]{1,64}$`, unique within a quiz.
  - `lessonId`: 4-digit zero-padded string matching `^\d{4}$` (e.g. `"0010"`), uniquely identifying `lessons/0010-*.html` within a workspace.
- **Test-only endpoints:** None. No test-only routes or query parameters exist in the API.

---

## 2. Standard Error Shape and Exhaustive Error Codes

Every non-2xx response returns this exact JSON shape (`ApiErrorSchema`):

```json
{
  "error": {
    "code": "AI_UNAVAILABLE",
    "message": "Ollama is not running. Start Ollama and try again.",
    "details": {
      "provider": "ollama"
    }
  }
}
```

| Field | Type | Nullable | Description |
|---|---|---|---|
| `error.code` | `ErrorCode` (string enum) | No | Stable machine-readable error code. |
| `error.message` | `string` | No | Plain-English, user-displayable message aligned with `copy-deck.md` and binding specs. |
| `error.details` | `Record<string, unknown> \| null` | Yes | Optional structured context (e.g., `fieldErrors`, `line`, `maxBytes`, `provider`, `envVar`). Always `null` when no structured details apply. |

### Exhaustive Error Code Table

| Error Code | HTTP Status | Default Message | Spec Traceability | UI State / Behavior |
|---|---|---|---|---|
| `VALIDATION_ERROR` | `400` | `"Request validation failed."` (or field-specific message; `details.fieldErrors` maps field path to string) | S01_002, S01_005, S02_023 | Inline field validation error (`form.field.error`, `quiz.error.empty`). |
| `INVALID_JSON` | `400` | `"Request body must be valid JSON."` | All POST/PUT/PATCH | Inline/alert error panel. |
| `PAYLOAD_TOO_LARGE` | `413` | `"File exceeds the 2 MB limit. Shorten the file before saving."` | S01_024 | Inline size error (`files.error.size`). |
| `IMPORT_TOO_LARGE` | `413` | `"Selected folder exceeds the 20 MB import limit."` | S01_011 (arch cap) | Error alert panel in Workspace hub. |
| `PERMISSION_DENIED` | `403` | `"Beez cannot read that folder. Grant read permission in macOS settings or choose another folder."` | S01_018 | Permission alert panel (`hub.import.permission`). |
| `PATH_FORBIDDEN` | `403` | `"Access denied. File path must stay inside the managed workspace allowlist."` | S01_023 | Error alert panel (`files.error.load`). |
| `WORKSPACE_NOT_FOUND` | `404` | `"Workspace was not found."` | S01_008, S01_009 | Error alert panel; redirect/prompt to Workspace hub. |
| `WORKSPACE_DIR_MISSING` | `404` | `"The managed folder for {name} is missing on disk. Remove this entry or import the workspace again."` | S01_009 | Missing-folder alert panel (`hub.switch.missing`) with "Remove broken entry" action. |
| `FILE_NOT_FOUND` | `404` | `"Requested workspace file was not found."` | S01_020, S01_023 | Error alert panel (`files.error.load`). |
| `LESSON_NOT_FOUND` | `404` | `"Lesson {lessonId} was not found in this workspace. Return to Lessons to pick another file."` | S03_015 | Missing lesson panel (`reader.error.notfound`) with link to Lessons. |
| `QUIZ_NOT_FOUND` | `404` | `"Quiz session was not found."` | S02_012 | Error alert panel with link back to Today's session. |
| `QUESTION_NOT_FOUND` | `404` | `"Question was not found in this quiz."` | S02_014 | Error alert panel. |
| `GENERATION_IN_PROGRESS` | `409` | `"Lesson generation is already in progress for this workspace."` | S03_020 | Non-blocking warning/info banner; keeps Generate button disabled until current run completes. |
| `QUIZ_ALREADY_COMPLETED` | `409` | `"This quiz has already been completed."` | S02_003 | Navigate/display completion summary or reload Today's session. |
| `INVALID_WORKSPACE` | `422` | `"No recognizable /teach files found in that folder. Choose a folder containing MISSION.md, REVIEW.md, lessons, or learning records."` | S01_019 | Error alert panel (`hub.import.invalid`). |
| `NO_PRIOR_SESSION` | `422` | `"No prior session to recall yet."` | S02_002 | Stage 1 empty state (`today.stage1.empty`). |
| `SAME_DAY_RECALL_BLOCKED` | `422` | `"Daily recall runs on a later calendar day, never same-day."` | S02_005, S02_006 | Stage 1 skipped-same-day state (`today.stage1.sameday`). |
| `NO_DUE_REVIEWS` | `422` | `"No reviews due today."` | S02_002, S02_007 | Stage 2 empty state (`today.stage2.empty`). |
| `PROVIDER_NOT_CONFIGURED` | `422` | `"Not configured. Set {envVar} in your environment and restart Beez."` | S04_014 | Inline helper / error panel (`settings.env.unconfigured`). |
| `AI_UNAVAILABLE` | `503` | `"Ollama is not running. Start Ollama and try again."` (or provider-specific cause detail) | S01_007, S02_011, S02_016, S03_017, S03_022, S03_023, S04_016, S04_017 | Degraded-mode banner (`today.banner.offline`, `lessons.offline.note`, `reader.qa.offline`) or retryable error panel (`quiz.error.grade`, `lessons.error.generate`, `settings.test.error`). |
| `AI_RESPONSE_INVALID` | `502` | `"The AI provider returned an invalid response after retry. Try again."` | S02_016, S03_022 | Retryable error panel (`quiz.error.grade`, `lessons.error.generate`) preserving learner input. |
| `DISK_WRITE_FAILED` | `500` | `"Could not write to the managed workspace on disk. Check permissions and try again."` | S01_013, S02_019 | Error alert panel; SQLite remains unchanged (never ahead of disk). |
| `INTERNAL_ERROR` | `500` | `"An unexpected local server error occurred. Try again."` | S04_008 | Error alert panel with "Try again" button (`dashboard.error.load`, `today.alert.error`). |

---

## 3. Environment Variables

Aligned with `architecture.md` and `.env.example`. **No secret value (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) is ever returned in any HTTP response, log line, `.beez/` file, or SQLite table.**

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `BEEZ_DATA_DIR` | No | Electron `app.getPath('userData')` (or `~/.beez` standalone) | Root directory for `beez.sqlite`, `settings.json`, and `workspaces/<slug>/`. |
| `BEEZ_API_PORT` | No | `3141` (dev) / `0` ephemeral (prod Electron) | TCP port on `127.0.0.1`. |
| `BEEZ_AI_PROVIDER` | No | Unset (auto-select: `anthropic` if `ANTHROPIC_API_KEY` set, else `openai-compatible` if `OPENAI_API_KEY` set, else `ollama`; overridden by `settings.json` when valid) | Explicit provider override: `ollama` \| `anthropic` \| `openai-compatible`. |
| `OLLAMA_BASE_URL` | No | `http://127.0.0.1:11434` | Local Ollama server base URL (also used by stub HTTP servers in tests). |
| `BEEZ_OLLAMA_MODEL` | No | `qwen2.5:7b` | Default Ollama model tag. |
| `ANTHROPIC_API_KEY` | No | Unset | Enables Anthropic provider when non-empty. Never returned over HTTP. |
| `ANTHROPIC_BASE_URL` | No | `https://api.anthropic.com` | Base URL for Anthropic API requests. |
| `BEEZ_ANTHROPIC_MODEL` | No | `claude-sonnet-5-5` | Anthropic model identifier. |
| `OPENAI_API_KEY` | No | Unset | Enables OpenAI-compatible provider when non-empty. Never returned over HTTP. |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | Base URL for OpenAI-compatible chat completions. |
| `BEEZ_OPENAI_MODEL` | No | `gpt-4.1-mini` | OpenAI-compatible model identifier. |

---

## 4. Endpoints

### 4.1 Health

#### `GET /v1/health`
- **Auth required:** None (local `127.0.0.1`).
- **Query parameters:** None.
- **Success response (`200 OK`):**
  ```json
  {
    "ok": true,
    "version": "1.0.0",
    "aiAvailable": true
  }
  ```
  - `ok`: `boolean` (`true`)
  - `version`: `string` (API contract/app version)
  - `aiAvailable`: `boolean` (cached or live fast health check of active provider, timeout <= 2s)
- **Error responses:** `500 INTERNAL_ERROR`.
- **UI state mapping:** Used by Electron main process on boot to detect server readiness, and optionally by App shell status pill.

---

### 4.2 Workspaces

#### `GET /v1/workspaces`
- **Auth required:** None.
- **Query parameters:** None.
- **Ordering:** Sorted by `updatedAt` descending, then `id` ascending.
- **Success response (`200 OK`):**
  ```json
  {
    "workspaces": [
      {
        "id": "road-to-devops",
        "slug": "road-to-devops",
        "displayName": "road-to-devops",
        "rootPath": "/Users/me/.beez/workspaces/road-to-devops",
        "importedFromPath": "/Users/sambalicious/Desktop/devops/road-to-devops",
        "directoryExists": true,
        "lastSessionDate": "2026-08-16",
        "counts": {
          "lessons": 10,
          "learningRecords": 18,
          "activeReviews": 10,
          "dueReviews": 10,
          "retiredReviews": 15,
          "sessionLogs": 13
        },
        "createdAt": "2026-12-15T10:00:00.000Z",
        "updatedAt": "2026-12-15T10:00:00.000Z"
      }
    ]
  }
  ```
  - `importedFromPath`: `string | null` (`null` for newly created workspaces).
  - `directoryExists`: `boolean` (`false` if the managed folder was deleted externally; enables `S01_009` warning UI).
  - `lastSessionDate`: `string | null` (`YYYY-MM-DD` of newest session log entry, or `null` if none).
  - `counts.dueReviews`: count of active (non-retired) items with `nextReview <= todayLocalDate`.
- **Error responses:** `500 INTERNAL_ERROR`.
- **UI state mapping:** `workspaces.length === 0` renders `Workspace hub` empty state (`hub.empty.heading`, `hub.empty.body`); non-empty renders workspace cards.

#### `POST /v1/workspaces`
- **Auth required:** None.
- **Request body:**
  ```json
  {
    "name": "Rust CLI",
    "why": "Ship a Rust CLI tool for log parsing at work",
    "successCriteria": ["Parse 1GB logs under 2s"],
    "constraints": ["4 hrs/week"],
    "outOfScope": ["Async web servers"]
  }
  ```
  - `name`: `string`, required, trimmed length `1..120`.
  - `why`: `string`, required, trimmed length `1..4000`.
  - `successCriteria`: `string[]`, optional (default `[]`), max 20 items, each trimmed length `1..500`.
  - `constraints`: `string[]`, optional (default `[]`), max 20 items, each trimmed length `1..500`.
  - `outOfScope`: `string[]`, optional (default `[]`), max 20 items, each trimmed length `1..500`.
- **Success response (`201 Created`):**
  ```json
  {
    "workspace": {
      "id": "rust-cli",
      "slug": "rust-cli",
      "displayName": "Rust CLI",
      "rootPath": "/Users/me/.beez/workspaces/rust-cli",
      "importedFromPath": null,
      "directoryExists": true,
      "lastSessionDate": null,
      "counts": {
        "lessons": 0,
        "learningRecords": 0,
        "activeReviews": 0,
        "dueReviews": 0,
        "retiredReviews": 0,
        "sessionLogs": 0
      },
      "createdAt": "2026-12-15T10:05:00.000Z",
      "updatedAt": "2026-12-15T10:05:00.000Z"
    }
  }
  ```
- **Error responses:**
  - `400 VALIDATION_ERROR`: blank `name` or `why`, or field exceeds max length (`details.fieldErrors` names exact fields, e.g. `{ name: "Name is required.", why: "Why must be at most 4000 characters." }`).
  - `400 INVALID_JSON`
  - `500 DISK_WRITE_FAILED`
- **Side effects & guarantees:**
  - Works 100% offline (zero AI calls).
  - Normalizes `name` to safe lowercase ASCII hyphenated `slug` (`<= 60` chars); if `slug` already exists on disk or in SQLite, disambiguates with `-2`, `-3`, etc. (`<= 64` chars total) without touching the existing workspace (`S01_003`, `S01_004`).
  - Atomically initializes `MISSION.md` (with `## Why`, `## Success looks like`, `## Constraints`, `## Out of scope` in `MISSION-FORMAT.md` order), `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/`, `learning-records/`, `reference/`, and `.beez/workspace.json` + `.beez/sessions.json`, then indexes into SQLite in one transaction.
  - On any disk failure, removes staging directory and leaves no SQLite row.
- **UI state mapping:** `201` closes dialog, shows `hub.toast.created`, and activates the new workspace. `400` maps `details.fieldErrors` to inline field errors (`form.field.error`).

#### `POST /v1/workspaces/refine-mission`
- **Auth required:** None.
- **Request body:**
  ```json
  {
    "name": "DevOps",
    "why": "Learn DevOps",
    "successCriteria": [],
    "constraints": [],
    "outOfScope": []
  }
  ```
  - Same field bounds as `POST /v1/workspaces` (`name` optional `0..120`; `why` required `1..4000`).
- **Success response (`200 OK`):**
  ```json
  {
    "questions": [
      "What concrete production system or workflow will you ship in 90 days?",
      "Which cloud provider and stack will you anchor on first?"
    ],
    "suggestedMission": {
      "why": "Transition into a DevOps role by shipping an AWS-hosted containerized service with CI/CD and Terraform.",
      "successCriteria": [
        "Deploy a containerized app to AWS with automated GitHub Actions CI/CD",
        "Provision infrastructure declaratively with Terraform"
      ],
      "constraints": ["10-15 hours/week alongside full-time work"],
      "outOfScope": ["Multi-cloud setups before AWS fundamentals are solid"]
    }
  }
  ```
- **Error responses:**
  - `400 VALIDATION_ERROR`
  - `503 AI_UNAVAILABLE`: AI provider unreachable or timed out (60s timeout).
  - `502 AI_RESPONSE_INVALID`: Model returned malformed JSON after 1 repair retry.
- **Side effects:** None (read-only AI call; creates no files or DB rows).
- **UI state mapping:** `200` displays AI suggestion panel with Accept/Keep actions (`S01_006`). `503`/`502` shows inline alert while keeping `Save workspace` enabled (`S01_007`).

#### `POST /v1/workspaces/import`
- **Auth required:** None.
- **Request body:**
  ```json
  {
    "sourcePath": "/Users/sambalicious/Desktop/devops/road-to-devops"
  }
  ```
  - `sourcePath`: `string`, required, trimmed length `1..4096`, must be an absolute path without null bytes.
- **Success response (`201 Created`):**
  ```json
  {
    "workspace": {
      "id": "road-to-devops",
      "slug": "road-to-devops",
      "displayName": "road-to-devops",
      "rootPath": "/Users/me/.beez/workspaces/road-to-devops",
      "importedFromPath": "/Users/sambalicious/Desktop/devops/road-to-devops",
      "directoryExists": true,
      "lastSessionDate": "2026-08-16",
      "counts": {
        "lessons": 10,
        "learningRecords": 18,
        "activeReviews": 10,
        "dueReviews": 10,
        "retiredReviews": 15,
        "sessionLogs": 13
      },
      "createdAt": "2026-12-15T10:10:00.000Z",
      "updatedAt": "2026-12-15T10:10:00.000Z"
    },
    "warnings": [
      {
        "code": "SYMLINK_SKIPPED",
        "message": "Skipped symlink lessons/escape.html during import.",
        "path": "lessons/escape.html"
      }
    ]
  }
  ```
  - `warnings`: `OperationWarning[]` (empty array `[]` when no symlinks or parse issues occurred).
- **Error responses:**
  - `400 VALIDATION_ERROR`: empty or relative `sourcePath`, or contains null byte.
  - `403 PERMISSION_DENIED`: `sourcePath` unreadable (`EACCES`/`EPERM`). Message: `"Beez cannot read that folder. Grant read permission in macOS settings or choose another folder."` (`S01_018`).
  - `404 FILE_NOT_FOUND`: `sourcePath` does not exist or is not a directory.
  - `413 IMPORT_TOO_LARGE`: Total allowlisted files exceed 20 MB.
  - `422 INVALID_WORKSPACE`: Folder contains none of `MISSION.md`, `REVIEW.md`, `NOTES.md`, `lessons/`, or `learning-records/` (`S01_019`).
  - `500 DISK_WRITE_FAILED`: Staging copy or atomic rename failed (`S01_013`).
- **Side effects & guarantees:**
  - **Strictly read-only on `sourcePath`** (never modifies mtimes, contents, or permissions of source).
  - Copies only allowlisted teach files (`MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, root `GLOSSARY.md` if present, `learning-records/*.md`, `lessons/*.html`, `reference/*`) into a staging folder under `BEEZ_DATA_DIR/workspaces/.staging-<rand>/`, skipping hidden directories (`.kilo/`, `.git/`, `.DS_Store`), `node_modules/`, and all symlinks (recording skipped symlinks in `warnings`).
  - Initializes any missing standard files/folders (`NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/`, `learning-records/`, `reference/`) empty in the managed copy (`S01_017`).
  - Allocates unique slug (appending `-2`, `-3` on re-import so prior managed copy is untouched, `S01_014`).
  - Atomically renames staging folder into place and indexes into SQLite in one transaction. On any failure, cleans up staging folder completely and writes zero SQLite rows.
- **UI state mapping:** `201` shows `hub.import.success` panel with interpolated counts and any warnings; `403` shows `hub.import.permission`; `422` shows `hub.import.invalid`; `500` shows actionable copy-failed error panel.

#### `GET /v1/workspaces/:workspaceId`
- **Auth required:** None.
- **Path parameters:** `workspaceId` (`WorkspaceIdSchema`).
- **Success response (`200 OK`):**
  ```json
  {
    "workspace": {
      "id": "road-to-devops",
      "slug": "road-to-devops",
      "displayName": "road-to-devops",
      "rootPath": "/Users/me/.beez/workspaces/road-to-devops",
      "importedFromPath": "/Users/sambalicious/Desktop/devops/road-to-devops",
      "directoryExists": true,
      "lastSessionDate": "2026-08-16",
      "glossaryPath": "reference/GLOSSARY.md",
      "counts": {
        "lessons": 10,
        "learningRecords": 18,
        "activeReviews": 10,
        "dueReviews": 10,
        "retiredReviews": 15,
        "sessionLogs": 13
      },
      "createdAt": "2026-12-15T10:00:00.000Z",
      "updatedAt": "2026-12-15T10:00:00.000Z"
    }
  }
  ```
  - `glossaryPath`: `string | null` (`"reference/GLOSSARY.md"`, `"GLOSSARY.md"`, or `null`).
- **Error responses:**
  - `404 WORKSPACE_NOT_FOUND`: ID not in SQLite registry.
  - `404 WORKSPACE_DIR_MISSING`: ID exists in SQLite, but `rootPath` is missing on disk (`S01_009`). `details: { workspaceId, displayName }`.
- **UI state mapping:** Called when switching workspaces. `404 WORKSPACE_DIR_MISSING` renders `hub.switch.missing` alert with "Remove broken entry" CTA.

#### `DELETE /v1/workspaces/:workspaceId`
- **Auth required:** None.
- **Path parameters:** `workspaceId` (`WorkspaceIdSchema`).
- **Success response (`200 OK`):**
  ```json
  {
    "deleted": true,
    "workspaceId": "rust-cli",
    "removedManagedDir": true
  }
  ```
  - `removedManagedDir`: `boolean` (`false` if the managed directory was already missing on disk, e.g., when removing a broken registry entry in `S01_009`).
- **Error responses:**
  - `404 WORKSPACE_NOT_FOUND`: ID not in SQLite registry.
  - `500 DISK_WRITE_FAILED`: Failed to delete managed directory.
- **Side effects:** Deletes ONLY the managed directory under `BEEZ_DATA_DIR/workspaces/<workspaceId>/` (if present) and cascades deletion of all rows for `workspace_id` in `beez.sqlite`. Never touches `importedFromPath`.
- **Idempotency:** Second call returns `404 WORKSPACE_NOT_FOUND`.

---

### 4.3 Today's Session

#### `GET /v1/workspaces/:workspaceId/today`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Success response (`200 OK`):**
  ```json
  {
    "workspaceId": "road-to-devops",
    "localDate": "2026-12-15",
    "aiAvailable": true,
    "stage1": {
      "status": "active",
      "sourceSessionDate": "2026-08-16",
      "activeQuizId": null,
      "explanation": "Cover topics from your 2026-08-16 session."
    },
    "stage2": {
      "status": "active",
      "dueCount": 10,
      "completedTodayCount": 0,
      "activeQuizId": null,
      "dueItems": [
        {
          "itemNumber": 24,
          "prompt": "Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.",
          "stage": "1d",
          "nextReview": "2026-08-17",
          "isOverdue": true,
          "misses": 4,
          "sourceRef": "session-2026-07-18"
        }
      ]
    },
    "stage3": {
      "status": "locked",
      "skippedAt": null,
      "reason": "Complete daily recall and due reviews before starting new material."
    },
    "allRequiredComplete": false
  }
  ```
  - **`stage1` discriminated union (`Stage1StateSchema`):**
    - `{ status: "empty", sourceSessionDate: null, activeQuizId: null, explanation: "No prior session to recall yet." }`
    - `{ status: "skipped_same_day", sourceSessionDate: "<localDate>", activeQuizId: null, explanation: "Daily recall runs on a later calendar day, never same-day." }`
    - `{ status: "active", sourceSessionDate: "<YYYY-MM-DD>", activeQuizId: string | null, explanation: string }`
    - `{ status: "completed", sourceSessionDate: "<YYYY-MM-DD>", activeQuizId: null, explanation: string }`
  - **`stage2` discriminated union (`Stage2StateSchema`):**
    - `{ status: "empty", dueCount: 0, completedTodayCount: 0, activeQuizId: null, dueItems: [] }`
    - `{ status: "completed", dueCount: 0, completedTodayCount: number, activeQuizId: null, dueItems: [] }`
    - `{ status: "active", dueCount: number, completedTodayCount: number, activeQuizId: string | null, dueItems: DueReviewPreview[] }`
    - **Note:** `dueItems` NEVER contains the raw `correction` answer text—only the extracted retrieval `prompt` (`Ask: "..."` fallback), `stage`, `nextReview`, `isOverdue` (`nextReview < localDate`), `misses`, and `sourceRef` (`string | null`). Ordered by `nextReview` ascending, then `itemNumber` ascending.
  - **`stage3` discriminated union (`Stage3StateSchema`):**
    - `{ status: "locked", skippedAt: null, reason: string }` (when `stage1.status === "active"` OR `stage2.status === "active"`, and not skipped today)
    - `{ status: "unlocked", skippedAt: null, reason: null }` (when neither Stage 1 nor Stage 2 is `"active"`)
    - `{ status: "skipped", skippedAt: "<ISO timestamp>", reason: string }` (when explicitly bypassed today via `POST .../today/skip-stage3`; Stage 1/2 remain pending)
  - `allRequiredComplete`: `boolean` (`true` when `stage1.status !== "active" && stage2.status !== "active"` and at least one of Stage 1 or Stage 2 was completed today).
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 INTERNAL_ERROR`.
- **UI state mapping:** `aiAvailable === false` shows `today.banner.offline` and disables quiz start buttons while keeping `stage2.dueItems` readable (`S02_011`). `500` shows `today.alert.error` with Retry.

#### `POST /v1/workspaces/:workspaceId/today/skip-stage3`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Request body:**
  ```json
  {
    "confirmed": true
  }
  ```
  - `confirmed`: `boolean`, must be `true` (`400 VALIDATION_ERROR` otherwise).
- **Success response (`200 OK`):** Returns the updated `TodaySessionResponse` (with `stage3.status === "skipped"` and `stage3.skippedAt` set; `stage1` and `stage2` remain unchanged/pending).
- **Error responses:** `400 VALIDATION_ERROR`, `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 DISK_WRITE_FAILED`.
- **Side effects & idempotency:** Persists `stage3Skipped: true` and `stage3SkippedAt` for `localDate` in `<workspace>/.beez/sessions.json` atomically. Calling again on the same day is idempotent and returns `200 OK`.

---

### 4.4 Quizzes

#### `POST /v1/workspaces/:workspaceId/quizzes`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Request body:**
  ```json
  {
    "type": "daily_recall",
    "lessonId": null
  }
  ```
  - `type`: `"daily_recall" | "spaced_review" | "lesson_check"`, required.
  - `lessonId`: `string | null`, optional (defaults to `null`). Required (`^\d{4}$`) when `type === "lesson_check"`; must be `null` or omitted for `daily_recall` and `spaced_review`.
- **Resume / deduplication rule:**
  - Under `withWorkspaceLock(workspaceId)`, the server checks `<workspace>/.beez/quizzes/` for an existing quiz with `status === "in_progress"`, `type === req.type`, `date === localDate`, and `lessonId === (req.lessonId ?? null)`.
  - If found, returns `200 OK` with `{ quiz, resumed: true }` (no duplicate quiz created).
  - Otherwise creates a new quiz, writes `.beez/quizzes/<quizId>.json` atomically, and returns `201 Created` with `{ quiz, resumed: false }`.
- **Success response (`201 Created` or `200 OK` on resume):**
  ```json
  {
    "resumed": false,
    "quiz": {
      "id": "qz_01j9x7k3m2p4q5r6",
      "workspaceId": "road-to-devops",
      "type": "spaced_review",
      "date": "2026-12-15",
      "status": "in_progress",
      "lessonId": null,
      "sourceSessionDate": null,
      "questions": [
        {
          "id": "q_1",
          "index": 0,
          "kind": "free_text",
          "prompt": "Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.",
          "options": null,
          "reviewItemNumber": 24,
          "attempt": null
        }
      ],
      "answeredCount": 0,
      "totalCount": 1,
      "createdAt": "2026-12-15T10:15:00.000Z",
      "completedAt": null
    }
  }
  ```
  - **No-hints / no-leak guarantee:** `QuizQuestionPublic` NEVER exposes `correction`, `expectedConcepts`, or `correctOptionIndex`.
  - For `kind === "mcq"`, `options` is `string[]` (length `3..5`, every option within `±15%` of mean character length and stripped of bold/italic/numbering hints; if AI fails repair retry, server converts the question to `kind: "free_text"` with `options: null`, satisfying `S02_021`, `S02_022`).
  - For `kind === "free_text"`, `options` is `null`.
  - `reviewItemNumber`: `number | null` (set for `spaced_review` items; `null` for `daily_recall`/`lesson_check`).
  - `sourceSessionDate`: `string | null` (`YYYY-MM-DD` for `daily_recall`; `null` otherwise).
- **Error responses:**
  - `400 VALIDATION_ERROR`: invalid `type` or missing/unexpected `lessonId`.
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 LESSON_NOT_FOUND`.
  - `409 QUIZ_ALREADY_COMPLETED`: `daily_recall` already completed for `localDate`.
  - `422 NO_PRIOR_SESSION`: `daily_recall` requested with no prior session log.
  - `422 SAME_DAY_RECALL_BLOCKED`: `daily_recall` requested when newest session log is today (`S02_005`).
  - `422 NO_DUE_REVIEWS`: `spaced_review` requested with 0 due items.
  - `503 AI_UNAVAILABLE`: AI provider unreachable (required to generate/grade).
  - `502 AI_RESPONSE_INVALID`: Model returned invalid JSON after 1 repair retry.
  - `500 DISK_WRITE_FAILED`.

#### `GET /v1/workspaces/:workspaceId/quizzes/:quizId`
- **Auth required:** None.
- **Path parameters:** `workspaceId`, `quizId`.
- **Success response (`200 OK`):**
  ```json
  {
    "quiz": { /* QuizDetailSchema */ },
    "completion": null
  }
  ```
  - `completion`: `CompleteQuizResponse | null` (`null` while `status === "in_progress"`; populated once `status === "completed"`).
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 QUIZ_NOT_FOUND`.

#### `POST /v1/workspaces/:workspaceId/quizzes/:quizId/answers`
- **Auth required:** None.
- **Path parameters:** `workspaceId`, `quizId`.
- **Request body:**
  ```json
  {
    "questionId": "q_1",
    "answerText": "t3.micro for Free Tier, ENA-enabled AMI for Nitro, exact SSM parameter path.",
    "selectedOptionIndex": null
  }
  ```
  - `questionId`: `string`, required.
  - `answerText`: `string | null`, optional. Required for `free_text` questions (trimmed length `1..10000`; empty/whitespace returns `400 VALIDATION_ERROR` with `"Enter an answer before submitting."`, `S02_023`).
  - `selectedOptionIndex`: `number | null`, optional. Required integer `0 <= idx < options.length` for `mcq` questions.
- **Success response (`200 OK`):**
  ```json
  {
    "idempotent": false,
    "quizId": "qz_01j9x7k3m2p4q5r6",
    "attempt": {
      "questionId": "q_1",
      "submittedAnswer": "t3.micro for Free Tier, ENA-enabled AMI for Nitro, exact SSM parameter path.",
      "selectedOptionIndex": null,
      "verdict": "nailed",
      "feedback": "Clean recall of all three links in the RunInstances chain.",
      "reExplanation": null,
      "sourceRef": "session-2026-07-18",
      "gradedAt": "2026-12-15T10:16:12.000Z",
      "reviewUpdate": {
        "action": "advanced",
        "itemNumber": 24,
        "previousStage": "1d",
        "newStage": "3d",
        "nextReview": "2026-12-18",
        "misses": 4
      }
    },
    "answeredCount": 1,
    "totalCount": 10,
    "allAnswered": false
  }
  ```
  - `idempotent`: `boolean` (`true` if `questionId` was already graded; returns the original persisted `attempt` without re-grading or mutating disk/DB, `S02_024`, `S02_025`).
  - `attempt.verdict`: `"nailed" | "missed"`.
  - `attempt.reExplanation`: `string | null` (`null` when `verdict === "nailed"`; non-empty concise grounded re-explanation when `verdict === "missed"`).
  - `attempt.sourceRef`: `string | null` (revealed only after grading).
  - `attempt.reviewUpdate`: `ReviewUpdateResult | null` (`null` when a `daily_recall`/`lesson_check` question is nailed and no review row changed; populated for every `spaced_review` question and every missed `daily_recall`/`lesson_check` question):
    - `action`: `"advanced" | "retired" | "reset" | "created"`
    - `itemNumber`: `number` (positive integer)
    - `previousStage`: `"1d" | "3d" | "7d" | null` (`null` when `action === "created"`)
    - `newStage`: `"1d" | "3d" | "7d" | "retired"`
    - `nextReview`: `string` (`YYYY-MM-DD` or `"retired"`)
    - `misses`: `number` (integer `>= 0`)
- **Error responses:**
  - `400 VALIDATION_ERROR`: empty/whitespace `answerText` (`"Enter an answer before submitting."`), out-of-range `selectedOptionIndex`, or mismatched input type.
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 QUIZ_NOT_FOUND`, `404 QUESTION_NOT_FOUND`.
  - `409 QUIZ_ALREADY_COMPLETED`.
  - `503 AI_UNAVAILABLE`: AI grading failed or timed out (60s). Disk and SQLite are untouched (`S02_016`).
  - `502 AI_RESPONSE_INVALID`: Model output failed Zod validation after 1 repair retry. Disk and SQLite untouched.
  - `500 DISK_WRITE_FAILED`: Atomic write to `REVIEW.md` or `.beez/` failed; SQLite is NOT updated (`S02_019`).
- **Side effects & ordering:**
  - Serialized per workspace via `withWorkspaceLock(workspaceId)` (`S02_025`).
  - Review scheduling rules:
    - **Nailed (`spaced_review`):** `1d -> 3d (+3d)`, `3d -> 7d (+7d)`, `7d -> retired` (`nextReview = "retired"`, `retiredOn = localDate`, moved from `## Active items` to `## Retired items (nailed)`).
    - **Missed (`spaced_review`):** `newStage = "1d"`, `nextReview = addLocalDays(localDate, 1)`, `misses = misses + 1`.
    - **Missed (`daily_recall` / `lesson_check`):** If an active review item matches the missed concept, resets that existing row (`action: "reset"`, `stage: "1d"`, `nextReview: tomorrow`, `misses + 1`, `S02_027`); otherwise allocates `max(all active & retired itemNumber) + 1` and appends a new row (`action: "created"`, `stage: "1d"`, `nextReview: tomorrow`, `misses: 1`, `sourceRef: "session-<sourceDate>"` or `"lesson-<lessonId>"`, `S02_026`).
  - Write order: atomic `REVIEW.md` write (preserving preamble, headers, and untouched rows verbatim, `S02_020`) -> atomic `.beez/quizzes/<quizId>.json` write -> single SQLite transaction.
- **UI state mapping:** `200` shows `quiz.verdict.nailed` or `quiz.verdict.missed` + `reExplanation` and unlocks `Next question`. `503`/`502` shows `quiz.error.grade` while preserving learner's typed answer. `500 DISK_WRITE_FAILED` shows error alert without advancing.

#### `POST /v1/workspaces/:workspaceId/quizzes/:quizId/complete`
- **Auth required:** None.
- **Path parameters:** `workspaceId`, `quizId`.
- **Request body:** None (empty body or `{}`).
- **Success response (`200 OK`):**
  ```json
  {
    "quizId": "qz_01j9x7k3m2p4q5r6",
    "type": "lesson_check",
    "completedAt": "2026-12-15T10:20:00.000Z",
    "score": {
      "nailedCount": 2,
      "missedCount": 1,
      "skippedCount": 0,
      "totalCount": 3
    },
    "filesWritten": [
      "REVIEW.md",
      "learning-records/0019-docker-compose-networking.md",
      "NOTES.md"
    ],
    "learningRecord": {
      "number": 19,
      "numberPadded": "0019",
      "slug": "docker-compose-networking",
      "path": "learning-records/0019-docker-compose-networking.md",
      "title": "Docker Compose Networking",
      "criterion": "demonstrated_understanding"
    },
    "noLearningRecordReason": null,
    "sessionLogDate": "2026-12-15",
    "warnings": []
  }
  ```
  - `filesWritten`: `string[]` (workspace-relative paths written or updated across the quiz + completion, e.g., `"REVIEW.md"`, `"learning-records/0019-..."`, `"NOTES.md"`).
  - `learningRecord`: `CreatedLearningRecord | null` (`null` when no criterion met or write failed).
  - `noLearningRecordReason`: `string | null` (e.g., `"No new learning record written (no criterion met)."` when `learningRecord === null` and no error occurred; `null` when a record was written).
  - `warnings`: `OperationWarning[]` (if writing the learning record fails on disk per `S03_003`, returns `{ code: "LEARNING_RECORD_WRITE_FAILED", message: "Could not write learning-records/0019-....md. Quiz score was saved.", path: "learning-records/0019-....md" }` and leaves SQLite without a phantom row).
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 QUIZ_NOT_FOUND`, `500 DISK_WRITE_FAILED` (only if `NOTES.md` or `.beez/sessions.json` fails to write).
- **Side effects & idempotency:**
  - Idempotent: if quiz is already `completed`, returns the persisted `CompleteQuizResponse` with `200 OK` without duplicating `NOTES.md` bullets or creating a second learning record.
  - **Learning record evaluation:** Runs only when at least one question was answered and evidence exists (mere exposure / all missed or skipped -> `learningRecord: null`, `noLearningRecordReason: "No new learning record written (no criterion met)."`, `S03_004`). For `lesson_check`, requires at least 2 of 3 questions nailed (or explicit AI criterion match for `corrected_misconception` / `disclosed_prior_knowledge` / `mission_shift` per `S03_001`). Next `NNNN` = `max(existing 4-digit prefixes in learning-records/) + 1` (`S03_002`).
  - **Session log append (`NOTES.md`):** Appends activity bullets under `### <localDate>` beneath `## Session log`. If `### <localDate>` already exists today, appends bullets to that heading without duplicating it (`S03_006`). If `### <localDate>` does not exist, inserts it at the top of `## Session log` (newest-first, `S03_005`). If `## Session log` is missing, appends `## Session log\n\n### <localDate>` at the bottom of `NOTES.md` (`S03_007`). Never modifies earlier dated entries or prose above `## Session log`.
  - Updates `.beez/sessions.json`, `.beez/quizzes/<quizId>.json`, and SQLite in one transaction.
- **UI state mapping:** `200` displays `quiz.summary.heading`, `quiz.summary.files` (or `quiz.summary.no_lr`), and any `warnings` as an error alert without hiding the quiz score (`S03_003`).

---

### 4.5 Lessons

#### `GET /v1/workspaces/:workspaceId/lessons`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Ordering:** Ascending by numeric `number` (`1, 2, ..., N`), then `slug` ascending.
- **Success response (`200 OK`):**
  ```json
  {
    "lessons": [
      {
        "id": "0010",
        "number": 10,
        "numberPadded": "0010",
        "slug": "docker-compose-fundamentals",
        "filename": "0010-docker-compose-fundamentals.html",
        "path": "lessons/0010-docker-compose-fundamentals.html",
        "title": "Docker Compose Fundamentals",
        "topicTag": "Containers & Docker",
        "status": "saved",
        "mtimeIso": "2026-08-15T14:22:00.000Z",
        "sizeBytes": 18432
      }
    ]
  }
  ```
  - `title`: Extracted from `<title>` tag; if missing or empty, falls back to humanized slug (e.g., `"0011-untitled-topic.html"` -> `"Untitled topic"`, `S03_009`).
  - `status`: `"saved" | "quizzed"` (`"quizzed"` if a `lesson_check` quiz for this `lessonId` has been completed).
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 INTERNAL_ERROR`.
- **UI state mapping:** `lessons.length === 0` renders `lessons.empty.heading` + `lessons.empty.action` (`S03_010`).

#### `POST /v1/workspaces/:workspaceId/lessons/generate`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Request body:**
  ```json
  {
    "topicFocus": "GitHub Actions CI"
  }
  ```
  - `topicFocus`: `string | null`, optional (default `null`). When `null` or empty/whitespace, server auto-selects next ZPD topic from `MISSION.md`, `learning-records/`, `NOTES.md`, and `RESOURCES.md` (`S03_019`). Max length `200` chars.
- **Success response (`201 Created`):**
  ```json
  {
    "lesson": {
      "id": "0011",
      "number": 11,
      "numberPadded": "0011",
      "slug": "github-actions-ci",
      "filename": "0011-github-actions-ci.html",
      "path": "lessons/0011-github-actions-ci.html",
      "title": "GitHub Actions CI",
      "topicTag": "Git & CI/CD",
      "status": "saved",
      "mtimeIso": "2026-12-15T10:25:00.000Z",
      "sizeBytes": 16240
    }
  }
  ```
- **Error responses:**
  - `400 VALIDATION_ERROR`: `topicFocus` exceeds 200 characters.
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`.
  - `409 GENERATION_IN_PROGRESS`: Another lesson generation is currently running for this `workspaceId` (`S03_020`).
  - `503 AI_UNAVAILABLE`: AI provider unreachable or timed out (120s timeout). Zero partial files written (`S03_022`, `S03_023`).
  - `502 AI_RESPONSE_INVALID`: Model returned invalid JSON after 1 repair retry. Zero partial files written.
  - `500 DISK_WRITE_FAILED`: Atomic write failed; temp file unlinked, zero partial `.html` files left.
- **Side effects & guarantees:**
  - Acquires per-workspace generation lock (rejects concurrent request with `409 GENERATION_IN_PROGRESS`, ensuring sequential `max(existing) + 1` numbering never collides, `S03_020`).
  - Server renders the AI's Zod-validated structured JSON (`generateLesson`) into the canonical Tufte-inspired printable HTML template guaranteeing printable CSS, related links (when present), primary source recommendation (preferring `RESOURCES.md`), and follow-up-question reminder (`S03_018`, `S03_021`).
  - Writes `lessons/NNNN-slug.html` via single atomic temp+fsync+rename, then indexes into SQLite.
- **UI state mapping:** `201` shows `lessons.toast.generated` and navigates to `Lesson reader` for `lesson.id`. `503`/`502`/`500` shows `lessons.error.generate` with Try again.

#### `GET /v1/workspaces/:workspaceId/lessons/:lessonId`
- **Auth required:** None.
- **Path parameters:** `workspaceId`, `lessonId` (`^\d{4}$`).
- **Success response (`200 OK`):**
  ```json
  {
    "lesson": {
      "id": "0010",
      "number": 10,
      "numberPadded": "0010",
      "slug": "docker-compose-fundamentals",
      "filename": "0010-docker-compose-fundamentals.html",
      "path": "lessons/0010-docker-compose-fundamentals.html",
      "title": "Docker Compose Fundamentals",
      "topicTag": "Containers & Docker",
      "status": "saved",
      "mtimeIso": "2026-08-15T14:22:00.000Z",
      "sizeBytes": 18432,
      "primarySource": {
        "title": "Docker Compose Overview",
        "url": "https://docs.docker.com/compose/",
        "note": "Official reference from RESOURCES.md"
      },
      "relatedLinks": [
        {
          "label": "Lesson 0009 — Containers & Docker Fundamentals",
          "href": "./0009-containers-and-docker-fundamentals.html"
        }
      ],
      "sanitizedHtml": "<!DOCTYPE html>..."
    }
  }
  ```
  - `primarySource`: `LessonPrimarySource | null` (`null` if not extractable from legacy hand-written HTML).
  - `relatedLinks`: `LessonRelatedLink[]` (empty array `[]` if none extracted).
  - `sanitizedHtml`: `string` — server reads the managed HTML file (max 2 MB), strips all untrusted `<script>` tags and `on*` inline event attributes, injects strict `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-<nonce>'; connect-src 'none'; form-action 'none'; base-uri 'none';">`, and appends one server-owned `<script nonce="<nonce>">` bridge for `postMessage` (`beez:navigate` and `beez:print`). Frontend renders strictly inside `<iframe srcDoc={lesson.sanitizedHtml} sandbox="allow-scripts allow-modals" />` (never `allow-same-origin`, `S03_011`, `S03_012`).
- **Error responses:**
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`.
  - `404 LESSON_NOT_FOUND`: `lessonId` not found (`S03_015`).
  - `413 PAYLOAD_TOO_LARGE`: HTML file exceeds 2 MB.
  - `403 PATH_FORBIDDEN`: Lesson file is a symlink escaping workspace.
- **UI state mapping:** `404 LESSON_NOT_FOUND` renders `reader.error.notfound` with back link to Lessons.

#### `POST /v1/workspaces/:workspaceId/lessons/:lessonId/qa`
- **Auth required:** None.
- **Path parameters:** `workspaceId`, `lessonId`.
- **Request body:**
  ```json
  {
    "question": "When should I use named volumes vs bind mounts?"
  }
  ```
  - `question`: `string`, required, trimmed length `1..2000`.
- **Success response (`200 OK`):**
  ```json
  {
    "answerMarkdown": "Use **named volumes** for persistent database or app state managed by Docker...",
    "citedSources": [
      "lessons/0010-docker-compose-fundamentals.html",
      "MISSION.md",
      "learning-records/0018-containers-fundamentals.md"
    ]
  }
  ```
  - `citedSources`: `string[]` (workspace-relative file paths grounded in the response).
- **Error responses:**
  - `400 VALIDATION_ERROR`: empty/whitespace or > 2000 chars.
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 LESSON_NOT_FOUND`.
  - `503 AI_UNAVAILABLE`: AI provider unreachable (60s timeout, `S03_017`).
  - `502 AI_RESPONSE_INVALID`.
- **Side effects:** None (read-only; never modifies any workspace file, `S03_016`).
- **UI state mapping:** Appends answer to Q&A drawer; `503` shows `reader.qa.offline`.

---

### 4.6 Workspace Files & Review Tracker

> **Allowlist & path safety:** File endpoints operate strictly on allowlisted workspace-relative paths: `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `GLOSSARY.md` (if present at root), `learning-records/*.md`, and `reference/*` (including filenames with spaces such as `reference/shell commands.md`). Lessons (`lessons/*.html`) and `.beez/*` are excluded from the file editor (lessons are read via Section 4.5). Paths containing `..`, leading `/` or `\`, null bytes (`\0`), or symlinks resolving outside `workspaceRootReal` are rejected with `403 PATH_FORBIDDEN` (`S01_023`).

#### `GET /v1/workspaces/:workspaceId/files`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Ordering:** Grouped by `group` (`"core"` -> `"learning_records"` -> `"reference"`). Within `"core"`: `MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `GLOSSARY.md` (if present). Within `"learning_records"`: descending by filename (newest first). Within `"reference"`: ascending lexicographic by filename.
- **Success response (`200 OK`):**
  ```json
  {
    "files": [
      {
        "path": "MISSION.md",
        "name": "MISSION.md",
        "group": "core",
        "sizeBytes": 2140,
        "mtimeIso": "2026-12-15T10:00:00.000Z"
      },
      {
        "path": "learning-records/0018-containers-fundamentals.md",
        "name": "0018-containers-fundamentals.md",
        "group": "learning_records",
        "sizeBytes": 4210,
        "mtimeIso": "2026-08-12T18:00:00.000Z"
      },
      {
        "path": "reference/shell commands.md",
        "name": "shell commands.md",
        "group": "reference",
        "sizeBytes": 1820,
        "mtimeIso": "2026-07-10T12:00:00.000Z"
      }
    ]
  }
  ```
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 INTERNAL_ERROR`.

#### `GET /v1/workspaces/:workspaceId/files/content`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Query parameters:**
  - `path`: `string`, required (URL-encoded workspace-relative path, e.g., `?path=reference%2Fshell%20commands.md`).
- **Success response (`200 OK`):**
  ```json
  {
    "path": "MISSION.md",
    "name": "MISSION.md",
    "group": "core",
    "content": "# Mission: Transition to DevOps\n...",
    "sizeBytes": 2140,
    "mtimeIso": "2026-12-15T10:00:00.000Z"
  }
  ```
- **Error responses:**
  - `400 VALIDATION_ERROR`: missing `path` query param.
  - `403 PATH_FORBIDDEN`: path outside allowlist, traversal (`..`), absolute path, null byte, or escaping symlink (`S01_023`).
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `404 FILE_NOT_FOUND`.
  - `413 PAYLOAD_TOO_LARGE`: file on disk exceeds 2 MB.

#### `PUT /v1/workspaces/:workspaceId/files/content`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Request body:**
  ```json
  {
    "path": "REVIEW.md",
    "content": "# Spaced Review Tracker\n..."
  }
  ```
  - `path`: `string`, required (allowlisted workspace-relative path).
  - `content`: `string`, required, UTF-8 byte length `<= 2,097,152` (2 MB; larger payloads return `413 PAYLOAD_TOO_LARGE`, `S01_024`).
- **Success response (`200 OK`):**
  ```json
  {
    "path": "REVIEW.md",
    "sizeBytes": 4820,
    "mtimeIso": "2026-12-15T10:30:00.000Z",
    "reindexed": true,
    "parseWarnings": [
      {
        "file": "REVIEW.md",
        "line": 28,
        "message": "Line 28 in REVIEW.md could not be parsed as a table row."
      }
    ]
  }
  ```
  - `parseWarnings`: `ParseWarning[]` (empty `[]` on clean parse; populated when saving malformed `REVIEW.md` table rows—file STILL saves to disk because the learner owns raw Markdown, valid rows remain indexed, and UI displays `files.warning.parse`, `S01_021`).
- **Error responses:**
  - `400 VALIDATION_ERROR`: missing `path` or non-string `content`.
  - `403 PATH_FORBIDDEN`: path outside allowlist, traversal, absolute path, null byte, or escaping symlink (`S01_023`).
  - `413 PAYLOAD_TOO_LARGE`: content > 2 MB (`S01_024`).
  - `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`.
  - `500 DISK_WRITE_FAILED`.
- **Side effects & concurrency:**
  - Works 100% offline (`S01_020`).
  - Serialized via `withWorkspaceLock(workspaceId)` (`S01_022`, `S04_011`).
  - Atomic temp+fsync+rename write to disk -> transactional SQLite re-index of the workspace (`REVIEW.md`, `NOTES.md`, `MISSION.md`, `learning-records/`). Directly updates Today's session and Progress dashboard (`S04_010`).
- **UI state mapping:** `200` shows `files.toast.saved` (and `files.warning.parse` if `parseWarnings.length > 0`) and invalidates workspace/today/dashboard/reviews queries. `413` shows `files.error.size`. `403`/`500` shows `files.error.load`.

#### `GET /v1/workspaces/:workspaceId/reviews`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Ordering:** `active` ordered by `nextReview` ascending, then `itemNumber` ascending. `retired` ordered by `retiredOn` descending (nulls last), then `itemNumber` ascending.
- **Success response (`200 OK`):**
  ```json
  {
    "localDate": "2026-12-15",
    "active": [
      {
        "itemNumber": 24,
        "correction": "RunInstances error chain: non-free-tier instance type -> ...",
        "prompt": "Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.",
        "sourceRef": "session-2026-07-18",
        "stage": "1d",
        "nextReview": "2026-08-17",
        "isDue": true,
        "isOverdue": true,
        "misses": 4,
        "retiredOn": null,
        "topicTag": "AWS & Virtualization"
      }
    ],
    "retired": [
      {
        "itemNumber": 1,
        "correction": "Type 2 hypervisor runs ON TOP OF a host OS...",
        "prompt": "What's the defining difference between a Type 1 and Type 2 hypervisor?",
        "sourceRef": "LR-0005",
        "stage": "retired",
        "nextReview": "retired",
        "isDue": false,
        "isOverdue": false,
        "misses": 0,
        "retiredOn": "2026-07-15",
        "topicTag": "AWS & Virtualization"
      }
    ],
    "parseWarnings": []
  }
  ```
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 INTERNAL_ERROR`.
- **UI state mapping:** Powers the `Review tracker` table tab inside `Workspace files & review tracker`.

---

### 4.7 Progress Dashboard

#### `GET /v1/workspaces/:workspaceId/dashboard`
- **Auth required:** None.
- **Path parameters:** `workspaceId`.
- **Success response (`200 OK`):**
  ```json
  {
    "workspaceId": "road-to-devops",
    "localDate": "2026-12-15",
    "isEmpty": false,
    "streak": {
      "currentDays": 0,
      "longestDays": 5,
      "lastActiveDate": "2026-08-16"
    },
    "dueReviewsCount": 10,
    "overdueReviewsCount": 10,
    "activeReviewsCount": 10,
    "retiredReviewsCount": 15,
    "dailyRecall": {
      "status": "pending",
      "sourceSessionDate": "2026-08-16"
    },
    "topicMastery": [
      {
        "topic": "Linux & Shell",
        "masteryPercent": 78,
        "learningRecordsCount": 2,
        "lessonsCount": 1,
        "retiredReviewsCount": 7,
        "activeReviewsCount": 2
      }
    ],
    "timeline": [
      {
        "id": "session:2026-08-16",
        "type": "session",
        "date": "2026-08-16",
        "title": "Session log — 2026-08-16",
        "subtitle": "REVIEW (3 due): #9 nailed, #24 reset, #25 reset",
        "targetPath": "NOTES.md",
        "lessonId": null
      }
    ]
  }
  ```
  - `isEmpty`: `boolean` (`true` when `sessionLogs === 0 && lessons === 0 && learningRecords === 0 && activeReviews === 0 && retiredReviews === 0`, triggering `dashboard.empty.heading`, `S04_009`).
  - `streak`:
    - `currentDays`: consecutive local calendar days ending on `localDate` or `addLocalDays(localDate, -1)` (multiple sessions on the same day count as 1, `S04_002`, `S04_003`).
    - `longestDays`: maximum consecutive-day run across all unique session dates (`S04_001`).
    - `lastActiveDate`: `string | null` (`YYYY-MM-DD`).
  - `dailyRecall.status`: `"pending" | "up_to_date" | "skipped_same_day" | "none"` (`S04_004`).
  - `dailyRecall.sourceSessionDate`: `string | null`.
  - `topicMastery`: computed deterministically using the `architecture.md` formula (clamped `0..100` integer, zero AI dependency, `S04_005`). Ordered by `masteryPercent` descending, then total items (`learningRecordsCount + lessonsCount + retiredReviewsCount + activeReviewsCount`) descending, then `topic` ascending.
  - `timeline`: includes `session`, `lesson`, `learning_record`, and `retired_review` events. Ordered reverse-chronologically by `date` (`YYYY-MM-DD` descending), with undated entries (`date: null`) placed last in deterministic order (`type` ascending, `id` ascending) — never producing `NaN` dates (`S04_006`).
- **Error responses:** `404 WORKSPACE_NOT_FOUND`, `404 WORKSPACE_DIR_MISSING`, `500 INTERNAL_ERROR`.
- **Consistency:** Reads run inside a SQLite read transaction, so concurrent `PUT .../files/content` saves return either the pre-save or post-save consistent snapshot (`S04_011`).
- **UI state mapping:** `isEmpty === true` renders guided empty state (`dashboard.empty.*`). `500` renders `dashboard.error.load` with Try again (`S04_008`).

---

### 4.8 AI Status, Provider Preference, and Connection Test

> **Contract note (D5 & S04_013/S04_014 alignment):** API keys are strictly environment-only (D5) and are never accepted, stored, or returned by the API. `PATCH /v1/ai/provider` allows switching the non-secret active provider preference (`ollama` | `anthropic` | `openai-compatible`) in `BEEZ_DATA_DIR/settings.json` only among providers whose env var is configured, satisfying `S04_012`, `S04_013`, and `S04_014` without violating D5.

#### `GET /v1/ai/status`
- **Auth required:** None.
- **Query parameters:** None.
- **Success response (`200 OK`):**
  ```json
  {
    "provider": "ollama",
    "model": "qwen2.5:7b",
    "baseUrl": "http://127.0.0.1:11434",
    "available": true,
    "detail": "Ollama reachable with model qwen2.5:7b.",
    "envHint": null,
    "dataDir": "/Users/me/Library/Application Support/Beez",
    "providers": [
      {
        "id": "ollama",
        "label": "Ollama (local default)",
        "configured": true,
        "active": true,
        "baseUrl": "http://127.0.0.1:11434",
        "model": "qwen2.5:7b",
        "envVar": null,
        "envHint": null
      },
      {
        "id": "anthropic",
        "label": "Anthropic (env)",
        "configured": false,
        "active": false,
        "baseUrl": "https://api.anthropic.com",
        "model": "claude-sonnet-5-5",
        "envVar": "ANTHROPIC_API_KEY",
        "envHint": "Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez."
      },
      {
        "id": "openai-compatible",
        "label": "OpenAI-compatible (env)",
        "configured": false,
        "active": false,
        "baseUrl": "https://api.openai.com/v1",
        "model": "gpt-4.1-mini",
        "envVar": "OPENAI_API_KEY",
        "envHint": "Not configured. Set OPENAI_API_KEY in your environment and restart Beez."
      }
    ]
  }
  ```
  - `provider`: `"ollama" | "anthropic" | "openai-compatible"` (currently active provider).
  - `available`: `boolean` (whether the active provider is currently reachable).
  - `detail`: `string` (human-readable status detail; e.g., `"Ollama is not running. Start Ollama and try again."` or `"Model qwen2.5:7b not found. Run: ollama pull qwen2.5:7b"`).
  - `envHint`: `string | null` (non-secret env guidance when relevant, `null` when configured/local).
  - `dataDir`: `string` (resolved `BEEZ_DATA_DIR` path shown in Settings Storage section).
  - `providers[]`: always contains all 3 providers in fixed order (`ollama`, `anthropic`, `openai-compatible`), never containing API keys.
- **Error responses:** `500 INTERNAL_ERROR`.
- **UI state mapping:** Drives global `shell.ai.ready` / `shell.ai.offline` pill (`S04_017`) and `AI & app settings` provider cards (`S04_012`).

#### `PATCH /v1/ai/provider`
- **Auth required:** None.
- **Request body:**
  ```json
  {
    "provider": "anthropic"
  }
  ```
  - `provider`: `"ollama" | "anthropic" | "openai-compatible"`, required. No other fields accepted (strict Zod `.strict()` rejects any attempt to send keys or URLs).
- **Success response (`200 OK`):** Returns the updated `AiStatusResponse` (`GET /v1/ai/status` shape).
- **Error responses:**
  - `400 VALIDATION_ERROR`: unknown provider or unexpected fields.
  - `422 PROVIDER_NOT_CONFIGURED`: requested `anthropic` without `ANTHROPIC_API_KEY` in env, or `openai-compatible` without `OPENAI_API_KEY` in env (`S04_014`). Message: `"Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez."` (or `OPENAI_API_KEY`). `details: { provider, envVar }`.
  - `500 DISK_WRITE_FAILED`: failed to write `BEEZ_DATA_DIR/settings.json`.
- **Side effects:** Writes `{ "activeProvider": "<provider>" }` atomically to `BEEZ_DATA_DIR/settings.json` (zero secrets).

#### `POST /v1/ai/test`
- **Auth required:** None.
- **Request body:** Optional `{}` or `{ "provider": "ollama" | "anthropic" | "openai-compatible" }` (defaults to active provider when omitted).
- **Success response (`200 OK`):**
  ```json
  {
    "provider": "ollama",
    "model": "qwen2.5:7b",
    "baseUrl": "http://127.0.0.1:11434",
    "reachable": true,
    "modelAvailable": true,
    "latencyMs": 42,
    "detail": "Connected to ollama (qwen2.5:7b) in 42 ms."
  }
  ```
  - When provider is unreachable or model is missing, returns `200 OK` with `reachable: false` (or `reachable: true, modelAvailable: false`) AND actionable `detail` (e.g., `"Ollama is not running. Start Ollama and try again."` or `"Model qwen2.5:7b is not installed. Run: ollama pull qwen2.5:7b"`), OR `503 AI_UNAVAILABLE`?
  - **Exact rule:** `POST /v1/ai/test` returns `200 OK` with `reachable: true, modelAvailable: true, latencyMs` on success (`S04_015`), and `503 AI_UNAVAILABLE` with `details: { provider, model, baseUrl, reachable, modelAvailable, latencyMs }` and actionable `error.message` when unreachable or model missing (`S04_016`). This keeps error handling uniform across all AI endpoints while giving Settings the exact cause detail.
- **Error responses:**
  - `400 VALIDATION_ERROR`
  - `422 PROVIDER_NOT_CONFIGURED`
  - `503 AI_UNAVAILABLE` (10s timeout; `error.message` explains whether Ollama is stopped or needs `ollama pull <model>`, `S04_016`).
- **UI state mapping:** `200` displays `settings.test.success`; `503` displays `settings.test.error` with `error.message`. Button disables while in flight to prevent stacked duplicate requests (`S04_018`).

---

## 5. Shared Contracts (`@beez/contracts`)

All schemas, types, and constants live in `packages/contracts` (single entry point `@beez/contracts`, zero runtime dependencies beyond `zod`). Backend implements and validates against these exact exports; Frontend imports them for API clients and MSW handlers.

### File Layout

```text
packages/contracts/
  package.json          # name: "@beez/contracts", exports: { ".": "./dist/index.js" }
  src/
    index.ts            # barrel re-exporting all modules below
    common.ts
    workspaces.ts
    today.ts
    quizzes.ts
    lessons.ts
    files.ts
    dashboard.ts
    ai.ts
```

### Exported Symbols by Module

| Module | Constants / Enums | Zod Schemas | Inferred TypeScript Types |
|---|---|---|---|
| `common.ts` | `API_CONTRACT_VERSION` (`"1.0.0"`), `ERROR_CODES`, `LIMITS` (`MAX_FILE_BYTES`, `MAX_IMPORT_BYTES`, `MAX_AI_RESPONSE_BYTES`, `MAX_WORKSPACE_NAME_LEN`, `MAX_MISSION_FIELD_LEN`, `MAX_MISSION_LIST_ITEMS`, `MAX_MISSION_ITEM_LEN`, `MAX_ANSWER_LEN`, `MAX_QA_QUESTION_LEN`, `MAX_TOPIC_FOCUS_LEN`, `MCQ_LENGTH_TOLERANCE`) | `IsoDateSchema`, `IsoDateTimeSchema`, `WorkspaceIdSchema`, `QuizIdSchema`, `QuestionIdSchema`, `LessonIdSchema`, `ErrorCodeSchema`, `ApiErrorSchema`, `OperationWarningSchema`, `ParseWarningSchema`, `HealthResponseSchema` | `ErrorCode`, `ApiError`, `OperationWarning`, `ParseWarning`, `HealthResponse` |
| `workspaces.ts` | — | `MissionFieldsSchema`, `WorkspaceCountsSchema`, `WorkspaceSummarySchema`, `WorkspaceDetailSchema`, `ListWorkspacesResponseSchema`, `CreateWorkspaceRequestSchema`, `CreateWorkspaceResponseSchema`, `GetWorkspaceResponseSchema`, `RefineMissionRequestSchema`, `RefineMissionResponseSchema`, `ImportWorkspaceRequestSchema`, `ImportWorkspaceResponseSchema`, `DeleteWorkspaceResponseSchema` | `MissionFields`, `WorkspaceCounts`, `WorkspaceSummary`, `WorkspaceDetail`, `ListWorkspacesResponse`, `CreateWorkspaceRequest`, `CreateWorkspaceResponse`, `GetWorkspaceResponse`, `RefineMissionRequest`, `RefineMissionResponse`, `ImportWorkspaceRequest`, `ImportWorkspaceResponse`, `DeleteWorkspaceResponse` |
| `today.ts` | — | `DueReviewPreviewSchema`, `Stage1StateSchema`, `Stage2StateSchema`, `Stage3StateSchema`, `TodaySessionResponseSchema`, `SkipStage3RequestSchema`, `SkipStage3ResponseSchema` | `DueReviewPreview`, `Stage1State`, `Stage2State`, `Stage3State`, `TodaySessionResponse`, `SkipStage3Request`, `SkipStage3Response` |
| `quizzes.ts` | `QUIZ_TYPES`, `QUIZ_STATUSES`, `QUESTION_KINDS`, `GRADING_VERDICTS`, `REVIEW_STAGES`, `LEARNING_RECORD_CRITERIA` | `QuizTypeSchema`, `QuizStatusSchema`, `QuestionKindSchema`, `GradingVerdictSchema`, `ReviewStageSchema`, `LearningRecordCriterionSchema`, `ReviewUpdateActionSchema`, `ReviewUpdateResultSchema`, `QuizAttemptSchema`, `QuizQuestionPublicSchema`, `QuizDetailSchema`, `CreateQuizRequestSchema`, `CreateQuizResponseSchema`, `GetQuizResponseSchema`, `SubmitAnswerRequestSchema`, `SubmitAnswerResponseSchema`, `QuizScoreSchema`, `CreatedLearningRecordSchema`, `CompleteQuizResponseSchema` | `QuizType`, `QuizStatus`, `QuestionKind`, `GradingVerdict`, `ReviewStage`, `LearningRecordCriterion`, `ReviewUpdateAction`, `ReviewUpdateResult`, `QuizAttempt`, `QuizQuestionPublic`, `QuizDetail`, `CreateQuizRequest`, `CreateQuizResponse`, `GetQuizResponse`, `SubmitAnswerRequest`, `SubmitAnswerResponse`, `QuizScore`, `CreatedLearningRecord`, `CompleteQuizResponse` |
| `lessons.ts` | `LESSON_STATUSES` | `LessonStatusSchema`, `LessonPrimarySourceSchema`, `LessonRelatedLinkSchema`, `LessonSummarySchema`, `ListLessonsResponseSchema`, `LessonDetailSchema`, `GetLessonResponseSchema`, `GenerateLessonRequestSchema`, `GenerateLessonResponseSchema`, `LessonQaRequestSchema`, `LessonQaResponseSchema` | `LessonStatus`, `LessonPrimarySource`, `LessonRelatedLink`, `LessonSummary`, `ListLessonsResponse`, `LessonDetail`, `GetLessonResponse`, `GenerateLessonRequest`, `GenerateLessonResponse`, `LessonQaRequest`, `LessonQaResponse` |
| `files.ts` | `WORKSPACE_FILE_GROUPS` | `WorkspaceFileGroupSchema`, `WorkspaceFileEntrySchema`, `ListFilesResponseSchema`, `FileContentQuerySchema`, `ReadFileResponseSchema`, `SaveFileRequestSchema`, `SaveFileResponseSchema`, `ReviewItemSchema`, `ListReviewsResponseSchema` | `WorkspaceFileGroup`, `WorkspaceFileEntry`, `ListFilesResponse`, `FileContentQuery`, `ReadFileResponse`, `SaveFileRequest`, `SaveFileResponse`, `ReviewItem`, `ListReviewsResponse` |
| `dashboard.ts` | `TIMELINE_EVENT_TYPES`, `DASHBOARD_RECALL_STATUSES` | `StreakMetricsSchema`, `DashboardRecallStatusSchema`, `DashboardRecallSchema`, `TopicMasterySchema`, `TimelineEventTypeSchema`, `TimelineEventSchema`, `DashboardResponseSchema` | `StreakMetrics`, `DashboardRecallStatus`, `DashboardRecall`, `TopicMastery`, `TimelineEventType`, `TimelineEvent`, `DashboardResponse` |
| `ai.ts` | `AI_PROVIDER_IDS` | `AiProviderIdSchema`, `AiProviderConfigSummarySchema`, `AiStatusResponseSchema`, `SelectAiProviderRequestSchema`, `TestAiConnectionRequestSchema`, `TestAiConnectionResponseSchema` | `AiProviderId`, `AiProviderConfigSummary`, `AiStatusResponse`, `SelectAiProviderRequest`, `TestAiConnectionRequest`, `TestAiConnectionResponse` |

---

## 6. Changelog

| Version | Date | Changes |
|---|---|---|
| `v1.0.0` | 2026-12-15 | Initial complete Beez v1 API contract covering 25 endpoints across Health, Workspaces, Today's session, Quizzes, Lessons, Workspace files & reviews, Progress dashboard, and AI status/provider/test. Resolved brief vs `S04_013`/`S04_014` tension by adding non-secret `PATCH /v1/ai/provider` (env-only keys per D5). |
