<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import RelatedTickets from './RelatedTickets.vue'
import ResponseTarget from './ResponseTarget.vue'
import { TICKET_PRIORITIES, TICKET_STATUSES, type Ticket, type TicketPriority, type TicketStatus, type UpdateTicketInput } from '@/types/ticket'
import { formatDateTime } from '@/utils/format'
import { PRIORITY_LABELS, STATUS_LABELS } from '@/utils/labels'

const { ticket, team, saving = false } = defineProps<{
  ticket: Ticket
  team: readonly string[]
  saving?: boolean
}>()

const emit = defineEmits<{ update: [changes: UpdateTicketInput, message: string] }>()

const statusOptions: SelectOption<TicketStatus>[] = TICKET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))
const priorityOptions: SelectOption<TicketPriority>[] = TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))
const assigneeOptions = computed<SelectOption<string>[]>(() => {
  const names = new Set(team)
  if (ticket.assignee) names.add(ticket.assignee)
  return [{ value: '', label: 'Unassigned' }, ...[...names].map((n) => ({ value: n, label: n }))]
})

const status = computed<TicketStatus>({
  get: () => ticket.status,
  set: (value) => value !== ticket.status && emit('update', { status: value }, `Status changed to ${STATUS_LABELS[value]}`),
})
const priority = computed<TicketPriority>({
  get: () => ticket.priority,
  set: (value) => value !== ticket.priority && emit('update', { priority: value }, `Priority changed to ${PRIORITY_LABELS[value]}`),
})
const assignee = computed<string>({
  get: () => ticket.assignee ?? '',
  set: (value) =>
    value !== (ticket.assignee ?? '') &&
    emit('update', { assignee: value }, value ? `Assigned to ${value}` : 'Ticket unassigned'),
})
</script>

<template>
  <aside aria-label="Ticket details" class="flex flex-col gap-5 rounded-2xl border border-line bg-white p-5">
    <div class="flex flex-col gap-3.5" :aria-busy="saving">
      <BaseSelect v-model="status" label="Status" :options="statusOptions" :disabled="saving" />
      <BaseSelect v-model="priority" label="Priority" :options="priorityOptions" :disabled="saving" />
      <BaseSelect v-model="assignee" label="Assignee" :options="assigneeOptions" :disabled="saving" />
    </div>

    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 border-t border-line-soft pt-4 text-[13px]">
      <dt class="text-ink-muted">Customer</dt>
      <dd class="min-w-0 text-right font-semibold text-ink">{{ ticket.customerName }}</dd>
      <dt class="text-ink-muted">Email</dt>
      <dd class="min-w-0 truncate text-right">
        <a :href="`mailto:${ticket.customerEmail}`" class="text-brand-700 hover:underline">{{ ticket.customerEmail }}</a>
      </dd>
      <dt class="text-ink-muted">Created</dt>
      <dd class="text-right text-ink-soft"><time :datetime="ticket.createdAt">{{ formatDateTime(ticket.createdAt) }}</time></dd>
      <dt class="text-ink-muted">Last updated</dt>
      <dd class="text-right text-ink-soft"><time :datetime="ticket.updatedAt">{{ formatDateTime(ticket.updatedAt) }}</time></dd>
    </dl>

    <div class="border-t border-line-soft pt-4">
      <ResponseTarget :ticket="ticket" />
    </div>

    <div class="border-t border-line-soft pt-4">
      <RelatedTickets :ticket-id="ticket.id" :email="ticket.customerEmail" />
    </div>
  </aside>
</template>
