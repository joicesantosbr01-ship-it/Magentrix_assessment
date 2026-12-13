<script setup lang="ts">
import { computed } from 'vue'
import StatusKey from './StatusKey.vue'
import { describeStatuses, statusSegments } from './statusSegments'
import type { CustomerOverview } from '@/types/customer'

/** How far a customer's tickets have got: one bar split by status, optionally with the counts under it. */
const { statuses, legend = false } = defineProps<{ statuses: CustomerOverview['statuses']; legend?: boolean }>()

const segments = computed(() => statusSegments(statuses))
const description = computed(() => describeStatuses(segments.value))
</script>

<template>
  <div class="flex flex-col gap-2">
    <div role="img" :aria-label="description" :title="description" class="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-track">
      <span
        v-for="segment in segments"
        v-show="segment.count > 0"
        :key="segment.status"
        :class="['h-full transition-[flex-grow] duration-300', segment.background]"
        :style="{ flexGrow: segment.count }"
      />
    </div>
    <StatusKey v-if="legend" :segments="segments" />
  </div>
</template>
