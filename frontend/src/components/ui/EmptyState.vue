<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

const { title, message, icon = 'inbox', tone = 'brand' } = defineProps<{
  title: string
  message?: string
  icon?: IconName
  tone?: 'brand' | 'danger'
}>()

defineSlots<{ default?(): unknown }>()
</script>

<template>
  <div class="flex flex-col items-center gap-2.5 px-5 py-12 text-center">
    <span
      :class="[
        'flex size-[52px] items-center justify-center rounded-[14px]',
        tone === 'danger' ? 'bg-overdue-bg text-high-fg' : 'bg-brand-50 text-brand-700',
      ]"
    >
      <AppIcon :name="icon" :size="24" />
    </span>
    <p class="font-display text-base font-bold text-ink">{{ title }}</p>
    <p v-if="message" class="max-w-sm text-ink-muted">{{ message }}</p>
    <div v-if="$slots.default" class="mt-1.5 flex gap-2">
      <slot />
    </div>
  </div>
</template>
