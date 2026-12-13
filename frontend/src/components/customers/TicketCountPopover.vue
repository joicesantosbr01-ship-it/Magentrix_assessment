<script setup lang="ts">
import { computed, shallowRef, useId } from 'vue'
import PriorityToken from './PriorityToken.vue'
import type { CustomerOverview } from '@/types/customer'

/**
 * A customer's ticket count with a token per priority, and a popup with the detail. The popup opens on hover,
 * keyboard focus or tap, so no one needs a mouse to read it, and Escape closes it.
 */
const {
  customer,
  total = true,
  below = false,
} = defineProps<{
  customer: CustomerOverview
  /** Show the total in front of the tokens; off where the total is already on screen. */
  total?: boolean
  /** Always open under the count: for a count at the left edge of its box. */
  below?: boolean
}>()

const id = useId()
const open = shallowRef(false)

const rows = computed(() => [
  { priority: 'High' as const, ...customer.priorities.high },
  { priority: 'Medium' as const, ...customer.priorities.medium },
  { priority: 'Low' as const, ...customer.priorities.low },
])
const summary = computed(
  () =>
    `${customer.ticketCount} ${customer.ticketCount === 1 ? 'ticket' : 'tickets'}: ` +
    rows.value.map((r) => `${r.total} ${r.priority.toLowerCase()}`).join(', ') +
    ' priority',
)
</script>

<template>
  <div class="relative inline-block" @mouseenter="open = true" @mouseleave="open = false" @keydown.esc.stop="open = false">
    <button
      type="button"
      :aria-label="summary"
      :aria-describedby="open ? id : undefined"
      :aria-expanded="open"
      class="flex items-center gap-3 rounded-(--radius-float) px-2 py-1 transition-colors hover:bg-brand-100"
      @click="open = true"
      @focus="open = true"
      @blur="open = false"
    >
      <span v-if="total" class="min-w-6 text-left font-display text-2xl font-bold text-ink tabular-nums">{{ customer.ticketCount }}</span>
      <span class="flex items-center gap-2.5" aria-hidden="true">
        <PriorityToken v-for="row in rows" :key="row.priority" :priority="row.priority" :count="row.total" />
      </span>
    </button>

    <!-- To the left of the count where there is room for it, else under it. -->
    <div
      v-if="open"
      :id="id"
      role="tooltip"
      :class="[
        'absolute top-full left-0 z-20 w-64 animate-float-in rounded-(--radius-float) bg-white p-3 text-sm text-ink shadow-(--shadow-float)',
        !below && 'md:top-1/2 md:right-full md:left-auto md:mr-2 md:-translate-y-1/2',
      ]"
    >
      <dl class="flex flex-col gap-1.5">
        <div v-for="row in rows" :key="row.priority" class="flex items-center justify-between gap-3">
          <dt class="flex items-center gap-2 font-semibold">
            <PriorityToken :priority="row.priority" aria-hidden="true" />
            {{ row.priority }}
          </dt>
          <dd class="tabular-nums">
            {{ row.total }} <span class="text-ink-muted">({{ row.active }} active)</span>
          </dd>
        </div>
      </dl>
      <p class="mt-2.5 flex flex-wrap gap-1.5 border-t border-line pt-2.5">
        <span
          v-for="project in customer.projects"
          :key="project.key"
          class="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-900"
        >
          {{ project.key }} {{ project.total }}
        </span>
      </p>
    </div>
  </div>
</template>
