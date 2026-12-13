<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import CustomerAvatar from './CustomerAvatar.vue'
import PriorityToken from './PriorityToken.vue'
import StatusProportion from './StatusProportion.vue'
import StatusBadge from '@/components/tickets/StatusBadge.vue'
import TicketStub from '@/components/tickets/TicketStub.vue'
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDrawer from '@/components/ui/BaseDrawer.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { isAbortError } from '@/api/client'
import { customersApi } from '@/api/customers'
import { ticketsApi } from '@/api/tickets'
import type { CustomerOverview, CustomerTimelineItem } from '@/types/customer'
import type { Ticket } from '@/types/ticket'
import { formatDateTime, formatRelative, mailtoLink } from '@/utils/format'
import { STATUS_LABELS } from '@/utils/labels'

/** One customer across all projects: how their tickets stand, each ticket, and what happened when. */
const { email, customer } = defineProps<{
  /** The customer to show; null closes the panel. */
  email: string | null
  /** Their figures, once the list has loaded; undefined when it has no such email. */
  customer?: CustomerOverview
}>()

const emit = defineEmits<{ close: [] }>()

/** The most tickets one request returns. */
const TICKET_LIMIT = 100

const tickets = shallowRef<Ticket[]>([])
const total = shallowRef(0)
const timeline = shallowRef<CustomerTimelineItem[]>([])
const state = shallowRef<'loading' | 'ready' | 'not-found' | 'error'>('loading')
// The panel keeps showing its customer while it slides out.
const shownEmail = shallowRef(email)
let controller: AbortController | undefined

async function load(wanted: string) {
  controller?.abort()
  const current = (controller = new AbortController())
  state.value = 'loading'
  try {
    const [page, items] = await Promise.all([
      ticketsApi.list({ customer: wanted, sortBy: 'Updated', pageSize: TICKET_LIMIT }, { signal: current.signal }),
      customersApi.timeline(wanted, { signal: current.signal }),
    ])
    if (current !== controller) return
    tickets.value = page.items
    total.value = page.totalCount
    timeline.value = items
    state.value = 'ready'
  } catch (e) {
    if (current !== controller || isAbortError(e)) return
    state.value = (e as { status?: number }).status === 404 ? 'not-found' : 'error'
  }
}

watch(
  () => email,
  (next) => {
    if (next === null) return
    shownEmail.value = next
    void load(next)
  },
  { immediate: true },
)
onScopeDispose(() => controller?.abort())

const name = computed(() => customer?.name ?? shownEmail.value ?? '')

const ICONS: Record<CustomerTimelineItem['kind'], IconName> = { Opened: 'plus', Status: 'pencil', Comment: 'comment' }
function headline(item: CustomerTimelineItem): string {
  if (item.kind === 'Opened') return 'Ticket opened'
  if (item.kind === 'Comment') return `${item.actor} commented`
  return `${item.actor} marked it ${STATUS_LABELS[item.status!]}`
}
</script>

<template>
  <BaseDrawer :open="email !== null" :label="`Customer ${name}`" close-label="Close customer" @dismiss="emit('close')">
    <template #header>
      <span class="mr-auto font-display text-sm font-bold tracking-wide text-ink-muted uppercase">Customer</span>
    </template>

    <div v-if="state === 'loading'" aria-busy="true" aria-label="Loading customer" class="flex flex-col gap-4">
      <div class="h-8 w-56 animate-skeleton rounded bg-track" />
      <div class="h-40 animate-skeleton rounded bg-track" />
    </div>

    <EmptyState
      v-else-if="state === 'not-found'"
      heading-level="h1"
      icon="alert"
      title="Customer not found"
      :message="`No ticket has the email ${shownEmail}.`"
    />

    <EmptyState
      v-else-if="state === 'error'"
      heading-level="h1"
      tone="danger"
      icon="alertCircle"
      title="Couldn't load this customer"
      message="The server can't be reached. Check that the API is running, then try again."
    >
      <BaseButton variant="primary" icon="refresh" @click="load(shownEmail!)">Try again</BaseButton>
    </EmptyState>

    <div v-else class="flex flex-col gap-8">
      <header class="flex flex-col gap-3">
        <div class="flex items-center gap-4">
          <CustomerAvatar :name="name" :email="customer?.email ?? shownEmail!" :size="56" />
          <div class="min-w-0">
            <h1 class="text-2xl leading-tight font-bold break-words text-ink">{{ name }}</h1>
            <a :href="mailtoLink(customer?.email ?? shownEmail ?? '')" class="text-brand-800 hover:underline">{{ customer?.email ?? shownEmail }}</a>
          </div>
        </div>
        <StatusProportion v-if="customer" :statuses="customer.statuses" legend />
      </header>

      <section aria-labelledby="customer-tickets" class="flex flex-col gap-2">
        <h2 id="customer-tickets" class="text-lg font-bold text-ink">Tickets ({{ total }})</h2>
        <p v-if="total > tickets.length" class="text-sm text-ink-muted">Showing the {{ tickets.length }} most recently updated.</p>
        <ul class="divide-y divide-line border-y border-line">
          <li v-for="ticket in tickets" :key="ticket.id">
            <RouterLink
              :to="{ name: 'ticket-detail', params: { id: ticket.id } }"
              class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 no-underline hover:bg-lane"
            >
              <TicketStub :ticket-key="ticket.key" :priority="ticket.priority" size="row" />
              <span class="min-w-40 flex-1 truncate text-ink">{{ ticket.title }}</span>
              <PriorityToken :priority="ticket.priority" hint />
              <StatusBadge :status="ticket.status" />
            </RouterLink>
          </li>
        </ul>
      </section>

      <section aria-labelledby="customer-timeline" class="flex flex-col gap-3">
        <h2 id="customer-timeline" class="text-lg font-bold text-ink">Timeline</h2>
        <ol class="flex flex-col gap-4">
          <li v-for="(item, index) in timeline" :key="index" class="flex gap-3">
            <span class="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted ring-[1.5px] ring-rule ring-inset">
              <AppIcon :name="ICONS[item.kind]" :size="14" />
            </span>
            <div class="min-w-0 flex-1 text-sm">
              <p class="text-ink-muted">
                <strong class="font-semibold text-ink">{{ headline(item) }}</strong>
                ·
                <time :datetime="item.at" :title="formatDateTime(item.at)">{{ formatRelative(item.at) }}</time>
              </p>
              <p class="truncate">
                <RouterLink :to="{ name: 'ticket-detail', params: { id: item.ticketId } }" class="text-brand-800 hover:underline">
                  {{ item.ticketKey }} · {{ item.ticketTitle }}
                </RouterLink>
              </p>
              <p v-if="item.text" class="mt-1 line-clamp-3 border-l-[3px] border-brand-200 pl-3 break-words whitespace-pre-wrap text-ink-soft">
                {{ item.text }}
              </p>
            </div>
          </li>
        </ol>
      </section>
    </div>
  </BaseDrawer>
</template>
