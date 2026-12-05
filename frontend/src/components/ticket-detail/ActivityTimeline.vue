<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useNow } from '@/composables/useNow'
import type { ActivityItem } from '@/types/ticket'
import { describeChange } from '@/utils/activity'
import { formatDateTime, formatRelative, initials } from '@/utils/format'

const { items, state } = defineProps<{
  items: readonly ActivityItem[]
  state: 'loading' | 'ready' | 'error'
}>()

const emit = defineEmits<{ retry: [] }>()
defineSlots<{ composer(): unknown }>()

type Tab = 'all' | 'comments' | 'changes'
const tab = shallowRef<Tab>('all')
const now = useNow()

const counts = computed(() => {
  const comments = items.filter((i) => i.kind === 'comment').length
  return { all: items.length, comments, changes: items.length - comments }
})
const tabs = computed(() => [
  { value: 'all' as const, label: `All (${counts.value.all})` },
  { value: 'comments' as const, label: `Comments (${counts.value.comments})` },
  { value: 'changes' as const, label: `Changes (${counts.value.changes})` },
])

const visible = computed(() =>
  items
    .filter((i) => tab.value === 'all' || (tab.value === 'comments' ? i.kind === 'comment' : i.kind === 'change'))
    .map((item) => ({
      item,
      key: `${item.kind}-${item.id}`,
      when: formatRelative(item.createdAt, now.value).replace(/^./, (c) => c.toUpperCase()),
      parts: item.kind === 'change' ? describeChange(item) : [],
    })),
)

const emptyText = computed(() =>
  tab.value === 'comments' ? 'No comments yet. Be the first to add one below.' : tab.value === 'changes' ? 'No changes yet.' : 'No activity yet.',
)
</script>

<template>
  <section aria-labelledby="activity-heading" class="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="activity-heading" class="font-display text-base font-bold text-ink">Activity</h2>
      <SegmentedControl v-model="tab" label="Show activity" :options="tabs" size="sm" />
    </div>

    <div v-if="state === 'loading'" class="flex flex-col gap-4 py-2" aria-busy="true" aria-label="Loading activity">
      <div v-for="i in 3" :key="i" class="flex gap-3" aria-hidden="true">
        <span class="size-8 animate-skeleton rounded-full bg-line" />
        <span class="flex flex-1 flex-col gap-2">
          <span class="h-2.5 w-40 animate-skeleton rounded bg-line" />
          <span class="h-2.5 w-3/4 animate-skeleton rounded bg-line" />
        </span>
      </div>
    </div>

    <div v-else-if="state === 'error'" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-overdue-bg px-4 py-3 text-overdue-fg">
      Couldn't load the activity.
      <BaseButton size="sm" variant="danger-outline" icon="refresh" @click="emit('retry')">Try again</BaseButton>
    </div>

    <p v-else-if="visible.length === 0" class="py-4 text-center text-ink-muted">{{ emptyText }}</p>

    <ol v-else class="flex flex-col">
      <li v-for="({ item, key, when, parts }, index) in visible" :key="key" class="relative flex gap-3 pb-5 last:pb-0">
        <!-- connector line between items -->
        <span v-if="index < visible.length - 1" class="absolute top-9 bottom-1 left-4 w-px bg-line" aria-hidden="true" />
        <template v-if="item.kind === 'comment'">
          <span class="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800" aria-hidden="true">
            {{ initials(item.author) }}
          </span>
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <p class="text-[13px] text-ink-muted">
              <strong class="font-semibold text-ink">{{ item.author }}</strong> commented ·
              <time :datetime="item.createdAt" :title="formatDateTime(item.createdAt)">{{ when }}</time>
            </p>
            <!-- Plain text interpolation: never parsed as HTML; pre-wrap keeps line breaks. -->
            <p class="rounded-xl rounded-tl-sm border border-line-soft bg-surface-muted px-3.5 py-2.5 leading-relaxed break-words whitespace-pre-wrap text-ink-soft">{{ item.text }}</p>
          </div>
        </template>
        <template v-else>
          <span class="relative flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-faint" aria-hidden="true">
            <AppIcon :name="item.field === 'created' ? 'plus' : 'pencil'" :size="14" />
          </span>
          <p class="min-w-0 flex-1 pt-1.5 text-[13px] text-ink-muted">
            <strong class="font-semibold text-ink">{{ item.author }}</strong>
            {{ ' ' }}<template v-for="(part, i) in parts" :key="i"><strong v-if="part.strong" class="font-semibold text-ink-soft">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template>
            · <time :datetime="item.createdAt" :title="formatDateTime(item.createdAt)">{{ when }}</time>
          </p>
        </template>
      </li>
    </ol>

    <div class="border-t border-line-soft pt-4">
      <slot name="composer" />
    </div>
  </section>
</template>
