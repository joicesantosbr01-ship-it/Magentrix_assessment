<script setup lang="ts">
/** Under a field the manager is editing: someone else saved it meanwhile. Nothing is overwritten until they choose. */
const { field, theirs } = defineProps<{ field: string; theirs: string }>()
const emit = defineEmits<{ use: []; keep: [] }>()
</script>

<template>
  <div role="alert" class="flex flex-col gap-1.5 rounded-(--radius-control) border border-[#fde68a] bg-[#fffbeb] p-3 text-sm text-[#78350f]">
    <p class="font-bold">Someone else changed the {{ field }} while you were editing. It now reads:</p>
    <p class="max-h-32 overflow-y-auto wrap-break-word whitespace-pre-wrap">{{ theirs }}</p>
    <div class="flex gap-3">
      <button type="button" class="font-bold underline" @click="emit('use')">Use theirs</button>
      <button type="button" class="font-bold underline" @click="emit('keep')">Keep mine</button>
    </div>
  </div>
</template>
