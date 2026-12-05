<script setup lang="ts">
import { computed, nextTick, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseTextarea from '@/components/ui/BaseTextarea.vue'
import { useSprintsStore } from '@/stores/sprints'
import { useToastStore } from '@/stores/toasts'
import type { Sprint } from '@/types/project'
import { addDays, toIsoDay } from '@/utils/sprint'
import { SPRINT_LIMITS, SPRINT_MESSAGES, sprintDateBounds, validateSprintDates, validateSprintName } from '@/utils/validation'

/**
 * Edits a sprint's name, goal and dates, or starts it (`mode: 'start'`), which also asks for the dates
 * it runs: today and two weeks from today unless the sprint already has them. Open it by setting the sprint.
 */
const sprint = defineModel<Sprint | null>('sprint', { required: true })
const { mode = 'edit' } = defineProps<{ mode?: 'edit' | 'start' }>()

const sprints = useSprintsStore()
const toasts = useToastStore()

type Field = 'name' | 'goal' | 'startDate' | 'endDate'
const values = reactive({ name: '', goal: '', startDate: '', endDate: '' })
const errors = reactive<Partial<Record<Field, string>>>({})
const submitting = shallowRef(false)
const form = useTemplateRef<HTMLFormElement>('form')

const open = computed({
  get: () => sprint.value !== null,
  set: (value) => {
    if (!value) sprint.value = null
  },
})

watch(sprint, (value) => {
  if (!value) return
  const start = value.startDate ?? (mode === 'start' ? toIsoDay(new Date()) : '')
  Object.assign(values, {
    name: value.name,
    goal: value.goal ?? '',
    startDate: start,
    endDate: value.endDate ?? (mode === 'start' ? addDays(start, 14) : ''),
  })
  for (const key of Object.keys(errors) as Field[]) delete errors[key]
})

// The API's date rules as input limits, so the picker offers only days it accepts (validate() still checks
// typed ones). Worked out again each time the dialog opens, so "today" is current.
const bounds = computed(() => (sprint.value ? sprintDateBounds() : { min: '', max: '' }))
const endBounds = computed(() => {
  const { min, max } = bounds.value
  const start = values.startDate
  if (!start || start < min || start > max) return { min, max }
  const longest = addDays(start, SPRINT_LIMITS.maxLengthDays)
  return { min: addDays(start, 1), max: longest < max ? longest : max }
})

function showErrors(next: Partial<Record<Field, string>>) {
  for (const key of Object.keys(errors) as Field[]) delete errors[key]
  Object.assign(errors, next)
  void nextTick(() => form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

function validate(): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = { ...validateSprintDates(values.startDate, values.endDate, mode === 'start') }
  const name = validateSprintName(values.name)
  if (name) found.name = name
  if (values.goal.trim().length > 200) found.goal = SPRINT_MESSAGES.goal
  return found
}

async function submit() {
  const current = sprint.value
  if (!current) return
  const found = validate()
  if (Object.keys(found).length) return showErrors(found)

  submitting.value = true
  const details = { name: values.name.trim(), goal: values.goal.trim() }
  const dates = { startDate: values.startDate, endDate: values.endDate }
  // Starting saves the name and goal first, so a refused start (e.g. another sprint is active) loses nothing typed.
  // An emptied date field clears that date (the server refuses it for an active sprint and says so on the field).
  let result = await sprints.update(current.id, mode === 'start' ? details : {
    ...details,
    ...(dates.startDate ? { startDate: dates.startDate } : current.startDate && { clearStartDate: true }),
    ...(dates.endDate ? { endDate: dates.endDate } : current.endDate && { clearEndDate: true }),
  })
  if (result.ok && mode === 'start') result = await sprints.start(current.id, dates)
  submitting.value = false

  if (result.ok) {
    toasts.success(mode === 'start' ? `${result.value.name} started` : `${result.value.name} updated`)
    sprint.value = null
    return
  }
  const error = result.error
  const fields = error.fieldErrors as Partial<Record<Field, string>>
  if (fields.name || fields.goal || fields.startDate || fields.endDate) return showErrors(fields)
  toasts.error(error.isNetworkError ? "Couldn't save the sprint: the server can't be reached." : `Couldn't ${mode === 'start' ? 'start' : 'save'} the sprint: ${error.message}`)
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="sprint ? (mode === 'start' ? `Start ${sprint.name}` : `Edit ${sprint.name}`) : ''">
    <form v-if="sprint" ref="form" novalidate class="flex flex-col gap-4" @submit.prevent="submit">
      <p v-if="mode === 'start'" class="text-ink-muted">
        {{ sprint.total }} {{ sprint.total === 1 ? 'ticket' : 'tickets' }} will appear on the board when the sprint starts.
      </p>
      <BaseInput v-model="values.name" label="Name" :maxlength="60" autocomplete="off" :error="errors.name" />
      <BaseTextarea v-model="values.goal" label="Goal" :rows="2" :maxlength="200" :error="errors.goal" hint="Optional. One sentence on what this sprint should achieve." />
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BaseInput v-model="values.startDate" label="Start date" type="date" :min="bounds.min" :max="bounds.max" :error="errors.startDate" />
        <BaseInput v-model="values.endDate" label="End date" type="date" :min="endBounds.min" :max="endBounds.max" :error="errors.endDate" />
      </div>
      <div class="flex justify-end gap-2 pt-1">
        <BaseButton :disabled="submitting" @click="open = false">Cancel</BaseButton>
        <BaseButton type="submit" variant="primary" :icon="mode === 'start' ? 'play' : undefined" :loading="submitting">
          {{ mode === 'start' ? 'Start sprint' : 'Save changes' }}
        </BaseButton>
      </div>
    </form>
  </BaseDialog>
</template>
