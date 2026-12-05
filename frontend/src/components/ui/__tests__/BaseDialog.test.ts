import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, nextTick, shallowRef } from 'vue'
import BaseDialog from '../BaseDialog.vue'
import ConfirmDialog from '../ConfirmDialog.vue'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

const Host = defineComponent({
  components: { BaseDialog },
  setup() {
    const open = shallowRef(false)
    return { open }
  },
  template: `
    <div>
      <button id="opener" @click="open = true">Open</button>
      <BaseDialog v-model:open="open" title="Edit ticket">
        <input id="first" />
        <button id="last">Save</button>
      </BaseDialog>
    </div>
  `,
})

async function openDialog() {
  wrapper = mount(Host, { attachTo: document.body })
  const opener = wrapper.get<HTMLButtonElement>('#opener').element
  opener.focus()
  opener.click()
  await nextTick()
  await nextTick()
  return opener
}

function press(key: string, shiftKey = false) {
  document.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }))
}

describe('BaseDialog', () => {
  it('moves focus inside when opened and labels the dialog with its title', async () => {
    await openDialog()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Edit ticket')
    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it('closes on Escape and returns focus to the opener', async () => {
    const opener = await openDialog()

    press('Escape')
    await nextTick()
    await nextTick()

    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('keeps Tab inside the dialog', async () => {
    await openDialog()
    const last = document.getElementById('last') as HTMLButtonElement
    last.focus()

    press('Tab')

    // Wraps from the last control back to the first (the close button).
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close')
  })
})

describe('ConfirmDialog', () => {
  it('starts on Cancel and only emits confirm from the confirm button', async () => {
    const ConfirmHost = defineComponent({
      components: { ConfirmDialog },
      setup() {
        const open = shallowRef(true)
        const confirmed = shallowRef(0)
        return { open, confirmed }
      },
      template: `<ConfirmDialog v-model:open="open" title="Delete #42?" message="This removes it." confirm-label="Delete ticket" @confirm="confirmed++" />`,
    })
    wrapper = mount(ConfirmHost, { attachTo: document.body })
    await nextTick()
    await nextTick()

    expect(document.activeElement?.textContent?.trim()).toBe('Cancel')

    const deleteButton = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Delete ticket'))!
    deleteButton.click()
    await nextTick()

    expect((wrapper.vm as unknown as { confirmed: number }).confirmed).toBe(1)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
