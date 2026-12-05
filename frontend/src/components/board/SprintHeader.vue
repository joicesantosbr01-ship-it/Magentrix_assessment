<script setup lang="ts">
import { computed } from 'vue'
import { useNow } from '@/composables/useNow'
import type { Sprint } from '@/types/project'
import { formatSprintDates, sprintTiming } from '@/utils/sprint'

/** The running sprint at a glance: its goal, its dates, how long is left and how much is done. */
const { sprint } = defineProps<{ sprint: Sprint }>()
defineSlots<{ actions?(): unknown }>()

const now = useNow()
const timing = computed(() => sprintTiming(sprint, now.value))
const progress = computed(() => (sprint.total ? Math.round((sprint.done / sprint.total) * 100) : 0))
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div class="flex min-w-0 flex-col gap-1.5">
      <h1 class="text-3xl leading-tight font-bold text-ink">{{ sprint.name }}</h1>
      <p v-if="sprint.goal" class="max-w-[70ch] text-lg text-ink-soft">{{ sprint.goal }}</p>
      <dl class="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ink-muted">
        <div>
          <dt class="sr-only">Dates</dt>
          <dd>{{ formatSprintDates(sprint) }}</dd>
        </div>
        <div v-if="timing">
          <dt class="sr-only">Time left</dt>
          <dd :class="['font-semibold', timing.overdue ? 'text-high-fg' : 'text-ink']">{{ timing.label }}</dd>
        </div>
        <div class="flex items-center gap-2.5">
          <dt class="sr-only">Progress</dt>
          <dd class="font-semibold text-ink tabular-nums">{{ sprint.done }} of {{ sprint.total }} done</dd>
          <dd
            class="h-2 w-32 overflow-hidden rounded-full bg-track"
            role="progressbar"
            aria-label="Tickets done"
            :aria-valuenow="progress"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span class="block h-full rounded-full bg-resolved-bar" :style="{ width: `${progress}%` }" />
          </dd>
        </div>
        <div v-if="sprint.totalPoints > 0">
          <dt class="sr-only">Story points</dt>
          <dd class="tabular-nums">{{ sprint.donePoints }} of {{ sprint.totalPoints }} points</dd>
        </div>
      </dl>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
