<script setup lang="ts">
import { computed, onScopeDispose, shallowRef } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import CustomerCards from '@/components/customers/CustomerCards.vue'
import CustomerChart from '@/components/customers/CustomerChart.vue'
import CustomerCompact from '@/components/customers/CustomerCompact.vue'
import CustomerList from '@/components/customers/CustomerList.vue'
import CustomerPanel from '@/components/customers/CustomerPanel.vue'
import PriorityToken from '@/components/customers/PriorityToken.vue'
import StatusKey from '@/components/customers/StatusKey.vue'
import ViewSwitcher from '@/components/customers/ViewSwitcher.vue'
import { statusSegments } from '@/components/customers/statusSegments'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { isAbortError } from '@/api/client'
import { customersApi } from '@/api/customers'
import { dropFromQuery } from '@/composables/useTicketLink'
import { usePreferencesStore } from '@/stores/preferences'
import { useProjectsStore } from '@/stores/projects'
import type { CustomerOverview } from '@/types/customer'
import { ALL_PROJECTS_KEY } from '@/types/project'
import {
  CUSTOMER_SORTS,
  activeTickets,
  matchesCustomer,
  parseViewStyle,
  sortCustomers,
  type CustomerSort,
  type CustomerViewStyle,
} from '@/utils/customers'
import { sameCustomerEmail } from '@/composables/useListQuery'
import { TICKET_PRIORITIES } from '@/types/ticket'

/**
 * Every customer across all projects; selecting one opens the board with their tickets highlighted, and Details
 * opens their panel. Search, sort, view style and the open customer are in the URL, so a view
 * can be bookmarked or sent to a colleague, and Back closes the panel.
 */
const route = useRoute()
const router = useRouter()
// Customers belong to no one project, so the top bar shows none as current.
useProjectsStore().setCurrent(null)

const customers = shallowRef<CustomerOverview[]>([])
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
let controller: AbortController | undefined

async function load() {
  controller?.abort()
  const current = (controller = new AbortController())
  if (state.value !== 'ready') state.value = 'loading'
  try {
    const list = await customersApi.list({ signal: current.signal })
    if (current !== controller) return
    customers.value = list
    state.value = 'ready'
  } catch (e) {
    if (current === controller && !isAbortError(e)) state.value = 'error'
  }
}
void load()
onScopeDispose(() => controller?.abort())

function param(query: LocationQuery, key: string): string {
  const value = query[key]
  return typeof value === 'string' ? value : ''
}
function setParam(key: 'search' | 'sort' | 'view', value: string) {
  void router.replace({ query: { ...route.query, [key]: value || undefined } })
}

const search = computed({ get: () => param(route.query, 'search'), set: (value) => setParam('search', value) })
const sort = computed<CustomerSort>({
  get: () => CUSTOMER_SORTS.find((s) => s.value === param(route.query, 'sort'))?.value ?? 'active',
  set: (value) => setParam('sort', value === 'active' ? '' : value),
})
const preferences = usePreferencesStore()
const VIEWS = { list: CustomerList, cards: CustomerCards, compact: CustomerCompact, chart: CustomerChart }
// A shared link shows the style it names; without one, the style this manager used last.
const view = computed<CustomerViewStyle>({
  get: () => parseViewStyle(param(route.query, 'view')) ?? preferences.customerView,
  set: (value) => {
    preferences.customerView = value
    setParam('view', value)
  },
})
/** The key under the toolbar names the colours; the counts belong to each customer, so it shows none. */
const statusKey = statusSegments({ open: 0, inProgress: 0, resolved: 0, closed: 0 })

const shown = computed(() =>
  sortCustomers(
    customers.value.filter((c) => matchesCustomer(c, search.value)),
    sort.value,
  ),
)
const headline = computed(() => {
  const count = customers.value.length
  const waiting = customers.value.filter((c) => activeTickets(c) > 0).length
  return `${count} ${count === 1 ? 'customer' : 'customers'}, ${waiting} with active tickets.`
})

const openEmail = computed(() => param(route.query, 'customer') || null)
const openCustomer = computed(() => customers.value.find((c) => openEmail.value && sameCustomerEmail(c.email, openEmail.value)))
const detailsLink = (customer: CustomerOverview) => ({ query: { ...route.query, customer: customer.email } })
/** Selecting a customer shows every ticket on the board, theirs highlighted. */
const boardLink = (customer: CustomerOverview) => ({
  name: 'board',
  params: { key: ALL_PROJECTS_KEY },
  query: { customer: customer.email },
})
</script>

<template>
  <div class="mx-auto flex max-w-[1240px] flex-col gap-5">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-3xl leading-tight font-bold text-ink">Customers</h1>
        <p class="min-h-5 text-ink-muted" aria-live="polite">{{ state === 'ready' ? headline : '' }}</p>
      </div>
      <BaseButton icon="refresh" @click="load()">Refresh</BaseButton>
    </header>

    <div class="flex flex-wrap items-center gap-2.5" role="search" aria-label="Filter customers">
      <div class="relative min-w-52 flex-1 sm:max-w-sm">
        <label for="customer-search" class="sr-only">Search customers</label>
        <AppIcon name="search" :size="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
        <input
          id="customer-search"
          v-model="search"
          type="search"
          placeholder="Search name or email"
          autocomplete="off"
          :class="[controlClasses(false), 'h-[38px] pl-9']"
        />
      </div>
      <div class="w-56">
        <BaseSelect v-model="sort" label="Sort customers by" hide-label :options="CUSTOMER_SORTS" />
      </div>
      <ViewSwitcher v-model="view" class="sm:ml-auto" />
    </div>

    <!-- The compact view draws nothing, so it needs no key. -->
    <div v-if="view !== 'compact'" class="flex flex-wrap items-center gap-x-8 gap-y-2" role="group" aria-label="Key">
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
        <li v-for="priority in TICKET_PRIORITIES" :key="priority" class="flex items-center gap-1.5">
          <PriorityToken :priority="priority" aria-hidden="true" />
          {{ priority }}
        </li>
      </ul>
      <StatusKey :segments="statusKey" :counts="false" />
    </div>

    <div v-if="state === 'loading'" aria-busy="true" aria-label="Loading customers" class="rule-top">
      <SkeletonRows />
    </div>

    <div v-else-if="state === 'error'" class="rule-top">
      <EmptyState
        tone="danger"
        icon="alertCircle"
        title="Couldn't load customers"
        message="The server can't be reached. Check that the API is running, then try again."
      >
        <BaseButton variant="primary" icon="refresh" @click="load()">Try again</BaseButton>
      </EmptyState>
    </div>

    <div v-else-if="shown.length === 0" class="rule-top">
      <EmptyState v-if="customers.length" icon="search" title="No customers match" message="Try part of a name or email address." />
      <EmptyState v-else title="No customers yet" message="People who raise tickets show up here." />
    </div>

    <Transition v-else name="view" mode="out-in">
      <component :is="VIEWS[view]" :key="view" :customers="shown" :board-link="boardLink" :details-link="detailsLink" />
    </Transition>

    <CustomerPanel :email="openEmail" :customer="openCustomer" @close="dropFromQuery(router, route.query, 'customer')" />
  </div>
</template>
