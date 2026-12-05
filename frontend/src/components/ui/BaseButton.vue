<script setup lang="ts">
import { computed } from 'vue'
import AppIcon, { type IconName } from './AppIcon.vue'

const {
  variant = 'secondary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  icon,
} = defineProps<{
  variant?: 'primary' | 'secondary' | 'danger' | 'danger-outline' | 'ghost'
  size?: 'sm' | 'md'
  type?: 'button' | 'submit'
  loading?: boolean
  disabled?: boolean
  icon?: IconName
}>()

const VARIANTS = {
  primary: 'border-brand-700 bg-brand-700 text-white hover:border-brand-800 hover:bg-brand-800 disabled:border-[#b9aedb] disabled:bg-[#b9aedb]',
  secondary: 'border-brand-300 bg-transparent text-brand-900 hover:bg-brand-100 disabled:border-line disabled:text-ink-faint',
  danger: 'border-high-fg bg-high-fg text-white hover:bg-[#991b1b] disabled:opacity-60',
  'danger-outline': 'border-[#f1a9a9] bg-transparent text-high-fg hover:bg-overdue-bg disabled:opacity-60',
  ghost: 'border-transparent bg-transparent text-ink-muted hover:bg-lane hover:text-brand-900 disabled:text-ink-faint',
} as const

const SIZES = { sm: 'h-8 px-2.5 text-sm', md: 'h-[38px] px-3.5 text-base' } as const

const classes = computed(() => [
  'inline-flex items-center justify-center gap-1.5 rounded-(--radius-control) border-[1.5px] font-semibold whitespace-nowrap disabled:cursor-not-allowed',
  VARIANTS[variant],
  SIZES[size],
])
</script>

<template>
  <button :type="type" :class="classes" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <AppIcon v-if="loading" name="spinner" :size="16" class="animate-spin" />
    <AppIcon v-else-if="icon" :name="icon" :size="16" />
    <slot />
  </button>
</template>
