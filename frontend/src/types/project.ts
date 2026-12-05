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
  createdAt: string
  completedAt: string | null
}

export interface SprintInput {
  name?: string
  goal?: string
  startDate?: string
  endDate?: string
}

export interface CompleteSprintResult {
  sprint: Sprint
  movedTickets: number
  movedTo: string
}

/** The three pages every project has. */
export type ProjectPage = 'board' | 'backlog' | 'tickets'
export const PROJECT_PAGES: readonly ProjectPage[] = ['board', 'backlog', 'tickets']
