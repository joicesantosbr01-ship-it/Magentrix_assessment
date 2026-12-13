import { nextTick, onBeforeUnmount, watch } from 'vue'
import { lockScroll } from '@/utils/scrollLock'

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** The controls inside `container` that Tab can reach, in page order. */
export function focusableIn(container: HTMLElement | null): HTMLElement[] {
  return container ? Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)) : []
}

/**
 * Keeps Tab inside a modal: from the last control it goes on to the buttons of any message on screen (Undo, Reload),
 * which sit outside the modal and would otherwise be out of reach, and from there back to the first. Shift+Tab goes
 * the same way round. Call it from the keydown handler of the modal and of the messages.
 */
export function trapTab(event: KeyboardEvent, container: HTMLElement | null): void {
  if (event.key !== 'Tab') return
  const inside = focusableIn(container)
  const messages = focusableIn(document.querySelector<HTMLElement>('[data-toasts]'))
  const items = [...inside, ...messages]
  if (items.length === 0) return
  const active = document.activeElement
  const at = items.indexOf(active as HTMLElement)
  const step = event.shiftKey ? -1 : 1
  let next: HTMLElement | undefined
  if (at === -1) {
    // On the panel itself: Shift+Tab goes to the end. Forward, the browser finds the first control by itself.
    if (event.shiftKey && active === container) next = items[items.length - 1]
  } else {
    // The browser moves correctly within the panel and within the messages; only the edges need help.
    const edge = event.shiftKey ? at === 0 || at === inside.length : at === inside.length - 1 || at === items.length - 1
    if (edge) next = items[(at + step + items.length) % items.length]
  }
  if (!next) return
  event.preventDefault()
  next.focus()
}

export interface ModalFocusOptions {
  /** The element to focus when the modal opens; the panel itself when this is left out or returns nothing. */
  initialFocus?: (panel: HTMLElement | null) => HTMLElement | null | undefined
  /** Called after focus went back to what opened the modal (null when nothing had focus). */
  restored?: (target: HTMLElement | null) => void
}

/**
 * What every modal does around opening and closing: remember what had focus, lock the page behind from scrolling,
 * move focus in, and on close (or when the modal is removed while open) unlock the page and give focus back.
 * A modal that starts closed has nothing to give back, and must not unlock a modal that is open behind it.
 */
export function useModalFocus(open: () => boolean, panel: { readonly value: HTMLElement | null }, options: ModalFocusOptions = {}): void {
  let returnFocusTo: HTMLElement | null = null
  let unlockScroll: (() => void) | null = null

  function release() {
    unlockScroll?.()
    unlockScroll = null
    const target = returnFocusTo
    returnFocusTo = null
    target?.focus()
    options.restored?.(target)
  }

  watch(
    open,
    async (isOpen, wasOpen) => {
      if (isOpen) {
        returnFocusTo = document.activeElement as HTMLElement | null
        unlockScroll ??= lockScroll()
        await nextTick()
        ;(options.initialFocus?.(panel.value) ?? panel.value)?.focus()
      } else if (wasOpen) {
        release()
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (open()) release()
  })
}
