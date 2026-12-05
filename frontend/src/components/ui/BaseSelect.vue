<script setup lang="ts" generic="T extends string">
import { useId } from 'vue'
import FormField from './FormField.vue'
import { controlClasses } from './controlClasses'

export interface SelectOption<V extends string> {
  value: V
  label: string
}

const model = defineModel<T>({ required: true })

const { label, options, error, disabled = false, hideLabel = false } = defineProps<{
  label: string
  options: readonly SelectOption<T>[]
  error?: string
  disabled?: boolean
  hideLabel?: boolean
}>()

const id = useId()
</script>

<template>
  <FormField :id="id" :label="label" :error="error" :hide-label="hideLabel">
    <template #default="{ describedBy, invalid }">
      <select
        :id="id"
        v-model="model"
        :disabled="disabled"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :class="[controlClasses(invalid), 'h-[42px] pr-8 disabled:opacity-60']"
      >
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
    </template>
  </FormField>
</template>
