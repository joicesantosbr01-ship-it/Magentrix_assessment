<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from 'vue'
import CompleteSprintDialog from '@/components/backlog/CompleteSprintDialog.vue'
import SprintFormDialog from '@/components/backlog/SprintFormDialog.vue'
import SprintSection from '@/components/backlog/SprintSection.vue'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useDragAutoScroll, useTicketDropMonitor } from '@/composables/useTicketDrag'
import { useProjectsStore } from '@/stores/projects'
import { BACKLOG, useSprintsStore, type ListKey } from '@/stores/sprints'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import type { Sprint } from '@/types/project'
import type { Ticket } from '@/types/ticket'

/**
 * Where sprints are planned: the running sprint, the planned ones and the backlog, top to bottom.
 * Tickets move between them by drag and drop or "Move to"; sprints are created, started, completed
 * and deleted here.
 */
const projects = useProjectsStore()
const sprints = useSprintsStore()
const tickets = useTicketsStore()
const toasts = useToastStore()

const project = computed(() => projects.current)
const open = computed(() => [...(sprints.active ? [sprints.active] : []), ...sprints.planned])

// Load the tickets of every open sprint and of the backlog; a sprint created later loads when it appears.
watch(
  () => (sprints.status === 'ready' ? open.value.map((s) => s.id).join(',') : null),
  (ids) => {
    if (ids === null) return
    for (const key of [...open.value.map((s) => s.id), BACKLOG] as ListKey[]) {
      if (sprints.listFor(key).status === 'idle') void sprints.loadList(key)
    }
  },
  { immediate: true },
)

const targets = computed<{ value: ListKey; label: string }[]>(() => [
  ...open.value.map((s) => ({ value: s.id as ListKey, label: s.state === 'Active' ? `${s.name} (active)` : s.name })),
  { value: BACKLOG, label: 'Backlog' },
])

// ---- moving tickets

const announcement = shallowRef('')

async function move(ticket: Ticket, to: ListKey, index?: number) {
  const from: ListKey = ticket.sprintId ?? BACKLOG
  const result = await sprints.moveTicket(ticket.id, to, index)
  if (from === to) return
  announcement.value = result.ok
    ? `${ticket.key} moved to ${sprints.nameOf(to)}`
    : `Couldn't move ${ticket.key}. It is back in ${sprints.nameOf(from)}.`
}

useTicketDropMonitor((ticketId, target, index) => {
  const ticket = tickets.byId[ticketId]
  if (ticket && target.kind === 'sprint') void move(ticket, target.list, index)
})
useDragAutoScroll()

// ---- sprint actions

const creatingSprint = shallowRef(false)
const editing = shallowRef<Sprint | null>(null)
const starting = shallowRef<Sprint | null>(null)
const completing = shallowRef<Sprint | null>(null)
const deleting = shallowRef<Sprint | null>(null)
const deletingBusy = shallowRef(false)
const creatingTicket = shallowRef(false)

async function createSprint() {
  creatingSprint.value = true
  const result = await sprints.create()
  creatingSprint.value = false
  if (result.ok) toasts.success(`${result.value.name} created. Drag tickets into it to plan the sprint.`)
  else toasts.error(result.error.isNetworkError ? "Couldn't create the sprint: the server can't be reached." : `Couldn't create the sprint: ${result.error.message}`)
}

/** Why a planned sprint can't be started yet, or null when it can. */
function startBlocker(sprint: { total: number }): string | null {
  if (sprints.active) return `Complete ${sprints.active.name} before starting another sprint.`
  if (sprint.total === 0) return 'Add at least one ticket to start this sprint.'
  return null
}

const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (value) => {
    if (!value) deleting.value = null
  },
})
const deleteMessage = computed(() => {
  const sprint = deleting.value
  if (!sprint) return ''
  return sprint.total
    ? `Its ${sprint.total} ${sprint.total === 1 ? 'ticket returns' : 'tickets return'} to the backlog. This can't be undone.`
    : "It has no tickets. This can't be undone."
})

async function confirmDelete() {
  const sprint = deleting.value
  if (!sprint) return
  deletingBusy.value = true
  const result = await sprints.remove(sprint.id)
  deletingBusy.value = false
  deleting.value = null
  if (result.ok) toasts.success(`${sprint.name} deleted`)
  else toasts.error(`Couldn't delete ${sprint.name}: ${result.error.message}`)
}

// ---- completed sprints (loaded when opened)

const expanded = reactive(new Set<number>())
function toggleCompleted(id: number) {
  if (expanded.has(id)) return void expanded.delete(id)
  expanded.add(id)
  if (sprints.listFor(id).status === 'idle') void sprints.loadList(id)
}
const showCompleted = shallowRef(false)

const loading = computed(() => sprints.status === 'loading' || sprints.status === 'idle')
</script>

<template>
  <div class="mx-auto flex max-w-[1180px] flex-col gap-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-3xl leading-tight font-bold text-ink">{{ project?.name }} backlog</h1>
        <p class="text-ink-muted">Plan sprints by moving tickets into them, then start one to put it on the board.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <BaseButton icon="plus" :loading="creatingSprint" @click="createSprint">Create sprint</BaseButton>
        <BaseButton variant="primary" icon="plus" @click="creatingTicket = true">New ticket</BaseButton>
      </div>
    </header>

    <div v-if="loading" aria-busy="true" aria-label="Loading backlog" class="flex flex-col gap-6">
      <div v-for="i in 2" :key="i" class="flex flex-col gap-2" aria-hidden="true">
        <div class="h-6 w-40 animate-skeleton rounded bg-track" />
        <div class="h-32 animate-skeleton rounded-[10px] bg-track" />
      </div>
    </div>

    <EmptyState
      v-else-if="sprints.status === 'error'"
      tone="danger"
      icon="alertCircle"
      title="Couldn't load the backlog"
      message="The server can't be reached. Check that the API is running, then try again."
    >
      <BaseButton variant="primary" icon="refresh" @click="project && sprints.load(project.key)">Try again</BaseButton>
    </EmptyState>

    <template v-else>
      <SprintSection
        v-for="sprint in open"
        :key="sprint.id"
        :sprint="sprint"
        :list-key="sprint.id"
        :list="sprints.listFor(sprint.id)"
        :tickets="sprints.ticketsIn(sprint.id)"
        :targets="targets"
        :is-saving="tickets.isSaving"
        empty-text="No tickets yet. Drag tickets here from the backlog, or use Move to on a ticket."
        class="rule-top pt-5"
        @move="(ticket, to) => move(ticket, to)"
        @load-more="sprints.loadMore(sprint.id)"
        @retry="sprints.loadList(sprint.id)"
      >
        <template #actions>
          <BaseButton v-if="sprint.state === 'Active'" size="sm" variant="primary" icon="check" @click="completing = sprint">Complete sprint</BaseButton>
          <BaseButton
            v-else
            size="sm"
            variant="primary"
            icon="play"
            :disabled="startBlocker(sprint) !== null"
            :aria-describedby="startBlocker(sprint) ? `start-note-${sprint.id}` : undefined"
            @click="starting = sprint"
          >
            Start sprint
          </BaseButton>
          <BaseButton size="sm" icon="pencil" @click="editing = sprint">Edit<span class="sr-only"> {{ sprint.name }}</span></BaseButton>
          <BaseButton v-if="sprint.state === 'Planned'" size="sm" variant="danger-outline" icon="trash" @click="deleting = sprint">
            Delete<span class="sr-only"> {{ sprint.name }}</span>
          </BaseButton>
        </template>
        <template v-if="sprint.state === 'Planned' && startBlocker(sprint)" #note>
          <p :id="`start-note-${sprint.id}`" class="text-right text-xs text-ink-muted">{{ startBlocker(sprint) }}</p>
        </template>
      </SprintSection>

      <SprintSection
        :list-key="BACKLOG"
        :list="sprints.listFor(BACKLOG)"
        :tickets="sprints.ticketsIn(BACKLOG)"
        :targets="targets"
        :is-saving="tickets.isSaving"
        empty-text="The backlog is empty. New tickets land here unless they are added to a sprint."
        class="rule-top pt-5"
        @move="(ticket, to) => move(ticket, to)"
        @load-more="sprints.loadMore(BACKLOG)"
        @retry="sprints.loadList(BACKLOG)"
      >
        <template #actions>
          <BaseButton size="sm" icon="plus" :loading="creatingSprint" @click="createSprint">Create sprint</BaseButton>
          <BaseButton size="sm" icon="plus" @click="creatingTicket = true">New ticket</BaseButton>
        </template>
      </SprintSection>

      <section v-if="sprints.completed.length" aria-labelledby="completed-heading" class="rule-top flex flex-col gap-3 pt-4">
        <h2 id="completed-heading" class="text-lg font-bold">
          <button type="button" :aria-expanded="showCompleted" class="flex items-center gap-1.5 text-ink hover:text-brand-800" @click="showCompleted = !showCompleted">
            <AppIcon :name="showCompleted ? 'chevronDown' : 'chevronRight'" :size="18" />
            Completed sprints
            <span class="font-normal text-ink-muted tabular-nums">{{ sprints.completed.length }}</span>
          </button>
        </h2>
        <ul v-if="showCompleted" class="flex flex-col divide-y divide-line border-y border-line">
          <li v-for="sprint in sprints.completed" :key="sprint.id" class="flex flex-col gap-3 py-3">
            <button
              type="button"
              :aria-expanded="expanded.has(sprint.id)"
              class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-left hover:text-brand-800"
              @click="toggleCompleted(sprint.id)"
            >
              <AppIcon :name="expanded.has(sprint.id) ? 'chevronDown' : 'chevronRight'" :size="16" class="self-center" />
              <span class="font-display text-lg font-bold">{{ sprint.name }}</span>
              <span class="text-ink-muted tabular-nums">{{ sprint.done }} of {{ sprint.total }} done</span>
              <span v-if="sprint.goal" class="text-ink-muted">{{ sprint.goal }}</span>
            </button>
            <SprintSection
              v-if="expanded.has(sprint.id)"
              :sprint="sprint"
              :list-key="sprint.id"
              :list="sprints.listFor(sprint.id)"
              :tickets="sprints.ticketsIn(sprint.id)"
              :targets="[]"
              :is-saving="tickets.isSaving"
              empty-text="No tickets were finished in this sprint."
              @load-more="sprints.loadMore(sprint.id)"
              @retry="sprints.loadList(sprint.id)"
            />
          </li>
        </ul>
      </section>
    </template>

    <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>

    <SprintFormDialog v-model:sprint="editing" />
    <SprintFormDialog v-model:sprint="starting" mode="start" />
    <CompleteSprintDialog v-model:sprint="completing" />
    <ConfirmDialog
      v-model:open="deleteOpen"
      :title="deleting ? `Delete ${deleting.name}?` : ''"
      :message="deleteMessage"
      confirm-label="Delete sprint"
      :loading="deletingBusy"
      @confirm="confirmDelete"
    />
    <CreateTicketDialog v-model:open="creatingTicket" />
  </div>
</template>
