import { defineStore } from 'pinia'
import { shallowRef, watch } from 'vue'
import { parseViewStyle, type CustomerViewStyle } from '@/utils/customers'

const CLOSED_COLLAPSED_KEY = 'supportdesk.board.closedCollapsed'
const CUSTOMER_VIEW_KEY = 'supportdesk.customers.view'
const SHORTCUTS_KEY = 'supportdesk.shortcuts'
const PULSE_KEY = 'supportdesk.board.pulse'

/** A choice remembered in the browser; `parse` gives null for a stored value that is no longer a choice. */
function remembered<T>(key: string, fallback: T, parse: (stored: string) => T | null) {
  let initial = fallback
  try {
    const stored = localStorage.getItem(key)
    if (stored !== null) initial = parse(stored) ?? fallback
  } catch {
    // storage can be blocked; the choice then lasts until the page is reloaded
  }
  const value = shallowRef<T>(initial)
  watch(
    value,
    (next) => {
      try {
        localStorage.setItem(key, String(next))
      } catch {
        // not remembered; nothing else depends on it
      }
    },
    { flush: 'sync' },
  )
  return value
}

const yesNo = (stored: string) => stored === 'true'

/** How this manager likes the app, kept in their browser. */
export const usePreferencesStore = defineStore('preferences', () => ({
  closedCollapsed: remembered(CLOSED_COLLAPSED_KEY, false, yesNo),
  /** Single-key shortcuts can be turned off, so they never fire for someone who types by voice (WCAG 2.1.4). */
  shortcutsEnabled: remembered(SHORTCUTS_KEY, true, yesNo),
  /** The highlighted customer's cards pulse; off for someone who finds the movement tiring (WCAG 2.2.2). */
  highlightPulse: remembered(PULSE_KEY, true, yesNo),
  customerView: remembered<CustomerViewStyle>(CUSTOMER_VIEW_KEY, 'list', parseViewStyle),
}))
