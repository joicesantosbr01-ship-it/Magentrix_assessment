import { onBeforeUnmount, onMounted } from 'vue'
import { usePreferencesStore } from '@/stores/preferences'

export type ShortcutKey = 'n' | '/'

/** Keys typed here belong to the control, not to the page. */
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="menu"]'
/** Dialogs and the ticket panel are only in the page while open, and then the page behind is out of reach. */
const OPEN_DIALOG = '[role="dialog"], [role="alertdialog"]'

/** Single-key shortcuts of a page, active while it is shown. */
export function useShortcuts(handlers: Record<ShortcutKey, () => void>) {
  const preferences = usePreferencesStore()

  function onKeydown(event: KeyboardEvent) {
    if (!preferences.shortcutsEnabled || event.defaultPrevented || event.repeat) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key !== 'n' && key !== '/') return
    if (event.target instanceof Element && event.target.closest(TYPING)) return
    if (document.querySelector(OPEN_DIALOG)) return
    event.preventDefault() // so the key is not typed into the field it moves focus to
    handlers[key]()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
