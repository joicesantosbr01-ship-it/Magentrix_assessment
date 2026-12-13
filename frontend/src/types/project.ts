/** Types mirroring backend/Contracts for projects. */

export interface Project {
  id: number
  /** 2–6 capital letters, used in ticket keys (BILL-12) and URLs. */
  key: string
  name: string
  /** Open + In progress tickets. */
  activeTickets: number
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

/**
 * The key of the view that is no project but all of them: the Board and Tickets pages then show every ticket.
 * The server keeps it from being used as a project key.
 */
export const ALL_PROJECTS_KEY = 'ALL'

export function isAllProjects(key: string | null | undefined): boolean {
  return key?.toUpperCase() === ALL_PROJECTS_KEY
}

/** The `project` the API is asked for: none for the all-projects view, so every ticket counts. */
export function apiProjectKey(key: string | null | undefined): string | null {
  return key && !isAllProjects(key) ? key : null
}

/** The two pages every project has. */
export type ProjectPage = 'board' | 'tickets'
export const PROJECT_PAGES: readonly ProjectPage[] = ['board', 'tickets']
