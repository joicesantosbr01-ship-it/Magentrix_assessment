<script setup lang="ts">
import { computed } from 'vue'
import type { TicketPriority } from '@/types/ticket'
import { PRIORITY_LABELS } from '@/utils/labels'

const { priority, compact = false } = defineProps<{
  priority: TicketPriority
  /** Bars only; the name stays available to screen readers. */
  compact?: boolean
}>()

const LEVEL: Record<TicketPriority, number> = { Low: 1, Medium: 2, High: 3 }
const STYLES: Record<TicketPriority, { text: string; bar: string }> = {
  High: { text: 'text-high-fg', bar: 'bg-high-bar' },
  Medium: { text: 'text-medium-fg', bar: 'bg-medium-bar' },
  Low: { text: 'text-low-fg', bar: 'bg-low-bar' },
}

const bars = computed(() => [1, 2, 3].map((n) => n <= LEVEL[priority]))
</script>

<template>
  <span
    :class="['inline-flex items-center gap-1.5 text-sm font-semibold', STYLES[priority].text]"
    :title="compact ? `${PRIORITY_LABELS[priority]} priority` : undefined"
  >
    <span class="flex items-end gap-[2px]" aria-hidden="true">
      <span
        v-for="(on, i) in bars"
        :key="i"
        :class="['w-[4px] rounded-[1px]', on ? STYLES[priority].bar : 'bg-bar-off']"
        :style="{ height: `${6 + i * 4}px` }"
      />
    </span>
    <span :class="compact && 'sr-only'">{{ PRIORITY_LABELS[priority] }}<span v-if="compact"> priority</span></span>
  </span>
</template>
