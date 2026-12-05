<script setup lang="ts">
import EmptyState from '@/components/ui/EmptyState.vue'
</script>

<template>
  <EmptyState heading-level="h1" icon="alert" title="Page not found" message="The page you were looking for doesn't exist.">
    <RouterLink
      :to="{ name: 'projects' }"
      class="inline-flex h-[38px] items-center rounded-(--radius-control) border-[1.5px] border-brand-300 px-3.5 font-semibold text-brand-900 no-underline hover:bg-brand-100"
    >
      See all projects
    </RouterLink>
  </EmptyState>
</template>
