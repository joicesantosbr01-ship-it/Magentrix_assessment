import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useTicketQueue } from '@/composables/useTicketQueue'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'

/** A queue over a list the test can change, with a ticket it can open. */
function setUp(initialList: number[], initialId: number | null) {
  const listed = shallowRef<readonly number[]>(initialList)
  const openId = shallowRef(initialId)
  const queue = effectScope().run(() =>
    useTicketQueue(
      () => openId.value,
      () => listed.value,
    ),
  )!
  return { listed, openId, queue }
}

beforeEach(() => setActivePinia(createPinia()))

describe('useTicketQueue', () => {
  it('says where the open ticket stands and what is on either side', async () => {
    const { openId, queue } = setUp([4, 5, 6], 4)
    expect(queue.value).toEqual({ position: 1, total: 3, previousId: null, nextId: 5 })

    openId.value = 6
    await nextTick()
    expect(queue.value).toEqual({ position: 3, total: 3, previousId: 5, nextId: null })
  })

  it('keeps the queue as it was while the list behind reloads without a resolved ticket', async () => {
    const { listed, openId, queue } = setUp([4, 5, 6], 4)

    listed.value = [5, 6]
    await nextTick()
    expect(queue.value).toMatchObject({ position: 1, total: 3, nextId: 5 })

    openId.value = 5
    await nextTick()
    expect(queue.value).toMatchObject({ position: 2, total: 3, previousId: 4 })
  })

  it('picks the list up when it arrives after the panel opened', async () => {
    const { listed, queue } = setUp([], 5)
    expect(queue.value).toBeNull()

    listed.value = [5, 6]
    await nextTick()

    expect(queue.value).toMatchObject({ position: 1, total: 2 })
  })

  it('offers nothing for a ticket that is not listed, or once the panel closes', async () => {
    const { openId, queue } = setUp([4, 5], 4)

    openId.value = 99
    await nextTick()
    expect(queue.value).toBeNull()

    openId.value = null
    await nextTick()
    expect(queue.value).toBeNull()
  })

  it('skips a ticket waiting out its delete Undo window', () => {
    vi.useFakeTimers()
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 5 }))
    const { queue } = setUp([4, 5, 6], 4)

    tickets.deleteTicket(5)

    expect(queue.value).toEqual({ position: 1, total: 2, previousId: null, nextId: 6 })
    vi.useRealTimers()
  })
})
