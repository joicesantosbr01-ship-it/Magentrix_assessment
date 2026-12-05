# ticket-management Specification

## Purpose

Defines the support ticket record and how support managers create, view, update and delete tickets, including validation and protection against overwriting another person's concurrent edit.

## Requirements

### Requirement: Ticket record fields
Each ticket SHALL have: a numeric ID, title, description, status (Open, In Progress, Resolved, Closed), priority (Low, Medium, High), customer name, customer email, an optional assignee, created date, last updated date, and a version number. Dates SHALL be stored and returned in UTC (ISO 8601).

#### Scenario: Ticket returned with all fields
- **WHEN** a client requests an existing ticket
- **THEN** the response includes every field listed above, with dates as ISO 8601 UTC strings

### Requirement: Create a ticket
The system SHALL create a ticket from a title, description, customer name, customer email, priority and optional assignee. New tickets SHALL start with status Open, and created and last updated dates set to the current time.

#### Scenario: Valid ticket is created
- **WHEN** a client submits a valid new ticket
- **THEN** the system responds 201 Created with the new ticket and a Location header pointing to it
- **AND** the ticket's status is Open

#### Scenario: Create from the dashboard
- **WHEN** the manager fills the New ticket form and selects Create ticket
- **THEN** the dialog closes, a confirmation toast appears, and the ticket appears in the list without a page reload

### Requirement: Ticket validation
The system SHALL reject a ticket whose title is shorter than 3 or longer than 120 characters, whose description is empty or longer than 5000 characters, whose customer name is empty, whose customer email is not a valid address, or whose status or priority is not an allowed value. The UI SHALL show the same rules inline next to each field before submitting.

#### Scenario: Invalid ticket rejected by the API
- **WHEN** a client submits a ticket with an empty title and an invalid email
- **THEN** the system responds 400 with a problem details body listing an error for each invalid field

#### Scenario: Invalid field shown in the form
- **WHEN** the manager leaves the title empty and tries to save
- **THEN** the title field is marked invalid with the message "Title is required (3–120 characters)" and nothing is sent

### Requirement: View a ticket
The system SHALL return a single ticket by ID, and the UI SHALL show all its fields on a ticket detail page reachable by clicking the ticket in the list.

#### Scenario: Open ticket detail
- **WHEN** the manager clicks a ticket's title in the list
- **THEN** the ticket detail page for that ticket opens at its own URL

#### Scenario: Unknown ticket
- **WHEN** a client requests a ticket ID that does not exist
- **THEN** the system responds 404 with a problem details body
- **AND** the UI shows a "Ticket not found" state with a link back to the dashboard

### Requirement: Update ticket fields
The system SHALL allow changing any subset of title, description, status, priority, assignee, customer name and customer email in one request, applying the same validation as creation. Each successful update SHALL set the last updated date and increase the version number.

#### Scenario: Partial update
- **WHEN** a client sends only a new status and the current version
- **THEN** only the status changes, the last updated date is now, and the response contains the updated ticket

#### Scenario: Update reflected immediately
- **WHEN** the manager changes a ticket's status from the list or the detail page
- **THEN** the new status shows at once everywhere the ticket appears, and a toast confirms the change

#### Scenario: Update fails on the server
- **WHEN** the manager changes a value and the server rejects or cannot be reached
- **THEN** the UI restores the previous value and shows an error toast explaining the change was undone

### Requirement: Conflict detection on concurrent edits
Every update SHALL include the version number the client last saw. If the ticket has changed since then, the system SHALL reject the update with 409 Conflict and leave the ticket unchanged.

#### Scenario: Stale update rejected
- **WHEN** two managers load version 3 of a ticket and both save changes
- **THEN** the first save succeeds and the second receives 409 Conflict
- **AND** the UI tells the second manager the ticket was updated by someone else and offers to reload the latest version

### Requirement: Delete a ticket with confirmation
The system SHALL delete a ticket together with its comments and activity history. The UI SHALL ask for confirmation, naming the ticket, before deleting.

#### Scenario: Confirmed delete
- **WHEN** the manager selects Delete on a ticket and confirms
- **THEN** the system responds 204 No Content, the ticket disappears from the list, and a toast confirms the deletion

#### Scenario: Cancelled delete
- **WHEN** the manager selects Delete and then Cancel (or presses Escape)
- **THEN** nothing is deleted and the dialog closes

#### Scenario: Delete an unknown ticket
- **WHEN** a client deletes a ticket ID that does not exist
- **THEN** the system responds 404

### Requirement: Undo a delete
For 5 seconds after a confirmed delete, the UI SHALL offer Undo in the confirmation toast. The ticket SHALL only be removed on the server once that window ends without Undo.

#### Scenario: Undo restores the ticket
- **WHEN** the manager selects Undo within 5 seconds of deleting
- **THEN** the ticket reappears in its place and no delete request is sent

#### Scenario: Leaving the page during the undo window
- **WHEN** the manager navigates to another page within the 5 seconds
- **THEN** the pending delete is sent immediately rather than lost
