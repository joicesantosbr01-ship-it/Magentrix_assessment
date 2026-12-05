<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import type { TicketType } from '@/types/ticket'
import { TYPE_LABELS } from '@/utils/labels'

/** What kind of ticket this is: an icon with its name. Each type has its own shape, so colour is not needed to tell them apart. */
const { type } = defineProps<{ type: TicketType }>()

const ICONS = { Question: 'help', Bug: 'bug', Request: 'bulb', Incident: 'zap' } as const
</script>

<template>
  <span class="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink-soft">
    <AppIcon :name="ICONS[type]" :size="14" :stroke-width="2.2" />
    {{ TYPE_LABELS[type] }}
  </span>
</template>
