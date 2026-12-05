<script setup lang="ts">
import AppIcon, { type IconName } from '@/components/ui/AppIcon.vue'
import type { ProjectPage } from '@/types/project'

/** The three pages of a project. The current one is marked for assistive technology and by a bar under it. */
const { projectKey } = defineProps<{ projectKey: string }>()

const TABS: { page: ProjectPage; label: string; icon: IconName }[] = [
  { page: 'board', label: 'Board', icon: 'board' },
  { page: 'backlog', label: 'Backlog', icon: 'backlog' },
  { page: 'tickets', label: 'Tickets', icon: 'list' },
]
</script>

<template>
  <nav aria-label="Project pages" class="items-stretch gap-1 self-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
    <RouterLink
      v-for="tab in TABS"
      :key="tab.page"
      v-slot="{ href, navigate, isActive }"
      :to="{ name: tab.page, params: { key: projectKey } }"
      custom
    >
      <a
        :href="href"
        :aria-current="isActive ? 'page' : undefined"
        :class="[
          'relative flex h-[44px] items-center gap-1.5 px-3 text-base font-semibold whitespace-nowrap no-underline md:h-auto',
          'focus-visible:outline-brand-300',
          isActive ? 'text-white' : 'text-brand-300 hover:text-white',
        ]"
        @click="navigate"
      >
        <AppIcon :name="tab.icon" :size="16" />
        {{ tab.label }}
        <span v-if="isActive" class="absolute inset-x-3 bottom-0 h-[3px] rounded-t-sm bg-brand-400" aria-hidden="true" />
      </a>
    </RouterLink>
  </nav>
</template>
