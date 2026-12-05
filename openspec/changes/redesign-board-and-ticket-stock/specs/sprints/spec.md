# Spec Delta

## Purpose

Lets a support manager plan a batch of tickets for a fixed period, run it, and close it out, so the board shows committed work and the backlog holds the rest.

## ADDED Requirements

### Requirement: Sprint record
Each sprint SHALL belong to one project and have a name of 1 to 60 characters, an optional goal of up to 200 characters, an optional start and end date, and a state: Planned, Active or Completed. When both dates are set the end date SHALL be after the start date.

#### Scenario: End before start
- **WHEN** a client sets a sprint's end date before its start date
- **THEN** the system responds 400 naming the end date

### Requirement: Create and edit a sprint
The system SHALL create a Planned sprint in a project. When no name is given, the name SHALL be "Sprint N", where N is one more than the number of sprints the project has. The name, goal and dates of a Planned or Active sprint SHALL be editable; a Completed sprint SHALL NOT be editable.

#### Scenario: Default name
- **WHEN** the manager chooses Create sprint in a project with two sprints
- **THEN** a Planned sprint named "Sprint 3" appears at the bottom of the planned sprints

#### Scenario: Edit a completed sprint
- **WHEN** a client updates a Completed sprint
- **THEN** the system responds 409

### Requirement: Backlog
A ticket with no sprint SHALL be in its project's backlog. New tickets SHALL start in the backlog unless a sprint is given.

#### Scenario: New ticket
- **WHEN** a ticket is created in a project without a sprint
- **THEN** it is listed in that project's backlog

### Requirement: Assign tickets to sprints
A ticket SHALL be in at most one sprint, and only in a Planned or Active sprint of its own project. The manager SHALL be able to move a ticket between the backlog and sprints.

#### Scenario: Sprint of another project
- **WHEN** a client moves a ticket into a sprint of a different project
- **THEN** the system responds 400

#### Scenario: Completed sprint
- **WHEN** a client moves a ticket into a Completed sprint
- **THEN** the system responds 409

### Requirement: Start a sprint
The manager SHALL be able to start a Planned sprint that has at least one ticket, when the project has no Active sprint. Starting SHALL ask for start and end dates, suggesting today and two weeks from today, and SHALL make the sprint Active.

#### Scenario: Start
- **WHEN** the manager starts "Sprint 3" with 6 tickets and accepts the suggested dates
- **THEN** the sprint is Active and the project's board shows its 6 tickets

#### Scenario: Another sprint is active
- **WHEN** the project already has an Active sprint
- **THEN** Start sprint is unavailable on planned sprints with the reason shown, and a start request responds 409

#### Scenario: Empty sprint
- **WHEN** a Planned sprint has no tickets
- **THEN** Start sprint is unavailable with the reason shown, and a start request responds 409

### Requirement: Complete a sprint
The manager SHALL be able to complete the Active sprint. Resolved and Closed tickets SHALL count as done and stay in the sprint. When the sprint has tickets that are Open or In progress, the manager SHALL choose whether they move to the backlog or to one of the project's Planned sprints. Completing SHALL make the sprint Completed in one operation with the ticket moves.

#### Scenario: Unfinished tickets to the backlog
- **WHEN** the manager completes a sprint with 9 done and 3 unfinished tickets and chooses Backlog
- **THEN** the sprint is Completed with 9 tickets, the 3 tickets are in the backlog, and the board shows "No active sprint"

#### Scenario: Unfinished tickets to the next sprint
- **WHEN** the manager chooses the Planned sprint "Sprint 4" instead
- **THEN** the 3 tickets are in Sprint 4

#### Scenario: Nothing unfinished
- **WHEN** every ticket in the sprint is Resolved or Closed
- **THEN** the confirmation does not ask where to move tickets

### Requirement: Delete a planned sprint
The manager SHALL be able to delete a Planned sprint after confirming. Its tickets SHALL return to the backlog. Active and Completed sprints SHALL NOT be deletable.

#### Scenario: Delete with tickets
- **WHEN** the manager deletes a Planned sprint holding 4 tickets
- **THEN** the sprint is gone and the 4 tickets are in the backlog

### Requirement: List a project's sprints
The system SHALL return a project's sprints with, for each, its state, dates, goal, total tickets and done tickets, ordered Active first, then Planned by creation, then Completed newest first.

#### Scenario: Sprint counts
- **WHEN** an Active sprint has 12 tickets, 5 of them Resolved or Closed
- **THEN** it is returned with total 12 and done 5

### Requirement: Backlog page
Each project SHALL have a Backlog page showing, top to bottom: the Active sprint if any, the Planned sprints, then the backlog, each as a list of tickets with its ticket count, plus a collapsed list of Completed sprints with their done and total counts. Each sprint SHALL show its name, dates and goal and the actions that apply to it. Each ticket row SHALL show its key, title, status, priority, assignee and response state, and link to the ticket.

#### Scenario: Page sections
- **WHEN** the manager opens the Backlog of a project with one active and one planned sprint
- **THEN** the active sprint is listed first with Complete sprint, then the planned sprint with Start sprint unavailable, then the backlog with Create sprint

#### Scenario: Empty backlog
- **WHEN** the project has no tickets outside sprints
- **THEN** the backlog section shows "The backlog is empty" and a New ticket action

### Requirement: Move tickets on the Backlog page
The manager SHALL be able to drag a ticket row to another sprint or to the backlog, and every row SHALL offer a "Move to" control listing the backlog and the project's Planned and Active sprints. A move SHALL be shown at once, saved with the ticket's version, and returned to where it was with a message if the save fails. The position within a list SHALL NOT be saved.

#### Scenario: Drag into a sprint
- **WHEN** the manager drags a ticket from the backlog onto "Sprint 3"
- **THEN** the row appears in Sprint 3 and both ticket counts change by one

#### Scenario: Move without dragging
- **WHEN** the manager chooses Backlog from the "Move to" control of a ticket in Sprint 3
- **THEN** the ticket is in the backlog and the move is announced to assistive technology

#### Scenario: Save fails
- **WHEN** a move cannot be saved
- **THEN** the row returns to its previous list and a message says the change was undone

### Requirement: Add to the active sprint from anywhere
On a project's Tickets page and on the ticket detail page, a ticket that is not in the Active sprint SHALL offer "Add to active sprint" when the project has one, and the detail page SHALL let the manager change the ticket's sprint.

#### Scenario: Urgent ticket mid-sprint
- **WHEN** the manager selects "Add to active sprint" on a new High priority ticket in the Tickets page
- **THEN** the ticket is in the active sprint and appears on the board in the Open column

### Requirement: Sprint changes stay in step
Starting, completing, creating or deleting a sprint, and moving tickets between sprints, SHALL update the Backlog page, the board and the project switcher's active sprint name without a page reload.

#### Scenario: Complete then open the board
- **WHEN** the manager completes the active sprint and opens the Board
- **THEN** the board shows "No active sprint" without reloading the page

### Requirement: Sprint points and progress
Each sprint SHALL report the story points of its tickets and of its done tickets; tickets without an estimate count as 0. For a started sprint, `GET /api/sprints/{id}/burndown` SHALL return the story points and tickets still open at the start of the sprint and at the end of each of its days, with no value for days that have not begun; the running day reports the current state. The board SHALL show this as a burndown chart against the even pace to zero, switchable between story points and tickets, and SHALL update it when a ticket changes without a page reload.

#### Scenario: Resolving a ticket burns down the sprint
- **WHEN** the manager moves a 5 point ticket of the active sprint to Resolved
- **THEN** the chart's latest value drops by 5 points and the sprint header counts 5 more points done

#### Scenario: Sprint without estimates
- **WHEN** no ticket of the active sprint has an estimate
- **THEN** the chart counts tickets instead of story points

#### Scenario: Planned sprint
- **WHEN** a client requests the burndown of a sprint that has not been started
- **THEN** the API responds 409
