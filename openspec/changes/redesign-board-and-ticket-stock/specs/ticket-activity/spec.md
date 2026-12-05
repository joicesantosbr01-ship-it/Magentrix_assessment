# Spec Delta

## ADDED Requirements

### Requirement: Record sprint changes
The system SHALL record an activity event whenever a ticket's sprint changes, with the previous and new sprint names (or "Backlog"), who did it and when. This SHALL include tickets moved when a sprint is completed or a planned sprint is deleted. The timeline SHALL describe the event in words.

#### Scenario: Added to a sprint
- **WHEN** Alex moves a backlog ticket into "Sprint 3"
- **THEN** the ticket's timeline shows "Alex Morgan moved this from Backlog to Sprint 3"

#### Scenario: Moved by completing a sprint
- **WHEN** a sprint is completed and its 3 unfinished tickets go to the backlog
- **THEN** each of the 3 tickets has an event from that sprint to Backlog, and each ticket's version went up by one
