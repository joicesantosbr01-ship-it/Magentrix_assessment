<script setup lang="ts">
/** A ticket's estimate as a small counter; a dash when nobody has estimated it yet. */
const { points } = defineProps<{ points: number | null }>()
</script>

<template>
  <span
    :title="points === null ? 'Not estimated' : `${points} story ${points === 1 ? 'point' : 'points'}`"
    :class="[
      'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums',
      points === null ? 'border border-dashed border-line text-ink-faint' : 'bg-lane text-ink-soft',
    ]"
  >
    <span aria-hidden="true">{{ points ?? '–' }}</span>
    <span class="sr-only">{{ points === null ? 'Not estimated' : `${points} story ${points === 1 ? 'point' : 'points'}` }}</span>
  </span>
</template>
