<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/** The way to a customer's panel (status counts, tickets, timeline); the name itself leads to the board. */
defineProps<{ to: RouteLocationRaw; name: string }>()
</script>

<template>
  <RouterLink
    :to="to"
    :aria-label="`Details for ${name}`"
    class="inline-flex h-7 items-center rounded-(--radius-control) px-2 text-sm font-semibold text-brand-800 no-underline hover:bg-brand-100 hover:underline"
  >
    Details
  </RouterLink>
</template>
