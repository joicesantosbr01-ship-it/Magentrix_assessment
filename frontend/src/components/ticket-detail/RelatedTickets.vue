<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import { isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { sameCustomerEmail } from '@/composables/useListQuery'
import { useTicketLink } from '@/composables/useTicketLink'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket } from '@/types/ticket'
import { formatDate } from '@/utils/format'

/** Other tickets from the same customer (the same email, ignoring case) in this project, with a link to all of them. */
const { ticketId, email, projectKey } = defineProps<{ ticketId: number; email: string; projectKey: string }>()

const ticketLink = useTicketLink()

const related = shallowRef<Ticket[]>([])
/** Every ticket from this customer, this one included. */
const total = shallowRef(0)
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
let controller: AbortController | undefined

async function load(quiet = false) {
  controller?.abort()
  const current = (controller = new AbortController())
  if (!quiet) state.value = 'loading'
  try {
    const page = await ticketsApi.list({ project: projectKey, customer: email, sortBy: 'Created', pageSize: 6 }, { signal: current.signal })
    related.value = page.items.filter((t) => t.id !== ticketId).slice(0, 5)
    total.value = page.totalCount
    state.value = 'ready'
  } catch (e) {
    if (!isAbortError(e)) state.value = 'error'
  }
}

watch(() => [ticketId, email, projectKey], () => load(), { immediate: true })
// Like everywhere else, a ticket waiting out its delete Undo window is hidden; confirmed changes reload the list.
const tickets = useTicketsStore()
const shown = computed(() => related.value.filter((t) => !tickets.isPendingDelete(t.id)))
/**
 * This customer's tickets waiting out their Undo window, so the link's count matches the list it opens (which hides
 * them too). Most were never fetched here (only 6 are), so the store's copies are checked as well.
 */
const hiddenCount = computed(() => {
  const ids = new Set(related.value.filter((t) => tickets.isPendingDelete(t.id)).map((t) => t.id))
  for (const t of Object.values(tickets.byId)) {
    if (tickets.isPendingDelete(t.id) && t.projectKey === projectKey && sameCustomerEmail(t.customerEmail, email)) ids.add(t.id)
  }
  return ids.size
})
const shownTotal = computed(() => Math.max(0, total.value - hiddenCount.value))
watch(() => tickets.revision, () => load(true))
onScopeDispose(() => controller?.abort())
</script>

<template>
  <div class="flex flex-col gap-2">
    <h3 class="font-sans text-sm font-semibold text-ink-soft">Other tickets from this customer</h3>
    <p v-if="state === 'loading'" class="h-4 w-2/3 animate-skeleton rounded bg-track" aria-label="Loading" />
    <p v-else-if="state === 'error'" class="text-xs text-ink-faint">Couldn't load related tickets.</p>
    <!-- The fetched others can all be waiting to be deleted while the customer still has more tickets. -->
    <p v-else-if="shown.length === 0 && shownTotal <= 1" class="text-xs text-ink-faint">None. This is their only ticket.</p>
    <ul v-else-if="shown.length > 0" class="flex flex-col gap-1">
      <li v-for="t in shown" :key="t.id">
        <RouterLink
          :to="ticketLink(t)"
          class="flex items-center gap-2.5 rounded-(--radius-control) py-1.5 text-sm no-underline hover:bg-lane"
        >
          <TicketStub :ticket-key="t.key" :priority="t.priority" size="row" />
          <span class="min-w-0 flex-1 truncate text-ink">{{ t.title }}</span>
          <StatusBadge :status="t.status" />
          <span class="sr-only">, created {{ formatDate(t.createdAt) }}</span>
        </RouterLink>
      </li>
    </ul>
    <RouterLink
      v-if="state === 'ready' && shownTotal >= 2"
      :to="{ name: 'tickets', params: { key: projectKey }, query: { customer: email } }"
      class="self-start text-sm text-brand-800 hover:underline"
    >
      All {{ shownTotal }} tickets from this customer
    </RouterLink>
  </div>
</template>
