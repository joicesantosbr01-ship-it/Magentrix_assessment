<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import AssigneeChip from './AssigneeChip.vue'
import PriorityIndicator from './PriorityIndicator.vue'
import ResponseBadge from './ResponseBadge.vue'
import StatusBadge from './StatusBadge.vue'
import UnreviewedTag from './UnreviewedTag.vue'
import type { Ticket } from '@/types/ticket'
import { formatDate, formatDateTime, formatRelative, formatTime } from '@/utils/format'

const { ticket, now } = defineProps<{ ticket: Ticket; now: Date }>()

const emit = defineEmits<{ delete: [ticket: Ticket] }>()

defineSlots<{ status?(props: { ticket: Ticket }): unknown }>()

const actionClasses =
  'flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-brand-50 hover:text-brand-900'
</script>

<template>
  <tr class="border-t border-line-soft align-middle transition-colors hover:bg-surface-muted">
    <td class="py-3 pr-3 pl-5">
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-ink-faint tabular-nums">#{{ ticket.id }}</span>
          <UnreviewedTag v-if="ticket.isUnreviewed" />
        </div>
        <RouterLink
          :to="{ name: 'ticket-detail', params: { id: ticket.id } }"
          class="line-clamp-2 font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
        >
          {{ ticket.title }}
        </RouterLink>
        <span class="truncate text-[13px] text-ink-muted" :title="ticket.customerEmail">{{ ticket.customerName }}</span>
      </div>
    </td>
    <td class="px-3 py-3">
      <slot name="status" :ticket="ticket">
        <StatusBadge :status="ticket.status" />
      </slot>
    </td>
    <td class="px-3 py-3"><PriorityIndicator :priority="ticket.priority" /></td>
    <td class="px-3 py-3"><AssigneeChip :name="ticket.assignee" /></td>
    <td class="px-3 py-3"><ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" /></td>
    <td class="px-3 py-3 whitespace-nowrap text-ink-soft">
      <time :datetime="ticket.createdAt" :title="formatDateTime(ticket.createdAt)">
        {{ formatDate(ticket.createdAt, now) }}
        <span class="block text-xs text-ink-faint">{{ formatTime(ticket.createdAt) }}</span>
      </time>
    </td>
    <td class="px-3 py-3 whitespace-nowrap text-ink-soft">
      <time :datetime="ticket.updatedAt" :title="formatDateTime(ticket.updatedAt)">{{ formatRelative(ticket.updatedAt, now) }}</time>
    </td>
    <td class="py-3 pr-4 pl-3">
      <div class="flex items-center justify-end gap-0.5">
        <RouterLink
          :to="{ name: 'ticket-detail', params: { id: ticket.id } }"
          :class="actionClasses"
          :aria-label="`View ticket #${ticket.id}`"
          title="View"
        >
          <AppIcon name="eye" :size="16" />
        </RouterLink>
        <RouterLink
          :to="{ name: 'ticket-detail', params: { id: ticket.id }, query: { edit: '1' } }"
          :class="actionClasses"
          :aria-label="`Edit ticket #${ticket.id}`"
          title="Edit"
        >
          <AppIcon name="pencil" :size="16" />
        </RouterLink>
        <button
          type="button"
          :class="[actionClasses, 'hover:bg-overdue-bg hover:text-high-fg']"
          :aria-label="`Delete ticket #${ticket.id}`"
          title="Delete"
          @click="emit('delete', ticket)"
        >
          <AppIcon name="trash" :size="16" />
        </button>
      </div>
    </td>
  </tr>
</template>
