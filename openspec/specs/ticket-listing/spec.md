# ticket-listing Specification

## Purpose

Lets support managers find the tickets they need in the dashboard list: filtering, text search, sorting and paging, done on the server and kept in the page URL so views can be bookmarked and shared.

## Requirements

### Requirement: List tickets with paging
The system SHALL return tickets one page at a time with the total number of matching tickets. Page size SHALL default to 25 and be limited to 100.

#### Scenario: First page
- **WHEN** a client lists tickets with no parameters
- **THEN** the response contains up to 25 tickets, the total count, the page number 1 and the page size

#### Scenario: Page size over the limit
- **WHEN** a client asks for a page size of 500
- **THEN** the system responds 400 with a problem details body

### Requirement: Filter by status and priority
The system SHALL filter tickets by one or more statuses and one or more priorities. Multiple values of the same filter SHALL match any of them; different filters SHALL all apply.

#### Scenario: Two statuses and one priority
- **WHEN** a client filters by status Open and In Progress and priority High
- **THEN** only High priority tickets that are Open or In Progress are returned

#### Scenario: Unknown filter value
- **WHEN** a client filters by status "Pending"
- **THEN** the system responds 400 naming the invalid value

### Requirement: Filter by assignee
The system SHALL filter tickets by a specific assignee or by having no assignee.

#### Scenario: Unassigned filter
- **WHEN** a client filters for unassigned tickets
- **THEN** only tickets with no assignee are returned

### Requirement: Filter by saved view
The system SHALL support the saved views Unreviewed, Past response target, High priority open, and Unassigned open, each matching the definitions in the response-targets and dashboard-overview capabilities.

#### Scenario: Past response target view
- **WHEN** a client lists tickets with the Past response target view
- **THEN** only tickets whose response-target state is overdue are returned

### Requirement: Text search
The system SHALL search ticket title, description, customer name and customer email for the given text, ignoring letter case. Search text SHALL be limited to 200 characters.

#### Scenario: Search matches customer email
- **WHEN** a client searches for "NORTHWIND"
- **THEN** tickets whose customer email contains "northwind" are returned

#### Scenario: Search as you type
- **WHEN** the manager types in the search box
- **THEN** the list updates about 300 ms after they stop typing, and results from an older search never replace results from a newer one

### Requirement: Sort tickets
The system SHALL sort by created date, last updated date, priority, status or urgency, in ascending or descending order. Priority SHALL sort by severity (High, Medium, Low), status by workflow order (Open, In Progress, Resolved, Closed), and urgency by response-target state then priority. Ties SHALL be broken by newest created first. The default SHALL be urgency.

#### Scenario: Sort by priority
- **WHEN** a client sorts by priority descending
- **THEN** all High tickets come before Medium, and Medium before Low

#### Scenario: Default order
- **WHEN** a client lists tickets without a sort
- **THEN** overdue tickets come first, then due soon, then the rest, each group ordered High to Low priority

### Requirement: List state kept in the URL
The dashboard SHALL store the current filters, search, sort and page in the URL query string and restore them from it on load.

#### Scenario: Shareable view
- **WHEN** the manager filters to High priority, searches "refund" and copies the URL
- **THEN** opening that URL in a new tab shows the same filtered, searched list

#### Scenario: Back button
- **WHEN** the manager changes a filter and then presses the browser back button
- **THEN** the previous filter is restored

### Requirement: At-a-glance list rows
Each list row SHALL show the ticket ID, title, customer, status, priority, assignee, response-target state, created date and last updated date. Status and priority SHALL each be distinguishable without relying on colour alone.

#### Scenario: Priority readable without colour
- **WHEN** the list is viewed in greyscale
- **THEN** each priority can still be told apart by its label and bar indicator

### Requirement: Loading, empty and error states
The list SHALL show skeleton rows while loading, an empty state with a Clear all filters action when nothing matches, and an error state with Try again when the request fails, keeping the current filters.

#### Scenario: No matches
- **WHEN** the filters match no tickets
- **THEN** the list shows "No tickets match these filters" and a Clear all filters button

#### Scenario: Server unavailable
- **WHEN** the list request fails
- **THEN** the list shows "Couldn't load tickets" with Try again, and the filters stay as they were
