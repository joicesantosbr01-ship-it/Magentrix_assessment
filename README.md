# Customer Support Dashboard

A support desk for a support manager. Tickets belong to projects, are planned into sprints, move across a drag-and-drop board, and are triaged from a list sorted by urgency. I built it for the Magentrix take-home assignment with an ASP.NET Core API and a Vue 3 single-page app.

## Screenshots

| Board with sprint burndown | Ticket panel over the board |
|---|---|
| ![Board](docs/screenshots/board.png) | ![Ticket panel](docs/screenshots/ticket-panel.png) |

| Backlog and sprints | Tickets page |
|---|---|
| ![Backlog](docs/screenshots/backlog.png) | ![Tickets](docs/screenshots/tickets.png) |

## What it does

- A manager can create, edit and delete tickets, comment on them, and attach up to 10 files of 5 MB each. Every change is recorded in the ticket's history, and a delete can be undone for 5 seconds.
- Each ticket has a status, type, priority, assignee, labels and a story point estimate. It opens in a panel that slides over the current page, so the board keeps its place.
- Tickets are grouped into projects (Billing, Technical and Accounts in the seed data) and keyed like `BILL-24`.
- The Backlog page is where sprints are created, filled, started and completed. Completing a sprint asks where the unfinished tickets go.
- The Board shows the running sprint with one column per status and a burndown chart. A card moves by drag, by its Move to menu, or with Shift+Left and Shift+Right.
- The Tickets page counts what needs attention (unreviewed, past response target, high priority, unassigned) and filters by status, priority, type, label, customer, sprint, assignee and text. Filters live in the URL, so a view can be bookmarked or sent to a colleague.
- First response targets depend on priority: 4 hours for High, 24 for Medium, 72 for Low. Cards and rows show whether the target is on track, due soon, missed or met.

## Architecture

```mermaid
flowchart LR
  subgraph SPA["Vue 3 SPA (Vite, port 5173)"]
    V[Views and components] --> S[Pinia stores]
    S --> A[Typed API client]
  end
  subgraph API["ASP.NET Core Web API (port 5080)"]
    C[Controllers] --> SV[Services]
    SV --> EF[EF Core DbContext]
  end
  A -- "JSON over /api" --> C
  EF --> DB[(SQLite file)]
```

The API is layered. Controllers handle routing and status codes. Services hold the rules and throw domain exceptions, which one handler turns into RFC 7807 problem details (400, 404 or 409). EF Core runs filtering, sorting and paging as SQL, so the browser never downloads a whole project.

Every ticket carries an integer `version`. A PATCH must send the version the client loaded, and the API answers 409 if someone else saved first. Completing a sprint closes it and moves its unfinished tickets in a single transaction, and a unique filtered index stops a project from having two running sprints.

On the frontend, one Pinia store caches tickets by id. The board, backlog, list and ticket panel all read the same object, so a change made in one place shows in the others without a reload. The drag library is imported by a single composable, `useTicketDrag`, and reports drops to the stores without touching the DOM.

```
backend/          Controllers, Services, Contracts, Domain, Data (DbContext and seed), Errors
backend.Tests/    API tests against an in-memory SQLite database
frontend/src/     api, stores, composables, components, views, utils
openspec/         specs, plus the proposal, design and task list of each change
docs/             screenshots and the reference notes
```

The full API, the assumptions and the design decisions with their alternatives are in [docs/reference.md](docs/reference.md).

## How it runs

You need the .NET 10 SDK and Node.js 20 or newer.

```bash
# Terminal 1: API on http://localhost:5080 (Swagger UI at /swagger)
cd backend
dotnet run

# Terminal 2: app on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm install
npm run dev
```

On first start the API creates `backend/supportdesk.db` and seeds three projects with their sprints and about 80 tickets. Seed dates are relative to the current time, so "overdue" and "4 days left" are always current. To reset the data, stop the API, delete `backend/supportdesk.db*` and start it again. Do the same after pulling a change to the schema, because the project has no migrations yet.

Billing and Technical start with a running sprint. Accounts has only a planned one, so the whole cycle can be tried there: fill the sprint in the Backlog, start it, work the Board, then complete it.

A dragged card shows how a change travels through the layers:

1. The board store moves the card to the new column at once.
2. The tickets store sends `PATCH /api/tickets/{id}` with the new status and the ticket's version.
3. `TicketService` checks the version, saves the status, writes a history event and records the first response if the ticket left Open.
4. On success the stores take the server's copy of the ticket and a toast offers Undo.
5. On a 409 or a network failure the card returns to its old column and a message says why.

```bash
dotnet test                 # from the repo root: 239 API tests
cd frontend
npm test                    # 329 unit and component tests
npm run build               # type-checks with vue-tsc, then builds
```

## Technology stack

| Layer | Technology |
|---|---|
| API | ASP.NET Core Web API on .NET 10, C# |
| Data | EF Core 10 with SQLite |
| API docs | Microsoft.AspNetCore.OpenApi, Swagger UI (Swashbuckle) |
| Frontend | Vue 3.5 (`<script setup>`), TypeScript 5, Vite 5 |
| State and routing | Pinia 2, Vue Router 4 |
| Styling | Tailwind CSS v4, self-hosted Bricolage Grotesque and Atkinson Hyperlegible Next fonts |
| Drag and drop | Atlassian Pragmatic drag and drop |
| Backend tests | xUnit, WebApplicationFactory, FakeTimeProvider |
| Frontend tests | Vitest 3, Vue Test Utils, jsdom |
| Planning | OpenSpec |

## Ideas beyond the brief

### Already built

| Idea | What the manager gets |
|---|---|
| Projects, sprints and a backlog | Work is split by stream and committed in batches, and leftovers are visible when a sprint ends |
| Board with keyboard and menu alternatives to dragging | The fastest way to move work, usable without a mouse |
| First response targets and urgency sorting | The queue opens on the tickets closest to missing their target |
| Story points and a burndown chart | A daily answer to "will this sprint finish on time?" |
| Attention figures and saved views | One click from "2 unassigned" to those two tickets |
| Other tickets from the same customer | Repeat problems from one account are visible while reading a ticket |
| Conflict detection and Undo for moves and deletes | Two managers cannot overwrite each other, and a wrong drag costs one click |
| Type, labels and attachments | Tickets can be sorted by kind and carry the evidence a customer sent |

### Worth adding next

| Idea | Scenario | Payoff |
|---|---|---|
| Email intake with suggested triage | A customer writes to support@. The message becomes a ticket with a proposed type, labels, priority and assignee, learned from past tickets, and the manager confirms or corrects it. | Less manual sorting at the start of every shift |
| Incident grouping | Forty customers report the same outage. One parent incident holds the tickets, and a single reply or status change reaches all of them. | One answer in place of forty, and a count of who was affected |
| Customer health view | An account opens its fifth ticket this month and two missed their target. Its row turns red and the account manager is notified. | Churn risk is seen before the renewal call |
| Response targets by support plan | Enterprise customers are promised 1 hour and free customers 3 days, counted in business hours. | The team spends its fastest responses on the contracts that pay for them, and the plan difference becomes something sales can sell |
| Breach warnings | A ticket is 30 minutes from missing its target and nobody is assigned. The app assigns it to the person with the lightest load or alerts the manager. | Fewer missed targets without anyone watching the queue |
| Sprint forecast from velocity | Planning a sprint, the manager sees that the team finished 26 points on average and the plan holds 41. | Realistic commitments. It needs sprint history that records scope changes, which the current burndown does not. |
| Live boards | Two managers have the same board open, and a card moved by one moves for the other. SignalR would carry the change. | Conflicts stop happening, where today they are only caught on save |

## Assumptions and limits

- There is no sign-in. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface that real authentication can replace. Tickets are assigned to a fixed team of three.
- A ticket stays in the project it was created in, and a project has at most one running sprint. Done means Resolved or Closed.
- Status changes are free, with no enforced workflow, because managers sometimes reopen tickets.
- Card and row order is not saved. Lists load most urgent first.
- Attachments are stored in SQLite. A production version would use object storage and scan uploads.
- The schema is created with `EnsureCreated`, so a schema change means deleting the local database.

The complete list is in [docs/reference.md](docs/reference.md#assumptions).

## How it was planned

I planned the work with [OpenSpec](openspec/) in two changes, each with a proposal, specs with scenarios, a design document and a task list. [`build-support-dashboard`](openspec/changes/archive/2026-12-05-build-support-dashboard/) covers the ticket API, the list and the ticket page. [`redesign-board-and-ticket-stock`](openspec/changes/redesign-board-and-ticket-stock/) adds projects, sprints, the board and the visual design. The specs in [`openspec/specs/`](openspec/specs/) are also the acceptance checklist.
