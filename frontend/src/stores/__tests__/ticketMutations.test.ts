import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { UNDO_WINDOW_MS } from '@/config'
import { DEFAULT_LIST_QUERY } from '@/composables/useListQuery'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Ticket, UpdateTicketInput } from '@/types/ticket'

async function storeWithList(...ids: number[]) {
  vi.spyOn(ticketsApi, 'list').mockResolvedValue({
    items: ids.map((id) => makeTicket({ id, version: 3 })),
    totalCount: ids.length,
    page: 1,
    pageSize: 25,
  })
  const store = useTicketsStore()
  await store.fetchList({ ...DEFAULT_LIST_QUERY })
  return store
}

beforeEach(() => setActivePinia(createPinia()))

describe('tickets store: updateTicket', () => {
  it('shows the change at once and then keeps the server copy', async () => {
    const store = await storeWithList(1)
    let resolve!: (t: ReturnType<typeof makeTicket>) => void
    const update = vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise((r) => (resolve = r)))

    const pending = store.updateTicket(1, { status: 'InProgress' }, { successMessage: 'Marked In progress' })
    expect(store.byId[1].status).toBe('InProgress')
    expect(store.isSaving(1)).toBe(true)
    expect(update).toHaveBeenCalledWith(1, { status: 'InProgress' }, 3)

    resolve(makeTicket({ id: 1, status: 'InProgress', version: 4, responseState: 'Met', responseLabel: 'Met' }))
    expect(await pending).toMatchObject({ ok: true })
    expect(store.byId[1]).toMatchObject({ version: 4, responseLabel: 'Met' })
    expect(store.isSaving(1)).toBe(false)
    expect(store.revision).toBe(1)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'success', message: 'Marked In progress' })
  })

  it('restores the previous value and explains when the save fails', async () => {
    const store = await storeWithList(1)
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1, version: 3 }))

    const result = await store.updateTicket(1, { priority: 'High', assignee: 'Dana Lee' })
    expect(result.ok).toBe(false)
    expect(store.byId[1]).toMatchObject({ priority: 'Medium', assignee: null })
    expect(store.revision).toBe(0)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('undone') })
  })

  it('on 409 rolls back and offers to reload the latest version', async () => {
    const store = await storeWithList(1)
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(409, 'This ticket was changed by someone else', undefined, {}, 'stale_version'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1, title: 'Edited elsewhere', version: 5 }))

    await store.updateTicket(1, { status: 'Resolved' })
    expect(store.byId[1].status).toBe('Open')
    const toasts = useToastStore()
    const toast = toasts.toasts.at(-1)!
    expect(toast).toMatchObject({ kind: 'warning', action: { label: 'Reload' } })

    toasts.runAction(toast.id)
    await vi.waitFor(() => expect(store.byId[1]).toMatchObject({ title: 'Edited elsewhere', version: 5 }))
  })

  it('maps an empty assignee to unassigned in the optimistic copy', async () => {
    const store = await storeWithList(1)
    store.upsert(makeTicket({ id: 1, assignee: 'Sam Patel', version: 3 }))
    vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise(() => {}))
    void store.updateTicket(1, { assignee: '' })
    expect(store.byId[1].assignee).toBeNull()
  })

  it('refuses a second change while the first is still saving', async () => {
    const store = await storeWithList(1)
    const update = vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise(() => {}))
    void store.updateTicket(1, { status: 'InProgress' })
    const second = await store.updateTicket(1, { status: 'Resolved' })
    expect(second.ok).toBe(false)
    expect(update).toHaveBeenCalledOnce()
    expect(store.byId[1].status).toBe('InProgress')
  })
})

describe('tickets store: a save with no clear answer', () => {
  async function failedSave(failure: ApiError, stored: Ticket | ApiError, changes: UpdateTicketInput = { status: 'Resolved' }) {
    const store = await storeWithList(1)
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(failure)
    const get = vi.spyOn(ticketsApi, 'get')
    if (stored instanceof ApiError) get.mockRejectedValue(stored)
    else get.mockResolvedValue(stored)
    const result = await store.updateTicket(1, changes, { successMessage: 'Marked Resolved' })
    return { store, result, get, toast: useToastStore().toasts.at(-1)! }
  }

  const lost = new ApiError(0, 'Network error')

  it.each([lost, new ApiError(500, 'Server error')])('counts it as saved when the server holds the change ($status)', async (failure) => {
    const { store, result, toast } = await failedSave(failure, makeTicket({ id: 1, status: 'Resolved', version: 4 }))

    expect(result).toMatchObject({ ok: true })
    expect(store.byId[1]).toMatchObject({ status: 'Resolved', version: 4 })
    expect(store.revision).toBe(1)
    expect(store.isSaving(1)).toBe(false)
    expect(toast).toMatchObject({ kind: 'success', message: 'Marked Resolved' })
  })

  it('compares text, labels and an empty assignee the way the server stores them', async () => {
    const stored = makeTicket({ id: 1, version: 4, title: 'New title', labels: ['api', 'billing'], assignee: null })

    const { result } = await failedSave(lost, stored, { title: '  New title ', labels: ['billing', 'api'], assignee: '' })

    expect(result).toMatchObject({ ok: true })
  })

  it("shows the server's copy and says to check it when the ticket moved on without this change", async () => {
    const { store, result, toast } = await failedSave(lost, makeTicket({ id: 1, status: 'Closed', version: 4 }))

    expect(result.ok).toBe(false)
    expect(store.byId[1]).toMatchObject({ status: 'Closed', version: 4 })
    expect(store.revision).toBe(1)
    expect(toast).toMatchObject({ kind: 'warning', message: expect.stringContaining('changed while saving') })
  })

  it('says it cannot confirm the save when the server is still out of reach, and offers to reload', async () => {
    const { store, result, get, toast } = await failedSave(lost, lost)

    expect(result.ok).toBe(false)
    expect(store.byId[1].status).toBe('Open')
    expect(store.isSaving(1)).toBe(false)
    expect(toast).toMatchObject({ kind: 'warning', message: expect.stringContaining("Couldn't confirm"), action: { label: 'Reload' } })

    get.mockResolvedValue(makeTicket({ id: 1, status: 'Resolved', version: 4 }))
    useToastStore().runAction(toast.id)
    await vi.waitFor(() => expect(store.byId[1].status).toBe('Resolved'))
  })

  it('forgets a ticket that turns out to be gone', async () => {
    const { store, toast } = await failedSave(lost, new ApiError(404, 'Not found'))

    expect(store.byId[1]).toBeUndefined()
    expect(toast.message).toContain('no longer exists')
  })

  it('does not ask again when the server clearly refused', async () => {
    const { get } = await failedSave(new ApiError(400, 'Bad request'), makeTicket({ id: 1 }))

    expect(get).not.toHaveBeenCalled()
  })
})

describe('tickets store: deleteTicket with undo', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('hides the ticket at once and sends DELETE only after the undo window', async () => {
    const store = await storeWithList(1, 2, 3)
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(2)
    expect(store.list.map((t) => t.id)).toEqual([1, 3])
    expect(store.total).toBe(2)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ message: 'SUP-2 deleted', action: { label: 'Undo' } })

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS - 1)
    expect(del).not.toHaveBeenCalled()

    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({
      items: [makeTicket({ id: 1 }), makeTicket({ id: 3 })],
      totalCount: 2,
      page: 1,
      pageSize: 25,
    })
    await vi.advanceTimersByTimeAsync(1)
    expect(del).toHaveBeenCalledWith(2, { keepalive: false })
    expect(store.byId[2]).toBeUndefined()
    expect(store.revision).toBe(1)
    // The list page refills itself on the revision bump (TicketsView); the store doesn't send a second request.
    expect(list).not.toHaveBeenCalled()
  })

  it('Undo puts the ticket back in its place and never sends DELETE', async () => {
    const store = await storeWithList(1, 2, 3)
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(2)
    const toasts = useToastStore()
    toasts.runAction(toasts.toasts.find((t) => t.action?.label === 'Undo')!.id)
    expect(store.list.map((t) => t.id)).toEqual([1, 2, 3])
    expect(store.total).toBe(3)

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2)
    expect(del).not.toHaveBeenCalled()
  })

  it('flushes pending deletes immediately with keepalive', async () => {
    const store = await storeWithList(1, 2)
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(1)
    await store.flushPendingDeletes()
    expect(del).toHaveBeenCalledWith(1, { keepalive: true })
    expect(store.isPendingDelete(1)).toBe(false)

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(del).toHaveBeenCalledOnce()
  })

  it('brings the ticket back with an error toast when the delete fails', async () => {
    const store = await storeWithList(1, 2)
    vi.spyOn(ticketsApi, 'delete').mockRejectedValue(new ApiError(500, 'Server error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 2 }))

    store.deleteTicket(1)
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(store.list.map((t) => t.id)).toEqual([1, 2])
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('restored') })
  })

  it('keeps a pending delete hidden when the list reloads', async () => {
    const store = await storeWithList(1, 2)
    store.deleteTicket(1)
    await store.refresh()
    expect(store.list.map((t) => t.id)).toEqual([2])
    expect(store.total).toBe(1)
  })
})

describe('tickets store: createTicket', () => {
  it('stores the new ticket and bumps the revision (the list page reloads on it)', async () => {
    const store = await storeWithList(1)
    const created = makeTicket({ id: 99, title: 'New one' })
    vi.spyOn(ticketsApi, 'create').mockResolvedValue(created)
    const list = vi.spyOn(ticketsApi, 'list')
    list.mockClear()

    const result = await store.createTicket({
      title: 'New one',
      description: 'd',
      customerName: 'c',
      customerEmail: 'c@d.co',
      priority: 'Low',
      assignee: null,
      projectKey: 'SUP',
    })
    expect(result).toEqual({ ok: true, ticket: created })
    expect(store.byId[99]).toEqual(created)
    expect(store.revision).toBe(1)
    expect(list).not.toHaveBeenCalled() // the list page reloads on the revision bump
  })

  it('returns the server field errors when validation fails', async () => {
    const store = await storeWithList()
    vi.spyOn(ticketsApi, 'create').mockRejectedValue(
      new ApiError(400, 'One or more validation errors occurred.', undefined, { customerEmail: 'Enter a valid email address.' }),
    )
    const result = await store.createTicket({
      title: 'abc',
      description: 'd',
      customerName: 'c',
      customerEmail: 'x',
      priority: 'Low',
      assignee: null,
      projectKey: 'SUP',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.fieldErrors).toEqual({ customerEmail: 'Enter a valid email address.' })
  })
})
