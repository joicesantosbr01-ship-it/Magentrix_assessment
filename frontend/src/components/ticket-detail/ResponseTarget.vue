<script setup lang="ts">
import { computed } from 'vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import { useNow } from '@/composables/useNow'
import type { Ticket, TicketPriority } from '@/types/ticket'
import { formatDateTime } from '@/utils/format'

const { ticket } = defineProps<{ ticket: Ticket }>()

const TARGETS: Record<TicketPriority, { hours: number; text: string }> = {
  High: { hours: 4, text: '4 hours' },
  Medium: { hours: 24, text: '24 hours' },
  Low: { hours: 72, text: '72 hours' },
}
const BARS = { Overdue: 'bg-high-bar', DueSoon: 'bg-medium-bar', OnTrack: 'bg-brand-500', Met: 'bg-resolved-bar', Missed: 'bg-missed-fg' } as const

const now = useNow()

/** How much of the response window has been used, 0–100. */
const used = computed(() => {
  const start = new Date(ticket.createdAt).getTime()
  const due = new Date(ticket.responseDueAt).getTime()
  const end = ticket.firstResponseAt ? new Date(ticket.firstResponseAt).getTime() : now.value.getTime()
  if (due <= start) return 100
  return Math.min(100, Math.max(0, ((end - start) / (due - start)) * 100))
})

/** The priority changed after a reply or a missed deadline, so the deadline still belongs to the old one. */
const settledEarlier = computed(
  () => Math.abs(Date.parse(ticket.responseDueAt) - Date.parse(ticket.createdAt) - TARGETS[ticket.priority].hours * 3_600_000) > 60_000,
)

const detail = computed(() =>
  ticket.firstResponseAt ? `First response ${formatDateTime(ticket.firstResponseAt)}` : `Due ${formatDateTime(ticket.responseDueAt)}`,
)
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div class="flex items-center justify-between gap-2">
      <h3 class="font-sans text-sm font-semibold text-ink-soft">First response target</h3>
      <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
    </div>
    <div
      class="h-2 overflow-hidden rounded-full bg-track"
      role="progressbar"
      aria-label="Response window used"
      :aria-valuenow="Math.round(used)"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span :class="['block h-full rounded-full', BARS[ticket.responseState]]" :style="{ width: `${used}%` }" />
    </div>
    <p class="text-xs text-ink-muted">{{ detail }}</p>
    <p class="text-xs leading-relaxed text-ink-faint">
      <template v-if="settledEarlier">This target was set before the priority changed. A reply or a missed deadline keeps it as it was.</template>
      <template v-else>{{ ticket.priority }} priority tickets need a first response within {{ TARGETS[ticket.priority].text }}.</template>
      A comment or moving the ticket out of Open counts as the first response.
    </p>
  </div>
</template>
