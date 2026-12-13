<script setup lang="ts">
import { computed } from 'vue'
import ProjectCorner from './ProjectCorner.vue'
import type { TicketPriority } from '@/types/ticket'
import { PRIORITY_LABELS } from '@/utils/labels'

/**
 * The ticket as an object. `card` and `hero` draw the whole ticket: a stub with the key, a perforation,
 * a notch top and bottom, and the body in the default slot. `row` draws the stub on its own, for dense
 * lists. The leading edge is the priority colour; the priority is also given as text for screen readers.
 * Every size wears its project's corner; the chip of a row wears a small one, without the key's text.
 */
const {
  ticketKey,
  priority,
  size = 'card',
} = defineProps<{
  /** Display key, e.g. BILL-12. */
  ticketKey: string
  priority: TicketPriority
  size?: 'card' | 'row' | 'hero'
}>()

defineSlots<{ default?(): unknown }>()

const parts = computed(() => {
  const dash = ticketKey.lastIndexOf('-')
  return dash > 0 ? { project: ticketKey.slice(0, dash), number: ticketKey.slice(dash + 1) } : { project: '', number: ticketKey }
})
</script>

<template>
  <span v-if="size === 'row'" class="ticket-chip" :data-priority="priority">
    <ProjectCorner v-if="parts.project" :project-key="parts.project" compact />
    <span class="ticket-stub-project">{{ parts.project }}</span>
    <span class="ticket-stub-number">{{ parts.number }}</span>
    <span class="sr-only">, {{ PRIORITY_LABELS[priority] }} priority</span>
  </span>
  <div v-else :class="['ticket', size === 'hero' && 'ticket-hero']" :data-priority="priority">
    <div class="ticket-paper">
      <ProjectCorner v-if="parts.project" :project-key="parts.project" />
      <div class="ticket-stub">
        <span class="ticket-stub-project">{{ parts.project }}</span>
        <span class="ticket-stub-number">{{ parts.number }}</span>
        <span class="sr-only">{{ PRIORITY_LABELS[priority] }} priority</span>
      </div>
      <div class="ticket-body">
        <slot />
      </div>
    </div>
  </div>
</template>
