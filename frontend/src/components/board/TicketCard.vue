<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import AssigneeChip from '@/components/tickets/AssigneeChip.vue'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useDraggableTicket } from '@/composables/useTicketDrag'
import { TICKET_STATUSES, type Ticket, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/**
 * A ticket on the board. It can be dragged to another column, moved with the "Move to" control, or,
 * with the card focused, moved with Shift+Left/Right. While a move is saving it cannot be moved again.
 */
const { ticket, saving = false, settling = false } = defineProps<{
  ticket: Ticket
  saving?: boolean
  /** The card has just landed here; plays the short settle animation. */
  settling?: boolean
}>()

const emit = defineEmits<{
  move: [status: TicketStatus]
  step: [direction: 1 | -1]
  delete: []
}>()

const card = useTemplateRef<HTMLElement>('card')
const hintId = useId()
const { isDragging } = useDraggableTicket(card, () => ticket.id, () => !saving)

const moveOptions = computed(() => TICKET_STATUSES.filter((s) => s !== ticket.status).map((s) => ({ value: s, label: STATUS_LABELS[s] })))

function onKeydown(event: KeyboardEvent) {
  // Only when the card itself has focus, so arrow keys keep working inside its controls.
  if (event.target !== card.value || !event.shiftKey || saving) return
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault()
    emit('step', event.key === 'ArrowRight' ? 1 : -1)
  }
}
</script>

<template>
  <li :data-ticket-id="ticket.id">
    <div
      ref="card"
      data-card
      tabindex="0"
      role="group"
      :aria-label="`${ticket.key}, ${ticket.title}, ${STATUS_LABELS[ticket.status]}`"
      :aria-describedby="hintId"
      :aria-busy="saving"
      aria-keyshortcuts="Shift+ArrowRight Shift+ArrowLeft"
      :class="[
        'relative cursor-grab rounded-(--radius-ticket) outline-offset-2 active:cursor-grabbing',
        isDragging && 'is-dragging',
        saving && 'cursor-progress opacity-70',
        settling && 'animate-settle',
      ]"
      @keydown="onKeydown"
    >
      <TicketStub :ticket-key="ticket.key" :priority="ticket.priority">
        <div class="flex flex-col gap-2">
          <div class="flex flex-col gap-0.5">
            <RouterLink
              :to="{ name: 'ticket-detail', params: { id: ticket.id } }"
              draggable="false"
              class="line-clamp-3 leading-snug font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
            >
              {{ ticket.title }}
            </RouterLink>
            <span class="truncate text-sm text-ink-muted">{{ ticket.customerName }}</span>
          </div>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
            <UnreviewedTag v-if="ticket.isUnreviewed" />
          </div>
          <div class="flex items-center gap-1.5">
            <AssigneeChip :name="ticket.assignee" compact />
            <span class="ml-auto" />
            <MoveToMenu :options="moveOptions" :label="`Move ${ticket.key} to`" :disabled="saving" @move="emit('move', $event)" />
            <button
              type="button"
              class="flex size-7 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-overdue-bg hover:text-high-fg"
              :aria-label="`Delete ${ticket.key}`"
              title="Delete"
              @click="emit('delete')"
            >
              <AppIcon name="trash" :size="15" />
            </button>
          </div>
        </div>
      </TicketStub>
      <span :id="hintId" class="sr-only">Press Shift and the left or right arrow key to move this ticket to another column.</span>
    </div>
  </li>
</template>
