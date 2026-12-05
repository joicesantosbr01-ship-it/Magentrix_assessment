import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { toApiError, useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import type { ActivityItem, UpdateTicketInput } from '@/types/ticket'

export type LoadState = 'loading' | 'ready' | 'not-found' | 'error'

/**
 * One ticket with its activity timeline. The ticket itself lives in the shared tickets store,
 * so a change here shows in the list too (and the other way round).
 */
export function useTicketDetail(id: () => number) {
  const tickets = useTicketsStore()
  const toasts = useToastStore()

  const ticket = computed(() => tickets.byId[id()] ?? null)
  const state = shallowRef<LoadState>('loading')
  const errorMessage = shallowRef('')
  const activity = ref<ActivityItem[]>([])
  const activityState = shallowRef<'loading' | 'ready' | 'error'>('loading')

  let controller: AbortController | undefined

  async function loadActivity(signal?: AbortSignal) {
    try {
      activity.value = await ticketsApi.activity(id(), { signal })
      activityState.value = 'ready'
    } catch (e) {
      if (!isAbortError(e)) activityState.value = 'error'
    }
  }

  async function load() {
    controller?.abort()
    const current = new AbortController()
    controller = current
    // A ticket already in the store (from the list) shows at once while the fresh copy loads.
    state.value = ticket.value ? 'ready' : 'loading'
    activityState.value = 'loading'
    activity.value = []

    const activityLoad = loadActivity(current.signal)
    try {
      await tickets.fetchTicket(id(), current.signal)
      state.value = 'ready'
    } catch (e) {
      if (isAbortError(e)) return
      const err = toApiError(e)
      if (err.isNotFound) {
        tickets.forget(id())
        state.value = 'not-found'
      } else if (!ticket.value) {
        errorMessage.value = err.isNetworkError ? "The server can't be reached. Check that the API is running." : err.title
        state.value = 'error'
      }
    }
    await activityLoad
  }

  /** Saves through the shared store, then reloads the timeline so the change is listed. */
  async function update(changes: UpdateTicketInput, successMessage?: string) {
    const result = await tickets.updateTicket(id(), changes, { successMessage })
    if (result.ok) void loadActivity()
    if (!result.ok && result.error.isNotFound) state.value = 'not-found'
    return result
  }

  /** Posts a comment; returns false (keeping the text with the caller) if it failed. */
  async function addComment(text: string): Promise<boolean> {
    try {
      const comment = await ticketsApi.addComment(id(), text)
      activity.value = [
        ...activity.value,
        { kind: 'comment', id: comment.id, author: comment.author, createdAt: comment.createdAt, text: comment.text },
      ]
      // The ticket's updated date and reviewed state moved; so did the dashboard counts.
      void tickets.fetchTicket(id()).catch(() => {})
      tickets.notifyChanged()
      return true
    } catch (e) {
      const err = toApiError(e)
      toasts.error(err.status === 400 ? `Couldn't post comment: ${err.message}` : "Couldn't post your comment. Your text is still in the box.")
      if (err.isNotFound) state.value = 'not-found'
      return false
    }
  }

  watch(id, load, { immediate: true })
  onScopeDispose(() => controller?.abort())

  return { ticket, state, errorMessage, activity, activityState, reloadActivity: () => loadActivity(), reload: load, update, addComment }
}
