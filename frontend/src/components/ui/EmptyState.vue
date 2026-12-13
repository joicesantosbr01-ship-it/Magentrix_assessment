<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

/** What to show when there is nothing to show: says why, and offers the next step. Flat, like every page section. */
const {
  title,
  message,
  icon = 'inbox',
  tone = 'brand',
  headingLevel = 'p',
} = defineProps<{
  title: string
  message?: string
  icon?: IconName
  tone?: 'brand' | 'danger'
  /** 'h1' when the empty state is the whole page (not found), so the page still has a heading. */
  headingLevel?: 'h1' | 'h2' | 'p'
}>()

defineSlots<{ default?(): unknown }>()
</script>

<template>
  <div class="flex flex-col items-center gap-2 px-5 py-12 text-center">
    <AppIcon :name="icon" :size="28" :class="tone === 'danger' ? 'text-high-fg' : 'text-brand-600'" />
    <component :is="headingLevel" class="font-display text-lg font-bold text-ink">{{ title }}</component>
    <p v-if="message" class="max-w-sm text-ink-muted">{{ message }}</p>
    <div v-if="$slots.default" class="mt-2 flex flex-wrap justify-center gap-2">
      <slot />
    </div>
  </div>
</template>
