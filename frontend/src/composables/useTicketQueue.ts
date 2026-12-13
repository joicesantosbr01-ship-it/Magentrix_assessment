import { computed, shallowRef, watch } from 'vue'
import { useTicketsStore } from '@/stores/tickets'

export interface QueuePosition {
  /** 1-based place of the open ticket. */
  position: number
  total: number
  previousId: number | null
  nextId: number | null
}

/**
 * The tickets the manager is working through in the side panel: what was listed behind it when the panel opened.
 * It is kept as it was then, because the page behind reloads after an edit and following it would drop the ticket
 * just resolved and lose the place. A ticket from elsewhere (a related ticket, a shared link) starts a new queue.
 */
export function useTicketQueue(openId: () => number | null, listing: (id: number) => readonly number[]) {
  const tickets = useTicketsStore()
  const queue = shallowRef<readonly number[]>([])

  watch(
    () => {
      const id = openId()
      return { id, listed: id === null ? [] : listing(id) }
    },
    ({ id, listed }) => {
      if (id === null) queue.value = []
      // The page behind may still be loading when a link opens the panel; its list arrives here later.
      else if (!queue.value.includes(id)) queue.value = listed.includes(id) ? [...listed] : []
    },
    { immediate: true },
  )

  return computed<QueuePosition | null>(() => {
    const id = openId()
    const ids = queue.value.filter((other) => other === id || !tickets.isPendingDelete(other))
    const index = id === null ? -1 : ids.indexOf(id)
    if (index < 0) return null
    return { position: index + 1, total: ids.length, previousId: ids[index - 1] ?? null, nextId: ids[index + 1] ?? null }
  })
}
