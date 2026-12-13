import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { useShortcuts } from '@/composables/useShortcuts'
import { usePreferencesStore } from '@/stores/preferences'

const handlers = { n: vi.fn(), '/': vi.fn() }
let page: VueWrapper

const Page = defineComponent({
  setup() {
    useShortcuts(handlers)
    return () => [h('input'), h('select'), h('button')]
  },
})

function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.clearAllMocks()
  page = mount(Page, { attachTo: document.body })
})

afterEach(() => {
  page.unmount()
  document.body.innerHTML = ''
})

describe('useShortcuts', () => {
  it('runs the page’s action for N, with or without Caps Lock, and for /', () => {
    press('n')
    press('N')
    const slash = press('/')

    expect(handlers.n).toHaveBeenCalledTimes(2)
    expect(handlers['/']).toHaveBeenCalledTimes(1)
    // Otherwise the slash would be typed into the search box it has just focused.
    expect(slash.defaultPrevented).toBe(true)
  })

  it('leaves keys alone while the manager is typing or holding a modifier', () => {
    press('n', {}, page.get('input').element)
    press('/', {}, page.get('select').element)
    press('n', { ctrlKey: true })
    press('n', { metaKey: true })
    press('n', { altKey: true })

    expect(handlers.n).not.toHaveBeenCalled()
    expect(handlers['/']).not.toHaveBeenCalled()
  })

  it('does nothing while a dialog or the ticket panel is open', () => {
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog"></div>')

    press('n')

    expect(handlers.n).not.toHaveBeenCalled()
  })

  it('can be switched off, and the choice is remembered', () => {
    usePreferencesStore().shortcutsEnabled = false

    press('n')

    expect(handlers.n).not.toHaveBeenCalled()
    setActivePinia(createPinia())
    expect(usePreferencesStore().shortcutsEnabled).toBe(false)
  })

  it('stops listening when the page goes', () => {
    page.unmount()

    press('n')

    expect(handlers.n).not.toHaveBeenCalled()
  })
})
