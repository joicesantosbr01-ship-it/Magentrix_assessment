import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import CustomerHighlightBar from '@/components/board/CustomerHighlightBar.vue'

function mountBar(props: Partial<InstanceType<typeof CustomerHighlightBar>['$props']> = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  return mount(CustomerHighlightBar, {
    props: { name: 'Priya Nair', email: 'priya@northwind.io', count: 2, more: false, listLink: '/', pulsing: true, ...props },
    global: { plugins: [router] },
  })
}

describe('CustomerHighlightBar', () => {
  it('names the customer, says how many tickets are in view and shows the email', () => {
    const bar = mountBar()

    expect(bar.text()).toContain('Priya Nair')
    expect(bar.text()).toContain('2 tickets highlighted on the board.')
    expect(bar.text()).toContain('priya@northwind.io')
    expect(bar.attributes('role')).toBe('status')
  })

  it('offers to stop the pulsing while it pulses, and to start it while it does not', async () => {
    const on = mountBar({ pulsing: true })
    expect(on.get('[data-pulse-toggle]').text()).toBe('Stop pulsing')

    const off = mountBar({ pulsing: false })
    expect(off.get('[data-pulse-toggle]').text()).toBe('Pulse')
  })

  it('tells its parent when the pulse button or Clear is pressed, and nothing else', async () => {
    const bar = mountBar()

    await bar.get('[data-pulse-toggle]').trigger('click')
    expect(bar.emitted('togglePulse')).toHaveLength(1)
    expect(bar.emitted('clear')).toBeUndefined()

    await bar
      .findAll('button')
      .find((b) => b.text() === 'Clear highlight')!
      .trigger('click')
    expect(bar.emitted('clear')).toHaveLength(1)
    expect(bar.emitted('togglePulse')).toHaveLength(1)
  })

  it.each([
    [0, false, 'None of their tickets match the filters.'],
    [0, true, 'None yet in the tickets loaded.'],
    [1, true, 'At least 1 ticket highlighted on the board.'],
  ])('words %i tickets with more to load %s', (count, more, sentence) => {
    expect(mountBar({ count, more }).text()).toContain(sentence)
  })

  it('links to the customer on the Tickets page', () => {
    expect(mountBar({ listLink: '/' }).get('a').text()).toBe('See them in the list')
  })
})
