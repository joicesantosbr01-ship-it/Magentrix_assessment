# Spec Delta

## MODIFIED Requirements

### Requirement: Dashboard summary
The system SHALL return, in one request for a given project: the number of the project's tickets in each status, the total, and the counts of unreviewed tickets, tickets past their response target, High priority tickets that are Open or In Progress, and unassigned tickets that are Open or In Progress. A request without a project or with an unknown project SHALL respond 400.

#### Scenario: Summary figures
- **WHEN** a client requests the dashboard summary for project "BILL"
- **THEN** the response contains a count for each of the four statuses, the total, and the four needs-attention counts, all counting Billing tickets only

#### Scenario: No project
- **WHEN** a client requests the summary without a project
- **THEN** the system responds 400

### Requirement: Needs-attention tiles
A project's Tickets page SHALL show four needs-attention figures in one strip: Unreviewed, Past response target, High priority open and Unassigned open, each with its count for the project and a short note. Selecting a figure SHALL filter the list to that saved view; selecting it again SHALL clear the filter. The strip SHALL NOT be drawn as separate cards.

#### Scenario: Figure filters the tickets
- **WHEN** the manager selects the Past response target figure
- **THEN** the figure is shown as selected, only overdue tickets are listed, and the matching saved-view tab is selected

#### Scenario: Zero count
- **WHEN** no ticket is past its response target
- **THEN** the figure shows 0 and is still selectable

### Requirement: Tickets by status
A project's Tickets page SHALL show the share of the project's tickets in each status as one thin proportional bar with labelled counts and an accessible text description. Selecting a status SHALL filter the list to it.

#### Scenario: Status filter from the breakdown
- **WHEN** the manager selects "Resolved 23"
- **THEN** the list shows only Resolved tickets

### Requirement: Team workload
A project's Tickets page SHALL show a row of assignee quick filters above the list: one for each team member and one for Unassigned, each with the number of the project's Open and In progress tickets and how many of them are High priority, ordered by count. Selecting one SHALL filter the list to that assignee; selecting it again SHALL clear the filter. The Board page SHALL show the same row without counts, filtering the cards.

#### Scenario: Workload figures
- **WHEN** Dana has 5 open tickets in the project, 2 of them High
- **THEN** Dana's quick filter shows 5 with "2 high"

#### Scenario: Quick filter
- **WHEN** the manager selects Dana's quick filter and then selects it again
- **THEN** only Dana's tickets are shown, and then all tickets are shown

## ADDED Requirements

### Requirement: Saved views as tabs
A project's Tickets page SHALL offer tabs for All tickets and the four saved views, each saved view with its current count for the project. Selecting a tab SHALL apply that view to the list.

#### Scenario: View tab
- **WHEN** the manager selects the Unassigned open tab
- **THEN** only the project's unassigned Open and In progress tickets are listed

## REMOVED Requirements

### Requirement: Saved views in the sidebar
**Reason**: The sidebar is replaced by a top bar so the board can use the full page width.
**Migration**: Saved views are offered as tabs on each project's Tickets page (see "Saved views as tabs"). The `view` URL parameter is unchanged.
