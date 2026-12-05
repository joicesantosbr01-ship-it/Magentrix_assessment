<script setup lang="ts">
import { computed, shallowRef, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ActivityTimeline from '@/components/ticket-detail/ActivityTimeline.vue'
import CommentComposer from '@/components/ticket-detail/CommentComposer.vue'
import TicketDetailsPanel from '@/components/ticket-detail/TicketDetailsPanel.vue'
import DeleteTicketDialog from '@/components/tickets/DeleteTicketDialog.vue'
import PriorityIndicator from '@/components/tickets/PriorityIndicator.vue'
import ResponseBadge from '@/components/tickets/ResponseBadge.vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketForm, { type SubmitOutcome, type TicketFormValues } from '@/components/tickets/TicketForm.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useProjectLink } from '@/composables/useProjectLink'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { useProjectsStore } from '@/stores/projects'
import { BACKLOG, useSprintsStore, type ListKey } from '@/stores/sprints'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket, UpdateTicketInput } from '@/types/ticket'

const { id } = defineProps<{ id: number }>()

const route = useRoute()
const router = useRouter()
const tickets = useTicketsStore()
const projects = useProjectsStore()
const sprints = useSprintsStore()
const team = useTeamStore()
void team.load()
void projects.load()

const detail = useTicketDetail(() => id)
const { ticket, state } = detail
const saving = computed(() => tickets.isSaving(id))
const back = useProjectLink(() => ticket.value?.projectKey)
const backLinkClasses =
  'inline-flex h-[38px] items-center rounded-(--radius-control) border-[1.5px] border-brand-300 px-3.5 font-semibold text-brand-900 no-underline hover:bg-brand-100'

// A ticket link can be opened from anywhere: its project becomes the current one, so the top bar,
// the back link and the sprint choices all belong to this ticket.
watch(
  () => ticket.value?.projectKey,
  (projectKey) => {
    if (!projectKey) return
    projects.setCurrent(projectKey)
    if (sprints.projectKey !== projectKey || sprints.status === 'idle') void sprints.load(projectKey)
  },
  { immediate: true },
)

const project = computed(() => projects.find(ticket.value?.projectKey))

watchEffect(() => {
  if (ticket.value) document.title = `${ticket.value.key} ${ticket.value.title} · Support Desk`
})

// ---- editing title, description and customer

const editing = shallowRef(false)

// "Edit" in the list opens here with ?edit=1; drop the flag so a reload doesn't reopen the form.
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

const canAddToActive = computed(() => !!sprints.active && !!ticket.value && ticket.value.sprintId !== sprints.active.id)

async function moveToSprint(to: ListKey) {
  const result = await sprints.moveTicket(id, to, undefined, { undoable: false })
  if (result.ok) void detail.reloadActivity()
}

// ---- deleting

const deleting = shallowRef<Ticket | null>(null)

async function confirmDelete(target: Ticket) {
  // Leave first: leaving a page sends pending deletes, and this one should keep its Undo window.
  await router.push(back.to.value)
  tickets.deleteTicket(target.id)
}
</script>

<template>
  <div class="mx-auto flex max-w-[1180px] flex-col gap-5">
    <nav aria-label="Breadcrumb">
      <ol class="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
        <li>
          <RouterLink :to="back.to.value" class="inline-flex items-center gap-1 font-semibold text-brand-800 no-underline hover:underline">
            <AppIcon name="arrowLeft" :size="14" />
            <template v-if="project">{{ project.name }} {{ back.label.value.toLowerCase() }}</template>
            <template v-else>Projects</template>
          </RouterLink>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{{ ticket?.key ?? `Ticket ${id}` }}</li>
      </ol>
    </nav>

    <div v-if="state === 'loading' && !ticket" aria-busy="true" aria-label="Loading ticket" class="flex flex-col gap-5">
      <div class="h-28 animate-skeleton rounded-(--radius-ticket) bg-track" />
      <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="h-64 animate-skeleton rounded bg-track" />
        <div class="h-64 animate-skeleton rounded bg-track" />
      </div>
    </div>

    <EmptyState v-else-if="state === 'not-found'" icon="alert" title="Ticket not found" :message="`Ticket ${id} doesn't exist or was deleted.`">
      <RouterLink :to="back.to.value" :class="backLinkClasses">Back to {{ project ? back.label.value.toLowerCase() : 'projects' }}</RouterLink>
    </EmptyState>

    <EmptyState v-else-if="state === 'error' && !ticket" tone="danger" icon="alertCircle" title="Couldn't load this ticket" :message="detail.errorMessage.value">
      <BaseButton variant="primary" icon="refresh" @click="detail.reload()">Try again</BaseButton>
    </EmptyState>

    <template v-else-if="ticket">
      <header class="flex flex-wrap items-start gap-4">
        <TicketStub :ticket-key="ticket.key" :priority="ticket.priority" size="hero" class="min-w-0 flex-1 basis-[28rem]">
          <div class="flex flex-col gap-2.5">
            <h1 class="text-2xl leading-tight font-bold break-words text-ink">{{ ticket.title }}</h1>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StatusBadge :status="ticket.status" />
              <PriorityIndicator :priority="ticket.priority" />
              <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
              <UnreviewedTag v-if="ticket.isUnreviewed" />
            </div>
          </div>
        </TicketStub>
        <div class="flex flex-wrap gap-2 pt-1">
          <BaseButton v-if="canAddToActive" icon="flag" :disabled="saving" @click="moveToSprint(sprints.active!.id)">Add to active sprint</BaseButton>
          <BaseButton v-if="!editing" icon="pencil" @click="editing = true">Edit</BaseButton>
          <BaseButton variant="danger-outline" icon="trash" @click="deleting = ticket">Delete</BaseButton>
        </div>
      </header>

      <div class="grid grid-cols-1 items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="flex min-w-0 flex-col gap-8">
          <section aria-labelledby="description-heading" class="flex flex-col gap-3">
            <h2 id="description-heading" class="text-lg font-bold text-ink">{{ editing ? 'Edit ticket' : 'Description' }}</h2>
            <TicketForm
              v-if="editing && formValues"
              :key="ticket.version"
              mode="edit"
              :initial="formValues"
              :submit="saveEdit"
              submit-label="Save changes"
              autofocus
              @cancel="editing = false"
            />
            <p v-else class="max-w-[72ch] leading-relaxed break-words whitespace-pre-wrap text-ink-soft">{{ ticket.description }}</p>
          </section>

          <ActivityTimeline :items="detail.activity.value" :state="detail.activityState.value" @retry="detail.reloadActivity()">
            <template #composer>
              <CommentComposer :post="detail.addComment" />
            </template>
          </ActivityTimeline>
        </div>

        <TicketDetailsPanel
          :ticket="ticket"
          :team="team.members"
          :sprints="sprints.projectKey === ticket.projectKey ? sprints.sprints : []"
          :saving="saving"
          @update="(changes, message) => detail.update(changes, message)"
          @sprint="moveToSprint($event === null ? BACKLOG : $event)"
        />
      </div>
    </template>

    <DeleteTicketDialog v-model:ticket="deleting" @confirm="confirmDelete" />
  </div>
</template>
