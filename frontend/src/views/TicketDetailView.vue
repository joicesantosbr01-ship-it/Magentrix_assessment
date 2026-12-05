<script setup lang="ts">
defineProps<{ id: string }>()
</script>

<template>
  <div class="rounded-lg border border-slate-200 bg-white p-6">
    <p class="text-sm text-slate-500">Ticket detail for #{{ id }} goes here.</p>
  </div>
</template>
