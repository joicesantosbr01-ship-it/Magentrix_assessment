<script setup lang="ts">
import TicketRow from './TicketRow.vue'
import { useNow } from '@/composables/useNow'
import type { Ticket } from '@/types/ticket'

const {
  tickets,
  busy = false,
  caption,
} = defineProps<{
  tickets: readonly Ticket[]
  /** A newer page is loading: rows stay visible but dimmed. */
  busy?: boolean
  caption: string
}>()

const emit = defineEmits<{ delete: [ticket: Ticket] }>()

defineSlots<{ status?(props: { ticket: Ticket }): unknown }>()

const now = useNow()
const headClasses = 'px-3 py-2 text-left text-sm font-semibold text-ink-muted whitespace-nowrap'
</script>

<template>
  <!--
    Below sm each row is a stacked card (TicketRow), so a phone needs no sideways scrolling. From sm the
    wide table scrolls sideways when it must; the region is focusable so keyboard users can scroll it.
  -->
  <div class="relative overflow-x-auto" tabindex="0" role="region" :aria-label="caption">
    <table :class="['w-full border-collapse max-sm:block sm:min-w-[980px]', busy && 'opacity-60']" :aria-busy="busy">
      <caption class="sr-only">
        {{
          caption
        }}
      </caption>
      <thead class="max-sm:sr-only">
        <tr>
          <th scope="col" :class="[headClasses, 'pl-1']">Key</th>
          <th scope="col" :class="[headClasses, 'pl-0']">Ticket</th>
          <th scope="col" :class="headClasses">Status</th>
          <th scope="col" :class="headClasses">Priority</th>
          <th scope="col" :class="headClasses">Assignee</th>
          <th scope="col" :class="headClasses">First response</th>
          <th scope="col" :class="headClasses">Created</th>
          <th scope="col" :class="headClasses">Updated</th>
          <th scope="col" :class="[headClasses, 'pr-1 text-right']"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody class="max-sm:block">
        <TicketRow v-for="ticket in tickets" :key="ticket.id" :ticket="ticket" :now="now" @delete="emit('delete', $event)">
          <template v-if="$slots.status" #status="slotProps">
            <slot name="status" v-bind="slotProps" />
          </template>
        </TicketRow>
      </tbody>
    </table>
  </div>
</template>
