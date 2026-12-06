/** Types mirroring backend/Contracts for projects and sprints. */

export interface Project {
  id: number
  /** 2–6 capital letters, used in ticket keys (BILL-12) and URLs. */
  key: string
  name: string
  /** Open + In progress tickets. */
  activeTickets: number
  activeSprintName: string | null
  createdAt: string
}

export interface CreateProjectInput {
  name: string
  key: string
}

/** A customer of a project, known by email. Name and email are as written on their newest ticket. */
export interface CustomerSummary {
  name: string
  email: string
  ticketCount: number
  /** Open + In progress tickets. */
  activeCount: number
}

export type SprintState = 'Planned' | 'Active' | 'Completed'

export interface Sprint {
  id: number
  projectKey: string
  name: string
  goal: string | null
  /** ISO dates without a time (2026-12-05). */
  startDate: string | null
  endDate: string | null
  state: SprintState
  total: number
  /** Resolved + Closed tickets. */
  done: number
  /** Story points of every ticket in the sprint, and of the done ones. Tickets without an estimate count as 0. */
  totalPoints: number
  donePoints: number
  createdAt: string
  completedAt: string | null
}

/** One day of a started sprint. Day 0 is the start; day N is the end of the Nth day. */
export interface BurndownDay {
  day: number
  /** ISO date: the sprint's first day for day 0, otherwise the day that ended. */
  date: string
  /** null for days that have not begun. */
  remainingPoints: number | null
  remainingTickets: number | null
}

export interface SprintBurndown {
  sprintId: number
  name: string
  startDate: string
  endDate: string
  totalTickets: number
  totalPoints: number
  unestimatedTickets: number
  days: BurndownDay[]
}

export interface SprintInput {
  name?: string
  goal?: string
  startDate?: string
  endDate?: string
  /** Updates only: remove the date (a planned sprint's; an active sprint needs both). */
  clearStartDate?: boolean
  clearEndDate?: boolean
}

export interface CompleteSprintResult {
  sprint: Sprint
  movedTickets: number
  movedTo: string
}

/** The three pages every project has. */
export type ProjectPage = 'board' | 'backlog' | 'tickets'
export const PROJECT_PAGES: readonly ProjectPage[] = ['board', 'backlog', 'tickets']
