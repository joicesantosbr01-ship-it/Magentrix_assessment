# Tasks

Each group ends in a working app with green tests and is committed on its own, so the core is safe even if time runs out before the extras.

## 1. Backend foundation

- [x] 1.1 Retarget `backend/SupportDashboard.Api.csproj` to `net10.0`, replace Swashbuckle-only setup with .NET 10 OpenAPI + Swagger UI at `/swagger`, add `Microsoft.EntityFrameworkCore.Sqlite`; verify `dotnet build` succeeds and `GET /api/health` still returns `{"status":"ok"}`
- [x] 1.2 Add `Domain/` (Ticket, Comment, TicketEvent, TicketStatus, TicketPriority with integers in severity/workflow order) and `Data/SupportDbContext` with cascade deletes, UTC `DateTime` converter, `Version` concurrency token and indexes on Status, Priority, CreatedAt, ResponseDueAt; verify the app starts and creates `supportdesk.db`
- [x] 1.3 Add `supportdesk.db*` to `.gitignore` and `EnsureCreated()` + seed-if-empty on startup; verify the file is ignored by `git status`
- [x] 1.4 Add `Infrastructure/ICurrentUser` (mocked "Alex Morgan") and register `TimeProvider.System`; verify via DI resolution at startup
- [x] 1.5 Add `Errors/` (NotFoundException, ConflictException, `IExceptionHandler` mapping to RFC 7807) and `AddProblemDetails()`; verify an unknown route under `/api/tickets/999999` later returns a problem details body (covered by tests in 2.6)
- [x] 1.6 Create `backend.Tests/` xUnit project referencing the API, with `Microsoft.AspNetCore.Mvc.Testing`, a fake `TimeProvider`, and a test fixture that uses a fresh SQLite in-memory database per test; add a solution file at the repo root; verify `dotnet test` runs one smoke test against `/api/health`

## 2. Ticket create, read, update, delete

- [x] 2.1 Add `Contracts/` records: TicketResponse (including derived response fields), CreateTicketRequest, UpdateTicketRequest (nullable fields + required version), PagedResult; add validation attributes for title 3–120, description 1–5000, customer name, email, enum values; verify invalid payloads produce 400 in tests (2.6)
- [x] 2.2 Implement `ITicketService.CreateAsync` / `GetAsync` (new tickets Open, timestamps now, ResponseDueAt from priority) and `TicketsController` POST (201 + Location) and GET by id (200/404)
- [x] 2.3 Implement `UpdateAsync` as a partial update: only non-null fields change, `""` clears assignee, UpdatedAt set, Version incremented, ResponseDueAt recalculated on priority change; PATCH endpoint returns 200
- [x] 2.4 Implement version checking: mismatched version and `DbUpdateConcurrencyException` both become 409 with a clear problem details title
- [x] 2.5 Implement `DeleteAsync` + DELETE endpoint (204/404), removing comments and events by cascade
- [x] 2.6 Write service and HTTP tests for every ticket-management scenario (create 201 + Location, validation 400 with per-field errors, 404s, partial update, version bump, 409 on stale version, delete 204 and cascade); verify `dotnet test` passes

## 3. Response targets

- [x] 3.1 Implement `Services/ResponseTargets` (targets High 4h / Medium 24h / Low 72h; states met, missed, overdue, due soon at 25%, on track; labels such as "Overdue 3h", "Due in 30m") using `TimeProvider`
- [x] 3.2 Set `FirstResponseAt` on the first comment or first status change away from Open, and expose `responseState`, `responseLabel`, `responseDueAt` and `isUnreviewed` on ticket responses
- [x] 3.3 Write table-driven tests with a fake clock for every response-targets scenario, including boundaries exactly at the due time and at the 25% mark, and the unreviewed rules; verify `dotnet test` passes

## 4. Listing, filtering, sorting and search

- [x] 4.1 Add `TicketListQuery` (status[], priority[], assignee, view, search ≤200, sortBy, sortDir, page, pageSize 1–100 default 25) with 400 on invalid values; bind repeated query parameters
- [x] 4.2 Implement filtering in the EF query: statuses (any), priorities (any), assignee / `none`, saved views (unreviewed, overdue, high, unassigned) and case-insensitive search over title, description, customer name and email
- [x] 4.3 Implement sorting by created, updated, priority, status and urgency (response state rank then priority) with newest-first tie-break, defaulting to urgency; return `{items,totalCount,page,pageSize}`
- [x] 4.4 Write tests for every ticket-listing API scenario (paging defaults and limit, combined filters, unassigned, each view, search ignores case and matches email, each sort order and tie-break, invalid values 400); verify `dotnet test` passes

## 5. Comments and activity history

- [x] 5.1 Implement `ActivityRecorder`: one TicketEvent per changed field inside the update's `SaveChanges`, a "created" event on create, description changes without full text, no event for unchanged values
- [x] 5.2 Implement `ICommentService` and endpoints `GET/POST /api/tickets/{id}/comments` (trimmed 1–2000 chars, author from ICurrentUser, updates ticket UpdatedAt, 201/400/404)
- [x] 5.3 Implement `GET /api/tickets/{id}/activity` returning comments and events merged oldest first, each marked `comment` or `change` (404 for unknown ticket)
- [x] 5.4 Write tests for every ticket-comments and ticket-activity API scenario, including "no event for unchanged values" and that a comment clears the unreviewed state and sets first response; verify `dotnet test` passes

## 6. Dashboard summary and seed data

- [x] 6.1 Implement `IDashboardService` + `GET /api/dashboard/summary`: counts per status, total, unreviewed, overdue, high open, unassigned open, and workload per assignee (open + in progress, high count) ordered by count
- [x] 6.2 Write the deterministic seed generator (~60 tickets over 14 days relative to now, three assignees plus unassigned, consistent comments/events, guaranteed unreviewed, overdue and due-soon examples); verify by deleting the db, starting the API and checking `/api/dashboard/summary` shows non-zero values for every tile
- [x] 6.3 Write tests for the summary figures and workload ordering against a known dataset, and a test that seeding twice does not duplicate data; verify `dotnet test` passes and Swagger lists every endpoint with its response codes

## 7. Frontend foundation

- [ ] 7.1 Add Vitest, Vue Test Utils, jsdom and a `test` npm script; verify `npm test` runs one passing smoke test
- [ ] 7.2 Define the Tailwind v4 `@theme` in `style.css` from the canvas tokens (brand violet scale, status / priority / response colours, `font-sans` Inter, `font-display` Space Grotesk) and load the fonts in `index.html`; verify `npm run build` succeeds
- [ ] 7.3 Update `types/ticket.ts` to match the API contracts (including derived response fields, assignee, version, PagedResult, ActivityItem, DashboardSummary)
- [ ] 7.4 Extend `api/client.ts`: PATCH, `AbortSignal` support, an `ApiError` carrying status and problem details (field errors), and typed endpoint functions in `api/tickets.ts` / `api/dashboard.ts`; unit-test error parsing for 400/404/409/network failure
- [ ] 7.5 Build `ui/` primitives from the Component library board (BaseButton variants and loading state, BaseInput/Select/Textarea with label and error, SegmentedControl, BaseDialog with focus trap and Escape, ConfirmDialog, EmptyState, ErrorState, SkeletonRows) and `toastStore` + ToastHost with `aria-live`; test the dialog's Escape and focus return, and toast auto-dismiss with fake timers
- [ ] 7.6 Build AppShell, AppSidebar and routes (`/`, `/tickets/:id`, catch-all NotFoundView); verify navigation works and the sidebar stacks above content at 375 px wide

## 8. Ticket list on the dashboard

- [ ] 8.1 Implement `useListQuery()` (typed parse of `route.query`, invalid values ignored, push for filters/sort/page, replace for debounced search, page reset on filter change) with unit tests for the URL round-trip
- [ ] 8.2 Implement `ticketsStore`: tickets by id, list ids, total, loading/error state, `fetchList` with `AbortController` and latest-request guard; unit-test that a slow older response never overwrites a newer one
- [ ] 8.3 Build TicketFilters (search, status segmented control, priority, assignee, sort), TicketTable/TicketRow with StatusBadge, PriorityIndicator (label + bars), ResponseBadge, AssigneeChip, Unreviewed tag and row actions (view, edit, delete), and Pagination
- [ ] 8.4 Wire loading skeleton, empty state with Clear all filters, and error state with Try again (keeping filters); verify each by browser check: stopping the API shows the error state, a nonsense search shows the empty state
- [ ] 8.5 Verify in the browser the ticket-listing UI scenarios: URL is shareable, back button restores filters, search updates ~300 ms after typing

## 9. Inline updates and delete with undo

- [ ] 9.1 Implement `ticketsStore.updateTicket` (optimistic apply, PATCH with version, replace with server copy, rollback + error toast on failure, conflict toast with Reload on 409) and unit-test success, rollback and 409 paths
- [ ] 9.2 Add StatusSelect inline in each row with a confirmation toast; verify the change shows immediately and survives a page reload
- [ ] 9.3 Implement `deleteTicket` with ConfirmDialog naming the ticket, 5-second undo toast, delayed DELETE, flush on route leave, reappear on failure; unit-test undo, expiry and flush with fake timers

## 10. Dashboard overview

- [ ] 10.1 Implement `dashboardStore` (summary fetch, refresh after any ticket create/update/delete) and the header with greeting, date, summary sentence, Refresh and New ticket buttons
- [ ] 10.2 Build KpiTile ×4 (Unreviewed, Past response target, High priority open, Unassigned) that toggle the `view` filter, with the "Showing view · Clear" bar above the list
- [ ] 10.3 Build StatusBreakdown (proportional bar with accessible label + clickable counts) and TeamWorkload rows
- [ ] 10.4 Add saved views with live counts to the sidebar
- [ ] 10.5 Verify in the browser every dashboard-overview scenario, including counts changing after an inline status change without reload; add a component test that a tile click sets the view query parameter

## 11. Ticket detail page

- [ ] 11.1 Implement the detail view reading the shared ticket cache (`fetchOne` on load), with header badges (status, response state), breadcrumb, and a "Ticket not found" state for 404
- [ ] 11.2 Build TicketDetailsPanel: status, priority and assignee selects saving through `updateTicket`, customer, created and updated dates (the canvas's "Channel" row is dropped: no such field), response-target bar and explanation, other tickets from the same customer (list query by customer email)
- [ ] 11.3 Build edit mode for title and description using shared validation rules, server field errors mapped onto inputs, Save and Cancel; delete button using the same ConfirmDialog and undo flow, returning to the dashboard
- [ ] 11.4 Build ActivityTimeline (All / Comments / Changes tabs, plain-text comments with preserved line breaks) and CommentComposer (author shown, remaining characters, disabled when empty, text kept on failure); append own changes and comments without reload
- [ ] 11.5 Add component tests for the composer (disabled when empty, cleared on success, kept on failure) and that comment text containing `<script>` renders literally; verify in the browser that a change on the detail page shows in the list on return

## 12. Create ticket

- [ ] 12.1 Build TicketForm in a dialog (title, description, customer name, email, priority, assignee) with `validation.ts` rules matching the backend, inline errors, and server field errors mapped back
- [ ] 12.2 On success close the dialog, show a toast, insert the ticket into the cache and refresh the list and summary; unit-test `validation.ts` and verify in the browser that an invalid email shows "Enter a valid email address."

## 13. Polish and accessibility

- [ ] 13.1 Keyboard pass: every action reachable by Tab, visible focus rings in brand colour, dialogs trap focus and return it; verify by completing filter, inline status change, comment and delete with the keyboard only
- [ ] 13.2 Responsive pass at 375 px, 768 px and 1440 px: sidebar stacks, toolbar wraps, table scrolls inside its card; verify no horizontal page scroll at 375 px
- [ ] 13.3 Run `vue-tsc` (via `npm run build`), `npm test` and `dotnet test`; fix all type errors and warnings introduced by this change

## 14. Documentation and final integration check

- [ ] 14.1 Rewrite README.md: overview, tech stack, prerequisites (.NET 10 SDK, Node 20+), setup and run, how to reset the seed data, project structure, API table, assumptions (mocked user, response targets, unreviewed definition, wall-clock hours), design decisions with alternatives, extras and why, what I'd improve with more time (auth, soft delete, real-time updates, migrations, full-text search, CI, Docker); verify the setup steps work from a fresh clone
- [ ] 14.2 Walk through every spec scenario in all six specs against the running app and API, and record any deviation as a fix or a README note; verify `openspec validate build-support-dashboard` passes

## Workflow follow-up

- Archive the change with `openspec archive build-support-dashboard` after review, so the six capabilities become the project's main specs.
