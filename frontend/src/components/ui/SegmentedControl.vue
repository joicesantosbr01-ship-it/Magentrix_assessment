<script setup lang="ts" generic="T extends string">
/** A row of mutually exclusive toggle buttons (status chips, activity tabs). */
const model = defineModel<T>({ required: true })

const { options, label } = defineProps<{
  /** `count` is shown after the label, e.g. how many tickets the choice holds. */
  options: readonly { value: T; label: string; count?: number }[]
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
      <span v-if="option.count !== undefined" class="ml-0.5 font-normal tabular-nums">{{ option.count }}</span>
    </button>
  </div>
</template>
