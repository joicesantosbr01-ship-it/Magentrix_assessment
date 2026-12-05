<script setup lang="ts">
import type { TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

const { status } = defineProps<{ status: TicketStatus }>()

const STYLES: Record<TicketStatus, string> = {
  Open: 'bg-open-bg text-open-fg',
  InProgress: 'bg-progress-bg text-progress-fg',
  Resolved: 'bg-resolved-bg text-resolved-fg',
  Closed: 'bg-closed-bg text-closed-fg',
}
// The dot shape changes too, so statuses differ by more than colour.
const DOTS: Record<TicketStatus, string> = {
  Open: 'rounded-full border-2 border-current',
  InProgress: 'rounded-full border-2 border-current border-r-transparent',
  Resolved: 'rounded-full bg-current',
  Closed: 'rounded-[2px] bg-current',
}
</script>

<template>
  <span :class="['inline-flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-xs leading-none font-semibold whitespace-nowrap', STYLES[status]]">
    <span :class="['size-2', DOTS[status]]" aria-hidden="true" />
    {{ STATUS_LABELS[status] }}
  </span>
</template>
