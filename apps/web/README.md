# @beez/web

Beez web renderer: React 19 + Vite 8 + React Router 7 + TanStack Query 5 + Tailwind CSS 4.

## Run

From the repo root:

- `pnpm dev` starts the API, web, and Electron shell together.
- API only: `pnpm --filter @beez/api dev` (binds `127.0.0.1:3141`).
- Web only: `pnpm --filter @beez/web dev` (binds `127.0.0.1:5173`, proxies `/v1` to `http://127.0.0.1:3141`).

## Checks

- `pnpm --filter @beez/web typecheck`
- `pnpm --filter @beez/web test` (Vitest + jsdom + Testing Library + MSW)
- `pnpm --filter @beez/web build` (outputs `apps/web/dist`)

## Layout

- `src/app/`: providers, routes, app shell (sidebar, mobile drawer, AI status pill).
- `src/shared/`: API fetch helper, copy deck strings, desktop bridge, UI primitives, hooks.
- `src/features/<feature>/`: `api/`, `domain/`, `hooks/`, `ui/` slices for ai, workspaces, today, quiz, lessons, dashboard, and files.
- `src/test/`: MSW server, fixtures, and integration tests.
