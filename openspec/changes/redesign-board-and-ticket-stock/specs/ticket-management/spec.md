# Spec Delta

## ADDED Requirements

### Requirement: Ticket belongs to a project
Each ticket SHALL belong to exactly one project, given by project key when the ticket is created. The project SHALL NOT change afterwards. Each ticket SHALL be returned with its project key and a display key made of the project key, a hyphen and the ticket's numeric ID (for example `BILL-12`). The numeric ID SHALL remain the identifier used in API paths.

#### Scenario: Create in a project
- **WHEN** a client creates a ticket with project key "BILL" and it gets ID 61
- **THEN** the response is 201 and includes project key "BILL" and display key "BILL-61"

#### Scenario: Missing project
- **WHEN** a client creates a ticket without a project key
- **THEN** the system responds 400 naming the project key

#### Scenario: Unknown project
- **WHEN** a client creates a ticket with project key "NOPE"
- **THEN** the system responds 400 saying the project does not exist

#### Scenario: Try to change project
- **WHEN** a client sends a project key in an update
- **THEN** the project is unchanged

### Requirement: Ticket sprint
Each ticket SHALL have an optional sprint and be returned with the sprint's ID and name, or none. A ticket SHALL be creatable directly into a Planned or Active sprint of its project. An update SHALL be able to set the sprint or clear it (moving the ticket to the backlog), under the same version check as any other update.

#### Scenario: Move to a sprint
- **WHEN** a client updates a backlog ticket with a sprint ID and the current version
- **THEN** the ticket is returned with that sprint and its version goes up by one

#### Scenario: Move to the backlog
- **WHEN** a client updates a ticket to have no sprint
- **THEN** the ticket is returned with no sprint

#### Scenario: Stale version
- **WHEN** a client changes a ticket's sprint with an out-of-date version
- **THEN** the system responds 409 and the sprint is unchanged

### Requirement: Create a ticket in the current project
In the app, New ticket SHALL create the ticket in the current project. When opened from the Board, the dialog SHALL offer "Add to active sprint", selected by default; elsewhere new tickets go to the backlog unless the manager chooses a sprint.

#### Scenario: New ticket from the board
- **WHEN** the manager creates a ticket from the Board and leaves "Add to active sprint" selected
- **THEN** the ticket appears in the board's Open column

### Requirement: Ticket links show the project
The ticket detail page SHALL show the ticket's display key and a link back to its project. Opening a ticket SHALL make its project the current project.

#### Scenario: Open a ticket link
- **WHEN** someone opens the link of ticket TECH-40 while Billing was the last project used
- **THEN** the ticket page shows TECH-40 and the top bar shows Technical as the current project
