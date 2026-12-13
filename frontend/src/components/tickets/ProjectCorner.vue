<script setup lang="ts">
import { computed } from 'vue'
import { useProjectsStore } from '@/stores/projects'
import { projectColour } from '@/utils/projectColour'

/**
 * The project's mark on a ticket: a triangle in the top-left corner in the project's colour, with its key along the
 * diagonal. `compact` is the small form for the key chip of a list row: the same triangle with no text, since the chip
 * already spells the key. Decoration for the eye; the card's name already begins with the full key, so it is hidden from
 * screen readers. The project's name is the hover title once the projects have loaded.
 */
const { projectKey, compact = false } = defineProps<{ projectKey: string; compact?: boolean }>()

const projects = useProjectsStore()
const name = computed(() => projects.find(projectKey)?.name)
</script>

<template>
  <span
    :class="['project-corner', compact && 'project-corner-compact']"
    :style="{ '--corner': projectColour(projectKey) }"
    :title="name"
    aria-hidden="true"
    data-project-corner
  >
    <span v-if="!compact" class="project-corner-text">{{ projectKey }}</span>
  </span>
</template>
