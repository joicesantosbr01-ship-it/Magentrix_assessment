import { shallowRef, type ShallowRef } from 'vue'

/**
 * When a native select's choice takes effect. On Windows, Chrome and Firefox fire `change` for every
 * arrow (or letter) key on a closed select, so acting on `change` would save each option a keyboard
 * user passes on the way to the one they want. A change that comes straight from a key press is held
 * and shown until Enter or leaving the control; Escape puts the old value back. A pick with the mouse,
 * or from the opened list, takes effect at once.
 */
export function useSelectCommit<T>(commit: (value: T) => void) {
  /** The value a keyboard user moved to but hasn't confirmed yet. */
  const held: ShallowRef<{ value: T } | null> = shallowRef(null)
  let fromKey = false
  let keyTimer: ReturnType<typeof setTimeout> | undefined

  function confirm() {
    const choice = held.value
    held.value = null
    if (choice) commit(choice.value)
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      // Enter confirms, whether the list is open (its change follows) or a value is held.
      fromKey = false
      if (!held.value) return
      event.preventDefault()
      confirm()
    } else if (event.key === 'Escape') {
      if (!held.value) return
      // Only this select's choice is cancelled, not the dialog or panel around it.
      event.preventDefault()
      event.stopPropagation()
      held.value = null
    } else if (event.key !== 'Tab') {
      // The browser fires `change` while handling this key (Firefox a moment later).
      fromKey = true
      clearTimeout(keyTimer)
      keyTimer = setTimeout(() => (fromKey = false), 50)
    }
  }

  function onChange(value: T) {
    if (fromKey) {
      held.value = { value }
    } else {
      held.value = null
      commit(value)
    }
  }

  return { held, onKeydown, onChange, onBlur: confirm, cancel: () => (held.value = null) }
}
