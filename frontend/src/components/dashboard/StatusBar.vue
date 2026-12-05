<script setup lang="ts">
import { computed } from 'vue'
import { TICKET_STATUSES, type DashboardSummary, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/** The share of tickets in each status as one thin bar, with a labelled count per status that filters the list. */
const { byStatus, total, activeStatus } = defineProps<{
  byStatus: DashboardSummary['byStatus'] | null
  total: number
  /** The single status the list is filtered to, if any. */
  activeStatus: TicketStatus | null
}>()

const emit = defineEmits<{ select: [status: TicketStatus | null] }>()

const KEYS: Record<TicketStatus, keyof DashboardSummary['byStatus']> = { Open: 'open', InProgress: 'inProgress', Resolved: 'resolved', Closed: 'closed' }
const BARS: Record<TicketStatus, string> = { Open: 'bg-open-bar', InProgress: 'bg-progress-bar', Resolved: 'bg-resolved-bar', Closed: 'bg-closed-bar' }

const rows = computed(() =>
  TICKET_STATUSES.map((status) => {
    const count = byStatus?.[KEYS[status]] ?? 0
    return { status, label: STATUS_LABELS[status], count, share: total ? (count / total) * 100 : 0 }
  }),
)
const barLabel = computed(() => `Tickets by status: ${rows.value.map((r) => `${r.label} ${r.count}`).join(', ')}`)
</script>

<template>
  <section aria-labelledby="status-heading" class="flex flex-col gap-2">
    <h2 id="status-heading" class="sr-only">Tickets by status</h2>
    <div role="img" :aria-label="barLabel" class="flex h-2 gap-0.5 overflow-hidden rounded-full bg-track">
      <span v-for="row in rows" v-show="row.count > 0" :key="row.status" :class="['h-full', BARS[row.status]]" :style="{ width: `${row.share}%` }" />
    </div>
    <ul class="flex flex-wrap gap-x-1 gap-y-1">
      <li v-for="row in rows" :key="row.status">
        <button
          type="button"
          :aria-pressed="activeStatus === row.status"
          :class="[
            'flex h-7 items-center gap-1.5 rounded-(--radius-control) px-2 text-sm',
            activeStatus === row.status ? 'bg-brand-100 font-semibold text-brand-900' : 'text-ink-muted hover:bg-lane hover:text-ink',
          ]"
          @click="emit('select', activeStatus === row.status ? null : row.status)"
        >
          <span :class="['size-2.5 rounded-[2px]', BARS[row.status]]" aria-hidden="true" />
          {{ row.label }}
          <span class="font-semibold text-ink tabular-nums">{{ row.count }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>
