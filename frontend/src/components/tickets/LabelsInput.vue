<script setup lang="ts">
import { computed, shallowRef, useId } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import FormField from '@/components/ui/FormField.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { MAX_LABELS, normalizeLabel } from '@/utils/validation'

/**
 * Edits a ticket's labels: the current ones as removable tags, and a box to add one. Enter or a comma
 * adds what is typed; labels the project already uses are suggested. Every change is a new list.
 */
const model = defineModel<string[]>({ required: true })

const { suggestions = [], disabled = false, error } = defineProps<{
  suggestions?: readonly string[]
  disabled?: boolean
  error?: string
}>()

const id = useId()
const listId = useId()
const text = shallowRef('')
const problem = shallowRef('')

const full = computed(() => model.value.length >= MAX_LABELS)
const offered = computed(() => suggestions.filter((s) => !model.value.includes(s)))

function add() {
  const raw = text.value.replace(/,/g, ' ').trim()
  if (!raw) return
  const label = normalizeLabel(raw)
  if (!label) {
    problem.value = 'Use up to 24 letters, digits or hyphens.'
    return
  }
  problem.value = ''
  text.value = ''
  if (!model.value.includes(label) && !full.value) model.value = [...model.value, label].sort()
}

function remove(label: string) {
  model.value = model.value.filter((l) => l !== label)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',') {
    // Enter in a form would submit it; here it adds the label instead.
    if (text.value.trim() || event.key === ',') event.preventDefault()
    add()
  } else if (event.key === 'Backspace' && !text.value && model.value.length) {
    remove(model.value[model.value.length - 1]!)
  }
}

/** Picking a suggestion fills the box with exactly that label: add it without waiting for Enter. */
function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value
  problem.value = ''
  if (offered.value.includes(text.value)) add()
}
</script>

<template>
  <FormField :id="id" label="Labels" :error="error || problem" :hint="full ? `A ticket can have up to ${MAX_LABELS} labels.` : undefined">
    <template #default="{ describedBy, invalid }">
      <ul v-if="model.length" aria-label="Current labels" class="flex flex-wrap gap-1.5">
        <li
          v-for="label in model"
          :key="label"
          class="inline-flex items-center gap-0.5 rounded-[4px] border border-line bg-white py-0.5 pr-0.5 pl-2 text-sm font-semibold text-ink-soft"
        >
          {{ label }}
          <button
            type="button"
            :disabled="disabled"
            :aria-label="`Remove label ${label}`"
            class="flex size-5 items-center justify-center rounded-[3px] text-ink-muted hover:bg-lane hover:text-ink disabled:opacity-50"
            @click="remove(label)"
          >
            <AppIcon name="x" :size="12" :stroke-width="2.6" />
          </button>
        </li>
      </ul>
      <input
        :id="id"
        :value="text"
        type="text"
        :list="listId"
        :disabled="disabled || full"
        maxlength="40"
        autocomplete="off"
        :placeholder="full ? '' : 'Add a label'"
        :aria-describedby="describedBy"
        :aria-invalid="invalid || undefined"
        :class="[controlClasses(invalid), 'h-[38px] disabled:bg-lane']"
        @input="onInput"
        @keydown="onKeydown"
        @blur="add"
      />
      <datalist :id="listId">
        <option v-for="s in offered" :key="s" :value="s" />
      </datalist>
    </template>
  </FormField>
</template>
