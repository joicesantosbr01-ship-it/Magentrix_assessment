<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import LabelsInput from '@/components/tickets/LabelsInput.vue'
import { useLabelsStore } from '@/stores/labels'
import RelatedTickets from './RelatedTickets.vue'
import ResponseTarget from './ResponseTarget.vue'
import type { Sprint } from '@/types/project'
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
import { formatDateTime } from '@/utils/format'
import { PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS } from '@/utils/labels'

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

/** A done ticket of a completed sprint is part of that sprint's record: the API refuses to move it. */
const sprintLocked = computed(
  () =>
    (ticket.status === 'Resolved' || ticket.status === 'Closed') &&
    ticket.sprintId !== null &&
    sprints.some((s) => s.id === ticket.sprintId && s.state === 'Completed'),
)

/** The usual planning sizes; any other estimate a ticket already has stays selectable. */
const POINT_SIZES = [1, 2, 3, 5, 8, 13, 21]
const pointOptions = computed<SelectOption<string>[]>(() => {
  const sizes = ticket.storyPoints !== null && !POINT_SIZES.includes(ticket.storyPoints) ? [...POINT_SIZES, ticket.storyPoints].sort((a, b) => a - b) : POINT_SIZES
  return [{ value: '0', label: 'Not estimated' }, ...sizes.map((n) => ({ value: String(n), label: n === 1 ? '1 point' : `${n} points` }))]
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
const type = computed<TicketType>({
  get: () => ticket.type,
  set: (value) => value !== ticket.type && emit('update', { type: value }, `Type changed to ${TYPE_LABELS[value]}`),
})
const labels = computed<string[]>({
  get: () => [...ticket.labels],
  set: (value) => emit('update', { labels: value }, value.length ? 'Labels updated' : 'Labels removed'),
})
const storyPoints = computed<string>({
  get: () => String(ticket.storyPoints ?? 0),
  set: (value) => {
    const next = Number(value)
    if (next !== (ticket.storyPoints ?? 0)) emit('update', { storyPoints: next }, next ? `Estimated at ${next === 1 ? '1 point' : `${next} points`}` : 'Estimate removed')
  },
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
      <BaseSelect v-model="status" label="Status" :options="statusOptions" :busy="saving" />
      <BaseSelect v-model="type" label="Type" :options="typeOptions" :busy="saving" />
      <BaseSelect v-model="priority" label="Priority" :options="priorityOptions" :busy="saving" />
      <BaseSelect v-model="assignee" label="Assignee" :options="assigneeOptions" :busy="saving" />
      <BaseSelect
        v-model="sprint"
        label="Sprint"
        :options="sprintOptions"
        :busy="saving"
        :disabled="sprintLocked"
        :hint="sprintLocked ? 'Done tickets stay in the completed sprint they were finished in. Reopen the ticket to plan it again.' : undefined"
      />
      <BaseSelect v-model="storyPoints" label="Story points" :options="pointOptions" :busy="saving" />
      <!-- Keyed by ticket: changes queued while a save runs belong to this ticket, not the next one shown. -->
      <LabelsInput :key="ticket.id" v-model="labels" :suggestions="projectLabels.forProject(ticket.projectKey)" :busy="saving" />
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
