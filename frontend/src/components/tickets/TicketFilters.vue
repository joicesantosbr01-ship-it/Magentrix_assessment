<script setup lang="ts">
import { computed, useId } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { MAX_SEARCH_LENGTH, defaultSortDir, sameCustomerEmail } from '@/composables/useListQuery'
import type { CustomerSummary } from '@/types/project'
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_TYPES,
  type SortDirection,
  type TicketListQuery,
  type TicketPriority,
  type TicketSort,
  type TicketStatus,
  type TicketType,
} from '@/types/ticket'
import { PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS } from '@/utils/labels'

/**
 * Search, priority and (for the list) type, label, customer, sprint, sort and status. The board uses the same bar
 * without the list-only controls: its columns are the statuses and its cards are always most urgent first.
 */
const { query, searchText, filtersActive, sprintOptions, labelOptions = [], customerOptions = [], list = false } = defineProps<{
  query: TicketListQuery
  /** What is typed in the search box (it reaches `query.search` after a pause). */
  searchText: string
  filtersActive: boolean
  /** Sprints to offer in the sprint filter (list only). */
  sprintOptions?: readonly SelectOption<string>[]
  /** The project's labels, for the label filter (list only). */
  labelOptions?: readonly string[]
  /** The project's customers, for the customer filter (list only). */
  customerOptions?: readonly CustomerSummary[]
  /** Show the type, label, customer and sprint filters, sort and status chips. */
  list?: boolean
}>()

const emit = defineEmits<{
  search: [text: string]
  change: [changes: Partial<TicketListQuery>]
  clear: []
}>()

defineSlots<{ default?(): unknown }>()

const searchId = useId()

type StatusChoice = TicketStatus | 'All' | 'Several'
const statusOptions: { value: StatusChoice; label: string }[] = [
  { value: 'All', label: 'All statuses' },
  ...TICKET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
]
const status = computed<StatusChoice>({
  // A shared URL can hold several statuses; then no single chip is pressed.
  get: () => (query.status.length === 0 ? 'All' : query.status.length === 1 ? query.status[0]! : 'Several'),
  set: (value) => emit('change', { status: value === 'All' || value === 'Several' ? [] : [value] }),
})

// A shared URL can hold several priorities or types. The select then says so (a choice that can't be
// picked again), and "Any" is a real change that clears the filter.
const SEVERAL = 'Several'
const severalOption = (label: string): SelectOption<typeof SEVERAL> => ({ value: SEVERAL, label, disabled: true })

const priorityOptions = computed<SelectOption<TicketPriority | '' | typeof SEVERAL>[]>(() => [
  { value: '', label: 'Any priority' },
  ...TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
  ...(query.priority.length > 1 ? [severalOption('Several priorities')] : []),
])
const priority = computed<TicketPriority | '' | typeof SEVERAL>({
  get: () => (query.priority.length === 1 ? query.priority[0]! : query.priority.length > 1 ? SEVERAL : ''),
  set: (value) => emit('change', { priority: value && value !== SEVERAL ? [value] : [] }),
})

const typeOptions = computed<SelectOption<TicketType | '' | typeof SEVERAL>[]>(() => [
  { value: '', label: 'Any type' },
  ...TICKET_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
  ...(query.type.length > 1 ? [severalOption('Several types')] : []),
])
const type = computed<TicketType | '' | typeof SEVERAL>({
  get: () => (query.type.length === 1 ? query.type[0]! : query.type.length > 1 ? SEVERAL : ''),
  set: (value) => emit('change', { type: value && value !== SEVERAL ? [value] : [] }),
})

const labelChoices = computed<SelectOption<string>[]>(() => {
  // A label from a shared URL stays selectable even if no ticket carries it any more.
  const names = query.label && !labelOptions.includes(query.label) ? [...labelOptions, query.label] : labelOptions
  return [{ value: '', label: 'Any label' }, ...names.map((l) => ({ value: l, label: l }))]
})
const label = computed<string>({
  get: () => query.label ?? '',
  set: (value) => emit('change', { label: value || null }),
})

const customerChoices = computed<SelectOption<string>[]>(() => {
  // Customers are told apart by email; two with the same name show it so the manager can pick the right one.
  const nameCounts = new Map<string, number>()
  for (const c of customerOptions) nameCounts.set(c.name.toLowerCase(), (nameCounts.get(c.name.toLowerCase()) ?? 0) + 1)
  const options: SelectOption<string>[] = [
    { value: '', label: 'Any customer' },
    ...customerOptions.map((c) => ({ value: c.email, label: (nameCounts.get(c.name.toLowerCase()) ?? 0) > 1 ? `${c.name} (${c.email})` : c.name })),
  ]
  // A customer from a shared URL stays visible even if the list has no such email (or hasn't loaded).
  const wanted = query.customer
  if (wanted && !options.some((o) => o.value && sameCustomerEmail(o.value, wanted))) options.push({ value: wanted, label: wanted })
  return options
})
const customer = computed<string>({
  // The URL may spell the email in another case than the list does. The select only treats it as the same customer
  // when the API surely does too; otherwise it shows the URL's own value, so it never names someone the list omits.
  get: () => {
    const wanted = query.customer
    return (wanted && customerChoices.value.find((o) => o.value && sameCustomerEmail(o.value, wanted))?.value) || wanted || ''
  },
  set: (value) => emit('change', { customer: value || null }),
})

const sprintChoices = computed<SelectOption<string>[]>(() => {
  const options: SelectOption<string>[] = [
    { value: '', label: 'Any sprint' },
    { value: 'active', label: 'Active sprint' },
    { value: 'none', label: 'Backlog' },
    ...(sprintOptions ?? []),
  ]
  // Keep a sprint from a shared URL selectable even before the sprints have loaded.
  if (query.sprint && !options.some((o) => o.value === query.sprint)) options.push({ value: query.sprint, label: `Sprint ${query.sprint}` })
  return options
})
const sprint = computed<string>({
  get: () => query.sprint ?? '',
  set: (value) => emit('change', { sprint: value || null }),
})

type SortKey = `${TicketSort}:${SortDirection}`
const SORT_OPTIONS: SelectOption<SortKey>[] = [
  { value: 'Urgency:Asc', label: 'Most urgent first' },
  { value: 'Created:Desc', label: 'Newest first' },
  { value: 'Created:Asc', label: 'Oldest first' },
  { value: 'Updated:Desc', label: 'Recently updated' },
  { value: 'Priority:Desc', label: 'Priority: high to low' },
  { value: 'Priority:Asc', label: 'Priority: low to high' },
  { value: 'Status:Asc', label: 'Status: open first' },
  { value: 'Status:Desc', label: 'Status: closed first' },
]
const sortKey = computed<SortKey>({
  get: () => `${query.sortBy}:${query.sortDir ?? defaultSortDir(query.sortBy)}` as SortKey,
  set: (key: SortKey) => {
    const [sortBy, sortDir] = key.split(':') as [TicketSort, SortDirection]
    emit('change', { sortBy, sortDir: sortDir === defaultSortDir(sortBy) ? null : sortDir })
  },
})
const sortOptions = computed(() =>
  SORT_OPTIONS.some((o) => o.value === sortKey.value)
    ? SORT_OPTIONS
    : [...SORT_OPTIONS, { value: sortKey.value, label: `${query.sortBy} (${query.sortDir})` }],
)
</script>

<template>
  <div class="flex flex-col gap-3" role="search" aria-label="Filter tickets">
    <div class="flex flex-wrap items-center gap-2.5">
      <div class="relative min-w-52 flex-1 sm:max-w-sm">
        <label :for="searchId" class="sr-only">Search tickets</label>
        <AppIcon name="search" :size="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
        <input
          :id="searchId"
          :value="searchText"
          type="search"
          :maxlength="MAX_SEARCH_LENGTH"
          placeholder="Search title, description or customer"
          autocomplete="off"
          :class="[controlClasses(false), 'h-[38px] pl-9']"
          @input="emit('search', ($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="w-40">
        <BaseSelect v-model="priority" label="Priority" hide-label :options="priorityOptions" />
      </div>
      <div v-if="list" class="w-36">
        <BaseSelect v-model="type" label="Type" hide-label :options="typeOptions" />
      </div>
      <div v-if="list" class="w-40">
        <BaseSelect v-model="label" label="Label" hide-label :options="labelChoices" />
      </div>
      <div v-if="list" class="w-48">
        <BaseSelect v-model="customer" label="Customer" hide-label :options="customerChoices" />
      </div>
      <div v-if="list" class="w-40">
        <BaseSelect v-model="sprint" label="Sprint" hide-label :options="sprintChoices" />
      </div>
      <div v-if="list" class="w-48">
        <BaseSelect v-model="sortKey" label="Sort by" hide-label :options="sortOptions" />
      </div>
      <slot />
      <BaseButton v-if="filtersActive" variant="ghost" size="sm" icon="x" class="ml-auto" @click="emit('clear')">Clear all filters</BaseButton>
    </div>
    <SegmentedControl v-if="list" v-model="status" label="Status" :options="statusOptions" />
  </div>
</template>
