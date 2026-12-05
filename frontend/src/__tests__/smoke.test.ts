import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

describe('test setup', () => {
  it('mounts a component in jsdom', () => {
    const Hello = defineComponent({ render: () => h('p', 'Hello') })
    expect(mount(Hello).text()).toBe('Hello')
  })
})
