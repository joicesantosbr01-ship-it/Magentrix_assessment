<script setup lang="ts">
import { computed, shallowRef, useId } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { controlClasses } from '@/components/ui/controlClasses'
import { CURRENT_USER } from '@/config'
import { LIMITS } from '@/utils/validation'

/** `post` resolves true when the comment was saved; on false the text stays for another try. */
const { post } = defineProps<{ post: (text: string) => Promise<boolean> }>()

const id = useId()
const text = shallowRef('')
const posting = shallowRef(false)

const remaining = computed(() => LIMITS.commentMax - text.value.length)
const canPost = computed(() => text.value.trim().length > 0 && remaining.value >= 0 && !posting.value)

async function submit() {
  if (!canPost.value) return
  posting.value = true
  try {
    if (await post(text.value.trim())) text.value = ''
  } finally {
    posting.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-2.5" @submit.prevent="submit">
    <label :for="id" class="flex items-center gap-2 text-[13px] text-ink-muted">
      <span class="flex size-6 items-center justify-center rounded-full bg-brand-300 text-[10px] font-bold text-[#2e1065]" aria-hidden="true">
        {{ CURRENT_USER.initials }}
      </span>
      Add a comment as <strong class="font-semibold text-ink">{{ CURRENT_USER.name }}</strong>
    </label>
    <textarea
      :id="id"
      v-model="text"
      rows="3"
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
