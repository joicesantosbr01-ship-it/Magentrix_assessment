<script setup lang="ts">
import { computed, shallowRef, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/ui/BaseButton.vue'
import TicketDrawer from '@/components/ticket-detail/TicketDrawer.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useOpenTicket } from '@/composables/useTicketLink'
import { useTicketQueue } from '@/composables/useTicketQueue'
import { useBoardStore } from '@/stores/board'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'
import { TICKET_STATUSES } from '@/types/ticket'

/**
 * Resolves the project in the URL and makes it the current one for every store, then shows the page.
 * The page is keyed by project, so switching project starts it fresh instead of showing the old rows.
 * It also hosts the ticket side panel, so every project page opens tickets the same way.
 */
const { projectKey } = defineProps<{ projectKey: string }>()

const projects = useProjectsStore()
const tickets = useTicketsStore()
const board = useBoardStore()
void projects.load()

const project = computed(() => projects.find(projectKey))

// A ticket opened from the board or list slides in over the page (?ticket=12).
const openTicket = useOpenTicket()
const route = useRoute()

/** The tickets listed on the page behind the panel: the list's rows, or the board column that holds the ticket. */
function listedWith(id: number): readonly number[] {
  if (route.name === 'tickets') return tickets.listIds
  if (route.name !== 'board') return []
  const status = TICKET_STATUSES.find((s) => board.columns[s].ids.includes(id))
  return status ? board.cardsIn(status).map((t) => t.id) : []
}
const queue = useTicketQueue(() => openTicket.id.value, listedWith)

watch(
  () => project.value?.key ?? null,
  (key, previous) => {
    if (!key) return
    if (previous && previous !== key) tickets.resetList()
    projects.setCurrent(key)
  },
  { immediate: true },
)

// The list may predate a project a colleague created since: look again once before saying it doesn't exist.
const rechecked = new Set<string>()
const rechecking = shallowRef(false)
watch(
  () => (projects.status === 'ready' && !project.value ? projectKey.toUpperCase() : null),
  async (missing) => {
    if (!missing) return
    if (!rechecked.has(missing)) {
      rechecked.add(missing)
      rechecking.value = true
      await projects.refresh()
      rechecking.value = false
      if (project.value) return
    }
    projects.setCurrent(null)
  },
  { immediate: true },
)

const notFound = computed(() => projects.status === 'ready' && !rechecking.value && !project.value)
// The router titles the page before it is known that the project doesn't exist ("Board · Support Desk").
watchEffect(
  () => {
    void route.path // every page under an unknown key is the same not-found page
    if (notFound.value) document.title = 'Project not found · Support Desk'
  },
  { flush: 'post' },
)
</script>

<template>
  <template v-if="project">
    <RouterView :key="project.key" />
    <TicketDrawer :ticket-id="openTicket.id.value" :queue="queue" @show="openTicket.show($event)" @close="openTicket.close()" />
  </template>
  <div v-else-if="projects.status === 'error'">
    <EmptyState
      tone="danger"
      icon="alertCircle"
      title="Couldn't load projects"
      message="The server can't be reached. Check that the API is running, then try again."
    >
      <BaseButton variant="primary" icon="refresh" @click="projects.load()">Try again</BaseButton>
    </EmptyState>
  </div>
  <div v-else-if="notFound">
    <EmptyState heading-level="h1" icon="alert" title="Project not found" :message="`There is no project with the key ${projectKey.toUpperCase()}.`">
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
