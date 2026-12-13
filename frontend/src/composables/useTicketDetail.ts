import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useNow } from '@/composables/useNow'
import { CURRENT_USER } from '@/config'
import { toApiError, useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import type { ActivityItem, TicketComment, UpdateTicketInput } from '@/types/ticket'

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
  let latestActivity = 0

  /**
   * Loads the timeline of the ticket shown now. An answer is used only if it is still the newest request and the
   * panel still shows the same ticket: a reload that started for one ticket must not fill the panel of the next.
   */
  async function loadActivity(signal?: AbortSignal) {
    const target = id()
    const requestId = ++latestActivity
    const current = () => requestId === latestActivity && id() === target
    try {
      const items = await ticketsApi.activity(target, { signal })
      if (!current()) return
      activity.value = items
      activityState.value = 'ready'
    } catch (e) {
      // A quiet reload that fails leaves the timeline that is shown.
      if (!isAbortError(e) && current() && activityState.value !== 'ready') activityState.value = 'error'
    }
  }

  async function load() {
    controller?.abort()
    const current = new AbortController()
    controller = current
    // Deleted moments ago and waiting out its Undo window: gone as far as the manager is concerned.
    if (tickets.isPendingDelete(id())) {
      state.value = 'not-found'
      return
    }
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
    // The panel may show another ticket by the time the save comes back.
    const target = id()
    const result = await tickets.updateTicket(target, changes, { successMessage })
    if (id() !== target) return result
    if (result.ok) void loadActivity()
    if (!result.ok && result.error.isNotFound) state.value = 'not-found'
    return result
  }

  /**
   * After a post with no clear answer: the comment it left on the server, if any. `before` holds the comments that
   * were there already, so an older one with the same words is not taken for it. Throws when the server can't say.
   */
  async function findPosted(target: number, text: string, before: Set<number>) {
    const comments = await ticketsApi.comments(target)
    return comments.find((c) => !before.has(c.id) && c.text === text && c.author === CURRENT_USER.name)
  }

  function showComment(target: number, comment: TicketComment) {
    if (id() === target) {
      activity.value = [
        ...activity.value.filter((i) => i.kind !== 'comment' || i.id !== comment.id),
        { kind: 'comment', id: comment.id, author: comment.author, createdAt: comment.createdAt, text: comment.text },
      ]
    }
    // The ticket's updated date and reviewed state moved, and with them maybe the dashboard counts:
    // fetchTicket tells the dependent views when they did (one reload, not a second one from here).
    void tickets.fetchTicket(target).catch(() => tickets.notifyChanged())
  }

  /** Posts a comment; returns false (keeping the text with the caller) if it failed. */
  async function addComment(text: string): Promise<boolean> {
    // The panel may show another ticket by the time the comment is saved.
    const target = id()
    // Unknown while the timeline has not loaded; then nothing on the server can be told apart from this post.
    const before = activityState.value === 'ready' ? new Set(activity.value.filter((i) => i.kind === 'comment').map((i) => i.id)) : null
    try {
      showComment(target, await ticketsApi.addComment(target, text))
      return true
    } catch (e) {
      const err = toApiError(e)
      let message = "Couldn't post your comment. Your text is still in the box."
      if (err.status === 400) message = `Couldn't post comment: ${err.message}`
      else if (err.isUnanswered) {
        try {
          if (!before) throw err
          const posted = await findPosted(target, text, before)
          if (posted) {
            showComment(target, posted)
            return true
          }
        } catch {
          message = "Couldn't confirm your comment was posted. Check the activity before posting it again."
        }
      }
      toasts.error(message)
      if (err.isNotFound && id() === target) state.value = 'not-found'
      return false
    }
  }

  watch(id, load, { immediate: true })
  // The open ticket is re-read once a minute, so its time label runs on and what others did shows.
  watch(useNow(), () => {
    if (state.value === 'ready' && document.visibilityState !== 'hidden') void tickets.fetchTicket(id()).catch(() => {})
  })
  // Anything that touched the ticket (a comment or a file by someone else too) belongs in the timeline.
  watch(
    () => [id(), ticket.value?.updatedAt] as const,
    ([shown, updated], [wasShown, wasUpdated]) => {
      if (shown === wasShown && wasUpdated && updated !== wasUpdated && activityState.value === 'ready') void loadActivity()
    },
  )
  // The ticket left the store while shown (its delete went through, or a reload found it gone).
  watch(ticket, (t) => {
    if (!t && state.value === 'ready') state.value = 'not-found'
  })
  // Opened during its delete's Undo window it showed as not found; Undo (or a refused delete) brings it back.
  watch(
    () => [id(), tickets.isPendingDelete(id())] as const,
    ([shown, pending], [wasShown, wasPending]) => {
      if (shown === wasShown && wasPending && !pending && ticket.value && state.value === 'not-found') void load()
    },
  )
  onScopeDispose(() => controller?.abort())

  return { ticket, state, errorMessage, activity, activityState, reloadActivity: () => loadActivity(), reload: load, update, addComment }
}
