<script setup lang="ts" generic="T extends string">
/** A row of mutually exclusive toggle buttons (status chips, activity tabs). */
const model = defineModel<T>({ required: true })

const { options, label } = defineProps<{
  options: readonly { value: T; label: string }[]
  /** Accessible name for the group. */
  label: string
}>()
</script>

<template>
  <div role="group" :aria-label="label" class="flex flex-wrap gap-1">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :class="[
        'h-8 rounded-(--radius-control) px-2.5 text-sm font-semibold',
        model === option.value ? 'bg-brand-900 text-white' : 'text-ink-muted hover:bg-lane hover:text-brand-900',
      ]"
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
