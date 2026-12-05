<script setup lang="ts">
import { TICKET_STATUSES, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/** Status pill that is also a select, for changing status straight from the list. */
const { status, ticketKey, disabled = false } = defineProps<{
  status: TicketStatus
  /** Display key for the accessible name, e.g. BILL-12. */
  ticketKey: string
  disabled?: boolean
}>()

const emit = defineEmits<{ change: [status: TicketStatus] }>()

const STYLES: Record<TicketStatus, string> = {
  Open: 'bg-open-bg text-open-fg',
  InProgress: 'bg-progress-bg text-progress-fg',
  Resolved: 'bg-resolved-bg text-resolved-fg',
  Closed: 'bg-closed-bg text-closed-fg',
}

function onChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value as TicketStatus
  if (value !== status) emit('change', value)
}
</script>

<template>
  <span class="relative inline-flex">
    <select
      :value="status"
      :disabled="disabled"
      :aria-label="`Status of ${ticketKey}`"
      :class="[
        'h-7 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-transparent py-0 pr-6 pl-2 text-xs font-semibold',
        'hover:border-current/30 focus-visible:border-current disabled:cursor-progress disabled:opacity-70',
        STYLES[status],
      ]"
      @change="onChange"
    >
      <option v-for="s in TICKET_STATUSES" :key="s" :value="s">{{ STATUS_LABELS[s] }}</option>
    </select>
    <svg
      class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
      :class="STYLES[status]"
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  </span>
</template>
