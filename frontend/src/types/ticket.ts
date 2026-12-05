export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed'
export type TicketPriority = 'Low' | 'Medium' | 'High'

export interface Ticket {
  id: number
  title: string
  description: string
  status: TicketStatus
  priority: TicketPriority
  customerName: string
  customerEmail: string
  createdAt: string
  updatedAt: string
}

export interface TicketComment {
  id: number
  ticketId: number
  author: string
  text: string
  createdAt: string
}
