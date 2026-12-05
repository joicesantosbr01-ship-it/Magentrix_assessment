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
}

const DEFAULT_TIMEOUT = 5000
const MAX_VISIBLE = 4

/** App-wide confirmation and error messages, shown by ToastHost in an aria-live region. */
export const useToastStore = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([])
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  let nextId = 1

  function dismiss(id: number) {
    clearTimeout(timers.get(id))
    timers.delete(id)
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function show(message: string, options: ShowToastOptions = {}): number {
    const id = nextId++
    const timeout = options.timeout ?? (options.kind === 'error' ? 8000 : DEFAULT_TIMEOUT)
    toasts.value = [...toasts.value, { id, message, kind: options.kind ?? 'success', action: options.action }]

    // Oldest first out when too many stack up.
    while (toasts.value.length > MAX_VISIBLE) dismiss(toasts.value[0].id)

    if (timeout > 0) timers.set(id, setTimeout(() => dismiss(id), timeout))
    return id
  }

  /** Runs the toast's action (e.g. Undo) and removes it. */
  function runAction(id: number) {
    const toast = toasts.value.find((t) => t.id === id)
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
    runAction,
  }
})
