# response-targets Specification

## Purpose

Turns priority into urgency by giving each ticket a first-response target and showing whether it is overdue, due soon, on track or met, and defines which tickets count as unreviewed.

## Requirements

### Requirement: First-response targets by priority
The system SHALL use these first-response targets, measured from the ticket's created date: High 4 hours, Medium 24 hours, Low 72 hours.

#### Scenario: High priority target
- **WHEN** a High priority ticket was created at 09:00
- **THEN** its response is due at 13:00 the same day

### Requirement: First response
A ticket's first response SHALL be the earliest of: its first comment, or its first status change away from Open. Changes made only by the system or by creating the ticket SHALL NOT count.

#### Scenario: Comment counts as a response
- **WHEN** a manager adds the first comment to a ticket
- **THEN** the ticket's first response time is that comment's timestamp

### Requirement: Response-target state
Each ticket SHALL have exactly one response-target state, computed at request time:
met (responded on or before the due time), missed (responded after it), overdue (no response and past due), due soon (no response and due within 25% of its target time), or on track. Resolved or Closed tickets without a response SHALL be met-or-missed by their resolution time.

#### Scenario: Overdue ticket
- **WHEN** a High priority ticket created 7 hours ago has no response
- **THEN** its state is overdue, shown as "Overdue 3h"

#### Scenario: Due soon
- **WHEN** a High priority ticket created 3 hours 30 minutes ago has no response
- **THEN** its state is due soon, shown as "Due in 30m"

#### Scenario: Met
- **WHEN** a Medium priority ticket was commented on 2 hours after creation
- **THEN** its state is met

### Requirement: Unreviewed tickets
A ticket SHALL count as unreviewed when it is Open, has no comments, and has had no field changes since it was created.

#### Scenario: Unreviewed badge
- **WHEN** a new Open ticket has no comments or changes
- **THEN** it is marked "Unreviewed" in the list

#### Scenario: No longer unreviewed
- **WHEN** a manager changes its priority or adds a comment
- **THEN** the Unreviewed mark disappears

### Requirement: Targets explained in the UI
The UI SHALL show the ticket's target, due time and state on the detail page, with a short line explaining the target for its priority.

#### Scenario: Detail page explains the target
- **WHEN** the manager opens an overdue High priority ticket
- **THEN** the details panel shows "First response target 4h", how late it is, and "High priority tickets need a reply within 4 hours."
