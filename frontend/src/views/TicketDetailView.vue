<script setup lang="ts">
import { computed, watch, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import TicketDetail from '@/components/ticket-detail/TicketDetail.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useProjectLink } from '@/composables/useProjectLink'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'
import { isAllProjects } from '@/types/project'
import type { Ticket } from '@/types/ticket'

/** A ticket on its own page: what a shared link, a new tab or "Open full page" in the side panel shows. */
const { id } = defineProps<{ id: number }>()

const router = useRouter()
const tickets = useTicketsStore()
const projects = useProjectsStore()
void projects.load()

const ticket = computed(() => tickets.byId[id] ?? null)
const back = useProjectLink(() => ticket.value?.projectKey)
const backLinkClasses =
  'inline-flex h-[38px] items-center rounded-(--radius-control) border-[1.5px] border-brand-300 px-3.5 font-semibold text-brand-900 no-underline hover:bg-brand-100'

// A ticket link can be opened from anywhere: its project becomes the current one, so the top bar,
// and the back link belong to this ticket.
watch(
  () => ticket.value?.projectKey,
  (projectKey) => {
    // From the all-projects view the ticket stays in it, so Back returns there.
    if (!projectKey || isAllProjects(projects.currentKey)) return
    projects.setCurrent(projectKey)
  },
  { immediate: true },
)

const project = computed(() => (isAllProjects(projects.currentKey) ? projects.everything : projects.find(ticket.value?.projectKey)))

watchEffect(() => {
  if (ticket.value) document.title = `${ticket.value.key} ${ticket.value.title} · Support Desk`
})

async function onDelete(target: Ticket) {
  // Leave first: leaving a page sends pending deletes, and this one should keep its Undo window.
  await router.push(back.to.value)
  tickets.deleteTicket(target.id)
  // The page that held focus is gone: carry on from the content of the one shown now, not from <body>.
  document.getElementById('main')?.focus()
}
</script>

<template>
  <div class="mx-auto flex max-w-[1180px] flex-col gap-5">
    <nav aria-label="Breadcrumb">
      <ol class="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
        <li>
          <RouterLink :to="back.to.value" class="inline-flex items-center gap-1 font-semibold text-brand-800 no-underline hover:underline">
            <AppIcon name="arrowLeft" :size="14" />
            <template v-if="project">{{ project.name }} {{ back.label.value.toLowerCase() }}</template>
            <template v-else>Projects</template>
          </RouterLink>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{{ ticket?.key ?? `Ticket ${id}` }}</li>
      </ol>
    </nav>

    <TicketDetail :id="id" @delete="onDelete">
      <template #not-found>
        <RouterLink :to="back.to.value" :class="backLinkClasses">Back to {{ project ? back.label.value.toLowerCase() : 'projects' }}</RouterLink>
      </template>
    </TicketDetail>
  </div>
</template>
