<script setup lang="ts" generic="T extends string">
/** A row of mutually exclusive toggle buttons (status chips, activity tabs). */
const model = defineModel<T>({ required: true })

const { options, label, size = 'md' } = defineProps<{
  options: readonly { value: T; label: string }[]
  /** Accessible name for the group. */
  label: string
  size?: 'sm' | 'md'
}>()
</script>

<template>
  <div role="group" :aria-label="label" class="flex flex-wrap gap-1 rounded-[10px] bg-[#f4f1fa] p-1">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :class="[
        'rounded-lg px-3 font-semibold transition-colors',
        size === 'sm' ? 'h-8 text-[13px]' : 'h-[34px] text-[13px]',
        model === option.value
          ? 'bg-white text-brand-900 shadow-[0_1px_3px_rgba(30,16,53,0.15)]'
          : 'text-ink-muted hover:text-brand-900',
      ]"
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
