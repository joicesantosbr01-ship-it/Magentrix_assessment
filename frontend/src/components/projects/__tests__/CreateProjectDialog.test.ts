import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import CreateProjectDialog from '@/components/projects/CreateProjectDialog.vue'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

describe('CreateProjectDialog', () => {
  it('the Key field never shows a character that will be dropped', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    wrapper = mount(CreateProjectDialog, { props: { open: true }, global: { plugins: [createPinia(), router] }, attachTo: document.body })
    await flushPromises()
    const key = document.querySelector<HTMLInputElement>('[data-field="key"] input')!

    key.value = 'ab'
    key.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(key.value).toBe('AB')

    key.value = 'AB9'
    key.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(key.value).toBe('AB')
  })
})
