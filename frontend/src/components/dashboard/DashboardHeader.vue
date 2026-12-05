<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { CURRENT_USER } from '@/config'
import { useNow } from '@/composables/useNow'
import type { DashboardSummary } from '@/types/ticket'

const { summary, refreshing = false } = defineProps<{
  summary: DashboardSummary | null
  refreshing?: boolean
}>()

const emit = defineEmits<{ refresh: [] }>()
defineSlots<{ actions?(): unknown }>()

const now = useNow()
const greeting = computed(() => {
  const hour = now.value.getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
})
const today = computed(() =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(now.value),
)

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** One sentence answering "what needs me now?". */
const headline = computed(() => {
  if (!summary) return ''
  const parts: string[] = []
  if (summary.overdue) parts.push(`${plural(summary.overdue, 'ticket is', 'tickets are')} past the response target`)
  if (summary.unreviewed) parts.push(`${plural(summary.unreviewed, 'ticket hasn’t', 'tickets haven’t')} been reviewed`)
  if (parts.length === 0) return 'Nothing needs your attention right now.'
  return `${parts.join(' and ')}.`.replace(/^./, (c) => c.toUpperCase())
})
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="flex flex-col gap-1">
      <p class="text-[13px] font-semibold text-brand-700">{{ today }}</p>
      <h1 class="font-display text-[26px] leading-tight font-bold text-ink">{{ greeting }}, {{ CURRENT_USER.firstName }}</h1>
      <p class="min-h-5 text-ink-muted" aria-live="polite">{{ headline }}</p>
    </div>
    <div class="flex gap-2">
      <BaseButton icon="refresh" :loading="refreshing" @click="emit('refresh')">Refresh</BaseButton>
      <slot name="actions" />
    </div>
  </header>
</template>
