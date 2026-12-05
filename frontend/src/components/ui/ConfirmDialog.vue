<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import BaseButton from './BaseButton.vue'
import BaseDialog from './BaseDialog.vue'

/** Asks before a destructive action. Focus starts on Cancel so Enter never deletes by accident. */
const open = defineModel<boolean>('open', { required: true })

const { title, message, confirmLabel = 'Confirm' } = defineProps<{
  title: string
  message: string
  confirmLabel?: string
}>()

const emit = defineEmits<{ confirm: [] }>()

function confirm() {
  emit('confirm') // before closing, so listeners still see what was being confirmed
  open.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="title" size="sm" :show-close="false">
    <template #icon>
      <span class="flex size-11 items-center justify-center rounded-xl bg-overdue-bg text-high-fg">
        <AppIcon name="trash" :size="22" />
      </span>
    </template>
    <p class="leading-relaxed text-ink-muted">{{ message }}</p>
    <template #footer>
      <BaseButton data-autofocus @click="open = false">Cancel</BaseButton>
      <BaseButton variant="danger" @click="confirm">{{ confirmLabel }}</BaseButton>
    </template>
  </BaseDialog>
</template>
