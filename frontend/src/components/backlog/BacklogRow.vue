<script setup lang="ts">
import { useTemplateRef } from 'vue'
import AssigneeChip from '@/components/tickets/AssigneeChip.vue'
import MoveToMenu from '@/components/tickets/MoveToMenu.vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useDraggableTicket } from '@/composables/useTicketDrag'
import type { ListKey } from '@/stores/sprints'
import type { Ticket } from '@/types/ticket'

/** One ticket in a sprint or the backlog. Drag it to another list, or use "Move to". */
const { ticket, moveOptions, saving = false, movable = true } = defineProps<{
  ticket: Ticket
  /** The other lists this ticket can go to. */
  moveOptions: readonly { value: ListKey; label: string }[]
  saving?: boolean
  /** False in a completed sprint: its tickets stay where they finished. */
  movable?: boolean
}>()

const emit = defineEmits<{ move: [to: ListKey] }>()

const row = useTemplateRef<HTMLElement>('row')
const { isDragging } = useDraggableTicket(row, () => ticket.id, () => movable && !saving)
</script>

<template>
  <li
    ref="row"
    :data-ticket-id="ticket.id"
    :aria-busy="saving"
    :class="[
      'flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line px-1 py-2 first:border-t-0 hover:bg-white/60',
      movable && 'cursor-grab active:cursor-grabbing',
      isDragging && 'is-dragging',
      saving && 'cursor-progress opacity-70',
    ]"
  >
    <AppIcon v-if="movable" name="grip" :size="14" :stroke-width="2.6" class="hidden text-ink-faint sm:block" />
    <TicketStub :ticket-key="ticket.key" :priority="ticket.priority" size="row" />
    <span class="flex min-w-48 flex-1 flex-col gap-0.5">
      <RouterLink
        :to="{ name: 'ticket-detail', params: { id: ticket.id } }"
        draggable="false"
        class="line-clamp-2 leading-snug font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
      >
        {{ ticket.title }}
      </RouterLink>
      <span class="flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
        {{ ticket.customerName }}
        <UnreviewedTag v-if="ticket.isUnreviewed" />
      </span>
    </span>
    <span class="flex flex-wrap items-center gap-2.5">
      <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
      <StatusBadge :status="ticket.status" />
      <AssigneeChip :name="ticket.assignee" compact />
      <MoveToMenu v-if="movable" :options="moveOptions" :label="`Move ${ticket.key} to`" :disabled="saving" @move="emit('move', $event)" />
    </span>
  </li>
</template>
