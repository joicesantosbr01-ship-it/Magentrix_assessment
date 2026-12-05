<script lang="ts">
import { reactive } from 'vue'

/**
 * Unsent comments by ticket, for as long as the app is open: closing the panel or moving to another
 * ticket keeps a half-written note with its own ticket instead of losing it or posting it elsewhere.
 * Shared by every composer, so one that opens again while its ticket's comment is still being posted
 * shows that post in progress, and the box empties when it is saved.
 */
const drafts = reactive(new Map<number, string>())
/** Tickets whose comment is being posted. */
const postingIds = reactive(new Set<number>())
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { CURRENT_USER } from '@/config'
import { LIMITS, validateComment } from '@/utils/validation'

/** `post` resolves true when the comment was saved; on false the text stays for another try. */
const { ticketId, post } = defineProps<{ ticketId: number; post: (text: string) => Promise<boolean> }>()

const id = useId()
const text = computed<string>({
  get: () => drafts.get(ticketId) ?? '',
  set: (value) => (value ? drafts.set(ticketId, value) : drafts.delete(ticketId)),
})
const posting = computed(() => postingIds.has(ticketId))

const remaining = computed(() => LIMITS.commentMax - text.value.length)
const canPost = computed(() => !validateComment(text.value) && !posting.value)

async function submit() {
  if (!canPost.value) return
  const target = ticketId
  postingIds.add(target)
  try {
    if (await post(text.value.trim())) drafts.delete(target)
  } finally {
    postingIds.delete(target)
  }
}
</script>

<template>
  <form class="flex flex-col gap-2.5" @submit.prevent="submit">
    <label :for="id" class="flex items-center gap-2 text-sm text-ink-muted">
      <span class="flex size-6 items-center justify-center rounded-full bg-brand-300 text-[10px] font-bold text-[#2e1065]" aria-hidden="true">
        {{ CURRENT_USER.initials }}
      </span>
      Add a comment as <strong class="font-semibold text-ink">{{ CURRENT_USER.name }}</strong>
    </label>
    <textarea
      :id="id"
      v-model="text"
      rows="3"
      :readonly="posting"
      :maxlength="LIMITS.commentMax"
      placeholder="Write an update or a note for the team…"
      :aria-describedby="`${id}-count`"
      :class="[controlClasses(false), 'resize-y py-2.5 leading-relaxed']"
      @keydown.ctrl.enter.prevent="submit"
      @keydown.meta.enter.prevent="submit"
    />
    <div class="flex items-center justify-between gap-3">
      <span :id="`${id}-count`" :class="['text-xs tabular-nums', remaining < 100 ? 'text-medium-fg' : 'text-ink-faint']">
        {{ remaining.toLocaleString('en-US') }} characters left
      </span>
      <BaseButton type="submit" variant="primary" size="sm" icon="comment" :loading="posting" :disabled="!canPost">Post comment</BaseButton>
    </div>
  </form>
</template>
