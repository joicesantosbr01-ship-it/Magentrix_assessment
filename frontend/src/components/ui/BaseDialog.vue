<script setup lang="ts">
import { nextTick, onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'
import AppIcon from './AppIcon.vue'

/**
 * Modal dialog: focus moves inside on open (to `[data-autofocus]`, else the first form field, else the first control), Tab stays inside,
 * Escape closes, and focus returns to whatever opened it.
 */
const open = defineModel<boolean>('open', { required: true })

const { title, size = 'md', showClose = true } = defineProps<{
  title: string
  size?: 'sm' | 'md' | 'lg'
  showClose?: boolean
}>()

defineSlots<{
  default(): unknown
  icon?(): unknown
  footer?(): unknown
}>()

const titleId = useId()
const panel = useTemplateRef<HTMLElement>('panel')
let returnFocusTo: HTMLElement | null = null

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

function focusables(): HTMLElement[] {
  return panel.value ? Array.from(panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)) : []
}

function close() {
  open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    close()
    return
  }
  if (event.key !== 'Tab') return

  const items = focusables()
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function restoreFocus() {
  document.body.style.overflow = ''
  returnFocusTo?.focus()
  returnFocusTo = null
}

watch(
  open,
  async (isOpen) => {
    if (isOpen) {
      returnFocusTo = document.activeElement as HTMLElement | null
      document.body.style.overflow = 'hidden'
      await nextTick()
      const preferred = panel.value?.querySelector<HTMLElement>('[data-autofocus]')
      // Forms start on their first field rather than on the close button.
      const firstField = panel.value?.querySelector<HTMLElement>('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      ;(preferred ?? firstField ?? focusables()[0] ?? panel.value)?.focus()
    } else {
      restoreFocus()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (open.value) restoreFocus()
})

const WIDTHS = { sm: 'max-w-[420px]', md: 'max-w-[560px]', lg: 'max-w-[720px]' } as const
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[rgba(30,16,53,0.45)] p-4 sm:items-center"
      @keydown="onKeydown"
      @mousedown.self="close"
    >
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        :class="['my-8 flex w-full flex-col gap-4 rounded-2xl bg-white p-6 shadow-[0_20px_50px_rgba(30,16,53,0.3)] focus:outline-none', WIDTHS[size]]"
      >
        <div class="flex items-start justify-between gap-4">
          <div class="flex flex-col gap-3">
            <slot name="icon" />
            <h2 :id="titleId" class="font-display text-xl font-bold text-ink">{{ title }}</h2>
          </div>
          <button
            v-if="showClose"
            type="button"
            aria-label="Close"
            class="flex size-9 items-center justify-center rounded-lg bg-[#f4f1fa] text-ink-soft hover:bg-brand-100"
            @click="close"
          >
            <AppIcon name="x" :size="18" />
          </button>
        </div>
        <slot />
        <div v-if="$slots.footer" class="flex flex-wrap justify-end gap-2.5 pt-2">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
