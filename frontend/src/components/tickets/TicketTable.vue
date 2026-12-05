<script setup lang="ts">
import TicketRow from './TicketRow.vue'
import { useNow } from '@/composables/useNow'
import type { Ticket } from '@/types/ticket'

const { tickets, busy = false, caption } = defineProps<{
  tickets: readonly Ticket[]
  /** A newer page is loading: rows stay visible but dimmed. */
  busy?: boolean
  caption: string
}>()

const emit = defineEmits<{ delete: [ticket: Ticket] }>()

defineSlots<{ status?(props: { ticket: Ticket }): unknown }>()

const now = useNow()
const headClasses = 'px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-ink-faint uppercase whitespace-nowrap'
</script>

<template>
  <!-- Wide table scrolls sideways on small screens; the region is focusable so keyboard users can scroll it. -->
  <div class="relative overflow-x-auto" tabindex="0" role="region" :aria-label="caption">
    <table :class="['w-full min-w-[960px] border-collapse text-sm transition-opacity', busy && 'opacity-60']" :aria-busy="busy">
      <caption class="sr-only">{{ caption }}</caption>
      <thead class="bg-surface-muted">
        <tr>
          <th scope="col" :class="[headClasses, 'pl-5']">Ticket</th>
          <th scope="col" :class="headClasses">Status</th>
          <th scope="col" :class="headClasses">Priority</th>
          <th scope="col" :class="headClasses">Assignee</th>
          <th scope="col" :class="headClasses">First response</th>
          <th scope="col" :class="headClasses">Created</th>
          <th scope="col" :class="headClasses">Updated</th>
          <th scope="col" :class="[headClasses, 'pr-4 text-right']"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <TicketRow v-for="ticket in tickets" :key="ticket.id" :ticket="ticket" :now="now" @delete="emit('delete', $event)">
          <template v-if="$slots.status" #status="slotProps">
            <slot name="status" v-bind="slotProps" />
          </template>
        </TicketRow>
      </tbody>
    </table>
  </div>
</template>
