<script setup lang="ts">
import CustomerAvatar from './CustomerAvatar.vue'
import DetailsLink from './DetailsLink.vue'
import StatusProportion from './StatusProportion.vue'
import TargetsMet from './TargetsMet.vue'
import TicketCountPopover from './TicketCountPopover.vue'
import type { CustomerViewProps } from './viewProps'
import { activeTickets } from '@/utils/customers'
import { formatDateTime, formatRelative } from '@/utils/format'

/** A row per customer: the view to compare figures column by column. */
const { customers, boardLink, detailsLink } = defineProps<CustomerViewProps>()

const headClasses = 'px-3 py-2 text-left text-sm font-semibold text-ink-muted whitespace-nowrap'
/** Below lg a row is a card: the customer on top, then the figures. */
const cell = 'px-3 py-3 max-lg:p-0'
</script>

<template>
  <table class="w-full border-collapse max-lg:block">
    <caption class="sr-only">
      Customers
    </caption>
    <thead class="max-lg:sr-only">
      <tr>
        <th scope="col" :class="[headClasses, 'pl-2']">Customer</th>
        <th scope="col" :class="headClasses">Tickets</th>
        <th scope="col" :class="[headClasses, 'w-64']">Progress</th>
        <th scope="col" :class="headClasses">First response</th>
        <th scope="col" :class="headClasses">Last activity</th>
      </tr>
    </thead>
    <tbody class="max-lg:block">
      <tr
        v-for="customer in customers"
        :key="customer.email"
        class="border-t border-line align-middle transition-colors hover:bg-brand-50 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-5 max-lg:gap-y-3 max-lg:py-4"
      >
        <td class="py-3 pr-3 pl-2 max-lg:w-full max-lg:p-0">
          <div class="flex items-center gap-3">
            <CustomerAvatar :name="customer.name" :email="customer.email" />
            <div class="min-w-0 flex-1">
              <RouterLink
                :to="boardLink(customer)"
                :title="`Show ${customer.name}'s tickets on the board`"
                class="font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
              >
                {{ customer.name }}
              </RouterLink>
              <span class="block text-sm break-all text-ink-muted">{{ customer.email }}</span>
            </div>
            <DetailsLink :to="detailsLink(customer)" :name="customer.name" />
          </div>
        </td>
        <td :class="cell"><TicketCountPopover :customer="customer" /></td>
        <td :class="[cell, 'max-lg:min-w-48 max-lg:flex-1']">
          <div class="flex flex-col gap-1">
            <StatusProportion :statuses="customer.statuses" />
            <span class="text-xs text-ink-muted tabular-nums">{{ activeTickets(customer) }} active</span>
          </div>
        </td>
        <td :class="[cell, 'text-sm']"><TargetsMet :customer="customer" /></td>
        <td :class="[cell, 'text-sm whitespace-nowrap text-ink-soft']">
          <time :datetime="customer.lastActivityAt" :title="formatDateTime(customer.lastActivityAt)">
            {{ formatRelative(customer.lastActivityAt) }}
          </time>
        </td>
      </tr>
    </tbody>
  </table>
</template>
