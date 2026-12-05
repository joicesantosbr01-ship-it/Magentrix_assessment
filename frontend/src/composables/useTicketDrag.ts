import { computed, onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue'
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { pointerOutsideOfPreview } from '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview'
import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview'
import { autoScrollForElements, autoScrollWindowForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element'
import type { TicketStatus } from '@/types/ticket'

/**
 * Drag and drop for tickets, on the board (between status columns) and the backlog (between sprints).
 * This is the only file that imports the drag library, so components depend on these few functions
 * and the library could be swapped without touching them.
 *
 * The library builds on the browser's own drag and drop and never moves DOM nodes: a drop only
 * reports "ticket X on list Y at position N", and the stores do the rest.
 */
export type DropTarget = { kind: 'status'; status: TicketStatus } | { kind: 'sprint'; list: number | 'backlog' }

const TICKET = 'ticket'

function keyOf(target: DropTarget): string {
  return target.kind === 'status' ? `status:${target.status}` : `sprint:${target.list}`
}

/** The ticket being dragged, and the list and position the pointer is over. Shared by every list on the page. */
const draggingId = shallowRef<number | null>(null)
const over = shallowRef<{ key: string; index: number } | null>(null)

function isTicket(data: Record<string, unknown>): boolean {
  return data.type === TICKET
}

/** Position among the list's tickets (not counting the dragged one) where a drop at `clientY` would land. */
function indexAt(list: Element, clientY: number): number {
  let index = 0
  for (const item of list.querySelectorAll<HTMLElement>('[data-ticket-id]')) {
    if (Number(item.dataset.ticketId) === draggingId.value) continue
    const box = item.getBoundingClientRect()
    if (clientY < box.top + box.height / 2) break
    index++
  }
  return index
}

type ElementRef = Readonly<ShallowRef<HTMLElement | null>>

/** Makes `element` draggable as a ticket. While dragged it stays in place, faded; the preview is a tilted copy. */
export function useDraggableTicket(element: ElementRef, ticketId: () => number, canDrag: () => boolean = () => true) {
  watch(
    element,
    (node, _previous, onCleanup) => {
      if (!node) return
      onCleanup(
        draggable({
          element: node,
          canDrag,
          getInitialData: () => ({ type: TICKET, ticketId: ticketId() }),
          onGenerateDragPreview({ nativeSetDragImage }) {
            setCustomNativeDragPreview({
              nativeSetDragImage,
              getOffset: pointerOutsideOfPreview({ x: '14px', y: '10px' }),
              render({ container }) {
                const copy = node.cloneNode(true) as HTMLElement
                copy.style.width = `${node.offsetWidth}px`
                copy.classList.add('drag-preview')
                container.appendChild(copy)
              },
            })
          },
          onDragStart: () => (draggingId.value = ticketId()),
          onDrop: () => {
            draggingId.value = null
            over.value = null
          },
        }),
      )
    },
    { immediate: true },
  )

  return { isDragging: computed(() => draggingId.value === ticketId()) }
}

/** Makes `element` (the list of tickets) a place to drop one. `isOver` and `dropIndex` drive the highlight and the insertion line. */
export function useDropList(element: ElementRef, target: () => DropTarget) {
  watch(
    element,
    (node, _previous, onCleanup) => {
      if (!node) return
      const track = (index: unknown) => (over.value = { key: keyOf(target()), index: Number(index) })
      onCleanup(
        dropTargetForElements({
          element: node,
          canDrop: ({ source }) => isTicket(source.data),
          getData: ({ input }) => ({ target: target(), index: indexAt(node, input.clientY) }),
          onDragEnter: ({ self }) => track(self.data.index),
          onDrag: ({ self }) => track(self.data.index),
          onDragLeave: () => {
            if (over.value?.key === keyOf(target())) over.value = null
          },
          onDrop: () => (over.value = null),
        }),
      )
    },
    { immediate: true },
  )

  const isOver = computed(() => over.value?.key === keyOf(target()))
  return { isOver, dropIndex: computed(() => (isOver.value ? over.value!.index : -1)) }
}

/**
 * Calls `onDrop` when a ticket is dropped on a list. A release outside every list, or Escape, is not
 * reported: the ticket simply stays where it was.
 */
export function useTicketDropMonitor(onDrop: (ticketId: number, target: DropTarget, index: number) => void) {
  const stop = monitorForElements({
    canMonitor: ({ source }) => isTicket(source.data),
    onDrop({ source, location }) {
      const list = location.current.dropTargets[0]
      draggingId.value = null
      over.value = null
      if (!list) return
      onDrop(Number(source.data.ticketId), list.data.target as DropTarget, Number(list.data.index))
    },
  })
  onScopeDispose(stop)
}

/** Scrolls the page, and `element` if given (the board's sideways scroller), when a ticket is dragged near an edge. */
export function useDragAutoScroll(element?: ElementRef) {
  const canScroll = ({ source }: { source: { data: Record<string, unknown> } }) => isTicket(source.data)
  onScopeDispose(autoScrollWindowForElements({ canScroll }))
  if (!element) return
  watch(
    element,
    (node, _previous, onCleanup) => {
      if (node) onCleanup(autoScrollForElements({ element: node, canScroll }))
    },
    { immediate: true },
  )
}

export function useIsDraggingTicket() {
  return computed(() => draggingId.value !== null)
}
