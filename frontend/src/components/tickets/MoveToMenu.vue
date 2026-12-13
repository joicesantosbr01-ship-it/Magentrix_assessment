<script setup lang="ts" generic="T extends string | number">
import { useTemplateRef } from 'vue'
import { useSelectCommit } from '@/components/ui/selectCommit'

/**
 * Moves a ticket without dragging: a native select, so it works by keyboard, by touch and with screen
 * readers, and is never clipped by a scrolling column. It always shows "Move to…" and reports the choice.
 * With the keyboard, arrows only pick a list and Enter moves the ticket; leaving the control cancels.
 */
const {
  options,
  label,
  disabled = false,
} = defineProps<{
  options: readonly { value: T; label: string }[]
  /** Accessible name, e.g. "Move BILL-12 to". */
  label: string
  /** A move is saving. The control stays focusable so keyboard users keep their place, but ignores choices. */
  disabled?: boolean
}>()

const emit = defineEmits<{ move: [value: T] }>()
const select = useTemplateRef<HTMLSelectElement>('select')

/** The chosen option's position; 0 is "Move to…". */
const { held, onKeydown, onChange, cancel } = useSelectCommit<number>((index) => {
  const chosen = options[index - 1]
  if (chosen && !disabled) emit('move', chosen.value)
})

function onSelect() {
  const el = select.value
  if (!el) return
  onChange(el.selectedIndex)
  // Back to "Move to…" unless a keyboard user is still choosing.
  el.selectedIndex = held.value?.value ?? 0
}

function onKey(event: KeyboardEvent) {
  const wasHeld = held.value !== null
  onKeydown(event)
  if (wasHeld && held.value === null && select.value) select.value.selectedIndex = 0
}

function onLeave() {
  cancel()
  if (select.value) select.value.selectedIndex = 0
}
</script>

<template>
  <span class="relative inline-flex">
    <select
      ref="select"
      :aria-label="label"
      :disabled="options.length === 0"
      :aria-disabled="disabled || undefined"
      class="h-7 max-w-[8.5rem] cursor-pointer appearance-none rounded-(--radius-control) border-[1.5px] border-control-border bg-transparent py-0 pr-6 pl-2 text-xs font-semibold text-ink-soft hover:border-brand-600 hover:text-brand-900 disabled:opacity-60 aria-disabled:cursor-progress aria-disabled:opacity-60"
      @change="onSelect"
      @keydown="onKey"
      @blur="onLeave"
    >
      <option value="">Move to…</option>
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
    <svg
      class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-ink-muted"
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  </span>
</template>
