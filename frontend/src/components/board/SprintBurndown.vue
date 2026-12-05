<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { isAbortError } from '@/api/client'
import { sprintsApi } from '@/api/projects'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useNow } from '@/composables/useNow'
import { useTicketsStore } from '@/stores/tickets'
import type { SprintBurndown } from '@/types/project'
import { axisTicks, burndownSeries, paceSummary, type BurndownMode } from '@/utils/burndown'

/**
 * Burndown of the running sprint: what is left each day against the even pace to zero, in story
 * points or in tickets. It reloads quietly whenever a ticket changes, so a card dropped in Resolved
 * shows on the line.
 */
const { sprintId } = defineProps<{ sprintId: number }>()

const STORAGE_KEY = 'supportdesk.sprintProgress'
const tickets = useTicketsStore()
const headingId = useId()

const data = shallowRef<SprintBurndown | null>(null)
const state = shallowRef<'loading' | 'ready' | 'error'>('loading')
const mode = shallowRef<BurndownMode>('points')
let modeChosen = false
const open = shallowRef(localStorage.getItem(STORAGE_KEY) !== 'closed')

watch(open, (isOpen) => localStorage.setItem(STORAGE_KEY, isOpen ? 'open' : 'closed'))

// ---- loading

let controller: AbortController | undefined
let timer: ReturnType<typeof setTimeout> | undefined

async function load() {
  controller?.abort()
  const current = (controller = new AbortController())
  try {
    const result = await sprintsApi.burndown(sprintId, { signal: current.signal })
    data.value = result
    // A sprint nobody estimated is counted in tickets, unless the manager already picked a measure.
    if (!modeChosen) mode.value = result.totalPoints > 0 ? 'points' : 'tickets'
    state.value = 'ready'
  } catch (e) {
    if (!isAbortError(e) && !data.value) state.value = 'error'
  }
}

function retry() {
  state.value = 'loading'
  void load()
}

watch(
  () => sprintId,
  () => {
    data.value = null
    state.value = 'loading'
    void load()
  },
  { immediate: true },
)
watch(
  () => tickets.revision,
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => void load(), 400)
  },
)

// After midnight "today" is a new day on the chart; the board can stay open overnight.
const now = useNow()
watch(
  () => now.value.toDateString(),
  () => void load(),
)

function chooseMode(value: BurndownMode) {
  modeChosen = true
  mode.value = value
}

// ---- geometry

const HEIGHT = 190
const MARGIN = { top: 14, right: 18, bottom: 26, left: 34 }
const frame = useTemplateRef<HTMLElement>('frame')
const width = shallowRef(640)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => {
    if (entry && entry.contentRect.width > 0) width.value = Math.round(entry.contentRect.width)
  })
  watch(frame, (el, previous) => {
    if (previous) observer?.unobserve(previous)
    if (el) observer?.observe(el)
  }, { immediate: true })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  controller?.abort()
  clearTimeout(timer)
})

const series = computed(() => (data.value ? burndownSeries(data.value, mode.value) : null))
const summary = computed(() => (series.value ? paceSummary(series.value, mode.value) : ''))
const unit = computed(() => (mode.value === 'points' ? 'points' : 'tickets'))

const chart = computed(() => {
  const s = series.value
  if (!s || s.points.length < 2) return null
  const lastDay = s.points.length - 1
  const highest = Math.max(s.total, ...s.points.map((p) => p.remaining ?? 0))
  const ticks = axisTicks(highest)
  const top = ticks[ticks.length - 1]!
  const innerWidth = Math.max(120, width.value - MARGIN.left - MARGIN.right)
  const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const x = (day: number) => MARGIN.left + (day / lastDay) * innerWidth
  const y = (value: number) => MARGIN.top + (1 - value / top) * innerHeight

  const actual = s.points.filter((p) => p.remaining !== null)
  const labelEvery = Math.max(1, Math.ceil(lastDay / Math.max(2, Math.floor(innerWidth / 72))))
  return {
    x,
    y,
    lastDay,
    baseline: y(0),
    right: x(lastDay),
    gridlines: ticks.map((value) => ({ value, y: y(value) })),
    xLabels: s.points.filter((p) => p.day % labelEvery === 0 || p.day === lastDay).filter((p, _, all) => p.day === lastDay || lastDay - p.day >= labelEvery || all.length < 3),
    ideal: { x1: x(0), y1: y(s.total), x2: x(lastDay), y2: y(0) },
    line: actual.map((p) => `${x(p.day)},${y(p.remaining!)}`).join(' '),
    dots: actual.map((p) => ({ day: p.day, cx: x(p.day), cy: y(p.remaining!) })),
    step: innerWidth / lastDay,
  }
})

const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
function dayLabel(point: { day: number; date: string }): string {
  return point.day === 0 ? 'Start' : dayFormat.format(new Date(`${point.date}T00:00:00`))
}
function round(value: number): string {
  return String(Math.round(value * 10) / 10)
}

// ---- hover and keyboard

const hovered = shallowRef<number | null>(null)

function onPointerMove(event: PointerEvent) {
  const c = chart.value
  const el = frame.value
  if (!c || !el) return
  const offset = event.clientX - el.getBoundingClientRect().left
  hovered.value = Math.min(c.lastDay, Math.max(0, Math.round((offset - MARGIN.left) / c.step)))
}

function onKeydown(event: KeyboardEvent) {
  const c = chart.value
  if (!c || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
  event.preventDefault()
  const from = hovered.value ?? series.value?.current?.day ?? 0
  hovered.value = Math.min(c.lastDay, Math.max(0, from + (event.key === 'ArrowRight' ? 1 : -1)))
}

const tooltip = computed(() => {
  const c = chart.value
  const s = series.value
  if (!c || !s || hovered.value === null) return null
  const point = s.points[hovered.value]
  if (!point) return null
  const isNow = s.current?.day === point.day && point.day !== 0 && point.day !== c.lastDay
  return {
    title: point.day === 0 ? 'Start of the sprint' : isNow ? `${dayLabel(point)}, so far` : `End of ${dayLabel(point)}`,
    remaining: point.remaining,
    ideal: round(point.ideal),
    x: c.x(point.day),
    y: point.remaining === null ? null : c.y(point.remaining),
    alignRight: c.x(point.day) > width.value - 170,
  }
})

const done = computed(() => (series.value?.current?.remaining == null ? 0 : series.value.total - series.value.current.remaining))
</script>

<template>
  <section :aria-labelledby="headingId" class="rule-top flex flex-col gap-3 pt-4">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button
        type="button"
        :aria-expanded="open"
        class="-ml-1.5 inline-flex items-center gap-1.5 rounded-(--radius-control) px-1.5 py-1 text-ink hover:bg-lane"
        @click="open = !open"
      >
        <AppIcon name="chevronDown" :size="16" :class="['transition-transform', !open && '-rotate-90']" />
        <h2 :id="headingId" class="text-lg font-bold">Sprint progress</h2>
      </button>
      <p v-if="state === 'ready' && series" class="text-ink-muted" aria-live="polite">
        <span class="font-semibold text-ink tabular-nums">{{ done }} of {{ series.total }} {{ unit }} done</span>
        <span aria-hidden="true"> · </span>{{ summary }}
      </p>
      <SegmentedControl
        v-if="open && state === 'ready'"
        :model-value="mode"
        label="Measure progress in"
        :options="[{ value: 'points', label: 'Story points' }, { value: 'tickets', label: 'Tickets' }]"
        class="ml-auto"
        @update:model-value="chooseMode"
      />
    </div>

    <template v-if="open">
      <div v-if="state === 'loading'" class="h-[190px] animate-skeleton rounded bg-track" aria-busy="true" aria-label="Loading sprint progress" />

      <p v-else-if="state === 'error'" class="flex flex-wrap items-center gap-3 text-ink-muted">
        Couldn't load the sprint's progress.
        <BaseButton icon="refresh" @click="retry">Try again</BaseButton>
      </p>

      <template v-else-if="chart && series && data">
        <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-muted">
          <span class="inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--color-brand-700)" stroke-width="2.5" stroke-linecap="round" /></svg>
            {{ mode === 'points' ? 'Points left' : 'Tickets left' }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--color-ink-faint)" stroke-width="1.5" stroke-dasharray="4 4" /></svg>
            Even pace
          </span>
          <span v-if="mode === 'points' && data.unestimatedTickets > 0" class="ml-auto">
            {{ data.unestimatedTickets }} {{ data.unestimatedTickets === 1 ? 'ticket has' : 'tickets have' }} no estimate and {{ data.unestimatedTickets === 1 ? 'is' : 'are' }} not counted
          </span>
        </div>

        <div
          ref="frame"
          tabindex="0"
          role="group"
          :aria-label="`Burndown chart, ${unit} left per day. ${summary}. Use the left and right arrow keys to read each day.`"
          class="relative rounded-(--radius-control) outline-offset-2"
          @pointermove="onPointerMove"
          @pointerleave="hovered = null"
          @keydown="onKeydown"
          @blur="hovered = null"
        >
          <svg :width="width" :height="HEIGHT" :viewBox="`0 0 ${width} ${HEIGHT}`" class="block max-w-full" aria-hidden="true">
            <g v-for="g in chart.gridlines" :key="g.value">
              <line :x1="MARGIN.left" :x2="chart.right" :y1="g.y" :y2="g.y" :stroke="g.value === 0 ? 'var(--color-rule)' : 'var(--color-line)'" stroke-width="1" />
              <text :x="MARGIN.left - 8" :y="g.y" dy="0.32em" text-anchor="end" class="fill-ink-muted text-xs tabular-nums">{{ g.value }}</text>
            </g>
            <text
              v-for="p in chart.xLabels"
              :key="p.day"
              :x="chart.x(p.day)"
              :y="HEIGHT - 6"
              :text-anchor="p.day === 0 ? 'start' : p.day === chart.lastDay ? 'end' : 'middle'"
              class="fill-ink-muted text-xs"
            >
              {{ dayLabel(p) }}
            </text>

            <line
              :x1="chart.ideal.x1"
              :y1="chart.ideal.y1"
              :x2="chart.ideal.x2"
              :y2="chart.ideal.y2"
              stroke="var(--color-ink-faint)"
              stroke-width="1.5"
              stroke-dasharray="4 4"
            />

            <line v-if="tooltip" :x1="tooltip.x" :x2="tooltip.x" :y1="MARGIN.top" :y2="chart.baseline" stroke="var(--color-ink-faint)" stroke-width="1" />

            <polyline :points="chart.line" fill="none" stroke="var(--color-brand-700)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
            <circle
              v-for="d in chart.dots"
              :key="d.day"
              :cx="d.cx"
              :cy="d.cy"
              :r="d.day === series.current?.day || d.day === hovered ? 5 : 3"
              fill="var(--color-brand-700)"
              stroke="var(--color-canvas)"
              stroke-width="2"
            />
            <text
              v-if="series.current && series.current.remaining !== null && hovered === null"
              :x="chart.x(series.current.day) + 9"
              :y="chart.y(series.current.remaining)"
              dy="-0.6em"
              :text-anchor="chart.x(series.current.day) > width - 90 ? 'end' : 'start'"
              :dx="chart.x(series.current.day) > width - 90 ? -18 : 0"
              class="fill-ink text-sm font-bold tabular-nums"
            >
              {{ series.current.remaining }} left
            </text>
          </svg>

          <div
            v-if="tooltip"
            role="status"
            class="pointer-events-none absolute top-1 z-10 w-40 rounded-(--radius-control) bg-white px-3 py-2 text-sm shadow-(--shadow-float)"
            :style="tooltip.alignRight ? { right: `${width - tooltip.x + 10}px` } : { left: `${tooltip.x + 10}px` }"
          >
            <p class="font-semibold text-ink">{{ tooltip.title }}</p>
            <p class="flex justify-between gap-3 text-ink-muted">
              <span>Left</span>
              <span class="font-semibold text-ink tabular-nums">{{ tooltip.remaining ?? '–' }}</span>
            </p>
            <p class="flex justify-between gap-3 text-ink-muted">
              <span>Even pace</span>
              <span class="tabular-nums">{{ tooltip.ideal }}</span>
            </p>
          </div>
        </div>

        <table class="sr-only">
          <caption>{{ mode === 'points' ? 'Story points' : 'Tickets' }} left per day of {{ data.name }}</caption>
          <thead>
            <tr><th scope="col">Day</th><th scope="col">Left</th><th scope="col">Even pace</th></tr>
          </thead>
          <tbody>
            <tr v-for="p in series.points" :key="p.day">
              <th scope="row">{{ p.day === 0 ? 'Start of the sprint' : `End of ${dayLabel(p)}` }}</th>
              <td>{{ p.remaining ?? 'Not yet' }}</td>
              <td>{{ round(p.ideal) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </template>
  </section>
</template>
