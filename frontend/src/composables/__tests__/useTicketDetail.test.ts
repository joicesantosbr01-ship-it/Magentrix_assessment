import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { ticketsApi } from '@/api/tickets'
import { useTicketsStore } from '@/stores/tickets'
import { useTicketDetail } from '../useTicketDetail'
import { makeTicket } from '@/test/factories'
import type { ActivityItem } from '@/types/ticket'

function history(ticketId: number): ActivityItem[] {
  return [{ kind: 'comment', id: ticketId, author: 'Alex Morgan', createdAt: '2026-12-05T09:00:00Z', text: `Note on ticket ${ticketId}` }]
}

/** A promise the test settles by hand, so it decides in which order the server answers. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

describe('useTicketDetail: the timeline follows the ticket shown', () => {
  it('ignores a timeline reload started for the previous ticket when the panel has moved on', async () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1 }))
    store.upsert(makeTicket({ id: 2 }))
    vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id }))
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 1, title: 'Edited', version: 2 }))

    const afterSave = deferred<ActivityItem[]>()
    const activity = vi.spyOn(ticketsApi, 'activity')
    activity.mockResolvedValueOnce(history(1)) // opening ticket 1
    activity.mockReturnValueOnce(afterSave.promise) // the reload after saving ticket 1
    activity.mockResolvedValueOnce(history(2)) // opening ticket 2

    const shown = ref(1)
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => shown.value))!
    await flushPromises()
    expect(detail.activity.value).toEqual(history(1))

    await detail.update({ title: 'Edited' })
    shown.value = 2 // the manager opens another ticket before the reload returns
    await nextTick()
    await flushPromises()
    expect(detail.activity.value).toEqual(history(2))

    afterSave.resolve(history(1)) // the slow answer for ticket 1 arrives last
    await flushPromises()

    expect(detail.activity.value).toEqual(history(2))
    expect(detail.activityState.value).toBe('ready')
    scope.stop()
  })

  it('does not let a failed reload for the previous ticket flag an error on the new one', async () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1 }))
    store.upsert(makeTicket({ id: 2 }))
    vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id }))
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 1, title: 'Edited', version: 2 }))

    let fail!: (reason: unknown) => void
    const activity = vi.spyOn(ticketsApi, 'activity')
    activity.mockResolvedValueOnce(history(1))
    activity.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    activity.mockResolvedValueOnce(history(2))

    const shown = ref(1)
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => shown.value))!
    await flushPromises()
    await detail.update({ title: 'Edited' })
    shown.value = 2
    await nextTick()
    await flushPromises()

    fail(new Error('late failure'))
    await flushPromises()

    expect(detail.activityState.value).toBe('ready')
    expect(detail.activity.value).toEqual(history(2))
    scope.stop()
  })
})
