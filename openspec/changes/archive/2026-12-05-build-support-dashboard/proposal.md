# Proposal

## Why

Support managers start each day needing to know what needs their attention: new tickets nobody has looked at, tickets past their response target, high-priority work, and who on the team is overloaded. The repository is currently a scaffold (a `/api/health` endpoint and two empty Vue views), so none of the Magentrix assessment's ticket management requirements exist yet. This change builds the full customer support dashboard as designed on the "Support Dashboard UI Design" canvas (dashboard, ticket detail, component library).

## What Changes

- Retarget the backend from .NET 8 (out of support since November 2026) to .NET 10 LTS, which is already installed locally.
- Add persistent ticket storage (EF Core + SQLite) seeded with realistic sample tickets whose dates are relative to the current time, so ageing and response-target badges always look current.
- Add a RESTful ticket API: list with server-side filtering, sorting, search and paging; get, create, partially update and delete tickets; manage comments; read a ticket's activity history; read dashboard summary figures. Errors use RFC 7807 problem details with correct status codes (400, 404, 409, 201, 204).
- Add fields beyond the brief's minimum: assignee, customer name and email (both), a version number for conflict detection, and derived values (response-target state, "unreviewed" flag).
- Record every field change as an activity event (who, what, from, to, when) and show it with comments in one timeline.
- Build the Vue 3 SPA to the canvas design: dashboard with needs-attention tiles, status breakdown, team workload, saved views, and a ticket table with inline status changes; ticket detail page with editing, activity timeline and comment composer; create-ticket dialog; delete confirmation with undo; loading, empty and error states; toasts.
- Keep list filters, sort and page in the URL so views are bookmarkable and the back button works.
- Add backend tests (xUnit, service and HTTP-level) and frontend tests (Vitest) for the logic most likely to break.
- Rewrite README.md with overview, stack, setup, assumptions, design decisions, extras and why, and future improvements.

## Capabilities

### New Capabilities
- `ticket-management`: The ticket record, its fields and validation, and creating, reading, updating and deleting tickets, including conflict detection on concurrent edits.
- `ticket-listing`: Listing tickets with filtering by status, priority, assignee and saved view, text search, sorting, paging, and how list state is kept in the URL.
- `ticket-comments`: Adding and reading comments on a ticket, with author and timestamp.
- `ticket-activity`: Recording field changes on a ticket and presenting them with comments as one activity timeline.
- `response-targets`: Per-priority first-response targets and the derived overdue / due-soon / on-track / met state for each ticket, plus the "unreviewed" definition.
- `dashboard-overview`: Summary figures for the morning view: needs-attention counts, tickets by status, team workload, and saved-view counts.

### Modified Capabilities
<!-- None: no specs exist yet. -->

## Impact

- **Backend** (`backend/`): target framework change to `net10.0`; new packages `Microsoft.EntityFrameworkCore.Sqlite` and the OpenAPI/Swagger setup for .NET 10; new folders `Domain/`, `Data/`, `Services/`, `Contracts/`, `Controllers/`, `Errors/`; a SQLite database file created on first run (git-ignored).
- **Tests**: new `backend.Tests/` xUnit project; Vitest and Vue Test Utils added to `frontend/`.
- **Frontend** (`frontend/src/`): replaces the placeholder views and `App.vue`; expands `api/client.ts` and `types/ticket.ts` (the existing `InProgress` status spelling and numeric `id` are kept); adds Pinia stores, composables and components; Tailwind v4 theme tokens in `style.css`.
- **API surface**: all endpoints under `/api`; the existing `/api/health` stays.
- **No authentication**: a single mocked current user ("Alex Morgan, Support manager") is the author of comments and changes. Documented as an assumption.
