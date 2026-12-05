<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardSummary, TicketView } from '@/types/ticket'
import { VIEW_LABELS } from '@/utils/labels'

/**
 * "What needs me now?" as one ruled band of four figures rather than four cards. Each figure is a
 * toggle for its saved view.
 */
const { summary, activeView } = defineProps<{
  summary: DashboardSummary | null
  activeView: TicketView | null
}>()

const emit = defineEmits<{ select: [view: TicketView | null] }>()

const FIGURES: { view: TicketView; note: string; key: 'unreviewed' | 'overdue' | 'highOpen' | 'unassignedOpen'; urgent?: boolean }[] = [
  { view: 'Unreviewed', note: 'Open, untouched since it came in', key: 'unreviewed' },
  { view: 'Overdue', note: 'First response is late', key: 'overdue', urgent: true },
  { view: 'High', note: 'Open or in progress', key: 'highOpen' },
  { view: 'Unassigned', note: 'Open or in progress, nobody on it', key: 'unassignedOpen' },
]

const figures = computed(() => FIGURES.map((f) => ({ ...f, label: VIEW_LABELS[f.view], count: summary ? summary[f.key] : null })))
</script>

<template>
  <section aria-labelledby="attention-heading">
    <h2 id="attention-heading" class="sr-only">Needs attention</h2>
    <div class="grid grid-cols-2 border-y border-rule lg:grid-cols-4">
      <button
        v-for="(figure, index) in figures"
        :key="figure.view"
        type="button"
        :aria-pressed="activeView === figure.view"
        :class="[
          'group relative flex items-center gap-3.5 px-3 py-3.5 text-left sm:px-4',
          index % 2 === 1 && 'border-l border-line',
          index >= 2 && 'max-lg:border-t max-lg:border-line',
          index === 2 && 'lg:border-l lg:border-line',
          activeView === figure.view ? 'bg-brand-100' : 'hover:bg-lane',
        ]"
        @click="emit('select', activeView === figure.view ? null : figure.view)"
      >
        <span
          :class="[
            'min-w-[2ch] font-display text-4xl leading-none font-bold tabular-nums',
            figure.urgent && figure.count ? 'text-high-fg' : 'text-ink',
          ]"
        >
          <template v-if="figure.count !== null">{{ figure.count }}</template>
          <span v-else class="inline-block h-8 w-9 animate-skeleton rounded bg-track align-middle" aria-label="Loading" />
        </span>
        <span class="flex min-w-0 flex-col gap-0.5 leading-snug">
          <span class="font-semibold text-ink">{{ figure.label }}</span>
          <span class="text-xs text-ink-muted">{{ figure.note }}</span>
        </span>
        <span v-if="activeView === figure.view" class="absolute inset-x-0 bottom-0 h-[3px] bg-brand-700" aria-hidden="true" />
      </button>
    </div>
  </section>
</template>
