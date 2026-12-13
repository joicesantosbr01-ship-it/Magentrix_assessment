<script setup lang="ts">
import { computed } from 'vue'
import CustomerAvatar from './CustomerAvatar.vue'
import DetailsLink from './DetailsLink.vue'
import { describeStatuses, statusSegments } from './statusSegments'
import type { CustomerViewProps } from './viewProps'

/**
 * One bar per customer on a shared scale, so who raises the most, and how much of it is still waiting, shows
 * from the shape of the page.
 */
const { customers, boardLink, detailsLink } = defineProps<CustomerViewProps>()

const most = computed(() => Math.max(1, ...customers.map((c) => c.ticketCount)))
const rows = computed(() =>
  customers.map((customer) => {
    const segments = statusSegments(customer.statuses)
    return { customer, segments, description: describeStatuses(segments), width: (customer.ticketCount / most.value) * 100 }
  }),
)
</script>

<template>
  <ul class="flex flex-col gap-1">
    <li
      v-for="row in rows"
      :key="row.customer.email"
      class="grid grid-cols-1 items-center gap-x-4 gap-y-1 rounded-(--radius-control) px-2 py-1.5 transition-colors hover:bg-brand-100 sm:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <RouterLink
        :to="boardLink(row.customer)"
        :title="`Show ${row.customer.name}'s tickets on the board`"
        class="flex min-w-0 items-center gap-2.5 font-semibold text-ink no-underline hover:text-brand-700 hover:underline"
      >
        <CustomerAvatar :name="row.customer.name" :email="row.customer.email" :size="30" />
        <span class="truncate">{{ row.customer.name }}</span>
      </RouterLink>
      <div class="flex items-center gap-2.5">
        <div class="flex-1">
          <div role="img" :aria-label="row.description" class="flex h-6 gap-0.5 overflow-hidden rounded-md" :style="{ width: `${row.width}%` }">
            <span
              v-for="segment in row.segments"
              v-show="segment.count > 0"
              :key="segment.status"
              :title="`${segment.label} ${segment.count}`"
              :class="['flex h-full min-w-5 items-center justify-center text-xs font-bold', segment.background]"
              :style="{ flex: `${segment.count} 1 0` }"
            >
              <!-- Ink on a white chip reads on every segment colour, light or dark. -->
              <span class="rounded-full bg-white/85 px-1.5 leading-4 text-ink tabular-nums" aria-hidden="true">{{ segment.count }}</span>
            </span>
          </div>
        </div>
        <span class="w-8 text-right font-display text-lg font-bold text-ink tabular-nums">{{ row.customer.ticketCount }}</span>
        <DetailsLink :to="detailsLink(row.customer)" :name="row.customer.name" />
      </div>
    </li>
  </ul>
</template>
