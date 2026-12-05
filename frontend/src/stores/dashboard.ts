import { defineStore } from 'pinia'
import { readonly, shallowRef, watch } from 'vue'
import type { ApiError } from '@/api/client'
import { isAbortError } from '@/api/client'
import { dashboardApi } from '@/api/dashboard'
import { useProjectsStore } from '@/stores/projects'
import { toApiError, useTicketsStore } from '@/stores/tickets'
import type { DashboardSummary } from '@/types/ticket'

/** The current project's counts for the attention strip, status bar, quick filters and view tabs. */
export const useDashboardStore = defineStore('dashboard', () => {
  const summary = shallowRef<DashboardSummary | null>(null)
  const loading = shallowRef(false)
  const error = shallowRef<ApiError | null>(null)
  const loadedAt = shallowRef<Date | null>(null)

  const projects = useProjectsStore()
  let controller: AbortController | undefined

  async function refresh() {
    const projectKey = projects.currentKey
    if (!projectKey) return
    controller?.abort()
    const current = new AbortController()
    controller = current
    loading.value = true
    error.value = null
    try {
      summary.value = await dashboardApi.summary(projectKey, { signal: current.signal })
      loadedAt.value = new Date()
    } catch (e) {
      if (isAbortError(e)) return
      error.value = toApiError(e)
    } finally {
      if (controller === current) {
        controller = undefined
        loading.value = false
      }
    }
  }

  /** Loads once; later calls reuse what is there (Refresh and ticket changes reload it). */
  function ensureLoaded() {
    if (!summary.value && !loading.value) void refresh()
  }

  // Another project's figures must never show under this project's name.
  watch(
    () => projects.currentKey,
    () => {
      controller?.abort()
      controller = undefined
      summary.value = null
      error.value = null
      loading.value = false
      void refresh()
    },
  )

  // Any change the server confirmed (status, delete, create, comment) can move the counts.
  const tickets = useTicketsStore()
  watch(
    () => tickets.revision,
    () => {
      if (summary.value || error.value) void refresh()
    },
  )

  return {
    summary: readonly(summary),
    loading: readonly(loading),
    error: readonly(error),
    loadedAt: readonly(loadedAt),
    refresh,
    ensureLoaded,
  }
})
