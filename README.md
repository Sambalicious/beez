# Beez

Beez is a local-first desktop learning app. You import an existing workspace or create a new one, and Beez runs a daily loop over it: a recall check from your last session, spaced reviews due today, and new material with generated lessons. Quizzes, grading, lesson generation and teacher Q&A use a local Ollama model by default, or a hosted Anthropic or OpenAI-compatible provider when you configure one.

Beez keeps your Markdown and HTML workspace files as the source of truth. It copies an imported workspace into its own data directory and never writes to the folder you imported from. Everything runs on your machine on `127.0.0.1`.

## Requirements

- macOS (packaging targets an unsigned macOS `.app`)
- Node.js 24 or newer
- pnpm 10 (`packageManager` pins `pnpm@10.14.0`; `corepack enable` works too)
- Optional, for AI features: [Ollama](https://ollama.com) with the default model:

  ```sh
  ollama pull gemma4:12b-it-qat
  ```

  Browsing, importing, reading, file editing and progress still work when no AI provider is available.

## Install

```sh
pnpm install
```

## Run the app

```sh
pnpm dev
```

`scripts/dev.mjs`:

1. Fails with a clear message if `127.0.0.1:3141` or `127.0.0.1:5173` is already in use. It does not reuse an unknown server.
2. Builds the Electron shell (`apps/desktop/dist/main.cjs` and `preload.cjs`).
3. Starts the API (`pnpm --filter @beez/api dev`, port 3141) and the web dev server (`pnpm --filter @beez/web dev`, port 5173).
4. Waits up to 90 seconds for `http://127.0.0.1:3141/v1/health` and `http://127.0.0.1:5173/` to answer.
5. Launches Electron against the Vite dev server, with `ELECTRON_RUN_AS_NODE` removed from the child environment.

Child output is prefixed `[api]`, `[web]` and `[desktop]`. Pressing Ctrl+C stops only the processes the script started, by process group ID. If the API or web server exits, the script stops the rest and exits non-zero. Closing the Electron window stops everything and exits 0.

In dev mode Electron loads the Vite URL (`http://127.0.0.1:5173` by default, override with `BEEZ_WEB_URL`). Vite proxies `/v1` to the API on port 3141. Electron does not start a second API in dev.

To run the web UI alone in a browser (no Electron folder picker, type paths by hand):

```sh
pnpm --filter @beez/api dev
pnpm --filter @beez/web dev
```

## Import the road-to-devops workspace

The reference workspace at `/Users/sambalicious/Desktop/devops/road-to-devops` can be imported from the Workspace hub:

1. Open **Import existing workspace**.
2. In Electron click **Choose folder** and pick `/Users/sambalicious/Desktop/devops/road-to-devops`. In a plain browser, type the path.
3. Confirm the import. Beez reports the counts it parsed and any warnings.

Import is copy-only. Beez copies allowlisted workspace files (`MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, root `GLOSSARY.md`, `lessons/*.html`, `learning-records/*.md`, `reference/*`) into `BEEZ_DATA_DIR/workspaces/<workspaceId>/`. Hidden folders such as `.git`, `.kilo` and `.DS_Store`, `node_modules`, and symlinks are skipped. The source folder is opened read-only and is never modified. All later writes happen in the managed copy.

## Environment variables

Copy `.env.example` to `.env` to keep local settings. `pnpm dev` loads `.env` from the repo root into its child processes; variables already set in your shell win. The packaged app does not read `.env`; launch it with variables exported in the environment.

| Variable | Default | Purpose |
|---|---|---|
| `BEEZ_DATA_DIR` | Electron `userData` (`~/Library/Application Support/Beez`) or `~/.beez` for the standalone API | Root for `beez.sqlite`, `settings.json` and `workspaces/` |
| `BEEZ_API_PORT` | `3141` in dev, `0` (ephemeral) in packaged Electron | Port on `127.0.0.1`. `pnpm dev` forces `3141` for the dev API so the Vite proxy matches |
| `BEEZ_AI_PROVIDER` | auto: Anthropic key, else OpenAI key, else Ollama | Explicit provider: `ollama`, `anthropic` or `openai-compatible` |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Local Ollama server |
| `BEEZ_OLLAMA_MODEL` | `gemma4:12b-it-qat` | Ollama model tag |
| `ANTHROPIC_API_KEY` | unset | Enables Anthropic |
| `ANTHROPIC_BASE_URL` | `https://api.anthropic.com` | Anthropic base URL |
| `BEEZ_ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Anthropic model |
| `OPENAI_API_KEY` | unset | Enables an OpenAI-compatible provider |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL |
| `BEEZ_OPENAI_MODEL` | `gpt-4.1-mini` | OpenAI-compatible model |

Hosted API keys are read from the environment only. They are never accepted from or returned by the API, and never written to SQLite, `.beez/` files, `settings.json` or logs. The provider chosen in Settings is stored as a non-secret `activeProvider` value in `settings.json`.

## Commands

| Command | What it does |
|---|---|
| `pnpm install` | Installs workspace dependencies, including the Electron binary |
| `pnpm dev` | API + web + Electron via `scripts/dev.mjs` |
| `pnpm build` | Builds every workspace package through Turborepo (`@beez/api` with tsup, `@beez/web` with Vite, `@beez/desktop` with esbuild) |
| `pnpm typecheck` | `tsc --noEmit` across packages through Turborepo |
| `pnpm lint` | ESLint across packages that define it through Turborepo |
| `pnpm test` | Test suites across packages through Turborepo |
| `pnpm build && pnpm test:e2e` | Playwright API, UI and Electron smoke tests (see Testing) |
| `pnpm package` | Builds the desktop shell and produces an unsigned macOS `.app` directory |
| `pnpm check` | `typecheck` then `lint` then `test` |

Single-package shortcuts: `pnpm --filter @beez/desktop build`, `pnpm --filter @beez/desktop dev`, `pnpm --filter @beez/api dev`, `pnpm --filter @beez/web dev`.

Turborepo (`turbo.json`) caches task results per package in `.turbo/`. Filter a task with `pnpm turbo run build --filter=@beez/web`; add `--force` to bypass the cache.

## Data directory

Beez stores app data in one directory:

- Packaged app: `~/Library/Application Support/Beez` (`app.getPath('userData')`, app name `Beez`)
- Dev Electron via `pnpm dev`: same directory, unless `BEEZ_DATA_DIR` is set
- Standalone API (`pnpm --filter @beez/api dev` or the built API): `~/.beez`, unless `BEEZ_DATA_DIR` is set

Set `BEEZ_DATA_DIR=/absolute/path` to use a separate data directory for tests or a throwaway run. Electron passes that value to the in-process API.

Contents:

```text
BEEZ_DATA_DIR/
  beez.sqlite                  rebuildable index and run telemetry
  settings.json                non-secret provider preference only
  workspaces/
    <workspaceId>/
      MISSION.md
      NOTES.md
      RESOURCES.md
      REVIEW.md
      lessons/NNNN-slug.html
      learning-records/NNNN-slug.md
      reference/...            includes GLOSSARY.md when present
      .beez/
        workspace.json
        sessions.json
        quizzes/<quizId>.json
        topics.json            optional topic overrides
```

## Workspace file layout

Markdown and HTML files are the durable source of truth and stay readable and editable outside Beez. `MISSION.md`, `NOTES.md`, `RESOURCES.md` and `REVIEW.md` are the canonical workspace files. Lessons live in `lessons/` as self-contained printable HTML, learning records in `learning-records/` as Markdown, and references and the glossary in `reference/`. `GLOSSARY.md` is detected at `reference/GLOSSARY.md` or the workspace root.

App-owned structured state lives only under `.beez/` inside the managed copy: `workspace.json` (identity and import source), `sessions.json` (completed or skipped daily sessions), `quizzes/<quizId>.json` (quiz questions, attempts, files written) and optional `topics.json` overrides.

Writes go to disk first, then `.beez/` JSON, then SQLite. SQLite is derived and can be rebuilt by re-indexing the workspace from disk.

## Architecture map

| Path | Role |
|---|---|
| `packages/contracts` | Zod schemas, shared API types and limits (`@beez/contracts`) |
| `apps/api` | Hono API on Node with `node:sqlite`, workspace store, parsers, session engine and AI gateway. In production it also serves the built web app |
| `apps/web` | React 19 + Vite + React Router + TanStack Query + Tailwind CSS v4 + Vercel UI SDK (`@ui-sdk/react`) composed with shadcn `cn` |
| `apps/desktop` | Electron main process, preload bridge, esbuild build script and electron-builder config |
| `apps/e2e` | Playwright API, UI and Electron smoke tests |
| `scripts/dev.mjs` | Dev orchestrator behind `pnpm dev` |
| `.github/workflows/ci.yml` | CI: install, cache Turborepo, typecheck, lint, test, build |

Desktop runtime:

- `apps/desktop/scripts/build.mjs` bundles `src/main.ts` into `dist/main.cjs`, bundling `apps/api/src/server.ts` and its dependencies into the same file (`electron` stays external), and `src/preload.ts` into `dist/preload.cjs` (CommonJS).
- Dev: the window loads `BEEZ_WEB_URL` (default `http://127.0.0.1:5173`). No API runs inside Electron.
- Production (packaged app): `startServer({ dataDir, port: 0, hostname: '127.0.0.1', webDistDir })` runs in the main process, with `webDistDir` pointing at `Contents/Resources/web`. The window loads the returned URL. Quitting closes the API server.
- Production smoke without packaging: set `BEEZ_START_API=1`, `BEEZ_WEB_DIST=/absolute/path/to/apps/web/dist`, optionally `BEEZ_DATA_DIR` and `OLLAMA_BASE_URL`, then launch Electron. This is how the Electron smoke test runs.
- Security settings: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`. Navigation and redirects away from the app origin are blocked, `window.open` is denied, all permission requests are denied, and DevTools are disabled in packaged builds unless `BEEZ_DEVTOOLS=1` is set.
- Window: 1280x840 default, minimum 960x640, title `Beez`, background `#0B0F0E`, shown on `ready-to-show`. A single instance lock focuses the existing window instead of opening a second one.

Preload bridge (`window.beezDesktop`, optional in the renderer):

```ts
{
  info: { platform: string; appVersion: string };
  pickFolder(): Promise<string | null>;
  revealWorkspace(rootPath: string): Promise<void>;
  openExternal(url: string): Promise<void>;
}
```

The main process validates every IPC argument: `revealWorkspace` accepts only an existing absolute path without null bytes and under 4096 characters, and `openExternal` accepts only `https://` URLs up to 2048 characters. When the bridge is absent (plain browser), the web UI falls back to a path text field and standard links.

## Testing

```sh
pnpm test          # Vitest: contracts, API integration with temp dirs and stub Ollama, web component tests
pnpm check         # typecheck + lint + test
pnpm build
pnpm test:e2e      # Playwright: API, UI journeys against local stub Ollama, Electron smoke
```

The Electron smoke test launches `apps/desktop/dist/main.cjs` in production-smoke mode (`BEEZ_START_API=1`, `BEEZ_WEB_DIST=apps/web/dist`, temporary `BEEZ_DATA_DIR`) and checks the window and `window.beezDesktop.info.platform`. It requires `pnpm build` to have produced `apps/web/dist` and `apps/desktop/dist/main.cjs`. It is skipped when those builds are missing.

If Playwright cannot find a matching Chromium build, install it once:

```sh
pnpm --filter @beez/e2e exec playwright install chromium
```

To run the Electron smoke path by hand:

```sh
pnpm build
BEEZ_START_API=1 BEEZ_WEB_DIST="$PWD/apps/web/dist" BEEZ_DATA_DIR="$(mktemp -d)" \
  OLLAMA_BASE_URL=http://127.0.0.1:11435 \
  env -u ELECTRON_RUN_AS_NODE apps/desktop/node_modules/.bin/electron apps/desktop
```

## Packaging

```sh
pnpm package
```

This runs `pnpm --filter @beez/desktop build` and then `electron-builder --mac dir` with `CSC_IDENTITY_AUTO_DISCOVERY=false`. Packaging is unsigned: no Developer ID, no notarization and no DMG (decision D7). The app lands in:

- Apple silicon: `apps/desktop/release/mac-arm64/Beez.app`
- Intel: `apps/desktop/release/mac/Beez.app`

The bundle contains `dist/main.cjs`, `dist/preload.cjs`, `package.json` and `Contents/Resources/web` (copied from `apps/web/dist`). All Node dependencies are bundled into `main.cjs`, so there is no `node_modules` inside the app.

electron-builder downloads its Electron zip and helper binaries on first use, so packaging needs network access unless its cache is already populated. To run the packaged app with a custom data directory or provider environment, start its binary from a terminal:

```sh
BEEZ_DATA_DIR="$HOME/beez-data" apps/desktop/release/mac-arm64/Beez.app/Contents/MacOS/Beez
```

## Troubleshooting

**AI shows offline or a request returns `AI_UNAVAILABLE` (503).** Beez defaults to Ollama at `http://127.0.0.1:11434`. Start Ollama (`ollama serve` or the Ollama app) and pull the model with `ollama pull gemma4:12b-it-qat`. Check `curl http://127.0.0.1:3141/v1/health` in dev; `aiAvailable` reflects the active provider's health. When AI is down, reading, importing, file editing, progress and review scheduling still work.

**Hosted provider says `PROVIDER_NOT_CONFIGURED` (422).** Export the key named in the message (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`), put it in the repo-root `.env` for `pnpm dev`, and restart. The Settings page shows provider status and tests the connection but does not accept or store secrets. After changing keys, re-run `pnpm dev`; the packaged app reads variables from its launching environment.

**Provider rate limits, quota or bad responses.** The API returns `AI_UNAVAILABLE` (503) for unreachable or refusing providers and `AI_RESPONSE_INVALID` (502) after one JSON repair retry. Your quiz answers stay in the form so you can retry. Check the key, billing or rate limit with the provider, and confirm model names in `BEEZ_ANTHROPIC_MODEL` / `BEEZ_OPENAI_MODEL` exist for your account.

**Electron starts as plain Node or exits silently.** Some shells export `ELECTRON_RUN_AS_NODE=1`, which makes the `electron` binary behave like Node. `pnpm dev` and `pnpm --filter @beez/desktop dev` delete that variable for the Electron child. When launching Electron by hand, prefix the command with `env -u ELECTRON_RUN_AS_NODE`.

**`pnpm dev` says a port is in use.** Beez dev needs `127.0.0.1:3141` and `127.0.0.1:5173` free and refuses to reuse servers it did not start. Find and stop the listener, for example `lsof -nP -iTCP:3141 -sTCP:LISTEN` and `lsof -nP -iTCP:5173 -sTCP:LISTEN`, then run `pnpm dev` again.

**Electron binary is missing after `pnpm install`.** The `electron` package downloads its binary in a postinstall script, which pnpm allows through `onlyBuiltDependencies` in `pnpm-workspace.yaml`. If the download was skipped or blocked by the network, run `node apps/desktop/node_modules/electron/install.js`, then `pnpm --filter @beez/desktop build`.

**`pnpm package` fails while downloading.** electron-builder fetches Electron and helper binaries on first run. Check network access or proxy settings and retry. If signing discovery complains, confirm `CSC_IDENTITY_AUTO_DISCOVERY=false` is in the environment; the package script sets it.

**DevTools in the packaged app.** They are disabled unless you start the app with `BEEZ_DEVTOOLS=1`. In dev they are available from the Electron menu.

## Privacy and security notes

- Beez is single-user and local. The API binds `127.0.0.1` only, has no authentication by design, and sets no permissive CORS headers. Any local process running as your OS user can reach the port while Beez runs; keep that in mind on shared machines.
- Import never modifies the source folder. It copies allowlisted files into the managed workspace and skips symlinks and hidden tool folders.
- Hosted API keys live in the process environment only. They are not stored in SQLite, `.beez/` files, `settings.json`, HTTP responses or logs.
- The renderer runs sandboxed with context isolation and no Node integration. It can reach only the local app origin; other navigation, `window.open` and permission requests are denied. Lesson HTML renders only inside a sandboxed iframe without same-origin access.
- AI output and workspace content are treated as untrusted: responses and requests are validated with Zod, sizes are capped (2 MB for editable workspace files, 20 MB per imported workspace, 256 KB for AI response payloads), and workspace file paths are confined to the managed workspace root.
- Beez has no telemetry. Network requests go only to the AI provider you configure (local Ollama by default) and to `127.0.0.1`.

## Continuous integration

`.github/workflows/ci.yml` runs on Ubuntu with Node 24 and pnpm 10: frozen-lockfile install, a `.turbo` cache restore, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`. Playwright E2E and Electron packaging are not run in CI for v1; they are documented above for local runs.
