<script setup lang="ts">
import { computed, useTemplateRef, type DeepReadonly } from 'vue'
import TicketCard from './TicketCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useDropList } from '@/composables/useTicketDrag'
import type { BoardColumn } from '@/stores/board'
import type { Ticket, TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/** One status of the board: its count, its cards, and the place to drop a card to give it this status. */
const { status, column, cards, isSaving, settlingId = null } = defineProps<{
  status: TicketStatus
  column: DeepReadonly<BoardColumn>
  cards: readonly Ticket[]
  isSaving: (id: number) => boolean
  settlingId?: number | null
}>()

const emit = defineEmits<{
  move: [ticket: Ticket, status: TicketStatus]
  step: [ticket: Ticket, direction: 1 | -1]
  delete: [ticket: Ticket]
  loadMore: []
  retry: []
}>()

const list = useTemplateRef<HTMLElement>('list')
const { isOver, dropIndex } = useDropList(list, () => ({ kind: 'status', status }))

const BARS: Record<TicketStatus, string> = { Open: 'bg-open-bar', InProgress: 'bg-progress-bar', Resolved: 'bg-resolved-bar', Closed: 'bg-closed-bar' }
const EMPTY: Record<TicketStatus, string> = {
  Open: 'Nothing open',
  InProgress: 'Nothing in progress',
  Resolved: 'Nothing resolved',
  Closed: 'Nothing closed',
}

const headingId = computed(() => `column-${status}`)
// Tickets waiting out their Undo window are hidden, so they are left out of the count too.
const count = computed(() => Math.max(0, column.total - (column.ids.length - cards.length)))
const remaining = computed(() => column.total - column.ids.length)
const loading = computed(() => column.status === 'loading' || column.status === 'idle')
</script>

<template>
  <section :aria-labelledby="headingId" class="flex min-w-0 flex-col gap-2">
    <header class="flex items-baseline gap-2 px-1">
      <span :class="['size-2.5 self-center rounded-[2px]', BARS[status]]" aria-hidden="true" />
      <h2 :id="headingId" class="text-lg font-bold text-ink">{{ STATUS_LABELS[status] }}</h2>
      <span v-if="column.status === 'ready'" class="font-display text-lg text-ink-muted tabular-nums">
        {{ count }}<span class="sr-only"> {{ count === 1 ? 'ticket' : 'tickets' }}</span>
      </span>
    </header>

    <div
      ref="list"
      :class="[
        'flex min-h-32 flex-1 flex-col rounded-[10px] p-2 outline-2 -outline-offset-2',
        isOver ? 'bg-brand-100 outline-brand-400' : 'bg-lane outline-transparent',
      ]"
    >
      <div v-if="loading" aria-busy="true" :aria-label="`Loading ${STATUS_LABELS[status].toLowerCase()} tickets`" class="flex flex-col gap-2">
        <div v-for="i in 3" :key="i" class="h-24 animate-skeleton rounded-(--radius-ticket) bg-track" aria-hidden="true" />
      </div>

      <div v-else-if="column.status === 'error'" role="alert" class="flex flex-col items-start gap-2 px-2 py-3 text-sm text-overdue-fg">
        Couldn't load these tickets.
        <BaseButton size="sm" variant="danger-outline" icon="refresh" @click="emit('retry')">Try again</BaseButton>
      </div>

      <template v-else>
        <ul class="flex flex-col gap-2">
          <template v-for="(ticket, index) in cards" :key="ticket.id">
            <li v-if="dropIndex === index" class="h-0.5 rounded-full bg-brand-600" aria-hidden="true" />
            <TicketCard
              :ticket="ticket"
              :saving="isSaving(ticket.id)"
              :settling="settlingId === ticket.id"
              @move="emit('move', ticket, $event)"
              @step="emit('step', ticket, $event)"
              @delete="emit('delete', ticket)"
            />
          </template>
          <li v-if="dropIndex >= cards.length" class="h-0.5 rounded-full bg-brand-600" aria-hidden="true" />
        </ul>
        <p v-if="cards.length === 0 && !isOver" class="px-2 py-6 text-center text-sm text-ink-muted">{{ EMPTY[status] }}</p>
        <div v-if="remaining > 0" class="mt-2 flex items-center justify-between gap-2 px-1 text-sm text-ink-muted">
          <span>{{ column.ids.length }} of {{ column.total }}</span>
          <BaseButton size="sm" variant="ghost" :loading="column.loadingMore" @click="emit('loadMore')">Show more</BaseButton>
        </div>
      </template>
    </div>
  </section>
</template>
