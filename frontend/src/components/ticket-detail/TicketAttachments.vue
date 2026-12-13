<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { useNow } from '@/composables/useNow'
import { toApiError, useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import type { Attachment } from '@/types/ticket'
import { ACCEPTED_EXTENSIONS, ACCEPTED_SUMMARY, MAX_FILES_PER_TICKET, fileProblem, formatFileSize } from '@/utils/files'
import { formatRelative } from '@/utils/format'

/**
 * The files on a ticket. Add them with the button or by dropping them on the section; images show a
 * preview, every file downloads from its name, and removing one asks first because it cannot be undone.
 */
const { ticketId } = defineProps<{ ticketId: number }>()

/** A file was added or removed: the timeline has a new entry. */
const emit = defineEmits<{ changed: [] }>()

const tickets = useTicketsStore()
const toasts = useToastStore()
const headingId = useId()
const now = useNow()
const picker = useTemplateRef<HTMLInputElement>('picker')

const files = ref<Attachment[]>([])
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
/** Names of the files being sent, shown as rows until they arrive. */
const uploading = ref<string[]>([])
const dragOver = shallowRef(false)
const removing = shallowRef<Attachment | null>(null)
const removeBusy = shallowRef(false)

const full = computed(() => files.value.length + uploading.value.length >= MAX_FILES_PER_TICKET)

let controller: AbortController | undefined

async function load() {
  controller?.abort()
  const current = (controller = new AbortController())
  state.value = 'loading'
  files.value = []
  try {
    files.value = await ticketsApi.attachments(ticketId, { signal: current.signal })
    state.value = 'ready'
  } catch (e) {
    if (!isAbortError(e)) state.value = 'error'
  }
}

watch(() => ticketId, load, { immediate: true })
onScopeDispose(() => controller?.abort())

// Someone else may have added or removed a file whenever the ticket was touched; the count alone misses a swap.
let latestReread = 0
watch(
  () => [ticketId, tickets.byId[ticketId]?.updatedAt] as const,
  async ([shown, updated], [wasShown, wasUpdated]) => {
    // A first read of the ticket says nothing changed.
    if (shown !== wasShown || !wasUpdated || updated === wasUpdated || state.value !== 'ready') return
    if (uploading.value.length > 0 || removeBusy.value) return
    const request = ++latestReread
    const before = files.value
    const latest = await ticketsApi.attachments(shown).catch(() => null)
    // An answer older than a newer one, or than a change made here meanwhile, is dropped.
    if (latest && shown === ticketId && request === latestReread && files.value === before && uploading.value.length === 0) {
      files.value = latest
    }
  },
)

/**
 * After an upload with no clear answer: the file it left on the server, if any. Throws when the server can't say.
 * `before` holds the files that were there already.
 */
async function findUploaded(target: number, file: File, before: Set<number>) {
  const now = await ticketsApi.attachments(target)
  return now.find((a) => !before.has(a.id) && a.fileName === file.name.trim() && a.size === file.size)
}

/** The ticket's file count (cards and rows show it) and the timeline changed. */
function afterChange(target: number) {
  void tickets.fetchTicket(target).catch(() => {})
  if (target === ticketId) emit('changed')
}

async function add(list: FileList | File[] | null | undefined) {
  const chosen = Array.from(list ?? [])
  if (chosen.length === 0) return
  const target = ticketId
  let added = 0

  for (const file of chosen) {
    if (files.value.length + uploading.value.length >= MAX_FILES_PER_TICKET) {
      toasts.error(`A ticket can have up to ${MAX_FILES_PER_TICKET} files. ${file.name} was not added.`)
      break
    }
    const problem = fileProblem(file)
    if (problem) {
      toasts.error(`${file.name} was not added: ${problem}.`)
      continue
    }

    uploading.value.push(file.name)
    const before = new Set(files.value.map((f) => f.id))
    try {
      let attachment: Attachment
      try {
        attachment = await ticketsApi.addAttachment(target, file)
      } catch (e) {
        const err = toApiError(e)
        if (!err.isUnanswered) throw err
        const found = await findUploaded(target, file, before).catch(() => {
          throw new ApiError(err.status, "Couldn't confirm", `Couldn't confirm that ${file.name} was added. Check the list before adding it again.`)
        })
        if (!found) throw err
        attachment = found
      }
      // The panel may be showing another ticket by the time a large file arrives.
      if (target === ticketId) files.value = [...files.value, attachment]
      added++
    } catch (e) {
      const err = toApiError(e)
      if (err.title === "Couldn't confirm") toasts.error(err.message)
      else
        toasts.error(err.isNetworkError ? `${file.name} was not added: the server can't be reached.` : `${file.name} was not added: ${err.message}`)
    } finally {
      uploading.value.splice(uploading.value.indexOf(file.name), 1)
    }
  }

  if (added > 0) {
    toasts.success(added === 1 ? 'File attached' : `${added} files attached`)
    afterChange(target)
  }
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement
  void add(input.files)
  input.value = '' // so the same file can be picked again after removing it
}

function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

function onDragOver(event: DragEvent) {
  if (!hasFiles(event)) return // a ticket card being dragged is not a file
  event.preventDefault()
  dragOver.value = true
}

function onDrop(event: DragEvent) {
  if (!hasFiles(event)) return
  event.preventDefault()
  dragOver.value = false
  void add(event.dataTransfer?.files)
}

async function confirmRemove() {
  const target = removing.value
  if (!target) return
  removeBusy.value = true
  try {
    await ticketsApi.deleteAttachment(target.ticketId, target.id)
    files.value = files.value.filter((f) => f.id !== target.id)
    removing.value = null
    toasts.success(`${target.fileName} removed`)
    afterChange(target.ticketId)
  } catch (e) {
    const err = toApiError(e)
    // With no clear answer the file may be gone already: the list says.
    const gone =
      err.isNotFound ||
      (err.isUnanswered &&
        (await ticketsApi.attachments(target.ticketId).then(
          (now) => !now.some((f) => f.id === target.id),
          () => false,
        )))
    if (gone) {
      // Removed by this request after all, or by someone else.
      files.value = files.value.filter((f) => f.id !== target.id)
      removing.value = null
      afterChange(target.ticketId)
    } else {
      toasts.error(`Couldn't remove ${target.fileName}. Try again.`)
    }
  } finally {
    removeBusy.value = false
  }
}

const removeOpen = computed({
  get: () => removing.value !== null,
  set: (value) => {
    if (!value) removing.value = null
  },
})
</script>

<template>
  <section
    :aria-labelledby="headingId"
    :class="[
      'flex flex-col gap-3 rounded-(--radius-control) outline-2 outline-offset-4 outline-dashed',
      dragOver ? 'outline-brand-600' : 'outline-transparent',
    ]"
    @dragover="onDragOver"
    @dragleave="dragOver = false"
    @drop="onDrop"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 :id="headingId" class="text-lg font-bold text-ink">
        Attachments
        <span v-if="files.length" class="font-sans text-sm font-semibold text-ink-muted tabular-nums">{{ files.length }}</span>
      </h2>
      <BaseButton size="sm" icon="upload" :disabled="full || state !== 'ready'" @click="picker?.click()">Add files</BaseButton>
      <input
        ref="picker"
        type="file"
        multiple
        class="sr-only"
        tabindex="-1"
        aria-label="Choose files to attach"
        :accept="ACCEPTED_EXTENSIONS.join(',')"
        @change="onPicked"
      />
    </div>

    <p v-if="state === 'loading'" class="h-10 animate-skeleton rounded bg-track" aria-busy="true" aria-label="Loading attachments" />

    <p v-else-if="state === 'error'" class="flex flex-wrap items-center gap-3 text-ink-muted">
      Couldn't load the attachments.
      <BaseButton size="sm" icon="refresh" @click="load">Try again</BaseButton>
    </p>

    <template v-else>
      <ul v-if="files.length || uploading.length" class="divide-y divide-line border-y border-line">
        <li v-for="file in files" :key="file.id" class="flex items-center gap-3 py-2">
          <a
            v-if="file.isImage"
            :href="ticketsApi.attachmentUrl(file.ticketId, file.id)"
            :download="file.fileName"
            tabindex="-1"
            aria-hidden="true"
            class="block size-11 shrink-0 overflow-hidden rounded-[4px] border border-line bg-white"
          >
            <img :src="ticketsApi.attachmentUrl(file.ticketId, file.id)" alt="" loading="lazy" class="size-full object-cover" />
          </a>
          <span v-else class="flex size-11 shrink-0 items-center justify-center rounded-[4px] border border-line bg-white text-ink-muted">
            <AppIcon name="file" :size="20" />
          </span>
          <span class="flex min-w-0 flex-1 flex-col">
            <a
              :href="ticketsApi.attachmentUrl(file.ticketId, file.id)"
              :download="file.fileName"
              class="truncate font-semibold text-brand-800 no-underline hover:underline"
              :title="`Download ${file.fileName}`"
            >
              {{ file.fileName }}
            </a>
            <span class="truncate text-sm text-ink-muted"
              >{{ formatFileSize(file.size) }} · {{ file.uploadedBy }}, {{ formatRelative(file.createdAt, now) }}</span
            >
          </span>
          <button
            type="button"
            class="flex size-8 shrink-0 items-center justify-center rounded-(--radius-control) text-ink-muted hover:bg-overdue-bg hover:text-high-fg"
            :aria-label="`Remove ${file.fileName}`"
            title="Remove"
            @click="removing = file"
          >
            <AppIcon name="trash" :size="16" />
          </button>
        </li>
        <li v-for="name in uploading" :key="`uploading-${name}`" class="flex items-center gap-3 py-2 text-ink-muted" aria-busy="true">
          <span class="flex size-11 shrink-0 animate-skeleton items-center justify-center rounded-[4px] bg-track">
            <AppIcon name="upload" :size="18" />
          </span>
          <span class="min-w-0 flex-1 truncate">Uploading {{ name }}…</span>
        </li>
      </ul>
      <p class="text-sm text-ink-muted">
        <template v-if="full">This ticket has the maximum of {{ MAX_FILES_PER_TICKET }} files.</template>
        <template v-else
          >{{ files.length || uploading.length ? 'Drop more files here.' : 'No files yet. Drop files here or use Add files.' }}
          {{ ACCEPTED_SUMMARY }}.</template
        >
      </p>
    </template>

    <ConfirmDialog
      v-model:open="removeOpen"
      :title="removing ? `Remove ${removing.fileName}?` : ''"
      message="The file will be deleted from this ticket. This cannot be undone."
      confirm-label="Remove file"
      :loading="removeBusy"
      @confirm="confirmRemove"
    />
  </section>
</template>
