<script setup lang="ts">
import { nextTick, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { suggestProjectKey, validateProjectKey, validateProjectName } from '@/utils/validation'

/** Name and key for a new project. The key follows the name until the manager edits it themselves. */
const open = defineModel<boolean>('open', { required: true })

const router = useRouter()
const projects = useProjectsStore()
const toasts = useToastStore()

const values = reactive({ name: '', key: '' })
const errors = reactive<{ name?: string; key?: string }>({})
const keyEdited = shallowRef(false)
const submitting = shallowRef(false)
const form = useTemplateRef<HTMLFormElement>('form')

watch(open, (isOpen) => {
  if (!isOpen) return
  Object.assign(values, { name: '', key: '' })
  errors.name = errors.key = undefined
  keyEdited.value = false
})

function onName(name: string) {
  if (!keyEdited.value) values.key = suggestProjectKey(name)
  if (errors.name) errors.name = validateProjectName(name)
}

function onKey(key: string) {
  keyEdited.value = true
  values.key = key.toUpperCase().replace(/[^A-Z]/g, '')
  if (errors.key) errors.key = validateProjectKey(values.key)
  // Typing a character that is stripped (a digit, a space) leaves the key as it was, so nothing
  // re-renders and the field would keep showing it. Put the field back in step with what will be sent.
  void nextTick(() => {
    const input = form.value?.querySelector<HTMLInputElement>('[data-field="key"] input')
    if (input && input.value !== values.key) input.value = values.key
  })
}

function focusFirstError() {
  void nextTick(() => form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

async function submit() {
  errors.name = validateProjectName(values.name)
  errors.key = validateProjectKey(values.key)
  if (errors.name || errors.key) return focusFirstError()

  submitting.value = true
  const result = await projects.create({ name: values.name.trim(), key: values.key })
  submitting.value = false

  if (result.ok) {
    open.value = false
    toasts.success(`Project ${result.project.name} created`)
    // A new project has no tickets or sprints yet, so the backlog is where work starts.
    await router.push({ name: 'backlog', params: { key: result.project.key } })
    return
  }

  const error = result.error
  if (error.isConflict) errors.key = `${values.key} is already used by another project.`
  else if (error.fieldErrors.name || error.fieldErrors.key) Object.assign(errors, { name: error.fieldErrors.name, key: error.fieldErrors.key })
  else toasts.error(error.isNetworkError ? "Couldn't create the project: the server can't be reached." : `Couldn't create the project: ${error.message}`)
  focusFirstError()
}
</script>

<template>
  <BaseDialog v-model:open="open" title="New project">
    <form ref="form" novalidate class="flex flex-col gap-4" @submit.prevent="submit">
      <BaseInput v-model="values.name" label="Name" :maxlength="60" autocomplete="off" :error="errors.name" @update:model-value="onName" />
      <BaseInput
        :model-value="values.key"
        data-field="key"
        label="Key"
        :maxlength="6"
        autocomplete="off"
        :error="errors.key"
        hint="2–6 letters. Shown in ticket numbers, like BILL-12, and can't be changed later."
        @update:model-value="onKey"
      />
      <div class="flex justify-end gap-2 pt-1">
        <BaseButton :disabled="submitting" @click="open = false">Cancel</BaseButton>
        <BaseButton type="submit" variant="primary" :loading="submitting">Create project</BaseButton>
      </div>
    </form>
  </BaseDialog>
</template>
