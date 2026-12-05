<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import DashboardHeader from '@/components/dashboard/DashboardHeader.vue'
import NeedsAttention from '@/components/dashboard/NeedsAttention.vue'
import StatusBreakdown from '@/components/dashboard/StatusBreakdown.vue'
import TeamWorkload from '@/components/dashboard/TeamWorkload.vue'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import TicketListSection from '@/components/tickets/TicketListSection.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useListQuery } from '@/composables/useListQuery'
import { useDashboardStore } from '@/stores/dashboard'
import { useTicketsStore } from '@/stores/tickets'

const dashboard = useDashboardStore()
const tickets = useTicketsStore()
const list = useListQuery()

dashboard.ensureLoaded()

const activeStatus = computed(() => (list.query.value.status.length === 1 ? list.query.value.status[0]! : null))

const creating = shallowRef(false)

function refreshAll() {
  void dashboard.refresh()
  void tickets.refresh()
}
</script>

<template>
  <div class="mx-auto flex max-w-[1280px] flex-col gap-6">
    <DashboardHeader :summary="dashboard.summary" :refreshing="dashboard.loading" @refresh="refreshAll">
      <template #actions>
        <BaseButton variant="primary" icon="plus" @click="creating = true">New ticket</BaseButton>
      </template>
    </DashboardHeader>

    <div
      v-if="dashboard.error && !dashboard.summary"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-overdue-bg px-4 py-3 text-overdue-fg"
    >
      Couldn't load the summary counts.
      <BaseButton size="sm" variant="danger-outline" icon="refresh" @click="dashboard.refresh()">Try again</BaseButton>
    </div>

    <NeedsAttention :summary="dashboard.summary" :active-view="list.query.value.view" @select="list.update({ view: $event })" />

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <StatusBreakdown
        :by-status="dashboard.summary?.byStatus ?? null"
        :total="dashboard.summary?.total ?? 0"
        :active-status="activeStatus"
        @select="list.update({ status: $event ? [$event] : [] })"
      />
      <TeamWorkload
        :workload="dashboard.summary?.workload ?? []"
        :active-assignee="list.query.value.assignee"
        @select="list.update({ assignee: $event })"
      />
    </div>

    <TicketListSection />
    <CreateTicketDialog v-model:open="creating" />
  </div>
</template>
