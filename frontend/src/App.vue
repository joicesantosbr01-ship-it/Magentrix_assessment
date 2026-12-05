<script setup lang="ts">
import AppSidebar from '@/components/layout/AppSidebar.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
</script>

<template>
  <a
    href="#main"
    class="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-brand-900 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
  >
    Skip to content
  </a>
  <div class="flex min-h-screen flex-col md:flex-row">
    <AppSidebar />
    <main id="main" tabindex="-1" class="min-w-0 flex-1 px-4 pt-6 pb-12 focus:outline-none sm:px-8">
      <RouterView />
    </main>
  </div>
  <ToastHost />
</template>
