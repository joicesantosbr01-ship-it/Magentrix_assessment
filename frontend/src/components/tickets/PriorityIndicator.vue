<script setup lang="ts">
import { computed } from 'vue'
import type { TicketPriority } from '@/types/ticket'
import { PRIORITY_LABELS } from '@/utils/labels'

const { priority } = defineProps<{ priority: TicketPriority }>()

const LEVEL: Record<TicketPriority, number> = { Low: 1, Medium: 2, High: 3 }
const STYLES: Record<TicketPriority, { text: string; bar: string }> = {
  High: { text: 'text-high-fg', bar: 'bg-high-bar' },
  Medium: { text: 'text-medium-fg', bar: 'bg-medium-bar' },
  Low: { text: 'text-low-fg', bar: 'bg-low-bar' },
}

const bars = computed(() => [1, 2, 3].map((n) => n <= LEVEL[priority]))
</script>

<template>
  <span :class="['inline-flex items-center gap-2 text-[13px] font-semibold', STYLES[priority].text]">
    <span class="flex items-end gap-[2px]" aria-hidden="true">
      <span
        v-for="(on, i) in bars"
        :key="i"
        :class="['w-[4px] rounded-[1px]', on ? STYLES[priority].bar : 'bg-bar-off']"
        :style="{ height: `${6 + i * 4}px` }"
      />
    </span>
    {{ PRIORITY_LABELS[priority] }}
  </span>
</template>
