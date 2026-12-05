import { defineStore } from 'pinia'
import { readonly, shallowRef, watch } from 'vue'
import type { ApiError } from '@/api/client'
import { isAbortError } from '@/api/client'
import { dashboardApi } from '@/api/dashboard'
import { toApiError, useTicketsStore } from '@/stores/tickets'
import type { DashboardSummary } from '@/types/ticket'

/** Counts for the tiles, status breakdown, workload and sidebar views. */
export const useDashboardStore = defineStore('dashboard', () => {
  const summary = shallowRef<DashboardSummary | null>(null)
  const loading = shallowRef(false)
  const error = shallowRef<ApiError | null>(null)
  const loadedAt = shallowRef<Date | null>(null)

  let controller: AbortController | undefined

  async function refresh() {
    controller?.abort()
    const current = new AbortController()
    controller = current
    loading.value = true
    error.value = null
    try {
      summary.value = await dashboardApi.summary({ signal: current.signal })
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
