<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import TicketDetail from '@/components/ticket-detail/TicketDetail.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket } from '@/types/ticket'
import { lockScroll } from '@/utils/scrollLock'

/**
 * A ticket in a panel that slides in from the right, over the page the manager is on, so the board
 * stays where it was. It is a modal dialog: focus moves in, Tab stays inside, Escape or a click on
 * the dimmed page closes it, and focus goes back to the ticket that opened it. With unsaved edits it
 * asks before closing. (An unsent comment is kept with its ticket, so it needs no question.)
 */
const { ticketId } = defineProps<{
  /** The ticket to show; null closes the panel. */
  ticketId: number | null
}>()

const emit = defineEmits<{ close: [] }>()

const tickets = useTicketsStore()
const panel = useTemplateRef<HTMLElement>('panel')
const detail = useTemplateRef<InstanceType<typeof TicketDetail>>('detail')
const open = computed(() => ticketId !== null)

// The panel keeps showing its ticket while it slides out.
const shownId = shallowRef(ticketId)
watch(
  () => ticketId,
  (id) => {
    if (id !== null) shownId.value = id
  },
)

const ticket = computed(() => (shownId.value === null ? null : (tickets.byId[shownId.value] ?? null)))
const label = computed(() => ticket.value?.key ?? `Ticket ${shownId.value ?? ''}`)

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
let returnFocusTo: HTMLElement | null = null
let unlockScroll: (() => void) | null = null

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

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    requestClose()
    return
  }
  if (event.key !== 'Tab' || !panel.value) return

  const items = Array.from(panel.value.querySelectorAll<HTMLElement>(FOCUSABLE))
  if (items.length === 0) return
  const first = items[0]!
  const last = items[items.length - 1]!
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function release() {
  unlockScroll?.()
  unlockScroll = null
  const target = returnFocusTo
  returnFocusTo = null
  target?.focus()
  // The ticket that opened the panel can be gone (deleted from the panel): then the page's content
  // takes focus rather than <body>.
  void nextTick(() => {
    if (target && !target.isConnected) document.getElementById('main')?.focus()
  })
}

watch(
  open,
  async (isOpen) => {
    if (isOpen) {
      returnFocusTo = document.activeElement as HTMLElement | null
      unlockScroll ??= lockScroll()
      await nextTick()
      panel.value?.focus()
    } else {
      release()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (open.value) release()
})

function onDelete(target: Ticket) {
  // Close first, then delete: the page behind hides the ticket and its toast offers Undo.
  emit('close')
  tickets.deleteTicket(target.id)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open && shownId !== null" class="fixed inset-0 z-30 flex justify-end bg-[rgba(30,16,53,0.45)]" @keydown="onKeydown" @mousedown.self="requestClose">
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-label="label"
          tabindex="-1"
          class="drawer-panel flex h-full w-full max-w-[940px] flex-col bg-canvas shadow-(--shadow-float) focus:outline-none"
        >
          <div class="flex shrink-0 items-center gap-2 border-b border-line bg-white px-4 py-2.5 sm:px-6">
            <span class="mr-auto font-display text-sm font-bold tracking-wide text-ink-muted uppercase">{{ label }}</span>
            <RouterLink
              :to="{ name: 'ticket-detail', params: { id: shownId } }"
              class="inline-flex h-8 items-center gap-1.5 rounded-(--radius-control) px-2.5 text-sm font-semibold text-brand-800 no-underline hover:bg-brand-100"
            >
              <AppIcon name="expand" :size="14" />
              Open full page
            </RouterLink>
            <button
              type="button"
              aria-label="Close ticket"
              title="Close (Esc)"
              class="flex size-8 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-lane hover:text-ink"
              @click="requestClose"
            >
              <AppIcon name="x" :size="18" />
            </button>
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            <TicketDetail ref="detail" :id="shownId" @delete="onDelete">
              <template #not-found>
                <BaseButton @click="emit('close')">Close</BaseButton>
              </template>
            </TicketDetail>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
  <ConfirmDialog
    v-model:open="confirmingDiscard"
    title="Discard your changes?"
    :message="`Your edits to ${label} haven't been saved. Closing the panel drops them.`"
    confirm-label="Discard changes"
    @confirm="discardAndClose"
  />
</template>
