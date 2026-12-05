<script setup lang="ts">
import type { ResponseState } from '@/types/ticket'
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import { RESPONSE_STATE_LABELS } from '@/utils/labels'

/** First-response target: "Overdue 3h", "Due in 30m", "Met". */
const { state, label } = defineProps<{ state: ResponseState; label: string }>()

const STYLES: Record<ResponseState, { classes: string; icon: IconName }> = {
  Overdue: { classes: 'bg-overdue-bg text-overdue-fg', icon: 'alert' },
  DueSoon: { classes: 'bg-soon-bg text-soon-fg', icon: 'clock' },
  OnTrack: { classes: 'bg-ontrack-bg text-ontrack-fg', icon: 'clock' },
  Met: { classes: 'bg-met-bg text-met-fg', icon: 'check' },
  Missed: { classes: 'bg-missed-bg text-missed-fg', icon: 'alertCircle' },
}
</script>

<template>
  <span
    :class="['inline-flex items-center gap-1 rounded-[5px] px-1.5 py-1 text-xs leading-none font-semibold whitespace-nowrap', STYLES[state].classes]"
    :title="`First response: ${RESPONSE_STATE_LABELS[state]}`"
  >
    <AppIcon :name="STYLES[state].icon" :size="13" />
    <span class="sr-only">First response:</span>
    {{ label }}
  </span>
</template>
