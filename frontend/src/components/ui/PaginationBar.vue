<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import BaseButton from './BaseButton.vue'

const { page, pageSize, total } = defineProps<{ page: number; pageSize: number; total: number }>()
const emit = defineEmits<{ change: [page: number] }>()

const pageCount = computed(() => Math.max(1, Math.ceil(total / pageSize)))
const from = computed(() => (total === 0 ? 0 : (page - 1) * pageSize + 1))
const to = computed(() => Math.min(total, page * pageSize))
</script>

<template>
  <nav aria-label="Pagination" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[13px] text-ink-muted">
    <p aria-live="polite">
      Showing <strong class="font-semibold text-ink">{{ from }}–{{ to }}</strong> of
      <strong class="font-semibold text-ink">{{ total }}</strong> tickets
    </p>
    <div v-if="pageCount > 1" class="flex items-center gap-2">
      <BaseButton size="sm" icon="chevronLeft" :disabled="page <= 1" @click="emit('change', page - 1)">Previous</BaseButton>
      <span class="px-1 tabular-nums">Page {{ page }} of {{ pageCount }}</span>
      <BaseButton size="sm" :disabled="page >= pageCount" @click="emit('change', page + 1)">
        Next
        <AppIcon name="chevronRight" :size="16" />
      </BaseButton>
    </div>
  </nav>
</template>
