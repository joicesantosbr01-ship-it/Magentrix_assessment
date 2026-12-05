<script setup lang="ts">
import { computed } from 'vue'
import KpiTile from './KpiTile.vue'
import type { IconName } from '@/components/ui/AppIcon.vue'
import type { DashboardSummary, TicketView } from '@/types/ticket'
import { VIEW_LABELS } from '@/utils/labels'

const { summary, activeView } = defineProps<{
  summary: DashboardSummary | null
  activeView: TicketView | null
}>()

const emit = defineEmits<{ select: [view: TicketView | null] }>()

const TILES: { view: TicketView; note: string; icon: IconName; tone: 'brand' | 'danger' | 'warning' | 'neutral'; key: keyof DashboardSummary }[] = [
  { view: 'Unreviewed', note: 'Open, nobody has replied yet', icon: 'inbox', tone: 'brand', key: 'unreviewed' },
  { view: 'Overdue', note: 'First response is late', icon: 'clock', tone: 'danger', key: 'overdue' },
  { view: 'High', note: 'Open or in progress', icon: 'alert', tone: 'warning', key: 'highOpen' },
  { view: 'Unassigned', note: 'Open with nobody on it', icon: 'userX', tone: 'neutral', key: 'unassignedOpen' },
]

const tiles = computed(() =>
  TILES.map((tile) => ({ ...tile, label: VIEW_LABELS[tile.view], count: summary ? (summary[tile.key] as number) : null })),
)
</script>

<template>
  <section aria-labelledby="attention-heading">
    <h2 id="attention-heading" class="sr-only">Needs attention</h2>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiTile
        v-for="tile in tiles"
        :key="tile.view"
        :label="tile.label"
        :note="tile.note"
        :count="tile.count"
        :icon="tile.icon"
        :tone="tile.tone"
        :selected="activeView === tile.view"
        @toggle="emit('select', activeView === tile.view ? null : tile.view)"
      />
    </div>
  </section>
</template>
