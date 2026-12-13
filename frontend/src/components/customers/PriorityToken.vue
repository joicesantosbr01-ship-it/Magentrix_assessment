<script setup lang="ts">
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import type { TicketPriority } from '@/types/ticket'
import { PRIORITY_LABELS } from '@/utils/labels'

/**
 * A priority as a round token with its own icon, so the three differ in shape as well as colour. With a count
 * it reads "3 high priority"; without one it just names the priority.
 */
const {
  priority,
  count,
  hint = false,
} = defineProps<{
  priority: TicketPriority
  count?: number
  /** Name the priority on hover, for a token with no key or popup nearby. */
  hint?: boolean
}>()

const STYLES: Record<TicketPriority, { icon: IconName; disc: string }> = {
  High: { icon: 'flame', disc: 'bg-high-bar' },
  Medium: { icon: 'bell', disc: 'bg-medium-bar' },
  Low: { icon: 'leaf', disc: 'bg-low-bar' },
}
</script>

<template>
  <span class="inline-flex items-center gap-1.5" :title="hint ? `${PRIORITY_LABELS[priority]} priority` : undefined">
    <!-- A priority with no tickets stays in place, faded, so the columns line up from row to row. -->
    <span :class="['flex size-6 items-center justify-center rounded-full text-white', STYLES[priority].disc, count === 0 && 'opacity-30']">
      <AppIcon :name="STYLES[priority].icon" :size="13" />
    </span>
    <span v-if="count !== undefined" :class="['font-semibold tabular-nums', count ? 'text-ink' : 'text-ink-faint']" aria-hidden="true">{{
      count
    }}</span>
    <span class="sr-only">{{ count === undefined ? '' : `${count} ` }}{{ PRIORITY_LABELS[priority].toLowerCase() }} priority</span>
  </span>
</template>
