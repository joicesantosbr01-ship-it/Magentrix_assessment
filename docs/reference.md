# Reference

Detail that the [README](../README.md) leaves out: the full API, the assumptions behind the behavior, and the design decisions with the alternatives I considered.

## API

All endpoints are under `/api`. Errors are `application/problem+json`; validation errors list messages per field under camelCase names (`title`, `customerEmail`), and a malformed body is reported under `body`. Bodies over the server limit get 413. A field the API does not have is a 400, so a misspelled one is not silently ignored. A change sent by a page on another site (an `Origin` that is neither this computer nor the API itself) is a 403, and only the host names `localhost`, `127.0.0.1` and `[::1]` are served (`AllowedHosts`); a deployment sets its own. The OpenAPI document is at `/openapi/v1.json` and Swagger UI is at `/swagger` (Development only).

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/projects` | 200 projects with active ticket count | |
| GET | `/projects/{key}` | 200 (key in any letter case) | 404 |
| POST | `/projects` | 201 + `Location` | 400 (the key `ALL` is reserved for the app's all-projects view), 409 key in use |
| GET | `/tickets` | 200 page of tickets | 400 invalid filter |
| GET | `/tickets/{id}` | 200 | 404 |
| POST | `/tickets` | 201 + `Location` | 400 |
| PATCH | `/tickets/{id}` | 200 updated ticket | 400, 404, 409 stale version |
| DELETE | `/tickets/{id}` | 204 | 404 |
| GET | `/tickets/{id}/comments` | 200 oldest first | 404 |
| POST | `/tickets/{id}/comments` | 201 | 400, 404 |
| GET | `/tickets/{id}/attachments` | 200 files without their content | 404 |
| POST | `/tickets/{id}/attachments` | 201, multipart field `file` | 400 type, size or empty, 404, 409 already 10 files |
| GET | `/tickets/{id}/attachments/{fileId}` | 200 the file, as a download | 404 |
| DELETE | `/tickets/{id}/attachments/{fileId}` | 204 | 404 |
| GET | `/tickets/{id}/activity` | 200 changes and comments merged | 404 |
| GET | `/projects/{key}/labels` | 200 labels the project's tickets use | 404 |
| GET | `/labels` | 200 every label any ticket uses, alphabetically | |
| GET | `/projects/{key}/customers` | 200 customers on the project's tickets, one per email ignoring case (name from their newest ticket, ticket and active counts), sorted by name | 404 |
| GET | `/customers` | 200 every customer across all projects, one per email ignoring case, with counts per priority, status and project, response targets met and missed, and last activity | |
| GET | `/customers/timeline?email=...` | 200 the customer's last 50 openings, status changes and comments, newest first | 400 missing email, 404 no such customer |
| GET | `/dashboard/summary?project=KEY` | 200 counts and workload; without `project`, of all tickets | 400 unknown project |
| GET | `/team` | 200 assignable team members | |
| GET | `/health` | 200 | |

`GET /tickets` query parameters:

| Parameter | Values |
|---|---|
| `project` | A project key |
| `status`, `priority`, `type` | Repeatable, e.g. `?status=Open&status=InProgress`. Names only, any letter case; numbers and comma lists are 400 |
| `label` | One label; only tickets that carry it |
| `assignee` | A team member's name, or `none` |
| `customer` | One customer email, matched exactly ignoring letter case, up to 254 characters (send `+` as `%2B`; the app reads a `+` typed unencoded in its address bar as `+`) |
| `view` | `Unreviewed`, `Overdue`, `High` or `Unassigned` |
| `search` | Text, up to 200 characters. A ticket key such as `BILL-12` finds that ticket |
| `sortBy` | `Urgency` (default), `Created`, `Updated`, `Priority` or `Status` |
| `sortDir` | `Asc` or `Desc` |
| `page`, `pageSize` | `pageSize` defaults to 25, maximum 100 |

`POST /tickets` needs a `projectKey` and accepts a `type` and `labels`. `PATCH /tickets/{id}` is a partial update and must include the `version` the client last saw; `undo: true` marks a status change as taking back the caller's own last move (see the assumptions).

Every PATCH treats an omitted field as "leave it alone". Clearing a field takes a value that cannot be a real one for that field, which is why the value differs from field to field:

| To clear | Send | In |
|---|---|---|
| A ticket's assignee | `assignee: ""` | `PATCH /tickets/{id}` |
| All labels | `labels: []` | `PATCH /tickets/{id}` |

A 409 caused by an out-of-date `version` carries `"code": "stale_version"` in its problem details. Clients branch on that code, not on the wording of the title or detail. A 409 without it is a rule (a project key already in use, one file too many) that reloading would not fix.

## Assumptions

- **One signed-in user.** There is no authentication. The current user is "Alex Morgan, Support manager", behind an `ICurrentUser` interface so real auth could replace it. Tickets can be assigned to a fixed team of three: Alex Morgan, Dana Lee and Sam Patel.
- **A ticket belongs to one project for good.** Its project is set when it is created and cannot be changed. Projects can be created but not renamed or deleted.
- **Ticket keys are the project key plus the ticket's global number** (`BILL-61`), so numbers inside a project are not consecutive. This keeps one identifier in every URL and API path.
- **A customer is an email address,** ignoring letter case; there is no separate customer record, so one person with two addresses appears twice.
- **Targets met** is the share of judged first responses that were in time. Late and still-unanswered overdue tickets count as missed; tickets still within their target are left out.
- **No satisfaction score.** The app collects no feedback, so none is shown.
- **No sprints or planning.** Support work is handled as it arrives, by priority and response target. The Board shows every ticket of the project, 50 cards per column at a time.
- **Card and row order is not saved.** Lists load most urgent first; where you drop a ticket is kept until the page is reloaded.
- **Unreviewed** means a ticket is Open and nobody has commented on it or changed it since it was created.
- **First response targets** depend on priority: High 4 hours, Medium 24 hours, Low 72 hours, in wall-clock hours from creation. A priority change moves the deadline only while the ticket has no reply and the deadline has not passed, so it cannot rewrite whether a target was met. The first comment, or moving the ticket out of Open, counts as the first response. A status move that the same person takes back within 2 minutes, with nothing else in between, is cancelled only when the request says it is an Undo (`undo: true`, which the board's Undo button sends): both moves leave the history and the first response it recorded is withdrawn. Any other status change, including moving a ticket forward and back by hand, is recorded.
- **New tickets start as Open.** Status is changed freely; there is no enforced workflow, because managers sometimes need to reopen tickets.
- **Comments are plain text,** rendered exactly as typed with line breaks kept, and never interpreted as HTML.
- **Deletes are permanent** and remove the ticket's comments and history. The UI gives a 5-second Undo before the request is sent; if the tab is closed or reloaded in that time, the delete is still sent. Changing page does not end the Undo.
- **Labels** are lower case, 1 to 24 characters of a-z, 0-9 and hyphens ("Mobile App" becomes `mobile-app`). Text search ignores letter case for accented letters too (`émile` finds "Émile").

## Design decisions

### Architecture

- **SQLite with EF Core, not in-memory lists.** Data survives restarts and filtering, sorting and paging run as real database queries. It still needs no setup: the database is created and seeded on startup.
- **Thin controllers, services for the rules.** Controllers map HTTP to service calls. Services hold the logic and throw domain exceptions, which a single handler maps to 400/404/409 problem details.
- **Optimistic concurrency with an integer `version`.** Every PATCH carries the version the client loaded. If someone else saved first, the API returns 409 and the UI offers "Reload". An edit form that receives someone else's change to a field being typed in shows both texts and saves only after a choice. *Alternative:* last write wins, which silently loses edits.
- **History is recorded where the change is made.** Each changed field gets an event with the old and new value, actor and time.
- **Server-side filtering, sorting and paging,** so lists scale beyond what a browser should download. The default sort is urgency: overdue, then due soon, then on track, then answered but still active, and Resolved/Closed last; within each, High priority first, then the earliest response target.
- **State lives in the URL.** The project and page are the path; filters, search, sort and page are query parameters. A view can be bookmarked or shared and Back restores it. Stale responses are aborted or ignored, so an old search can't overwrite a newer one.
- **A ticket opens in a side panel.** Clicking a ticket on the board or the list slides its details in from the right, over the page, so the board keeps its place and filters. The open ticket is in the URL (`?ticket=12`), so the link can be shared and Back closes the panel. "Open full page" shows the same component on `/tickets/12`.
- **One shared ticket cache (Pinia).** The board, the list and the ticket page read the same ticket object; the board store holds only ids. A change anywhere shows everywhere at once, and every move goes through the same `updateTicket`, which is optimistic, versioned and rolls back with an explanation.
- **Drag and drop with Pragmatic drag and drop,** the library Jira's board uses. It ships behaviour only, no styles or components, so all styling is still Tailwind. It never moves DOM nodes: a drop reports "ticket X on column Y at position N" and the store does the rest, which is why rollback is simple. One composable, `useTicketDrag`, is the only file that imports it. *Alternatives:* SortableJS (reorders the DOM behind Vue's back), hand-written pointer events (many edge cases).
- **The same validation rules on both sides.** The API is authoritative; `validation.ts` mirrors the limits and messages for instant feedback, and server field errors are shown on the matching inputs.

### Visual design: "Ticket stock"

The first version looked like any generated dashboard: a dark sidebar, four identical KPI cards, the same rounded white card around every section. The colours were kept; everything else was rebuilt around one idea taken from the subject: **a ticket looks like a ticket, and it is the only paper on the desk.**

- **The ticket is an object.** A stub with the project key and number, a perforation, a notch top and bottom, and an edge in the priority colour. The same object is a board card, the leading cell of a list row (the stub alone), and the header of the ticket page.
- **Only tickets are raised.** Tickets, and things that float (dialogs, menus, toasts, a dragged card), are the only white surfaces with a shadow. Sections sit flat on the canvas, separated by spacing and rules. Elevation therefore means something: if it is raised, you can pick it up.
- **Type.** Bricolage Grotesque for headings, figures and ticket keys; Atkinson Hyperlegible Next for text, chosen because similar characters (`0/O`, `1/l/I`, `8/B`) can't be confused in keys, emails and order numbers. Both are self-hosted: the app makes no font requests to other sites and looks the same offline.
- **A top bar instead of a sidebar,** so four board columns get the full width. The four KPI cards became one strip of figures, and the team workload card became a row of assignee quick filters above the tickets.
- **Motion only answers an action:** picking up and dropping a ticket, and dialogs, menus and toasts opening. Nothing animates on page load, and reduced-motion settings are respected.

### Accessibility

- Every action works from the keyboard, including moving tickets (WCAG 2.5.7: every drag has a non-drag alternative). Focus rings are visible and there is a skip link.
- Menus that save (status, the ticket's fields, Move to) don't save on every arrow key: a keyboard choice is saved with Enter or when focus leaves, and Escape puts the old value back. Focus stays on the control after saving.
- Leaving a ticket with unsaved edits asks first: closing the panel (Escape, the backdrop or Close), a link inside the ticket, Back or Forward, or leaving the ticket page. Unsent comments are kept per ticket while the app is open.
- The single-key shortcuts (`N`, `/`) do nothing while typing or while a dialog is open, and can be turned off in the top bar (WCAG 2.1.4).
- Dialogs trap focus and return it when they close. Toasts and move announcements use aria-live regions.
- Status and priority never rely on colour alone (shapes, labels, bars and screen-reader text).
- Every page works at 375 px wide without sideways scrolling: the Tickets list turns into stacked rows, and board columns scroll one at a time.
