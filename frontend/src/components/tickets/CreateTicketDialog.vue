<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import TicketForm, { type SubmitOutcome, type TicketFormValues } from './TicketForm.vue'
import { useTicketLink } from '@/composables/useTicketLink'
import { useLabelsStore } from '@/stores/labels'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'

/**
 * Creates a ticket in the current project. It goes to the backlog unless "Add to active sprint" is
 * ticked, which the board ticks by default so a ticket created there shows up on it.
 */
const open = defineModel<boolean>('open', { required: true })

const { defaultToActiveSprint = false } = defineProps<{ defaultToActiveSprint?: boolean }>()

const router = useRouter()
const ticketLink = useTicketLink()
const labels = useLabelsStore()
const projects = useProjectsStore()
const sprints = useSprintsStore()
const tickets = useTicketsStore()
const toasts = useToastStore()
const team = useTeamStore()
void team.load()

const EMPTY: TicketFormValues = { title: '', description: '', customerName: '', customerEmail: '', priority: 'Medium', assignee: '', storyPoints: '', type: 'Question', labels: [] }

const activeSprint = computed(() => sprints.active)
const addToSprint = shallowRef(false)
watch(open, (isOpen) => {
  if (isOpen) addToSprint.value = defaultToActiveSprint && !!activeSprint.value
})

async function create(values: TicketFormValues): Promise<SubmitOutcome> {
  const projectKey = projects.currentKey
  if (!projectKey) return { ok: false }
  const sprint = addToSprint.value ? activeSprint.value : null
  const result = await tickets.createTicket({
    title: values.title.trim(),
    description: values.description.trim(),
    customerName: values.customerName.trim(),
    customerEmail: values.customerEmail.trim(),
    priority: values.priority,
    assignee: values.assignee || null,
    storyPoints: values.storyPoints ? Number(values.storyPoints) : null,
    type: values.type,
    labels: values.labels,
    projectKey,
    sprintId: sprint?.id ?? null,
  })
  if (result.ok) {
    open.value = false
    const { id, key } = result.ticket
    toasts.success(sprint ? `${key} created in ${sprint.name}` : `${key} created in the backlog`, {
      action: { label: 'View', run: () => void router.push(ticketLink({ id, projectKey })) },
    })
    return { ok: true }
  }
  // Field problems go next to the inputs; anything else gets a toast and the form keeps its text.
  if (Object.keys(result.error.fieldErrors).length === 0) {
    toasts.error(result.error.isNetworkError ? "Couldn't create the ticket: the server can't be reached." : `Couldn't create the ticket: ${result.error.message}`)
  }
  return { ok: false, fieldErrors: result.error.fieldErrors }
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="`New ${projects.current?.name ?? ''} ticket`" size="lg">
    <!-- v-if remounts the form so each opening starts empty -->
    <TicketForm v-if="open" mode="create" :initial="EMPTY" :team="team.members" :label-suggestions="projects.currentKey ? labels.forProject(projects.currentKey) : []" :submit="create" submit-label="Create ticket" @cancel="open = false">
      <label v-if="activeSprint" class="flex items-center gap-2.5 text-ink-soft">
        <input v-model="addToSprint" type="checkbox" class="size-4 accent-brand-700" />
        Add to the active sprint ({{ activeSprint.name }})
      </label>
    </TicketForm>
  </BaseDialog>
</template>
