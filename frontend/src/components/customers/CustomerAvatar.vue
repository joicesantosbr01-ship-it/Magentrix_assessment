<script setup lang="ts">
import { avatarColour, initials } from '@/utils/avatar'

/** A customer's initials on their own colour. Decorative: the name is always written beside it. */
const { name, email, size = 40 } = defineProps<{ name: string; email: string; size?: number }>()
</script>

<template>
  <span
    class="flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white ring-2 ring-white"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.36)}px`, backgroundColor: avatarColour(email) }"
    aria-hidden="true"
  >
    {{ initials(name) }}
  </span>
</template>
