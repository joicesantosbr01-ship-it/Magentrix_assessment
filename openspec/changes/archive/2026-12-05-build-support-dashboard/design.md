# Design

## Context

The repository is a working scaffold (see proposal.md - Why):

- `backend/` is one ASP.NET Core project, `SupportDashboard.Api`, targeting `net8.0`, with controllers, string enum JSON, Swashbuckle, a dev-only CORS policy for `http://localhost:5173`, and `GET /api/health`. It runs on `http://localhost:5080`.
- `frontend/` is Vue 3.5 + TypeScript (strict) + Vite 5 + Tailwind v4 (`@tailwindcss/vite`) + Pinia + Vue Router, with an `@` alias, a `/api` dev proxy to the backend, a small fetch wrapper (`api/client.ts`) and draft types (`types/ticket.ts`, using `InProgress` and numeric IDs).
- The machine has the .NET 10 SDK and runtime, and Node 24.
- The visual design is the "Support Dashboard UI Design" canvas: Dashboard, Ticket detail and Component library boards. Its tokens (violet scale, status/priority/response colours, Inter + Space Grotesk) are the source for the Tailwind theme.

Constraints from the brief: ASP.NET Core Web API, C#, Vue 3 SPA, Tailwind only (no component libraries), lightweight persistence, 4–6 hour expectation, a reviewer must be able to clone and run it with two commands.

## Goals / Non-Goals

**Goals:**
- A layered backend that is easy to walk through in an interview: HTTP concerns in controllers, rules in services, persistence in a DbContext.
- Filtering, sorting, search and paging done in the database query, not in memory.
- One client-side source of truth per ticket, so a change anywhere shows everywhere at once.
- Every rule with real logic (response targets, activity recording, filtering, optimistic rollback) covered by automated tests.
- Run from a fresh clone with `dotnet run` and `npm install && npm run dev`, no database setup.

**Non-Goals:**
- Authentication, authorisation and multiple real users (one mocked user; see Decisions 10).
- Real-time push between browsers (conflicts are detected, not live-merged).
- Business-hours or holiday-aware response targets; targets are wall-clock hours.
- Production deployment, Docker and CI pipelines (described in the README as next steps).
- Internationalisation; English only, dates in the browser's locale.

## Decisions

### 1. Retarget to .NET 10 LTS
.NET 8 left support in November 2026; .NET 10 is the current LTS and is installed. The project is empty, so the change costs nothing now.
- *Alternative:* stay on .NET 8. Rejected: an unsupported runtime is an easy interview criticism.
- API docs: use the built-in `Microsoft.AspNetCore.OpenApi` document generator with Swagger UI (Swashbuckle UI package) at `/swagger`, keeping today's launch URL. Exact package versions are checked against .NET 10 at install time.

### 2. One API project with folders, plus one test project
```
backend/
  Controllers/   TicketsController, CommentsController, DashboardController, HealthController
  Contracts/     request/response records + validation attributes
  Services/      ITicketService, ICommentService, IDashboardService, ResponseTargets, ActivityRecorder
  Data/          SupportDbContext, entity configuration, SeedData
  Domain/        Ticket, Comment, TicketEvent, TicketStatus, TicketPriority
  Errors/        NotFoundException, ConflictException, ProblemDetails exception handler
  Infrastructure/ ICurrentUser (mocked)
backend.Tests/   xUnit: service tests + HTTP tests via WebApplicationFactory
```
- *Alternative:* separate Domain/Application/Infrastructure projects (Clean Architecture). Rejected for this size: same separation, four times the ceremony. Splitting is a mechanical step later.
- Controllers never touch the DbContext; services never return HTTP types. Services return domain objects or DTOs and throw `NotFoundException` / `ConflictException`, mapped centrally to 404 / 409.

### 3. EF Core with SQLite, created and seeded on startup
- Database file `backend/supportdesk.db` (git-ignored). On startup: `EnsureCreated()`, then seed if there are no tickets. Deleting the file resets the data.
- *Alternative:* in-memory lists. Rejected: lost on restart, and filtering LINQ over a list proves nothing about a real database.
- *Alternative:* EF migrations. Rejected for now: adds the `dotnet-ef` tool to setup for no benefit while the schema is new. Noted in README as the production path.
- SQLite pitfalls designed out: enums stored as integers in severity/workflow order so `ORDER BY` is meaningful; `DateTime` in UTC (a value converter sets `Kind = Utc` on read) instead of `DateTimeOffset`, which SQLite cannot order by; search uses `EF.Functions.Like` on lower-cased columns for case-insensitive matching.

### 4. Data model
```
Ticket(Id, Title, Description, Status, Priority, CustomerName, CustomerEmail,
       Assignee?, CreatedAt, UpdatedAt, ResponseDueAt, FirstResponseAt?, Version)
Comment(Id, TicketId -> Ticket [cascade], Author, Text, CreatedAt)
TicketEvent(Id, TicketId -> Ticket [cascade], Field, FromValue?, ToValue?, Actor, CreatedAt)
```
- `ResponseDueAt` (= CreatedAt + target for the priority, recalculated when priority changes) and `FirstResponseAt` are stored so "overdue" and "urgency" can be filtered and sorted inside the SQL query.
- Assignee is a plain name from a fixed team list (Alex Morgan, Dana Lee, Sam Patel). A Users table is out of scope.
- Unreviewed is derived in the query: `Status == Open && !Comments.Any() && !Events.Any(e => e.Field != "created")`.

### 5. Response targets as a pure, clock-injected component
`ResponseTargets` takes priority, created/due/first-response times and "now" and returns the state (met, missed, overdue, due soon, on track) and a label ("Overdue 3h", "Due in 30m"). "Now" comes from the .NET `TimeProvider`, so tests use a fake clock. The same rules produce the SQL-side filters (overdue = no first response, Open/In Progress, `ResponseDueAt < now`). Targets: High 4h, Medium 24h, Low 72h; due soon = within 25% of the target.

### 6. API shape
| Method | Route | Success | Errors |
|---|---|---|---|
| GET | `/api/tickets?status=&priority=&assignee=&view=&search=&sortBy=&sortDir=&page=&pageSize=` | 200 `{items,totalCount,page,pageSize}` | 400 |
| GET | `/api/tickets/{id}` | 200 ticket | 404 |
| POST | `/api/tickets` | 201 + Location | 400 |
| PATCH | `/api/tickets/{id}` | 200 ticket | 400, 404, 409 |
| DELETE | `/api/tickets/{id}` | 204 | 404 |
| GET | `/api/tickets/{id}/comments` | 200 | 404 |
| POST | `/api/tickets/{id}/comments` | 201 | 400, 404 |
| GET | `/api/tickets/{id}/activity` | 200 merged timeline | 404 |
| GET | `/api/dashboard/summary` | 200 counts + workload | |

- `status` and `priority` repeat for multiple values (`?status=Open&status=InProgress`). `assignee=none` means unassigned. `view` is `unreviewed | overdue | high | unassigned`.
- PATCH over PUT: inline edits send one field plus `version`. The request has nullable properties; `null` means "unchanged". To clear the assignee, send `"assignee": ""`. Version mismatch → 409.
  - *Alternative:* JSON Patch (RFC 6902). Rejected: heavier for clients, and validation is harder to express.
- Ticket responses include derived fields: `responseState`, `responseLabel`, `responseDueAt`, `isUnreviewed`.
- All errors are RFC 7807 problem details: `AddProblemDetails()` + an `IExceptionHandler` for domain exceptions; `[ApiController]` model validation produces 400 `ValidationProblemDetails`; unexpected errors return 500 without stack traces outside Development.

### 7. Concurrency with an integer version
`Version` is an EF concurrency token. The service checks the client's version first (clear 409 message) and EF's `DbUpdateConcurrencyException` covers the race between check and save.
- *Alternative:* ETag / `If-Match` headers. Equivalent, but a body field is simpler for the SPA and visible in Swagger. Mentioned in README.

### 8. Activity recording inside the update service
`TicketService.UpdateAsync` compares old and new values and asks `ActivityRecorder` to add one `TicketEvent` per changed field in the same `SaveChanges` transaction, so history can never disagree with the ticket. Description changes record "description updated" without the text. The first comment or first status change away from Open sets `FirstResponseAt`.
- *Alternative:* EF `SaveChanges` interceptor that diffs tracked entities. Rejected: less explicit, harder to explain and test.

### 9. Seed data generated relative to now
A deterministic generator (fixed random seed) creates about 60 tickets over the last 14 days, with realistic subjects, customers, assignees, comments and events consistent with each ticket's status. Some are deliberately unreviewed, overdue and due soon, so every tile and badge has something to show whenever a reviewer runs it.

### 10. Mocked current user behind an interface
`ICurrentUser` returns "Alex Morgan, Support manager". Every author and actor value comes from it, so adding authentication later means replacing one registration.

### 11. Frontend state: Pinia stores with a shared ticket cache
```
URL query <--> useListQuery() --> ticketsStore.fetchList(query)
                                    | items by id (shared cache)
                                    | list ids, total, status: idle/loading/error
                                    | updateTicket(id, patch)  optimistic + rollback
                                    | deleteTicket(id)         undo window
                                    v
                   detail page reads the same cache entry  <-- ticketsStore.fetchOne(id)
dashboardStore: summary, refresh() after any mutation
toastStore: queue of toasts (aria-live)
```
- One `tickets` store keeps each ticket once, by ID. The list and the detail page read the same object, so an edit on one shows on the other instantly (spec: Update reflected immediately).
- Optimistic updates: apply the change, send PATCH, on success replace with the server copy (new version, timestamps); on failure restore the snapshot and show an error toast; on 409 show the "updated by someone else" toast with Reload.
- Superseded list requests are cancelled with `AbortController`, and responses are ignored unless they belong to the latest request, so a slow old search never overwrites a newer one.
- *Alternative:* component-local state with props/emit only. Rejected: list, detail and dashboard counts all need the same tickets.
- *Alternative:* TanStack Query. Good fit, but another dependency to justify; Pinia is already in the scaffold and keeps the state logic visible for the interview.

### 12. URL as the source of truth for list state
`useListQuery()` parses `route.query` into a typed object (ignoring invalid values) and writes changes back. Filter, sort and page changes use `router.push` (back button works); typing in search uses `router.replace` after a 300 ms debounce (no history entry per keystroke). Changing any filter resets the page to 1.

### 13. Delete with undo
After confirmation the store hides the ticket and starts a 5-second timer; Undo cancels it; on expiry it sends DELETE (on failure the ticket reappears with an error toast). Leaving the route flushes pending deletes immediately. If the tab is closed inside the window, the delete is not sent and the ticket survives, which is the safe failure.
- *Alternative:* soft delete on the server with a restore endpoint. More robust across tabs but adds a deleted flag to every query; listed as an improvement.

### 14. Components follow the canvas Component library
```
layout/    AppShell, AppSidebar (nav + saved views), PageHeader
dashboard/ KpiTile, StatusBreakdown, TeamWorkload
tickets/   TicketFilters, TicketTable, TicketRow, StatusSelect, StatusBadge,
           PriorityIndicator, ResponseBadge, AssigneeChip, Pagination,
           TicketForm (create/edit), TicketDetailsPanel, ActivityTimeline, CommentComposer
ui/        BaseButton, BaseInput, BaseSelect, BaseTextarea, SegmentedControl, BaseDialog,
           ConfirmDialog, ToastHost, EmptyState, ErrorState, SkeletonRows
views/     DashboardView (/), TicketDetailView (/tickets/:id), NotFoundView
```
- Tailwind v4 theme in `style.css` with `@theme`: `--color-brand-50…950`, status/priority/response colours, `--font-sans: Inter`, `--font-display: Space Grotesk`. Fonts load from Google Fonts in `index.html`.
- Accessibility from the design: real buttons, links and labels; dialogs trap focus, start on Cancel and close on Escape; toasts use `aria-live`; icon buttons have `aria-label`; colours meet 4.5:1 contrast.
- Responsive: sidebar stacks above content under 768 px; the table scrolls horizontally inside its card.

### 15. Validation on both sides from one set of rules
Backend data annotations are authoritative. The frontend mirrors the same limits in a small `validation.ts` (title 3–120, description 1–5000, email format, comment 1–2000) for instant feedback, and maps 400 problem details field errors onto the form if the server disagrees.

### 16. Testing
- **Backend (xUnit):** `ResponseTargets` table tests with a fake clock; `TicketService` filter/sort/search/view tests and activity recording against SQLite in-memory; HTTP tests with `WebApplicationFactory` for status codes (201 + Location, 400, 404, 409, 204) and the list query string.
- **Frontend (Vitest + Vue Test Utils):** `useListQuery` URL round-trip, the tickets store's optimistic update and rollback, stale-response guard and undo-delete timer (fake timers), and the validation helpers.
- Manual check against each spec scenario at the end, in the browser.

## Risks / Trade-offs

- [Wall-clock response targets overstate lateness over weekends] → Documented assumption; business hours listed as an improvement.
- [Seed data ages while the app keeps running for days] → Restarting with the database file deleted reseeds relative to the new time; README says so.
- [Undo delete is client-side only] → Safe failure (ticket survives if the tab closes); server-side soft delete listed as an improvement.
- [SQLite LIKE search does not scale to large datasets] → Fine for the assessment; README names full-text search (SQLite FTS5 or Postgres) as the production path.
- [Unreviewed and workload counts computed per request] → Cheap at this size; a production version would cache or pre-aggregate.
- [Optimistic UI can briefly show a value the server rejects] → Always reconciled with the server response; failures roll back with a visible message.
- [.NET 10 package versions for OpenAPI/Swagger] → Verified at install time; fall back to Scalar UI if Swagger UI is incompatible.
- [Scope is larger than the brief's 4–6 hours] → Tasks are ordered so the core requirements are complete and committed before any extra.

## Migration Plan

Greenfield: no data or users to migrate. Run the backend once to create and seed `supportdesk.db`. To reset, stop the API and delete the file. Rollback is reverting the commits.
