# Customer Support Dashboard

A mini support desk for support managers: see what needs attention at a glance, then triage, update, comment on and delete tickets. Built for the Magentrix take-home assignment.

- **Backend:** ASP.NET Core Web API on .NET 10 (C#), EF Core with SQLite.
- **Frontend:** Vue 3 single-page app (`<script setup>`, TypeScript) with Tailwind CSS v4, Pinia and Vue Router.

## Quick start

Prerequisites: **.NET 10 SDK** and **Node.js 20+**.

```bash
# Terminal 1: API on http://localhost:5080 (Swagger UI at /swagger)
cd backend
dotnet run

# Terminal 2: app on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. On first start the API creates `backend/supportdesk.db` and fills it with 60 realistic tickets, so the dashboard already has something in every tile.

**Reset the data:** stop the API, delete `backend/supportdesk.db*`, and start it again. Seed data is generated relative to the current time, so "overdue" and "due soon" examples are always current after a reset.

**Point the frontend at another API port:** `VITE_API_PROXY=http://localhost:5081 npm run dev`.

### Tests and checks

```bash
dotnet test                 # from the repo root: 94 API tests (xUnit + WebApplicationFactory, in-memory SQLite)
cd frontend
npm test                    # 83 unit/component tests (Vitest + Vue Test Utils)
npm run build               # type-checks with vue-tsc, then builds
```

## What it does

### Required features

| Requirement | Where |
|---|---|
| Create, view, update, delete tickets | **New ticket** dialog; ticket detail page (edit title, description and customer; change status, priority, assignee); delete from the list or detail page |
| List with sorting by created date, priority, status | Sort menu: most urgent, newest/oldest, recently updated, priority, status |
| Filter by status, priority, text search | Status chips, priority and assignee menus, search box (title, description, customer name and email) |
| Ticket detail with comments and history | Activity timeline with All / Comments / Changes tabs and a comment box |
| Delete with confirmation | Confirmation dialog that names the ticket |
| Updates show immediately | Changes apply instantly and are reconciled with the server; failures roll back with a message |
| Loading and empty states | Skeleton rows, "No tickets match these filters" with Clear all filters, error state with Try again |
| Validation and error handling | Same rules in the form and the API; RFC 7807 problem details with correct status codes |

### Dashboard overview

The brief describes a dashboard for monitoring ticket status. The landing page answers "what needs me now?":

- **Needs-attention tiles:** Unreviewed, Past response target, High priority open and Unassigned. Click a tile to filter the list; click it again to clear the filter.
- **Tickets by status:** a proportional bar plus clickable counts.
- **Team workload:** active tickets per person, and for Unassigned, with how many are High priority. Click a row to filter.
- **Saved views in the sidebar,** with live counts. All counts refresh after any change made in the app.

## API

All endpoints are under `/api`. Errors are `application/problem+json`. The OpenAPI document is at `/openapi/v1.json` and Swagger UI is at `/swagger` (Development only).

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/tickets` | 200 page of tickets | 400 invalid filter |
| GET | `/tickets/{id}` | 200 | 404 |
| POST | `/tickets` | 201 + `Location` | 400 |
| PATCH | `/tickets/{id}` | 200 updated ticket | 400, 404, 409 stale version |
| DELETE | `/tickets/{id}` | 204 | 404 |
| GET | `/tickets/{id}/comments` | 200 oldest first | 404 |
| POST | `/tickets/{id}/comments` | 201 | 400, 404 |
| GET | `/tickets/{id}/activity` | 200 changes and comments merged | 404 |
| GET | `/dashboard/summary` | 200 counts and workload | |
| GET | `/team` | 200 assignable team members | |
| GET | `/health` | 200 | |

`GET /tickets` query parameters:

| Parameter | Values |
|---|---|
| `status`, `priority` | Repeatable, e.g. `?status=Open&status=InProgress` |
| `assignee` | A team member's name, or `none` |
| `view` | `Unreviewed`, `Overdue`, `High` or `Unassigned` |
| `search` | Text, up to 200 characters |
| `sortBy` | `Urgency` (default), `Created`, `Updated`, `Priority` or `Status` |
| `sortDir` | `Asc` or `Desc` |
| `page`, `pageSize` | `pageSize` defaults to 25, maximum 100 |

`PATCH` is a partial update and must include the `version` the client last saw.

## Project structure

```
backend/          ASP.NET Core Web API
  Controllers/    thin HTTP layer: routing, status codes
  Services/       business rules: tickets, comments, dashboard, response targets, activity recording
  Contracts/      request/response records and validation rules
  Domain/         entities (Ticket, Comment, TicketEvent, Team)
  Data/           EF Core DbContext and seed data
  Errors/         domain exceptions mapped to problem details
backend.Tests/    integration and unit tests
frontend/src/
  api/            typed fetch client (ApiError, abort support) and endpoints
  stores/         Pinia: tickets (shared cache), dashboard, team, toasts
  composables/    useListQuery (URL-backed filters), useTicketDetail, …
  components/     ui/ (design-system parts), tickets/, ticket-detail/, dashboard/, layout/
  views/          DashboardView, TicketDetailView, NotFoundView
openspec/         the proposal, specs, design and task list this was built from
```

## Assumptions

- **One signed-in user.** There is no authentication. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface so real auth could replace it. Comments and changes are attributed to them. Tickets can be assigned to a fixed team of three: Alex Morgan, Dana Lee and Sam Patel.
- **Unreviewed** means a ticket is Open and nobody has commented on it or changed it since it was created.
- **First response targets** depend on priority: High 4 hours, Medium 24 hours, Low 72 hours, counted in wall-clock hours from creation. The first comment, or moving the ticket out of Open, counts as the first response. A target is "due soon" in its last 25%. A ticket that was answered late shows "Missed by …".
- **New tickets start as Open.** Status is then changed freely; there is no enforced workflow, because managers sometimes need to reopen tickets.
- **Comments are plain text,** rendered exactly as typed with line breaks kept, and never interpreted as HTML.
- **Deletes are permanent** and remove the ticket's comments and history. The UI gives a 5-second Undo before the request is sent.

## Design decisions

- **SQLite with EF Core, not in-memory lists.** Data survives restarts and filtering, sorting and paging run as real database queries. It still needs no setup: the database is created and seeded on startup. *Alternative:* an in-memory list, which is simpler but loses data on restart and hides query concerns.
- **Thin controllers, services for the rules.** Controllers map HTTP to service calls. Services hold the logic and throw domain exceptions, which a single handler maps to 400/404/409 problem details.
- **Optimistic concurrency with an integer `version`.** Every PATCH carries the version the client loaded. If someone else saved first, the API returns 409 and the UI offers "Reload". *Alternative:* last write wins, which silently loses edits.
- **History is recorded in the update service.** Each changed field gets an event with the old and new value, actor and time. Unchanged values are skipped, and description edits are noted without storing the text. The timeline merges these events with comments.
- **Server-side filtering, sorting and paging,** so the list scales beyond what a browser should download. The default sort is urgency: overdue, then due soon, then the rest, each ordered by priority.
- **List state lives in the URL.** Filters, search, sort and page are query parameters, so a view can be bookmarked or shared and Back restores the previous filter. Search waits 300 ms after typing and replaces the history entry instead of adding one per keystroke. Stale responses are aborted or ignored, so an old search can't overwrite a newer one.
- **One shared ticket cache (Pinia).** The list and the detail page read the same object, so a change on one shows on the other at once. Updates are optimistic and roll back with an explanation if the server refuses. Only one save per ticket runs at a time, so a quick second change can't trigger a false conflict. *Alternative:* TanStack Query, which fits well but adds a dependency.
- **The same validation rules on both sides.** The API's data annotations are authoritative. `validation.ts` mirrors the limits and messages for instant feedback, and server field errors are shown on the matching inputs.
- **Accessibility built in:**
  - Every action works from the keyboard, with visible focus rings and a skip link.
  - Dialogs trap focus and return it when they close.
  - Toasts use an aria-live region.
  - Status and priority never rely on colour alone (shapes, labels and bars).
  - The layout works at 375 px wide.

## Extras beyond the brief, and why

| Extra | Why |
|---|---|
| Dashboard tiles, status breakdown, workload, saved views | The brief's goal is monitoring; these turn the list into "what needs me now" |
| Response targets with Overdue / Due soon / Met badges | Response time is how support teams are usually measured, so the queue can be sorted by urgency |
| Unreviewed flag | Makes tickets that nobody has looked at yet visible |
| Inline status change in the list | The most common triage action, done without opening the ticket |
| Undo for deletes | A safer alternative to a second confirmation |
| Conflict detection (409) | Two managers editing the same ticket shouldn't silently overwrite each other |
| "Other tickets from this customer" on the detail page | Repeat issues from the same customer are a common triage signal |
| Shareable URLs for every list view | Managers can send each other a link to "High priority, unassigned" |
| Swagger UI, problem details, seed data | Makes the API easy to explore and the app easy to evaluate |

## What I'd improve with more time

- **Authentication and roles:** real users, with per-user "assigned to me" views.
- **Server-side soft delete with restore:** so Undo also works across tabs and after the browser closes. Today a delete is only sent once the Undo window ends.
- **Real-time updates (SignalR):** push changes to other open dashboards instead of detecting conflicts only on save.
- **EF Core migrations** instead of `EnsureCreated`, for safe schema changes.
- **Full-text search** (SQLite FTS5 or Postgres) instead of `LIKE`.
- **Business-hours response targets,** aware of weekends and holidays.
- **End-to-end tests** (Playwright) in CI, plus a Dockerfile / compose setup and a GitHub Actions pipeline.
- **Rich comments:** mentions, attachments and internal notes versus customer replies.

## How it was built

The work was planned with [OpenSpec](openspec/changes/build-support-dashboard/): a proposal, six capability specs with scenarios, a design document and a task list. It was then implemented and committed group by group. The specs double as the acceptance checklist.
