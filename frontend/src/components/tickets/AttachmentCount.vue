<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'

/** A paperclip with the number of files on a ticket; nothing when there are none. */
const { count } = defineProps<{ count: number }>()
</script>

<template>
  <span
    v-if="count > 0"
    :title="`${count} ${count === 1 ? 'file' : 'files'} attached`"
    class="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-ink-muted tabular-nums"
  >
    <AppIcon name="paperclip" :size="13" :stroke-width="2.2" />
    <span aria-hidden="true">{{ count }}</span>
    <span class="sr-only">{{ count }} {{ count === 1 ? 'file' : 'files' }} attached</span>
  </span>
</template>
