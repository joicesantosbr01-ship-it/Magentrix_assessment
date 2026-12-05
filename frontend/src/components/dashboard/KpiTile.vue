<script setup lang="ts">
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'

/** A needs-attention count that doubles as a toggle for its saved view. */
const { label, note, count, icon, tone, selected = false } = defineProps<{
  label: string
  note: string
  count: number | null
  icon: IconName
  tone: 'brand' | 'danger' | 'warning' | 'neutral'
  selected?: boolean
}>()

const emit = defineEmits<{ toggle: [] }>()

const TONES = {
  brand: 'bg-brand-100 text-brand-700',
  danger: 'bg-overdue-bg text-high-fg',
  warning: 'bg-soon-bg text-soon-fg',
  neutral: 'bg-track text-ink-soft',
} as const
</script>

<template>
  <button
    type="button"
    :aria-pressed="selected"
    :class="[
      'group flex flex-col gap-3 rounded-2xl border bg-white p-5 text-left transition-[border-color,box-shadow]',
      selected
        ? 'border-brand-600 shadow-[0_0_0_3px_var(--color-brand-100)]'
        : 'border-line hover:border-brand-300 hover:shadow-[0_4px_14px_rgba(30,16,53,0.06)]',
    ]"
    @click="emit('toggle')"
  >
    <span class="flex items-center justify-between gap-3">
      <span class="text-[13px] font-semibold text-ink-soft">{{ label }}</span>
      <span :class="['flex size-8 items-center justify-center rounded-lg', TONES[tone]]">
        <AppIcon :name="icon" :size="16" />
      </span>
    </span>
    <span class="font-display text-[32px] leading-none font-bold text-ink tabular-nums">
      <template v-if="count !== null">{{ count }}</template>
      <span v-else class="inline-block h-8 w-12 animate-skeleton rounded-md bg-line align-middle" aria-label="Loading" />
    </span>
    <span class="flex items-center justify-between gap-2 text-xs text-ink-muted">
      {{ note }}
      <span v-if="selected" class="font-semibold text-brand-700" aria-hidden="true">Showing</span>
      <span v-else aria-hidden="true" class="font-semibold text-brand-700 opacity-0 transition-opacity group-hover:opacity-100">View</span>
    </span>
  </button>
</template>
