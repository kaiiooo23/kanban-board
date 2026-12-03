# Kanban Data Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the active React Kanban UI through Zustand to one in-memory Hono API, preserving legacy browser tasks during the transition.

**Architecture:** The home page renders `KanbanBoard`. Zustand owns client state and calls `/api/tasks`; the canonical Hono route validates task data and mutates its in-memory array. A one-time idempotent import endpoint migrates the previous browser task snapshot.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Zustand 5, Hono 4, Node.js built-in assertions.

**Spec:** `docs/superpowers/specs/2026-11-26-kanban-data-sync-design.md`

## Global Constraints

- Keep server state in memory; it resets when the server process restarts.
- Keep the existing active React component and use `/api/tasks` as its only task API.
- Preserve current user changes in `public/ruang_task_board.html`, `src/components/kanban-board.tsx`, and other untracked files unless directly required.
- No new dependencies.

## Review Focus

- Malformed or invalid task import: reject without mutating server state; cover in the API smoke test.
- Repeated import: update by ID without duplicating tasks; cover in the API smoke test.
- Missing task ID on PATCH/DELETE: return a not-found response; cover in the API smoke test.
- Failed API response: preserve current client tasks and show the store error; inspect in store/UI verification.
- Failed first import: retain the legacy localStorage snapshot for retry; cover the migration flow in store verification.

---

### Task 1: Canonical task API and shared task contract

**Files:**
- Modify: `src/types/task.ts`
- Modify: `src/app/api/[[...route]]/route.ts`
- Create: `scripts/smoke-kanban.mjs`

**Interfaces:**
- `Task`: required `id`, `title`, `description`, `status`, `priority`; optional `assignee`, `dueDate`, `label`, `checklist: { completed: number; total: number }`, `comments`.
- `POST /api/tasks/import`: accepts `{ data: Task[] }`; the first snapshot replaces untouched demo seeds, and later imports upsert by ID; returns `{ data: Task[] }`.
- CRUD responses remain `{ data }`; missing task IDs return HTTP 404.

- [ ] Write the API smoke test for GET/POST/PATCH/DELETE, import upsert idempotence, invalid import rejection, and missing-ID behavior.
- [ ] Start `npm run dev -- --port 3101`, run `node scripts/smoke-kanban.mjs http://localhost:3101`, and confirm the new endpoint assertions fail; stop the server afterward.
- [ ] Extend `Task`, fix the PATCH path to `/tasks/:id`, add validated import/upsert, and keep all card fields in API payloads.
- [ ] Re-run the smoke test and confirm every API assertion passes.

### Task 2: Zustand API state and legacy task migration

**Files:**
- Modify: `src/store/useKanbanStore.ts`
- Create: `tests/use-kanban-store.test.mjs`

**Interfaces:**
- Keep `fetchTasks`, `addTask`, `updateTask`, and `deleteTask` as async store actions.
- Store actions consume and return the shared `Task` payloads from Task 1; `error` is cleared on a successful action and set on failure.

- [ ] Add Node tests proving valid legacy tasks are imported, the legacy key is cleared only after success, and a failed import leaves it available for retry.
- [ ] Run `node --experimental-strip-types --test tests/use-kanban-store.test.mjs` and confirm the migration assertions fail before implementation.
- [ ] Make the store's `Task` import type-only so Node can load it, then make `fetchTasks` migrate `ruang-kanban-tasks-v3` through the import endpoint and use the server response as state; route all mutations through the API and retain state on failures.
- [ ] Re-run `node --experimental-strip-types --test tests/use-kanban-store.test.mjs` and confirm successful and failure paths pass.

### Task 3: Activate React board and connect interactions

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/kanban-board.tsx`
- Modify: `scripts/smoke-kanban.mjs`

**Interfaces:**
- `Home` renders `KanbanBoard` directly.
- `KanbanBoard` reads tasks/loading/error from `useKanbanStore` and invokes its CRUD actions for add, edit, status changes, and deletion.

- [ ] Extend `scripts/smoke-kanban.mjs` to assert the home page renders the React board rather than an iframe; run it against the current dev server and confirm the assertion fails.
- [ ] Replace the component-local task snapshot with Zustand actions; add clear loading/error feedback and a delete action while preserving the current React board styling and other filters/dialog behavior.
- [ ] Re-run `node scripts/smoke-kanban.mjs http://localhost:3101` and confirm the React board is server-rendered and the API CRUD/import checks pass.

### Task 4: Verify integrated behavior

**Files:**
- No additional source files unless a failing check requires a scoped correction.

- [ ] Run `npm run lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `npm run build`.
- [ ] Run the API/home smoke test against the built app and verify GET/create/update/delete/import all work through `/api/tasks`.
- [ ] Confirm the home page uses the React board and that no task operation from it writes the legacy localStorage key.
