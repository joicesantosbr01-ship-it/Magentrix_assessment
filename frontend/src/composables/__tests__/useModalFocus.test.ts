import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { focusableIn, trapTab, useModalFocus } from '../useModalFocus'

function tab(shiftKey = false) {
  return new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true })
}

function build() {
  document.body.innerHTML = `
    <button id="opener">Open</button>
    <div id="panel" tabindex="-1">
      <button id="first">First</button>
      <input id="middle" />
      <button id="last">Last</button>
      <button id="off" disabled>Off</button>
    </div>`
  return {
    opener: document.getElementById('opener')!,
    panel: document.getElementById('panel')!,
    first: document.getElementById('first')!,
    last: document.getElementById('last')!,
  }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('trapTab', () => {
  it('finds the controls Tab can reach and skips disabled ones', () => {
    const { panel } = build()
    expect(focusableIn(panel).map((el) => el.id)).toEqual(['first', 'middle', 'last'])
    expect(focusableIn(null)).toEqual([])
  })

  it('wraps from the last control to the first and from the first (or the panel) to the last', () => {
    const { panel, first, last } = build()

    last.focus()
    const forward = tab()
    trapTab(forward, panel)
    expect(forward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(first)

    const back = tab(true)
    trapTab(back, panel)
    expect(back.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(last)

    panel.focus()
    trapTab(tab(true), panel)
    expect(document.activeElement).toBe(last)
  })

  it('leaves Tab alone between the ends and ignores other keys', () => {
    const { panel, first } = build()
    first.focus()
    const middle = tab()
    trapTab(middle, panel)
    expect(middle.defaultPrevented).toBe(false)

    const other = new KeyboardEvent('keydown', { key: 'a', cancelable: true })
    trapTab(other, panel)
    expect(other.defaultPrevented).toBe(false)
  })
})

describe('useModalFocus', () => {
  it('focuses inside on open, then gives focus back and unlocks the page on close', async () => {
    const { opener, panel, last } = build()
    opener.focus()
    const open = ref(false)
    const scope = effectScope()
    scope.run(() => useModalFocus(() => open.value, { value: panel }, { initialFocus: () => last }))

    open.value = true
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(last)

    open.value = false
    await nextTick()
    expect(document.activeElement).toBe(opener)
    scope.stop()
  })

  it('does nothing for a modal that starts closed, and focuses the panel when nothing else is asked for', async () => {
    const { opener, panel } = build()
    opener.focus()
    const open = ref(false)
    const scope = effectScope()
    scope.run(() => useModalFocus(() => open.value, { value: panel }))
    expect(document.activeElement).toBe(opener)

    open.value = true
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(panel)
    scope.stop()
  })
})
