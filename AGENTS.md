# Beez project rules

Beez is a local-first desktop learning app.

## Source of truth
- The factory workflow lives at `/Users/sambalicious/Desktop/codes/ai-team-main` (read-only).
  Read `factory/EXTERNAL.md` there before using any factory role.
- Approved planning artifacts are in `features/active/FEAT-0001-beez-learning-platform/`.
- Run evidence and reports live outside the repo in
  `/Users/sambalicious/Desktop/codes/.private-runs/beez/run-001`.

## Stack
- pnpm workspace. TypeScript everywhere, ESM.
- `packages/contracts`: Zod schemas and shared API types. No runtime dependencies beyond Zod.
- `apps/api`: Hono on Node, `node:sqlite`, filesystem workspace access, AI providers.
- `apps/web`: React 19 + Vite + React Router + TanStack Query + Tailwind CSS v4 + `@ui-sdk/react` components composed shadcn-style with `cn` and `class-variance-authority`. No Radix.
- `apps/desktop`: Electron shell + electron-builder packaging.
- `apps/e2e`: Playwright API/UI/Electron smoke coverage.

## Hard rules
- Workspace files (`MISSION.md`, `NOTES.md`, `RESOURCES.md`, `REVIEW.md`, `lessons/`,
  `learning-records/`, `reference/`) are the durable, human-readable source of truth.
  App-owned structured state lives only under `.beez/` inside the managed workspace copy.
- Importing a workspace NEVER modifies the source directory. All work happens in a
  copy under the app data directory.
- Never trust AI output or workspace file content: validate with Zod, cap sizes, render
  lesson HTML only in a sandboxed iframe, and never execute workspace HTML in the app origin.
- API binds to `127.0.0.1` only. No auth in v1 because the app is local single-user; no
  permissive CORS, no remote static serving, no secrets in the renderer.
- AI failures degrade cleanly: browse/read/import/progress still work when the model is down.
- Use the `slices` layout for web features: `domain/`, `api/`, `hooks/`, `ui/`. No new
  `model/` folders. Hook files are camelCase; other files keep the project's kebab-case.
- Before changing shared UI, read `apps/web/node_modules/@ui-sdk/react/docs/llms.txt`.
  Use `cn` from `cn` for class composition and style ui-sdk parts through `data-slot`
  and state attributes.
- Query-backed UI renders loading, error, empty and success states through
  `renderQueryState` in `apps/web/src/shared/ui/render-query-state.tsx` instead of
  ad hoc `isPending`/`isError` branches.

## Commands
- `pnpm install` (dependencies)
- `pnpm dev` (API + web + Electron)
- `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`
- `pnpm package` (unsigned macOS app directory via electron-builder)
