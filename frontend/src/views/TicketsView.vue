<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import AttentionStrip from '@/components/dashboard/AttentionStrip.vue'
import StatusBar from '@/components/dashboard/StatusBar.vue'
import AssigneeQuickFilters from '@/components/tickets/AssigneeQuickFilters.vue'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import DeleteTicketDialog from '@/components/tickets/DeleteTicketDialog.vue'
import StatusSelect from '@/components/tickets/StatusSelect.vue'
import TicketFilters from '@/components/tickets/TicketFilters.vue'
import TicketTable from '@/components/tickets/TicketTable.vue'
import ViewTabs from '@/components/tickets/ViewTabs.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import { toSearchParams } from '@/api/tickets'
import { useListQuery } from '@/composables/useListQuery'
import { useDashboardStore } from '@/stores/dashboard'
import { useLabelsStore } from '@/stores/labels'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket, TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/** Every ticket in the project, with the figures that say what needs attention and the filters to get to it. */
const projects = useProjectsStore()
const dashboard = useDashboardStore()
const tickets = useTicketsStore()
const sprints = useSprintsStore()
const team = useTeamStore()
const list = useListQuery()
const labels = useLabelsStore()
void team.load()
dashboard.ensureLoaded()

const project = computed(() => projects.current)
watch(
  () => project.value?.key,
  (key) => key && void labels.load(key),
  { immediate: true },
)
const query = computed(() => ({ ...list.query.value, project: project.value?.key ?? null }))

// Refetch only when the request would actually differ (not on every route object change).
watch(
  () => toSearchParams(query.value).toString(),
  () => {
    if (query.value.project) void tickets.fetchList(query.value)
  },
  { immediate: true },
)

const firstLoad = computed(() => (tickets.loading || tickets.status === 'idle') && tickets.list.length === 0)
const empty = computed(() => tickets.status === 'ready' && tickets.list.length === 0)

// A bookmarked page past the end (e.g. after deletes) jumps to the last real page.
watch(empty, (isEmpty) => {
  const { page, pageSize } = list.query.value
  if (isEmpty && tickets.total > 0 && page > 1) {
    void list.update({ page: Math.ceil(tickets.total / pageSize) }, { replace: true })
  }
})

const activeStatus = computed(() => (list.query.value.status.length === 1 ? list.query.value.status[0]! : null))
const sprintOptions = computed(() =>
  sprints.sprints.filter((s) => s.state !== 'Active').map((s) => ({ value: String(s.id), label: s.state === 'Completed' ? `${s.name} (completed)` : s.name })),
)

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** One sentence answering "what needs me now?". */
const headline = computed(() => {
  const summary = dashboard.summary
  if (!summary) return ''
  const parts: string[] = []
  if (summary.overdue) parts.push(`${plural(summary.overdue, 'ticket is', 'tickets are')} past the response target`)
  if (summary.unreviewed) parts.push(`${plural(summary.unreviewed, 'ticket hasn’t', 'tickets haven’t')} been reviewed`)
  if (parts.length === 0) return summary.total ? 'Nothing needs your attention right now.' : 'This project has no tickets yet.'
  return `${parts.join(' and ')}.`.replace(/^./, (c) => c.toUpperCase())
})

function changeStatus(ticket: Ticket, status: TicketStatus) {
  void tickets.updateTicket(ticket.id, { status }, { successMessage: `${ticket.key} marked ${STATUS_LABELS[status]}` })
}

function refreshAll() {
  void dashboard.refresh()
  void tickets.refresh()
  void sprints.refresh()
}

const creating = shallowRef(false)
const deleting = shallowRef<Ticket | null>(null)

const errorMessage = computed(() =>
  tickets.error?.isNetworkError ? "The server can't be reached. Check that the API is running, then try again." : (tickets.error?.title ?? ''),
)
</script>

<template>
  <div class="mx-auto flex max-w-[1280px] flex-col gap-5">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-3xl leading-tight font-bold text-ink">{{ project?.name }} tickets</h1>
        <p class="min-h-5 text-ink-muted" aria-live="polite">{{ headline }}</p>
      </div>
      <div class="flex gap-2">
        <BaseButton icon="refresh" :loading="dashboard.loading" @click="refreshAll">Refresh</BaseButton>
        <BaseButton variant="primary" icon="plus" @click="creating = true">New ticket</BaseButton>
      </div>
    </header>

    <div
      v-if="dashboard.error && !dashboard.summary"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-3 border-y border-[#f1a9a9] bg-overdue-bg px-4 py-3 text-overdue-fg"
    >
      Couldn't load the summary counts.
      <BaseButton size="sm" variant="danger-outline" icon="refresh" @click="dashboard.refresh()">Try again</BaseButton>
    </div>

    <AttentionStrip :summary="dashboard.summary" :active-view="list.query.value.view" @select="list.update({ view: $event })" />

    <StatusBar
      :by-status="dashboard.summary?.byStatus ?? null"
      :total="dashboard.summary?.total ?? 0"
      :active-status="activeStatus"
      @select="list.update({ status: $event ? [$event] : [] })"
    />

    <section aria-labelledby="ticket-list-heading" class="flex flex-col gap-4">
      <h2 id="ticket-list-heading" class="sr-only">Tickets</h2>
      <ViewTabs :summary="dashboard.summary" :active="list.query.value.view" @select="list.update({ view: $event })" />

      <TicketFilters
        list
        :query="list.query.value"
        :search-text="list.searchText.value"
        :filters-active="list.filtersActive.value"
        :sprint-options="sprintOptions"
        :label-options="project ? labels.forProject(project.key) : []"
        @search="list.setSearch"
        @change="list.update"
        @clear="list.clearAll"
      >
        <AssigneeQuickFilters
          :team="team.members"
          :workload="dashboard.summary?.workload"
          :active="list.query.value.assignee"
          @select="list.update({ assignee: $event })"
        />
      </TicketFilters>

      <div v-if="firstLoad" aria-busy="true" aria-label="Loading tickets" class="rule-top">
        <SkeletonRows />
      </div>

      <div v-else-if="tickets.status === 'error'" class="rule-top">
        <EmptyState tone="danger" icon="alertCircle" title="Couldn't load tickets" :message="errorMessage">
          <BaseButton variant="primary" icon="refresh" @click="tickets.refresh()">Try again</BaseButton>
        </EmptyState>
      </div>

      <div v-else-if="empty && list.filtersActive.value" class="rule-top">
        <EmptyState icon="search" title="No tickets match these filters" message="Try a different search or fewer filters.">
          <BaseButton @click="list.clearAll()">Clear all filters</BaseButton>
        </EmptyState>
      </div>

      <div v-else-if="empty" class="rule-top">
        <EmptyState title="No tickets yet" message="Tickets created in this project show up here.">
          <BaseButton variant="primary" icon="plus" @click="creating = true">New ticket</BaseButton>
        </EmptyState>
      </div>

      <template v-else>
        <TicketTable
          :tickets="tickets.list"
          :busy="tickets.loading"
          :caption="`${project?.name} tickets`"
          :active-sprint-id="sprints.active?.id ?? null"
          @delete="deleting = $event"
          @add-to-sprint="sprints.addToActive($event.id)"
        >
          <template #status="{ ticket }">
            <StatusSelect :status="ticket.status" :ticket-key="ticket.key" :disabled="tickets.isSaving(ticket.id)" @change="changeStatus(ticket, $event)" />
          </template>
        </TicketTable>
        <div class="border-t border-line">
          <PaginationBar :page="list.query.value.page" :page-size="list.query.value.pageSize" :total="tickets.total" @change="list.update({ page: $event })" />
        </div>
      </template>
    </section>

    <CreateTicketDialog v-model:open="creating" />
    <DeleteTicketDialog v-model:ticket="deleting" @confirm="tickets.deleteTicket($event.id)" />
  </div>
</template>
