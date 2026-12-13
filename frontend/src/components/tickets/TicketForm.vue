<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import BaseTextarea from '@/components/ui/BaseTextarea.vue'
import EditConflict from './EditConflict.vue'
import LabelsInput from './LabelsInput.vue'
import { TICKET_PRIORITIES, TICKET_TYPES, type TicketPriority, type TicketType } from '@/types/ticket'
import { PRIORITY_LABELS, TYPE_LABELS } from '@/utils/labels'
import { LIMITS, hasErrors, validateTicket, type FieldErrors } from '@/utils/validation'

export interface TicketFormValues {
  title: string
  description: string
  customerName: string
  customerEmail: string
  priority: TicketPriority
  /** '' = unassigned. */
  assignee: string
  type: TicketType
  labels: string[]
}

export type TicketFormField = keyof TicketFormValues

/** What `submit` reports back: field errors from the server are shown on the matching inputs. */
export type SubmitOutcome = { ok: true } | { ok: false; fieldErrors?: Readonly<Record<string, string>> }

const {
  initial,
  mode,
  team = [],
  labelSuggestions = [],
  submit,
  submitLabel,
  autofocus = false,
} = defineProps<{
  initial: TicketFormValues
  /** Edit hides priority and assignee: those are changed from the details panel. */
  mode: 'create' | 'edit'
  team?: readonly string[]
  /** Labels the project already uses, offered while typing. */
  labelSuggestions?: readonly string[]
  submit: (values: TicketFormValues) => Promise<SubmitOutcome>
  submitLabel: string
  /** Focus the first field on mount (a dialog does this itself). */
  autofocus?: boolean
}>()

const emit = defineEmits<{ cancel: [] }>()
defineSlots<{ default?(): unknown }>()

const values = reactive<TicketFormValues>({ ...initial })
const errors = reactive<FieldErrors<TicketFormField>>({})
/** A server refusal that names no field on this form. */
const formError = shallowRef('')
const submitting = shallowRef(false)
const form = useTemplateRef<HTMLFormElement>('form')
const labelsInput = useTemplateRef<InstanceType<typeof LabelsInput>>('labelsInput')

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const copy = <V,>(value: V): V => (Array.isArray(value) ? ([...value] as V) : value)

/** True when something differs from what the form started with. */
function isDirty(): boolean {
  return (Object.keys(initial) as TicketFormField[]).some((key) => !same(values[key], initial[key]))
}

defineExpose({ isDirty })

/** The ticket as the form last took it in: a field still equal to this one hasn't been touched. */
let base: TicketFormValues = { ...initial, labels: [...initial.labels] }

/** The fields a person writes, and so the ones two people can write differently. */
const TEXT_FIELDS = ['title', 'description', 'customerName', 'customerEmail'] as const
type TextField = (typeof TEXT_FIELDS)[number]
const isText = (key: TicketFormField): key is TextField => (TEXT_FIELDS as readonly string[]).includes(key)

/** For a field the manager has typed in and someone else saved meanwhile: the saved text, until they choose. */
const conflicts = reactive<Partial<Record<TextField, string>>>({})
/** Conflicts still to be answered; typing the saved text answers one too. */
const unresolved = () => TEXT_FIELDS.filter((key) => conflicts[key] !== undefined && values[key].trim() !== conflicts[key])

function keepMine(key: TextField) {
  delete conflicts[key]
  if (unresolved().length === 0) formError.value = ''
}

function useTheirs(key: TextField) {
  values[key] = conflicts[key]!
  keepMine(key)
  revalidate(key)
}

// The ticket can change while the form is open (a field saved from the details panel, or a reload):
// take the new value for every field the manager hasn't touched, and keep whatever they typed.
// The form's own save is skipped: its optimistic copy and the rollback after a failure are not news,
// and comparing against them would put the old text back over what the manager typed.
function adopt(next: TicketFormValues) {
  if (submitting.value) return
  for (const key of Object.keys(next) as TicketFormField[]) {
    if (same(next[key], base[key])) continue
    if (same(values[key], base[key])) {
      Object.assign(values, { [key]: copy(next[key]) })
      if (isText(key)) delete conflicts[key]
    } else if (mode === 'edit' && isText(key)) {
      if (values[key].trim() === next[key]) delete conflicts[key]
      else conflicts[key] = next[key] as string
    }
  }
  base = { ...next, labels: [...next.labels] }
}

watch(() => initial, adopt)

const priorityOptions: SelectOption<TicketPriority>[] = TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))
const typeOptions: SelectOption<TicketType>[] = TICKET_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))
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
  formError.value = ''
  if (unresolved().length > 0) {
    formError.value = 'Someone else changed what you are editing. Choose which text to keep, then save.'
    return
  }
  const local = validateTicket(textFields())
  // Text left in the labels box is added now; text that can't be a label stops the submit, so it isn't lost.
  const labelsAccepted = labelsInput.value?.commit() ?? true
  if (hasErrors(local) || !labelsAccepted) {
    showErrors(local)
    return
  }
  submitting.value = true
  try {
    const outcome = await submit({ ...values })
    if (!outcome.ok && outcome.fieldErrors) {
      const known: FieldErrors<TicketFormField> = {}
      const other: string[] = []
      for (const [key, message] of Object.entries(outcome.fieldErrors)) {
        if (key in values) known[key as TicketFormField] = message
        else other.push(message)
      }
      formError.value = other.join(' ')
      showErrors(known)
    }
  } finally {
    submitting.value = false
    // Catch up with a change made elsewhere while this save was in flight; typed text stays.
    adopt(initial)
  }
}
</script>

<template>
  <form ref="form" novalidate class="flex flex-col gap-4" @submit.prevent="onSubmit">
    <BaseInput v-model="values.title" label="Title" :maxlength="LIMITS.titleMax" :error="errors.title" @update:model-value="revalidate('title')" />
    <EditConflict v-if="conflicts.title !== undefined" field="title" :theirs="conflicts.title" @use="useTheirs('title')" @keep="keepMine('title')" />
    <BaseTextarea
      v-model="values.description"
      label="Description"
      :rows="mode === 'create' ? 4 : 6"
      :maxlength="LIMITS.descriptionMax"
      :error="errors.description"
      @update:model-value="revalidate('description')"
    />
    <EditConflict
      v-if="conflicts.description !== undefined"
      field="description"
      :theirs="conflicts.description"
      @use="useTheirs('description')"
      @keep="keepMine('description')"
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
    <EditConflict
      v-if="conflicts.customerName !== undefined"
      field="customer name"
      :theirs="conflicts.customerName"
      @use="useTheirs('customerName')"
      @keep="keepMine('customerName')"
    />
    <EditConflict
      v-if="conflicts.customerEmail !== undefined"
      field="customer email"
      :theirs="conflicts.customerEmail"
      @use="useTheirs('customerEmail')"
      @keep="keepMine('customerEmail')"
    />
    <div v-if="mode === 'create'" class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <BaseSelect v-model="values.priority" label="Priority" :options="priorityOptions" :error="errors.priority" />
      <BaseSelect v-model="values.assignee" label="Assignee" :options="assigneeOptions" :error="errors.assignee" />
      <BaseSelect v-model="values.type" label="Type" :options="typeOptions" :error="errors.type" />
    </div>
    <LabelsInput v-if="mode === 'create'" ref="labelsInput" v-model="values.labels" :suggestions="labelSuggestions" :error="errors.labels" />
    <p v-if="formError" role="alert" class="text-sm text-high-fg">{{ formError }}</p>
    <div class="flex justify-end gap-2 pt-1">
      <BaseButton :disabled="submitting" @click="emit('cancel')">Cancel</BaseButton>
      <BaseButton type="submit" variant="primary" :loading="submitting">{{ submitLabel }}</BaseButton>
    </div>
  </form>
</template>
