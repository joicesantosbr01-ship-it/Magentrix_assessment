<script setup lang="ts">
import { computed } from 'vue'
import { TICKET_VIEWS, type DashboardSummary, type TicketView } from '@/types/ticket'
import { VIEW_LABELS } from '@/utils/labels'

/** All tickets and the four saved views, each with how many tickets it holds right now. */
const { summary, active } = defineProps<{
  summary: DashboardSummary | null
  active: TicketView | null
}>()

const emit = defineEmits<{ select: [view: TicketView | null] }>()

const COUNT_KEYS: Record<TicketView, 'unreviewed' | 'overdue' | 'highOpen' | 'unassignedOpen'> = {
  Unreviewed: 'unreviewed',
  Overdue: 'overdue',
  High: 'highOpen',
  Unassigned: 'unassignedOpen',
}

const tabs = computed(() => [
  { view: null as TicketView | null, label: 'All tickets', count: summary?.total ?? null },
  ...TICKET_VIEWS.map((view) => ({ view: view as TicketView | null, label: VIEW_LABELS[view], count: summary ? summary[COUNT_KEYS[view]] : null })),
])
</script>

<template>
  <div role="group" aria-label="Saved views" class="flex gap-5 overflow-x-auto overflow-y-hidden border-b border-rule [scrollbar-width:thin]">
    <button
      v-for="tab in tabs"
      :key="tab.view ?? 'all'"
      type="button"
      :aria-pressed="active === tab.view"
      :class="[
        'flex h-10 shrink-0 items-center gap-1.5 border-b-[3px] font-semibold whitespace-nowrap',
        active === tab.view ? 'border-brand-700 text-brand-900' : 'border-transparent text-ink-muted hover:text-brand-900',
      ]"
      @click="emit('select', tab.view)"
    >
      {{ tab.label }}
      <span v-if="tab.count !== null" class="text-sm font-normal text-ink-muted tabular-nums">{{ tab.count }}</span>
    </button>
  </div>
</template>
