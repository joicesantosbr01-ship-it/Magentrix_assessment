<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch, type DeepReadonly } from 'vue'
import TicketCard from './TicketCard.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useDropList } from '@/composables/useTicketDrag'
import type { BoardColumn } from '@/stores/board'
import type { Ticket, TicketStatus } from '@/types/ticket'
import { isHighlighted as belongsToHighlight } from '@/utils/highlight'
import { STATUS_LABELS } from '@/utils/labels'

/** One status of the board: its count, its cards, and the place to drop a card to give it this status. */
const {
  status,
  column,
  cards,
  isSaving,
  settlingId = null,
  collapsible = false,
  collapsed = false,
  highlight = null,
} = defineProps<{
  status: TicketStatus
  column: DeepReadonly<BoardColumn>
  cards: readonly Ticket[]
  isSaving: (id: number) => boolean
  settlingId?: number | null
  collapsible?: boolean
  /** Narrowed to its name and count; it still takes a dropped card. */
  collapsed?: boolean
  /** Email of the customer whose cards are picked out; the other cards are left as they are. */
  highlight?: string | null
}>()

const emit = defineEmits<{
  move: [ticket: Ticket, status: TicketStatus]
  step: [ticket: Ticket, direction: 1 | -1]
  delete: [ticket: Ticket]
  loadMore: []
  retry: []
  toggle: []
}>()

const list = useTemplateRef<HTMLElement>('list')
const { isOver, dropIndex } = useDropList(list, () => status)

const BARS: Record<TicketStatus, string> = {
  Open: 'bg-open-bar',
  InProgress: 'bg-progress-bar',
  Resolved: 'bg-resolved-bar',
  Closed: 'bg-closed-bar',
}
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
const isHighlighted = (ticket: Ticket) => belongsToHighlight(ticket.customerEmail, highlight)
const highlightedCount = computed(() => cards.filter(isHighlighted).length)
const loading = computed(() => column.status === 'loading' || column.status === 'idle')

// Collapsing swaps the button that was pressed for the other one; focus follows it.
const toggle = useTemplateRef<HTMLButtonElement>('toggle')
watch(
  () => collapsed,
  async () => {
    await nextTick()
    toggle.value?.focus()
  },
)
const toggleClasses =
  'flex size-7 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-brand-100 hover:text-brand-900'
</script>

<template>
  <section v-if="collapsed" :aria-labelledby="headingId" class="flex flex-col">
    <div
      ref="list"
      :class="[
        'flex min-h-32 flex-1 flex-col items-center gap-3 rounded-[10px] px-1.5 py-2 outline-2 -outline-offset-2',
        isOver ? 'bg-brand-100 outline-brand-400' : 'bg-lane outline-transparent',
      ]"
    >
      <button
        ref="toggle"
        type="button"
        data-expand
        aria-expanded="false"
        :aria-label="`Expand the ${STATUS_LABELS[status]} column`"
        :title="`Expand the ${STATUS_LABELS[status]} column`"
        :class="toggleClasses"
        @click="emit('toggle')"
      >
        <AppIcon name="chevronLeft" :size="16" />
      </button>
      <span :class="['size-2.5 rounded-[2px]', BARS[status]]" aria-hidden="true" />
      <h2 :id="headingId" class="text-lg font-bold text-ink [writing-mode:vertical-rl]">{{ STATUS_LABELS[status] }}</h2>
      <span v-if="column.status === 'ready'" class="font-display text-lg text-ink-muted tabular-nums">
        {{ count }}<span class="sr-only"> {{ count === 1 ? 'ticket' : 'tickets' }}</span>
      </span>
    </div>
  </section>

  <section v-else :aria-labelledby="headingId" class="flex min-w-0 flex-col gap-2">
    <header class="flex items-baseline gap-2 px-1">
      <span :class="['size-2.5 self-center rounded-[2px]', BARS[status]]" aria-hidden="true" />
      <h2 :id="headingId" class="text-lg font-bold text-ink">{{ STATUS_LABELS[status] }}</h2>
      <span v-if="column.status === 'ready'" class="font-display text-lg text-ink-muted tabular-nums">
        {{ count }}<span class="sr-only"> {{ count === 1 ? 'ticket' : 'tickets' }}</span>
      </span>
      <span
        v-if="highlight && highlightedCount > 0 && column.status === 'ready'"
        class="self-center rounded-full bg-brand-100 px-2 py-0.5 text-sm font-semibold text-brand-900"
      >
        {{ highlightedCount }} highlighted
      </span>
      <button
        v-if="collapsible"
        ref="toggle"
        type="button"
        aria-expanded="true"
        :aria-label="`Collapse the ${STATUS_LABELS[status]} column`"
        :title="`Collapse the ${STATUS_LABELS[status]} column`"
        :class="[toggleClasses, 'ml-auto self-center']"
        @click="emit('toggle')"
      >
        <AppIcon name="chevronRight" :size="16" />
      </button>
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
              :highlighted="isHighlighted(ticket)"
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
