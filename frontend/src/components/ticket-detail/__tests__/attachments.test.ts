import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import TicketAttachments from '@/components/ticket-detail/TicketAttachments.vue'
import AttachmentCount from '@/components/tickets/AttachmentCount.vue'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Attachment } from '@/types/ticket'
import { describeChange } from '@/utils/activity'
import { fileProblem, formatFileSize, MAX_FILE_BYTES } from '@/utils/files'

function attachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 1,
    ticketId: 5,
    fileName: 'error-log.txt',
    contentType: 'text/plain',
    size: 2048,
    isImage: false,
    uploadedBy: 'Alex Morgan',
    createdAt: '2026-12-05T08:00:00Z',
    ...overrides,
  }
}

async function mountSection(existing: Attachment[] = []) {
  vi.spyOn(ticketsApi, 'attachments').mockResolvedValue(existing)
  vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 5 }))
  const wrapper = mount(TicketAttachments, { props: { ticketId: 5 }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

function pick(wrapper: Awaited<ReturnType<typeof mountSection>>, files: File[]) {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  return input.trigger('change')
}

const names = (wrapper: Awaited<ReturnType<typeof mountSection>>) => wrapper.findAll('li a[title]').map((a) => a.text())

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
})

describe('file rules', () => {
  it('formats sizes', () => {
    expect(formatFileSize(812)).toBe('812 B')
    expect(formatFileSize(14_300)).toBe('14 KB')
    expect(formatFileSize(2_500_000)).toBe('2.4 MB')
  })

  it('accepts the listed types up to 5 MB and explains the rest', () => {
    expect(fileProblem({ name: 'Screen.PNG', size: 100 })).toBeUndefined()
    expect(fileProblem({ name: 'page.html', size: 100 })).toContain('not accepted')
    expect(fileProblem({ name: 'no-extension', size: 100 })).toContain('not accepted')
    expect(fileProblem({ name: 'empty.txt', size: 0 })).toContain('empty')
    expect(fileProblem({ name: 'big.pdf', size: MAX_FILE_BYTES + 1 })).toContain('5 MB')
  })
})

describe('TicketAttachments', () => {
  it('lists files with a download link, size and who added them, and previews images', async () => {
    const wrapper = await mountSection([attachment(), attachment({ id: 2, fileName: 'screen.png', contentType: 'image/png', isImage: true })])

    expect(names(wrapper)).toEqual(['error-log.txt', 'screen.png'])
    const link = wrapper.get('a[title="Download error-log.txt"]')
    expect(link.attributes('href')).toBe('/api/tickets/5/attachments/1')
    expect(link.attributes('download')).toBe('error-log.txt')
    expect(wrapper.text()).toContain('2 KB · Alex Morgan')
    expect(wrapper.findAll('img').map((i) => i.attributes('src'))).toEqual(['/api/tickets/5/attachments/2'])
  })

  it('says so when there are no files', async () => {
    const wrapper = await mountSection()

    expect(wrapper.text()).toContain('No files yet')
  })

  it('uploads picked files, adds them to the list and reports the change', async () => {
    const wrapper = await mountSection()
    const upload = vi.spyOn(ticketsApi, 'addAttachment').mockImplementation(async (_id, file) => attachment({ id: 9, fileName: file.name }))

    await pick(wrapper, [new File(['hello'], 'notes.txt')])
    await flushPromises()

    expect(upload).toHaveBeenCalledWith(5, expect.objectContaining({ name: 'notes.txt' }))
    expect(names(wrapper)).toEqual(['notes.txt'])
    expect(wrapper.emitted('changed')).toHaveLength(1)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'success', message: 'File attached' })
  })

  it('does not send a file that breaks the rules, and says why', async () => {
    const wrapper = await mountSection()
    const upload = vi.spyOn(ticketsApi, 'addAttachment')

    await pick(wrapper, [new File(['<p>hi</p>'], 'page.html')])
    await flushPromises()

    expect(upload).not.toHaveBeenCalled()
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('page.html was not added') })
    expect(wrapper.emitted('changed')).toBeUndefined()
  })

  it('keeps the list and explains when the server refuses a file', async () => {
    const wrapper = await mountSection([attachment()])
    vi.spyOn(ticketsApi, 'addAttachment').mockRejectedValue(new ApiError(409, 'Too many files', 'A ticket can have up to 10 files.'))

    await pick(wrapper, [new File(['x'], 'more.txt')])
    await flushPromises()

    expect(names(wrapper)).toEqual(['error-log.txt'])
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('up to 10 files') })
  })

  it('stops offering uploads at ten files', async () => {
    const wrapper = await mountSection(Array.from({ length: 10 }, (_, i) => attachment({ id: i + 1, fileName: `f${i}.txt` })))

    expect(
      wrapper
        .findAll('button')
        .find((b) => b.text() === 'Add files')!
        .attributes('disabled'),
    ).toBeDefined()
    expect(wrapper.text()).toContain('maximum of 10 files')
  })

  it('asks before removing a file, then removes it', async () => {
    const wrapper = await mountSection([attachment(), attachment({ id: 2, fileName: 'second.txt' })])
    const remove = vi.spyOn(ticketsApi, 'deleteAttachment').mockResolvedValue(undefined)

    await wrapper.get('button[aria-label="Remove error-log.txt"]').trigger('click')
    expect(remove).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Remove error-log.txt?')

    Array.from(document.body.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Remove file')!
      .click()
    await flushPromises()

    expect(remove).toHaveBeenCalledWith(5, 1)
    expect(names(wrapper)).toEqual(['second.txt'])
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })

  it('offers a retry when the files cannot be loaded', async () => {
    const list = vi.spyOn(ticketsApi, 'attachments').mockRejectedValueOnce(new ApiError(500, 'Server error')).mockResolvedValueOnce([attachment()])
    const wrapper = mount(TicketAttachments, { props: { ticketId: 5 } })
    await flushPromises()
    expect(wrapper.text()).toContain("Couldn't load the attachments")

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await flushPromises()

    expect(list).toHaveBeenCalledTimes(2)
    expect(names(wrapper)).toEqual(['error-log.txt'])
  })
})

describe('attachments elsewhere', () => {
  it('shows a count on tickets that have files and nothing on those that do not', () => {
    expect(mount(AttachmentCount, { props: { count: 2 } }).text()).toContain('2 files attached')
    expect(mount(AttachmentCount, { props: { count: 0 } }).text()).toBe('')
  })

  it('describes files in the activity', () => {
    const change = (from: string | null, to: string | null) =>
      describeChange({ kind: 'change', id: 1, author: 'Alex', createdAt: '', field: 'attachment', from, to })
        .map((p) => p.text)
        .join('')

    expect(change(null, 'invoice.pdf')).toBe('attached invoice.pdf')
    expect(change('invoice.pdf', null)).toBe('removed the file invoice.pdf')
  })
})
