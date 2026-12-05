<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import CompleteSprintDialog from '@/components/backlog/CompleteSprintDialog.vue'
import SprintBurndown from '@/components/board/SprintBurndown.vue'
import SprintHeader from '@/components/board/SprintHeader.vue'
import TicketBoard from '@/components/board/TicketBoard.vue'
import AssigneeQuickFilters from '@/components/tickets/AssigneeQuickFilters.vue'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import TicketFilters from '@/components/tickets/TicketFilters.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useListQuery } from '@/composables/useListQuery'
import { useNow } from '@/composables/useNow'
import { useBoardStore } from '@/stores/board'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import { useTeamStore } from '@/stores/team'
import type { Sprint } from '@/types/project'

/**
 * The board of the project's active sprint. Search, priority and assignee come from the URL, so a
 * filtered board can be shared; status, sort and paging belong to the Tickets page and are ignored here.
 */
const projects = useProjectsStore()
const sprints = useSprintsStore()
const board = useBoardStore()
const team = useTeamStore()
const list = useListQuery()
void team.load()

const project = computed(() => projects.current)
const sprint = computed(() => sprints.active)
const filters = computed(() => ({
  search: list.query.value.search,
  priority: list.query.value.priority,
  assignee: list.query.value.assignee,
}))
const filtersActive = computed(() => !!filters.value.search || filters.value.priority.length > 0 || !!filters.value.assignee)

// Watched as one string: the sprint object is replaced on every quiet refresh, and only a different
// project, sprint or filter should reload the board (a reload resets the order cards were dropped in).
watch(
  () => `${project.value?.key ?? ''}|${sprint.value?.id ?? ''}|${JSON.stringify(filters.value)}`,
  () => {
    if (project.value && sprint.value) void board.load(project.value.key, sprint.value.id, filters.value)
    else board.clear()
  },
  { immediate: true },
)
onBeforeUnmount(() => board.clear())

// Response targets run down with the clock, and others change tickets too: re-read the cards in place
// once a minute (a full reload would reset the order cards were dropped in and the "Show more" pages).
watch(useNow(), () => {
  if (document.visibilityState !== 'hidden') void board.refreshCards()
})

const loadingSprints = computed(() => sprints.status === 'loading' || sprints.status === 'idle')
const plannedCount = computed(() => sprints.planned.length)

function refresh() {
  void sprints.refresh()
  void board.reload()
}

const creating = shallowRef(false)
const completing = shallowRef<Sprint | null>(null)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="loadingSprints" aria-busy="true" aria-label="Loading board" class="flex flex-col gap-5">
      <div class="h-9 w-56 animate-skeleton rounded bg-track" />
      <div class="grid gap-4 lg:grid-cols-4">
        <div v-for="i in 4" :key="i" class="h-64 animate-skeleton rounded-[10px] bg-track" aria-hidden="true" />
      </div>
    </div>

    <EmptyState
      v-else-if="sprints.status === 'error'"
      tone="danger"
      icon="alertCircle"
      title="Couldn't load the board"
      message="The server can't be reached. Check that the API is running, then try again."
    >
      <BaseButton variant="primary" icon="refresh" @click="project && sprints.load(project.key)">Try again</BaseButton>
    </EmptyState>

    <template v-else-if="!sprint">
      <h1 class="text-3xl leading-tight font-bold text-ink">{{ project?.name }} board</h1>
      <EmptyState
        icon="flag"
        title="No active sprint"
        :message="
          plannedCount
            ? `The board shows the tickets of the sprint that is running. ${plannedCount === 1 ? 'One sprint is' : `${plannedCount} sprints are`} planned: start one from the backlog.`
            : 'The board shows the tickets of the sprint that is running. Plan a sprint in the backlog, then start it.'
        "
      >
        <RouterLink
          :to="{ name: 'backlog', params: { key: project?.key } }"
          class="inline-flex h-[38px] items-center rounded-(--radius-control) border-[1.5px] border-brand-700 bg-brand-700 px-3.5 font-semibold text-white no-underline hover:bg-brand-800"
        >
          Go to backlog
        </RouterLink>
      </EmptyState>
    </template>

    <template v-else>
      <SprintHeader :sprint="sprint">
        <template #actions>
          <BaseButton icon="refresh" @click="refresh">Refresh</BaseButton>
          <BaseButton icon="check" @click="completing = sprint">Complete sprint</BaseButton>
          <BaseButton variant="primary" icon="plus" @click="creating = true">New ticket</BaseButton>
        </template>
      </SprintHeader>

      <SprintBurndown :sprint-id="sprint.id" />

      <div class="rule-top pt-4">
        <TicketFilters
          :query="list.query.value"
          :search-text="list.searchText.value"
          :filters-active="filtersActive"
          @search="list.setSearch"
          @change="list.update"
          @clear="list.clearAll"
        >
          <AssigneeQuickFilters :team="team.members" :active="list.query.value.assignee" @select="list.update({ assignee: $event })" />
        </TicketFilters>
      </div>

      <TicketBoard :filters-active="filtersActive" @clear-filters="list.clearAll()" />
    </template>

    <CreateTicketDialog v-model:open="creating" default-to-active-sprint />
    <CompleteSprintDialog v-model:sprint="completing" />
  </div>
</template>
