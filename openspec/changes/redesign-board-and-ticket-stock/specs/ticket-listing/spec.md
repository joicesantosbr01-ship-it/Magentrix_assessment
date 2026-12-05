# Spec Delta

## ADDED Requirements

### Requirement: Filter by project
The system SHALL filter tickets by project key. The app SHALL always list tickets of the current project only.

#### Scenario: Project filter
- **WHEN** a client lists tickets with project "BILL"
- **THEN** only Billing tickets are returned and the total counts only them

#### Scenario: Unknown project
- **WHEN** a client lists tickets with project "NOPE"
- **THEN** the system responds 400 naming the invalid value

### Requirement: Filter by sprint
The system SHALL filter tickets by a sprint ID, by the project's active sprint, or by having no sprint (the backlog). Filtering by the active sprint in a project that has none SHALL return no tickets.

#### Scenario: Active sprint
- **WHEN** a client lists tickets of a project with the active-sprint filter
- **THEN** only tickets in that project's Active sprint are returned

#### Scenario: Backlog
- **WHEN** a client lists tickets with the no-sprint filter
- **THEN** only tickets without a sprint are returned

### Requirement: Tickets page of a project
Each project SHALL have a Tickets page showing the ticket list with all its existing search, filters, sorting and paging, plus a sprint filter (Any sprint, Active sprint, Backlog, or a named sprint) and a Sprint column. The sprint filter SHALL be kept in the URL with the other list state.

#### Scenario: Shared link
- **WHEN** someone opens `/projects/BILL/tickets?sprint=none&priority=High`
- **THEN** the Billing list shows only High priority backlog tickets

#### Scenario: Sprint column
- **WHEN** a ticket is in "Sprint 3"
- **THEN** its row shows "Sprint 3", and a backlog ticket's row shows "Backlog"
