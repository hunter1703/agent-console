# UI Decisions Log

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-12-17 | Created branch `feature/feel-good-ui` off `main` (`9b4db00`) | Isolate all feel-good UI tasks cleanly from `main`. |
| 2026-12-17 | Recorded baseline failures in `docs/UI_PROGRESS.md` without modifying pre-existing failing tests | Avoid attributing pre-existing lint/unit/E2E environment failures to new tasks. |
| 2026-12-17 | Added mobile bottom tab bar (`Home`, `Chats`, `Approvals`, `Memory`, `More`) + `More` sheet with `ThemeToggle`; hid both floating buttons below `md` (`768px`) | Prevents 5-link overflow and bottom-right overlapping buttons on 360px/390px screens while keeping desktop header and desktop floating shortcuts intact. |
| 2026-12-17 | Created placeholder pages for `/approvals` and `/memory` | Prevents 404 when tapping the new mobile tabs before Tasks 12 and 16 are implemented. |
| 2026-12-17 | Guarded all 6 demo routes via a shared `DevOnlyLayout` calling `notFound()` when `NODE_ENV !== 'development'` | Enforces 404 in production without duplicating route-guard logic or altering demo page code. |
| 2026-12-17 | Deleted `public/lake-bg.png`, `public/lake-foggy-bg.png`, root wallpaper png, 3 saved root HTML files, `.tmp-hardening-dev.log`, untracked `.idea/`, and moved loose dev scripts to `scripts/dev/` | None of the lake/wallpaper PNGs were referenced by any page (`app/` or `components/`); removes ~19 MB of unused binary/HTML bloat and cleans repo root. |
| 2026-12-17 | Centralized app branding, auth-type labels, and placeholder copy in `lib/constants/apps.ts` + `components/common/AppLogo.tsx` | Removes technical `connectorapp` / `connectorauthtype` strings and renders friendly names and logos consistently across form lookups, selects, and the connections list. |
| 2026-12-17 | Extracted `getSessionCountLabel` and computed `totalSessions = Math.max(sessions.length, totalElements ?? 0)` in `app/sessions/page.tsx` | Prevents `"No sessions"` from showing while sessions are listed (e.g. when `totalElements` is 0/omitted or still loading). |
| 2026-12-17 | Stored `user` and `roleIds` from `/v1/auth/me` in `useAuthStore` and gated `TokenUsageBadge` with `isAdminUser(roleIds, user)` | Hides technical token usage metrics from normal users without changing `/v1/auth/*` contracts or login flow. |
| 2026-12-17 | Split `app/chat/page.tsx` into `lib/hooks/useChatController.ts`, `components/chat/ChatSidebar.tsx`, `components/chat/ChatHeader.tsx`, and `components/chat/ChatTimeline.tsx` | Makes chat state, streaming, virtualization, and layout modular (~150-line page) with zero behavioral changes before Tasks 9–13. |
| 2026-12-17 | Built `lib/utils/starterPrompts.ts` and updated `EmptyState.tsx` to greet by first name + time of day, show agent avatar/name/role, and generate 3 agent-appropriate starter prompts | Ensures non-coding agents never show `"Write some code"` and prefers backend-provided prompts when available. |
