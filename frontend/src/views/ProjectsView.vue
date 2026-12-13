<script setup lang="ts">
import { shallowRef } from 'vue'
import CreateProjectDialog from '@/components/projects/CreateProjectDialog.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useProjectsStore } from '@/stores/projects'
import { projectColour } from '@/utils/projectColour'

/** Every project with what is active in it. Opening one goes to its board. */
const projects = useProjectsStore()
// The counts change with every ticket edit, so coming back here reloads them (the list stays on screen meanwhile).
void (projects.status === 'ready' ? projects.refresh() : projects.load())
projects.setCurrent(null)

const creating = shallowRef(false)
</script>

<template>
  <div class="mx-auto flex max-w-[960px] flex-col gap-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-3xl leading-tight font-bold text-ink">Projects</h1>
        <p class="text-ink-muted">Each project has its own tickets and board.</p>
      </div>
      <BaseButton variant="primary" icon="plus" @click="creating = true">New project</BaseButton>
    </header>

    <div
      v-if="projects.status === 'loading' || projects.status === 'idle'"
      aria-busy="true"
      aria-label="Loading projects"
      class="rule-top divide-y divide-line"
    >
      <div v-for="i in 3" :key="i" class="flex items-center gap-4 py-4" aria-hidden="true">
        <div class="h-6 w-14 animate-skeleton rounded bg-track" />
        <div class="h-4 w-48 animate-skeleton rounded bg-track" />
      </div>
    </div>

    <EmptyState
      v-else-if="projects.status === 'error'"
      tone="danger"
      icon="alertCircle"
      title="Couldn't load projects"
      message="The server can't be reached. Check that the API is running, then try again."
    >
      <BaseButton variant="primary" icon="refresh" @click="projects.load()">Try again</BaseButton>
    </EmptyState>

    <EmptyState v-else-if="projects.list.length === 0" icon="folder" title="No projects yet" message="Create a project to start collecting tickets.">
      <BaseButton variant="primary" icon="plus" @click="creating = true">New project</BaseButton>
    </EmptyState>

    <ul v-else class="rule-top divide-y divide-line border-b border-line">
      <li>
        <RouterLink
          :to="{ name: 'board', params: { key: projects.everything.key } }"
          class="group flex flex-wrap items-center gap-x-5 gap-y-1 px-1 py-4 text-ink no-underline hover:bg-lane"
        >
          <span class="flex w-16 shrink-0 text-brand-800"><AppIcon name="folder" :size="26" /></span>
          <span class="flex min-w-40 flex-1 flex-col leading-snug">
            <span class="text-lg font-semibold group-hover:underline">{{ projects.everything.name }}</span>
            <span class="text-sm text-ink-muted">Every ticket in one board and list</span>
          </span>
          <span class="flex items-baseline gap-1.5 whitespace-nowrap text-ink-muted">
            <span class="font-display text-xl font-bold text-ink tabular-nums">{{ projects.everything.activeTickets }}</span>
            open or in progress
          </span>
          <AppIcon name="chevronRight" :size="18" class="text-ink-faint" />
        </RouterLink>
      </li>
      <li v-for="project in projects.list" :key="project.key">
        <RouterLink
          :to="{ name: 'board', params: { key: project.key } }"
          class="group flex flex-wrap items-center gap-x-5 gap-y-1 px-1 py-4 text-ink no-underline hover:bg-lane"
        >
          <span class="w-16 shrink-0 font-display text-xl font-bold" :style="{ color: projectColour(project.key) }">{{ project.key }}</span>
          <span class="flex min-w-40 flex-1 flex-col leading-snug">
            <span class="text-lg font-semibold group-hover:underline">{{ project.name }}</span>
          </span>
          <span class="flex items-baseline gap-1.5 whitespace-nowrap text-ink-muted">
            <span class="font-display text-xl font-bold text-ink tabular-nums">{{ project.activeTickets }}</span>
            open or in progress
          </span>
          <AppIcon name="chevronRight" :size="18" class="text-ink-faint" />
        </RouterLink>
      </li>
    </ul>

    <CreateProjectDialog v-model:open="creating" />
  </div>
</template>
