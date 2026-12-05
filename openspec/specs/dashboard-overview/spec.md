# dashboard-overview Specification

## Purpose

Gives support managers a morning overview that answers "what needs me now?": needs-attention counts, tickets by status, team workload and saved views, each leading straight to the matching tickets.

## Requirements

### Requirement: Dashboard summary
The system SHALL return, in one request: the number of tickets in each status, the total, and the counts of unreviewed tickets, tickets past their response target, High priority tickets that are Open or In Progress, and unassigned tickets that are Open or In Progress.

#### Scenario: Summary figures
- **WHEN** a client requests the dashboard summary
- **THEN** the response contains a count for each of the four statuses, the total, and the four needs-attention counts

### Requirement: Needs-attention tiles
The dashboard SHALL show four tiles: Unreviewed, Past response target, High priority open and Unassigned, each with its count and a one-line note. Selecting a tile SHALL filter the ticket list to that saved view; selecting it again SHALL clear the filter.

#### Scenario: Tile filters the list
- **WHEN** the manager selects the Past response target tile
- **THEN** the tile is shown as selected, the list shows only overdue tickets, and a "Showing view: Past response target · Clear" bar appears above it

### Requirement: Tickets by status
The dashboard SHALL show the share of tickets in each status as a bar and as labelled counts. Selecting a status SHALL filter the list to it.

#### Scenario: Status filter from the breakdown
- **WHEN** the manager selects "Resolved 23"
- **THEN** the list shows only Resolved tickets

### Requirement: Team workload
The dashboard SHALL show, for each assignee and for Unassigned, the number of Open and In Progress tickets and how many of them are High priority, ordered by count.

#### Scenario: Workload figures
- **WHEN** Dana has 5 open tickets, 2 of them High
- **THEN** Dana's row shows 5 with "2 high"

### Requirement: Saved views in the sidebar
The sidebar SHALL list the four saved views with their current counts, and selecting one SHALL apply it to the list.

#### Scenario: Sidebar view
- **WHEN** the manager selects Unassigned in the sidebar
- **THEN** the list shows only unassigned open tickets

### Requirement: Summary stays current
The summary figures SHALL refresh after any ticket is created, updated or deleted in the app, and when the manager selects Refresh.

#### Scenario: Counts follow an inline change
- **WHEN** the manager changes an Open ticket to Resolved from the list
- **THEN** the Open count goes down by one and the Resolved count goes up by one without a page reload
