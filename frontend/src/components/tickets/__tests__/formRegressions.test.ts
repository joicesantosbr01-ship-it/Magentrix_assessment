import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import LabelsInput from '@/components/tickets/LabelsInput.vue'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import StatusSelect from '@/components/tickets/StatusSelect.vue'
import TicketFilters from '@/components/tickets/TicketFilters.vue'
import TicketForm, { type TicketFormValues } from '@/components/tickets/TicketForm.vue'
import { DEFAULT_LIST_QUERY } from '@/composables/useListQuery'
import { MESSAGES } from '@/utils/validation'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

function track<T extends VueWrapper>(wrapper: T): T {
  mounted.push(wrapper)
  return wrapper
}

/** Typing one character, as a browser reports it. */
function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: value.at(-1) }))
}

describe('LabelsInput', () => {
  it('does not add a project label that the typed text only happens to spell', async () => {
    const wrapper = track(mount(LabelsInput, { props: { modelValue: [], suggestions: ['a', 'api', 'api-v2'] } }))
    const input = wrapper.get('input').element as HTMLInputElement

    for (const text of ['a', 'ap', 'api']) type(input, text)
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(input.value).toBe('api')
  })
})

const VALID: TicketFormValues = {
  title: 'Cannot log in',
  description: 'The reset link fails.',
  customerName: 'Maria Garcia',
  customerEmail: 'maria@example.com',
  priority: 'Medium',
  assignee: '',
  storyPoints: '',
  type: 'Question',
  labels: [],
}

describe('TicketForm', () => {
  it('does not submit while the labels box holds text that cannot be a label', async () => {
    const submit = vi.fn().mockResolvedValue({ ok: true })
    const wrapper = track(mount(TicketForm, { props: { initial: VALID, mode: 'create', submit, submitLabel: 'Create ticket' }, attachTo: document.body }))
    const labels = wrapper.findAll('input').at(-1)!

    await labels.setValue('needs_review')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(submit).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('letters, digits or hyphens')
    expect(document.activeElement).toBe(labels.element)
  })

  it('adds a valid label still in the box when the form is submitted', async () => {
    const submit = vi.fn().mockResolvedValue({ ok: true })
    const wrapper = track(mount(TicketForm, { props: { initial: VALID, mode: 'create', submit, submitLabel: 'Create ticket' } }))

    const labels = wrapper.findAll('input').at(-1)!.element as HTMLInputElement
    type(labels, 'billing')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ labels: ['billing'] }))
  })

  it('shows a server refusal that names no field on the form', async () => {
    const submit = vi.fn().mockResolvedValue({ ok: false, fieldErrors: { sprintId: 'That sprint is already completed.' } })
    const wrapper = track(mount(TicketForm, { props: { initial: VALID, mode: 'create', submit, submitLabel: 'Create ticket' } }))

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('That sprint is already completed.')
  })

  it('clears a field message as soon as the typed value is valid, without waiting for blur', async () => {
    const wrapper = track(mount(TicketForm, { props: { initial: { ...VALID, title: 'ab' }, mode: 'edit', submit: vi.fn(), submitLabel: 'Save changes' } }))
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain(MESSAGES.title)

    type(wrapper.get('input').element as HTMLInputElement, 'abc')
    await flushPromises()

    expect(wrapper.text()).not.toContain(MESSAGES.title)
  })
})

describe('StatusSelect', () => {
  it('saves a keyboard choice on Enter, not on each arrow key, and stays focusable while saving', async () => {
    const wrapper = track(mount(StatusSelect, { props: { status: 'Open', ticketKey: 'SUP-1' }, attachTo: document.body }))
    const select = wrapper.get('select')

    await select.trigger('keydown', { key: 'ArrowDown' })
    ;(select.element as HTMLSelectElement).value = 'InProgress'
    await select.trigger('change')
    expect(wrapper.emitted('change')).toBeUndefined()

    await select.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('change')).toEqual([['InProgress']])

    await wrapper.setProps({ disabled: true })
    expect(select.attributes('disabled')).toBeUndefined()
    expect(select.attributes('aria-disabled')).toBe('true')
    await select.setValue('Closed')
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect((select.element as HTMLSelectElement).value).toBe('Open')
  })
})

describe('MoveToMenu', () => {
  const options = [
    { value: 'InProgress', label: 'In progress' },
    { value: 'Resolved', label: 'Resolved' },
  ]

  it('moves on Enter after arrow keys, and leaving the control cancels', async () => {
    const wrapper = track(mount(MoveToMenu, { props: { options, label: 'Move SUP-1 to' } }))
    const select = wrapper.get('select')
    const el = select.element as HTMLSelectElement

    await select.trigger('keydown', { key: 'ArrowDown' })
    el.selectedIndex = 1
    await select.trigger('change')
    expect(wrapper.emitted('move')).toBeUndefined()
    await select.trigger('blur')
    expect(wrapper.emitted('move')).toBeUndefined()
    expect(el.selectedIndex).toBe(0)

    await select.trigger('keydown', { key: 'ArrowDown' })
    el.selectedIndex = 2
    await select.trigger('change')
    await select.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('move')).toEqual([['Resolved']])
    expect(el.selectedIndex).toBe(0)
  })
})

describe('TicketFilters', () => {
  it('says when a shared link filters by several priorities, and "Any priority" clears it', async () => {
    const query = { ...DEFAULT_LIST_QUERY, priority: ['High' as const, 'Low' as const] }
    const wrapper = track(mount(TicketFilters, { props: { query, searchText: '', filtersActive: true } }))
    const select = wrapper.get('select')
    const el = select.element as HTMLSelectElement

    expect(el.selectedOptions[0]?.text).toBe('Several priorities')
    await select.setValue('')
    expect(wrapper.emitted('change')).toEqual([[{ priority: [] }]])
  })
})
