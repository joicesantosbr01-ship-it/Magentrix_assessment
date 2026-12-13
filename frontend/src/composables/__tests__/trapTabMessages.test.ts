import { beforeEach, describe, expect, it } from 'vitest'
import { trapTab } from '../useModalFocus'

beforeEach(() => {
  document.body.innerHTML = `
    <div id="panel" tabindex="-1"><button id="first">a</button><button id="last">b</button></div>
    <div data-toasts><button id="undo">Undo</button><button id="dismiss">Dismiss</button></div>`
})

const byId = (id: string) => document.getElementById(id)!

function tabFrom(id: string, shiftKey = false) {
  byId(id).focus()
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true })
  trapTab(event, byId('panel'))
  return { moved: event.defaultPrevented, on: document.activeElement!.id }
}

describe('trapTab with a message on screen', () => {
  it('goes from the end of the panel to the message, and from the message back to the panel', () => {
    expect(tabFrom('last')).toEqual({ moved: true, on: 'undo' })
    expect(tabFrom('dismiss')).toEqual({ moved: true, on: 'first' })
    expect(tabFrom('first', true)).toEqual({ moved: true, on: 'dismiss' })
    expect(tabFrom('undo', true)).toEqual({ moved: true, on: 'last' })
  })

  it('leaves moves in the middle to the browser', () => {
    expect(tabFrom('first').moved).toBe(false)
    expect(tabFrom('undo').moved).toBe(false)
  })
})
