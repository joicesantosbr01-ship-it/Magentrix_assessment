<script setup lang="ts">
/** Placeholder rows shaped like ticket rows, so nothing jumps when data arrives. */
const { count = 6, label = 'Loading tickets…' } = defineProps<{ count?: number; label?: string }>()
const widths = ['78%', '62%', '70%', '55%', '66%', '74%']
</script>

<template>
  <div role="status" aria-live="polite" class="divide-y divide-line">
    <span class="sr-only">{{ label }}</span>
    <div v-for="i in count" :key="i" class="flex items-center gap-4 py-3.5" aria-hidden="true">
      <div class="h-7 w-20 animate-skeleton rounded bg-track" />
      <div class="flex flex-1 flex-col gap-2">
        <div class="h-3 animate-skeleton rounded bg-track" :style="{ width: widths[(i - 1) % widths.length] }" />
        <div class="h-2.5 w-24 animate-skeleton rounded bg-track" />
      </div>
      <div class="hidden h-6 w-24 animate-skeleton rounded bg-track md:block" />
    </div>
  </div>
</template>
