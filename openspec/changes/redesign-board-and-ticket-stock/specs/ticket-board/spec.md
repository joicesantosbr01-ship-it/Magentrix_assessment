# Spec Delta

## Purpose

Lets support managers see the active sprint's tickets by workflow stage and move tickets between stages directly, by dragging or without dragging, with the same save, conflict and undo guarantees as the rest of the app.

## ADDED Requirements

### Requirement: Board of the active sprint
Each project SHALL have a Board page showing the tickets of the project's Active sprint in four columns in workflow order: Open, In progress, Resolved, Closed. Each column header SHALL show the status name and the number of sprint tickets in that status that match the current filters. Each ticket SHALL appear as a card in the column of its status. Tickets outside the Active sprint SHALL NOT appear on the board.

#### Scenario: Columns and counts
- **WHEN** the manager opens the Board of a project whose active sprint has 4 Open and 6 Closed tickets, with no filters
- **THEN** four columns are shown in workflow order, the Open header shows 4 and the Closed header shows 6

#### Scenario: Backlog ticket
- **WHEN** a ticket of the project is in the backlog
- **THEN** it is not on the board

### Requirement: Sprint header on the board
Above the columns the board SHALL show the active sprint's name, goal, dates, the days remaining (or how many days it is past its end date), done out of total tickets, and a Complete sprint action.

#### Scenario: Sprint in progress
- **WHEN** the active sprint ends in 5 days and 7 of its 12 tickets are Resolved or Closed
- **THEN** the header shows "5 days left" and "7 of 12 done"

#### Scenario: Sprint past its end date
- **WHEN** the active sprint's end date was 2 days ago
- **THEN** the header shows "2 days over" in the overdue colour

### Requirement: No active sprint
When the project has no Active sprint, the Board page SHALL show "No active sprint" in place of the columns, with a link to the Backlog page to plan and start one.

#### Scenario: Project without an active sprint
- **WHEN** the manager opens the Board of a project that has only Planned sprints
- **THEN** "No active sprint" and a "Go to backlog" link are shown, and no columns

#### Scenario: Empty column
- **WHEN** no ticket matching the filters is In progress
- **THEN** the In progress column is still shown, with a count of 0 and the text "Nothing in progress"

### Requirement: Ticket card content
A card SHALL show the ticket's display key, title, customer name, priority, assignee, first-response state and the Unreviewed marker when it applies. The title SHALL be a link to the ticket's detail page.

#### Scenario: Open a ticket from the board
- **WHEN** the manager selects a card's title
- **THEN** the ticket detail page opens, and Back returns to the board with the same filters

### Requirement: Move a ticket by drag and drop
The manager SHALL be able to drag a card and drop it on another column to change the ticket's status to that column's status. While a card is dragged, the column under the pointer SHALL be highlighted and SHALL show where the card will land. The board SHALL scroll automatically when a card is dragged near its edge.

#### Scenario: Drop on another column
- **WHEN** the manager drags ticket BILL-12 from Open and drops it on Resolved
- **THEN** the card appears in Resolved at the place it was dropped, both column counts change by one, and the ticket's status is saved as Resolved

#### Scenario: Drop on the same column
- **WHEN** the manager drops a card in the column it came from
- **THEN** the card moves to the dropped position, no request is sent and no message is shown

#### Scenario: Drop outside any column
- **WHEN** the manager releases a card outside every column or presses Escape while dragging
- **THEN** the card returns to where it was and nothing is saved

### Requirement: Move a ticket without dragging
Every card SHALL offer a "Move to" control listing the other statuses. With a card focused, Shift+Right Arrow SHALL move it to the next status and Shift+Left Arrow to the previous one. Each move SHALL be announced to assistive technology, and focus SHALL stay on the moved card.

#### Scenario: Keyboard move
- **WHEN** the manager focuses ticket BILL-12 in Open and presses Shift+Right Arrow
- **THEN** the card moves to In progress, keeps focus, and "BILL-12 moved to In progress" is announced

#### Scenario: Move menu
- **WHEN** the manager chooses Closed from a card's "Move to" control
- **THEN** the card moves to the Closed column and the status is saved

#### Scenario: No further status
- **WHEN** the manager presses Shift+Right Arrow on a card in Closed
- **THEN** nothing changes

### Requirement: Moves are optimistic, versioned and reversible
A move SHALL be shown at once and saved with the version of the ticket the board last loaded. While the save is in flight the card SHALL be marked as saving and SHALL NOT be movable. On success a message SHALL offer Undo, which moves the ticket back to its previous status. If the save fails, the card SHALL return to its previous column and position and a message SHALL say why; for a version conflict the message SHALL offer to reload the ticket.

#### Scenario: Undo a move
- **WHEN** the manager moves ticket BILL-12 to Resolved and selects Undo in the message
- **THEN** the card returns to Open and the ticket's status is saved as Open

#### Scenario: Version conflict
- **WHEN** the manager moves a card whose ticket was changed elsewhere since the board loaded
- **THEN** the card returns to its previous column and position, the counts return to their previous values, and a message says the ticket was changed by someone else and offers Reload

#### Scenario: Server unreachable
- **WHEN** a move cannot be saved because the server cannot be reached
- **THEN** the card returns to its previous column and a message says the change was undone

### Requirement: Card order within a column
Cards in a column SHALL load in most-urgent-first order. The position a card is dropped at SHALL be kept until the board is reloaded, and SHALL NOT be saved.

#### Scenario: Order after reload
- **WHEN** the manager drops a card in the middle of a column and then reloads the page
- **THEN** the card is in its column at its most-urgent-first position

### Requirement: Filters apply to the board
Text search, priority and assignee filters SHALL narrow the cards in every column, and column counts SHALL reflect the filters.

#### Scenario: Filter by assignee
- **WHEN** the manager selects the Sam Patel quick filter on the Board
- **THEN** every column shows only Sam Patel's tickets and each header shows the filtered count

#### Scenario: No matches in any column
- **WHEN** a search matches no ticket
- **THEN** the board shows "No tickets match these filters" with a Clear all filters action in place of the columns

### Requirement: Load more cards in a column
A column SHALL load up to 50 cards at first. When more match, the column SHALL show how many are loaded out of the total and a "Show more" action that adds the next 50.

#### Scenario: Show more
- **WHEN** a column has 120 matching tickets
- **THEN** it shows 50 cards, "50 of 120" and Show more, and selecting Show more shows 100 cards

### Requirement: Board loading and error states
While a column is loading for the first time it SHALL show placeholder cards. If a column fails to load it SHALL show the reason and a Try again action without hiding the columns that did load.

#### Scenario: One column fails
- **WHEN** the request for the Closed column fails
- **THEN** the other three columns show their cards and the Closed column shows "Couldn't load these tickets" with Try again

### Requirement: Board stays in step with the rest of the app
A ticket created, edited, moved or deleted anywhere in the app SHALL be reflected on the board without a page reload, and a move on the board SHALL update the summary figures.

#### Scenario: New ticket in the sprint
- **WHEN** the manager creates a ticket from the Board with "Add to active sprint" selected
- **THEN** a card for it appears in the Open column and the Open count goes up by one

#### Scenario: Ticket removed from the sprint
- **WHEN** the manager moves a ticket of the active sprint to the backlog from its detail page and returns to the Board
- **THEN** its card is no longer on the board

#### Scenario: Delete from a card
- **WHEN** the manager deletes a ticket from its card and confirms
- **THEN** the card disappears, a message offers Undo, and Undo puts the card back in the same place

### Requirement: Board filters in the URL
The Board page's search, priority and assignee filters SHALL be kept in the page URL, so a filtered board can be bookmarked and shared and the browser's Back button restores it.

#### Scenario: Shared board link
- **WHEN** someone opens `/projects/BILL/board?priority=High`
- **THEN** the Billing board shows only High priority cards of the active sprint

### Requirement: Board on small screens
On screens too narrow for four columns, the columns SHALL scroll sideways one at a time and the page itself SHALL NOT scroll sideways. The "Move to" control SHALL remain available on every card.

#### Scenario: Phone width
- **WHEN** the board is shown at 375 px wide
- **THEN** one column fills the width, swiping shows the next column, and a card can be moved with "Move to"
