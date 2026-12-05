<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { useToastStore, type ToastKind } from '@/stores/toasts'

const toasts = useToastStore()

const STYLES: Record<ToastKind, { box: string; icon: 'check' | 'alertCircle' | 'alert'; iconClass: string; action: string }> = {
  success: { box: 'bg-brand-950 text-white', icon: 'check', iconClass: 'text-[#86efac]', action: 'text-brand-300' },
  error: { box: 'border border-[#fecaca] bg-[#fef2f2] text-[#7f1d1d]', icon: 'alertCircle', iconClass: 'text-high-fg', action: 'text-[#7f1d1d] underline' },
  warning: { box: 'border border-[#fde68a] bg-[#fffbeb] text-[#78350f]', icon: 'alert', iconClass: 'text-medium-fg', action: 'text-[#78350f] underline' },
}
</script>

<template>
  <div
    aria-live="polite"
    class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6"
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
          @click="toasts.runAction(toast.id)"
        >
          {{ toast.action.label }}
        </button>
        <button type="button" aria-label="Dismiss" class="shrink-0 rounded p-1 opacity-70 hover:opacity-100" @click="toasts.dismiss(toast.id)">
          <AppIcon name="x" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
