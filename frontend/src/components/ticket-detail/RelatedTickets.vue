<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import { isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useTicketLink } from '@/composables/useTicketLink'
import { useTicketsStore } from '@/stores/tickets'
import type { Ticket } from '@/types/ticket'
import { formatDate } from '@/utils/format'

/** Other tickets from the same customer in this project, found by searching their email. */
const { ticketId, email, projectKey } = defineProps<{ ticketId: number; email: string; projectKey: string }>()

const ticketLink = useTicketLink()

const related = shallowRef<Ticket[]>([])
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
let controller: AbortController | undefined

async function load(quiet = false) {
  controller?.abort()
  const current = (controller = new AbortController())
  if (!quiet) state.value = 'loading'
  try {
    const page = await ticketsApi.list({ project: projectKey, search: email, sortBy: 'Created', pageSize: 6 }, { signal: current.signal })
    related.value = page.items.filter((t) => t.id !== ticketId && t.customerEmail.toLowerCase() === email.toLowerCase()).slice(0, 5)
    state.value = 'ready'
  } catch (e) {
    if (!isAbortError(e)) state.value = 'error'
  }
}

watch(() => [ticketId, email, projectKey], () => load(), { immediate: true })
// Like everywhere else, a ticket waiting out its delete Undo window is hidden; confirmed changes reload the list.
const tickets = useTicketsStore()
const shown = computed(() => related.value.filter((t) => !tickets.isPendingDelete(t.id)))
watch(() => tickets.revision, () => load(true))
onScopeDispose(() => controller?.abort())
</script>

<template>
  <div class="flex flex-col gap-2">
    <h3 class="font-sans text-sm font-semibold text-ink-soft">Other tickets from this customer</h3>
    <p v-if="state === 'loading'" class="h-4 w-2/3 animate-skeleton rounded bg-track" aria-label="Loading" />
    <p v-else-if="state === 'error'" class="text-xs text-ink-faint">Couldn't load related tickets.</p>
    <p v-else-if="shown.length === 0" class="text-xs text-ink-faint">None. This is their only ticket.</p>
    <ul v-else class="flex flex-col gap-1">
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
  </div>
</template>
