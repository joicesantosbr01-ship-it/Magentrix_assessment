<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from 'vue'
import BoardColumn from './BoardColumn.vue'
import DeleteTicketDialog from '@/components/tickets/DeleteTicketDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useDragAutoScroll, useTicketDropMonitor } from '@/composables/useTicketDrag'
import { useBoardStore } from '@/stores/board'
import { useTicketsStore } from '@/stores/tickets'
import { TICKET_STATUSES, type Ticket, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/**
 * The four status columns of the active sprint. Every way of moving a ticket (drop, "Move to",
 * Shift+arrow) ends in the same store call; this component adds what the manager perceives:
 * the settle animation, the announcement for screen readers and keeping focus on the moved card.
 */
const { filtersActive = false } = defineProps<{ filtersActive?: boolean }>()
const emit = defineEmits<{ clearFilters: [] }>()

const board = useBoardStore()
const tickets = useTicketsStore()

const scroller = useTemplateRef<HTMLElement>('scroller')
const announcement = shallowRef('')
const settlingId = shallowRef<number | null>(null)
const deleting = shallowRef<Ticket | null>(null)
let settleTimer: ReturnType<typeof setTimeout> | undefined

function settle(id: number) {
  settlingId.value = id
  clearTimeout(settleTimer)
  settleTimer = setTimeout(() => (settlingId.value = null), 300)
}

async function focusCard(id: number) {
  await nextTick()
  scroller.value?.querySelector<HTMLElement>(`[data-ticket-id="${id}"] [data-card]`)?.focus()
}

async function move(ticket: Ticket, to: TicketStatus, index?: number, keepFocus = false) {
  const from = ticket.status
  if (from === to && index === undefined) return
  const pending = board.move(ticket.id, to, index)
  if (from !== to) settle(ticket.id)
  if (keepFocus) void focusCard(ticket.id)

  const result = await pending
  if (from === to) return
  announcement.value = result.ok
    ? `${ticket.key} moved to ${STATUS_LABELS[to]}`
    : `Couldn't move ${ticket.key}. It is back in ${STATUS_LABELS[from]}.`
  if (keepFocus && !result.ok) void focusCard(ticket.id)
}

function step(ticket: Ticket, direction: 1 | -1) {
  const next = TICKET_STATUSES[TICKET_STATUSES.indexOf(ticket.status) + direction]
  if (next) void move(ticket, next, undefined, true)
}

useTicketDropMonitor((ticketId, target, index) => {
  const ticket = tickets.byId[ticketId]
  if (ticket && target.kind === 'status') void move(ticket, target.status, index)
})
useDragAutoScroll(scroller)
</script>

<template>
  <div>
    <EmptyState
      v-if="board.loaded && board.totalCards === 0 && filtersActive"
      icon="search"
      title="No tickets match these filters"
      message="Try a different search or fewer filters."
    >
      <BaseButton @click="emit('clearFilters')">Clear all filters</BaseButton>
    </EmptyState>

    <!-- Four columns side by side when they fit; below that they scroll sideways one at a time. -->
    <div
      v-else
      ref="scroller"
      class="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:snap-none lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0"
    >
      <BoardColumn
        v-for="status in TICKET_STATUSES"
        :key="status"
        :status="status"
        :column="board.columns[status]"
        :cards="board.cardsIn(status)"
        :is-saving="tickets.isSaving"
        :settling-id="settlingId"
        class="w-[86vw] max-w-sm shrink-0 snap-center sm:w-[46vw] lg:w-auto lg:max-w-none"
        @move="(ticket, to) => move(ticket, to, undefined, true)"
        @step="step"
        @delete="deleting = $event"
        @load-more="board.loadMore(status)"
        @retry="board.retryColumn(status)"
      />
    </div>

    <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
    <DeleteTicketDialog v-model:ticket="deleting" @confirm="tickets.deleteTicket($event.id)" />
  </div>
</template>
