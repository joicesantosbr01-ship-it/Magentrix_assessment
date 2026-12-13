<script setup lang="ts">
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import FormField from '@/components/ui/FormField.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { LABEL_MESSAGE, MAX_LABELS, normalizeLabel } from '@/utils/validation'

/**
 * Edits a ticket's labels: the current ones as removable tags, and a box to add one. Enter or a comma
 * adds what is typed; labels the project already uses are suggested. Every change is a new list.
 */
const model = defineModel<string[]>({ required: true })

const {
  suggestions = [],
  disabled = false,
  busy = false,
  error,
} = defineProps<{
  suggestions?: readonly string[]
  disabled?: boolean
  /** A change is saving: the box keeps focus (so keyboard users keep their place); changes made now follow it. */
  busy?: boolean
  error?: string
}>()

const id = useId()
const listId = useId()
const text = shallowRef('')
const problem = shallowRef('')
const input = useTemplateRef<HTMLInputElement>('input')

const full = computed(() => model.value.length >= MAX_LABELS)
const offered = computed(() => suggestions.filter((s) => !model.value.includes(s)))

/** Asked for while another change was saving; applied together, as one change, once that save is done. */
const addWaiting = shallowRef(false)
const removalsWaiting = shallowRef<string[]>([])
const waiting = computed(() => addWaiting.value || removalsWaiting.value.length > 0)

/** The label the box's text stands for; null (and the box says why) when it can't be one. */
function typedLabel(): string | null {
  const raw = text.value.replace(/,/g, ' ').trim()
  if (!raw) return null
  const label = normalizeLabel(raw)
  problem.value = label ? '' : LABEL_MESSAGE
  return label
}

function add() {
  const label = typedLabel()
  if (!label) return
  if (busy) {
    addWaiting.value = true
    return
  }
  text.value = ''
  if (!model.value.includes(label) && !full.value) model.value = [...model.value, label].sort()
}

function remove(label: string) {
  if (busy) {
    if (!removalsWaiting.value.includes(label)) removalsWaiting.value = [...removalsWaiting.value, label]
    return
  }
  model.value = model.value.filter((l) => l !== label)
  // The removed tag's button is gone; keep the keyboard in the labels box.
  void nextTick(() => input.value?.focus())
}

watch(
  () => busy,
  (now) => {
    if (now || !waiting.value) return
    let next = model.value.filter((l) => !removalsWaiting.value.includes(l))
    removalsWaiting.value = []
    if (addWaiting.value) {
      addWaiting.value = false
      const label = typedLabel()
      if (label) {
        text.value = ''
        if (!next.includes(label) && next.length < MAX_LABELS) next = [...next, label].sort()
      }
    }
    if (next.join() !== model.value.join()) model.value = next
  },
)

/** Adds what is still in the box; false when that text can't be a label (the box then says why). */
function commit(): boolean {
  add()
  return !text.value.trim()
}

defineExpose({ commit })

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',') {
    // Enter in a form would submit it; here it adds the label instead.
    if (text.value.trim() || event.key === ',') event.preventDefault()
    add()
  } else if (event.key === 'Backspace' && !text.value) {
    const last = model.value.filter((l) => !removalsWaiting.value.includes(l)).at(-1)
    if (last) remove(last)
  }
}

/**
 * Picking a suggestion fills the box with exactly that label: add it without waiting for Enter. Typing
 * that happens to spell a label ("api" on the way to "api-gateway") waits for Enter, a comma or leaving
 * the box. A pick arrives as a plain input event (Chrome) or as a replacement (Firefox); keys as text.
 */
function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value
  problem.value = ''
  const inputType = (event as Partial<InputEvent>).inputType
  const picked = inputType === undefined || inputType === 'insertReplacementText'
  if (picked && offered.value.includes(text.value)) add()
}
</script>

<template>
  <FormField
    :id="id"
    label="Labels"
    :error="error || problem"
    :hint="waiting ? 'Another change is saving; your label change follows it.' : full ? `A ticket can have up to ${MAX_LABELS} labels.` : undefined"
  >
    <template #default="{ describedBy, invalid }">
      <ul v-if="model.length" aria-label="Current labels" class="flex flex-wrap gap-1.5">
        <li
          v-for="label in model"
          :key="label"
          :class="[
            'inline-flex items-center gap-0.5 rounded-[4px] border border-line bg-white py-0.5 pr-0.5 pl-2 text-sm font-semibold text-ink-soft',
            removalsWaiting.includes(label) && 'line-through opacity-50',
          ]"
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
        ref="input"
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
