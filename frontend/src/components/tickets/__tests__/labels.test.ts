import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import LabelChips from '@/components/tickets/LabelChips.vue'
import LabelsInput from '@/components/tickets/LabelsInput.vue'
import TypeBadge from '@/components/tickets/TypeBadge.vue'
import { parseListQuery, toRouteQuery, hasActiveFilters } from '@/composables/useListQuery'
import { describeChange } from '@/utils/activity'
import { normalizeLabel } from '@/utils/validation'

function mountInput(labels: string[], suggestions: string[] = []) {
  return mount(LabelsInput, { props: { modelValue: labels, suggestions, 'onUpdate:modelValue': () => {} } })
}

function lastEmitted(wrapper: ReturnType<typeof mountInput>) {
  return wrapper.emitted('update:modelValue')?.at(-1)?.[0]
}

describe('normalizeLabel', () => {
  it('lower-cases and joins words with hyphens', () => {
    expect(normalizeLabel('  Mobile App ')).toBe('mobile-app')
    expect(normalizeLabel('sign-in')).toBe('sign-in')
  })

  it('rejects other characters and labels that are too long', () => {
    expect(normalizeLabel('has_underscore')).toBeNull()
    expect(normalizeLabel('-leading')).toBeNull()
    expect(normalizeLabel('x'.repeat(25))).toBeNull()
  })
})

describe('LabelsInput', () => {
  it('adds what is typed on Enter, normalised and sorted', async () => {
    const wrapper = mountInput(['payments'])
    const input = wrapper.get('input')

    await input.setValue('Mobile App')
    await input.trigger('keydown', { key: 'Enter' })

    expect(lastEmitted(wrapper)).toEqual(['mobile-app', 'payments'])
    expect(input.element.value).toBe('')
  })

  it('adds a suggestion as soon as it is picked, and does not offer labels the ticket has', async () => {
    const wrapper = mountInput(['payments'], ['export', 'payments'])

    expect(wrapper.findAll('option').map((o) => o.attributes('value'))).toEqual(['export'])
    await wrapper.get('input').setValue('export')

    expect(lastEmitted(wrapper)).toEqual(['export', 'payments'])
  })

  it('removes a label with its button, and the last one with Backspace in the empty box', async () => {
    const wrapper = mountInput(['export', 'payments'])

    await wrapper.get('button[aria-label="Remove label export"]').trigger('click')
    expect(lastEmitted(wrapper)).toEqual(['payments'])

    await wrapper.get('input').trigger('keydown', { key: 'Backspace' })
    expect(lastEmitted(wrapper)).toEqual(['export'])
  })

  it('explains a label that cannot be used and keeps the text', async () => {
    const wrapper = mountInput([])
    const input = wrapper.get('input')

    await input.setValue('not_ok')
    await input.trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.text()).toContain('letters, digits or hyphens')
    expect(input.attributes('aria-invalid')).toBe('true')
  })

  it('applies an add and a remove asked for while another change was saving, as one change once it is done', async () => {
    const wrapper = mount(LabelsInput, { props: { modelValue: ['export', 'payments'], busy: true, 'onUpdate:modelValue': () => {} } })
    const input = wrapper.get('input')

    await input.setValue('Mobile')
    await input.trigger('keydown', { key: 'Enter' })
    await wrapper.get('button[aria-label="Remove label export"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.text()).toContain('your label change follows')

    await wrapper.setProps({ busy: false })

    expect(wrapper.emitted('update:modelValue')).toEqual([[['mobile', 'payments']]])
    expect(input.element.value).toBe('')
  })

  it('adds a label picked or left in the box while saving once the save is done', async () => {
    const wrapper = mount(LabelsInput, { props: { modelValue: [], busy: true, suggestions: ['api'], 'onUpdate:modelValue': () => {} } })

    await wrapper.get('input').setValue('api')
    await wrapper.get('input').trigger('blur')
    await wrapper.setProps({ busy: false })

    expect(wrapper.emitted('update:modelValue')).toEqual([[['api']]])
  })

  it('stops at five labels', () => {
    const wrapper = mountInput(['a', 'b', 'c', 'd', 'e'])

    expect(wrapper.get('input').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('up to 5 labels')
  })
})

describe('type and labels on a ticket', () => {
  it('names the type next to its icon', () => {
    expect(mount(TypeBadge, { props: { type: 'Incident' } }).text()).toBe('Incident')
  })

  it('shows the first labels and counts the rest', () => {
    const wrapper = mount(LabelChips, { props: { labels: ['a', 'b', 'c', 'd'], max: 2 } })

    expect(wrapper.findAll('li').map((li) => li.text())).toEqual(['a', 'b', '+2 more: c, d'])
  })

  it('describes label and type changes in the activity', () => {
    const change = (field: string, from: string | null, to: string | null) =>
      describeChange({ kind: 'change', id: 1, author: 'Alex', createdAt: '', field, from, to })
        .map((p) => p.text)
        .join('')

    expect(change('labels', null, 'export, payments')).toBe('added the labels export, payments')
    expect(change('labels', 'export', null)).toBe('removed the labels export')
    expect(change('type', 'Bug', 'Incident')).toBe('changed type from Bug to Incident')
  })
})

describe('type and label in the list URL', () => {
  it('reads and writes them, ignoring values that are not types or labels', () => {
    const query = parseListQuery({ type: ['Bug', 'Nope'], label: 'Payments' })

    expect(query.type).toEqual(['Bug'])
    expect(query.label).toBe('payments')
    expect(hasActiveFilters(query)).toBe(true)
    expect(toRouteQuery(query)).toEqual({ type: 'Bug', label: 'payments' })
    expect(parseListQuery({ label: 'not a label!' }).label).toBeNull()
  })
})
