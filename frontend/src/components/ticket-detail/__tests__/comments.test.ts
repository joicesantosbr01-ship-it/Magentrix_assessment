import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ActivityTimeline from '@/components/ticket-detail/ActivityTimeline.vue'
import CommentComposer from '@/components/ticket-detail/CommentComposer.vue'
import type { ActivityItem } from '@/types/ticket'

describe('CommentComposer', () => {
  const button = (w: ReturnType<typeof mount>) => w.get('button[type="submit"]')

  it('is disabled while the text is empty or only spaces', async () => {
    const wrapper = mount(CommentComposer, { props: { ticketId: 1, post: vi.fn() } })
    expect(button(wrapper).attributes('disabled')).toBeDefined()
    await wrapper.get('textarea').setValue('   ')
    expect(button(wrapper).attributes('disabled')).toBeDefined()
    await wrapper.get('textarea').setValue('Looking into it')
    expect(button(wrapper).attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).toContain('Alex Morgan')
    expect(wrapper.text()).toContain('1,985 characters left')
  })

  it('posts the trimmed text and clears the box on success', async () => {
    const post = vi.fn().mockResolvedValue(true)
    const wrapper = mount(CommentComposer, { props: { ticketId: 2, post } })
    await wrapper.get('textarea').setValue('  Refund issued.  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('Refund issued.')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')
  })

  it('keeps the text when posting fails', async () => {
    const wrapper = mount(CommentComposer, { props: { ticketId: 3, post: vi.fn().mockResolvedValue(false) } })
    await wrapper.get('textarea').setValue('Please keep me')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Please keep me')
    expect(button(wrapper).attributes('disabled')).toBeUndefined()
  })
})

describe('ActivityTimeline', () => {
  const items: ActivityItem[] = [
    { kind: 'change', id: 1, author: 'Support inbox', createdAt: '2026-12-05T08:00:00Z', field: 'created', from: null, to: null },
    { kind: 'comment', id: 1, author: 'Dana Lee', createdAt: '2026-12-05T08:30:00Z', text: '<script>alert("x")</script>\nsecond line' },
    { kind: 'change', id: 2, author: 'Alex Morgan', createdAt: '2026-12-05T09:00:00Z', field: 'priority', from: 'Medium', to: 'High' },
  ]

  it('shows comment text literally and keeps line breaks', () => {
    const wrapper = mount(ActivityTimeline, { props: { items, state: 'ready' } })
    expect(wrapper.find('script').exists()).toBe(false)
    const bubble = wrapper.findAll('p').find((p) => p.text().includes('alert'))!
    expect(bubble.element.textContent).toBe('<script>alert("x")</script>\nsecond line')
    expect(bubble.classes()).toContain('whitespace-pre-wrap')
  })

  it('filters to comments or changes', async () => {
    const wrapper = mount(ActivityTimeline, { props: { items, state: 'ready' } })
    expect(wrapper.findAll('ol > li')).toHaveLength(3)
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('Alex Morgan changed priority from Medium to High')

    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Comments'))!
      .trigger('click')
    expect(wrapper.findAll('ol > li')).toHaveLength(1)

    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Changes'))!
      .trigger('click')
    expect(wrapper.findAll('ol > li')).toHaveLength(2)

    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('All'))!
      .trigger('click')
    expect(wrapper.findAll('ol > li')).toHaveLength(3)
  })
})
