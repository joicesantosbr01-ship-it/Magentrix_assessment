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
  primary: 'border-transparent bg-brand-700 text-white hover:bg-brand-800 disabled:bg-[#b9aedb]',
  secondary: 'border-brand-200 bg-white text-brand-900 hover:bg-brand-50 disabled:text-ink-faint',
  danger: 'border-transparent bg-high-fg text-white hover:bg-[#991b1b] disabled:opacity-60',
  'danger-outline': 'border-[#fecaca] bg-white text-high-fg hover:bg-overdue-bg disabled:opacity-60',
  ghost: 'border-transparent bg-transparent text-ink-muted hover:bg-brand-50 hover:text-brand-900',
} as const

const SIZES = { sm: 'h-9 px-3 text-[13px]', md: 'h-[42px] px-4 text-sm' } as const

const classes = computed(() => [
  'inline-flex items-center justify-center gap-2 rounded-[10px] border font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed',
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
