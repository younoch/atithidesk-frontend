# AGENTS.md: Atithi Desk Frontend

Project status and migration boundaries: `PROGRESS.md`. Shared UI components: `COMPONENTS.md`. The checked-in `openapi.json` is the legacy API contract, not a hotel-backend contract. These repository documents and the owner's current request are authoritative.

## 1. Start of every session

1. Check the configured remote and `git status` before editing. Do not push or commit; the owner handles both.
2. Read this file and `PROGRESS.md`; read `COORDINATION.md` and `COMPONENTS.md` when relevant.
3. Never claim a test, device behavior, backend behavior or deployment result that was not observed.

## 2. Working with the owner

- Reply in pure Bangla script, even if the owner writes Banglish. Keep it short, plain and direct. Code, identifiers, comments, commit messages, filenames and documentation are in English.
- For a proposed change, give the file path, exact searchable `পুরনো:` text and `নতুন:` text. Give new files in full and one variant per change. For implementation requests, make the requested edit in the workspace.
- For product or business-logic decisions not already specified, present the options and a recommendation, then wait for the owner's decision before implementing. Small bug, wording and visual fixes need no progress-doc entry.
- Never commit or push. After the owner pushes, pull and audit the changed files and report only missing work.
- Do not add dependencies without asking. Preserve existing dependency versions unless asked to update them.
- If a future backend change is needed, tell the owner and record the request in `COORDINATION.md`; do not invent API behavior.

## 3. Sources and scope

- Hotel product behavior must come from requirements supplied by the owner and the corresponding hotel backend contract.
- `openapi.json` describes legacy functionality only. Do not extend it or treat it as a hotel contract.
- `PROGRESS.md` defines the current migration boundary. The water, tank, batch and sync modules are pending removal; do not expand their behavior as part of hotel work.
- Preserve existing visual conventions and reuse components listed in `COMPONENTS.md` when they are appropriate.

## 4. Stack and code rules

**Stack:** Vue 3, Vite, strict TypeScript, Pinia, Zod 3.25.76, VeeValidate 4, Tailwind 4 (design tokens only), Reka UI, vue-i18n, Dexie, vite-plugin-pwa, D3 for calculations, native `fetch` (no axios), pnpm.

- Never use `v-html` or `innerHTML`.
- UI text belongs in the Bangla and English locale files. Keep their key structures aligned and use translated validation messages.
- Use design tokens and shared layout components; do not hardcode colors or spacing in views. The layout lint rule is `atithidesk-layout/no-view-spacing-utils`.
- Keep API calls and business logic in `shared/`; `mobile/` and `desktop/` are presentation surfaces.
- Keep access tokens in memory only. Map known API errors by code; do not display backend message text.
- Add no dependency or unrelated refactor without approval. Keep edits focused and preserve public APIs.
- Check `COMPONENTS.md` and `src/shared/components/` before creating shared UI. Extract a repeated pattern when it is needed more than once and update the catalog.
- Use semantic HTML, visible focus, accessible labels and announcements for errors. Do not run Prettier on `src/mobile`.

## 5. UI rules

- Use the existing five-step spacing scale (4, 8, 12, 16, 24px), established radius tokens and rem-based typography. Do not use 11px text.
- Touch controls are at least 44px high; compact controls keep a 44px touch area. Primary and cancel actions have equal height.
- Use no more than two columns for phone forms. Long fields span the available width; infrequent fields can be grouped in a collapsible section.
- Keep Bangla text readable with the existing line-height conventions. Support 360px-wide screens, visible focus and accessible custom controls.
- Keep the light-mode design and existing visual language unless the owner directs otherwise.

## 6. Verification

Run the checks relevant to the change. The standard local gates are:

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm build
pnpm check:i18n
node scripts/check-layout-classes.mjs
```

There is no configured test runner. Production-only PWA behavior requires a deployed site and a real device; report such checks as unverified unless they were actually performed.
