# Beez Threat Model

- **Feature:** `FEAT-0001-beez-learning-platform`
- **Pass:** Design-time threat model (lead role), 2026-12-15
- **Inputs:** `prd.md`, `architecture.md` (sections 6-8), `api-contract.md` v1.0.0, `specs/S01`-`S04`
- **Consumer:** Security candidate review (advisor tier, separate session)

## Threat model

| Actor | Attack vector | Potential impact | Likelihood |
|---|---|---|---|
| Malicious local process running as the same OS user | Calls `http://127.0.0.1:<port>/v1/*` directly, bypassing the Electron renderer | Reads or edits all managed workspaces; consumes AI quota if host keys are configured | Medium (accepted local single-user residual risk; no auth in v1) |
| Malicious web page open in the learner's browser | Cross-site request to the local API (CSRF, DNS rebinding, `fetch` to `127.0.0.1`), or navigation of the Electron window to remote content | Unauthorised workspace edits, data exfiltration, or renderer compromise | Medium |
| Untrusted `/teach` workspace content (imported Markdown/HTML, lesson HTML, `REVIEW.md`, `NOTES.md`, quiz answers) | Stored XSS through rendered Markdown or lesson HTML; prompt injection into Ollama prompts; path traversal or symlink escape through file editor paths; oversized payloads | Renderer takeover, key exfiltration, arbitrary file read/write outside the workspace, resource exhaustion | High |
| Local attacker or accidental leak via files, logs, or renderer | Hosted API keys appearing in renderer HTML/JS, API responses, SQLite, settings, logs, or error payloads | Theft of Anthropic/OpenAI credentials | Medium |
| Compromised or untrusted AI endpoint | Prompt-injected model output returned as malformed JSON, HTML, oversized text, or URLs rendered into the UI | XSS, corrupt workspace files, misleading content | Medium |
| Supply-chain attacker | Malicious or hijacked npm dependency (Hono, React, Electron, Vite plugins), or Electron binary download | Code execution in main/API process or renderer | Low-Medium |

### Trust boundaries

1. Renderer (`apps/web`) to local API (`apps/api`) over `127.0.0.1` HTTP, no auth, no CORS.
2. Renderer to Electron main via narrow preload bridge (`window.beezDesktop`).
3. Local API to managed workspace files (`BEEZ_DATA_DIR/workspaces/<id>`) and SQLite (`beez.sqlite`); the source `/teach` folder is read-only input.
4. Local API to AI providers (Ollama on localhost, Anthropic/OpenAI over HTTPS with env-only keys).
5. Lesson HTML rendered inside an `iframe srcDoc` sandbox; reference HTML inside `iframe sandbox=""`.

## Authentication and authorization review

Beez v1 has no accounts or login by design. The API is bound to `127.0.0.1` and the security boundary is the OS user session. Checks for the candidate:

- **TM-AUTH-01:** Server binds only `127.0.0.1`; `BEEZ_API_PORT=0` works in packaged mode; no `0.0.0.0` or LAN exposure.
- **TM-AUTH-02:** No permissive CORS headers (`Access-Control-Allow-Origin`) are emitted; preflight is not answered permissively. `Host` is not trusted for anything that escapes the local machine.
- **TM-AUTH-03:** All workspace file operations are confined to a registered managed workspace root: allowlisted paths only, reject `..`, absolute paths, backslashes, null bytes, non-allowlisted paths, and symlinks resolving outside the root (403 `PATH_FORBIDDEN`).
- **TM-AUTH-04:** Import reads the chosen source folder copy-only and never writes to it, follows no symlinks (records `SYMLINK_SKIPPED`), skips hidden directories, `.git`, `.kilo`, `node_modules`, and enforces the 20 MB cap.
- **TM-AUTH-05:** Electron window runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`; navigation and `window.open` are denied to non-app origins; all permission requests are denied.
- **TM-AUTH-06:** Electron IPC handlers validate arguments: `openExternal` accepts only `https://` URLs, `revealWorkspace` accepts only an absolute existing path (bounded length, no null bytes), `pickFolder` returns a path or null; preload exposes only those four members.

## Data handling and privacy

All learner data stays on the local disk (`BEEZ_DATA_DIR`). Checks for the candidate:

- **TM-DATA-01:** Hosted AI keys come only from `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` (and optional base URL/model env vars). Settings file stores only the non-secret `activeProvider`; keys are never in SQLite, workspace files, renderer bundles, API responses, error payloads, or logs.
- **TM-DATA-02:** `GET /v1/ai/status` and `GET /v1/ai/providers` (or equivalent status endpoint) never return key values or credential-bearing URLs; error details do not echo env values or stack traces.
- **TM-DATA-03:** `PATCH /v1/ai/provider` rejects unconfigured providers (422 `PROVIDER_NOT_CONFIGURED`) and does not accept or store secrets.
- **TM-DATA-04:** `openExternal` and lesson link handling open only `https://` URLs; `javascript:`, `data:`, `file:` are blocked.
- **TM-DATA-05:** Request logging is limited to method/path/status; bodies, answers, and secrets are not logged. Unknown routes return canonical JSON errors without stack traces.
- **TM-DATA-06:** `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` are set on static responses; no remote fonts, scripts, or images are loaded by the web app.

## Untrusted content and injection

- **TM-XSS-01:** Lesson HTML returned by the API has all `<script>` tags stripped, all `on*` attributes removed, dangerous URLs (`javascript:`) neutralised, `<meta http-equiv="refresh">` removed, and a strict CSP meta plus a single nonce-bearing server bridge script injected.
- **TM-XSS-02:** The lesson reader embeds `sanitizedHtml` only in `<iframe srcDoc sandbox="allow-scripts allow-modals">` (never `allow-same-origin`, never `dangerouslySetInnerHTML` in app DOM); reference HTML renders only in `iframe sandbox=""`.
- **TM-XSS-03:** The frame bridge posts `{type:'beez:navigate', href}`; the parent accepts only sibling lesson paths (`./NNNN-*.html` or `NNNN-*.html`), `../reference/*` / `GLOSSARY.md`, or `https://` via the desktop bridge; everything else is blocked with the copy-deck warning. Messages from other sources are ignored. `{type:'beez:print'}` only triggers `iframe.contentWindow.print()`.
- **TM-XSS-04:** Markdown rendered by the app (Q&A answers, reference docs, previews) does not allow raw HTML or script execution; external links are validated.
- **TM-PROMPT-01:** AI prompts delimit workspace content and learner answers in `<untrusted_workspace_data>`; generated output is parsed as JSON, validated with bounded Zod schemas, retried at most once, and never executed or written unescaped into app DOM. Generated lesson HTML is static and sanitised on read.
- **TM-PROMPT-02:** AI-graded quiz flow never returns the correct answer, correction, or expected answer before the learner submits; MCQ options are not leaked in a way that reveals the answer; MCQ option length guard falls back to free text when unequal.

## Secrets and credentials review

| Secret | Location | Stored in SQLite/renderer/settings? | Acceptable |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | process env only | No | Yes |
| `OPENAI_API_KEY` | process env only | No | Yes |
| `OLLAMA_BASE_URL` / provider base URLs | env or defaults | Only non-secret activeProvider in settings.json | Yes |
| Packaged app signing | none (unsigned `.app`, D7) | n/a | Accepted for v1 |

Checks: **TM-SEC-01** no `VITE_`-prefixed secret env is exposed into the renderer bundle; **TM-SEC-02** `pnpm build` output contains no env-sourced key material; **TM-SEC-03** error handler and logs do not print `process.env` or request headers.

## Dependency and supply chain risks

- **TM-SUP-01:** `pnpm-lock.yaml` is committed and CI installs with `--frozen-lockfile`; `.github/workflows/ci.yml` runs typecheck, lint, test, build.
- **TM-SUP-02:** Electron/electron-builder/esbuild are dev-only desktop build dependencies; `onlyBuiltDependencies` is explicit. No remote CDN or remote font at runtime.
- **TM-SUP-03:** Electron packaged app is unsigned and not notarised (documented limitation); `CSC_IDENTITY_AUTO_DISCOVERY=false`, `identity: null`.

## Infrastructure and operational security

- **TM-OPS-01:** Data directory permissions and workspace paths are created under `BEEZ_DATA_DIR`; no world-writable paths are created by Beez.
- **TM-OPS-02:** Atomic writes use temp file + fsync + rename and clean up on failure; disk writes happen before SQLite updates; no partial lesson file remains on generation failure.
- **TM-OPS-03:** AI timeouts bound hangs (health 10 s, normal 60 s, lesson generation 120 s); payload sizes are bounded (Markdown/HTML 2 MB, AI response 256 KB).
- **TM-OPS-04:** The dev runner kills only its own child PIDs/process groups; posters are not started on busy ports.

## Security checklist (candidate pass must verify)

- [ ] TM-AUTH-01 Loopback-only bind and ephemeral port support
- [ ] TM-AUTH-02 No permissive CORS
- [ ] TM-AUTH-03 File path allowlist, traversal, null-byte and symlink escape rejection
- [ ] TM-AUTH-04 Copy-only import, symlink skip, size cap, source untouched
- [ ] TM-AUTH-05 Electron webPreferences, navigation/window-open/permission denial
- [ ] TM-AUTH-06 Preload bridge shape and IPC argument validation
- [ ] TM-DATA-01 Keys env-only, settings non-secret, absent from SQLite/renderer/logs
- [ ] TM-DATA-02 AI status/test responses contain no secrets or stack traces
- [ ] TM-DATA-03 Provider PATCH rejects unconfigured providers, no secret input
- [ ] TM-DATA-04 External links restricted to `https://`
- [ ] TM-DATA-05 Minimal request logging and canonical error shape
- [ ] TM-DATA-06 Security headers and no remote assets
- [ ] TM-XSS-01 Lesson sanitizer (scripts, handlers, javascript URLs, meta refresh, CSP, bridge)
- [ ] TM-XSS-02 Sandboxed iframe attributes; no unsanitised `dangerouslySetInnerHTML`
- [ ] TM-XSS-03 Parent bridge message validation and blocked-link warning
- [ ] TM-XSS-04 Markdown rendering safe
- [ ] TM-PROMPT-01 Untrusted-data delimiting, AI JSON validation and bounded limits
- [ ] TM-PROMPT-02 No answer leakage in quiz API/UI before submit
- [ ] TM-SEC-01 No secret exposed into web bundle
- [ ] TM-SEC-02 Built assets free of env-sourced secrets
- [ ] TM-SEC-03 Error handler/logging does not leak env, headers or stack traces
- [ ] TM-SUP-01 Frozen-lockfile CI and lockfile committed
- [ ] TM-SUP-02 Explicit build-script allowlist; no runtime remote assets
- [ ] TM-SUP-03 Unsigned packaging configured as decided
- [ ] TM-OPS-01 Bounded permissions on created directories
- [ ] TM-OPS-02 Atomic disk-first writes, no partial files
- [ ] TM-OPS-03 AI timeouts and payload caps
- [ ] TM-OPS-04 Dev runner kills only its own processes

## TL;DR for implementers

1. Beez trusts the OS user: the API is unauthenticated by design, so loopback binding, no CORS, a strict workspace path jail, and copy-only import are the controls that matter.
2. Lesson HTML is hostile input: sanitise on read, render only inside a non-same-origin scripted iframe with strict CSP, and validate every bridge message in the parent.
3. Hosted AI keys stay in environment variables; nothing secret may reach settings.json, SQLite, the web bundle, responses, or logs.
4. Electron must keep `contextIsolation`, `sandbox`, and `nodeIntegration: false`, deny navigation/window-open/permissions, and restrict `openExternal` to `https://`.
5. AI output is untrusted data: delimit workspace content, validate JSON with Zod, bound sizes, and never leak answers before grading.
