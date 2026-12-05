<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, shallowRef, useTemplateRef } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import BaseTextarea from '@/components/ui/BaseTextarea.vue'
import { TICKET_PRIORITIES, type TicketPriority } from '@/types/ticket'
import { PRIORITY_LABELS } from '@/utils/labels'
import { LIMITS, hasErrors, validateTicket, type FieldErrors } from '@/utils/validation'

export interface TicketFormValues {
  title: string
  description: string
  customerName: string
  customerEmail: string
  priority: TicketPriority
  /** '' = unassigned. */
  assignee: string
}

export type TicketFormField = keyof TicketFormValues

/** What `submit` reports back: field errors from the server are shown on the matching inputs. */
export type SubmitOutcome = { ok: true } | { ok: false; fieldErrors?: Readonly<Record<string, string>> }

const {
  initial,
  mode,
  team = [],
  submit,
  submitLabel,
  autofocus = false,
} = defineProps<{
  initial: TicketFormValues
  /** Edit hides priority and assignee: those are changed from the details panel. */
  mode: 'create' | 'edit'
  team?: readonly string[]
  submit: (values: TicketFormValues) => Promise<SubmitOutcome>
  submitLabel: string
  /** Focus the first field on mount (a dialog does this itself). */
  autofocus?: boolean
}>()

const emit = defineEmits<{ cancel: [] }>()
defineSlots<{ default?(): unknown }>()

const values = reactive<TicketFormValues>({ ...initial })
const errors = reactive<FieldErrors<TicketFormField>>({})
const submitting = shallowRef(false)
const form = useTemplateRef<HTMLFormElement>('form')

const priorityOptions: SelectOption<TicketPriority>[] = TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))
const assigneeOptions = computed<SelectOption<string>[]>(() => [
  { value: '', label: 'Unassigned' },
  ...team.map((name) => ({ value: name, label: name })),
])

/** Re-checks a field as soon as it has been flagged, so the message clears while fixing it. */
function revalidate(field: keyof ReturnType<typeof textFields>) {
  if (!errors[field]) return
  errors[field] = validateTicket({ [field]: values[field] } as never)[field]
}

function textFields() {
  return {
    title: values.title,
    description: values.description,
    customerName: values.customerName,
    customerEmail: values.customerEmail,
  }
}

function showErrors(next: FieldErrors<TicketFormField>) {
  for (const key of Object.keys(errors) as TicketFormField[]) delete errors[key]
  Object.assign(errors, next)
  // Move focus to the first invalid input so keyboard and screen-reader users land on the problem.
  void nextTick(() => form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

onMounted(() => {
  if (autofocus) form.value?.querySelector<HTMLElement>('input, textarea')?.focus()
})

async function onSubmit() {
  const local = validateTicket(textFields())
  if (hasErrors(local)) {
    showErrors(local)
    return
  }
  submitting.value = true
  try {
    const outcome = await submit({ ...values })
    if (!outcome.ok && outcome.fieldErrors) {
      const known: FieldErrors<TicketFormField> = {}
      for (const [key, message] of Object.entries(outcome.fieldErrors)) {
        if (key in values) known[key as TicketFormField] = message
      }
      showErrors(known)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form ref="form" novalidate class="flex flex-col gap-4" @submit.prevent="onSubmit">
    <BaseInput
      v-model="values.title"
      label="Title"
      :maxlength="LIMITS.titleMax"
      :error="errors.title"
      @update:model-value="revalidate('title')"
    />
    <BaseTextarea
      v-model="values.description"
      label="Description"
      :rows="mode === 'create' ? 4 : 6"
      :maxlength="LIMITS.descriptionMax"
      :error="errors.description"
      @update:model-value="revalidate('description')"
    />
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <BaseInput
        v-model="values.customerName"
        label="Customer name"
        autocomplete="off"
        :maxlength="LIMITS.customerNameMax"
        :error="errors.customerName"
        @update:model-value="revalidate('customerName')"
      />
      <BaseInput
        v-model="values.customerEmail"
        label="Customer email"
        type="email"
        autocomplete="off"
        :maxlength="LIMITS.emailMax"
        :error="errors.customerEmail"
        @update:model-value="revalidate('customerEmail')"
      />
    </div>
    <div v-if="mode === 'create'" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <BaseSelect v-model="values.priority" label="Priority" :options="priorityOptions" :error="errors.priority" />
      <BaseSelect v-model="values.assignee" label="Assignee" :options="assigneeOptions" :error="errors.assignee" />
    </div>
    <slot />
    <div class="flex justify-end gap-2 pt-1">
      <BaseButton :disabled="submitting" @click="emit('cancel')">Cancel</BaseButton>
      <BaseButton type="submit" variant="primary" :loading="submitting">{{ submitLabel }}</BaseButton>
    </div>
  </form>
</template>
