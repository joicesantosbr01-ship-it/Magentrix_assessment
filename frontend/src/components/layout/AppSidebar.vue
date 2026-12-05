<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import SavedViews from './SavedViews.vue'
import { CURRENT_USER } from '@/config'

const route = useRoute()
</script>

<template>
  <aside
    class="flex flex-col gap-3 bg-brand-950 px-4 py-4 text-brand-200 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:gap-7 md:overflow-y-auto md:py-6"
  >
    <div class="flex items-center justify-between gap-3">
      <RouterLink to="/" class="flex items-center gap-2.5 rounded-lg px-2 text-white no-underline">
        <span class="flex size-[34px] items-center justify-center rounded-[9px] bg-brand-600">
          <AppIcon name="ticket" :size="18" />
        </span>
        <span class="font-display text-[17px] font-bold">Support Desk</span>
      </RouterLink>
      <span
        class="flex size-[34px] items-center justify-center rounded-full bg-brand-300 text-[13px] font-bold text-[#2e1065] md:hidden"
        :title="`${CURRENT_USER.name}, ${CURRENT_USER.role}`"
        aria-hidden="true"
      >
        {{ CURRENT_USER.initials }}
      </span>
    </div>

    <!-- Below md the links form one horizontally scrolling row so content starts near the top. -->
    <div class="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:gap-7 md:overflow-visible md:p-0">
    <nav aria-label="Main" class="flex shrink-0 gap-1 md:flex-col">
      <RouterLink
        to="/"
        class="flex items-center gap-2.5 rounded-lg px-3 py-2.5 whitespace-nowrap text-brand-200 no-underline hover:bg-brand-nav-hover"
        :class="{ 'bg-brand-nav font-semibold !text-white': route.path === '/' && !route.query.view }"
        :aria-current="route.path === '/' && !route.query.view ? 'page' : undefined"
        active-class=""
        exact-active-class=""
      >
        <AppIcon name="dashboard" />
        Dashboard
      </RouterLink>
    </nav>

    <SavedViews />
    </div>

    <div class="mt-auto hidden items-center gap-2.5 border-t border-brand-nav pt-4 md:flex">
      <span class="flex size-[34px] items-center justify-center rounded-full bg-brand-300 text-[13px] font-bold text-[#2e1065]">
        {{ CURRENT_USER.initials }}
      </span>
      <div>
        <div class="font-semibold text-white">{{ CURRENT_USER.name }}</div>
        <div class="text-xs text-brand-400">{{ CURRENT_USER.role }}</div>
      </div>
    </div>
  </aside>
</template>
