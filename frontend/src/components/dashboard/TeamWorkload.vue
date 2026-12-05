<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import type { WorkloadEntry } from '@/types/ticket'
import { initials } from '@/utils/format'

const { workload, activeAssignee } = defineProps<{
  workload: readonly WorkloadEntry[]
  /** The assignee filter on the list: a name, 'none' or null. */
  activeAssignee: string | null
}>()

const emit = defineEmits<{ select: [assignee: string | null] }>()

const max = computed(() => Math.max(1, ...workload.map((w) => w.active)))
const rows = computed(() =>
  workload.map((w) => ({ ...w, key: w.assignee ?? 'none', width: (w.active / max.value) * 100 })),
)
</script>

<template>
  <section aria-labelledby="workload-heading" class="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
    <div class="flex items-baseline justify-between">
      <h2 id="workload-heading" class="font-display text-base font-bold text-ink">Team workload</h2>
      <span class="text-[13px] text-ink-muted">Open + in progress</span>
    </div>
    <ul class="flex flex-col gap-1">
      <li v-for="row in rows" :key="row.key">
        <button
          type="button"
          :aria-pressed="activeAssignee === row.key"
          :aria-label="`${row.assignee ?? 'Unassigned'}: ${row.active} active, ${row.high} high priority`"
          :class="[
            'grid w-full grid-cols-[28px_minmax(0,7.5rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors',
            activeAssignee === row.key ? 'bg-brand-50' : 'hover:bg-surface-muted',
          ]"
          @click="emit('select', activeAssignee === row.key ? null : row.key)"
        >
          <span
            v-if="row.assignee"
            class="flex size-7 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800"
            aria-hidden="true"
          >
            {{ initials(row.assignee) }}
          </span>
          <span v-else class="flex size-7 items-center justify-center rounded-full border border-dashed border-ink-faint/50 text-ink-faint" aria-hidden="true">
            <AppIcon name="userX" :size="13" />
          </span>
          <span :class="['truncate text-[13px] font-semibold', row.assignee ? 'text-ink' : 'text-ink-muted']">
            {{ row.assignee ?? 'Unassigned' }}
          </span>
          <span class="h-2 overflow-hidden rounded-full bg-track" aria-hidden="true">
            <span class="block h-full rounded-full bg-brand-500 transition-[width] duration-500" :style="{ width: `${row.width}%` }" />
          </span>
          <span class="flex items-baseline gap-1.5 text-right whitespace-nowrap">
            <span class="font-display text-[15px] font-bold text-ink tabular-nums">{{ row.active }}</span>
            <span :class="['text-xs', row.high ? 'font-semibold text-high-fg' : 'text-ink-faint']">{{ row.high }} high</span>
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>
