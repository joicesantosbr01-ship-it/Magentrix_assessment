import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { ticketsApi } from '@/api/tickets'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'
import { mailtoLink } from '@/utils/format'

beforeEach(() => setActivePinia(createPinia()))

describe('an open ticket', () => {
  it('reads the timeline again when someone else has added to the ticket', async () => {
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1 }))
    const activity = vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    effectScope().run(() => useTicketDetail(() => 1))
    await flushPromises()
    activity.mockClear()

    useTicketsStore().upsert(makeTicket({ id: 1, updatedAt: '2026-12-05T09:30:00Z' }))
    await flushPromises()

    expect(activity).toHaveBeenCalledOnce()
  })
})

describe('mailtoLink', () => {
  it('cannot be turned into a subject or a hidden copy by the address', () => {
    expect(mailtoLink('aisha@kindred.app')).toBe('mailto:aisha@kindred.app')
    expect(mailtoLink('a@b.co?bcc=x@evil.com')).not.toContain('?')
  })
})
