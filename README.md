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

| Idea | How it works | Benefits |
|---|---|---|
| Projects, sprints and a backlog | Tickets are split by stream of work and committed to a sprint with a goal and dates. Completing a sprint moves the unfinished tickets in one transaction. | A manager can promise a batch of work for two weeks and see exactly what was left over. |
| Sprint burndown chart | The board plots points (or tickets) left at the end of each day against an even pace to zero, with a one-line reading such as "10 points behind the even pace". It redraws when a ticket is moved or estimated. | A slipping sprint is visible days before the deadline, while there is still time to move people or cut scope. |
| First response targets and urgency sorting | Each ticket gets a target from its priority. Lists and columns load overdue first, then due soon. | The queue opens on the tickets about to miss their target, so nobody has to scan for them. |
| Attention figures and saved views | Four live counts (unreviewed, past target, high priority, unassigned) sit above the list. Selecting a count shows exactly those tickets. | One click from "2 unassigned" to the two tickets. |
| Board with three ways to move a card | Drag, a Move to menu, or Shift+Left and Shift+Right, each with Undo. | The fastest way to push work forward, usable without a mouse. |
| Ticket panel over the current page | A ticket slides in from the right and its id goes into the URL. | The board keeps its scroll position and filters, and the link opens the same view for a colleague. |
| Customer history on every ticket | The ticket lists the customer's other tickets, and the Tickets page filters by customer. | A repeat problem from one account is noticed while reading the ticket. |
| Conflict detection | Every save carries the ticket's version, and a stale one is refused with an offer to reload. | Two managers cannot silently overwrite each other. |
| Type, labels, attachments and full history | Every field change, file and comment is recorded with who did it and when. | Any ticket can be audited, and the same history can feed the reports below. |

### Worth adding next

The ticket history already stores every status change with its time and actor, so most of the charts below can be computed from data the app has today.

#### AI agents

| Idea | How it works | Benefits |
|---|---|---|
| Email intake agent | An agent watches the support mailbox through Microsoft Graph or the Gmail API. For each message it creates the ticket, writes a short title, finds or creates the customer, picks the project, type, labels and priority, copies the attachments, and assigns it by current workload. A reply to an old thread is added to the existing ticket as a comment, and a message that repeats an open ticket is linked to it. Each choice shows a confidence level, low confidence lands in a "Needs review" view, and every agent action is in the history with Undo. | Tickets are sorted and assigned seconds after the email arrives, including overnight. The manager's triage time goes to the few tickets the agent was unsure about. |
| Reply drafts from solved tickets | When a ticket is opened, the agent searches resolved tickets and help articles for the same problem and drafts a reply that cites them. A person edits and sends it. | Faster first responses and consistent answers. A new hire can answer with the team's accumulated knowledge on day one. |
| Thread summary and handover | One button condenses a long ticket into what the customer wants, what was tried and what happens next. | A ticket can change hands at shift end without the next person rereading thirty comments. |
| Ask the desk | A manager types "billing tickets that missed their target last week" and the app turns it into the existing filter URL. | Nobody has to learn the filter bar, and the answer is a link that can be shared. |
| Help articles from repeated fixes | When the same resolution closes several tickets, the agent drafts a help article for review. | Customers solve the common problems themselves, so ticket volume grows slower than the customer base. |

#### Efficiency graphs

| Idea | How it works | Benefits |
|---|---|---|
| Cumulative flow diagram | Stacked bands show how many tickets sat in each status on each day. | A band that keeps widening points at the bottleneck, for example tickets piling up in "In progress" because reviews are slow. |
| Cycle time chart | Each resolved ticket is a dot: days from first response to resolved, with 50th and 85th percentile lines per type. | The manager can quote a delivery time backed by data, such as "85% of bugs are fixed within N days". |
| Target compliance trend | Percentage of first responses met per week, split by priority, project and assignee. | Shows whether service is improving, and gives hard numbers for customer reviews and contract renewals. |
| Created against resolved | Two lines per day and the gap between them as backlog growth. | A plain case for hiring or for cutting scope, made before the backlog becomes a crisis. |
| Velocity and sprint forecast | Points finished per sprint, with a warning during planning when the plan exceeds the recent average. | Sprints stop being overcommitted, so the dates given to customers hold. |
| Workload heatmap | Assignees by day, colored by open tickets and by targets falling due. | Uneven load is rebalanced before someone burns out or a target is missed. |

#### Automation and incidents

| Idea | How it works | Benefits |
|---|---|---|
| Rules without code | A manager builds rules from menus: "when a High ticket is unassigned for 15 minutes, assign it to the person with the fewest open tickets and notify me". | Routine decisions run by themselves at any hour, and the team can change a rule without a developer. |
| Breach prediction | The app compares each ticket's remaining time with the assignee's queue and warns before the target is at risk. | Targets are saved while there is still time to act, which protects contracts that carry penalties. |
| Incident grouping with a status page | Forty tickets about one outage attach to a parent incident. One reply or status change reaches every customer, and a public status page updates from the incident. | One answer in place of forty, fewer new tickets during the outage, and an exact list of affected customers afterward. |
| Skill based routing | Team members list what they handle (payments, integrations, a language), and new tickets go to the right person. | Fewer handovers, so tickets close sooner. |
| Slack and Teams integration | Create a ticket from a chat message, get target warnings in a channel, and reassign from the notification. | The desk reaches people where they already work. |
| Webhooks and API keys | Outgoing events for ticket changes and scoped keys for the existing REST API. | Customers and internal tools can integrate, which makes the product harder to replace. |

#### Customers and revenue

| Idea | How it works | Benefits |
|---|---|---|
| Customer health score | Each account gets a score from ticket volume, missed targets, reopened tickets and comment sentiment. A falling score alerts the account manager. | Churn risk is seen weeks before the renewal call. |
| Targets by support plan | Enterprise customers are promised 1 hour and free customers 3 days, counted in business hours with holidays. | The fastest responses go to the contracts that pay for them, and the difference between plans becomes something sales can sell. |
| Feature request ledger | Request tickets link to a feature, and each feature shows how many customers asked and their combined contract value. | The product team ranks the roadmap by revenue at stake. |
| Satisfaction survey on resolve | A one-question survey goes out when a ticket is resolved, and the score is stored on the ticket and on the assignee's report. | Quality is measured next to speed, so fast and careless answers show up. |
| Customer portal | Customers sign in to see their tickets, add information and read suggested articles. | Fewer "any update?" emails. |

#### Team experience

| Idea | How it works | Benefits |
|---|---|---|
| Live boards with presence | SignalR pushes every change to open boards and shows who is viewing or editing a ticket. | Two people stop working the same ticket, and save conflicts mostly disappear. |
| Command palette | Ctrl+K opens a search box for any action: jump to a ticket, assign, change status, start a sprint. | Experienced users work without leaving the keyboard, as in Linear. |
| Saved card order | A rank column keeps the order of cards and backlog rows. | The order of a column becomes the team's agreed priority. |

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
