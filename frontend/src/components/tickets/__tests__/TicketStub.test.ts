import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { projectsApi } from '@/api/projects'
import { useProjectsStore } from '@/stores/projects'
import { projectColour } from '@/utils/projectColour'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'

beforeEach(() => setActivePinia(createPinia()))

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

describe('project corner on a ticket', () => {
  const corner = (wrapper: ReturnType<typeof mount>) => wrapper.find('[data-project-corner]')

  it.each(['card', 'hero'] as const)('is drawn on a %s, in the project colour, with the key as its text', (size) => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'TECH-7', priority: 'High', size } })

    expect(corner(wrapper).exists()).toBe(true)
    expect(corner(wrapper).text()).toBe('TECH')
    expect((corner(wrapper).element as HTMLElement).style.getPropertyValue('--corner')).toBe(projectColour('TECH'))
    expect(wrapper.get('.ticket-paper').element.contains(corner(wrapper).element)).toBe(true)
  })

  it('has the colour of its own project: two projects, two corners', () => {
    const bill = mount(TicketStub, { props: { ticketKey: 'BILL-1', priority: 'Low' } })
    const tech = mount(TicketStub, { props: { ticketKey: 'TECH-1', priority: 'Low' } })

    expect((corner(bill).element as HTMLElement).style.getPropertyValue('--corner')).not.toBe(
      (corner(tech).element as HTMLElement).style.getPropertyValue('--corner'),
    )
  })

  it('is left to the eye: a screen reader gets the key once, from the stub, not again from the corner', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'BILL-12', priority: 'High' } })

    expect(corner(wrapper).attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('.ticket-stub-project').text()).toBe('BILL')
  })

  it('is drawn on the chip of a list row too: the same colour, small, with no text of its own', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'BILL-12', priority: 'High', size: 'row' } })

    expect(corner(wrapper).exists()).toBe(true)
    expect(corner(wrapper).classes()).toContain('project-corner-compact')
    expect(corner(wrapper).text()).toBe('')
    expect((corner(wrapper).element as HTMLElement).style.getPropertyValue('--corner')).toBe(projectColour('BILL'))
    expect(wrapper.element.contains(corner(wrapper).element)).toBe(true)
    expect(wrapper.get('.ticket-stub-project').text()).toBe('BILL')
  })

  it('is not drawn when the key names no project', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: '12', priority: 'High' } })

    expect(corner(wrapper).exists()).toBe(false)
  })

  it('names the project on hover once the projects are known', async () => {
    vi.spyOn(projectsApi, 'list').mockResolvedValue([{ id: 1, key: 'BILL', name: 'Billing', activeTickets: 3, createdAt: '2026-11-01T09:00:00Z' }])
    await useProjectsStore().load()
    const wrapper = mount(TicketStub, { props: { ticketKey: 'BILL-12', priority: 'High' } })
    await flushPromises()

    expect(corner(wrapper).attributes('title')).toBe('Billing')
  })

  it('has no title before the projects are known, rather than a wrong one', () => {
    const wrapper = mount(TicketStub, { props: { ticketKey: 'BILL-12', priority: 'High' } })

    expect(corner(wrapper).attributes('title')).toBeUndefined()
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
