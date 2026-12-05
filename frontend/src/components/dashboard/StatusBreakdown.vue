<script setup lang="ts">
import { computed } from 'vue'
import { TICKET_STATUSES, type DashboardSummary, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

const { byStatus, total, activeStatus } = defineProps<{
  byStatus: DashboardSummary['byStatus'] | null
  total: number
  /** The single status the list is filtered to, if any. */
  activeStatus: TicketStatus | null
}>()

const emit = defineEmits<{ select: [status: TicketStatus | null] }>()

const KEYS: Record<TicketStatus, keyof DashboardSummary['byStatus']> = {
  Open: 'open',
  InProgress: 'inProgress',
  Resolved: 'resolved',
  Closed: 'closed',
}
const BARS: Record<TicketStatus, string> = {
  Open: 'bg-open-bar',
  InProgress: 'bg-progress-bar',
  Resolved: 'bg-resolved-bar',
  Closed: 'bg-closed-bar',
}

const rows = computed(() =>
  TICKET_STATUSES.map((status) => {
    const count = byStatus?.[KEYS[status]] ?? 0
    return { status, label: STATUS_LABELS[status], count, share: total ? (count / total) * 100 : 0 }
  }),
)
const barLabel = computed(() => `Tickets by status: ${rows.value.map((r) => `${r.label} ${r.count}`).join(', ')}`)
</script>

<template>
  <section aria-labelledby="status-heading" class="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
    <div class="flex items-baseline justify-between">
      <h2 id="status-heading" class="font-display text-base font-bold text-ink">Tickets by status</h2>
      <span class="text-[13px] text-ink-muted tabular-nums">{{ total }} total</span>
    </div>
    <div role="img" :aria-label="barLabel" class="flex h-3 gap-[3px] overflow-hidden rounded-full bg-track">
      <span
        v-for="row in rows"
        v-show="row.count > 0"
        :key="row.status"
        :class="['h-full transition-[width] duration-500', BARS[row.status]]"
        :style="{ width: `${row.share}%` }"
      />
    </div>
    <ul class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <li v-for="row in rows" :key="row.status">
        <button
          type="button"
          :aria-pressed="activeStatus === row.status"
          :class="[
            'flex w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors',
            activeStatus === row.status ? 'border-brand-600 bg-brand-50' : 'border-line-soft hover:border-brand-200 hover:bg-surface-muted',
          ]"
          @click="emit('select', activeStatus === row.status ? null : row.status)"
        >
          <span class="flex items-center gap-2 text-[13px] text-ink-muted">
            <span :class="['size-2.5 rounded-[3px]', BARS[row.status]]" aria-hidden="true" />
            {{ row.label }}
          </span>
          <span class="font-display text-xl font-bold text-ink tabular-nums">{{ row.count }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>
