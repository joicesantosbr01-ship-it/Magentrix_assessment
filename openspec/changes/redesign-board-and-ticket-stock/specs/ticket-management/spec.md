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

### Requirement: Ticket type and labels
A ticket SHALL have a type (Question, Bug, Request or Incident; Question when not given) and up to five labels. Labels SHALL be stored lower case with hyphens for spaces, de-duplicated and sorted, each up to 24 letters, digits or hyphens. Both MAY be set on create and changed afterwards; `labels` on update is the complete new set. Each change SHALL be recorded in the ticket's activity. `GET /api/tickets` SHALL filter by `type` (repeatable) and by `label`, and `GET /api/projects/{key}/labels` SHALL list the labels the project's tickets use.

#### Scenario: Add a label
- **WHEN** the manager types "Mobile App" in a ticket's label box and presses Enter
- **THEN** the ticket has the label `mobile-app`, it shows on the ticket's card, and the project suggests it for other tickets

#### Scenario: Filter by type and label
- **WHEN** the manager chooses "Incident" and the label "integrations" on the Tickets page
- **THEN** only incidents with that label are listed and the URL holds both filters

#### Scenario: Invalid label
- **WHEN** a client sends a label with characters other than letters, digits and hyphens, or more than five labels
- **THEN** the API responds 400 naming `labels` and the ticket is unchanged

### Requirement: Ticket attachments
A ticket SHALL accept up to 10 files of up to 5 MB each, of the accepted types (png, jpg, jpeg, gif, webp, pdf, txt, log, csv, md, json, docx, xlsx, zip). The API SHALL decide the content type from the file extension, keep only the file name from an uploaded path, and serve every file as a download with `X-Content-Type-Options: nosniff`. Adding or removing a file SHALL be recorded in the ticket's activity and SHALL NOT change the ticket's version. Deleting a ticket SHALL delete its files. Tickets SHALL report how many files they have.

#### Scenario: Attach a screenshot
- **WHEN** the manager drops a PNG on an open ticket
- **THEN** the file is listed with a preview, its size and who added it, the ticket's card shows a paperclip with 1, and the activity says the file was attached

#### Scenario: File type that is not accepted
- **WHEN** a client uploads `page.html`
- **THEN** the API responds 400 naming `file` and nothing is stored

#### Scenario: Remove a file
- **WHEN** the manager removes a file and confirms
- **THEN** the file is gone from the ticket and the activity says it was removed

### Requirement: Ticket story points
A ticket SHALL have an optional estimate in story points, a whole number from 1 to 100. It MAY be given when the ticket is created and SHALL be changeable and removable afterwards; `storyPoints: 0` on update removes it. Each change SHALL be recorded in the ticket's activity. Estimating a ticket SHALL NOT mark it as reviewed.

#### Scenario: Estimate a ticket
- **WHEN** the manager chooses "5 points" for a ticket that has no estimate
- **THEN** the ticket shows 5 points on its card and row, and its activity says it was estimated at 5 points

#### Scenario: Estimate out of range
- **WHEN** a client sends `storyPoints: 101`
- **THEN** the API responds 400 naming `storyPoints` and the ticket is unchanged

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
