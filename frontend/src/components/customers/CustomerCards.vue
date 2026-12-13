<script setup lang="ts">
import CustomerAvatar from './CustomerAvatar.vue'
import DetailsLink from './DetailsLink.vue'
import StatusDonut from './StatusDonut.vue'
import StatusKey from './StatusKey.vue'
import TargetsMet from './TargetsMet.vue'
import TicketCountPopover from './TicketCountPopover.vue'
import { statusSegments } from './statusSegments'
import type { CustomerViewProps } from './viewProps'
import { formatDateTime, formatRelative } from '@/utils/format'

/**
 * Each customer as a pass: who they are above the tear line, how their tickets stand below it. The perforation
 * is the ticket's, so the card belongs to the same desk.
 */
const { customers, boardLink, detailsLink } = defineProps<CustomerViewProps>()
</script>

<template>
  <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-5">
    <li
      v-for="customer in customers"
      :key="customer.email"
      class="relative flex flex-col rounded-[14px] bg-white has-[[role=tooltip]]:z-10 shadow-(--shadow-ticket) transition duration-200 ease-(--ease-settle) focus-within:shadow-(--shadow-lift) hover:-translate-y-1 hover:shadow-(--shadow-lift)"
    >
      <div class="flex items-center gap-3 rounded-t-[14px] bg-brand-900 px-4 py-4 text-white">
        <CustomerAvatar :name="customer.name" :email="customer.email" :size="46" />
        <div class="min-w-0">
          <h2 class="truncate text-lg leading-tight font-bold">
            <!-- The link covers the band, so the whole top of the card opens the board. -->
            <RouterLink
              :to="boardLink(customer)"
              :title="`Show ${customer.name}'s tickets on the board`"
              class="text-white no-underline after:absolute after:inset-x-0 after:top-0 after:h-20"
            >
              {{ customer.name }}
            </RouterLink>
          </h2>
          <p class="truncate text-sm text-brand-300" :title="customer.email">{{ customer.email }}</p>
        </div>
      </div>

      <!-- The tear line, with a notch bitten out of each side. -->
      <div class="relative h-0" aria-hidden="true">
        <span class="absolute -top-2 -left-2 size-4 rounded-full bg-canvas" />
        <span class="absolute -top-2 -right-2 size-4 rounded-full bg-canvas" />
        <span class="absolute inset-x-3 -top-px border-t-2 border-dashed border-white" />
      </div>

      <div class="flex flex-1 flex-col gap-3 px-4 pt-5 pb-4">
        <div class="flex items-center gap-5">
          <StatusDonut :statuses="customer.statuses" />
          <StatusKey :segments="statusSegments(customer.statuses)" column class="flex-1" />
        </div>
        <div class="flex items-center justify-between gap-2">
          <TicketCountPopover :customer="customer" :total="false" below class="-ml-2" />
          <DetailsLink :to="detailsLink(customer)" :name="customer.name" />
        </div>
        <div class="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <TargetsMet :customer="customer" />
          <time class="text-ink-muted" :datetime="customer.lastActivityAt" :title="formatDateTime(customer.lastActivityAt)">
            {{ formatRelative(customer.lastActivityAt) }}
          </time>
        </div>
      </div>
    </li>
  </ul>
</template>
