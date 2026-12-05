<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import DeleteTicketDialog from './DeleteTicketDialog.vue'
import StatusSelect from './StatusSelect.vue'
import TicketFilters from './TicketFilters.vue'
import TicketTable from './TicketTable.vue'
import { toSearchParams } from '@/api/tickets'
import { useListQuery } from '@/composables/useListQuery'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket, TicketStatus } from '@/types/ticket'
import { STATUS_LABELS, VIEW_LABELS } from '@/utils/labels'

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

function changeStatus(ticket: Ticket, status: TicketStatus) {
  tickets.updateTicket(ticket.id, { status }, { successMessage: `Ticket #${ticket.id} marked ${STATUS_LABELS[status]}` })
}

const deleting = shallowRef<Ticket | null>(null)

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
      <div
        v-if="list.query.value.view"
        class="flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-[13px] text-brand-900"
      >
        <span>Showing view: <strong class="font-semibold">{{ VIEW_LABELS[list.query.value.view] }}</strong></span>
        <span aria-hidden="true">·</span>
        <button type="button" class="font-semibold text-brand-700 underline-offset-2 hover:underline" @click="list.update({ view: null })">
          Clear<span class="sr-only"> view</span>
        </button>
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
      <TicketTable :tickets="tickets.list" :busy="tickets.loading" caption="Tickets" @delete="deleting = $event">
        <template #status="{ ticket }">
          <StatusSelect
            :status="ticket.status"
            :ticket-id="ticket.id"
            :disabled="tickets.isSaving(ticket.id)"
            @change="changeStatus(ticket, $event)"
          />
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
    <DeleteTicketDialog v-model:ticket="deleting" @confirm="tickets.deleteTicket($event.id)" />
  </section>
</template>
