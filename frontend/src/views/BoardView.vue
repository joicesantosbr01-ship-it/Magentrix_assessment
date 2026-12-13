<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import CustomerHighlightBar from '@/components/board/CustomerHighlightBar.vue'
import TicketBoard from '@/components/board/TicketBoard.vue'
import AssigneeQuickFilters from '@/components/tickets/AssigneeQuickFilters.vue'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import TicketFilters from '@/components/tickets/TicketFilters.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useListQuery } from '@/composables/useListQuery'
import { useNow } from '@/composables/useNow'
import { useShortcuts } from '@/composables/useShortcuts'
import { useBoardStore } from '@/stores/board'
import { useLabelsStore } from '@/stores/labels'
import { usePreferencesStore } from '@/stores/preferences'
import { useProjectsStore } from '@/stores/projects'
import { useTeamStore } from '@/stores/team'
import { TICKET_STATUSES } from '@/types/ticket'
import { isHighlighted } from '@/utils/highlight'

/**
 * The project's tickets in a column per status. Search, priority, type, label and assignee come from the URL,
 * so a filtered board can be shared; status, sort and paging belong to the Tickets page. `customer` does not
 * filter here: it picks out that customer's tickets in pink and leaves the rest in view.
 */
const projects = useProjectsStore()
const board = useBoardStore()
const team = useTeamStore()
const list = useListQuery()
const labels = useLabelsStore()
void team.load()

const project = computed(() => projects.current)
const filters = computed(() => ({
  search: list.query.value.search,
  priority: list.query.value.priority,
  type: list.query.value.type,
  label: list.query.value.label,
  assignee: list.query.value.assignee,
}))
const filtersActive = computed(() => {
  const { search, priority, type, label, assignee } = filters.value
  return !!search || priority.length > 0 || type.length > 0 || !!label || !!assignee
})
watch(
  () => project.value?.key,
  (key) => {
    if (key) void labels.load(key)
  },
  { immediate: true },
)

// Watched as one string: the project object is replaced on every quiet refresh, and only a different
// project or filter should reload the board (a reload resets the order cards were dropped in).
watch(
  () => `${project.value?.key ?? ''}|${JSON.stringify(filters.value)}`,
  () => {
    if (project.value) void board.load(project.value.key, filters.value)
    else board.clear()
  },
  { immediate: true },
)
onBeforeUnmount(() => board.clear())

// ---- the highlighted customer
const highlight = computed(() => list.query.value.customer)
const cards = computed(() => TICKET_STATUSES.flatMap((status) => board.cardsIn(status)))
const theirs = computed(() => {
  const email = highlight.value
  return cards.value.filter((t) => isHighlighted(t.customerEmail, email))
})
/** As written on their newest ticket in view; the email until one is. */
const highlightName = computed(() => theirs.value[0]?.customerName ?? highlight.value ?? '')
const moreToLoad = computed(() => TICKET_STATUSES.some((s) => board.columns[s].ids.length < board.columns[s].total))
const theirTickets = computed(() => ({
  name: 'tickets',
  params: { key: project.value?.key },
  query: { customer: highlight.value },
}))

// Coming to the board from a customer: bring their first ticket to the middle of the view once the cards are there.
const board$ = useTemplateRef<HTMLElement>('boardEl')
/** Clearing removes the bar that held focus, so focus goes on to the page content instead of falling to <body>. */
async function clearHighlight() {
  await list.update({ customer: null })
  await nextTick()
  if (!document.activeElement || document.activeElement === document.body) document.getElementById('main')?.focus()
}

/** The customer the view was last centred on, so a filter change that reloads the board does not move it again. */
let centredOn: string | null = null
watch(
  () => [board.loaded, highlight.value, theirs.value.length] as const,
  async ([loaded, email, count]) => {
    if (!email) {
      centredOn = null
      return
    }
    // Wait for the cards; a customer with none on the board leaves the view alone, and gets it when one appears.
    if (!loaded || count === 0 || centredOn === email.toLowerCase()) return
    centredOn = email.toLowerCase()
    await nextTick()
    const first = board$.value?.querySelector<HTMLElement>('[data-highlighted]')
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    // Centred both ways: down the page, and across the columns where they scroll sideways (narrow screens).
    first?.scrollIntoView({ block: 'center', inline: 'center', behavior: calm ? 'auto' : 'smooth' })
  },
  { immediate: true },
)

// Response targets run down with the clock, and others change tickets too: re-read the cards in place
// once a minute (a full reload would reset the order cards were dropped in and the "Show more" pages).
watch(useNow(), () => {
  if (document.visibilityState !== 'hidden') void board.refreshCards()
})

const creating = shallowRef(false)

const preferences = usePreferencesStore()
const filterBar = useTemplateRef<InstanceType<typeof TicketFilters>>('filterBar')
useShortcuts({ n: () => (creating.value = true), '/': () => filterBar.value?.focusSearch() })
</script>

<template>
  <div class="flex flex-col gap-5">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <h1 class="text-3xl leading-tight font-bold text-ink">{{ project?.name }} board</h1>
      <div class="flex gap-2">
        <BaseButton icon="refresh" @click="board.reload()">Refresh</BaseButton>
        <BaseButton
          variant="primary"
          icon="plus"
          :title="preferences.shortcutsEnabled ? 'New ticket (N)' : undefined"
          :aria-keyshortcuts="preferences.shortcutsEnabled ? 'N' : undefined"
          @click="creating = true"
        >
          New ticket
        </BaseButton>
      </div>
    </header>

    <div class="rule-top pt-4">
      <TicketFilters
        ref="filterBar"
        :search-shortcut="preferences.shortcutsEnabled"
        :query="list.query.value"
        :search-text="list.searchText.value"
        :filters-active="filtersActive"
        :label-options="project ? labels.forProject(project.key) : []"
        @search="list.setSearch"
        @change="list.update"
        @clear="list.clearAll"
      >
        <AssigneeQuickFilters :team="team.members" :active="list.query.value.assignee" @select="list.update({ assignee: $event })" />
      </TicketFilters>
    </div>

    <CustomerHighlightBar
      v-if="highlight"
      :name="highlightName"
      :email="highlight"
      :count="theirs.length"
      :more="moreToLoad"
      :list-link="theirTickets"
      :pulsing="preferences.highlightPulse"
      @toggle-pulse="preferences.highlightPulse = !preferences.highlightPulse"
      @clear="clearHighlight()"
    />

    <div ref="boardEl" :data-pulse="preferences.highlightPulse ? 'on' : 'off'">
      <TicketBoard :filters-active="filtersActive" :highlight="highlight" @clear-filters="list.clearAll()" />
    </div>

    <CreateTicketDialog v-model:open="creating" />
  </div>
</template>
