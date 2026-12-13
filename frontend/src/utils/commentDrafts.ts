import { reactive } from 'vue'

/**
 * Unsent comments by ticket, for as long as the app is open: closing the panel or moving to another
 * ticket keeps a half-written note with its own ticket instead of losing it or posting it elsewhere.
 */
export const commentDrafts = reactive(new Map<number, string>())
