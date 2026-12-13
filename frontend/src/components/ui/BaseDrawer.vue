<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import AppIcon from './AppIcon.vue'
import { trapTab, useModalFocus } from '@/composables/useModalFocus'

/**
 * A panel that slides in from the right, over the page the manager is on. It is a modal dialog: focus moves in,
 * Tab stays inside, and focus goes back to what opened it. Escape, a click on the dimmed page and the close
 * button only ask to close, so the owner can first ask about unsaved work.
 */
const { open, label, closeLabel } = defineProps<{
  open: boolean
  /** Accessible name of the dialog. */
  label: string
  closeLabel: string
}>()

const emit = defineEmits<{ dismiss: [] }>()

defineSlots<{
  /** Beside the close button. */
  header?(): unknown
  default?(): unknown
}>()

const panel = useTemplateRef<HTMLElement>('panel')
const body = useTemplateRef<HTMLElement>('body')

defineExpose({
  scrollToTop: () => {
    if (body.value) body.value.scrollTop = 0
  },
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('dismiss')
    return
  }
  trapTab(event, panel.value)
}

useModalFocus(() => open, panel, {
  restored: (target) => {
    // What opened the panel can be gone (e.g. a ticket deleted from it): then the page's content takes focus
    // rather than <body>.
    void nextTick(() => {
      if (target && !target.isConnected) document.getElementById('main')?.focus()
    })
  },
})
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div
        v-if="open"
        class="fixed inset-0 z-30 flex justify-end bg-[rgba(30,16,53,0.45)]"
        @keydown="onKeydown"
        @mousedown.self.prevent="emit('dismiss')"
      >
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-label="label"
          tabindex="-1"
          class="drawer-panel flex h-full w-full max-w-[940px] flex-col bg-canvas shadow-(--shadow-float) focus:outline-none"
        >
          <div class="flex shrink-0 items-center gap-2 border-b border-line bg-white px-4 py-2.5 sm:px-6">
            <slot name="header" />
            <button
              type="button"
              :aria-label="closeLabel"
              :title="`${closeLabel} (Esc)`"
              class="flex size-8 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-lane hover:text-ink"
              @click="emit('dismiss')"
            >
              <AppIcon name="x" :size="18" />
            </button>
          </div>

          <div ref="body" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
