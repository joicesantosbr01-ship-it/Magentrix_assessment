<script setup lang="ts">
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import { CUSTOMER_VIEWS, type CustomerViewStyle } from '@/utils/customers'

/** Chooses how the customers are drawn. The chosen style is lifted out of a violet track. */
const model = defineModel<CustomerViewStyle>({ required: true })

const ICONS: Record<CustomerViewStyle, IconName> = { list: 'list', cards: 'dashboard', compact: 'rows', chart: 'bars' }
</script>

<template>
  <div role="group" aria-label="View style" class="flex gap-1 rounded-(--radius-float) bg-brand-100 p-1">
    <button
      v-for="view in CUSTOMER_VIEWS"
      :key="view.value"
      type="button"
      :aria-pressed="model === view.value"
      :aria-label="view.label"
      :title="view.label"
      :class="[
        'flex h-8 items-center gap-1.5 rounded-(--radius-control) px-3 text-sm font-semibold transition duration-200 ease-(--ease-settle)',
        model === view.value ? 'bg-brand-700 text-white shadow-(--shadow-ticket)' : 'text-brand-900 hover:bg-white/70',
      ]"
      @click="model = view.value"
    >
      <AppIcon :name="ICONS[view.value]" :size="15" />
      <span class="hidden sm:inline">{{ view.label }}</span>
    </button>
  </div>
</template>
