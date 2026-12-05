/**
 * The signed-in user. There is no authentication in this assessment (see README), so this mirrors
 * the backend's MockCurrentUser and is only used for display ("Posting as …", greetings).
 */
export const CURRENT_USER = {
  name: 'Alex Morgan',
  firstName: 'Alex',
  role: 'Support manager',
  initials: 'AM',
} as const

/** How long a deleted ticket can be restored with Undo before the delete is sent. */
export const UNDO_WINDOW_MS = 5000
