<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue'
import BoardColumn from './BoardColumn.vue'
import DeleteTicketDialog from '@/components/tickets/DeleteTicketDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useDragAutoScroll, useTicketDropMonitor } from '@/composables/useTicketDrag'
import { useBoardStore } from '@/stores/board'
import { usePreferencesStore } from '@/stores/preferences'
import { useTicketsStore } from '@/stores/tickets'
import { TICKET_STATUSES, type Ticket, type TicketStatus } from '@/types/ticket'

/**
 * The four status columns of the board. Every way of moving a ticket (drop, "Move to",
 * Shift+arrow) ends in the same store call; this component adds what the manager perceives:
 * the settle animation and keeping focus on the moved card. The result is announced by the toast.
 */
const { filtersActive = false, highlight = null } = defineProps<{
  filtersActive?: boolean
  /** Email of the customer whose tickets are picked out. */
  highlight?: string | null
}>()
const emit = defineEmits<{ clearFilters: [] }>()

const board = useBoardStore()
const tickets = useTicketsStore()
const preferences = usePreferencesStore()

const scroller = useTemplateRef<HTMLElement>('scroller')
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
  // A card moved into the collapsed column is not on screen; focus goes to the button that shows it.
  const target = scroller.value?.querySelector<HTMLElement>(`[data-ticket-id="${id}"] [data-card]`)
  ;(target ?? scroller.value?.querySelector<HTMLElement>('[data-expand]'))?.focus()
}

async function move(ticket: Ticket, to: TicketStatus, index?: number, keepFocus = false) {
  const from = ticket.status
  if (from === to && index === undefined) return
  const pending = board.move(ticket.id, to, index)
  if (from !== to) settle(ticket.id)
  if (keepFocus) void focusCard(ticket.id)

  const result = await pending
  if (from !== to && keepFocus && !result.ok) void focusCard(ticket.id)
}

function step(ticket: Ticket, direction: 1 | -1) {
  const next = TICKET_STATUSES[TICKET_STATUSES.indexOf(ticket.status) + direction]
  if (next) void move(ticket, next, undefined, true)
}

useTicketDropMonitor((ticketId, status, index) => {
  const ticket = tickets.byId[ticketId]
  if (ticket) void move(ticket, status, index)
})
useDragAutoScroll(scroller)

// Only a board that loaded can say nothing matches; a failed column shows its own error and Try again.
const noMatches = computed(() => filtersActive && board.totalCards === 0 && TICKET_STATUSES.every((s) => board.columns[s].status === 'ready'))
</script>

<template>
  <div>
    <EmptyState v-if="noMatches" icon="search" title="No tickets match these filters" message="Try a different search or fewer filters.">
      <BaseButton @click="emit('clearFilters')">Clear all filters</BaseButton>
    </EmptyState>

    <!-- Four columns side by side when they fit; below that they scroll sideways one at a time. -->
    <div
      v-else
      ref="scroller"
      :class="[
        'relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:snap-none lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0',
        preferences.closedCollapsed ? 'lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]' : 'lg:grid-cols-4',
      ]"
    >
      <BoardColumn
        v-for="status in TICKET_STATUSES"
        :key="status"
        :status="status"
        :column="board.columns[status]"
        :cards="board.cardsIn(status)"
        :is-saving="tickets.isSaving"
        :settling-id="settlingId"
        :highlight="highlight"
        :collapsible="status === 'Closed'"
        :collapsed="status === 'Closed' && preferences.closedCollapsed"
        :class="[
          'shrink-0 snap-center',
          status === 'Closed' && preferences.closedCollapsed ? 'w-14' : 'w-[86vw] max-w-sm sm:w-[46vw] lg:w-auto lg:max-w-none',
        ]"
        @toggle="preferences.closedCollapsed = !preferences.closedCollapsed"
        @move="(ticket, to) => move(ticket, to, undefined, true)"
        @step="step"
        @delete="deleting = $event"
        @load-more="board.loadMore(status)"
        @retry="board.retryColumn(status)"
      />
    </div>

    <DeleteTicketDialog v-model:ticket="deleting" @confirm="tickets.deleteTicket($event.id)" />
  </div>
</template>
