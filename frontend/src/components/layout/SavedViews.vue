<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import { useDashboardStore } from '@/stores/dashboard'
import type { DashboardSummary, TicketView } from '@/types/ticket'
import { VIEW_LABELS } from '@/utils/labels'

const dashboard = useDashboardStore()
dashboard.ensureLoaded()
const route = useRoute()

const VIEWS: { view: TicketView; icon: IconName; key: keyof DashboardSummary }[] = [
  { view: 'Unreviewed', icon: 'inbox', key: 'unreviewed' },
  { view: 'Overdue', icon: 'clock', key: 'overdue' },
  { view: 'High', icon: 'alert', key: 'highOpen' },
  { view: 'Unassigned', icon: 'userX', key: 'unassignedOpen' },
]

const items = computed(() =>
  VIEWS.map((v) => ({
    ...v,
    label: VIEW_LABELS[v.view],
    count: dashboard.summary ? (dashboard.summary[v.key] as number) : null,
    active: route.path === '/' && route.query.view === v.view,
  })),
)
</script>

<template>
  <nav aria-labelledby="saved-views-heading" class="flex shrink-0 gap-1 md:flex-col">
    <h2 id="saved-views-heading" class="sr-only px-3 pb-1 text-[11px] md:not-sr-only font-semibold tracking-[0.08em] text-brand-400 uppercase">Saved views</h2>
    <RouterLink
      v-for="item in items"
      :key="item.view"
      :to="{ path: '/', query: { view: item.view } }"
      :aria-current="item.active ? 'page' : undefined"
      :class="[
        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] whitespace-nowrap no-underline transition-colors',
        item.active ? 'bg-brand-nav font-semibold text-white' : 'text-brand-200 hover:bg-brand-nav-hover',
      ]"
    >
      <AppIcon :name="item.icon" :size="16" />
      <span class="flex-1">{{ item.label }}</span>
      <span
        v-if="item.count !== null"
        :class="[
          'min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums',
          item.view === 'Overdue' && item.count > 0 ? 'bg-high-bar text-white' : 'bg-brand-nav text-brand-100',
        ]"
      >
        {{ item.count }}
      </span>
    </RouterLink>
  </nav>
</template>
