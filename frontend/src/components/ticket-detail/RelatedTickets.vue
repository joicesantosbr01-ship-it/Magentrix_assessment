<script setup lang="ts">
import { onScopeDispose, shallowRef, watch } from 'vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import { isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import type { Ticket } from '@/types/ticket'
import { formatDate } from '@/utils/format'

/** Other tickets from the same customer, found by searching their email. */
const { ticketId, email } = defineProps<{ ticketId: number; email: string }>()

const related = shallowRef<Ticket[]>([])
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
let controller: AbortController | undefined

async function load() {
  controller?.abort()
  const current = (controller = new AbortController())
  state.value = 'loading'
  try {
    const page = await ticketsApi.list({ search: email, sortBy: 'Created', pageSize: 6 }, { signal: current.signal })
    related.value = page.items.filter((t) => t.id !== ticketId && t.customerEmail.toLowerCase() === email.toLowerCase()).slice(0, 5)
    state.value = 'ready'
  } catch (e) {
    if (!isAbortError(e)) state.value = 'error'
  }
}

watch(() => [ticketId, email], load, { immediate: true })
onScopeDispose(() => controller?.abort())
</script>

<template>
  <div class="flex flex-col gap-2">
    <h3 class="text-[13px] font-semibold text-ink-soft">Other tickets from this customer</h3>
    <p v-if="state === 'loading'" class="h-4 w-2/3 animate-skeleton rounded bg-line" aria-label="Loading" />
    <p v-else-if="state === 'error'" class="text-xs text-ink-faint">Couldn't load related tickets.</p>
    <p v-else-if="related.length === 0" class="text-xs text-ink-faint">None. This is their only ticket.</p>
    <ul v-else class="flex flex-col gap-1">
      <li v-for="t in related" :key="t.id">
        <RouterLink
          :to="{ name: 'ticket-detail', params: { id: t.id } }"
          class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] no-underline hover:bg-surface-muted"
        >
          <span class="text-xs font-semibold text-ink-faint tabular-nums">#{{ t.id }}</span>
          <span class="min-w-0 flex-1 truncate text-ink">{{ t.title }}</span>
          <StatusBadge :status="t.status" />
          <span class="sr-only">, created {{ formatDate(t.createdAt) }}</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
