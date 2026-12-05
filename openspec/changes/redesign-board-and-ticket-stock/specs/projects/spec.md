# Spec Delta

## Purpose

Lets a support team keep separate streams of work (for example billing, technical and account tickets) in separate projects, each with its own tickets, sprints, board and figures.

## ADDED Requirements

### Requirement: Project record
Each project SHALL have a name of 3 to 60 characters and a key of 2 to 6 capital letters. Keys SHALL be unique. A project's key SHALL NOT change after it is created.

#### Scenario: Duplicate key
- **WHEN** a client creates a project with the key of an existing project
- **THEN** the system responds 409 and says the key is already in use

#### Scenario: Invalid key
- **WHEN** a client creates a project with the key "b1"
- **THEN** the system responds 400 naming the key field

### Requirement: List projects
The system SHALL return all projects ordered by name, each with its key, name, the number of Open and In progress tickets, and the name of its active sprint if it has one.

#### Scenario: Project list
- **WHEN** a client lists projects
- **THEN** each project is returned with its active-ticket count and active sprint name or none

### Requirement: Create a project
The system SHALL create a project from a name and a key and respond 201 with the project. In the app, the project switcher SHALL offer "New project"; the key field SHALL be suggested from the name and remain editable; after creation the app SHALL open the new project's Backlog page.

#### Scenario: Create from the switcher
- **WHEN** the manager chooses New project, enters "Onboarding" and accepts the suggested key "ONB"
- **THEN** the project is created, selected, and its empty Backlog page is shown

### Requirement: Get a project
The system SHALL return one project by its key and respond 404 for an unknown key. Keys in URLs SHALL match regardless of letter case.

#### Scenario: Unknown project in the URL
- **WHEN** someone opens `/projects/NOPE/board`
- **THEN** the app shows "Project not found" with a link to the project list

### Requirement: Select a project
The top bar SHALL show the current project and a switcher listing all projects. Choosing a project SHALL open the same page (Board, Backlog or Tickets) in that project. Opening `/` SHALL go to the Board of the project the manager used last, or of the first project by name if there is none.

#### Scenario: Switch project
- **WHEN** the manager is on the Billing Backlog and chooses Technical in the switcher
- **THEN** the Technical Backlog is shown

#### Scenario: Return visit
- **WHEN** the manager last used Technical, closes the tab and opens `/`
- **THEN** the Technical Board is shown

### Requirement: Everything is scoped to the current project
The Board, Backlog and Tickets pages, the needs-attention figures, the status bar, the assignee quick filters and the saved-view counts SHALL include only tickets of the current project. Filters SHALL be cleared when the project changes.

#### Scenario: Figures per project
- **WHEN** Billing has 3 unreviewed tickets and Technical has 5
- **THEN** the Unreviewed figure shows 3 in Billing and 5 in Technical

### Requirement: Seeded projects
On first start the system SHALL create three projects with realistic tickets. At least one SHALL have an active sprint, a planned sprint and a completed sprint, and one SHALL have no active sprint.

#### Scenario: First run
- **WHEN** the app is started with no database
- **THEN** three projects are listed and the first one's board shows its active sprint
