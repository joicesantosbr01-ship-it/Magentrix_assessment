# Tasks

## 1. Prepare

- [x] 1.1 Archive `build-support-dashboard` so its six capabilities exist under `openspec/specs/`; verify they are present
- [x] 1.2 Stop the API and delete `backend/supportdesk.db*` (the schema changes and there are no migrations)
- [x] 1.3 Install `@atlaskit/pragmatic-drag-and-drop`, `@atlaskit/pragmatic-drag-and-drop-auto-scroll`, `@fontsource-variable/bricolage-grotesque` and `@fontsource-variable/atkinson-hyperlegible-next` in `frontend/` (fall back to static `@fontsource/*` if a variable package does not exist); verify `npm run build` passes

## 2. Backend: projects

- [x] 2.1 Add `Project` (Id, Key, Name, CreatedAt) with a unique index on Key, add required `Ticket.ProjectId` with an index on (ProjectId, Status), and configure both in `SupportDbContext`
- [x] 2.2 Add `IProjectService`, contracts and `ProjectsController`: list (with active-ticket count and active sprint name), get by key (case-insensitive), create with validation (name 3–60, key 2–6 capitals, 409 on duplicate)
- [x] 2.3 Require `projectKey` on ticket create, ignore it on update, add `project` to `TicketListQuery` and `TicketQueries`, and return `projectKey` and `key` from `TicketMapper`
- [x] 2.4 Require `project` on `GET /dashboard/summary` and scope `DashboardService` to it (400 when missing or unknown); `GET /team` stays global because the team is one fixed list
- [x] 2.5 Update the shared test helper to create a project first and fix the existing tests; add tests for project create/list/get/validation/duplicate key, project filtering, unknown project, and per-project summary figures

## 3. Backend: sprints

- [x] 3.1 Add `Sprint` (ProjectId, Name, Goal, StartDate, EndDate, State, CreatedAt, CompletedAt) and nullable `Ticket.SprintId` with an index; add the unique filtered index allowing one Active sprint per project
- [x] 3.2 Add `ISprintService`, contracts and `SprintsController`: list for a project with total/done counts and the specified order; create (default name "Sprint N"); patch name, goal and dates (409 when Completed, 400 when end is not after start); delete Planned only, returning tickets to the backlog
- [x] 3.3 Implement start (409 when empty or another sprint is Active) and complete (`moveOpenTo` backlog or a Planned sprint of the same project) in one transaction that bumps each moved ticket's version
- [x] 3.4 Accept `sprintId` on ticket create and update (`0` = backlog) with the project and state checks, add `sprint=<id>|active|none` to the list query, and return `sprintId` and `sprintName` on tickets
- [x] 3.5 Add `TicketFields.Sprint` and record sprint changes in `ActivityRecorder` with sprint names ("Backlog" for none), including tickets moved by complete and delete
- [x] 3.6 Add tests: lifecycle happy path; each 409 and 400 rule; complete with both targets and with nothing unfinished; one-active-sprint rule; sprint filters; stale-version sprint change; activity events for manual and bulk moves
- [x] 3.7 Rewrite `SeedData` for three projects, sprints in every state and time-relative sprint dates (design Decision 14); update the `.http`/Swagger descriptions; verify `dotnet test` passes and first run shows three projects

## 4. Frontend: projects and routing

- [x] 4.1 Add project and sprint types and API modules; add `projectKey`, `key`, `sprintId`, `sprintName` to `Ticket`; add `project` and `sprint` to the list query and `toSearchParams`
- [x] 4.2 Build `stores/projects.ts` and `useCurrentProject` (route key, case-insensitive, canonical key written back, last key in localStorage)
- [x] 4.3 Add the routes in design Decision 3 with the redirect from `/`, the project guard and a "Project not found" state; rename `DashboardView` to `TicketsView` and scope its list, summary and team requests to the current project; reset the ticket, dashboard and team stores when the project changes
- [x] 4.4 Make the detail page set the current project from its ticket and link back to it; pass the current project to the create-ticket dialog
- [x] 4.5 Update router and store tests; add tests for the redirect, unknown project and project switch clearing filters

## 5. Tokens, fonts and shell

- [x] 5.1 Import the font packages in `main.ts`, remove the Google Fonts links from `index.html`, set `--font-sans` and `--font-display`; verify in the network panel that no request goes to another site
- [x] 5.2 Add radius, shadow, stub and motion tokens and the type scale to `style.css`; keep every existing `--color-*` token
- [x] 5.3 Add the new icons to `AppIcon.vue` and set the default stroke width to 1.75
- [x] 5.4 Build `AppTopBar`, `ProjectSwitcher` (projects with active sprint name, New project, All projects), `ProjectTabs`, `CreateProjectDialog` (key suggested from the name, server errors mapped to fields) and `ProjectsView`; switch `App.vue` to the top bar and delete `AppSidebar.vue` and `SavedViews.vue`; verify the skip link and focus order

## 6. Shared UI parts and the ticket object

- [x] 6.1 Restyle `BaseButton`, `BaseInput`, `BaseSelect`, `BaseTextarea`, `FormField`, `SegmentedControl` and `controlClasses.ts`; verify focus rings meet 3:1
- [x] 6.2 Restyle `BaseDialog`, `ConfirmDialog` and `ToastHost` (float radius, shadow and open/close motion) and `EmptyState`, `SkeletonRows`, `PaginationBar` as flat, ruled elements; update `BaseDialog.test.ts` if selectors changed
- [x] 6.3 Build `TicketStub.vue` (`card`, `row`, `hero` sizes: display key, priority edge, perforation, notches, priority as accessible text) and `MoveToMenu.vue` (options passed in; used for statuses and sprints); component-test both

## 7. Tickets page

- [x] 7.1 Build `AttentionStrip` (replacing `NeedsAttention` and `KpiTile`), `StatusBar` (from `StatusBreakdown`), `ViewTabs` and `AssigneeQuickFilters` (deleting `TeamWorkload` and the Assignee dropdown); test that a figure and a quick filter toggle their filter
- [x] 7.2 Restyle `TicketTable` and `TicketRow` (flat ruled rows, `TicketStub` leading cell, Sprint column, "Add to active sprint" in the row menu) and the badges, selects and chips; verify text contrast is at least 4.5:1
- [x] 7.3 Add the sprint filter to `TicketFilters` and `useListQuery` (kept in the URL); assemble `TicketsView` to the wireframe; verify in the browser that every list-related scenario still passes

## 8. Board

- [x] 8.1 Add an optional toast `action` to `updateTicket`; build `stores/board.ts`: `load(filters)` with four parallel active-sprint requests (abort and request-id guard), `loadMore`, `move` with rollback of position and totals, same-column reorder without a request, Undo, and reconcile on `tickets.revision` (status changes, sprint changes, deletes, creates)
- [x] 8.2 Unit-test the board store: load; move success, failure, 409 and undo; same-column drop sends nothing; reconcile after an outside status change, a sprint removal and a delete
- [x] 8.3 Build `TicketCard`, `BoardColumn` (count, empty text, "n of total" + Show more, per-column error), `BoardSkeleton`, `SprintHeader` (goal, dates, days left or over, done of total, Complete sprint) and `TicketBoard` (filters in the URL, all-empty state, "No active sprint" state, scroll-snap on narrow screens); assemble `BoardView`
- [x] 8.4 Build `useTicketDrag.ts` (the only importer of the library) and wire cards and columns: dimmed source, tilted preview, column wash and insertion line, auto-scroll, disabled while saving
- [x] 8.5 Add Shift+Left/Right moves with focus restore and the live region; component-test the keyboard move, the ends of the workflow and the announcement
- [x] 8.6 Verify in the browser: drop saves and offers Undo; same-column drop sends no request; release outside and Escape cancel; a stale-version move (edit the ticket in a second tab first) returns the card and offers Reload; one failed column does not hide the others; a full keyboard-only pass

## 9. Backlog and sprints

- [x] 9.1 Build `stores/sprints.ts`: load sprints and per-sprint ticket ids (page size 50, Show more, Completed loaded on expand), create/update/remove, start and complete (wait for the server, then reload), `moveTicket` with rollback, reconcile on `tickets.revision`; make it refresh the projects store's active sprint name
- [x] 9.2 Unit-test the sprints store: moveTicket success and rollback; start and complete reload the right lists; delete returns tickets to the backlog list
- [x] 9.3 Build `SprintSection`, `BacklogRow` and `BacklogView` (Active, Planned, Backlog, collapsed Completed; counts; empty texts; available actions with reasons when disabled)
- [x] 9.4 Build `SprintFormDialog`, `StartSprintDialog` (default dates) and `CompleteSprintDialog` (done / not done, destination choice only when needed), and the delete confirmation naming the sprint and ticket count
- [x] 9.5 Wire drag and drop between sprint lists with `useTicketDrag`, the sprint `MoveToMenu` on every row, and the live region
- [x] 9.6 Add the Sprint field to `TicketDetailsPanel`, "Add to active sprint" on the detail page, the "Add to active sprint" checkbox in the create dialog when opened from the Board, and the sprint wording in `ActivityTimeline` / `utils/activity.ts`
- [x] 9.7 Verify in the browser the whole cycle in the Accounts project: create sprint, drag three tickets in, start, move cards on the board, complete with one unfinished ticket to the backlog, and see "No active sprint"; check the switcher shows and clears the active sprint name

## 10. Ticket detail and remaining screens

- [x] 10.1 Restyle `TicketDetailView` with the hero `TicketStub` header and flat ruled sections, and `TicketDetailsPanel` as a ruled label/value list
- [x] 10.2 Restyle `ActivityTimeline`, `CommentComposer`, `ResponseTarget`, `RelatedTickets`, `CreateTicketDialog`, `TicketForm`, `DeleteTicketDialog` and `NotFoundView`; update `comments.test.ts` if selectors changed

## 11. Checks

- [x] 11.1 Responsive pass at 375, 768 and 1440 px on Board, Backlog, Tickets and the detail page: no sideways page scroll, targets at least 24 px, board columns snap on phone width, the project switcher and tabs fit
- [ ] 11.2 Reduced-motion pass: drops, dialogs and toasts show without transitions; nothing animates on page load in normal mode (the CSS is in place; not yet checked in a browser with reduced motion switched on)
- [x] 11.3 Search the frontend for leftovers and remove them: `Inter`, `Space Grotesk`, `rounded-2xl`, `uppercase`, unused components, tokens and the old `/` dashboard wiring
- [x] 11.4 Run `npm run build` and `npm test` in `frontend/` and `dotnet test` at the root; fix everything this change broke

## 12. Documentation

- [x] 12.1 Update README.md: projects, sprints, backlog and board in "What it does"; the new endpoints and parameters in the API table; the database reset note; assumptions (one active sprint, done = Resolved or Closed, keys use the global number, card order not saved); design decisions (Ticket stock, fonts, drag-and-drop library, complete-sprint as one server operation); "What I'd improve" (ranking, per-project numbering, migrations, burndown, aggregate board endpoint)
- [x] 12.3 Follow-ups after review: ticket side panel (`?ticket=`), story points on tickets and sprints, ticket type and labels with filters, file attachments, sprint burndown endpoint and chart on the board; README and specs updated
- [ ] 12.2 Walk through every scenario in this change's eight specs against the running app and API and record any deviation as a fix or a README note (done for the sprint cycle, moves, drag and drop, projects and responsive layout; a stale-version move and a single failed column are covered by store tests, not yet by hand)
