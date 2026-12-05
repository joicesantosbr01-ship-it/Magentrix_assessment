import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, nextTick, shallowRef } from 'vue'
import BaseDialog from '../BaseDialog.vue'
import BaseSelect from '../BaseSelect.vue'
import { lockScroll } from '@/utils/scrollLock'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('page scroll lock', () => {
  it('stays on until the last modal lets go, and a closed dialog does not undo it', async () => {
    const release = lockScroll()
    // A dialog that is mounted closed (like the delete confirmation inside the ticket panel).
    mounted.push(mount(BaseDialog, { props: { open: false, title: 'Delete?' }, attachTo: document.body }))
    await nextTick()
    expect(document.body.style.overflow).toBe('hidden')

    const inner = lockScroll()
    inner()
    inner()
    expect(document.body.style.overflow).toBe('hidden')

    release()
    expect(document.body.style.overflow).toBe('')
  })
})

describe('BaseDialog backdrop', () => {
  async function openDialog() {
    const Host = defineComponent({
      components: { BaseDialog },
      setup: () => ({ open: shallowRef(true) }),
      template: `<BaseDialog v-model:open="open" title="New ticket"><input /></BaseDialog>`,
    })
    mounted.push(mount(Host, { attachTo: document.body }))
    await nextTick()
    const overlay = document.querySelector<HTMLElement>('[role="dialog"]')!.parentElement!
    // jsdom has no layout: give the overlay a 1000x400 content box with a scrollbar to its right.
    Object.defineProperty(overlay, 'clientWidth', { value: 985 })
    Object.defineProperty(overlay, 'clientHeight', { value: 400 })
    return overlay
  }

  const press = (el: HTMLElement, clientX: number) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX, clientY: 200 }))

  it('does not close when the overlay scrollbar is pressed', async () => {
    const overlay = await openDialog()
    press(overlay, 994)
    await nextTick()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('closes on a press on the dimmed page', async () => {
    const overlay = await openDialog()
    press(overlay, 20)
    await nextTick()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})

describe('BaseSelect', () => {
  function mountSelect(busy = false) {
    const Host = defineComponent({
      components: { BaseSelect },
      setup: () => ({
        value: shallowRef('Open'),
        changes: shallowRef(0),
        busy: shallowRef(busy),
        options: [
          { value: 'Open', label: 'Open' },
          { value: 'InProgress', label: 'In progress' },
          { value: 'Resolved', label: 'Resolved' },
        ],
      }),
      template: `<BaseSelect :model-value="value" label="Status" :options="options" :busy="busy" @update:model-value="value = $event; changes++" />`,
    })
    const wrapper = mount(Host, { attachTo: document.body })
    mounted.push(wrapper)
    const vm = wrapper.vm as unknown as { value: string; changes: number }
    return { wrapper, vm, select: wrapper.get('select') }
  }

  /** What Chrome on Windows does for an arrow key on a closed select: keydown, then change at once. */
  async function arrowTo(select: ReturnType<typeof mountSelect>['select'], value: string) {
    await select.trigger('keydown', { key: 'ArrowDown' })
    ;(select.element as HTMLSelectElement).value = value
    await select.trigger('change')
  }

  it('holds a choice made with arrow keys until Enter', async () => {
    const { vm, select } = mountSelect()
    await arrowTo(select, 'InProgress')
    await arrowTo(select, 'Resolved')

    expect(vm.changes).toBe(0)
    expect((select.element as HTMLSelectElement).value).toBe('Resolved')

    await select.trigger('keydown', { key: 'Enter' })
    expect(vm.changes).toBe(1)
    expect(vm.value).toBe('Resolved')
  })

  it('saves a held choice when focus leaves, and Escape puts the old value back', async () => {
    const { vm, select } = mountSelect()
    await arrowTo(select, 'InProgress')
    await select.trigger('blur')
    expect(vm.value).toBe('InProgress')

    await arrowTo(select, 'Resolved')
    await select.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(vm.changes).toBe(1)
    expect((select.element as HTMLSelectElement).value).toBe('InProgress')
  })

  it('saves a pick with the mouse at once', async () => {
    const { vm, select } = mountSelect()
    await select.setValue('Resolved')
    expect(vm.value).toBe('Resolved')
  })

  it('stays focusable while saving and ignores choices made meanwhile', async () => {
    const { vm, select } = mountSelect(true)
    ;(select.element as HTMLSelectElement).focus()

    expect(select.attributes('disabled')).toBeUndefined()
    expect(select.attributes('aria-disabled')).toBe('true')
    await select.setValue('Resolved')

    expect(vm.changes).toBe(0)
    expect((select.element as HTMLSelectElement).value).toBe('Open')
    expect(document.activeElement).toBe(select.element)
  })
})
