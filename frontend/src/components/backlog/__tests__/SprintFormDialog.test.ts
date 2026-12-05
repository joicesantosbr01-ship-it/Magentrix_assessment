import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SprintFormDialog from '@/components/backlog/SprintFormDialog.vue'
import { useSprintsStore } from '@/stores/sprints'
import type { Sprint } from '@/types/project'
import { addDays } from '@/utils/sprint'
import { sprintDateBounds } from '@/utils/validation'

const SPRINT: Sprint = {
  id: 4,
  projectKey: 'SUP',
  name: 'Sprint 4',
  goal: null,
  startDate: '2026-12-07',
  endDate: '2026-12-21',
  state: 'Planned',
  total: 0,
  done: 0,
  totalPoints: 0,
  donePoints: 0,
  createdAt: '2026-12-05T09:00:00Z',
  completedAt: null,
}

let wrapper: VueWrapper | undefined

beforeEach(() => setActivePinia(createPinia()))

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

async function editAndSave(change: (inputs: HTMLInputElement[]) => void) {
  const update = vi.spyOn(useSprintsStore(), 'update').mockResolvedValue({ ok: true, value: SPRINT })
  wrapper = mount(SprintFormDialog, { props: { sprint: null }, attachTo: document.body })
  // The dialog fills its fields when it is opened, i.e. when the sprint is set.
  await wrapper.setProps({ sprint: SPRINT })
  await flushPromises()

  const dates = [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')]
  change(dates)
  for (const input of dates) input.dispatchEvent(new Event('input'))
  document.querySelector('form')!.dispatchEvent(new Event('submit'))
  await flushPromises()
  return update
}

describe('SprintFormDialog', () => {
  it('clears a date that was emptied instead of silently keeping it', async () => {
    const update = await editAndSave(([, end]) => (end!.value = ''))

    expect(update).toHaveBeenCalledWith(SPRINT.id, { name: 'Sprint 4', goal: '', startDate: '2026-12-07', clearEndDate: true })
  })

  it('sends changed dates as they are', async () => {
    const update = await editAndSave(([start]) => (start!.value = '2026-12-08'))

    expect(update).toHaveBeenCalledWith(SPRINT.id, { name: 'Sprint 4', goal: '', startDate: '2026-12-08', endDate: '2026-12-21' })
  })

  it('checks the API date rules before saving, and limits the pickers to them', async () => {
    const update = await editAndSave(([, end]) => (end!.value = addDays(SPRINT.startDate!, 91)))

    expect(update).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('A sprint can be at most 90 days long.')
    const [start, end] = [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')]
    const { min, max } = sprintDateBounds()
    expect([start!.min, start!.max]).toEqual([min, max])
    expect([end!.min, end!.max]).toEqual([addDays(SPRINT.startDate!, 1), addDays(SPRINT.startDate!, 90)])
  })
})
