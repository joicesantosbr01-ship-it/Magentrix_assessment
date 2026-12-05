import { defineStore } from 'pinia'
import { readonly, ref } from 'vue'
import { dashboardApi } from '@/api/dashboard'

/** The support team members tickets can be assigned to. Loaded once; the list rarely changes. */
export const useTeamStore = defineStore('team', () => {
  const members = ref<string[]>([])
  let pending: Promise<void> | undefined

  function load() {
    pending ??= dashboardApi
      .team()
      .then((names) => {
        members.value = names
      })
      .catch(() => {
        pending = undefined // let a later call retry; assignee pickers fall back to what's on the tickets
      })
    return pending
  }

  return { members: readonly(members), load }
})
