<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import { initials } from '@/utils/format'

const { name, compact = false } = defineProps<{
  name: string | null
  /** Avatar only; the name stays available as a tooltip and to screen readers. */
  compact?: boolean
}>()
</script>

<template>
  <span
    :class="['inline-flex items-center gap-2 whitespace-nowrap', name ? 'text-ink-soft' : 'text-ink-faint']"
    :title="compact ? (name ?? 'Unassigned') : undefined"
  >
    <span
      v-if="name"
      class="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-200 text-[10px] font-bold text-brand-900"
      aria-hidden="true"
    >
      {{ initials(name) }}
    </span>
    <span
      v-else
      class="flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-ink-faint/60"
      aria-hidden="true"
    >
      <AppIcon name="userX" :size="12" />
    </span>
    <span :class="compact && 'sr-only'">{{ name ?? 'Unassigned' }}</span>
  </span>
</template>
