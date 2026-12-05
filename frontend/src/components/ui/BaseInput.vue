<script setup lang="ts">
import { useId } from 'vue'
import FormField from './FormField.vue'
import { controlClasses } from './controlClasses'

const model = defineModel<string>({ required: true })

const {
  label,
  error,
  hint,
  type = 'text',
  maxlength,
  autocomplete,
  min,
  max,
} = defineProps<{
  label: string
  error?: string
  hint?: string
  type?: 'text' | 'email' | 'search' | 'date'
  maxlength?: number
  autocomplete?: string
  /** Earliest and latest value of a date input (ISO days). */
  min?: string
  max?: string
}>()

const id = useId()
</script>

<template>
  <FormField :id="id" :label="label" :error="error" :hint="hint">
    <template #default="{ describedBy, invalid }">
      <input
        :id="id"
        v-model="model"
        :type="type"
        :maxlength="maxlength"
        :autocomplete="autocomplete"
        :min="min"
        :max="max"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :class="[controlClasses(invalid), 'h-[38px]']"
      />
    </template>
  </FormField>
</template>
