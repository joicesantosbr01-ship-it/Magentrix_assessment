<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import TicketForm, { type SubmitOutcome, type TicketFormValues } from './TicketForm.vue'
import { useTeamStore } from '@/stores/team'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'

const open = defineModel<boolean>('open', { required: true })

const router = useRouter()
const tickets = useTicketsStore()
const toasts = useToastStore()
const team = useTeamStore()
team.load()

const EMPTY: TicketFormValues = { title: '', description: '', customerName: '', customerEmail: '', priority: 'Medium', assignee: '' }

async function create(values: TicketFormValues): Promise<SubmitOutcome> {
  const result = await tickets.createTicket({
    title: values.title.trim(),
    description: values.description.trim(),
    customerName: values.customerName.trim(),
    customerEmail: values.customerEmail.trim(),
    priority: values.priority,
    assignee: values.assignee || null,
  })
  if (result.ok) {
    open.value = false
    const id = result.ticket.id
    toasts.success(`Ticket #${id} created`, {
      action: { label: 'View', run: () => void router.push({ name: 'ticket-detail', params: { id } }) },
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
  <BaseDialog v-model:open="open" title="New ticket" size="lg">
    <!-- v-if remounts the form so each opening starts empty -->
    <TicketForm v-if="open" mode="create" :initial="EMPTY" :team="team.members" :submit="create" submit-label="Create ticket" @cancel="open = false" />
  </BaseDialog>
</template>
