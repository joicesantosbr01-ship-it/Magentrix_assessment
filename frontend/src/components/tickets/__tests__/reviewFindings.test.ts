import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CommentComposer from '@/components/ticket-detail/CommentComposer.vue'
import TicketForm, { type TicketFormValues } from '@/components/tickets/TicketForm.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
import { ticketsApi } from '@/api/tickets'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
})

const reloadAsks = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('a comment draft on a deleted ticket', () => {
  it('no longer makes the browser ask before leaving', async () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 77 }))
    const composer = mount(CommentComposer, { props: { ticketId: 77, post: vi.fn() } })
    await composer.get('textarea').setValue('half a note')
    composer.unmount()
    expect(reloadAsks()).toBe(true)

    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)
    tickets.deleteTicket(77)
    await tickets.flushPendingDeletes()

    expect(reloadAsks()).toBe(false)
  })
})

describe('a click on the dimmed page', () => {
  it('does not take focus to the page behind', () => {
    const wrapper = mount(BaseDialog, { props: { open: true, title: 'New', canClose: () => false }, attachTo: document.body })
    const overlay = document.querySelector<HTMLElement>('.fixed')!
    Object.defineProperty(overlay, 'clientWidth', { value: 800 })
    Object.defineProperty(overlay, 'clientHeight', { value: 600 })
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })

    overlay.dispatchEvent(press)

    expect(press.defaultPrevented).toBe(true)
    wrapper.unmount()
  })
})

describe('a message button used with a panel open', () => {
  it('gives focus back to where it came from', async () => {
    document.body.innerHTML = '<div role="dialog" aria-modal="true" tabindex="-1"><button id="inside">Copy link</button></div>'
    const wrapper = mount(ToastHost, { attachTo: document.body })
    useToastStore().success('Link copied')
    await flushPromises()
    const inside = document.getElementById('inside')!
    const dismiss = document.querySelector<HTMLElement>('[aria-label="Dismiss"]')!
    inside.focus()
    dismiss.focus()

    dismiss.click()
    await flushPromises()

    expect(document.activeElement).toBe(inside)
    wrapper.unmount()
  })
})

describe('TicketForm: a conflict answered by typing, then another save', () => {
  it('drops the old text of the other person', async () => {
    const opened: TicketFormValues = {
      title: 'Opened',
      description: 'd',
      customerName: 'n',
      customerEmail: 'a@b.co',
      priority: 'Medium',
      assignee: '',
      type: 'Question',
      labels: [],
    }
    const submit = vi.fn().mockResolvedValue({ ok: true })
    const form = mount(TicketForm, { props: { initial: opened, mode: 'edit', submit, submitLabel: 'Save' } })
    const title = form.get('input')
    await title.setValue('mine')
    await form.setProps({ initial: { ...opened, title: 'T1' } })
    await title.setValue('T1')

    await form.setProps({ initial: { ...opened, title: 'T2' } })

    expect((title.element as HTMLInputElement).value).toBe('T2')
    expect(form.text()).not.toContain('It now reads')
  })
})
