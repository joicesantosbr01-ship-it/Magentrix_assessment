# Reference

Detail that the [README](../README.md) leaves out: the full API, the assumptions behind the behavior, and the design decisions with the alternatives I considered.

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
