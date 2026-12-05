# Design

## Context

What exists today (read from the code, not assumed):

- **Backend.** `Ticket` (Id, Title, Description, Status, Priority, CustomerName, CustomerEmail, Assignee, timestamps, ResponseDueAt, FirstResponseAt, Version) with `Comment` and `TicketEvent` children. `TicketsController` (`/api/tickets`, list/get/post/patch/delete), `TicketCommentsController`, `DashboardController` (`/api/dashboard/summary`, `/api/team`). Services hold the rules; `ActivityRecorder` writes one `TicketEvent` per changed field using names from `TicketFields`. The schema is created with `EnsureCreated()` and seeded when there are no tickets; there are no migrations. `PATCH` is a partial update with a `version`; an empty string for `assignee` means "unassign".
- **Frontend.** `App.vue` is a dark `AppSidebar` plus `<main>`. One route, `/`, renders `DashboardView` (header, four `KpiTile` cards, `StatusBreakdown` + `TeamWorkload` cards, `TicketListSection`); `/tickets/:id` is the detail page. Every section is the same `rounded-2xl border bg-white` card. Fonts are Inter and Space Grotesk from Google Fonts. Tokens live in `style.css` under `@theme`.
- `stores/tickets.ts` holds one copy of each ticket in `byId`, one `listIds` page, and `updateTicket(id, changes)`, which is already optimistic, sends the ticket's `version`, rolls back on failure, toasts on 409 with Reload, and blocks a second save on the same ticket. `revision` goes up after each confirmed change and the dashboard store reloads from it.
- `useListQuery` keeps list filters, sort and page in the URL. `view` already means "saved view".
- `GET /api/tickets` filters by repeatable `status`, returns `totalCount`, defaults to Urgency sort and caps `pageSize` at 100.
- There is no drag-and-drop code and no component library (the brief allows Tailwind only for styling).

The user's direction: keep the colours, replace everything else that reads as a template, add a Jira-style drag-and-drop board, and add Jira-style projects and sprints.

## Goals / Non-Goals

**Goals:**
- Tickets grouped into projects, each with its own backlog, sprints, board and figures.
- A sprint lifecycle a manager can run end to end in the UI: plan, start, work the board, complete.
- Moving a ticket (between columns or between sprints) is as safe as the existing inline status change: optimistic, versioned, rolled back on failure.
- Everything draggable is also movable without dragging.
- A visual identity that comes from the subject (tickets) and is recognisable without the logo.
- Every existing feature (list sorting, filters, detail page, comments, create, delete with undo) keeps working.

**Non-Goals:**
- Saved manual ordering (rank) of tickets in a column, sprint or backlog.
- Story points, velocity and burndown charts; sprint reports beyond done/total.
- Editing or deleting projects, project members or per-project permissions; moving a ticket to another project.
- Swimlanes, WIP limits, configurable columns or custom workflows; more than one active sprint per project.
- Dark mode; live updates from other users (conflicts are detected on save, not pushed).
- Keeping existing local data: the SQLite file is re-created.

## Decisions

### 1. Data model
```
Project(Id, Key, Name, CreatedAt)                      Key unique, 2–6 capital letters
Sprint(Id, ProjectId, Name, Goal?, StartDate?, EndDate?, State, CreatedAt, CompletedAt?)
        State: Planned=0, Active=1, Completed=2
Ticket(+ ProjectId required, + SprintId nullable)      indexes on (ProjectId, Status) and SprintId
```
- **Display key = project key + the existing global ID** (`BILL-61`). *Alternative:* a per-project counter like Jira (`BILL-1`, `TECH-1`). Rejected: it needs a counter updated in a transaction and a second identifier in every route, while the global ID keeps `/api/tickets/{id}`, the detail route and all existing tests' addressing unchanged. The cost is that numbers inside a project are not consecutive; stated in README.
- **One Active sprint per project** is enforced in `SprintService.Start` inside a transaction, and backed by a unique filtered index on `(ProjectId) WHERE State = 1` so two simultaneous starts cannot both succeed.
- Sprint is on the ticket (`SprintId`), not a join table: a ticket is in at most one sprint, which is the rule in the spec.
- Deleting a ticket still cascades to its comments and events. Sprints and projects are not cascade-deleted from anything in this change.
- No migrations are added: `EnsureCreated` cannot alter an existing file, so the README and task list say to delete `backend/supportdesk.db*` once. *Alternative:* introduce EF migrations now. Rejected for the same reason as before (extra tool in setup), but this change is the point where the README's "what I'd improve" entry for migrations becomes concrete.

### 2. API
| Method | Path | Notes |
|---|---|---|
| GET | `/api/projects` | each with `activeTickets`, `activeSprintName` |
| POST | `/api/projects` | `{ name, key }` → 201; 409 duplicate key |
| GET | `/api/projects/{key}` | key matched case-insensitively; 404 |
| GET | `/api/projects/{key}/sprints` | each with `total`, `done`; ordered Active, Planned, Completed |
| POST | `/api/projects/{key}/sprints` | `{ name?, goal?, startDate?, endDate? }` → 201 Planned |
| PATCH | `/api/sprints/{id}` | name, goal, dates; 409 if Completed |
| POST | `/api/sprints/{id}/start` | `{ startDate, endDate }`; 409 if empty or another is Active |
| POST | `/api/sprints/{id}/complete` | `{ moveOpenToSprintId? }` (omitted = backlog); returns the sprint and how many tickets moved |
| DELETE | `/api/sprints/{id}` | Planned only → 204; tickets to backlog |
| GET | `/api/tickets` | new `project=KEY` and `sprint=<id>\|active\|none` |
| POST | `/api/tickets` | new required `projectKey`, optional `sprintId` |
| PATCH | `/api/tickets/{id}` | new optional `sprintId`; `0` means backlog |
| GET | `/api/dashboard/summary` | new required `project=KEY` (`/api/team` stays global: the team is one fixed list) |

- `sprintId: 0` for "backlog" mirrors the existing `assignee: ""` convention, because a partial update cannot tell a missing JSON property from `null` without custom binding.
- Ticket responses gain `projectKey`, `key`, `sprintId`, `sprintName`.
- State rules (start, complete, delete, edit a completed sprint) throw the existing `ConflictException` → 409; bad input → 400 problem details, as today.
- **Complete is one server operation**, not N client PATCHes: in one transaction it sets the sprint Completed, moves each Open or In progress ticket to the target, bumps each moved ticket's `Version`, and records one activity event per ticket. The client then reloads sprints and affected tickets. *Alternative:* client loops over tickets. Rejected: partial failure would leave a half-completed sprint.
- Sprint moves are left out of the "unreviewed" test: planning a ticket into a sprint is not a response to the customer.
- New code follows the existing layering: `ProjectsController` and `SprintsController` are thin; `IProjectService` and `ISprintService` hold the rules; `TicketQueries` gets the project and sprint filters; `TicketFields` gains `Sprint`, and `ActivityRecorder` records sprint names ("Backlog" for none).

### 3. Routes and navigation
```
/                               → redirect to /projects/{last or first}/board
/projects                       → project list (also the "Project not found" fallback target)
/projects/:key/board            Board of the active sprint
/projects/:key/backlog          Sprints and backlog
/projects/:key/tickets          The existing list, scoped to the project
/tickets/:id                    Ticket detail (unchanged path; sets the current project from the ticket)
```
- Board, Backlog and Tickets are **pages with their own URLs**, shown as tabs in the top bar. This replaces the earlier plan's `layout=board|list` switch: with a third page (Backlog) a two-way toggle no longer fits, and separate routes give each page its own filter state and back-button behaviour.
- A `projects` store holds the list and resolves the current project from the route's `:key` (case-insensitive, canonical key written back with `replace`). The last key is kept in `localStorage['supportdesk.project']`.
- A route guard on `/projects/:key/*` loads projects once and shows "Project not found" for unknown keys.
- When the project changes, the tickets, board, sprints and dashboard stores are reset, so nothing from the previous project flashes.

### 4. Design concept: "Ticket stock"
The one memorable idea: **a ticket looks like a ticket, and it is the only paper on the desk.**

```
 ┌───────┬┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐
 ▌ BILL  ┊ SSO login loops on Safari      │   ▌ = priority edge (High red / Medium amber / Low slate)
 ▌ 12    ┊ Marco Ruiz                     │   ┊ = perforation (dotted rule) with a notch cut into
 ▌       ◖ ● Due in 29m         (SP)  ⋯   │       the top and bottom edge
 └───────┴┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘   stub = project key over the number, in display type
```
- The stub and perforation are CSS only: a dotted `border-inline-start` on the body and two `radial-gradient` masks for the notches.
- The same object appears four times: board card; the leading cell of a Tickets-page row and of a Backlog row (stub-only, so lists stay dense); and the header of the detail page (a large ticket with the title on the body).
- Everything that is not a ticket is flat: sections sit directly on the lilac canvas, divided by 1 px rules and spacing. Elevation gets a meaning: **if it is raised, you can pick it up.**
- *Alternatives considered:* a dense "console" look with monospace data (generic for any ops tool); an editorial look with serif headings and zero radius (a known template look that fights the violet palette); keeping the cards and only swapping fonts (does not change the style).

### 5. Typography
| Role | Typeface | Why |
|---|---|---|
| Headings, figures, ticket keys | **Bricolage Grotesque** (variable: weight, width, optical size) | Visible character at large sizes; condenses for stub keys; nothing like Space Grotesk |
| Text, labels, table data | **Atkinson Hyperlegible Next** (variable weight) | Similar characters (`0/O`, `1/l/I`, `8/B`) cannot be confused, which matters for keys, emails and order references read at speed |

- Scale (1.2 on a 14 px base): 12, 14, 17, 20, 24, 29, 35. Tabular numerals for figures.
- Sentence case everywhere; no all-caps labels, no monospace for data, no label stacked above a heading.
- Self-hosted through `@fontsource-variable/*` packages imported in `main.ts`; Google Fonts links removed. Package names are confirmed at install time; fall back to static `@fontsource/*` with weights 400, 600, 700.

### 6. Tokens (changes to `style.css`)
Colours are unchanged. What changes:

| Token | Today | New |
|---|---|---|
| `--font-sans` / `--font-display` | Inter / Space Grotesk | Atkinson Hyperlegible Next / Bricolage Grotesque |
| Corner sizes | `rounded-2xl` / `rounded-xl` on everything | `--radius-ticket: 6px`, `--radius-control: 8px`, `--radius-float: 12px`; sections have none |
| Shadows | one soft grey shadow on every card | `--shadow-ticket`, `--shadow-lift` (dragged), `--shadow-float` (dialogs, menus); nothing else |
| Stub | n/a | `--stub-width: 3.75rem`, `--perforation: 2px dotted var(--color-line)` |
| Motion | ad hoc | `--ease-settle: cubic-bezier(.2,.8,.2,1)`, `--duration-move: 180ms` |

Existing `--color-*` names are kept so untouched components keep compiling.

### 7. Page layouts
```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ ▣ Support Desk  [Billing ▾]   Board   Backlog   Tickets              (AM) Alex   │  top bar
├──────────────────────────────────────────────────────────────────────────────────┤
BOARD
│ Sprint 3 — Clear the refund queue                      [Complete sprint] [+ New] │
│ Dec 1 – Dec 15 · 5 days left · 7 of 12 done  ▓▓▓▓▓▓▓░░░░░                         │
│──────────────────────────────────────────────────────────────────────────────────│
│ [search……………] [Any priority ▾]   (··) (AM) (SP) (DL)               Clear filters │
│  Open 2           In progress 3        Resolved 4          Closed 3              │
│  ┌───┬───────┐    ┌───┬───────┐        ┌───┬───────┐       ┌───┬───────┐         │

BACKLOG
│ Sprint 3 · Active · Dec 1 – Dec 15 · 12 tickets                [Complete sprint] │
│   ▌BILL-12┊ SSO login loops on Safari     Open   High  (SP)  Due in 29m   [⋯]    │
│──────────────────────────────────────────────────────────────────────────────────│
│ Sprint 4 · Planned · 6 tickets                        [Start sprint] [Edit] [⋯]  │
│   ▌BILL-31┊ …                                                                    │
│──────────────────────────────────────────────────────────────────────────────────│
│ Backlog · 14 tickets                                  [Create sprint] [+ New]    │
│   ▌BILL-44┊ …                                                                    │
│ ▸ Completed sprints (2)                                                          │

TICKETS
│ Billing tickets                                          [Refresh] [+ New ticket]│
│  8 Unreviewed │ 4 Past response target │ 7 High priority open │ 8 Unassigned open │  attention strip
│ ▓▓▓▓▓▒▒▒▒▒░░░░░   Open 11 · In progress 12 · Resolved 14 · Closed 23              │  status bar
│ All 60   Unreviewed 8   Past target 4   High 7   Unassigned 8                    │  saved-view tabs
│ [search…] [Any priority ▾] [Any sprint ▾]  (··)8 (AM)6 (SP)6 (DL)3               │
│   ▌BILL-12┊ title …   status  priority  assignee  sprint  response  created  ⋯   │
```
- **Top bar instead of sidebar.** The sidebar cost 240 px the board needs, and navigation is now project-first: switcher, then three tabs.
- **The overview figures live on the Tickets page**, because they count every ticket in the project; on the Board they would not match the sprint's cards. The Board gets the sprint header instead, which is its own "what needs me now".
- **Attention strip** replaces the four KPI cards; **assignee quick filters** replace the Team workload card (with counts on Tickets, avatars only on Board) and the Assignee dropdown; **status bar** is one thin proportional bar with clickable labelled counts.
- Board uses the full width with 24–32 px gutters; Backlog and Tickets keep a 1280 px measure. Everything is left-aligned to one gutter.
- The project switcher is a menu of projects (name, key, active sprint) plus "New project" and "All projects".

### 8. Drag and drop: Pragmatic drag and drop (core + auto-scroll)
Use `@atlaskit/pragmatic-drag-and-drop` and `@atlaskit/pragmatic-drag-and-drop-auto-scroll`, for both the Board (cards between status columns) and the Backlog (rows between sprint lists).

- It is the library Jira's own board uses, framework-agnostic, a few kB, and ships **no styles or components**, so the "Tailwind only" rule holds. It builds on native drag and drop and does not move DOM nodes, so Vue stays the only renderer.
- *Alternatives:* SortableJS / vue-draggable-plus (reorders DOM outside Vue, fights optimistic rollback); hand-written Pointer Events (a day of edge cases); raw HTML5 events (workable, more quirks).
- One composable, `useTicketDrag`, is the only importer of the library:
  - `useDraggableTicket(el, ticket)`; disabled while `tickets.isSaving(id)`.
  - `useDropList(el, target)` where `target` is `{ kind: 'status', status }` or `{ kind: 'sprint', sprintId | null }`; exposes `isOver` and `dropIndex`.
  - One monitor per page handles `onDrop` and calls `board.move(...)` or `sprints.moveTicket(...)`.
- Feedback: source at 40% opacity; preview tilted 2° with `--shadow-lift`; the list under the pointer gets a `brand-50` wash and a 2 px `brand-500` insertion line.
- Verify at install time that it works under Vite 5 ESM and check its touch behaviour; "Move to" is the supported path on touch either way.

### 9. Client state
```
stores/projects.ts   list, current (from route), create
stores/sprints.ts    byId, order for the current project, backlog ids + total,
                     load(), create/update/start/complete/remove, moveTicket(id, sprintId|null, index?)
stores/board.ts      columns: Record<Status, { ids, total, page, status, error }>,
                     load(filters) → four GET /tickets?project&sprint=active&status=X&pageSize=50,
                     loadMore(status), move(id, toStatus, index?)
stores/tickets.ts    unchanged shape; updateTicket's options gain an optional toast action (Undo)
```
- Tickets stay in `tickets.byId` (one copy per ticket). Board and sprint stores hold only ids, so a status change on the board shows on the Backlog row and the detail page at once.
- `board.move` and `sprints.moveTicket` share one pattern: remember `{from, fromIndex}` → move the id and adjust counts → `tickets.updateTicket(...)` → on failure put the id back. `updateTicket` already restores the fields and shows the right toast, so no second message is added.
- Backlog lists load with `GET /tickets?project&sprint=<id|none>&pageSize=50` per sprint, with "Show more"; Completed sprints load only when expanded.
- Both stores reconcile on `tickets.revision` for changes they did not make (create, delete, edits from the detail page): move ids whose status or sprint changed, drop deleted ids, then refresh totals quietly.
- Sprint lifecycle actions are **not** optimistic: start and complete wait for the server (a spinner on the dialog's button), then reload sprints and the affected lists. They change many tickets at once, and a wrong guess would be expensive to roll back.
- Every load carries a request id and `AbortController`, as `fetchList` does today.

### 10. Moving without dragging
- Board card: "Move to" menu of statuses, plus Shift+Left/Right on a focused card. Backlog row: "Move to" menu of Backlog and the Planned/Active sprints. These are the WCAG 2.5.7 alternatives and the main path on phones.
- After a move, focus returns to the moved item (`nextTick` + `data-ticket-id` lookup).
- One polite `aria-live` region per page announces "BILL-12 moved to In progress" / "BILL-12 moved to Sprint 4", and the failure message.
- Markup: columns and sprint lists are `<section>` + heading + `<ul>`; items are `<li>`. No grid or application roles.

### 11. Sprint dialogs
- **Start sprint:** name, goal, start (default today), end (default +14 days); shows the ticket count. Disabled with a reason when the sprint is empty or another is active.
- **Complete sprint:** "9 done, 3 not done"; when there are unfinished tickets, a choice of Backlog or a Planned sprint (default: the first Planned sprint if one exists, else Backlog).
- **Create / edit sprint** and **New project** reuse `BaseDialog`, `FormField` and the validation style of `TicketForm`; server field errors map onto inputs as they do today. New project suggests the key from the name's initials or first letters, capitals, 2–6 characters.
- Delete planned sprint uses `ConfirmDialog` and names the sprint and how many tickets return to the backlog.

### 12. Component map
```
views/       ProjectsView  BoardView  BacklogView  TicketsView (was DashboardView)  TicketDetailView  NotFoundView
components/
  layout/    AppTopBar  ProjectSwitcher  ProjectTabs          (replace AppSidebar, SavedViews)
  projects/  CreateProjectDialog  ProjectList
  board/     TicketBoard  BoardColumn  TicketCard  SprintHeader  BoardSkeleton
  backlog/   SprintSection  BacklogRow  StartSprintDialog  CompleteSprintDialog  SprintFormDialog
  tickets/   TicketStub (card | row | hero)  MoveToMenu  ViewTabs  AssigneeQuickFilters
             TicketsSection (was TicketListSection)  TicketFilters  TicketTable  TicketRow  (restyled)
  dashboard/ AttentionStrip (replaces NeedsAttention + KpiTile)  StatusBar (was StatusBreakdown)
             (TeamWorkload removed)
  ui/        all restyled
composables/ useTicketDrag  useCurrentProject
```
`AppIcon` gains `board`, `list`, `backlog`, `grip`, `more`, `chevronDown`, `flag` and `play`; stroke width goes from 2 to 1.75.

### 13. Motion
Only user-triggered moments animate: pick up (tilt + lift), drop (settle over 180 ms), and floating surfaces opening (120 ms fade + 4 px rise). No entrance animation on load. The existing `prefers-reduced-motion` block covers these.

### 14. Seed data
Three projects: **Billing (BILL)**, **Technical (TECH)**, **Accounts (ACCT)**; the existing 60 tickets are assigned by topic. BILL and TECH each get one Completed sprint (all done tickets), one Active sprint (mixed statuses, dates around "now" so "days left" is always sensible), one Planned sprint and a backlog. ACCT gets one Planned sprint and a backlog, so the "No active sprint" state and the Start flow are visible on first run. Dates stay relative to the current time.

## Risks / Trade-offs

- **Scope is about double the earlier plan, on a time-boxed assignment** → Task groups are ordered so the restyle (groups 4–7) stands alone, and the app runs after every group. If time runs out, stop after projects + restyle + board and list sprints as "next" in the README.
- **A new urgent ticket is not on the board until it is added to the sprint** → "Add to active sprint" on Tickets rows and the detail page, and the New ticket dialog's checkbox on the Board.
- **Display keys are not consecutive inside a project** → Stated in README with the reason; per-project numbering is a contained follow-up.
- **Existing local database becomes unusable** → README and task 1.2 say to delete the file; the app re-seeds on start.
- **Breaking API changes (`projectKey`, `project` parameters)** → Only this frontend consumes the API; the existing 94 tests are updated through one shared test helper that creates a project first.
- **Dropped position is not saved** → Stated in specs and README; store APIs already carry the index.
- **Native drag and drop on touch varies** → "Move to" everywhere.
- **Completing a sprint bumps the version of every moved ticket** → A ticket open in another tab gets a 409 on its next save and the existing Reload toast; this is the intended conflict behaviour.
- **Several requests per page (four on the board, one per sprint on the backlog)** → Small, parallel, aborted on change; single aggregate endpoints are the follow-up.
- **Restyle and re-routing touch most frontend tests** → Behaviour tests keep their assertions; tests tied to removed components are rewritten with their replacements in the same task.
- **Deltas modify specs that are not archived yet** → Task 1.1.

## Migration Plan

1. Archive the previous change; delete the local database.
2. Backend: projects, then project scoping of tickets and figures, then sprints. Tests green after each.
3. Frontend: routes, projects store and top bar on the existing screens (app usable per project).
4. Tokens, fonts, shared UI, the ticket stub, Tickets page restyle.
5. Board (store, components, drag, keyboard) reading the active sprint.
6. Backlog page and sprint dialogs.
7. Detail page and remaining states; clean-up, tests, README.

Rollback is `git revert` per step plus deleting the database file; there is no deployed data.

## Open Questions

- Should the board show a toggle to include backlog tickets, for teams that do not plan in sprints? Planned: no; the Tickets page covers it.
- Should the Closed column be collapsed by default? Planned: no.
