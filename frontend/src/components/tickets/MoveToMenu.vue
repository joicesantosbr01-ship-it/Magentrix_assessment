<script setup lang="ts" generic="T extends string | number">
import { useTemplateRef } from 'vue'

/**
 * Moves a ticket without dragging: a native select, so it works by keyboard, by touch and with screen
 * readers, and is never clipped by a scrolling column. It always shows "Move to…" and reports the choice.
 */
const { options, label, disabled = false } = defineProps<{
  options: readonly { value: T; label: string }[]
  /** Accessible name, e.g. "Move BILL-12 to". */
  label: string
  disabled?: boolean
}>()

const emit = defineEmits<{ move: [value: T] }>()
const select = useTemplateRef<HTMLSelectElement>('select')

function onChange() {
  const el = select.value
  if (!el || el.selectedIndex <= 0) return
  const chosen = options[el.selectedIndex - 1]
  el.selectedIndex = 0
  if (chosen) emit('move', chosen.value)
}
</script>

<template>
  <span class="relative inline-flex">
    <select
      ref="select"
      :aria-label="label"
      :disabled="disabled || options.length === 0"
      class="h-7 max-w-[8.5rem] cursor-pointer appearance-none rounded-(--radius-control) border-[1.5px] border-line bg-transparent py-0 pr-6 pl-2 text-xs font-semibold text-ink-soft hover:border-brand-300 hover:text-brand-900 disabled:cursor-progress disabled:opacity-60"
      @change="onChange"
    >
      <option value="">Move to…</option>
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
    <svg class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-ink-muted" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  </span>
</template>
