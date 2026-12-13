import { defineStore } from 'pinia'
import { readonly, ref } from 'vue'

export type ToastKind = 'success' | 'error' | 'warning'

export interface ToastAction {
  label: string
  run: () => void
}

export interface Toast {
  id: number
  kind: ToastKind
  message: string
  action?: ToastAction
}

export interface ShowToastOptions {
  kind?: ToastKind
  action?: ToastAction
  /** Milliseconds before it disappears; 0 keeps it until dismissed. */
  timeout?: number
  /**
   * Runs when the toast goes away without its action being used: timed out or dismissed. A pending
   * delete is sent from here, so its Undo window is exactly the toast's life; newer toasts never push it out.
   */
  onClose?: () => void
}

const DEFAULT_TIMEOUT = 5000
const MAX_VISIBLE = 4

interface Countdown {
  timer?: ReturnType<typeof setTimeout>
  /** When it will be dismissed while running; how long it has left while paused. */
  deadline: number
  remaining: number
  /** Pointer and focus each hold it; it runs again when both have left. */
  holds: number
}

/** App-wide confirmation and error messages, shown by ToastHost in an aria-live region. */
export const useToastStore = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([])
  const countdowns = new Map<number, Countdown>()
  const closers = new Map<number, () => void>()
  let nextId = 1

  function dismiss(id: number) {
    clearTimeout(countdowns.get(id)?.timer)
    countdowns.delete(id)
    toasts.value = toasts.value.filter((t) => t.id !== id)
    const onClose = closers.get(id)
    closers.delete(id)
    onClose?.()
  }

  function start(id: number, countdown: Countdown, ms: number) {
    countdown.deadline = Date.now() + ms
    countdown.timer = setTimeout(() => dismiss(id), ms)
  }

  function show(message: string, options: ShowToastOptions = {}): number {
    const id = nextId++
    const timeout = options.timeout ?? (options.kind === 'error' ? 8000 : DEFAULT_TIMEOUT)
    toasts.value = [...toasts.value, { id, message, kind: options.kind ?? 'success', action: options.action }]
    if (options.onClose) closers.set(id, options.onClose)

    // Oldest first out when too many stack up. One that still has something to send (a delete waiting for its Undo)
    // stays for its full time.
    while (toasts.value.length > MAX_VISIBLE) {
      const oldest = toasts.value.find((t) => t.id !== id && !closers.has(t.id))
      if (!oldest) break
      dismiss(oldest.id)
    }

    if (timeout > 0) {
      const countdown: Countdown = { deadline: 0, remaining: timeout, holds: 0 }
      countdowns.set(id, countdown)
      start(id, countdown, timeout)
    }
    return id
  }

  /** Stops the countdown while the pointer is over the toast or focus is in it, so Undo stays reachable. */
  function pause(id: number) {
    const countdown = countdowns.get(id)
    if (!countdown || countdown.holds++ > 0) return
    clearTimeout(countdown.timer)
    countdown.timer = undefined
    countdown.remaining = Math.max(0, countdown.deadline - Date.now())
  }

  function resume(id: number) {
    const countdown = countdowns.get(id)
    if (!countdown || countdown.holds === 0 || --countdown.holds > 0) return
    // A moment to read it again after the pointer leaves.
    start(id, countdown, Math.max(countdown.remaining, 1000))
  }

  /** Runs the toast's action (e.g. Undo) and removes it. */
  function runAction(id: number) {
    const toast = toasts.value.find((t) => t.id === id)
    closers.delete(id)
    dismiss(id)
    toast?.action?.run()
  }

  return {
    toasts: readonly(toasts),
    show,
    success: (message: string, options?: Omit<ShowToastOptions, 'kind'>) => show(message, { ...options, kind: 'success' }),
    error: (message: string, options?: Omit<ShowToastOptions, 'kind'>) => show(message, { ...options, kind: 'error' }),
    warning: (message: string, options?: Omit<ShowToastOptions, 'kind'>) => show(message, { ...options, kind: 'warning' }),
    dismiss,
    pause,
    resume,
    runAction,
  }
})
