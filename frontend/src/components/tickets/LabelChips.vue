<script setup lang="ts">
import { computed } from 'vue'

/** A ticket's labels as small tags; past `max` the rest are counted ("+2") and named in the tooltip. */
const { labels, max = 5 } = defineProps<{ labels: readonly string[]; max?: number }>()

const shown = computed(() => labels.slice(0, max))
const hidden = computed(() => labels.slice(max))
</script>

<template>
  <ul aria-label="Labels" class="flex min-w-0 flex-wrap items-center gap-1">
    <li
      v-for="label in shown"
      :key="label"
      class="max-w-full truncate rounded-[4px] border border-line bg-white px-1.5 text-xs leading-5 font-semibold text-ink-muted"
    >
      {{ label }}
    </li>
    <li v-if="hidden.length" :title="hidden.join(', ')" class="text-xs font-semibold text-ink-muted">
      +{{ hidden.length }}<span class="sr-only"> more: {{ hidden.join(', ') }}</span>
    </li>
  </ul>
</template>
