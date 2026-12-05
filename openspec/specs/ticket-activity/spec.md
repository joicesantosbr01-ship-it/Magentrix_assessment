# ticket-activity Specification

## Purpose

Gives support managers the history of a ticket: every field change and every comment, in one timeline, so they can see what happened, who did it and when.

## Requirements

### Requirement: Record field changes
Whenever a ticket's title, description, status, priority, assignee, customer name or customer email changes, the system SHALL record an activity event with the field, the previous value, the new value, the user who made the change, and the time. Creating a ticket SHALL record a "created" event. A description change SHALL be recorded without storing the full old and new text.

#### Scenario: Status change recorded
- **WHEN** a ticket's status changes from Open to In Progress
- **THEN** an activity event "status: Open → In Progress" is recorded with the current user and time

#### Scenario: No event for unchanged values
- **WHEN** an update sends a priority equal to the current priority
- **THEN** no activity event is recorded for priority

### Requirement: Activity timeline
The system SHALL return a ticket's activity as one list combining field-change events and comments, oldest first, each item marked as a change or a comment.

#### Scenario: Mixed timeline
- **WHEN** a ticket was created, then commented on, then had its status changed
- **THEN** the timeline lists the created event, the comment, then the status change, in that order

#### Scenario: Timeline for unknown ticket
- **WHEN** a client requests the activity of a ticket that does not exist
- **THEN** the system responds 404

### Requirement: Timeline filtering in the UI
The ticket detail page SHALL let the manager show all activity, only comments, or only changes.

#### Scenario: Show only comments
- **WHEN** the manager selects Comments on the activity panel
- **THEN** only comments are shown, and selecting All shows everything again

### Requirement: Own changes appear immediately
Changes the manager makes on the detail page SHALL appear in the timeline as soon as they are saved, without reloading the page.

#### Scenario: Priority change appears in the timeline
- **WHEN** the manager changes priority from Medium to High on the detail page
- **THEN** "Alex Morgan changed priority from Medium to High · Just now" appears at the end of the timeline
