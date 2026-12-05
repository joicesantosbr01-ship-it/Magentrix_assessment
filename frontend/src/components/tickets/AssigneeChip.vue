<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import { initials } from '@/utils/format'

const { name } = defineProps<{ name: string | null }>()
</script>

<template>
  <span v-if="name" class="inline-flex items-center gap-2 whitespace-nowrap text-ink-soft">
    <span
      class="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800"
      aria-hidden="true"
    >
      {{ initials(name) }}
    </span>
    {{ name }}
  </span>
  <span v-else class="inline-flex items-center gap-2 whitespace-nowrap text-ink-faint">
    <span class="flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-ink-faint/50" aria-hidden="true">
      <AppIcon name="userX" :size="12" />
    </span>
    Unassigned
  </span>
</template>
