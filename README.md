# Customer Support Dashboard

A support desk for one person: the support manager who opens it every morning and asks "what needs me now?" It answers with an urgency-sorted queue, a drag-and-drop board, a page for every customer, and tickets that look like tickets. I built it for the Magentrix take-home assignment with an ASP.NET Core API and a Vue 3 single-page app.

| Measured fact | Value |
|---|---|
| Seed data | 3 projects, 80 tickets, 16 customers (dates are relative to the start time) |
| Tests | 229 API tests and 469 frontend tests, plus lint, Prettier and a type-checked build |
| Size | About 3,200 lines of C# and 9,300 lines of Vue, TypeScript and CSS. The tests add 2,600 and 6,400 lines. |
| First response targets | High 4 hours, Medium 24 hours, Low 72 hours |
| Moving a card | 3 ways: drag, a Move to menu, or Shift+Left and Shift+Right. Each has Undo. |
| Pages | Projects, Board, Tickets, Customers, and a ticket panel that opens over any of them |

## The brief, point by point

| The brief asks for | Where the app does it |
|---|---|
| Ticket fields: id, title, description, status, priority, customer, created and updated dates | All present. Extras: type (Question, Bug, Request, Incident), labels, assignee, up to 10 attachments, and a version number for safe saving. |
| List with sorting by created date, priority and status | The Tickets page. It also sorts by last updated, and by urgency, which is the default. |
| Filtering by status, priority and text search | The Tickets page. Search covers the ticket key, title, description, customer name and customer email. It also filters by type, label, customer and assignee. |
| Status and priority clear at a glance | A coloured edge for priority and a badge for status. Shapes, labels and screen-reader text back up the colour. |
| View, edit and delete | The ticket panel and the ticket page. Delete asks first, then allows Undo for 5 seconds. |
| Details with history and comments | The ticket timeline merges every field change and comment. Comments carry an author and a time. |
| Updates show at once | One shared copy of each ticket. A change is drawn immediately and rolled back with a message if the server refuses it. |
| REST API for list, filter, sort, details, create, update, delete and comments | `backend/Controllers`. The full list is in [docs/reference.md](docs/reference.md#api). |
| Separation of concerns, sensible errors | Controllers map HTTP to services. Services hold the rules. Errors are `application/problem+json` with 400, 404, 409 or 413. |
| Vue SPA, components, state, Tailwind, responsive, loading and empty states | Vue 3, Pinia, Tailwind v4 only, 73 components, skeleton rows while loading, empty states with a next step, and every page works at 375 px wide. |
| Validation | The form and the server apply the same rules. The server decides, and its message shows next to the field. |

## Screenshots

| Projects | Board of all projects, with project corners |
|---|---|
| ![Projects](docs/screenshots/projects.png) | ![Board](docs/screenshots/board.png) |

The Tickets tab lists one project's tickets as rows, most urgent first. It has the four attention counts on top, then the filters and a status filter. Each row's key chip wears the project corner, and a red row is past its response target:

![Tickets tab](docs/screenshots/tickets.png)

Opening a ticket slides in a panel over the board, with its history, its customer and its response target:

![Ticket panel over the board](docs/screenshots/ticket-panel.png)

The Customers page shows every customer across all projects, as a list, as cards (below), as compact text or as a bar chart:

![Customers](docs/screenshots/customers.png)

![Customers as cards](docs/screenshots/customers-cards.png)

Selecting a customer opens the board of all projects with that customer's tickets outlined in purple:

![Board with one customer highlighted](docs/screenshots/board-customer.png)

## A morning with the dashboard

1. **Open the app.** It goes to the board of the project you used last. The switcher in the top bar lists each project and, first, **All projects**.
2. **See what needs attention.** Four counts sit above the Tickets list: unreviewed, past response target, high priority, and unassigned. Selecting a count shows exactly those tickets, most urgent first.
3. **Triage.** Filters, search, sort and page live in the URL, so a view can be bookmarked or sent to a colleague. Status buttons show their counts, overdue rows are tinted, and `N` and `/` start a new ticket and jump to search. Open a ticket and use Previous and Next to walk the queue.
4. **Work the board.** One column per status. Move cards three ways, filter by priority, type, label, assignee and text, and collapse the Closed column. A small triangle in each card's top-left corner shows its project, in that project's colour, with the project key written along it. The key chips in the Tickets list wear the same triangle, smaller.
5. **Check one account.** On the Customers page, selecting a customer opens the all-projects board with that customer's tickets in a thick purple outline. The first one scrolls to the middle of the view. The outline pulses from slightly larger to normal size, a button stops it, and reduced-motion settings never start it. Other cards stay as they are. A Details link opens the customer's tickets and a timeline of their last 50 events.
6. **Read a ticket.** It slides in over the current page, so the board keeps its place. It shows the first response target, the customer's other tickets, attachments, the history and the comments. Copy link gives an address that opens the same view.

## Decisions I would defend

| Decision | Why | What it costs |
|---|---|---|
| Tickets belong to a project, with an **All projects** view. | A board with billing and technical tickets in the same four columns is unreadable. A key like `TECH-43` names the team and the ticket. | A manager who runs two teams needs the switcher. All projects removes that cost, and a new ticket made there asks which project it belongs to. |
| A customer on the board is **highlighted, not filtered**. | A manager asking "how is this account doing?" needs to see their tickets inside the whole queue, not alone. | The board still shows every card, so the highlight has to be strong: thick border, centred, pulsing, with a button to stop it. |
| First response targets come from priority. | One rule everyone can remember, and every ticket gets a state: on track, due soon, missed or met. | Targets count wall-clock hours. There are no business hours and no plans per customer yet. |
| **No sprints.** | See below. | A team that does plan work in batches would miss them. |
| Any status can change to any other. | Managers reopen tickets. | The app does not enforce a workflow. |
| Saves carry a version number. | Two managers can edit the same ticket. Last write wins would lose work silently. | A refused save needs a reload. |
| The ticket is the only paper on the desk. | Tickets, and things that float, are the only raised surfaces, so "raised" means "you can pick it up". The look is described in [docs/reference.md](docs/reference.md#visual-design-ticket-stock). | It is a custom look, not a component kit. |

### Why there are no sprints

An earlier version had sprints, story points, a Backlog page and a burndown chart. I removed all four. Sprints suit development teams that commit to two weeks of work. Support tickets arrive at any time and are handled by priority and response target. The brief asks for none of them, and a manager is better served by fewer screens that all answer "what needs me now?". The same cleanup removed the ticket tabs and the status bar on the Tickets page, which repeated controls that were one row away.

## Architecture

### The big picture

The app has three parts. The browser app is what the manager sees and touches. The server checks every change against the rules. The database is the filing cabinet where the tickets are kept.

```mermaid
flowchart LR
  M(["Support manager"])

  subgraph B["Browser app: what the manager sees"]
    direction TB
    V["Pages<br/>Projects, Board, Tickets, Customers, ticket panel"]
    S["Shared memory<br/>one copy of every loaded ticket"]
    A["Messenger<br/>sends requests, receives answers"]
    V --> S --> A
  end

  subgraph P["Server: the rule keeper"]
    direction TB
    C["Front desk<br/>receives each request"]
    R["Rules<br/>tickets, response targets, history"]
    D["Record keeper<br/>reads and writes the data"]
    C --> R --> D
  end

  DB[("Database<br/>one file on disk")]

  M -->|"clicks, drags, types"| V
  A <-->|"requests and answers over HTTP"| C
  D <--> DB

  classDef person fill:#1e1035,stroke:#1e1035,color:#ffffff
  classDef browser fill:#ede9fe,stroke:#6d28d9,color:#1e1035
  classDef server fill:#dcfce7,stroke:#15803d,color:#052e16
  classDef data fill:#fef3c7,stroke:#b45309,color:#451a03
  class M person
  class V,S,A browser
  class C,R,D server
  class DB data
```

| Part | In plain words | In the code |
|---|---|---|
| Pages | The screens: the project list, the board, the ticket list, the customer list and the ticket panel. | Vue 3 views and components in `frontend/src/views` and `components` |
| Shared memory | Every screen reads the same copy of a ticket, so a change made on the board shows in the list and the panel at once. | Pinia stores in `frontend/src/stores` |
| Messenger | Carries each change to the server and brings back the answer or the error. | Typed fetch client in `frontend/src/api` |
| Front desk | Receives a request, hands it to the right rule, and replies with a clear status. | ASP.NET Core controllers in `backend/Controllers` |
| Rules | Decides what is allowed: what a valid ticket is, when a response target is missed, what goes in the history. | Services in `backend/Services` |
| Record keeper | Turns "give me the overdue Billing tickets" into a database query. | EF Core `DbContext` in `backend/Data` |
| Database | Keeps projects, tickets, comments, files and history between restarts. | SQLite file `backend/supportdesk.db` |

### One action, start to finish

When a manager drags a card to another column, the browser moves the card before the server answers, so the board feels instant. If the server refuses the change, the card goes back.

```mermaid
sequenceDiagram
  actor M as Manager
  participant B as Browser app
  participant S as Server
  participant D as Database

  M->>B: Drags TECH-43 to Resolved
  B-->>M: Card moves at once
  B->>S: Set TECH-43 to Resolved (I last saw version 7)
  S->>D: Is version 7 still the latest?

  alt Nobody else changed the ticket
    D-->>S: Yes
    S->>D: Save status, add a history entry, set version 8
    S-->>B: Saved
    B-->>M: Message "Moved to Resolved" with Undo
  else Someone else saved first
    D-->>S: No, it is already version 8
    S-->>B: Conflict
    B-->>M: Card goes back and a message explains why
  end
```

### What keeps the data safe

| What could go wrong | How the app prevents it |
|---|---|
| Two managers edit the same ticket at the same moment. | Every ticket has a version number. The server refuses the second save and asks that manager to reload. If the other change reaches an open edit form first, the form shows their text and asks which to keep. |
| Someone types invalid data. | The form and the server apply the same rules. The server has the final say, and its error appears next to the field. |
| The connection drops during a change. | For an edit, a delete, a comment or a file, the app asks the server what it stored. If the server is still out of reach, it says the change is not confirmed. |
| Another website tries to write to the app. | The API refuses changes from other sites and requests for unknown host names. |
| A project grows to thousands of tickets. | The server filters, sorts and pages the list, so the browser downloads only the page it shows. The board loads 50 cards per column at a time. |
| An uploaded file runs in the browser. | The server picks the content type from a list of 14 file extensions, never from the upload. HTML, SVG and script files are not on the list. |

### Where things live

```
backend/          Controllers, Services, Contracts, Domain, Data (DbContext and seed), Errors, Infrastructure
backend.Tests/    API tests against an in-memory SQLite database
frontend/src/     api, stores, composables, components, views, utils
docs/             screenshots and the reference notes
```

The full API, the assumptions and the design decisions with their alternatives are in [docs/reference.md](docs/reference.md).

## Engineering quality

The tests are almost as large as the code they check. Each rule below has a guard.

| Rule | How it is kept | Guarded by |
|---|---|---|
| Time-dependent rules are testable. | `ResponseTargets` is a set of pure functions, and the API takes a `TimeProvider`. | `backend.Tests/ResponseTargetsTests.cs` for the rules, and `FakeTimeProvider` in the API tests |
| The list scales. | Filtering, sorting and paging run as database queries. Stale responses are aborted or ignored in the browser. | `backend.Tests/TicketListingTests.cs` and the store tests |
| Errors are predictable. | One handler turns domain exceptions into problem details. A stale save carries the code `stale_version`, so clients never read the wording. | `backend.Tests/TicketManagementTests.cs` and `frontend/src/api/__tests__/client.test.ts` |
| Every drag has a keyboard route. | Move to menu and Shift+arrows (WCAG 2.5.7). Single-key shortcuts can be turned off (2.1.4). The pulse on the highlight can be stopped (2.2.2). | Component and stylesheet tests |
| Motion answers an action. | Nothing animates on page load. Reduced-motion settings stop the animations. | `frontend/src/__tests__/highlightStyle.test.ts` |
| Code stays clean. | `TreatWarningsAsErrors` on the API, a type-checked build, ESLint and Prettier. | The commands under How it runs |

## How it runs

You need the .NET 10 SDK and Node.js 20 or newer. On Node versions that know the `--no-webstorage` flag (25 and newer), the test setup passes it to the test workers, so Node's own Web Storage does not clash with the one jsdom provides.

```bash
# Terminal 1: API on http://localhost:5080 (Swagger UI at /swagger)
cd backend
dotnet run

# Terminal 2: app on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm install
npm run dev
```

On first start the API creates `backend/supportdesk.db` and seeds three projects with 80 tickets and 16 customers. Seed dates are relative to the current time, so "overdue" and "due soon" stay true whenever you run it. To reset the data, stop the API, delete `backend/supportdesk.db*` and start it again. You have to do the same after pulling a schema change, because the project has no migrations yet.

```bash
dotnet test                 # from the repo root: 229 API tests
cd frontend
npm test                    # 469 unit and component tests
npm run lint                # ESLint
npm run format:check        # Prettier
npm run build               # type-checks with vue-tsc, then builds
```

## Technology stack

| Layer | Technology |
|---|---|
| API | ASP.NET Core Web API on .NET 10, C# |
| Data | EF Core 10 with SQLite |
| API docs | Microsoft.AspNetCore.OpenApi, Swagger UI (Swashbuckle) |
| Frontend | Vue 3.5 (`<script setup>`), TypeScript 5.6, Vite 5.4 |
| State and routing | Pinia 2, Vue Router 4 |
| Styling | Tailwind CSS v4, self-hosted Bricolage Grotesque and Atkinson Hyperlegible Next fonts |
| Drag and drop | Atlassian Pragmatic drag and drop |
| Backend tests | xUnit, WebApplicationFactory, FakeTimeProvider |
| Frontend tests | Vitest 3, Vue Test Utils, jsdom |
| Code quality | ESLint 9 with typescript-eslint and eslint-plugin-vue, Prettier 3 |

## Ideas beyond the brief

### Built, and the problem each one solves

| Idea | The problem I noticed | Where to see it |
|---|---|---|
| First response targets and urgency sorting | A queue sorted by date hides the ticket that is about to miss its target. | Default sort of the Tickets page and board columns; badges on cards and rows |
| Attention counts | "Is anything on fire?" should take one glance and one click. | Above the Tickets list |
| Projects and the All projects view | Teams need their own board, and a manager needs the whole picture. | Switcher in the top bar |
| Project corner | On the all-projects board, the project is only a small key on the stub. | Top-left corner of every card, and of every key chip in lists |
| Customers page and the board highlight | A support manager thinks in accounts, but tickets are listed by ticket. | Customers page, then the board |
| Customer history on every ticket | A repeat problem is easy to miss while reading one ticket. | Ticket panel and the customer filter |
| Ticket panel over the current page | Opening a ticket should not lose the board's scroll position and filters. | Click any ticket |
| Three ways to move a card, with Undo | A drag is fast but not for everyone, and a slip should be cheap to fix. | Board |
| Conflict detection | Two managers can overwrite each other without knowing. | Versioned saves, shown as a reload prompt |
| Full history, attachments, labels and types | A ticket needs an audit trail and a way to find similar work. | Ticket timeline |
| Keyboard shortcuts with an off switch | Experienced users want speed, and shortcuts must not get in the way of typing. | `N`, `/`, and the switch in the top bar |

### Proposed next

The ticket history already stores every change with its time and who made it, and filters already live in the URL. That makes the first group cheap.

#### Cheap, built on data the app already has

| Idea | Builds on | Benefit |
|---|---|---|
| Saved views | Filters are a URL, so a view is a stored string with a name. | The manager's morning view is one click, and a team can share its views. |
| Shift handover digest | The history, the attention counts and each ticket's response state. | At shift end, one page lists what is overdue, what changed and who owns what, so the next person starts without rereading tickets. |
| Spotlight for assignees and labels | The board already marks a customer's tickets without filtering. | "Where is Dana's work in the queue?" gets the same one-glance answer. |
| Pause the clock | The response due time is stored on each ticket. | A "waiting on customer" pause stops tickets from being counted as missed while the ball is in the customer's court. |
| Duplicate warning | The list query already has customer and title. | A new ticket from the same customer with a similar title inside a day shows a link to the open one. |
| Merge customers | A customer is an email address today, so one person with two addresses appears twice. | One account, one history, honest target figures. |

#### Larger, still grounded

| Idea | Builds on | Benefit |
|---|---|---|
| Board rewind | Every status change is stored with its time. | A slider shows the board as it was at 9:00 yesterday, which settles "when did this slip?" without guessing. |
| Efficiency charts | The same history: cumulative flow, cycle time per type, target compliance per week, created against resolved, workload by assignee. | A widening band points at the bottleneck, and the manager can quote a delivery time backed by data. |
| Move a ticket to another project | Ticket keys are the project key and the ticket number. | A misfiled ticket reaches the right team, and links with the old key still open it. |
| Command palette | Every action already has a route and a store method. | `Ctrl+K` jumps to a ticket, assigns or changes status without leaving the keyboard. |
| Live boards with presence | Versioned saves already detect conflicts. | SignalR shows who is viewing a ticket, so conflicts mostly disappear. |
| Targets by support plan | Targets come from one pure function. | Enterprise customers can be promised 1 hour, in business hours with holidays. |
| Satisfaction survey on resolve | Resolve is already a recorded event. | Quality is measured next to speed. |

#### Bigger bets

| Idea | How it works | Benefit |
|---|---|---|
| Email intake agent | An agent reads the support mailbox, creates the ticket, finds or creates the customer, picks project, type, labels and priority, and assigns by workload. A reply to an old thread becomes a comment. Each choice shows a confidence level, low confidence goes to a "Needs review" view, and every agent action is in the history with Undo. | Tickets are sorted and assigned seconds after the email arrives. The manager's time goes to the few the agent was unsure about. |
| Reply drafts and thread summaries | The agent searches resolved tickets for the same problem and drafts a reply that cites them. One button condenses a long ticket for a handover. | First responses go out faster and say the same thing each time. |
| Ask the desk | A manager types "billing tickets that missed their target last week" and the app turns it into the existing filter URL. | The answer is a link that can be shared. |
| Incident grouping with a status page | Many tickets about one outage attach to a parent incident, and one reply reaches every customer. | One answer does the work of forty, and afterwards there is an exact list of affected customers. |
| Rules without code | "When a High ticket is unassigned for 15 minutes, assign it to the person with the fewest open tickets and notify me." | Routine decisions run at any hour. |
| Customer health score | Ticket volume, missed targets, reopened tickets and comment sentiment per account. | Churn risk shows weeks before the renewal call. |
| Customer portal, webhooks and chat integrations | Customers sign in to see their tickets, and ticket events go out to Slack, Teams or an API key holder. | Fewer "any update?" emails, and a product that is harder to replace. |

## Taking it to production

| Area | Today | For production |
|---|---|---|
| Sign-in | None. `ICurrentUser` returns "Alex Morgan, Support manager". | Real authentication and roles, with the actor read from the token. |
| Data | SQLite, created by `EnsureCreated`. | PostgreSQL or SQL Server, migrations, indexes checked against the real filters, backups. |
| Files | Stored in the database. | Object storage and a malware scan. |
| Web security | CORS is open for the Vite address in Development only. | HTTPS, an explicit CORS list, rate limits, security headers. |
| Operations | A `/health` endpoint and problem details. | Structured logs, metrics, and a build pipeline that runs the tests above (there is none today). |
| Scale | Server-side paging, one instance. | Cache the attention counts, and a backplane for live boards. |

If I had one more week, I would do these in order: saved views and the handover digest (no schema change, daily value), then sign-in and roles, then migrations on PostgreSQL, then the board rewind, then the build pipeline.

## Assumptions and limits

- There is no sign-in. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface that real authentication can replace. Tickets are assigned to a fixed team of three.
- A ticket stays in the project it was created in.
- A customer is an email address, ignoring letter case. One person with two addresses appears twice.
- Any status can change to any other. I left the workflow open because managers sometimes reopen tickets.
- Card and row order is not saved. Lists load most urgent first.
- Attachments are stored in SQLite, up to 10 files of 5 MB for each ticket.
- The schema is created with `EnsureCreated`, so a schema change means deleting the local database.

The complete list is in [docs/reference.md](docs/reference.md#assumptions).
