<script setup lang="ts">
import { computed } from 'vue'
import type { CustomerOverview } from '@/types/customer'
import { targetsMetPercent } from '@/utils/customers'

/** The share of first responses made in time, with a ring that fills to it. The figures are always written out. */
const { customer, ring = true } = defineProps<{ customer: CustomerOverview; ring?: boolean }>()

const percent = computed(() => targetsMetPercent(customer))
const judged = computed(() => customer.targetsMet + customer.targetsMissed)
// Green when nearly all were in time, red when most were not.
const colour = computed(() =>
  percent.value === null
    ? 'var(--color-bar-off)'
    : percent.value >= 80
      ? 'var(--color-resolved-bar)'
      : percent.value >= 50
        ? 'var(--color-progress-bar)'
        : 'var(--color-high-bar)',
)
</script>

<template>
  <span class="inline-flex items-center gap-2 whitespace-nowrap">
    <svg v-if="ring" width="34" height="34" viewBox="0 0 36 36" aria-hidden="true" class="shrink-0">
      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-track)" stroke-width="5" />
      <circle
        v-if="percent"
        cx="18"
        cy="18"
        r="15"
        fill="none"
        :stroke="colour"
        stroke-width="5"
        stroke-linecap="round"
        pathLength="100"
        :stroke-dasharray="`${percent} 100`"
        transform="rotate(-90 18 18)"
      />
    </svg>
    <span v-if="percent !== null" class="flex flex-col leading-tight">
      <span class="font-semibold text-ink tabular-nums">{{ percent }}% met</span>
      <span class="text-xs text-ink-muted tabular-nums">{{ customer.targetsMet }} of {{ judged }} targets</span>
    </span>
    <span v-else class="text-sm text-ink-faint">Not yet known</span>
  </span>
</template>
