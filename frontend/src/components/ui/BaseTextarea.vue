<script setup lang="ts">
import { useId } from 'vue'
import FormField from './FormField.vue'
import { controlClasses } from './controlClasses'

const model = defineModel<string>({ required: true })

const {
  label,
  error,
  hint,
  rows = 4,
  maxlength,
  placeholder,
} = defineProps<{
  label: string
  error?: string
  hint?: string
  rows?: number
  maxlength?: number
  placeholder?: string
}>()

const id = useId()
</script>

<template>
  <FormField :id="id" :label="label" :error="error" :hint="hint">
    <template #default="{ describedBy, invalid }">
      <textarea
        :id="id"
        v-model="model"
        :rows="rows"
        :maxlength="maxlength"
        :placeholder="placeholder"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        :class="[controlClasses(invalid), 'resize-y py-2.5 leading-relaxed']"
      />
    </template>
  </FormField>
</template>
