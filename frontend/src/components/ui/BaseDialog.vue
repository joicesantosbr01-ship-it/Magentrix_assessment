<script setup lang="ts">
import { nextTick, onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { lockScroll } from '@/utils/scrollLock'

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
  footer?(): unknown
}>()

const titleId = useId()
const panel = useTemplateRef<HTMLElement>('panel')
let returnFocusTo: HTMLElement | null = null
let unlockScroll: (() => void) | null = null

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

/**
 * The overlay is also the scroll container, and a press on its scrollbar is reported on the overlay
 * itself; only a press inside its content box counts as a click on the dimmed page.
 */
function onBackdropDown(event: MouseEvent) {
  const overlay = event.currentTarget as HTMLElement
  if (event.target === overlay && event.clientX < overlay.clientWidth && event.clientY < overlay.clientHeight) close()
}

function restoreFocus() {
  unlockScroll?.()
  unlockScroll = null
  returnFocusTo?.focus()
  returnFocusTo = null
}

watch(
  open,
  async (isOpen, wasOpen) => {
    if (isOpen) {
      returnFocusTo = document.activeElement as HTMLElement | null
      unlockScroll ??= lockScroll()
      await nextTick()
      const preferred = panel.value?.querySelector<HTMLElement>('[data-autofocus]')
      // Forms start on their first field rather than on the close button.
      const firstField = panel.value?.querySelector<HTMLElement>('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      ;(preferred ?? firstField ?? focusables()[0] ?? panel.value)?.focus()
    } else if (wasOpen) {
      // A dialog that starts closed has nothing to give back (and must not unlock a panel behind it).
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
      class="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[rgba(30,16,53,0.5)] p-4 sm:items-center"
      @keydown="onKeydown"
      @mousedown="onBackdropDown"
    >
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        :class="['my-8 flex w-full animate-float-in flex-col gap-4 rounded-(--radius-float) bg-white p-6 shadow-(--shadow-float) focus:outline-none', WIDTHS[size]]"
      >
        <div class="flex items-start justify-between gap-4">
          <h2 :id="titleId" class="text-xl leading-tight font-bold text-ink">{{ title }}</h2>
          <button
            v-if="showClose"
            type="button"
            aria-label="Close"
            class="-mt-1 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-lane hover:text-ink"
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
