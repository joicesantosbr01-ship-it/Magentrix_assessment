# Customer Support Dashboard

A support desk for support managers: tickets are grouped into projects, planned into sprints, worked on a drag-and-drop board, and triaged from a list that says what needs attention. Built for the Magentrix take-home assignment.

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

Open http://localhost:5173. On first start the API creates `backend/supportdesk.db` and fills it with three projects (Billing, Technical, Accounts), their sprints and about 80 realistic tickets. Billing and Technical have a running sprint, so their boards have cards; Accounts has only a planned sprint, so you can try the whole cycle there: plan, start, work the board, complete.

**Reset the data:** stop the API, delete `backend/supportdesk.db*`, and start it again. Seed data is generated relative to the current time, so "overdue", "due soon" and "5 days left" are always current after a reset. **If you ran an earlier version of this project, delete the database file once:** the schema gained projects and sprints, and there are no migrations (see "What I'd improve").

**Point the frontend at another API port:** `VITE_API_PROXY=http://localhost:5081 npm run dev`.

### Tests and checks

```bash
dotnet test                 # from the repo root: 239 API tests (xUnit + WebApplicationFactory, in-memory SQLite)
cd frontend
npm test                    # 329 unit/component tests (Vitest + Vue Test Utils)
npm run build               # type-checks with vue-tsc, then builds
```

## What it does

### Required features

| Requirement | Where |
|---|---|
| Create, view, update, delete tickets | **New ticket** dialog; ticket panel (edit title, description and customer; change status, priority, assignee, sprint); delete from the list, the board or the ticket page |
| List with sorting by created date, priority, status | **Tickets** page of a project. Sort menu: most urgent, newest/oldest, recently updated, priority, status |
| Filter by status, priority, text search | Status chips; priority, type, label, sprint and customer menus; assignee quick filters; search box (title, description, customer name and email) |
| Ticket detail with comments and history | Activity timeline with All / Comments / Changes tabs and a comment box |
| Delete with confirmation | Confirmation dialog that names the ticket, then 5 seconds to Undo (the countdown pauses while the pointer or focus is on the message) |
| Updates show immediately | Changes apply instantly and are reconciled with the server; failures roll back with a message |
| Loading and empty states | Skeletons, "No tickets match these filters" with Clear all filters, "No active sprint", error states with Try again |
| Validation and error handling | Same rules in the forms and the API; RFC 7807 problem details with correct status codes |

### Projects

Every ticket belongs to one project and is shown with the project's key, like `BILL-24`. The switcher in the top bar changes project and keeps you on the same page (Board, Backlog or Tickets). Opening `/` returns to the project you used last. Projects are created from the switcher: the key is suggested from the name.

### Backlog and sprints

The **Backlog** page lists the running sprint, the planned sprints and the backlog. Drag a ticket to another list, or use its **Move to** menu.

- **Create sprint** adds "Sprint N"; **Edit** changes its name, goal and dates.
- **Start sprint** asks for the dates (today and two weeks from today by default). It is unavailable, with the reason shown, while the sprint is empty or another sprint is running.
- **Complete sprint** shows how many tickets are done and asks where the rest go: the backlog or a planned sprint. Done tickets stay in the sprint.
- Completed sprints are listed, collapsed, with done/total.
- **Type and labels:** every ticket is a Question, Bug, Request or Incident, and can carry up to five labels ("payments", "mobile"). Both are set when creating a ticket or from its details, show on cards and rows, and are recorded in the history. The label box suggests the labels the project already uses. The Tickets page filters by type, by label and by customer.
- **Attachments:** a ticket can hold up to 10 files of up to 5 MB each (images, PDF, text, CSV, JSON, Word, Excel, ZIP). Add them with **Add files** or by dropping them on the ticket; images show a preview, every file downloads from its name, and removing one asks first. Cards and rows show a paperclip with the count, and adding or removing a file is in the ticket's history.
- **Story points:** a ticket can be estimated (the menus offer 1, 2, 3, 5, 8, 13 or 21 points; the API accepts any whole number from 1 to 100) when it is created or from its details. The estimate shows on cards and rows, each sprint adds up its points, and every change of estimate is in the ticket's history.
- **Sprint progress:** the board has a burndown chart of the running sprint: points (or tickets) left at the end of each day against the even pace to zero, with a one-line summary such as "8 points behind the even pace". It updates when a ticket is moved, estimated or resolved.

### Board

The **Board** page shows the running sprint: one column per status, each ticket a card. The header gives the sprint's goal, dates, days left and progress.

- **Drag a card** to another column to change its status. It moves at once and is saved with the ticket's version; if the save fails or the ticket changed elsewhere, the card goes back and a message says why. A successful move offers **Undo**.
- **Without dragging:** every card has a **Move to** menu, and with a card focused **Shift+Left / Shift+Right** moves it one column. Moves are announced to screen readers and focus stays on the card.
- Search, priority and assignee filters narrow every column and are kept in the URL.
- A ticket that is not in the sprint is not on the board. **Add to active sprint** is on every list row and on the ticket page, and the New ticket dialog on the board adds to the sprint by default.

### Tickets page

Answers "what needs me now?" for the project:

- **Attention strip:** Unreviewed, Past response target, High priority open and Unassigned open. Select a figure to show exactly those tickets (other filters are cleared, so the list matches the figure); select it again to clear it.
- **Status bar:** the share of tickets in each status, with clickable counts.
- **Saved-view tabs** and **assignee quick filters** (active tickets and how many are High; selecting a person lists their Open and In progress tickets), all with live counts.
- **Kept current:** while the page is visible, the figures and the list reload once a minute, so response badges and "Past response target" move with the clock. A reload waits while you are working in the table, so rows don't jump under the cursor.

## API

All endpoints are under `/api`. Errors are `application/problem+json`; validation errors list messages per field under camelCase names (`title`, `customerEmail`), and a malformed body is reported under `body`. Bodies over the server limit get 413. The OpenAPI document is at `/openapi/v1.json` and Swagger UI is at `/swagger` (Development only).

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/projects` | 200 projects with active ticket count and running sprint | |
| GET | `/projects/{key}` | 200 (key in any letter case) | 404 |
| POST | `/projects` | 201 + `Location` | 400, 409 key in use |
| GET | `/projects/{key}/sprints` | 200 active, planned, then completed | 404 |
| POST | `/projects/{key}/sprints` | 201 planned sprint | 400, 404 |
| PATCH | `/sprints/{id}` | 200 (`clearStartDate` / `clearEndDate` remove a planned sprint's dates) | 400, 404, 409 completed |
| POST | `/sprints/{id}/start` | 200 | 400, 404, 409 empty or another is active |
| POST | `/sprints/{id}/complete` | 200 sprint + how many tickets moved | 400, 404, 409 not active |
| DELETE | `/sprints/{id}` | 204 (planned only; tickets return to the backlog) | 404, 409 |
| GET | `/tickets` | 200 page of tickets | 400 invalid filter |
| GET | `/tickets/{id}` | 200 | 404 |
| POST | `/tickets` | 201 + `Location` | 400, 409 completed sprint |
| PATCH | `/tickets/{id}` | 200 updated ticket | 400, 404, 409 stale version or completed sprint |
| DELETE | `/tickets/{id}` | 204 | 404 |
| GET | `/tickets/{id}/comments` | 200 oldest first | 404 |
| POST | `/tickets/{id}/comments` | 201 | 400, 404 |
| GET | `/tickets/{id}/attachments` | 200 files without their content | 404 |
| POST | `/tickets/{id}/attachments` | 201, multipart field `file` | 400 type, size or empty, 404, 409 already 10 files |
| GET | `/tickets/{id}/attachments/{fileId}` | 200 the file, as a download | 404 |
| DELETE | `/tickets/{id}/attachments/{fileId}` | 204 | 404 |
| GET | `/tickets/{id}/activity` | 200 changes and comments merged | 404 |
| GET | `/projects/{key}/labels` | 200 labels the project's tickets use | 404 |
| GET | `/projects/{key}/customers` | 200 customers on the project's tickets, one per email ignoring case (name from their newest ticket, ticket and active counts), sorted by name | 404 |
| GET | `/sprints/{id}/burndown?tz=Europe/Berlin` | 200 points and tickets left per day, with days counted in the given time zone (UTC if missing or unknown) | 404, 409 sprint not started |
| GET | `/dashboard/summary?project=KEY` | 200 counts and workload | 400 missing or unknown project |
| GET | `/team` | 200 assignable team members | |
| GET | `/health` | 200 | |

`GET /tickets` query parameters:

| Parameter | Values |
|---|---|
| `project` | A project key |
| `sprint` | A sprint id, `active` for the running sprint, or `none` for the backlog |
| `status`, `priority`, `type` | Repeatable, e.g. `?status=Open&status=InProgress`. Names only, any letter case; numbers and comma lists are 400 |
| `label` | One label; only tickets that carry it |
| `assignee` | A team member's name, or `none` |
| `customer` | One customer email, matched exactly ignoring letter case, up to 254 characters (send `+` as `%2B`; the app reads a `+` typed unencoded in its address bar as `+`) |
| `view` | `Unreviewed`, `Overdue`, `High` or `Unassigned` |
| `search` | Text, up to 200 characters |
| `sortBy` | `Urgency` (default), `Created`, `Updated`, `Priority` or `Status` |
| `sortDir` | `Asc` or `Desc` |
| `page`, `pageSize` | `pageSize` defaults to 25, maximum 100 |

`POST /tickets` needs a `projectKey` and accepts a `sprintId`, `type`, `labels` and `storyPoints`. `PATCH /tickets/{id}` is a partial update and must include the `version` the client last saw; `sprintId: 0` moves the ticket to the backlog, as `assignee: ""` unassigns it; `storyPoints: 0` removes the estimate and `labels` replaces the whole set.

## Project structure

```
backend/          ASP.NET Core Web API
  Controllers/    thin HTTP layer: routing, status codes
  Services/       business rules: projects, sprints, tickets, comments, dashboard, response targets, activity
  Contracts/      request/response records and validation rules
  Domain/         entities (Project, Sprint, Ticket, Comment, TicketEvent, Team)
  Data/           EF Core DbContext and seed data
  Errors/         domain exceptions mapped to problem details
backend.Tests/    integration and unit tests
frontend/src/
  api/            typed fetch client (ApiError, abort support) and endpoints
  stores/         Pinia: tickets (shared cache), projects, sprints, board, dashboard, team, toasts
  composables/    useListQuery (URL-backed filters), useTicketDrag (the only file that imports the drag library), …
  components/     ui/ (design-system parts), layout/, projects/, board/, backlog/, tickets/, ticket-detail/, dashboard/
  views/          ProjectsView, ProjectLayout, BoardView, BacklogView, TicketsView, TicketDetailView, NotFoundView
openspec/         specs, and the proposal, design and task list of each change
```

## Assumptions

- **One signed-in user.** There is no authentication. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface so real auth could replace it. Tickets can be assigned to a fixed team of three: Alex Morgan, Dana Lee and Sam Patel.
- **A ticket belongs to one project for good.** Its project is set when it is created and cannot be changed. Projects can be created but not renamed or deleted.
- **Ticket keys are the project key plus the ticket's global number** (`BILL-61`), so numbers inside a project are not consecutive. This keeps one identifier in every URL and API path.
- **One running sprint per project.** A ticket is in at most one sprint; tickets without one are the backlog. **Done means Resolved or Closed.** Sprint dates must be within 5 years of today and a sprint can be at most 90 days long.
- **A completed sprint is a record.** Its done tickets stay in it and can't be moved out (409). Reopening one of them sends it to the backlog, or to the sprint named in the same change.
- **Card and row order is not saved.** Lists load most urgent first; where you drop a ticket is kept until the page is reloaded.
- **Unreviewed** means a ticket is Open and nobody has commented on it or changed it since it was created. Planning it into a sprint or estimating it does not count as reviewing it.
- **First response targets** depend on priority: High 4 hours, Medium 24 hours, Low 72 hours, in wall-clock hours from creation. The first comment, or moving the ticket out of Open, counts as the first response. A status move that the same person takes back within 2 minutes, with nothing else in between (the board's Undo), is cancelled: both moves leave the history and the first response it recorded is withdrawn.
- **New tickets start as Open,** in the backlog unless added to a sprint. Status is changed freely; there is no enforced workflow, because managers sometimes need to reopen tickets.
- **Comments are plain text,** rendered exactly as typed with line breaks kept, and never interpreted as HTML.
- **Deletes are permanent** and remove the ticket's comments and history. The UI gives a 5-second Undo before the request is sent; if the tab is closed or reloaded in that time, the delete is still sent.
- **Labels** are lower case, 1 to 24 characters of a-z, 0-9 and hyphens ("Mobile App" becomes `mobile-app`). Text search ignores letter case for accented letters too (`émile` finds "Émile").

## Design decisions

### Architecture

- **SQLite with EF Core, not in-memory lists.** Data survives restarts and filtering, sorting and paging run as real database queries. It still needs no setup: the database is created and seeded on startup.
- **Thin controllers, services for the rules.** Controllers map HTTP to service calls. Services hold the logic and throw domain exceptions, which a single handler maps to 400/404/409 problem details.
- **Optimistic concurrency with an integer `version`.** Every PATCH carries the version the client loaded. If someone else saved first, the API returns 409 and the UI offers "Reload". *Alternative:* last write wins, which silently loses edits.
- **Sprint rules are enforced twice.** `SprintService` checks them and answers 409 with the reason; a unique filtered index (`one Active sprint per project`) makes the database refuse a second running sprint even if two requests arrive together.
- **Completing a sprint is one server operation.** The sprint closes and every unfinished ticket moves, with its history entry and version bump, in a single transaction. *Alternative:* the client moving tickets one by one, which could leave a half-completed sprint.
- **History is recorded where the change is made.** Each changed field gets an event with the old and new value, actor and time, including sprint moves done in bulk.
- **Server-side filtering, sorting and paging,** so lists scale beyond what a browser should download. The default sort is urgency: overdue, then due soon, then on track, then answered but still active, and Resolved/Closed last; within each, High priority first, then the earliest response target.
- **State lives in the URL.** The project and page are the path; filters, search, sort and page are query parameters. A view can be bookmarked or shared and Back restores it. Stale responses are aborted or ignored, so an old search can't overwrite a newer one.
- **A ticket opens in a side panel.** Clicking a ticket on the board, the backlog or the list slides its details in from the right, over the page, so the board keeps its place and filters. The open ticket is in the URL (`?ticket=12`), so the link can be shared and Back closes the panel. "Open full page" shows the same component on `/tickets/12`.
- **One shared ticket cache (Pinia).** The board, the backlog, the list and the ticket page read the same ticket object; the board and sprint stores hold only ids. A change anywhere shows everywhere at once, and every move goes through the same `updateTicket`, which is optimistic, versioned and rolls back with an explanation.
- **Drag and drop with Pragmatic drag and drop,** the library Jira's board uses. It ships behaviour only, no styles or components, so all styling is still Tailwind. It never moves DOM nodes: a drop reports "ticket X on list Y at position N" and the stores do the rest, which is why rollback is simple. One composable, `useTicketDrag`, is the only file that imports it. *Alternatives:* SortableJS (reorders the DOM behind Vue's back), hand-written pointer events (many edge cases).
- **The same validation rules on both sides.** The API is authoritative; `validation.ts` mirrors the limits and messages for instant feedback, and server field errors are shown on the matching inputs.

### Visual design: "Ticket stock"

The first version looked like any generated dashboard: a dark sidebar, four identical KPI cards, the same rounded white card around every section. The colours were kept; everything else was rebuilt around one idea taken from the subject: **a ticket looks like a ticket, and it is the only paper on the desk.**

- **The ticket is an object.** A stub with the project key and number, a perforation, a notch top and bottom, and an edge in the priority colour. The same object is a board card, the leading cell of a list or backlog row (the stub alone), and the header of the ticket page.
- **Only tickets are raised.** Tickets, and things that float (dialogs, menus, toasts, a dragged card), are the only white surfaces with a shadow. Sections sit flat on the canvas, separated by spacing and rules. Elevation therefore means something: if it is raised, you can pick it up.
- **Type.** Bricolage Grotesque for headings, figures and ticket keys; Atkinson Hyperlegible Next for text, chosen because similar characters (`0/O`, `1/l/I`, `8/B`) can't be confused in keys, emails and order numbers. Both are self-hosted: the app makes no font requests to other sites and looks the same offline.
- **A top bar instead of a sidebar,** so four board columns get the full width. The four KPI cards became one strip of figures, and the team workload card became a row of assignee quick filters above the tickets.
- **Motion only answers an action:** picking up and dropping a ticket, and dialogs, menus and toasts opening. Nothing animates on page load, and reduced-motion settings are respected.

### Accessibility

- Every action works from the keyboard, including moving tickets (WCAG 2.5.7: every drag has a non-drag alternative). Focus rings are visible and there is a skip link.
- Menus that save (status, the ticket's fields, Move to) don't save on every arrow key: a keyboard choice is saved with Enter or when focus leaves, and Escape puts the old value back. Focus stays on the control after saving.
- Leaving a ticket with unsaved edits asks first: closing the panel (Escape, the backdrop or Close), a link inside the ticket, Back or Forward, or leaving the ticket page. Unsent comments are kept per ticket while the app is open.
- Dialogs trap focus and return it when they close. Toasts and move announcements use aria-live regions.
- Status and priority never rely on colour alone (shapes, labels, bars and screen-reader text).
- Every page works at 375 px wide without sideways scrolling: the Tickets list turns into stacked rows, and board columns scroll one at a time.

## Extras beyond the brief, and why

| Extra | Why |
|---|---|
| Projects | A support team handles different streams of work (billing, technical, accounts); one pile hides who is overloaded where |
| Sprints and backlog | Lets a manager commit to a batch of work for a period and see what was left over |
| Drag-and-drop board with keyboard and menu alternatives | The fastest way to push work through its stages, without excluding anyone who can't drag |
| Undo for moves and deletes | Dragging makes mistakes easy; taking one back should be one click |
| Attention strip, status bar, quick filters, saved views | The brief's goal is monitoring; these turn the list into "what needs me now" |
| Response targets with Overdue / Due soon / Met badges | Response time is how support teams are usually measured, so the queue can be sorted by urgency |
| Conflict detection (409) | Two managers editing the same ticket shouldn't silently overwrite each other |
| "Other tickets from this customer" on the ticket page, linking to all of them on the Tickets page | Repeat issues from the same customer are a common triage signal |
| Shareable URLs for every view | Managers can send each other a link to "Billing board, High priority" |
| A visual identity built from the ticket | A tool people open every morning should be recognisable and pleasant, not a template |
| Swagger UI, problem details, seed data | Makes the API easy to explore and the app easy to evaluate |

## What I'd improve with more time

- **Authentication and roles:** real users, project membership and per-user "assigned to me" views.
- **Saved ranking:** a rank column and a reorder endpoint, so the order of cards and backlog rows is kept. The stores already pass the drop position.
- **Per-project ticket numbers** (`BILL-1`, `BILL-2`) with a counter per project.
- **EF Core migrations** instead of `EnsureCreated`. This change is the proof: adding projects and sprints meant deleting the local database.
- **File storage outside the database:** attachments are stored as rows in SQLite, which keeps a ticket and its files together and needs no setup. A real deployment would put the bytes in object storage, scan uploads for malware and serve them from a separate origin.
- **Sprint reports:** velocity across sprints, and a burndown that records scope changes. Today's burndown counts the tickets and estimates the sprint has now, so a ticket added or re-estimated mid-sprint changes the earlier days too.
- **One board endpoint** returning all four columns, instead of four list requests.
- **Server-side soft delete with restore,** so Undo also works across tabs and after the browser closes.
- **Real-time updates (SignalR):** push changes to other open boards instead of detecting conflicts only on save.
- **Editing and archiving projects,** and moving a ticket to another project.
- **Business-hours response targets,** aware of weekends and holidays.
- **End-to-end tests** (Playwright) in CI, including a real mouse drag, plus a Dockerfile / compose setup and a GitHub Actions pipeline.

## How it was built

The work was planned with [OpenSpec](openspec/) in two changes, each with a proposal, capability specs with scenarios, a design document and a task list, then implemented and committed group by group:

1. [`build-support-dashboard`](openspec/changes/archive/2026-12-05-build-support-dashboard/): the ticket API, list, detail page and dashboard figures. Its six capabilities are now the main specs in [`openspec/specs/`](openspec/specs/).
2. [`redesign-board-and-ticket-stock`](openspec/changes/redesign-board-and-ticket-stock/): projects, sprints, the drag-and-drop board and the new visual design.

The specs double as the acceptance checklist.
