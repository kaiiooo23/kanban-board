# Kanban Data Sync Design

## Intent

Connect the active React Kanban UI, Zustand state, and the existing `/api/tasks` Hono API so task reads and mutations share one server-side state.

## Goals

- Render the existing `KanbanBoard` React component from the home page.
- Route initial load, create, edit, status changes, and delete through Zustand and `/api/tasks`.
- Keep the server's in-memory task array as the source of truth for one running server process.
- Preserve existing browser tasks by importing `ruang-kanban-tasks-v3` into the API on first load; clear the legacy key only after the server confirms the import.
- Surface loading and API errors in the UI.

## Non-goals and constraints

- No database, durable persistence across server restarts, WebSockets, or live push to other open browsers.
- Keep the current HTML file, but it will no longer be the active home page.
- Keep the unused `/api/api` route untouched; the UI uses only `/api/tasks`.
- Do not overwrite unrelated local edits.

## Approaches

- **Chosen:** Use the existing React Kanban component with Zustand and the existing API. This avoids adding a message bridge between an iframe and its parent.
- **Not chosen:** Keep the iframe and bridge messages between it and React/Zustand. This preserves the HTML view but adds a second synchronization protocol.

## Data contract

The shared `Task` type includes the fields used by the board: `id`, `title`, `description`, `status`, `priority`, and optional `assignee`, `dueDate`, `label`, `checklist`, and `comments`. The canonical API is `/api/tasks`: GET, POST, PATCH `/api/tasks/:id`, DELETE `/api/tasks/:id`, plus an idempotent import endpoint for legacy browser tasks. On the first valid import, if the server still has only demo seed data, the browser snapshot replaces that seed data; subsequent imports upsert by ID so server-side changes are preserved.
