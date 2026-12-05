import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useToastStore } from '../toasts'

describe('toast store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('dismisses a success toast after 5 seconds', () => {
    const toasts = useToastStore()
    toasts.success('Ticket saved')

    vi.advanceTimersByTime(4999)
    expect(toasts.toasts).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(toasts.toasts).toHaveLength(0)
  })

  it('keeps errors on screen longer', () => {
    const toasts = useToastStore()
    toasts.error('Could not save')

    vi.advanceTimersByTime(5000)
    expect(toasts.toasts).toHaveLength(1)
    vi.advanceTimersByTime(3000)
    expect(toasts.toasts).toHaveLength(0)
  })

  it('runs the action once and removes the toast', () => {
    const toasts = useToastStore()
    const undo = vi.fn()
    const id = toasts.success('Deleted', { action: { label: 'Undo', run: undo } })

    toasts.runAction(id)
    toasts.runAction(id)

    expect(undo).toHaveBeenCalledTimes(1)
    expect(toasts.toasts).toHaveLength(0)
  })

  it('shows at most four toasts, dropping the oldest', () => {
    const toasts = useToastStore()
    for (let i = 1; i <= 5; i++) toasts.success(`Toast ${i}`)

    expect(toasts.toasts.map((t) => t.message)).toEqual(['Toast 2', 'Toast 3', 'Toast 4', 'Toast 5'])
  })
})
