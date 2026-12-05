<script setup lang="ts">
/**
 * Label + control + message layout shared by inputs, selects and textareas.
 * The slot receives the ids the control must use so the label, hint and error are announced together.
 */
const { id, label, error, hint, hideLabel = false } = defineProps<{
  id: string
  label: string
  error?: string
  hint?: string
  /** Keep the label for screen readers only (compact filter bars). */
  hideLabel?: boolean
}>()

defineSlots<{
  default(props: { describedBy: string | undefined; invalid: boolean }): unknown
}>()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" :class="hideLabel ? 'sr-only' : 'text-[13px] font-semibold text-ink-soft'">{{ label }}</label>
    <slot
      :described-by="error ? `${id}-error` : hint ? `${id}-hint` : undefined"
      :invalid="!!error"
    />
    <p v-if="error" :id="`${id}-error`" class="text-[13px] text-high-fg">{{ error }}</p>
    <p v-else-if="hint" :id="`${id}-hint`" class="text-xs text-ink-muted">{{ hint }}</p>
  </div>
</template>
