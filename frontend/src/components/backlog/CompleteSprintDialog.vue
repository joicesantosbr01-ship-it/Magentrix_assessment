<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import { useSprintsStore } from '@/stores/sprints'
import { useToastStore } from '@/stores/toasts'
import type { Sprint } from '@/types/project'

/**
 * Completes the active sprint. Done tickets stay in it; when some are not done, the manager chooses
 * whether they go to the backlog or to a planned sprint. Open it by setting the sprint.
 */
const sprint = defineModel<Sprint | null>('sprint', { required: true })
const emit = defineEmits<{ completed: [] }>()

const sprints = useSprintsStore()
const toasts = useToastStore()

const BACKLOG_VALUE = 'backlog'
const target = shallowRef(BACKLOG_VALUE)
const submitting = shallowRef(false)

const open = computed({
  get: () => sprint.value !== null,
  set: (value) => {
    if (!value) sprint.value = null
  },
})

const unfinished = computed(() => (sprint.value ? sprint.value.total - sprint.value.done : 0))
const options = computed<SelectOption<string>[]>(() => [
  ...sprints.planned.map((s) => ({ value: String(s.id), label: s.name })),
  { value: BACKLOG_VALUE, label: 'Backlog' },
])

// The next planned sprint is where unfinished work usually goes.
watch(sprint, (value) => {
  if (value) target.value = sprints.planned[0] ? String(sprints.planned[0].id) : BACKLOG_VALUE
})

function plural(count: number) {
  return `${count} ${count === 1 ? 'ticket' : 'tickets'}`
}

async function complete() {
  const current = sprint.value
  if (!current) return
  submitting.value = true
  const moveTo = unfinished.value > 0 && target.value !== BACKLOG_VALUE ? Number(target.value) : null
  const result = await sprints.complete(current.id, moveTo)
  submitting.value = false

  if (!result.ok) {
    toasts.error(result.error.isNetworkError ? `Couldn't complete ${current.name}: the server can't be reached.` : `Couldn't complete ${current.name}: ${result.error.message}`)
    return
  }
  const { movedTickets, movedTo } = result.value
  toasts.success(movedTickets ? `${current.name} completed. ${plural(movedTickets)} moved to ${movedTo}.` : `${current.name} completed`)
  sprint.value = null
  emit('completed')
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="sprint ? `Complete ${sprint.name}?` : ''" size="sm" :show-close="false">
    <template v-if="sprint">
      <p class="leading-relaxed text-ink-muted">
        <strong class="font-semibold text-ink">{{ plural(sprint.done) }} done</strong>
        <template v-if="unfinished > 0">
          and <strong class="font-semibold text-ink">{{ unfinished }} not done</strong>. Done tickets stay in the sprint.
        </template>
        <template v-else>. Nothing is left unfinished.</template>
      </p>
      <BaseSelect v-if="unfinished > 0" v-model="target" :label="`Move the ${plural(unfinished)} that ${unfinished === 1 ? 'is' : 'are'} not done to`" :options="options" />
    </template>
    <template #footer>
      <BaseButton data-autofocus :disabled="submitting" @click="open = false">Cancel</BaseButton>
      <BaseButton variant="primary" :loading="submitting" @click="complete">Complete sprint</BaseButton>
    </template>
  </BaseDialog>
</template>
