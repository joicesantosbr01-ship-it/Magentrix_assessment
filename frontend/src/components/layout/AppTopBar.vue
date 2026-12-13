<script setup lang="ts">
import ProjectSwitcher from './ProjectSwitcher.vue'
import ProjectTabs from './ProjectTabs.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { CURRENT_USER } from '@/config'
import { usePreferencesStore } from '@/stores/preferences'
import { useProjectsStore } from '@/stores/projects'

/** The one navigation bar: product, project switcher, the current project's pages, and who is signed in. */
const projects = useProjectsStore()
const preferences = usePreferencesStore()
</script>

<template>
  <header class="bg-brand-950 text-white">
    <div class="flex h-[52px] items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
      <RouterLink to="/projects" class="flex shrink-0 items-center gap-2.5 text-white no-underline" aria-label="Support Desk, all projects">
        <!-- A ticket stub: the product's mark is the object the whole interface is built around. -->
        <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
          <path
            d="M2 0h6.5a2 2 0 0 0 4 0H24a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H12.5a2 2 0 0 0-4 0H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z"
            fill="var(--color-brand-400)"
          />
          <path d="M10.5 4.5v11" stroke="var(--color-brand-950)" stroke-width="1.6" stroke-dasharray="0.1 3.2" stroke-linecap="round" />
        </svg>
        <span class="hidden font-display text-lg font-bold sm:inline">Support Desk</span>
      </RouterLink>

      <ProjectSwitcher />
      <ProjectTabs v-if="projects.current" :project-key="projects.current.key" class="hidden md:flex" />

      <div class="ml-auto flex shrink-0 items-center gap-2.5">
        <!-- Apart from the project tabs: customers are listed across all projects. -->
        <RouterLink v-slot="{ href, navigate, isActive }" :to="{ name: 'customers' }" custom>
          <a
            :href="href"
            :aria-current="isActive ? 'page' : undefined"
            aria-label="Customers"
            :class="[
              'flex h-9 items-center gap-1.5 rounded-(--radius-control) px-2.5 font-semibold no-underline hover:bg-white/10 focus-visible:outline-brand-300',
              isActive ? 'bg-white/15 text-white' : 'text-brand-300 hover:text-white',
            ]"
            @click="navigate"
          >
            <AppIcon name="users" :size="17" />
            <span class="hidden sm:inline">Customers</span>
          </a>
        </RouterLink>
        <button
          type="button"
          role="switch"
          :aria-checked="preferences.shortcutsEnabled"
          aria-label="Keyboard shortcuts"
          :title="`Keyboard shortcuts ${preferences.shortcutsEnabled ? 'on' : 'off'}: N for a new ticket, / to search`"
          :class="[
            'hidden size-8 items-center justify-center rounded-(--radius-control) hover:bg-white/10 focus-visible:outline-brand-300 sm:flex',
            preferences.shortcutsEnabled ? 'text-white' : 'text-brand-300 opacity-60',
          ]"
          @click="preferences.shortcutsEnabled = !preferences.shortcutsEnabled"
        >
          <AppIcon name="keyboard" :size="18" />
        </button>
        <span class="hidden text-right leading-tight lg:block">
          <span class="block text-sm font-semibold">{{ CURRENT_USER.name }}</span>
          <span class="block text-xs text-brand-300">{{ CURRENT_USER.role }}</span>
        </span>
        <span
          class="flex size-8 items-center justify-center rounded-full bg-brand-300 text-xs font-bold text-brand-950"
          :title="`${CURRENT_USER.name}, ${CURRENT_USER.role}`"
        >
          <span aria-hidden="true">{{ CURRENT_USER.initials }}</span>
          <span class="sr-only lg:hidden">{{ CURRENT_USER.name }}, {{ CURRENT_USER.role }}</span>
        </span>
      </div>
    </div>
    <ProjectTabs v-if="projects.current" :project-key="projects.current.key" class="flex border-t border-white/10 px-2 md:hidden" />
  </header>
</template>
