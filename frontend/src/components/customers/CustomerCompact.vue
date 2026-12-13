<script setup lang="ts">
import DetailsLink from './DetailsLink.vue'
import type { CustomerViewProps } from './viewProps'
import { activeTickets, targetsMetPercent } from '@/utils/customers'

/** Words and figures only, many to a screen: for finding one customer quickly. */
const { customers, boardLink, detailsLink } = defineProps<CustomerViewProps>()
</script>

<template>
  <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-x-8 border-t border-line">
    <li v-for="customer in customers" :key="customer.email" class="flex items-center gap-1 border-b border-line">
      <RouterLink
        :to="boardLink(customer)"
        :title="`Show ${customer.name}'s tickets on the board`"
        class="group flex min-w-0 flex-1 flex-col rounded-(--radius-control) px-2 py-2.5 text-ink no-underline transition-colors hover:bg-brand-100"
      >
        <span class="flex items-baseline justify-between gap-3">
          <span class="truncate font-semibold group-hover:text-brand-800">{{ customer.name }}</span>
          <span class="text-sm whitespace-nowrap text-ink-muted tabular-nums">
            {{ customer.ticketCount }} {{ customer.ticketCount === 1 ? 'ticket' : 'tickets' }}
          </span>
        </span>
        <span class="text-sm text-ink-muted">
          {{ activeTickets(customer) }} active, {{ customer.priorities.high.total }} high,
          {{ targetsMetPercent(customer) === null ? 'targets not yet known' : `${targetsMetPercent(customer)}% of targets met` }}
        </span>
      </RouterLink>
      <DetailsLink :to="detailsLink(customer)" :name="customer.name" />
    </li>
  </ul>
</template>
