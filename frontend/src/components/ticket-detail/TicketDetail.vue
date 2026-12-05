<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ActivityTimeline from '@/components/ticket-detail/ActivityTimeline.vue'
import CommentComposer from '@/components/ticket-detail/CommentComposer.vue'
import TicketAttachments from '@/components/ticket-detail/TicketAttachments.vue'
import TicketDetailsPanel from '@/components/ticket-detail/TicketDetailsPanel.vue'
import DeleteTicketDialog from '@/components/tickets/DeleteTicketDialog.vue'
import PointsChip from '@/components/tickets/PointsChip.vue'
import PriorityIndicator from '@/components/tickets/PriorityIndicator.vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketForm, { type SubmitOutcome, type TicketFormValues } from '@/components/tickets/TicketForm.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import TypeBadge from '@/components/tickets/TypeBadge.vue'
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { BACKLOG, useSprintsStore, type ListKey } from '@/stores/sprints'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket, UpdateTicketInput } from '@/types/ticket'

/**
 * Everything about one ticket: the ticket itself, its description, the fields a manager changes and
 * the activity. Used by the ticket's own page and by the side panel, which decide what surrounds it
 * and where to go after a delete.
 */
const { id } = defineProps<{ id: number }>()

const emit = defineEmits<{
  /** The manager confirmed the delete; the parent leaves the ticket and starts the delete. */
  delete: [ticket: Ticket]
}>()

defineSlots<{
  /** Shown under "Ticket not found", e.g. a way back. */
  'not-found'?(): unknown
}>()

const route = useRoute()
const router = useRouter()
const tickets = useTicketsStore()
const sprints = useSprintsStore()
const team = useTeamStore()
void team.load()

const detail = useTicketDetail(() => id)
const { ticket, state } = detail
const saving = computed(() => tickets.isSaving(id))

// ---- editing title, description and customer

const editing = shallowRef(false)
const editForm = useTemplateRef<InstanceType<typeof TicketForm>>('editForm')

defineExpose({
  /** The edit form is open with changes that haven't been saved. */
  hasUnsavedChanges: () => editing.value && !!editForm.value?.isDirty(),
})

// Another ticket in the same panel starts closed, not in the form the previous one left open.
watch(
  () => id,
  () => (editing.value = false),
)

// "Edit" in the list opens the ticket with ?edit=1; drop the flag so a reload doesn't reopen the form.
watch(
  () => [route.query.edit, ticket.value !== null] as const,
  ([edit, loaded]) => {
    if (edit === '1' && loaded) {
      editing.value = true
      const { edit: _, ...query } = route.query
      void router.replace({ query })
    }
  },
  { immediate: true },
)

const formValues = computed<TicketFormValues | null>(() =>
  ticket.value
    ? {
        title: ticket.value.title,
        description: ticket.value.description,
        customerName: ticket.value.customerName,
        customerEmail: ticket.value.customerEmail,
        priority: ticket.value.priority,
        assignee: ticket.value.assignee ?? '',
        storyPoints: String(ticket.value.storyPoints ?? ''),
        type: ticket.value.type,
        labels: [...ticket.value.labels],
      }
    : null,
)

async function saveEdit(values: TicketFormValues): Promise<SubmitOutcome> {
  const current = ticket.value
  if (!current) return { ok: false }
  const changes: UpdateTicketInput = {}
  for (const key of ['title', 'description', 'customerName', 'customerEmail'] as const) {
    const value = values[key].trim()
    if (value !== current[key]) changes[key] = value
  }
  if (Object.keys(changes).length === 0) {
    editing.value = false
    return { ok: true }
  }
  const result = await detail.update(changes, `${current.key} updated`)
  if (result.ok) {
    editing.value = false
    return { ok: true }
  }
  return { ok: false, fieldErrors: result.error.fieldErrors }
}

// ---- sprint

const projectSprints = computed(() => (ticket.value && sprints.projectKey === ticket.value.projectKey ? sprints.sprints : []))
const activeSprint = computed(() => projectSprints.value.find((s) => s.state === 'Active') ?? null)
const canAddToActive = computed(() => !!activeSprint.value && !!ticket.value && ticket.value.sprintId !== activeSprint.value.id)

async function moveToSprint(to: ListKey) {
  const result = await sprints.moveTicket(id, to, undefined, { undoable: false })
  if (result.ok) void detail.reloadActivity()
}

// ---- deleting

const deleting = shallowRef<Ticket | null>(null)

function confirmDelete(target: Ticket) {
  deleting.value = null
  emit('delete', target)
}
</script>

<template>
  <div class="@container flex flex-col gap-5">
    <div v-if="state === 'loading' && !ticket" aria-busy="true" aria-label="Loading ticket" class="flex flex-col gap-5">
      <div class="h-28 animate-skeleton rounded-(--radius-ticket) bg-track" />
      <div class="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_300px]">
        <div class="h-64 animate-skeleton rounded bg-track" />
        <div class="h-64 animate-skeleton rounded bg-track" />
      </div>
    </div>

    <EmptyState v-else-if="state === 'not-found'" heading-level="h1" icon="alert" title="Ticket not found" :message="`Ticket ${id} doesn't exist or was deleted.`">
      <slot name="not-found" />
    </EmptyState>

    <EmptyState v-else-if="state === 'error' && !ticket" heading-level="h1" tone="danger" icon="alertCircle" title="Couldn't load this ticket" :message="detail.errorMessage.value">
      <BaseButton variant="primary" icon="refresh" @click="detail.reload()">Try again</BaseButton>
    </EmptyState>

    <template v-else-if="ticket">
      <header class="flex flex-wrap items-start gap-4">
        <TicketStub :ticket-key="ticket.key" :priority="ticket.priority" size="hero" class="min-w-0 flex-1 basis-[28rem]">
          <div class="flex flex-col gap-2.5">
            <h1 class="text-2xl leading-tight font-bold break-words text-ink">{{ ticket.title }}</h1>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StatusBadge :status="ticket.status" />
              <TypeBadge :type="ticket.type" />
              <PriorityIndicator :priority="ticket.priority" />
              <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
              <PointsChip v-if="ticket.storyPoints !== null" :points="ticket.storyPoints" />
              <UnreviewedTag v-if="ticket.isUnreviewed" />
            </div>
          </div>
        </TicketStub>
        <div class="flex flex-wrap gap-2 pt-1">
          <BaseButton v-if="canAddToActive" icon="flag" :disabled="saving" @click="moveToSprint(activeSprint!.id)">Add to active sprint</BaseButton>
          <BaseButton v-if="!editing" icon="pencil" @click="editing = true">Edit</BaseButton>
          <BaseButton variant="danger-outline" icon="trash" @click="deleting = ticket">Delete</BaseButton>
        </div>
      </header>

      <div class="grid grid-cols-1 items-start gap-x-10 gap-y-8 @3xl:grid-cols-[minmax(0,1fr)_300px]">
        <div class="flex min-w-0 flex-col gap-8">
          <section :aria-label="editing ? 'Edit ticket' : 'Description'" class="flex flex-col gap-3">
            <h2 class="text-lg font-bold text-ink">{{ editing ? 'Edit ticket' : 'Description' }}</h2>
            <TicketForm
              v-if="editing && formValues"
              ref="editForm"
              mode="edit"
              :initial="formValues"
              :submit="saveEdit"
              submit-label="Save changes"
              autofocus
              @cancel="editing = false"
            />
            <p v-else class="max-w-[72ch] leading-relaxed break-words whitespace-pre-wrap text-ink-soft">{{ ticket.description }}</p>
          </section>

          <!-- Keyed by ticket, so a panel that moves to another ticket doesn't carry over uploads, tabs or a comment. -->
          <TicketAttachments :key="id" :ticket-id="id" @changed="detail.reloadActivity()" />

          <ActivityTimeline :key="id" :items="detail.activity.value" :state="detail.activityState.value" @retry="detail.reloadActivity()">
            <template #composer>
              <CommentComposer :ticket-id="id" :post="detail.addComment" />
            </template>
          </ActivityTimeline>
        </div>

        <TicketDetailsPanel
          :ticket="ticket"
          :team="team.members"
          :sprints="projectSprints"
          :saving="saving"
          @update="(changes, message) => detail.update(changes, message)"
          @sprint="moveToSprint($event === null ? BACKLOG : $event)"
        />
      </div>
    </template>

    <DeleteTicketDialog v-model:ticket="deleting" @confirm="confirmDelete" />
  </div>
</template>
