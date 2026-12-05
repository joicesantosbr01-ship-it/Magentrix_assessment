<script setup lang="ts">
import { computed, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import { useTicketsStore } from '@/stores/tickets'

/**
 * Resolves the project in the URL and makes it the current one for every store, then shows the page.
 * The page is keyed by project, so switching project starts it fresh instead of showing the old rows.
 */
const { projectKey } = defineProps<{ projectKey: string }>()

const projects = useProjectsStore()
const sprints = useSprintsStore()
const tickets = useTicketsStore()
void projects.load()

const project = computed(() => projects.find(projectKey))

watch(
  () => project.value?.key ?? null,
  (key, previous) => {
    if (!key) return
    if (previous && previous !== key) tickets.resetList()
    projects.setCurrent(key)
    void sprints.load(key)
  },
  { immediate: true },
)

watch(
  () => projects.status === 'ready' && !project.value,
  (missing) => {
    if (missing) projects.setCurrent(null)
  },
  { immediate: true },
)
</script>

<template>
  <RouterView v-if="project" :key="project.key" />
  <div v-else-if="projects.status === 'error'">
    <EmptyState tone="danger" icon="alertCircle" title="Couldn't load projects" message="The server can't be reached. Check that the API is running, then try again.">
      <BaseButton variant="primary" icon="refresh" @click="projects.load()">Try again</BaseButton>
    </EmptyState>
  </div>
  <div v-else-if="projects.status === 'ready'">
    <EmptyState icon="alert" title="Project not found" :message="`There is no project with the key ${projectKey.toUpperCase()}.`">
      <RouterLink
        :to="{ name: 'projects' }"
        class="inline-flex h-[38px] items-center rounded-(--radius-control) border-[1.5px] border-brand-300 px-3.5 font-semibold text-brand-900 no-underline hover:bg-brand-100"
      >
        See all projects
      </RouterLink>
    </EmptyState>
  </div>
  <div v-else aria-busy="true" aria-label="Loading project" class="flex flex-col gap-4">
    <div class="h-8 w-64 animate-skeleton rounded bg-track" />
    <div class="h-40 animate-skeleton rounded bg-track" />
  </div>
</template>
