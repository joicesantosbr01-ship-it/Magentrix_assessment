<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import RelatedTickets from './RelatedTickets.vue'
import ResponseTarget from './ResponseTarget.vue'
import type { Sprint } from '@/types/project'
import { TICKET_PRIORITIES, TICKET_STATUSES, type Ticket, type TicketPriority, type TicketStatus, type UpdateTicketInput } from '@/types/ticket'
import { formatDateTime } from '@/utils/format'
import { PRIORITY_LABELS, STATUS_LABELS } from '@/utils/labels'

/** The fields a manager changes most (status, priority, assignee, sprint) and the facts about the ticket. */
const { ticket, team, sprints, saving = false } = defineProps<{
  ticket: Ticket
  team: readonly string[]
  /** The sprints of the ticket's project. */
  sprints: readonly Sprint[]
  saving?: boolean
}>()

const emit = defineEmits<{
  update: [changes: UpdateTicketInput, message: string]
  /** null = move to the backlog. */
  sprint: [sprintId: number | null]
}>()

const BACKLOG_VALUE = 'backlog'

const statusOptions: SelectOption<TicketStatus>[] = TICKET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))
const priorityOptions: SelectOption<TicketPriority>[] = TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))
const assigneeOptions = computed<SelectOption<string>[]>(() => {
  const names = new Set(team)
  if (ticket.assignee) names.add(ticket.assignee)
  return [{ value: '', label: 'Unassigned' }, ...[...names].map((n) => ({ value: n, label: n }))]
})
const sprintOptions = computed<SelectOption<string>[]>(() => {
  const options: SelectOption<string>[] = [
    { value: BACKLOG_VALUE, label: 'Backlog' },
    ...sprints.filter((s) => s.state !== 'Completed').map((s) => ({ value: String(s.id), label: s.state === 'Active' ? `${s.name} (active)` : s.name })),
  ]
  // A ticket finished in a completed sprint stays there; show where it is even though it can't be chosen again.
  if (ticket.sprintId !== null && !options.some((o) => o.value === String(ticket.sprintId))) {
    options.push({ value: String(ticket.sprintId), label: `${ticket.sprintName ?? 'Sprint'} (completed)` })
  }
  return options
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
const sprint = computed<string>({
  get: () => (ticket.sprintId === null ? BACKLOG_VALUE : String(ticket.sprintId)),
  set: (value) => {
    const next = value === BACKLOG_VALUE ? null : Number(value)
    if (next !== ticket.sprintId) emit('sprint', next)
  },
})
</script>

<template>
  <aside aria-label="Ticket details" class="flex flex-col gap-6">
    <div class="flex flex-col gap-3.5" :aria-busy="saving">
      <BaseSelect v-model="status" label="Status" :options="statusOptions" :disabled="saving" />
      <BaseSelect v-model="priority" label="Priority" :options="priorityOptions" :disabled="saving" />
      <BaseSelect v-model="assignee" label="Assignee" :options="assigneeOptions" :disabled="saving" />
      <BaseSelect v-model="sprint" label="Sprint" :options="sprintOptions" :disabled="saving" />
    </div>

    <dl class="rule-top divide-y divide-line border-b border-line text-sm">
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Customer</dt>
        <dd class="min-w-0 text-right font-semibold text-ink">{{ ticket.customerName }}</dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Email</dt>
        <dd class="min-w-0 truncate text-right">
          <a :href="`mailto:${ticket.customerEmail}`" class="text-brand-800 hover:underline">{{ ticket.customerEmail }}</a>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Created</dt>
        <dd class="text-right text-ink-soft"><time :datetime="ticket.createdAt">{{ formatDateTime(ticket.createdAt) }}</time></dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Last updated</dt>
        <dd class="text-right text-ink-soft"><time :datetime="ticket.updatedAt">{{ formatDateTime(ticket.updatedAt) }}</time></dd>
      </div>
    </dl>

    <ResponseTarget :ticket="ticket" />
    <RelatedTickets :ticket-id="ticket.id" :email="ticket.customerEmail" :project-key="ticket.projectKey" />
  </aside>
</template>
