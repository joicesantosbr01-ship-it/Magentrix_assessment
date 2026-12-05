import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'

describe('TicketStub', () => {
  it.each(['High', 'Medium', 'Low'] as const)('shows the key in two parts and marks %s priority for colour and for screen readers', (priority) => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'BILL-12', priority }, slots: { default: 'Refund not processed' } })

    expect(wrapper.get('.ticket-stub-project').text()).toBe('BILL')
    expect(wrapper.get('.ticket-stub-number').text()).toBe('12')
    expect(wrapper.get('.ticket').attributes('data-priority')).toBe(priority)
    expect(wrapper.get('.sr-only').text()).toBe(`${priority} priority`)
    expect(wrapper.get('.ticket-body').text()).toBe('Refund not processed')
  })

  it('draws only the stub for list rows', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'TECH-7', priority: 'High', size: 'row' } })

    expect(wrapper.classes()).toContain('ticket-chip')
    expect(wrapper.attributes('data-priority')).toBe('High')
    expect(wrapper.find('.ticket-body').exists()).toBe(false)
    expect(wrapper.text()).toContain('High priority')
  })

  it('the hero size is the same ticket, larger', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'ACCT-3', priority: 'Low', size: 'hero' } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['ticket', 'ticket-hero']))
  })
})

describe('MoveToMenu', () => {
  const options = [
    { value: 'InProgress', label: 'In progress' },
    { value: 'Closed', label: 'Closed' },
  ]

  it('reports the chosen destination and goes back to "Move to…"', async () => {
    const wrapper = mount(MoveToMenu, { props: { options, label: 'Move BILL-12 to' } })
    const select = wrapper.get('select')
    expect(select.attributes('aria-label')).toBe('Move BILL-12 to')

    await select.setValue('Closed')

    expect(wrapper.emitted('move')).toEqual([['Closed']])
    expect((select.element as HTMLSelectElement).selectedIndex).toBe(0)
  })

  it('is disabled when there is nowhere to move to', () => {
    const wrapper = mount(MoveToMenu, { props: { options: [], label: 'Move BILL-12 to' } })
    expect(wrapper.get('select').attributes('disabled')).toBeDefined()
  })
})
