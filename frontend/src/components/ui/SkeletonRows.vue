<script setup lang="ts">
/** Placeholder rows shaped like ticket rows, so nothing jumps when data arrives. */
const { count = 6 } = defineProps<{ count?: number }>()
const widths = ['78%', '62%', '70%', '55%', '66%', '74%']
</script>

<template>
  <div role="status" aria-live="polite" class="divide-y divide-line-soft">
    <span class="sr-only">Loading tickets…</span>
    <div v-for="i in count" :key="i" class="flex items-center gap-4 px-5 py-4" aria-hidden="true">
      <div class="flex flex-1 flex-col gap-2">
        <div class="h-2.5 w-24 animate-skeleton rounded-md bg-line" />
        <div class="h-3 animate-skeleton rounded-md bg-line" :style="{ width: widths[(i - 1) % widths.length] }" />
      </div>
      <div class="h-7 w-24 animate-skeleton rounded-full bg-line" />
      <div class="hidden h-7 w-20 animate-skeleton rounded-full bg-line md:block" />
    </div>
  </div>
</template>
