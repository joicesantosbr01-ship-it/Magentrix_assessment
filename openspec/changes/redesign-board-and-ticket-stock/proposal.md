# Proposal

## Why

The dashboard works, but it has three gaps. First, all tickets live in one pile: a support team that handles billing, technical and account work cannot separate them. Second, a manager can only move a ticket through its workflow one dropdown at a time, and there is no way to plan a batch of work for the coming weeks and watch it through to done, which is what Jira's projects, sprints and board are for. Third, apart from its violet palette the interface looks like every generated SaaS dashboard: Inter and Space Grotesk, a dark sidebar, four identical KPI cards, and the same rounded white card around every section. Nothing in it says "support tickets".

This change adds projects, sprints and a drag-and-drop board, and replaces the visual style, keeping the palette, with one built from the subject itself: the ticket.

## What Changes

- Add **projects**. Every ticket belongs to one project. A project has a name and a short key; tickets are shown as `KEY-12`. A project switcher in the top bar selects the project, and the board, list, backlog and all figures are scoped to it. Projects can be created from the switcher.
- Add **sprints** per project: planned, active or completed, with a name, goal and dates. One sprint per project can be active.
- Add a **Backlog page** per project: planned sprints and the backlog as lists, moving tickets between them by drag and drop or a "Move to" menu, plus Create sprint, Start sprint and Complete sprint. Completing a sprint asks where unfinished tickets go.
- Add a **Board page** per project: one column per status (Open, In progress, Resolved, Closed) showing the **active sprint's** tickets. Dragging a card to another column changes its status, shown at once, saved with the ticket's version, and undone with a message if the save fails or conflicts.
- Give every card and backlog row a **non-drag way to move** (a "Move to" menu, and Shift+Arrow keys on the board), with screen-reader announcements.
- Keep the existing table as the **Tickets page** of a project, listing every ticket in the project with a new sprint filter and an "Add to active sprint" action.
- Record sprint changes in each ticket's **activity timeline**.
- Replace the visual style with **"Ticket stock"**: tickets are drawn as physical tickets (a stub with the key, a perforation, a priority edge) and are the only raised white objects on the page. Everything else sits flat on the canvas, separated by rules instead of cards.
- Replace Inter and Space Grotesk with **Bricolage Grotesque** (headings and figures) and **Atkinson Hyperlegible Next** (text), self-hosted.
- Replace the dark sidebar with a **top bar** (product name, project switcher, Board / Backlog / Tickets tabs, current user). Replace the four KPI cards with one **attention strip**, and the Team workload card with **assignee quick filters**.
- Restyle the ticket detail page, dialogs, toasts, forms, empty, loading and error states to the same system.
- **BREAKING:** `POST /api/tickets` requires `projectKey`; `GET /api/dashboard/summary` and `GET /api/team` figures are per project (`project` parameter). The dashboard at `/` is replaced by project pages under `/projects/{key}/…`; `/` redirects to the last project used. The local SQLite file must be deleted once so it is re-created with the new tables and seed data.

## Capabilities

### New Capabilities
- `projects`: The project record, listing and creating projects, selecting one, and scoping tickets and figures to it.
- `sprints`: The sprint record and lifecycle (create, edit, start, complete, delete), the backlog, assigning tickets to sprints, and the Backlog page.
- `ticket-board`: The board of the active sprint: columns, cards, moving a ticket by drag and drop or without dragging, optimistic save with rollback and undo, and loading more cards.
- `visual-design`: The rules of the "Ticket stock" visual system that can be checked: typefaces and how they load, what may be raised, the ticket shape, colour meaning, contrast, motion, navigation and responsive behaviour.

### Modified Capabilities
- `ticket-management`: A ticket gains a project (required, fixed after creation), a display key and an optional sprint.
- `ticket-listing`: Tickets can be filtered by project and by sprint; the list lives on a project's Tickets page.
- `ticket-activity`: Sprint changes are recorded as activity.
- `dashboard-overview`: Figures are per project; needs-attention figures become a strip, team workload becomes assignee quick filters, saved views move from the sidebar to tabs.

## Impact

- **Prerequisite:** `build-support-dashboard` must be archived first so the four modified capabilities exist as main specs for this change's deltas to apply to.
- **Backend** (`backend/`): new `Project` and `Sprint` entities and `Ticket.ProjectId` / `Ticket.SprintId`; new `ProjectsController`, `SprintsController`, `IProjectService`, `ISprintService`; `TicketListQuery`, `TicketService`, `DashboardService`, `ActivityRecorder`, `TicketMapper` and `SeedData` change. The schema is created with `EnsureCreated`, so the existing `supportdesk.db` must be deleted once.
- **Frontend** (`frontend/src/`): new routes under `/projects/:key`, new `projects`, `sprints` and `board` stores, new `components/board/`, `components/backlog/` and `components/projects/`; rewritten `style.css` tokens, `App.vue` shell and `components/layout/`; every existing component restyled; `AppSidebar.vue`, `KpiTile.vue` and `TeamWorkload.vue` removed.
- **Dependencies:** adds `@atlaskit/pragmatic-drag-and-drop` and its auto-scroll add-on (behaviour only, no styles), and two `@fontsource-variable/*` font packages. Removes the Google Fonts `<link>` tags.
- **Tests:** new xUnit tests for projects, sprints, project/sprint filtering and sprint activity; existing API tests updated to create tickets inside a project; new Vitest tests for the board and sprint stores and keyboard moves; component tests tied to removed components rewritten.
- **README:** projects, sprints, board and the design rationale are added; the API table and reset instructions are updated.
- **Size:** this is roughly twice the work of the original board-and-restyle plan. Tasks are ordered so the app is runnable after each group, and the restyle can ship without the sprint work if time runs out.
