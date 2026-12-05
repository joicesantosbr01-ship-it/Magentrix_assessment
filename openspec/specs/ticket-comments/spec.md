# ticket-comments Specification

## Purpose

Lets support managers discuss a ticket by adding comments that record the text, the author and when it was written.

## Requirements

### Requirement: Add a comment
The system SHALL add a comment to an existing ticket with its text, the current user as author, and the current time as timestamp. Comment text SHALL be 1 to 2000 characters after trimming whitespace. Adding a comment SHALL update the ticket's last updated date.

#### Scenario: Comment added
- **WHEN** a client posts a valid comment to a ticket
- **THEN** the system responds 201 Created with the comment's ID, text, author and timestamp

#### Scenario: Empty comment rejected
- **WHEN** a client posts a comment containing only spaces
- **THEN** the system responds 400 with a problem details body

#### Scenario: Comment on unknown ticket
- **WHEN** a client posts a comment to a ticket ID that does not exist
- **THEN** the system responds 404

### Requirement: List a ticket's comments
The system SHALL return a ticket's comments oldest first, each with text, author and timestamp.

#### Scenario: Comments in order
- **WHEN** a client requests the comments of a ticket with three comments
- **THEN** all three are returned, oldest first

### Requirement: Comment composer
The ticket detail page SHALL provide a comment box that shows who will be the author, counts remaining characters, disables posting while the text is empty, and clears after a successful post.

#### Scenario: Post a comment from the detail page
- **WHEN** the manager types a comment and selects Post comment
- **THEN** the comment appears at the end of the activity timeline with their name and "Just now", and the box is cleared

#### Scenario: Post fails
- **WHEN** posting a comment fails
- **THEN** the typed text stays in the box and an error toast is shown

### Requirement: Comment text is shown as plain text
Comment text SHALL be displayed exactly as written, never interpreted as HTML, with line breaks preserved.

#### Scenario: HTML in a comment
- **WHEN** a comment containing `<script>` is displayed
- **THEN** the characters are shown literally and nothing is executed
