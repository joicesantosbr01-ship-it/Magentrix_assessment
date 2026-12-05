<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import AssigneeChip from './AssigneeChip.vue'
import AttachmentCount from './AttachmentCount.vue'
import PointsChip from './PointsChip.vue'
import PriorityIndicator from './PriorityIndicator.vue'
import ResponseBadge from './ResponseBadge.vue'
import StatusBadge from './StatusBadge.vue'
import LabelChips from './LabelChips.vue'
import TicketStub from './TicketStub.vue'
import TypeBadge from './TypeBadge.vue'
import UnreviewedTag from './UnreviewedTag.vue'
import type { Ticket } from '@/types/ticket'
import { useTicketLink } from '@/composables/useTicketLink'
import { formatDate, formatDateTime, formatRelative } from '@/utils/format'

const { ticket, now, canAddToSprint = false } = defineProps<{
  ticket: Ticket
  now: Date
  /** The project has an active sprint and this ticket is not in it. */
  canAddToSprint?: boolean
}>()

const emit = defineEmits<{ delete: [ticket: Ticket]; addToSprint: [ticket: Ticket] }>()

defineSlots<{ status?(props: { ticket: Ticket }): unknown }>()

const ticketLink = useTicketLink()

const actionClasses = 'flex size-8 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-lane hover:text-brand-900'
</script>

<template>
  <tr class="border-t border-line align-middle hover:bg-lane/60">
    <td class="py-2.5 pr-3 pl-1">
      <TicketStub :ticket-key="ticket.key" :priority="ticket.priority" size="row" />
    </td>
    <td class="max-w-[26rem] py-2.5 pr-3">
      <div class="flex min-w-0 flex-col gap-0.5">
        <RouterLink
          :to="ticketLink(ticket)"
          class="line-clamp-2 font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
        >
          {{ ticket.title }}
        </RouterLink>
        <span class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-muted">
          <TypeBadge :type="ticket.type" />
          <span class="truncate" :title="ticket.customerEmail">{{ ticket.customerName }}</span>
          <LabelChips v-if="ticket.labels.length" :labels="ticket.labels" :max="3" />
          <PointsChip v-if="ticket.storyPoints !== null" :points="ticket.storyPoints" />
          <AttachmentCount :count="ticket.attachmentCount" />
          <UnreviewedTag v-if="ticket.isUnreviewed" />
        </span>
      </div>
    </td>
    <td class="px-3 py-2.5">
      <slot name="status" :ticket="ticket">
        <StatusBadge :status="ticket.status" />
      </slot>
    </td>
    <td class="px-3 py-2.5"><PriorityIndicator :priority="ticket.priority" /></td>
    <td class="px-3 py-2.5"><AssigneeChip :name="ticket.assignee" /></td>
    <td class="px-3 py-2.5 text-sm whitespace-nowrap text-ink-soft">
      <template v-if="ticket.sprintName">{{ ticket.sprintName }}</template>
      <span v-else class="text-ink-faint">Backlog</span>
    </td>
    <td class="px-3 py-2.5"><ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" /></td>
    <td class="px-3 py-2.5 text-sm whitespace-nowrap text-ink-soft">
      <time :datetime="ticket.createdAt" :title="formatDateTime(ticket.createdAt)">{{ formatDate(ticket.createdAt, now) }}</time>
    </td>
    <td class="px-3 py-2.5 text-sm whitespace-nowrap text-ink-soft">
      <time :datetime="ticket.updatedAt" :title="formatDateTime(ticket.updatedAt)">{{ formatRelative(ticket.updatedAt, now) }}</time>
    </td>
    <td class="py-2.5 pr-1 pl-3">
      <div class="flex items-center justify-end gap-0.5">
        <button
          v-if="canAddToSprint"
          type="button"
          :class="actionClasses"
          :aria-label="`Add ${ticket.key} to the active sprint`"
          title="Add to active sprint"
          @click="emit('addToSprint', ticket)"
        >
          <AppIcon name="flag" :size="16" />
        </button>
        <RouterLink :to="ticketLink(ticket)" :class="actionClasses" :aria-label="`View ${ticket.key}`" title="View">
          <AppIcon name="eye" :size="16" />
        </RouterLink>
        <RouterLink
          :to="ticketLink(ticket, { edit: true })"
          :class="actionClasses"
          :aria-label="`Edit ${ticket.key}`"
          title="Edit"
        >
          <AppIcon name="pencil" :size="16" />
        </RouterLink>
        <button
          type="button"
          :class="[actionClasses, 'hover:bg-overdue-bg hover:text-high-fg']"
          :aria-label="`Delete ${ticket.key}`"
          title="Delete"
          @click="emit('delete', ticket)"
        >
          <AppIcon name="trash" :size="16" />
        </button>
      </div>
    </td>
  </tr>
</template>
