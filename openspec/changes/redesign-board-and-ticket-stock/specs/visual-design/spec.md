# Spec Delta

## Purpose

Defines the checkable rules of the "Ticket stock" visual system, so the interface keeps one identity built around the ticket as an object and does not drift back to generic card layouts.

## ADDED Requirements

### Requirement: Palette is unchanged
The interface SHALL keep the existing violet brand scale and the existing status, priority and response-state colours. Each of those colours SHALL keep its current meaning.

#### Scenario: Status colours
- **WHEN** an Open, In progress, Resolved or Closed ticket is shown anywhere
- **THEN** it uses the same blue, amber, green or slate colour as before this change

### Requirement: Typefaces
Headings and figures SHALL use Bricolage Grotesque. All other text SHALL use Atkinson Hyperlegible Next. Inter and Space Grotesk SHALL NOT be used. Font files SHALL be served by the app itself; the app SHALL make no font requests to other sites.

#### Scenario: Offline fonts
- **WHEN** the app is loaded with every other site blocked
- **THEN** headings render in Bricolage Grotesque and text in Atkinson Hyperlegible Next

### Requirement: Only tickets are raised
Tickets (board cards, the ticket stubs of list and backlog rows, and the detail-page ticket header) and things that float above the page (dialogs, menus, toasts, a dragged card) SHALL be the only elements with a white raised surface and a shadow. Page sections SHALL sit flat on the canvas and be separated by spacing and rules.

#### Scenario: Dashboard sections
- **WHEN** a project's Tickets page is shown
- **THEN** the attention strip, quick filters and toolbar have no card background or shadow, and each ticket stub has one

### Requirement: Ticket shape
A ticket SHALL be drawn with a stub on its leading edge that carries the ticket's display key, a perforated line between stub and body, and an edge in the ticket's priority colour. Priority SHALL also be given as text or an icon with an accessible name, never by colour alone.

#### Scenario: High priority card
- **WHEN** a High priority ticket is shown as a card
- **THEN** its stub shows the display key, its edge is the High colour, and "High" is available as text to assistive technology

### Requirement: Text casing and labels
Labels and headings SHALL use sentence case. The interface SHALL NOT use all-capitals labels, and SHALL NOT place a small label above a heading that only repeats it.

#### Scenario: Column headers
- **WHEN** the board is shown
- **THEN** the headers read "Open", "In progress", "Resolved" and "Closed"

### Requirement: Motion answers an action
Animation SHALL be used only in response to something the manager did: picking up, dropping or moving a card, opening or closing a dialog, menu or toast, and showing loading. Sections SHALL NOT animate in when the page loads. With reduced motion requested, these animations SHALL be removed and the result shown at once.

#### Scenario: Reduced motion
- **WHEN** the operating system asks for reduced motion and the manager drops a card
- **THEN** the card appears in its new column without a transition

### Requirement: Contrast and focus
Text SHALL have a contrast ratio of at least 4.5:1 against its background, and interactive boundaries and focus indicators at least 3:1. Every interactive element SHALL show a visible focus indicator when reached by keyboard.

#### Scenario: Keyboard focus on a card
- **WHEN** the manager tabs to a board card
- **THEN** a focus ring in the brand colour is visible around the whole card

### Requirement: Top bar navigation
The app SHALL use a top bar holding the product name, the project switcher, the current project's Board, Backlog and Tickets tabs, and the current user. It SHALL NOT use a side navigation column.

#### Scenario: Full-width board
- **WHEN** the board is shown at 1440 px wide
- **THEN** the four columns span the page width under the top bar

### Requirement: Responsive layout
At 375 px, 768 px and 1440 px wide, every page SHALL be usable without the page scrolling sideways, and every control SHALL have a target of at least 24 by 24 px.

#### Scenario: Ticket detail on a phone
- **WHEN** the ticket detail page is shown at 375 px wide
- **THEN** the details panel is below the activity, and nothing is cut off

### Requirement: One system on every screen
The Board, Backlog, Tickets and ticket detail pages, dialogs, forms, toasts, and the empty, loading, error and not-found states SHALL all use the same typefaces, spacing scale, corner sizes and surface rules.

#### Scenario: Not-found page
- **WHEN** the manager opens a ticket that does not exist
- **THEN** the page uses the same typefaces and top bar as the project pages
