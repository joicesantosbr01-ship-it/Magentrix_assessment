<script setup lang="ts">
import { computed } from 'vue'
import { describeStatuses, statusSegments } from './statusSegments'
import type { CustomerOverview } from '@/types/customer'

/** A customer's tickets as a ring split by status, with the total in the middle. */
const { statuses, size = 112 } = defineProps<{ statuses: CustomerOverview['statuses']; size?: number }>()

const RADIUS = 42
const AROUND = 2 * Math.PI * RADIUS
/** The surface shows between neighbouring segments, so they never depend on colour alone to be told apart. */
const GAP = 3

const segments = computed(() => statusSegments(statuses))
const total = computed(() => segments.value.reduce((sum, s) => sum + s.count, 0))
const arcs = computed(() => {
  const shown = segments.value.filter((s) => s.count > 0)
  let from = 0
  return shown.map((segment) => {
    const length = (segment.count / total.value) * AROUND
    const arc = { ...segment, offset: -from, length: Math.max(1, length - (shown.length > 1 ? GAP : 0)) }
    from += length
    return arc
  })
})
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 100 100" role="img" :aria-label="describeStatuses(segments)" class="shrink-0">
    <circle cx="50" cy="50" :r="RADIUS" fill="none" stroke="var(--color-track)" stroke-width="13" />
    <circle
      v-for="arc in arcs"
      :key="arc.status"
      cx="50"
      cy="50"
      :r="RADIUS"
      fill="none"
      :stroke="arc.colour"
      stroke-width="13"
      :stroke-dasharray="`${arc.length} ${AROUND}`"
      :stroke-dashoffset="arc.offset"
      transform="rotate(-90 50 50)"
      class="transition-[stroke-width] duration-150 hover:[stroke-width:16]"
    >
      <title>{{ arc.label }} {{ arc.count }}</title>
    </circle>
    <text x="50" y="52" text-anchor="middle" class="fill-ink font-display text-[26px] font-bold">{{ total }}</text>
    <text x="50" y="66" text-anchor="middle" class="fill-ink-muted text-[11px]">{{ total === 1 ? 'ticket' : 'tickets' }}</text>
  </svg>
</template>
