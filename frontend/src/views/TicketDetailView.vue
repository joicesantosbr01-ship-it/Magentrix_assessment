<script setup lang="ts">
const { id } = defineProps<{ id: number }>()
</script>

<template>
  <h1 class="font-display text-2xl font-bold text-ink">Ticket #{{ id }}</h1>
</template>
