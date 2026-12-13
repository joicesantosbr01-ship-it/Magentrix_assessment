<script lang="ts">
import { reactive } from 'vue'
import { commentDrafts } from '@/utils/commentDrafts'

/**
 * Tickets whose comment is being posted. Shared by every composer, so one that opens again while its ticket's comment
 * is still on its way shows that post in progress, and the box empties when it is saved.
 */
const postingIds = reactive(new Set<number>())

// A half-written note lives only as long as the page, so leaving the page asks first, whichever ticket it is on.
window.addEventListener('beforeunload', (event) => {
  if ([...commentDrafts.values()].some((draft) => draft.trim())) event.preventDefault()
})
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
  get: () => commentDrafts.get(ticketId) ?? '',
  set: (value) => (value ? commentDrafts.set(ticketId, value) : commentDrafts.delete(ticketId)),
})
const posting = computed(() => postingIds.has(ticketId))

const remaining = computed(() => LIMITS.commentMax - text.value.length)
const canPost = computed(() => !validateComment(text.value) && !posting.value)

async function submit() {
  if (!canPost.value) return
  const target = ticketId
  postingIds.add(target)
  try {
    if (await post(text.value.trim())) commentDrafts.delete(target)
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
