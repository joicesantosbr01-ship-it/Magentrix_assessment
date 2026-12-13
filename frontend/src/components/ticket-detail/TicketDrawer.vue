<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import TicketDetail from '@/components/ticket-detail/TicketDetail.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDrawer from '@/components/ui/BaseDrawer.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import type { QueuePosition } from '@/composables/useTicketQueue'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket } from '@/types/ticket'

/**
 * A ticket in the side panel, over the page the manager is on, so the board stays where it was. With
 * unsaved edits it asks before closing. (An unsent comment is kept with its ticket, so it needs no question.)
 */
const { ticketId, queue = null } = defineProps<{
  /** The ticket to show; null closes the panel. */
  ticketId: number | null
  /** Where the ticket stands among those listed behind the panel; null offers no Previous and Next. */
  queue?: QueuePosition | null
}>()

const emit = defineEmits<{ close: []; show: [ticketId: number] }>()

const tickets = useTicketsStore()
const drawer = useTemplateRef<InstanceType<typeof BaseDrawer>>('drawer')
const detail = useTemplateRef<InstanceType<typeof TicketDetail>>('detail')
const open = computed(() => ticketId !== null)

// The panel keeps showing its ticket while it slides out.
const shownId = shallowRef(ticketId)
watch(
  () => ticketId,
  (id) => {
    if (id === null) return
    shownId.value = id
    // Another ticket starts at its top, not where the last one was scrolled to.
    drawer.value?.scrollToTop()
  },
)

/** The buttons stay focusable at either end of the queue, so focus is not dropped there. */
function step(id: number | null) {
  if (id !== null) emit('show', id)
}

const stepClasses =
  'flex size-8 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-lane hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-40'

const ticket = computed(() => (shownId.value === null ? null : (tickets.byId[shownId.value] ?? null)))
const label = computed(() => ticket.value?.key ?? `Ticket ${shownId.value ?? ''}`)

const confirmingDiscard = shallowRef(false)
// The panel can close while its own question is open (Back, answered by the ticket's own question):
// the question goes with it rather than staying over nothing.
watch(open, (isOpen) => {
  if (!isOpen) confirmingDiscard.value = false
})

/** Escape, the dimmed page and the close button: closes, unless that would drop unsaved edits. */
function requestClose() {
  if (detail.value?.hasUnsavedChanges()) confirmingDiscard.value = true
  else emit('close')
}

/** Already asked here: drop the edits first, so the navigation that closes the panel doesn't ask again. */
function discardAndClose() {
  detail.value?.discardChanges()
  emit('close')
}

function onDelete(target: Ticket) {
  // Close first, then delete: the page behind hides the ticket and its toast offers Undo.
  emit('close')
  tickets.deleteTicket(target.id)
}
</script>

<template>
  <BaseDrawer ref="drawer" :open="open && shownId !== null" :label="label" close-label="Close ticket" @dismiss="requestClose">
    <template #header>
      <span class="mr-auto font-display text-sm font-bold tracking-wide text-ink-muted uppercase">{{ label }}</span>
      <div v-if="queue && queue.total > 1" role="group" aria-label="Tickets in this list" class="flex items-center">
        <button
          type="button"
          aria-label="Previous ticket"
          title="Previous ticket"
          :aria-disabled="queue.previousId === null || undefined"
          :class="stepClasses"
          @click="step(queue.previousId)"
        >
          <AppIcon name="chevronLeft" :size="18" />
        </button>
        <span class="text-sm whitespace-nowrap text-ink-muted tabular-nums" aria-live="polite">{{ queue.position }} of {{ queue.total }}</span>
        <button
          type="button"
          aria-label="Next ticket"
          title="Next ticket"
          :aria-disabled="queue.nextId === null || undefined"
          :class="stepClasses"
          @click="step(queue.nextId)"
        >
          <AppIcon name="chevronRight" :size="18" />
        </button>
      </div>
      <RouterLink
        v-if="shownId !== null"
        :to="{ name: 'ticket-detail', params: { id: shownId } }"
        class="inline-flex h-8 items-center gap-1.5 rounded-(--radius-control) px-2.5 text-sm font-semibold text-brand-800 no-underline hover:bg-brand-100"
      >
        <AppIcon name="expand" :size="14" />
        Open full page
      </RouterLink>
    </template>

    <TicketDetail v-if="shownId !== null" :id="shownId" ref="detail" @delete="onDelete">
      <template #not-found>
        <BaseButton @click="emit('close')">Close</BaseButton>
      </template>
    </TicketDetail>
  </BaseDrawer>
  <ConfirmDialog
    v-model:open="confirmingDiscard"
    title="Discard your changes?"
    :message="`Your edits to ${label} haven't been saved. Closing the panel drops them.`"
    confirm-label="Discard changes"
    @confirm="discardAndClose"
  />
</template>
