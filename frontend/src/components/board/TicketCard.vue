<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import AssigneeChip from '@/components/tickets/AssigneeChip.vue'
import AttachmentCount from '@/components/tickets/AttachmentCount.vue'
import LabelChips from '@/components/tickets/LabelChips.vue'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import PriorityIndicator from '@/components/tickets/PriorityIndicator.vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import TypeBadge from '@/components/tickets/TypeBadge.vue'
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useDraggableTicket } from '@/composables/useTicketDrag'
import { customerTicketsLink, useTicketLink } from '@/composables/useTicketLink'
import { TICKET_STATUSES, type Ticket, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/**
 * A ticket on the board. It can be dragged to another column, moved with the "Move to" control, or,
 * with the card focused, moved with Shift+Left/Right. While a move is saving it cannot be moved again.
 */
const {
  ticket,
  saving = false,
  settling = false,
  highlighted = false,
} = defineProps<{
  ticket: Ticket
  saving?: boolean
  /** The card has just landed here; plays the short settle animation. */
  settling?: boolean
  /** The ticket belongs to the customer picked out on the board. */
  highlighted?: boolean
}>()

const emit = defineEmits<{
  move: [status: TicketStatus]
  step: [direction: 1 | -1]
  delete: []
}>()

const ticketLink = useTicketLink()
const card = useTemplateRef<HTMLElement>('card')
const hintId = useId()
const { isDragging } = useDraggableTicket(
  card,
  () => ticket.id,
  () => !saving,
)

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
  <li :data-ticket-id="ticket.id" :data-highlighted="highlighted || undefined">
    <div
      ref="card"
      data-card
      tabindex="0"
      role="group"
      :aria-label="`${ticket.key}, ${ticket.title}, ${STATUS_LABELS[ticket.status]}${highlighted ? `, highlighted: ${ticket.customerName}'s ticket` : ''}`"
      :aria-describedby="hintId"
      :aria-busy="saving"
      aria-keyshortcuts="Shift+ArrowRight Shift+ArrowLeft"
      :class="[
        'relative cursor-grab rounded-(--radius-ticket) outline-offset-2 active:cursor-grabbing',
        isDragging && 'is-dragging',
        saving && 'cursor-progress opacity-70',
        settling && 'animate-settle',
        highlighted && 'is-highlighted animate-spot',
      ]"
      @keydown="onKeydown"
    >
      <span
        v-if="highlighted"
        class="absolute -top-2 right-3 z-10 max-w-[70%] truncate rounded-md bg-brand-700 px-2 py-0.5 text-xs font-bold text-white shadow-sm"
        aria-hidden="true"
      >
        ★ {{ ticket.customerName.split(' ')[0] }}
      </span>
      <TicketStub :ticket-key="ticket.key" :priority="ticket.priority">
        <div class="flex flex-col gap-2">
          <div class="flex flex-col gap-0.5">
            <RouterLink
              :to="ticketLink(ticket)"
              draggable="false"
              class="line-clamp-3 leading-snug font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
            >
              {{ ticket.title }}
            </RouterLink>
            <RouterLink
              :to="customerTicketsLink(ticket)"
              draggable="false"
              class="max-w-full self-start truncate text-sm text-ink-muted no-underline hover:text-brand-700 hover:underline"
              :title="`All tickets from ${ticket.customerName}`"
            >
              {{ ticket.customerName }}
            </RouterLink>
          </div>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <TypeBadge :type="ticket.type" />
            <PriorityIndicator :priority="ticket.priority" compact />
            <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
            <UnreviewedTag v-if="ticket.isUnreviewed" />
          </div>
          <LabelChips v-if="ticket.labels.length" :labels="ticket.labels" :max="3" />
          <!-- The two controls wrap onto their own line when a card is too narrow to hold them beside the assignee. -->
          <div class="flex flex-wrap items-center gap-1.5">
            <AssigneeChip :name="ticket.assignee" compact />
            <AttachmentCount :count="ticket.attachmentCount" />
            <div class="ml-auto flex items-center gap-1.5">
              <MoveToMenu :options="moveOptions" :label="`Move ${ticket.key} to`" :disabled="saving" @move="emit('move', $event)" />
              <button
                type="button"
                class="flex size-7 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-overdue-bg hover:text-high-fg disabled:pointer-events-none disabled:opacity-50"
                :aria-label="`Delete ${ticket.key}`"
                title="Delete"
                :disabled="saving"
                @click="emit('delete')"
              >
                <AppIcon name="trash" :size="15" />
              </button>
            </div>
          </div>
        </div>
      </TicketStub>
      <span :id="hintId" class="sr-only">Press Shift and the left or right arrow key to move this ticket to another column.</span>
    </div>
  </li>
</template>
