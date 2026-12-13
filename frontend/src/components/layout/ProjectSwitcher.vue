<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import CreateProjectDialog from '@/components/projects/CreateProjectDialog.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useProjectsStore } from '@/stores/projects'
import { projectColour } from '@/utils/projectColour'

/**
 * Shows the current project and lists the others. Choosing one opens the same page (Board
 * or Tickets) in that project. Arrow keys move through the list, Escape closes it.
 */
const projects = useProjectsStore()
const route = useRoute()
void projects.load()

const open = shallowRef(false)
const creating = shallowRef(false)
const menuId = useId()
const root = useTemplateRef<HTMLElement>('root')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function items(): HTMLElement[] {
  return root.value ? Array.from(root.value.querySelectorAll<HTMLElement>('[role="menuitem"]')) : []
}

async function toggle() {
  open.value = !open.value
  if (!open.value) return
  await nextTick()
  const all = items()
  ;(all.find((el) => el.getAttribute('aria-current') === 'true') ?? all[0])?.focus()
}

function close(returnFocus = false) {
  if (!open.value) return
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

function onMenuKeydown(event: KeyboardEvent) {
  const all = items()
  const index = all.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'Escape') {
    event.preventDefault()
    close(true)
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    all[(index + 1) % all.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    all[(index - 1 + all.length) % all.length]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    all[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    all[all.length - 1]?.focus()
  } else if (event.key === 'Tab') {
    close()
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) close()
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown))
watch(
  () => route.fullPath,
  () => close(),
)

function startCreating() {
  close()
  creating.value = true
}
</script>

<template>
  <div ref="root" class="relative min-w-0">
    <button
      ref="trigger"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="menuId"
      class="flex h-9 max-w-full items-center gap-2 rounded-(--radius-control) border-[1.5px] border-white/20 px-2.5 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 focus-visible:outline-brand-300"
      @click="toggle"
    >
      <AppIcon name="folder" :size="16" class="text-brand-300" />
      <span class="sr-only">Project:</span>
      <span class="truncate">{{ projects.current?.name ?? 'Projects' }}</span>
      <AppIcon name="chevronDown" :size="14" :class="['text-brand-300 transition-transform', open && 'rotate-180']" />
    </button>

    <div
      v-if="open"
      :id="menuId"
      role="menu"
      aria-label="Projects"
      class="absolute top-full left-0 z-30 mt-2 flex w-[min(20rem,calc(100vw-2rem))] animate-float-in flex-col rounded-(--radius-float) bg-white p-1.5 text-ink shadow-(--shadow-float)"
      @keydown="onMenuKeydown"
    >
      <p v-if="projects.status === 'loading'" class="px-3 py-2 text-sm text-ink-muted">Loading projects…</p>
      <p v-else-if="projects.status === 'error'" class="px-3 py-2 text-sm text-high-fg">Couldn't load projects.</p>
      <RouterLink
        v-for="project in [projects.everything, ...projects.list]"
        :key="project.key"
        role="menuitem"
        :to="{ name: projects.lastPage, params: { key: project.key } }"
        :aria-current="project.key === projects.currentKey ? 'true' : undefined"
        :class="[
          'flex items-center gap-3 rounded-(--radius-control) px-2.5 py-2 text-ink no-underline hover:bg-brand-50 focus-visible:bg-brand-50',
          project.key === projects.currentKey && 'bg-brand-50',
        ]"
      >
        <span class="w-12 shrink-0 font-display text-sm font-bold text-brand-800">
          <AppIcon v-if="project.key === projects.everything.key" name="folder" :size="18" />
          <span v-else :style="{ color: projectColour(project.key) }" data-project-key>{{ project.key }}</span>
        </span>
        <span class="flex min-w-0 flex-1 flex-col leading-snug">
          <span class="truncate font-semibold">{{ project.name }}</span>
          <span class="truncate text-xs text-ink-muted">{{ project.activeTickets }} open or in progress</span>
        </span>
        <AppIcon v-if="project.key === projects.currentKey" name="check" :size="16" class="text-brand-700" label="Current project" />
      </RouterLink>
      <div class="mt-1.5 flex flex-col border-t border-line pt-1.5">
        <button
          type="button"
          role="menuitem"
          class="flex items-center gap-2 rounded-(--radius-control) px-2.5 py-2 text-left font-semibold text-brand-800 hover:bg-brand-50 focus-visible:bg-brand-50"
          @click="startCreating"
        >
          <AppIcon name="plus" :size="16" />
          New project
        </button>
        <RouterLink
          role="menuitem"
          to="/projects"
          class="flex items-center gap-2 rounded-(--radius-control) px-2.5 py-2 font-semibold text-ink-soft no-underline hover:bg-brand-50 focus-visible:bg-brand-50"
        >
          <AppIcon name="list" :size="16" />
          Project list
        </RouterLink>
      </div>
    </div>

    <CreateProjectDialog v-model:open="creating" />
  </div>
</template>
