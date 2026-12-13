<script setup lang="ts">
import type { StatusSegment } from './statusSegments'

/** What each colour means. With segments that carry a customer's counts, it shows those too. */
const { segments, counts = true, column = false } = defineProps<{ segments: readonly StatusSegment[]; counts?: boolean; column?: boolean }>()
</script>

<template>
  <ul :class="['flex gap-x-4 gap-y-1 text-sm text-ink-muted', column ? 'flex-col' : 'flex-wrap']">
    <li v-for="segment in segments" :key="segment.status" class="flex items-center gap-1.5">
      <span :class="['size-3 shrink-0 rounded-full', segment.background]" aria-hidden="true" />
      {{ segment.label }}
      <span v-if="counts" :class="['font-semibold text-ink tabular-nums', column && 'ml-auto']">{{ segment.count }}</span>
    </li>
  </ul>
</template>
