<script setup lang="ts">
import { computed } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { UNDO_WINDOW_MS } from '@/config'
import type { Ticket } from '@/types/ticket'

/** Asks before deleting, naming the ticket. Open it by setting the ticket; it clears it on close. */
const ticket = defineModel<Ticket | null>('ticket', { required: true })
const emit = defineEmits<{ confirm: [ticket: Ticket] }>()

const open = computed({
  get: () => ticket.value !== null,
  set: (value) => {
    if (!value) ticket.value = null
  },
})

const message = computed(() =>
  ticket.value
    ? `“${ticket.value.title}” and its comments and history will be deleted. You can undo this for ${UNDO_WINDOW_MS / 1000} seconds.`
    : '',
)

function confirm() {
  if (ticket.value) emit('confirm', ticket.value)
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="ticket ? `Delete ticket #${ticket.id}?` : ''"
    :message="message"
    confirm-label="Delete ticket"
    @confirm="confirm"
  />
</template>
