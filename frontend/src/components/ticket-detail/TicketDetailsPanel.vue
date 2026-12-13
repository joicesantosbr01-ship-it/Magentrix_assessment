<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import LabelsInput from '@/components/tickets/LabelsInput.vue'
import { customerTicketsLink } from '@/composables/useTicketLink'
import { useLabelsStore } from '@/stores/labels'
import RelatedTickets from './RelatedTickets.vue'
import ResponseTarget from './ResponseTarget.vue'
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_TYPES,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
  type TicketType,
  type UpdateTicketInput,
} from '@/types/ticket'
import { formatDateTime, mailtoLink } from '@/utils/format'
import { PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS } from '@/utils/labels'

/** The fields a manager changes most (status, priority, assignee) and the facts about the ticket. */
const {
  ticket,
  team,
  saving = false,
} = defineProps<{
  ticket: Ticket
  team: readonly string[]
  saving?: boolean
}>()

const emit = defineEmits<{ update: [changes: UpdateTicketInput, message: string] }>()

const projectLabels = useLabelsStore()
void projectLabels.load(ticket.projectKey)

const typeOptions: SelectOption<TicketType>[] = TICKET_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))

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
  set: (value) => value !== (ticket.assignee ?? '') && emit('update', { assignee: value }, value ? `Assigned to ${value}` : 'Ticket unassigned'),
})
const type = computed<TicketType>({
  get: () => ticket.type,
  set: (value) => value !== ticket.type && emit('update', { type: value }, `Type changed to ${TYPE_LABELS[value]}`),
})
const labels = computed<string[]>({
  get: () => [...ticket.labels],
  set: (value) => emit('update', { labels: value }, value.length ? 'Labels updated' : 'Labels removed'),
})
</script>

<template>
  <aside aria-label="Ticket details" class="flex flex-col gap-6">
    <div class="flex flex-col gap-3.5" :aria-busy="saving">
      <BaseSelect v-model="status" label="Status" :options="statusOptions" :busy="saving" />
      <BaseSelect v-model="type" label="Type" :options="typeOptions" :busy="saving" />
      <BaseSelect v-model="priority" label="Priority" :options="priorityOptions" :busy="saving" />
      <BaseSelect v-model="assignee" label="Assignee" :options="assigneeOptions" :busy="saving" />
      <!-- Keyed by ticket: changes queued while a save runs belong to this ticket, not the next one shown. -->
      <LabelsInput :key="ticket.id" v-model="labels" :suggestions="projectLabels.forProject(ticket.projectKey)" :busy="saving" />
    </div>

    <dl class="rule-top divide-y divide-line border-b border-line text-sm">
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Customer</dt>
        <dd class="min-w-0 text-right font-semibold">
          <RouterLink :to="customerTicketsLink(ticket)" class="text-brand-800 hover:underline">{{ ticket.customerName }}</RouterLink>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Email</dt>
        <dd class="min-w-0 truncate text-right">
          <a :href="mailtoLink(ticket.customerEmail)" class="text-brand-800 hover:underline">{{ ticket.customerEmail }}</a>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Created</dt>
        <dd class="text-right text-ink-soft">
          <time :datetime="ticket.createdAt">{{ formatDateTime(ticket.createdAt) }}</time>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2.5">
        <dt class="text-ink-muted">Last updated</dt>
        <dd class="text-right text-ink-soft">
          <time :datetime="ticket.updatedAt">{{ formatDateTime(ticket.updatedAt) }}</time>
        </dd>
      </div>
    </dl>

    <ResponseTarget :ticket="ticket" />
    <RelatedTickets :ticket-id="ticket.id" :email="ticket.customerEmail" :project-key="ticket.projectKey" />
  </aside>
</template>
