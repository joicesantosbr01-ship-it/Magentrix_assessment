import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ResponseTarget from '@/components/ticket-detail/ResponseTarget.vue'
import { makeTicket } from '@/test/factories'

const text = (overrides: Parameters<typeof makeTicket>[0]) => mount(ResponseTarget, { props: { ticket: makeTicket(overrides) } }).text()

describe('ResponseTarget', () => {
  it('states the target of the priority when the deadline matches it', () => {
    // The factory's deadline is 24 hours after creation.
    expect(text({ priority: 'Medium' })).toContain('Medium priority tickets need a first response within 24 hours.')
  })

  it("does not claim the new priority's target for a deadline settled under the old one", () => {
    const shown = text({ priority: 'High', firstResponseAt: '2026-12-05T18:00:00Z', responseState: 'Met', responseLabel: 'Met' })

    expect(shown).toContain('This target was set before the priority changed.')
    expect(shown).not.toContain('within 4 hours')
  })
})
