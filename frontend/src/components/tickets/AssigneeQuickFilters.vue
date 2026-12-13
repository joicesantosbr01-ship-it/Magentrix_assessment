<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import type { WorkloadEntry } from '@/types/ticket'
import { initials } from '@/utils/format'

/**
 * One toggle per person (and one for Unassigned), the way a board shows its team. With `workload` each
 * shows how much active work that person has and how much of it is High priority; without, avatars only.
 */
const { team, workload, active } = defineProps<{
  team: readonly string[]
  /** Open + in progress per assignee, most first. Leave out to show avatars without counts. */
  workload?: readonly WorkloadEntry[]
  /** The current assignee filter: a name, 'none' or null. */
  active: string | null
}>()

const emit = defineEmits<{ select: [assignee: string | null] }>()

const people = computed(() => {
  if (workload?.length) {
    return workload.map((w) => ({ key: w.assignee ?? 'none', name: w.assignee, active: w.active as number | null, high: w.high }))
  }
  return [
    ...team.map((name) => ({ key: name, name: name as string | null, active: null, high: 0 })),
    { key: 'none', name: null, active: null, high: 0 },
  ]
})

function describe(person: { name: string | null; active: number | null; high: number }) {
  const name = person.name ?? 'Unassigned'
  return person.active === null ? name : `${name}: ${person.active} active, ${person.high} high priority`
}
</script>

<template>
  <div role="group" aria-label="Filter by assignee" class="flex flex-wrap items-center gap-1.5">
    <button
      v-for="person in people"
      :key="person.key"
      type="button"
      :aria-pressed="active === person.key"
      :aria-label="describe(person)"
      :title="describe(person)"
      :class="[
        'flex h-[38px] items-center gap-1.5 rounded-full border-[1.5px] py-0 pr-2.5 pl-1',
        active === person.key ? 'border-brand-700 bg-brand-100 text-brand-900' : 'border-transparent text-ink-soft hover:bg-lane',
        person.active === null && 'pr-1',
      ]"
      @click="emit('select', active === person.key ? null : person.key)"
    >
      <span
        v-if="person.name"
        class="flex size-7 items-center justify-center rounded-full bg-brand-200 text-[11px] font-bold text-brand-900"
        aria-hidden="true"
      >
        {{ initials(person.name) }}
      </span>
      <span
        v-else
        class="flex size-7 items-center justify-center rounded-full border-[1.5px] border-dashed border-ink-faint/60 text-ink-muted"
        aria-hidden="true"
      >
        <AppIcon name="userX" :size="13" />
      </span>
      <span v-if="person.active !== null" class="flex items-baseline gap-1 leading-none" aria-hidden="true">
        <span class="font-display text-base font-bold tabular-nums">{{ person.active }}</span>
        <span v-if="person.high" class="text-xs font-semibold text-high-fg">{{ person.high }} high</span>
      </span>
    </button>
  </div>
</template>
