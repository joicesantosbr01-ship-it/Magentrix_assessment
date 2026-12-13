import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import TicketForm, { type TicketFormValues } from '@/components/tickets/TicketForm.vue'

const OPENED: TicketFormValues = {
  title: 'Export fails',
  description: 'As the form was opened',
  customerName: 'Aisha Bello',
  customerEmail: 'aisha@kindred.app',
  priority: 'Medium',
  assignee: '',
  type: 'Question',
  labels: [],
}

function editForm() {
  const submit = vi.fn().mockResolvedValue({ ok: true })
  const wrapper = mount(TicketForm, { props: { initial: OPENED, mode: 'edit', submit, submitLabel: 'Save changes' } })
  const description = wrapper.get('textarea')
  const save = async () => {
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }
  const press = async (name: string) => {
    await wrapper
      .findAll('button')
      .find((b) => b.text() === name)!
      .trigger('click')
  }
  /** A colleague's save reaches this browser while the form is open. */
  const colleagueSaves = (changes: Partial<TicketFormValues>) => wrapper.setProps({ initial: { ...OPENED, ...changes } })
  return { wrapper, submit, description, save, press, colleagueSaves }
}

describe('TicketForm: someone else changes a field while it is being edited', () => {
  it('shows their text and does not save over it until the manager chooses', async () => {
    const { wrapper, submit, description, save, colleagueSaves } = editForm()
    await description.setValue('What I typed')

    await colleagueSaves({ description: 'What my colleague saved' })
    await save()

    expect(submit).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('What my colleague saved')
    expect((description.element as HTMLTextAreaElement).value).toBe('What I typed')
    expect(wrapper.text()).toContain('Choose which text to keep')
  })

  it('saves mine once I choose to keep it', async () => {
    const { submit, description, save, press, colleagueSaves } = editForm()
    await description.setValue('What I typed')
    await colleagueSaves({ description: 'What my colleague saved' })

    await press('Keep mine')
    await save()

    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ description: 'What I typed' }))
  })

  it('takes theirs when I choose that', async () => {
    const { wrapper, description, press, colleagueSaves } = editForm()
    await description.setValue('What I typed')
    await colleagueSaves({ description: 'What my colleague saved' })

    await press('Use theirs')

    expect((description.element as HTMLTextAreaElement).value).toBe('What my colleague saved')
    expect(wrapper.text()).not.toContain('Keep mine')
  })

  it('says nothing about a field I have not touched, and takes the new text', async () => {
    const { wrapper, submit, description, save, colleagueSaves } = editForm()
    await wrapper.get('input').setValue('My new title')

    await colleagueSaves({ description: 'What my colleague saved' })
    await save()

    expect((description.element as HTMLTextAreaElement).value).toBe('What my colleague saved')
    expect(submit).toHaveBeenCalledOnce()
  })
})
