# UI Progress Tracker (`feature/feel-good-ui`)

## Baseline Checks (Initial State)

Record of checks run on `feature/feel-good-ui` before making UI changes:

- `npm run lint` (`./node_modules/.bin/eslint .`): **Failed** — 1,580 problems (355 errors, 1,225 warnings) across pre-existing files (including `app/accessibility-poc/page.tsx`, `app/chat/page.tsx`, `components/svelte/dist/**`, `tests/**`, etc.).
- `npx tsc --noEmit`: **Failed (1 stale cache error)** — `.next/dev/types/validator.ts:224` (`Cannot find module '../../../app/api/proxy/[...path]/route.js'`). No errors in `app/`, `components/`, or `lib/`.
- `npm test` (`./node_modules/.bin/vitest run`): **23 passed / 6 failed test files** (`374 passed / 15 failed` out of `389` tests):
  - `lib/utils/__tests__/rateLimit.test.ts` (2 failed)
  - `components/markdown/MermaidDiagram.test.tsx` (1 failed)
  - `components/common/__tests__/Avatar.test.tsx` (1 failed)
  - `components/common/__tests__/Button.test.tsx` (2 failed)
  - `components/markdown/MarkdownRenderer.test.tsx` (8 failed)
  - `components/markdown/MathRenderer.test.tsx` (1 failed)
- `npm run test:e2e` (`./node_modules/.bin/playwright test --project=chromium`): **Failed in `tests/global-setup.ts`** — `ms-playwright` headless shell binary is not installed in `~/Library/Caches/ms-playwright`, and `global-setup.ts` also requires the Agent Engine backend on `http://localhost:8080` (currently not running).

---

## Clean and Fix

- [x] **Task 1 — Phone navigation:** Bottom tab bar below 768px (`Home`, `Chats`, `Approvals`, `Memory`, `More`), hide top link row on phones, keep desktop header.
- [x] **Task 2 — Remove overlapping floating buttons on phones:** Remove floating theme toggle and home button on phones; move theme toggle into `More`.
- [x] **Task 3 — Hide demo pages from production:** `/chat-demo`, `/glass-demo`, `/markdown-demo`, `/planning-demo`, `/schema-demo`, `/accessibility-poc` return 404 unless `NODE_ENV === 'development'`.
- [x] **Task 4 — Clean the repository:** Delete duplicate 6.4 MB images (`public/lake-bg.png`, `public/lake-foggy-bg.png`, root wallpaper png — keep one compressed version only if used), saved root HTML pages (`Claude ….html`, `Emergent ….html`, `Unseen Studio ….html`), `.tmp-hardening-dev.log`; move loose test scripts (`prove-*.sh`, `test-*.sh`, `test-proxy.js`, `reproduce-duplicate-keys.sh`, `update_page.js`) into `scripts/dev/`; add `.idea` to `.gitignore`.
- [x] **Task 5 — Fix wording & app branding:** `"Select connectorapp..."` -> `"Choose an app..."`, `"Select connectorauthtype..."` -> `"Choose how to sign in..."`; friendly app names & logos (`gcalendar` -> Google Calendar, `gmail` -> Gmail, `brave` -> Brave Search, etc.) via one mapping file.
- [x] **Task 6 — Sessions page empty stats fix:** Never show `"No sessions"` while sessions are listed.
- [x] **Task 7 — Hide `TokenUsageBadge` from normal users:** Show only for admin roles.

## A Chat That Feels Alive

- [x] **Task 8 — Split `app/chat/page.tsx`:** Break ~1,190-line file into smaller components and hooks with no behavior change (verified via lint, typecheck, and Vitest chat/SSE suite; Playwright chat E2E could not run because `ms-playwright` browser binary is missing and `localhost:8080` backend is offline).
- [x] **Task 9 — Warm start screen (`components/chat/EmptyState.tsx`):** Time-of-day greeting with first name (`"Good evening, Megh"`), agent avatar/name/role, 3 agent-appropriate starter prompts (backend prompts if present, otherwise built from description/defaults; never `"Write some code"` for non-coding agents).
- [x] **Task 10 — Plain-word progress & Stop button:** Friendly one-line status on tool/plan cards (`"Searching the web…"`, `"Found 12 sources"`, `"Writing your answer"`) with technical details behind `"Show details"`, plus clear Stop button while working.
- [x] **Task 11 — Answer actions under finished agent messages:** `Copy`, `Share` (Web Share API + WhatsApp fallback), `Make shorter`, `Translate` (`Hindi`, `Gujarati`), and thumbs up / thumbs down.

## Control and Ease

- [x] **Task 12 — Approvals page:** Single page listing pending approvals across sessions (built on `InterruptRequestCard`), badge count in tab bar, friendly copy (`"Post this on Instagram?"` with `Yes` / `Edit` / `No`).
- [x] **Task 13 — Microphone button in `MessageInput.tsx`:** Browser speech recognition with language choice (`English`, `Hindi`, `Gujarati`), listening state, and graceful unsupported message.
- [x] **Task 14 — Friendly errors and empty states everywhere:** Clear explanation + one next step on every error; one helpful action on every empty page.
- [x] **Task 15 — Install as an app:** Web app manifest and icons for `"Add to Home Screen"`.

## Trust and Home

- [ ] **Task 16 — Memory panel ("What I remember about you"):** Grouped facts with source and timestamp, `Forget` button with confirmation + receipt; backend API if available or feature-flagged adapter + `docs/BACKEND_REQUESTS.md`.
- [ ] **Task 17 — `"I'll remember that · Undo"` notice in chat:** Gentle inline notice when agent saves a memory (feature-flagged).
- [ ] **Task 18 — New Home page (`app/dashboard/page.tsx`):** Today's summary cards (`chats handled`, `tasks done`, `approvals waiting`, `things learned`), agents as friendly cards grouped by job (most important first), test/internal agents hidden from normal users.
- [ ] **Task 19 — Small celebrations for real wins only:** Sparingly use existing confetti effect (first task completed, all approvals cleared).

## Blocked

_None yet._
