<script setup lang="ts">
import { computed, useId, useTemplateRef, type DeepReadonly } from 'vue'
import BacklogRow from './BacklogRow.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useDropList } from '@/composables/useTicketDrag'
import { useNow } from '@/composables/useNow'
import { BACKLOG, type ListKey, type TicketList } from '@/stores/sprints'
import type { Sprint } from '@/types/project'
import type { Ticket } from '@/types/ticket'
import { formatSprintDates, sprintTiming } from '@/utils/sprint'

/**
 * A sprint, or the backlog, as a list of tickets with a heading, its facts and its actions.
 * The list is a drop target unless the sprint is completed.
 */
const { sprint = null, listKey, list, tickets, targets, isSaving, emptyText } = defineProps<{
  /** Left out for the backlog. */
  sprint?: DeepReadonly<Sprint> | null
  listKey: ListKey
  list: DeepReadonly<TicketList>
  tickets: readonly Ticket[]
  /** Every list a ticket can be moved to (this one is left out of each row's menu). */
  targets: readonly { value: ListKey; label: string }[]
  isSaving: (id: number) => boolean
  emptyText: string
}>()

const emit = defineEmits<{ move: [ticket: Ticket, to: ListKey]; loadMore: []; retry: [] }>()
defineSlots<{ actions?(): unknown; note?(): unknown }>()

const headingId = useId()
const dropZone = useTemplateRef<HTMLElement>('dropZone')
const droppable = computed(() => sprint?.state !== 'Completed')
// A completed sprint's element is never registered as a drop target.
const dropElement = computed(() => (droppable.value ? dropZone.value : null))
const { isOver, dropIndex } = useDropList(dropElement, () => ({ kind: 'sprint', list: listKey }))

const now = useNow()
const timing = computed(() => (sprint?.state === 'Active' ? sprintTiming(sprint, now.value) : null))
const total = computed(() => (list.status === 'ready' ? Math.max(0, list.total - (list.ids.length - tickets.length)) : (sprint?.total ?? list.total)))
const remaining = computed(() => list.total - list.ids.length)
const moveOptions = computed(() => targets.filter((t) => t.value !== listKey))

const STATE_TAGS = {
  Active: 'bg-brand-700 text-white',
  Planned: 'bg-track text-ink-soft',
  Completed: 'bg-resolved-bg text-resolved-fg',
} as const
</script>

<template>
  <section :aria-labelledby="headingId" class="flex flex-col gap-2">
    <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 :id="headingId" class="text-xl font-bold text-ink">{{ sprint?.name ?? 'Backlog' }}</h2>
          <span v-if="sprint" :class="['self-center rounded-[5px] px-1.5 py-1 text-xs leading-none font-semibold', STATE_TAGS[sprint.state]]">
            {{ sprint.state }}
          </span>
          <span class="text-ink-muted tabular-nums">
            {{ total }} {{ total === 1 ? 'ticket' : 'tickets' }}<template v-if="sprint && sprint.state !== 'Planned'">, {{ sprint.done }} done</template><template v-if="sprint && sprint.totalPoints > 0"> · {{ sprint.totalPoints }} {{ sprint.totalPoints === 1 ? 'point' : 'points' }}</template>
          </span>
          <span v-if="sprint && (sprint.startDate || sprint.endDate)" class="text-ink-muted">{{ formatSprintDates(sprint) }}</span>
          <span v-if="timing" :class="['font-semibold', timing.overdue ? 'text-high-fg' : 'text-ink']">{{ timing.label }}</span>
        </div>
        <p v-if="sprint?.goal" class="max-w-[80ch] text-ink-soft">{{ sprint.goal }}</p>
        <p v-if="listKey === BACKLOG" class="text-sm text-ink-muted">Tickets that are not in a sprint.</p>
      </div>
      <div v-if="$slots.actions || $slots.note" class="flex flex-col items-end gap-1">
        <div class="flex flex-wrap justify-end gap-2">
          <slot name="actions" />
        </div>
        <slot name="note" />
      </div>
    </header>

    <div
      ref="dropZone"
      :class="['min-h-14 rounded-[10px] px-2 outline-2 -outline-offset-2', isOver ? 'bg-brand-100 outline-brand-400' : 'bg-lane outline-transparent']"
    >
      <div v-if="list.status === 'loading' || list.status === 'idle'" aria-busy="true" :aria-label="`Loading ${sprint?.name ?? 'backlog'}`" class="flex flex-col gap-2 py-3">
        <div v-for="i in Math.min(3, Math.max(1, sprint?.total ?? 3))" :key="i" class="h-8 animate-skeleton rounded bg-track" aria-hidden="true" />
      </div>
      <div v-else-if="list.status === 'error'" role="alert" class="flex flex-wrap items-center justify-between gap-2 px-2 py-3 text-sm text-overdue-fg">
        Couldn't load these tickets.
        <BaseButton size="sm" variant="danger-outline" icon="refresh" @click="emit('retry')">Try again</BaseButton>
      </div>
      <template v-else>
        <ul>
          <template v-for="(ticket, index) in tickets" :key="ticket.id">
            <li v-if="dropIndex === index" class="h-0.5 rounded-full bg-brand-600" aria-hidden="true" />
            <BacklogRow
              :ticket="ticket"
              :move-options="moveOptions"
              :saving="isSaving(ticket.id)"
              :movable="droppable"
              @move="emit('move', ticket, $event)"
            />
          </template>
          <li v-if="dropIndex >= tickets.length" class="h-0.5 rounded-full bg-brand-600" aria-hidden="true" />
        </ul>
        <p v-if="tickets.length === 0 && !isOver" class="px-2 py-4 text-center text-sm text-ink-muted">{{ emptyText }}</p>
        <div v-if="remaining > 0" class="flex items-center justify-between gap-2 border-t border-line px-1 py-2 text-sm text-ink-muted">
          <span>{{ list.ids.length }} of {{ list.total }}</span>
          <BaseButton size="sm" variant="ghost" @click="emit('loadMore')">Show more</BaseButton>
        </div>
      </template>
    </div>
  </section>
</template>
