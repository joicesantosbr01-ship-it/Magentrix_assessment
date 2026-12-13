<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { trapTab } from '@/composables/useModalFocus'
import { useToastStore, type ToastKind } from '@/stores/toasts'

const toasts = useToastStore()

/** Where focus was before it came to the messages. */
let cameFrom: HTMLElement | null = null

function onFocusin(event: FocusEvent) {
  const from = event.relatedTarget as HTMLElement | null
  if (from && !from.closest('[data-toasts]')) cameFrom = from
}

/** A button that removes its own message would take focus with it, to the page behind any open panel. */
function handBack(event: Event) {
  const toast = (event.currentTarget as HTMLElement).parentElement
  if (!toast?.contains(document.activeElement)) return
  const modal = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].at(-1)
  const back = cameFrom?.isConnected && (!modal || modal.contains(cameFrom)) ? cameFrom : modal
  back?.focus()
}

/** With a panel or dialog open, Tab from a message goes back into it, not to the page behind. */
function onKeydown(event: KeyboardEvent) {
  const modal = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].at(-1)
  if (modal) trapTab(event, modal)
}

const STYLES: Record<ToastKind, { box: string; icon: 'check' | 'alertCircle' | 'alert'; iconClass: string; action: string }> = {
  success: { box: 'bg-brand-950 text-white', icon: 'check', iconClass: 'text-[#86efac]', action: 'text-brand-300' },
  error: {
    box: 'border border-[#fecaca] bg-[#fef2f2] text-[#7f1d1d]',
    icon: 'alertCircle',
    iconClass: 'text-high-fg',
    action: 'text-[#7f1d1d] underline',
  },
  warning: {
    box: 'border border-[#fde68a] bg-[#fffbeb] text-[#78350f]',
    icon: 'alert',
    iconClass: 'text-medium-fg',
    action: 'text-[#78350f] underline',
  },
}
</script>

<template>
  <div
    data-toasts
    aria-live="polite"
    class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6"
    @keydown="onKeydown"
    @focusin="onFocusin"
  >
    <TransitionGroup
      enter-from-class="translate-y-1 opacity-0"
      enter-active-class="transition duration-150"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-150"
    >
      <div
        v-for="toast in toasts.toasts"
        :key="toast.id"
        :role="toast.kind === 'success' ? 'status' : 'alert'"
        :class="[
          'pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-(--radius-float) px-4 py-3 shadow-(--shadow-float) sm:w-auto',
          STYLES[toast.kind].box,
        ]"
        @mouseenter="toasts.pause(toast.id)"
        @mouseleave="toasts.resume(toast.id)"
        @focusin="toasts.pause(toast.id)"
        @focusout="toasts.resume(toast.id)"
      >
        <AppIcon :name="STYLES[toast.kind].icon" :size="18" :stroke-width="2.2" :class="STYLES[toast.kind].iconClass" />
        <span class="flex-1 leading-snug">{{ toast.message }}</span>
        <button
          v-if="toast.action"
          type="button"
          :class="['shrink-0 rounded px-1.5 py-1 font-bold', STYLES[toast.kind].action]"
          @click="(handBack($event), toasts.runAction(toast.id))"
        >
          {{ toast.action.label }}
        </button>
        <button
          type="button"
          aria-label="Dismiss"
          class="shrink-0 rounded p-1 opacity-70 hover:opacity-100"
          @click="(handBack($event), toasts.dismiss(toast.id))"
        >
          <AppIcon name="x" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
