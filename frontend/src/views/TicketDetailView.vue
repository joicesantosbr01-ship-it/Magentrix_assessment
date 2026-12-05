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
import UnreviewedTag from '@/components/tickets/UnreviewedTag.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useDashboardLink } from '@/composables/useDashboardLink'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket, UpdateTicketInput } from '@/types/ticket'

const { id } = defineProps<{ id: number }>()

const route = useRoute()
const router = useRouter()
const tickets = useTicketsStore()
const team = useTeamStore()
team.load()

const detail = useTicketDetail(() => id)
const { ticket, state } = detail
const dashboardLink = useDashboardLink()
const saving = computed(() => tickets.isSaving(id))

watchEffect(() => {
  if (ticket.value) document.title = `#${ticket.value.id} ${ticket.value.title} · Support Desk`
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
  const result = await detail.update(changes, `Ticket #${id} updated`)
  if (result.ok) {
    editing.value = false
    return { ok: true }
  }
  return { ok: false, fieldErrors: result.error.fieldErrors }
}

// ---- deleting

const deleting = shallowRef<Ticket | null>(null)

async function confirmDelete(target: Ticket) {
  // Leave first: leaving a page sends pending deletes, and this one should keep its Undo window.
  await router.push(dashboardLink.value)
  tickets.deleteTicket(target.id)
}
</script>

<template>
  <div class="mx-auto flex max-w-[1280px] flex-col gap-5">
    <nav aria-label="Breadcrumb">
      <ol class="flex items-center gap-1.5 text-[13px] text-ink-muted">
        <li>
          <RouterLink :to="dashboardLink" class="inline-flex items-center gap-1 font-semibold text-brand-700 no-underline hover:underline">
            <AppIcon name="arrowLeft" :size="14" />
            Dashboard
          </RouterLink>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">Ticket #{{ id }}</li>
      </ol>
    </nav>

    <div v-if="state === 'loading' && !ticket" aria-busy="true" aria-label="Loading ticket" class="flex flex-col gap-4">
      <div class="h-8 w-2/3 animate-skeleton rounded-lg bg-line" />
      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div class="h-64 animate-skeleton rounded-2xl bg-line" />
        <div class="h-64 animate-skeleton rounded-2xl bg-line" />
      </div>
    </div>

    <div v-else-if="state === 'not-found'" class="rounded-2xl border border-line bg-white">
      <EmptyState icon="alert" title="Ticket not found" :message="`Ticket #${id} doesn't exist or was deleted.`">
        <RouterLink
          :to="dashboardLink"
          class="inline-flex h-10 items-center rounded-[10px] border border-brand-200 bg-white px-4 font-semibold text-brand-900 no-underline hover:bg-brand-50"
        >
          Back to dashboard
        </RouterLink>
      </EmptyState>
    </div>

    <div v-else-if="state === 'error' && !ticket" class="rounded-2xl border border-line bg-white">
      <EmptyState tone="danger" icon="alertCircle" title="Couldn't load this ticket" :message="detail.errorMessage.value">
        <BaseButton variant="primary" icon="refresh" @click="detail.reload()">Try again</BaseButton>
      </EmptyState>
    </div>

    <template v-else-if="ticket">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex min-w-0 flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[13px] font-semibold text-ink-faint tabular-nums">#{{ ticket.id }}</span>
            <UnreviewedTag v-if="ticket.isUnreviewed" />
          </div>
          <h1 class="font-display text-2xl leading-tight font-bold break-words text-ink">{{ ticket.title }}</h1>
          <div class="flex flex-wrap items-center gap-3">
            <StatusBadge :status="ticket.status" />
            <PriorityIndicator :priority="ticket.priority" />
            <ResponseBadge :state="ticket.responseState" :label="ticket.responseLabel" />
          </div>
        </div>
        <div class="flex gap-2">
          <BaseButton v-if="!editing" icon="pencil" @click="editing = true">Edit</BaseButton>
          <BaseButton variant="danger-outline" icon="trash" @click="deleting = ticket">Delete</BaseButton>
        </div>
      </header>

      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div class="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="description-heading" class="rounded-2xl border border-line bg-white p-5">
            <h2 id="description-heading" class="mb-3 font-display text-base font-bold text-ink">
              {{ editing ? 'Edit ticket' : 'Description' }}
            </h2>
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
            <p v-else class="leading-relaxed break-words whitespace-pre-wrap text-ink-soft">{{ ticket.description }}</p>
          </section>

          <ActivityTimeline :items="detail.activity.value" :state="detail.activityState.value" @retry="detail.reloadActivity()">
            <template #composer>
              <CommentComposer :post="detail.addComment" />
            </template>
          </ActivityTimeline>
        </div>

        <TicketDetailsPanel :ticket="ticket" :team="team.members" :saving="saving" @update="(changes, message) => detail.update(changes, message)" />
      </div>
    </template>

    <DeleteTicketDialog v-model:ticket="deleting" @confirm="confirmDelete" />
  </div>
</template>
