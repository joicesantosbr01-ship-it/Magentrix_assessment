<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import TicketForm, { type SubmitOutcome, type TicketFormValues } from './TicketForm.vue'
import { useTicketLink } from '@/composables/useTicketLink'
import { useUnsavedWarning } from '@/composables/useUnsavedWarning'
import { useLabelsStore } from '@/stores/labels'
import { useProjectsStore } from '@/stores/projects'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { isAllProjects } from '@/types/project'

/** Creates a ticket in the current project; in the all-projects view it asks which one. */
const open = defineModel<boolean>('open', { required: true })

const router = useRouter()
const ticketLink = useTicketLink()
const labels = useLabelsStore()
const projects = useProjectsStore()
const tickets = useTicketsStore()
const toasts = useToastStore()
const team = useTeamStore()
void team.load()
void projects.load()

const inAllProjects = computed(() => isAllProjects(projects.currentKey))
const chosenProject = shallowRef('')
/** The project picked in the list; the first one until the manager chooses. */
const selectedProject = computed({
  get: () => chosenProject.value || projects.list[0]?.key || '',
  set: (key: string) => (chosenProject.value = key),
})
const projectOptions = computed(() => projects.list.map((p) => ({ value: p.key, label: `${p.name} (${p.key})` })))
const targetProject = computed(() => (inAllProjects.value ? selectedProject.value || null : projects.currentKey))

const EMPTY: TicketFormValues = {
  title: '',
  description: '',
  customerName: '',
  customerEmail: '',
  priority: 'Medium',
  assignee: '',
  type: 'Question',
  labels: [],
}

const form = useTemplateRef<InstanceType<typeof TicketForm>>('form')
const hasTyped = () => open.value && !!form.value?.isDirty()
useUnsavedWarning(hasTyped)

const confirmingDiscard = shallowRef(false)
const creating = shallowRef(false)
/** Escape and a stray click outside must not throw away a written ticket. Cancel says it outright, so it is not asked. */
function canClose() {
  // Already on its way: discarding would not stop it, so the dialog stays until the answer.
  if (creating.value) return false
  confirmingDiscard.value = hasTyped()
  return !confirmingDiscard.value
}

async function create(values: TicketFormValues): Promise<SubmitOutcome> {
  const projectKey = targetProject.value
  if (!projectKey) return { ok: false }
  creating.value = true
  const result = await tickets.createTicket({
    title: values.title.trim(),
    description: values.description.trim(),
    customerName: values.customerName.trim(),
    customerEmail: values.customerEmail.trim(),
    priority: values.priority,
    assignee: values.assignee || null,
    type: values.type,
    labels: values.labels,
    projectKey,
  })
  creating.value = false
  if (result.ok) {
    open.value = false
    const { id, key } = result.ticket
    toasts.success(`${key} created`, {
      action: { label: 'View', run: () => void router.push(ticketLink({ id, projectKey })) },
    })
    return { ok: true }
  }
  // Field problems go next to the inputs; anything else gets a toast and the form keeps its text.
  if (Object.keys(result.error.fieldErrors).length === 0) {
    toasts.error(
      result.error.isNetworkError
        ? "Couldn't create the ticket: the server can't be reached."
        : `Couldn't create the ticket: ${result.error.message}`,
    )
  }
  return { ok: false, fieldErrors: result.error.fieldErrors }
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="inAllProjects ? 'New ticket' : `New ${projects.current?.name ?? ''} ticket`"
    size="lg"
    :can-close="canClose"
  >
    <!-- v-if remounts the form so each opening starts empty -->
    <div v-if="open" class="flex flex-col gap-4">
      <BaseSelect v-if="inAllProjects" v-model="selectedProject" label="Project" :options="projectOptions" />
      <TicketForm
        ref="form"
        mode="create"
        :initial="EMPTY"
        :team="team.members"
        :label-suggestions="targetProject ? labels.forProject(targetProject) : []"
        :submit="create"
        submit-label="Create ticket"
        @cancel="open = false"
      />
    </div>
  </BaseDialog>
  <ConfirmDialog
    v-model:open="confirmingDiscard"
    title="Discard this ticket?"
    message="What you have typed will be lost."
    confirm-label="Discard"
    @confirm="open = false"
  />
</template>
