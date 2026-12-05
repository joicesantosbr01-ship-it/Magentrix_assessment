<script setup lang="ts">
import EmptyState from '@/components/ui/EmptyState.vue'
</script>

<template>
  <div class="mx-auto max-w-xl rounded-2xl border border-line bg-white">
    <EmptyState icon="alert" title="Page not found" message="The page you were looking for doesn't exist.">
      <RouterLink
        to="/"
        class="inline-flex h-10 items-center rounded-[10px] border border-brand-200 bg-white px-4 font-semibold text-brand-900 no-underline hover:bg-brand-50"
      >
        Back to dashboard
      </RouterLink>
    </EmptyState>
  </div>
</template>
