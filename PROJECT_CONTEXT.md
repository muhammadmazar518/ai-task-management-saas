# Project Context — TaskFlow AI

> Snapshot date: 2026-10-24
> Repository: `A:\ai-task-management-saas`
> Branch: `feature/kanban-board`
> HEAD: `b5e93dd merge: redesign landing page and dashboard UI`
> This document is descriptive only. It does not change application code, database state, or Git history.

---

## 1. What this project is

TaskFlow AI is a Next.js 16 task-management SaaS with:

- Supabase email/password authentication and PostgreSQL storage protected by Row Level Security (RLS).
- Per-user task CRUD with priorities, statuses, due dates, search, filters, sorting, and three views: list, board, and calendar.
- AI workload summaries and AI task recommendations through Google Gemini.
- Local analytics, derived notifications, light/dark theming, and marketing/legal pages.

The app is currently a single-repository Next.js application. There is no separate API server, worker, queue, or mobile client.

---

## 2. Architecture

### 2.1 Stack

| Layer | Technology |
|---|---|
| Framework | Next.js `16.4.0`, App Router, JavaScript (no TypeScript source) |
| UI | React `19.3.0`, Tailwind CSS `4` via `@tailwindcss/turbopack`, `next-themes` |
| Auth | Supabase Auth through `@supabase/ssr` |
| Database | Supabase PostgreSQL with RLS |
| AI | Google Gemini REST API (`gemini-2.5-flash-lite` by default) |
| Lint | ESLint `9` with `eslint-config-next` |
| Intended hosting | Vercel frontend + Supabase backend (no deployment config is committed) |

### 2.2 Request and data flow

```text
Browser
  ├─ Server Components (dashboard pages)
  │    └─ lib/supabase/server.js → Supabase Auth + Postgres (RLS)
  ├─ Client Components (TaskManager, forms, AI panels)
  │    ├─ lib/supabase/client.js → Supabase task CRUD
  │    ├─ POST /api/summary → Gemini summary
  │    └─ POST /api/recommendations → Gemini + local rule fallback
  └─ proxy.js (Next.js Proxy / middleware)
       └─ Redirects unauthenticated /dashboard requests to /login
          and authenticated /login|/signup requests to /dashboard
```

Key points:

- **Server-first data loading.** Every dashboard page calls `supabase.auth.getUser()`, redirects when unauthenticated, fetches that user's tasks, maps rows through `fromRow()`, and passes them into client components.
- **No global state library.** Task state is held in React state inside `TaskManager`; server-rendered pages provide the initial list.
- **Client-side task mutations.** `TaskManager` writes directly to Supabase from the browser. RLS is the security boundary.
- **AI is server-side only.** `GEMINI_API_KEY` is read only in API routes. The browser never receives it.
- **Notifications are derived, not stored.** `lib/notifications.js` computes due-today, overdue, and completed items from tasks. Read state lives in `localStorage` via `lib/notification-store.js`.
- **Analytics are computed locally.** `lib/analytics.js` derives stats, trends, priority counts, and due-date groups from the task list.

### 2.3 Main directories

| Path | Responsibility |
|---|---|
| `src/app/page.js` | Landing page |
| `src/app/login`, `src/app/signup` | Auth screens |
| `src/app/actions.js` | Server actions for signup, login, logout |
| `src/app/dashboard/page.js` | Overview, stats, workspace links, AI panels |
| `src/app/dashboard/tasks/page.js` | Task workspace (list/board/calendar) |
| `src/app/dashboard/calendar/page.js` | Calendar-only entry point |
| `src/app/dashboard/analytics/page.js` | Analytics page |
| `src/app/dashboard/notifications/page.js` | Notification center |
| `src/app/dashboard/settings/page.js` | Account details and logout |
| `src/app/api/summary/route.js` | Gemini workload summary endpoint |
| `src/app/api/recommendations/route.js` | Gemini recommendations endpoint with rules fallback |
| `src/app/auth/callback/route.js` | Supabase email-confirmation code exchange |
| `src/proxy.js` | Route protection and session refresh |
| `src/components/` | UI, task views, AI panels, notifications, shell/navigation |
| `src/lib/tasks.js` | Task domain constants, stats, filters, row mapping, recurrence helpers |
| `src/lib/analytics.js` | Aggregations and date utilities |
| `src/lib/notifications.js` | Derived notification model |
| `src/lib/recommendations.js` | Rule-based recommendations and AI-response sanitization |
| `src/lib/supabase/` | Browser and server Supabase clients |
| `supabase/schema.sql` | Database schema snapshot |
| `supabase/migrations/` | Incremental SQL migrations |

### 2.4 Authentication and security

- Email/password signup and login through Supabase Auth.
- Signup validates name length, email format, password rules, and password confirmation.
- Signup supports email confirmation and redirects through `/auth/callback`.
- `proxy.js` protects `/dashboard/:path*` and redirects authenticated users away from `/login` and `/signup`.
- RLS policies restrict task and AI-request rows to `auth.uid()`.
- AI routes validate `Origin` against `NEXT_PUBLIC_APP_URL`, require an authenticated user, and use a shared 5-requests-per-10-minutes limit.
- Both AI routes cap the task context at 50 tasks and validate/normalize model output.
- The summary route fails closed; the recommendations route falls back to local rules when Gemini is unavailable or returns unusable output.

### 2.5 Environment variables

Names only; no values are recorded here.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key |
| `GEMINI_API_KEY` | Server-side Gemini key |
| `GEMINI_MODEL` | Optional Gemini model override |
| `NEXT_PUBLIC_APP_URL` | Public app base URL; used for auth redirects and origin checks |

`.env.local` is present locally and ignored by Git. `.env.example` documents the expected shape without real credentials.

### 2.6 Database model

`supabase/schema.sql` currently defines:

- `public.tasks`
  - `id`, `user_id`, `title`, `priority`, `status`, `due_date`, `created_at`
  - `recurrence` (`none|daily|weekly|monthly|yearly`, default `none`)
  - `recurring_parent_id` (self-reference, `on delete set null`)
  - indexes on `user_id` and partial index on `recurring_parent_id`
  - RLS policies for select/insert/update/delete
- `public.ai_requests`
  - rate-limit ledger with `user_id` and `created_at`
  - RLS policies for select/insert
- `public.reserve_ai_summary_request()`
  - advisory-locked RPC that allows 5 requests per rolling 10-minute window

Separate migration files add recurring-task support:

- `supabase/migrations/20261024_recurring_tasks.sql`
- `supabase/migrations/20261025_recurring_task_rpc.sql`

The second migration adds a unique occurrence index and `public.complete_recurring_task(uuid)`.

---

## 3. Feature status

### 3.1 Completed and present in the committed codebase

| Feature | Status | Notes |
|---|---|---|
| Landing page and marketing sections | Complete | Redesigned in `ae97bf9`; product preview, features, how-it-works, CTA |
| Contact, privacy, terms pages | Complete | Static legal/marketing pages |
| Signup, login, logout | Complete | Server actions; validation; email confirmation flow |
| Auth callback | Complete | Exchanges Supabase code for a session |
| Route protection | Complete | `proxy.js` plus per-page auth checks |
| Task create/edit/delete | Complete | Direct Supabase client mutations |
| Task status and priority | Complete | `todo`, `in_progress`, `done`; `low`, `medium`, `high` |
| Due dates and overdue detection | Complete | Date-only logic in `lib/tasks.js` |
| Search, filters, sorting | Complete | Search, status, priority, four sort modes |
| List and board views | Implemented | Board includes drag-and-drop status changes |
| Calendar view | Complete | Month grid, day selection, create-on-date, inline edit |
| Dashboard overview | Complete | Open/due-today/overdue/completed counts |
| AI workload summary | Complete | Gemini JSON response, loading/error states, 20s timeout |
| AI recommendations | Complete | Gemini plus deterministic local fallback and sanitization |
| Rate limiting | Complete | Shared Supabase RPC, 5 requests per 10 minutes |
| Analytics | Complete | Completion %, priority mix, 8-week trend, due overview |
| Notifications | Complete | Derived due/overdue/completed items; persisted read state |
| Settings | Complete | Account display and logout |
| Theming and responsive shell | Complete | `next-themes`, sidebar, mobile header |
| RLS and database constraints | Complete | Manually tested per `TESTING.md` |
| Recurring tasks | **Implemented but unverified** | See Section 5; work is uncommitted |

### 3.2 Implemented but not covered by recorded tests

- Board drag-and-drop behavior.
- Calendar create/edit interactions.
- Notification read-state persistence across tabs.
- AI recommendation fallback paths.
- Email confirmation in a production mail environment.
- Production deployment.

These are not known to be broken; they simply lack recorded verification in this repository.

---

## 4. Current working-tree changes (uncommitted)

No commits were created during this documentation pass. All existing work was preserved.

### Modified files

| File | Change |
|---|---|
| `src/components/TaskForm.js` | Adds the `Repeat` select, recurrence state, and recurrence in submitted values |
| `src/components/TaskManager.js` | Adds recurrence badge; preserves `recurringParentId` on edit; completes tasks through `complete_recurring_task`; inserts the returned next occurrence into local state |
| `src/lib/tasks.js` | Adds `RECURRENCES`, `RECURRENCE_LABELS`, `addRecurrenceInterval`, and recurrence fields in `fromRow`/`toRow` |
| `supabase/schema.sql` | Adds recurrence columns and partial index; reformats SQL |
| `src/components/ThemeProvider.js` | Adds `disableTransitionOnChange` to `NextThemesProvider` |

### Untracked files

| File | Purpose |
|---|---|
| `supabase/migrations/20261024_recurring_tasks.sql` | Adds `recurrence` and `recurring_parent_id` columns plus partial index |
| `supabase/migrations/20261025_recurring_task_rpc.sql` | Adds unique occurrence index, `complete_recurring_task(uuid)` RPC, and grants |

### Build artifact

`npm run build` regenerated the ignored `.next/` directory. No tracked source file was modified by the build.

---

## 5. Recurring Tasks — verified actual status

**Recurring Tasks is not "not started". It is implemented in the working tree, but it is not committed, not documented in `TESTING.md`, and not verified against a real Supabase database. It should be treated as an unverified feature, not a completed one.**

### 5.1 What exists

- UI: `Repeat` selector in `TaskForm` with `none`, `daily`, `weekly`, `monthly`, `yearly`.
- Data mapping: `fromRow`/`toRow` carry `recurrence` and `recurring_parent_id`.
- Display: a repeat badge appears in list and board task metadata.
- Completion flow: `TaskManager` calls `supabase.rpc("complete_recurring_task", { p_task_id })` for **every** transition to `done`, not only recurring tasks.
- Database:
  - `tasks.recurrence` with a check constraint.
  - `tasks.recurring_parent_id` self-reference with `on delete set null`.
  - Partial indexes on `recurring_parent_id` and on `(user_id, recurring_parent_id, due_date)`.
- RPC behavior:
  - Authenticates the caller and locks the task row.
  - Marks the task `done` if needed.
  - Resolves the series root via `coalesce(recurring_parent_id, id)`.
  - Computes the next due date (`+1 day`, `+7 days`, `+1 month`, `+1 year`).
  - Inserts the next occurrence with title, priority, `todo` status, recurrence, next due date, and series ID.
  - Uses `on conflict ... do nothing` and then re-selects, making duplicate completions idempotent.
  - Returns `{ completed_task, next_task }` as JSON.

### 5.2 What is missing or unverified

- **Database application is unverified.** `schema.sql` includes the recurrence columns but does **not** include `complete_recurring_task` or the unique occurrence index. The two migration files are untracked, and there is no evidence in the repository that they were applied to the live Supabase project.
- **High-risk dependency:** because `toRow()` always writes `recurrence` and every "Done" action calls the RPC, an un-migrated database would break both task creation and task completion.
- **No tests:** no unit, integration, or end-to-end tests exist for recurrence.
- **No series management:** users cannot choose "this occurrence only" vs. "this and future occurrences", cannot end a series explicitly, and cannot list a series.
- **No due-date guard:** a recurring task with no due date never spawns a next occurrence. The UI does not warn about this.
- **Calendar gap:** the calendar month grid and selected-day list show status/overdue but not the repeat badge; list and board views do.
- **Deleting a parent detaches children:** `on delete set null` means later completions start a new series from the child rather than preserving the original series identity.
- **Reopening a completed occurrence does not remove the spawned next occurrence.** It must be deleted manually.
- **Duplicate date logic:** `addRecurrenceInterval()` in `lib/tasks.js` duplicates the SQL date arithmetic and is currently unused.
- **Monthly/yearly edge cases** (month-end, leap day) rely on PostgreSQL date arithmetic and have not been tested.

### 5.3 Verdict

| Question | Answer |
|---|---|
| Is recurring-task code present? | Yes, in the working tree |
| Is it committed? | No |
| Are the migrations committed? | No; both files are untracked |
| Is the database migration confirmed applied? | No |
| Is the flow manually tested? | No recorded tests |
| Can it be called "done"? | No |
| Is it the next task? | Yes — verify it before building anything else |

---

## 6. Known issues

| Severity | Area | Issue |
|---|---|---|
| High | Recurring tasks / DB | Live database migration state is unknown. Task creation writes `recurrence`; completion calls `complete_recurring_task`. Without the migrations, both flows fail. |
| High | Schema drift | `supabase/schema.sql` omits `complete_recurring_task()` and the unique occurrence index that exist in the migration. A fresh database built from `schema.sql` would not support the current app code. |
| High | Build | `npm run build` compiles all 18 routes successfully, then exits with code 1 because Next.js raises a `SecurityFatalError` about a known vulnerability in the installed Next.js version and recommends upgrading. Build is therefore not fully green. |
| Medium | Tooling | `npm run lint` fails immediately: `Error: Cannot find module 'typescript'` from `typescript-eslint` via `eslint-config-next`. |
| Medium | Recurring tasks | Recurring tasks without a due date silently never recur. |
| Medium | Recurring tasks | No series-level edit/delete scope; deleting a parent detaches its children. |
| Medium | Recurring tasks | Reopening a completed recurring occurrence does not remove the already-created next occurrence. |
| Medium | Testing | No automated test suite and no test script in `package.json`. |
| Low | Recurring tasks | Calendar views do not display the repeat badge. |
| Low | Code quality | `addRecurrenceInterval()` is unused and duplicates SQL logic. |
| Low | Code quality | `src/lib/tasks.js` begins with a UTF-8 BOM (`\uFEFF`), introduced in the working-tree diff. |
| Low | Notifications | Completed notifications use `created_at`, not a completion timestamp, because the schema has no `completed_at` column. |
| Low | Documentation | `README.md` is still the default Create Next App text; `TESTING.md` covers Day 4/5 only and does not mention board, calendar, notifications, recommendations, or recurrence. |
| Low | Migrations | `20261025_recurring_task_rpc.sql` is dated one day after the snapshot date. Lexical ordering is still correct, but the timestamp is ahead of the current date. |

---

## 7. Testing status

### 7.1 Recorded manual tests (`TESTING.md`)

**Day 4 — AI Summary UI**

- PASS: loading state and disabled button
- PASS: summary output with 3 numbered steps, timestamp, regenerate
- PASS: empty-account validation
- PASS: network-error handling
- PASS: mobile layout

**Day 5 — Security and quality**

- PASS: `npm audit --omit=dev` reported 0 production vulnerabilities
- PASS: invalid priority rejected by the database
- PASS: title over 100 characters rejected
- PASS: whitespace-only title rejected
- PASS: User B could not read, update, or delete User A's tasks
- PASS: responsive checks at 320px, 375px, and 768px
- PASS: keyboard navigation and visible focus

These results are historical. They were not re-run during this documentation pass.

### 7.2 Checks run for this document

| Check | Result |
|---|---|
| `npm run build` | Compiled successfully in ~11s; generated 18 pages; then exited 1 on Next.js `SecurityFatalError` security advisory |
| `npm run lint` | Failed: missing `typescript` module required by `typescript-eslint` |
| Recurring-task database verification | Not performed; requires access to the live Supabase project |
| Recurring-task manual flow | Not performed |
| Automated tests | None configured |

Build route summary: static `/`, `/contact`, `/login`, `/privacy`, `/signup`, `/terms`, `/_not-found`; dynamic `/api/recommendations`, `/api/summary`, `/auth/callback`, `/dashboard`, `/dashboard/analytics`, `/dashboard/calendar`, `/dashboard/notifications`, `/dashboard/settings`, `/dashboard/tasks`; Proxy middleware active.

### 7.3 Test limitations

- No production deployment or production-environment testing is recorded.
- No second-user RLS test was run for the new recurrence columns/RPC.
- No browser matrix or automated accessibility audit is recorded.
- The live Supabase schema was not queried.

---

## 8. Roadmap

Ordered by dependency, not by ambition.

### Phase 1 — Verify and finish Recurring Tasks (next)

1. Apply both migrations to the Supabase project used by `.env.local`.
2. Confirm the columns, indexes, and RPC exist.
3. Run the recurring acceptance checklist in Section 9.
4. Record results in `TESTING.md`.
5. Align `supabase/schema.sql` with the migration (RPC + unique index).
6. Commit the recurring work and migrations together.

### Phase 2 — Make the toolchain trustworthy

1. Fix ESLint by adding the missing TypeScript dependency or adjusting the flat config.
2. Review the Next.js security advisory and plan a controlled upgrade.
3. Add a minimal test stack (unit tests for `lib/tasks.js`, `lib/recommendations.js`, and SQL/RPC integration tests).
4. Add CI for lint, build, and tests.

### Phase 3 — Recurring-task maturity

1. Warn or block when recurrence is set without a due date.
2. Add series scope for edit/delete ("this occurrence" vs. "this and future").
3. Show recurrence in the calendar.
4. Define behavior when a completed occurrence is reopened.
5. Add an explicit way to end a series.

### Phase 4 — Product hardening

1. Replace the default `README.md` with real setup, architecture, and deployment docs.
2. Verify signup email delivery and redirects in production.
3. Add production monitoring/error reporting.
4. Expand notification delivery beyond derived in-app items if desired.
5. Revisit analytics for recurring-series semantics.

---

## 9. Exact next task

**Verify Recurring Tasks end-to-end against the real Supabase database before writing any new feature.**

Do this in order:

1. Open the Supabase project referenced by `.env.local`.
2. Run `supabase/migrations/20261024_recurring_tasks.sql`.
3. Run `supabase/migrations/20261025_recurring_task_rpc.sql`.
4. Confirm:
   - `tasks.recurrence` and `tasks.recurring_parent_id` exist.
   - `tasks_recurring_parent_id_idx` and `tasks_recurring_occurrence_unique_idx` exist.
   - `public.complete_recurring_task(uuid)` exists and is executable by `authenticated`.
5. Run this acceptance checklist:

| # | Test | Expected |
|---|---|---|
| 1 | Create a non-recurring task with a due date; mark done | Task becomes done; no new task appears |
| 2 | Create a daily task due today; mark done | A `todo` copy appears with due date +1 day and the same series |
| 3 | Complete the generated daily occurrence | Another occurrence appears for the following day; no duplicates |
| 4 | Repeat for weekly, monthly, yearly | Correct next due date; month-end/leap-day cases behave sensibly |
| 5 | Create a recurring task with no due date; mark done | No crash; document that no next occurrence is created |
| 6 | Delete a parent task with generated children | Children remain, parent link becomes null; document the series behavior |
| 7 | Reopen a completed recurring occurrence | Document whether the already-created next occurrence remains |
| 8 | Sign in as a second user and attempt to complete the first user's task | RPC rejects access; RLS still isolates rows |

6. Record every result in `TESTING.md`, including failures and edge cases.
7. Only after the flow passes, update `supabase/schema.sql` with the unique index and RPC, then commit the recurring feature and migrations together.

Do not start a new feature before this verification is complete.

---

## 10. Working agreements for future work

- Preserve existing working-tree changes; do not reset or discard uncommitted work.
- Do not commit `.env.local` or any credential.
- Keep AI keys server-side only.
- Prefer small, reviewable commits grouped by feature.
- Update `TESTING.md` when behavior is manually verified.
- Update this document when architecture, feature status, or the roadmap changes.
