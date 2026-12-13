<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import CustomerAvatar from '@/components/customers/CustomerAvatar.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { highlightSummary } from '@/utils/highlight'

/**
 * Says whose tickets are picked out on the board, in words as well as in purple, how many are in view,
 * and how to stop the pulsing or leave. A flat strip: only tickets are raised.
 */
const { name, email, count, more, listLink, pulsing } = defineProps<{
  name: string
  email: string
  /** Their tickets on the board right now. */
  count: number
  /** Some column has tickets still to load, so there may be more than `count`. */
  more: boolean
  /** Their tickets on the Tickets page. */
  listLink: RouteLocationRaw
  /** Their cards are pulsing. */
  pulsing: boolean
}>()

const emit = defineEmits<{ clear: []; togglePulse: [] }>()

const summary = computed(() => highlightSummary(count, more))
</script>

<template>
  <div role="status" class="flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-brand-600 bg-brand-50 py-2.5 pr-3 pl-4" data-highlight-bar>
    <CustomerAvatar :name="name" :email="email" :size="34" />
    <p class="min-w-0 flex-1 leading-snug text-ink">
      <strong class="font-semibold text-brand-800">{{ name }}</strong>
      <span class="text-ink-soft"> · {{ summary }}</span>
      <span class="block truncate text-sm text-ink-muted">{{ email }}</span>
    </p>
    <RouterLink :to="listLink" class="font-semibold text-brand-800 hover:underline">See them in the list</RouterLink>
    <BaseButton size="sm" variant="ghost" data-pulse-toggle @click="emit('togglePulse')">{{ pulsing ? 'Stop pulsing' : 'Pulse' }}</BaseButton>
    <BaseButton size="sm" @click="emit('clear')">Clear highlight</BaseButton>
  </div>
</template>
