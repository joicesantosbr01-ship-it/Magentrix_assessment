import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import TicketAttachments from '@/components/ticket-detail/TicketAttachments.vue'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { ActivityItem, Attachment, TicketComment } from '@/types/ticket'

const lost = () => new ApiError(0, 'Network error')
const lastToast = () => useToastStore().toasts.at(-1)?.message ?? ''

beforeEach(() => setActivePinia(createPinia()))

describe('a delete with no clear answer', () => {
  async function deleteTicket(check: () => Promise<ReturnType<typeof makeTicket>>) {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 1 }))
    vi.spyOn(ticketsApi, 'delete').mockRejectedValue(lost())
    vi.spyOn(ticketsApi, 'get').mockImplementation(check)
    tickets.deleteTicket(1)
    await tickets.flushPendingDeletes()
    return tickets
  }

  it('is done when the ticket turns out to be gone', async () => {
    const tickets = await deleteTicket(() => Promise.reject(new ApiError(404, 'Not found')))

    expect(tickets.byId[1]).toBeUndefined()
    expect(lastToast()).not.toContain("Couldn't")
  })

  it('brings the ticket back when the server still has it', async () => {
    const tickets = await deleteTicket(() => Promise.resolve(makeTicket({ id: 1 })))

    expect(tickets.byId[1]).toBeDefined()
    expect(lastToast()).toContain("Couldn't delete")
  })

  it('does not claim either way while the server is out of reach', async () => {
    await deleteTicket(() => Promise.reject(lost()))

    expect(lastToast()).toContain("Couldn't confirm")
  })
})

describe('a comment with no clear answer', () => {
  const comment = (id: number, text: string): TicketComment => ({ id, ticketId: 1, author: 'Alex Morgan', text, createdAt: '2026-12-05T09:00:00Z' })
  const entry = (id: number, text: string): ActivityItem => ({ kind: 'comment', id, author: 'Alex Morgan', createdAt: '2026-12-05T08:30:00Z', text })

  async function post(serverComments: () => Promise<TicketComment[]>) {
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1 }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([entry(5, 'Called them')])
    vi.spyOn(ticketsApi, 'addComment').mockRejectedValue(lost())
    vi.spyOn(ticketsApi, 'comments').mockImplementation(serverComments)
    const detail = effectScope().run(() => useTicketDetail(() => 1))!
    await flushPromises()
    return detail.addComment('Called them')
  }

  it('counts as posted when the server has a new one with that text', async () => {
    await expect(post(() => Promise.resolve([comment(5, 'Called them'), comment(9, 'Called them')]))).resolves.toBe(true)
  })

  it('is not taken for an older comment with the same words', async () => {
    await expect(post(() => Promise.resolve([comment(5, 'Called them')]))).resolves.toBe(false)
    expect(lastToast()).toContain("Couldn't post")
  })

  it('asks to check before posting again when the server cannot be reached', async () => {
    await expect(post(() => Promise.reject(lost()))).resolves.toBe(false)
    expect(lastToast()).toContain('Check the activity')
  })
})

describe('a file with no clear answer', () => {
  const file: Attachment = {
    id: 3,
    ticketId: 1,
    fileName: 'log.txt',
    contentType: 'text/plain',
    size: 5,
    isImage: false,
    uploadedBy: 'Alex Morgan',
    createdAt: '2026-12-05T09:00:00Z',
  }

  async function upload(afterwards: Attachment[]) {
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1 }))
    vi.spyOn(ticketsApi, 'attachments').mockResolvedValueOnce([]).mockResolvedValue(afterwards)
    vi.spyOn(ticketsApi, 'addAttachment').mockRejectedValue(lost())
    const wrapper = mount(TicketAttachments, { props: { ticketId: 1 } })
    await flushPromises()
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['hello'], 'log.txt')], configurable: true })
    await input.trigger('change')
    await flushPromises()
    return wrapper
  }

  it('is listed, not reported as failed, when the server has it', async () => {
    const wrapper = await upload([file])

    expect(wrapper.text()).toContain('log.txt')
    expect(lastToast()).toBe('File attached')
  })

  it('is reported as not added when the server does not have it', async () => {
    await upload([])

    expect(lastToast()).toContain('log.txt was not added')
  })
})
