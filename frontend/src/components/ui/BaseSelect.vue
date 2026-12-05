<script setup lang="ts" generic="T extends string">
import { computed, useId, useTemplateRef } from 'vue'
import FormField from './FormField.vue'
import { controlClasses } from './controlClasses'
import { useSelectCommit } from './selectCommit'

export interface SelectOption<V extends string> {
  value: V
  label: string
  /** Shown but not choosable, e.g. "Several priorities" for a state only a shared URL can produce. */
  disabled?: boolean
}

const model = defineModel<T>({ required: true })

const { label, options, error, hint, disabled = false, busy = false, hideLabel = false } = defineProps<{
  label: string
  options: readonly SelectOption<T>[]
  error?: string
  /** Shown under the select, e.g. why it is disabled. */
  hint?: string
  disabled?: boolean
  /** A change is saving: the select keeps focus (so keyboard users keep their place) but ignores choices. */
  busy?: boolean
  hideLabel?: boolean
}>()

const id = useId()
const select = useTemplateRef<HTMLSelectElement>('select')

const { held, onKeydown, onChange, onBlur } = useSelectCommit<T>((value) => {
  if (busy) {
    // Nothing was saved, so show the current value again.
    if (select.value) select.value.value = model.value
    return
  }
  model.value = value
})

/** What the select shows: a value a keyboard user is still choosing, else the model. */
const shown = computed<T>({
  get: () => (held.value ? held.value.value : model.value),
  set: onChange,
})
</script>

<template>
  <FormField :id="id" :label="label" :error="error" :hint="hint" :hide-label="hideLabel">
    <template #default="{ describedBy, invalid }">
      <select
        :id="id"
        ref="select"
        v-model="shown"
        :disabled="disabled"
        :aria-disabled="busy || undefined"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :class="[controlClasses(invalid), 'h-[38px] pr-8 disabled:opacity-60 aria-disabled:cursor-progress aria-disabled:opacity-60']"
        @keydown="onKeydown"
        @blur="onBlur"
      >
        <option v-for="option in options" :key="option.value" :value="option.value" :disabled="option.disabled">{{ option.label }}</option>
      </select>
    </template>
  </FormField>
</template>
