<script setup lang="ts">
import BaseButton from './BaseButton.vue'
import BaseDialog from './BaseDialog.vue'

/** Asks before an action that is hard to take back. Focus starts on Cancel so Enter never confirms by accident. */
const open = defineModel<boolean>('open', { required: true })

const {
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
} = defineProps<{
  title: string
  message: string
  confirmLabel?: string
  tone?: 'danger' | 'primary'
  /** Keeps the dialog open with a busy button while the action runs; the caller closes it. */
  loading?: boolean
}>()

const emit = defineEmits<{ confirm: [] }>()
defineSlots<{ default?(): unknown }>()

function confirm() {
  emit('confirm') // before closing, so listeners still see what was being confirmed
  if (!loading) open.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="title" size="sm" :show-close="false">
    <p class="leading-relaxed text-ink-muted">{{ message }}</p>
    <slot />
    <template #footer>
      <BaseButton data-autofocus :disabled="loading" @click="open = false">Cancel</BaseButton>
      <BaseButton :variant="tone === 'danger' ? 'danger' : 'primary'" :loading="loading" @click="confirm">{{ confirmLabel }}</BaseButton>
    </template>
  </BaseDialog>
</template>
