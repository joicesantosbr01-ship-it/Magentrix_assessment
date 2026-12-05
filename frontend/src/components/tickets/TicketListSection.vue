<script setup lang="ts">
import { computed, watch } from 'vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import TicketFilters from './TicketFilters.vue'
import TicketTable from './TicketTable.vue'
import { toSearchParams } from '@/api/tickets'
import { useListQuery } from '@/composables/useListQuery'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket } from '@/types/ticket'

const emit = defineEmits<{ delete: [ticket: Ticket] }>()
defineSlots<{ status?(props: { ticket: Ticket }): unknown }>()

const list = useListQuery()
const tickets = useTicketsStore()
const team = useTeamStore()
team.load()

// Refetch only when the request would actually differ (not on every route object change).
watch(
  () => toSearchParams(list.query.value).toString(),
  () => tickets.fetchList(list.query.value),
  { immediate: true },
)

const firstLoad = computed(() => tickets.loading && tickets.list.length === 0)
const empty = computed(() => tickets.status === 'ready' && tickets.list.length === 0)

// A bookmarked page past the end (e.g. after deletes) jumps to the last real page.
watch(empty, (isEmpty) => {
  const { page, pageSize } = list.query.value
  if (isEmpty && tickets.total > 0 && page > 1) {
    list.update({ page: Math.ceil(tickets.total / pageSize) }, { replace: true })
  }
})

const errorMessage = computed(() =>
  tickets.error?.isNetworkError
    ? "The server can't be reached. Check that the API is running, then try again."
    : (tickets.error?.title ?? ''),
)
</script>

<template>
  <section aria-labelledby="ticket-list-heading" class="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(30,16,53,0.04)]">
    <header class="flex flex-col gap-4 border-b border-line-soft px-5 pt-5 pb-4">
      <div class="flex items-baseline justify-between gap-3">
        <h2 id="ticket-list-heading" class="font-display text-lg font-bold text-ink">Tickets</h2>
        <span v-if="tickets.status === 'ready'" class="text-[13px] text-ink-muted tabular-nums">{{ tickets.total }} total</span>
      </div>
      <TicketFilters
        :query="list.query.value"
        :search-text="list.searchText.value"
        :team="team.members"
        :filters-active="list.filtersActive.value"
        @search="list.setSearch"
        @change="list.update"
        @clear="list.clearAll"
      />
    </header>

    <div v-if="firstLoad" aria-busy="true" aria-label="Loading tickets">
      <SkeletonRows />
    </div>

    <EmptyState v-else-if="tickets.status === 'error'" tone="danger" icon="alertCircle" title="Couldn't load tickets" :message="errorMessage">
      <BaseButton variant="primary" icon="refresh" @click="tickets.refresh()">Try again</BaseButton>
    </EmptyState>

    <EmptyState
      v-else-if="empty && list.filtersActive.value"
      icon="search"
      title="No tickets match these filters"
      message="Try a different search or fewer filters."
    >
      <BaseButton @click="list.clearAll()">Clear all filters</BaseButton>
    </EmptyState>

    <EmptyState v-else-if="empty" title="No tickets yet" message="New support tickets will show up here." />

    <template v-else>
      <TicketTable :tickets="tickets.list" :busy="tickets.loading" caption="Tickets" @delete="emit('delete', $event)">
        <template v-if="$slots.status" #status="slotProps">
          <slot name="status" v-bind="slotProps" />
        </template>
      </TicketTable>
      <div class="border-t border-line-soft">
        <PaginationBar
          :page="list.query.value.page"
          :page-size="list.query.value.pageSize"
          :total="tickets.total"
          @change="list.update({ page: $event })"
        />
      </div>
    </template>
  </section>
</template>
