# Customer Support Dashboard

This is a support desk for one kind of user, a support manager. Tickets belong to projects. Inside a project they are planned into sprints, worked on a drag-and-drop board, and triaged from a list that puts the most urgent first. I built it for the Magentrix take-home assignment, with an ASP.NET Core API and a Vue 3 single-page app.

## Screenshots

| Projects | Board with sprint burndown |
|---|---|
| ![Projects](docs/screenshots/projects.png) | ![Board](docs/screenshots/board.png) |

| Ticket panel over the board | Backlog and sprints |
|---|---|
| ![Ticket panel](docs/screenshots/ticket-panel.png) | ![Backlog](docs/screenshots/backlog.png) |

The Tickets page, with the attention counts and the filter bar:

![Tickets](docs/screenshots/tickets.png)

## What it does

- A manager can create, edit and delete tickets, comment on them, and attach up to 10 files of 5 MB each. The ticket's history records every change, and a delete can be undone for 5 seconds.
- Each ticket has a status, type, priority, assignee, labels and a story point estimate. It opens in a panel that slides over the current page, so the board keeps its place.
- The Projects page lists every project with its open ticket count and running sprint. The seed data has three: Billing, Technical and Accounts. A manager can add more.
- Sprints are created, filled, started and completed on the Backlog page. Completing one asks where the unfinished tickets should go.
- The Board shows the running sprint with a column per status and a burndown chart. A card moves by drag, from its Move to menu, or with Shift+Left and Shift+Right.
- The Tickets page counts what needs attention (unreviewed, past response target, high priority, unassigned) and filters by status, priority, type, label, customer, sprint, assignee and text. The filters are stored in the URL, so a view can be bookmarked or sent to a colleague.
- First response targets depend on priority: 4 hours for High, 24 for Medium, 72 for Low. Cards and rows show whether the target is on track, due soon, missed or met.

## Why tickets are split by project

Every ticket belongs to one project, and the board, backlog and ticket list show one project at a time. You pick the project on the Projects page or from the switcher in the top bar.

I did this because a board stops being readable once several teams share it. With billing and technical tickets in the same four columns, a manager can't tell what their own team has in progress. Sprints have the same problem. A sprint has a goal, dates and a backlog, and those belong to one team. Billing and Technical don't plan or finish on the same schedule, so each project has its own backlog and at most one running sprint.

It also makes tickets easier to talk about. A key like `TECH-43` names the team and the ticket in one word, and the customer filter on the Tickets page offers only that project's customers.

The cost is that nothing spans projects yet. A manager who runs two teams has to switch between them, and a customer with tickets in two projects shows up separately in each. A combined view is in the ideas list below.

## Architecture

### The big picture

The app has three parts. The browser app is what the manager sees and touches. The server checks every change against the rules. The database is the filing cabinet where the tickets are kept.

```mermaid
flowchart LR
  M(["Support manager"])

  subgraph B["Browser app: what the manager sees"]
    direction TB
    V["Pages<br/>Projects, Board, Backlog, Tickets, ticket panel"]
    S["Shared memory<br/>one copy of every loaded ticket"]
    A["Messenger<br/>sends requests, receives answers"]
    V --> S --> A
  end

  subgraph P["Server: the rule keeper"]
    direction TB
    C["Front desk<br/>receives each request"]
    R["Rules<br/>tickets, sprints, response targets, history"]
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
| Pages | The screens: the project list, the board, the backlog, the ticket list and the ticket panel. | Vue 3 views and components in `frontend/src/views` and `components` |
| Shared memory | Every screen reads the same copy of a ticket, so a change made on the board shows in the list and the panel at once. | Pinia stores in `frontend/src/stores` |
| Messenger | Carries each change to the server and brings back the answer or the error. | Typed fetch client in `frontend/src/api` |
| Front desk | Receives a request, hands it to the right rule, and replies with a clear status. | ASP.NET Core controllers in `backend/Controllers` |
| Rules | Decides what is allowed: who can start a sprint, when a response target is missed, what goes in the history. | Services in `backend/Services` |
| Record keeper | Turns "give me the overdue Billing tickets" into a database query. | EF Core `DbContext` in `backend/Data` |
| Database | Keeps projects, sprints, tickets, comments, files and history between restarts. | SQLite file `backend/supportdesk.db` |

### One action, start to finish

Here is what happens when a manager drags a card to another column. The browser moves the card before the server answers, so the board feels instant. If the server refuses the change, the card goes back.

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
| Two managers edit the same ticket at the same moment. | Every ticket has a version number. The server refuses the second save and asks that manager to reload, so one person's work can't replace the other's unnoticed. |
| Something fails while a sprint is being closed. | Closing a sprint and moving its unfinished tickets is one operation in the database. Either all of it happens or none of it does. |
| Two sprints are started in the same project at once. | The server checks first, and the database itself refuses a second running sprint. |
| Someone types invalid data. | The form and the server apply the same rules. The server has the final say, and its error appears next to the field. |
| The connection drops during a change. | The app undoes the change on screen and says what happened. |
| A project grows to thousands of tickets. | The server filters, sorts and pages the list, so the browser downloads only the page it shows. |

### Where things live

```
backend/          Controllers, Services, Contracts, Domain, Data (DbContext and seed), Errors
backend.Tests/    API tests against an in-memory SQLite database
frontend/src/     api, stores, composables, components, views, utils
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

On first start the API creates `backend/supportdesk.db` and seeds three projects with their sprints and about 80 tickets. Seed dates are relative to the current time, so "overdue" and "4 days left" stay true whenever you run it. To reset the data, stop the API, delete `backend/supportdesk.db*` and start it again. You have to do the same after pulling a schema change, because the project has no migrations yet.

Billing and Technical start with a running sprint. Accounts has only a planned one, which makes it the place to try the whole cycle: fill the sprint in the Backlog, start it, work the Board, then complete it.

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

## Ideas beyond the brief

### Already built

| Idea | How it works | Benefits |
|---|---|---|
| Projects, sprints and a backlog | Each project has its own tickets, backlog and board. Tickets are committed to a sprint with a goal and dates, and completing a sprint moves the unfinished ones in a single transaction. | Each team sees only its own work. A manager can promise a batch of work for two weeks and see exactly what was left over. |
| Sprint burndown chart | The board plots points (or tickets) left at the end of each day against an even pace to zero, with a one-line reading such as "10 points behind the even pace". It redraws when a ticket is moved or estimated. | A slipping sprint shows days before the deadline, while there is still time to move people or cut scope. |
| First response targets and urgency sorting | Each ticket gets a target from its priority. Lists and columns load overdue first, then due soon. | The queue opens on the tickets closest to missing their target. |
| Attention figures and saved views | Four live counts (unreviewed, past target, high priority, unassigned) sit above the list. Selecting a count shows exactly those tickets. | Going from "2 unassigned" to those two tickets takes one click. |
| Board with three ways to move a card | Drag, a Move to menu, or Shift+Left and Shift+Right, each with Undo. | Work moves forward quickly, and the board can be used without a mouse. |
| Ticket panel over the current page | A ticket slides in from the right and its id goes into the URL. | The board keeps its scroll position and filters, and the link opens the same view for a colleague. |
| Customer history on every ticket | The ticket lists the customer's other tickets, and the Tickets page filters by customer. | A repeat problem from one account gets noticed while someone is reading the ticket. |
| Conflict detection | Every save carries the ticket's version, and the server refuses a stale one with an offer to reload. | Two managers can't overwrite each other without knowing. |
| Type, labels, attachments and full history | Every field change, file and comment is recorded with who did it and when. | Any ticket can be audited, and the same history can feed the reports below. |

### Worth adding next

The ticket history already stores every status change with its time and actor, so most of the charts below can be computed from data the app has today.

#### AI agents

| Idea | How it works | Benefits |
|---|---|---|
| Email intake agent | An agent watches the support mailbox through Microsoft Graph or the Gmail API. For each message it creates the ticket, writes a short title, finds or creates the customer, picks the project, type, labels and priority, copies the attachments, and assigns it by current workload. A reply to an old thread is added to the existing ticket as a comment, and a message that repeats an open ticket is linked to it. Each choice shows a confidence level, low confidence lands in a "Needs review" view, and every agent action is in the history with Undo. | Tickets are sorted and assigned seconds after the email arrives, including overnight. The manager's triage time goes to the few tickets the agent was unsure about. |
| Reply drafts from solved tickets | When a ticket is opened, the agent searches resolved tickets and help articles for the same problem and drafts a reply that cites them. A person edits and sends it. | First responses go out faster and say the same thing each time. A new hire can answer with what the team already knows on day one. |
| Thread summary and handover | One button condenses a long ticket into what the customer wants, what was tried and what happens next. | A ticket can change hands at shift end, and the next person doesn't have to reread thirty comments. |
| Ask the desk | A manager types "billing tickets that missed their target last week" and the app turns it into the existing filter URL. | Managers get the view without learning the filter bar, and the answer is a link they can share. |
| Help articles from repeated fixes | When the same resolution closes several tickets, the agent drafts a help article for review. | Customers solve the common problems themselves, so ticket volume grows slower than the customer base. |

#### Efficiency graphs

| Idea | How it works | Benefits |
|---|---|---|
| Cumulative flow diagram | Stacked bands show how many tickets sat in each status on each day. | A band that keeps widening points at the bottleneck, for example tickets piling up in "In progress" because reviews are slow. |
| Cycle time chart | Each resolved ticket is a dot: days from first response to resolved, with 50th and 85th percentile lines per type. | The manager can quote a delivery time backed by data, such as "85% of bugs are fixed within N days". |
| Target compliance trend | Percentage of first responses met per week, split by priority, project and assignee. | Shows whether service is improving, and gives hard numbers for customer reviews and contract renewals. |
| Created against resolved | Two lines per day, with the gap between them shown as backlog growth. | The manager can make the case for hiring or for cutting scope before the backlog becomes a crisis. |
| Velocity and sprint forecast | Points finished per sprint, with a warning during planning when the plan exceeds the recent average. | Sprints stop being overcommitted, so the dates given to customers hold. |
| Workload heatmap | Assignees by day, colored by open tickets and by targets falling due. | Uneven load gets rebalanced before someone burns out or a target is missed. |

#### Automation and incidents

| Idea | How it works | Benefits |
|---|---|---|
| Rules without code | A manager builds rules from menus: "when a High ticket is unassigned for 15 minutes, assign it to the person with the fewest open tickets and notify me". | Routine decisions run by themselves at any hour, and the team can change a rule without a developer. |
| Breach prediction | The app compares each ticket's remaining time with the assignee's queue and warns before the target is at risk. | The warning comes while there is still time to act, which protects contracts that carry penalties. |
| Incident grouping with a status page | Forty tickets about one outage attach to a parent incident. One reply or status change reaches every customer, and a public status page updates from the incident. | One answer does the work of forty, fewer new tickets arrive during the outage, and afterward there is an exact list of affected customers. |
| Skill based routing | Team members list what they handle (payments, integrations, a language), and new tickets go to the right person. | Fewer handovers, so tickets close sooner. |
| Slack and Teams integration | Create a ticket from a chat message, get target warnings in a channel, and reassign from the notification. | The desk reaches people where they already work. |
| Webhooks and API keys | Outgoing events for ticket changes and scoped keys for the existing REST API. | Customers and internal tools can integrate, which makes the product harder to replace. |

#### Customers and revenue

| Idea | How it works | Benefits |
|---|---|---|
| Customer health score | Each account gets a score from ticket volume, missed targets, reopened tickets and comment sentiment. A falling score alerts the account manager. | Churn risk shows up weeks before the renewal call. |
| Targets by support plan | Enterprise customers are promised 1 hour and free customers 3 days, counted in business hours with holidays. | The fastest responses go to the contracts that pay for them, and the difference between plans becomes something sales can sell. |
| Feature request ledger | Request tickets link to a feature, and each feature shows how many customers asked and their combined contract value. | The product team ranks the roadmap by revenue at stake. |
| Satisfaction survey on resolve | A one-question survey goes out when a ticket is resolved, and the score is stored on the ticket and on the assignee's report. | Quality is measured next to speed, so fast and careless answers show up. |
| Customer portal | Customers sign in to see their tickets, add information and read suggested articles. | Fewer "any update?" emails. |

#### Team experience

| Idea | How it works | Benefits |
|---|---|---|
| View across all projects | One page lists the overdue and unassigned tickets of every project, and a customer's tickets from all projects appear together. | A manager who runs several teams starts the day on one page, and a customer who writes to both Billing and Technical is treated as one account. |
| Move a ticket to another project | A ticket filed in the wrong project is moved and gets a new key, and links with the old key still open it. | A misfiled ticket reaches the right team without being typed again. |
| Live boards with presence | SignalR pushes every change to open boards and shows who is viewing or editing a ticket. | Two people stop working the same ticket, and save conflicts mostly disappear. |
| Command palette | Ctrl+K opens a search box for any action: jump to a ticket, assign, change status, start a sprint. | Experienced users work without leaving the keyboard, as in Linear. |
| Saved card order | A rank column keeps the order of cards and backlog rows. | The order of a column becomes the team's agreed priority. |

## Assumptions and limits

- There is no sign-in. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface that real authentication can replace. Tickets are assigned to a fixed team of three.
- A ticket stays in the project it was created in, and a project has at most one running sprint. Done means Resolved or Closed.
- Any status can change to any other. I left the workflow open because managers sometimes reopen tickets.
- Card and row order is not saved. Lists load most urgent first.
- Attachments are stored in SQLite. A production version would use object storage and scan uploads.
- The schema is created with `EnsureCreated`, so a schema change means deleting the local database.

The complete list is in [docs/reference.md](docs/reference.md#assumptions).
#   M a g e n t r i x _ a s s e s s m e n t  
 