<script setup lang="ts">
import { computed } from 'vue'
import { useSelectCommit } from '@/components/ui/selectCommit'
import { TICKET_STATUSES, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/**
 * Status pill that is also a select, for changing status straight from the list. A keyboard user's
 * choice is saved on Enter or on leaving the pill, not on every arrow key (see useSelectCommit).
 */
const {
  status,
  ticketKey,
  disabled = false,
} = defineProps<{
  status: TicketStatus
  /** Display key for the accessible name, e.g. BILL-12. */
  ticketKey: string
  /** A change is saving. The pill stays focusable so keyboard users keep their place, but ignores choices. */
  disabled?: boolean
}>()

const emit = defineEmits<{ change: [status: TicketStatus] }>()

const STYLES: Record<TicketStatus, string> = {
  Open: 'bg-open-bg text-open-fg',
  InProgress: 'bg-progress-bg text-progress-fg',
  Resolved: 'bg-resolved-bg text-resolved-fg',
  Closed: 'bg-closed-bg text-closed-fg',
}

const { held, onKeydown, onChange, onBlur } = useSelectCommit<TicketStatus>((value) => {
  if (value !== status && !disabled) emit('change', value)
})
const shown = computed(() => held.value?.value ?? status)

function onSelect(event: Event) {
  const el = event.target as HTMLSelectElement
  onChange(el.value as TicketStatus)
  // Until the parent saves it, the pill shows the ticket's status (or the choice still being made).
  el.value = shown.value
}
</script>

<template>
  <span class="relative inline-flex">
    <select
      :value="shown"
      :aria-disabled="disabled || undefined"
      :aria-label="`Status of ${ticketKey}`"
      :class="[
        'h-7 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-transparent py-0 pr-6 pl-2 text-xs font-semibold',
        'hover:border-current/30 focus-visible:border-current aria-disabled:cursor-progress aria-disabled:opacity-70',
        STYLES[shown],
      ]"
      @change="onSelect"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <option v-for="s in TICKET_STATUSES" :key="s" :value="s">{{ STATUS_LABELS[s] }}</option>
    </select>
    <svg
      class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
      :class="STYLES[shown]"
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  </span>
</template>
