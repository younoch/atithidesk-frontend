# Atithi Desk

Atithi Desk is the hotel-management frontend being developed by Tork Solution. This repository is a Vue web app and PWA. The hotel backend and product requirements are not yet available, so no hotel workflows or API behavior are assumed here.

The codebase still contains legacy water, tank, batch and synchronization modules. Their removal is pending; see [`PROGRESS.md`](./PROGRESS.md). The existing [`openapi.json`](./openapi.json) describes the legacy API and is not the contract for a future hotel backend.

## Documents

| File | Purpose |
| --- | --- |
| [`AGENTS.md`](./AGENTS.md) | Working rules, stack and UI conventions. |
| [`PROGRESS.md`](./PROGRESS.md) | Current migration state and boundaries. |
| [`COMPONENTS.md`](./COMPONENTS.md) | Shared component catalog; check before building UI. |
| [`COORDINATION.md`](./COORDINATION.md) | Rules and empty log for future frontend/backend coordination. |

## Stack

Vue 3, Vite, strict TypeScript, Pinia, Zod 3.25.76, VeeValidate 4, Tailwind 4 (tokens only), Reka UI, vue-i18n, Dexie, vite-plugin-pwa, native `fetch`, D3 for calculations, and pnpm.

## Getting started

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Set `VITE_API_URL` in `.env` when a backend is available. `.env.production` currently uses `https://atithidesk.invalid/api` as a placeholder; it is intentionally not a working API endpoint.

| Command | Purpose |
| --- | --- |
| `pnpm typecheck` | Type check with `vue-tsc`. |
| `pnpm lint` | ESLint and locale-key checks. |
| `pnpm build` | Type check and production build. |
| `pnpm check:i18n` | Check that Bangla and English message files match. |
| `node scripts/check-layout-classes.mjs` | Check view spacing rules and built CSS. |

## Structure

```text
src/
  mobile/     phone layout, views and navigation
  desktop/    desktop layout and views
  shared/     components, API adapters, stores, storage and utilities
  router/     root redirect and route guards
```

Follow [`AGENTS.md`](./AGENTS.md) before making changes. Do not add hotel-domain behavior until its requirements and backend contract are provided.
