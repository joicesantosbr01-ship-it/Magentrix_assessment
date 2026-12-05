import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useProjectsStore } from '@/stores/projects'
import { PROJECT_PAGES, type ProjectPage } from '@/types/project'

export const routes: RouteRecordRaw[] = [
  // "/" goes to the board of the project used last (decided in the guard below, once projects are loaded).
  { path: '/', name: 'home', component: () => import('@/views/ProjectsView.vue'), meta: { title: 'Projects' } },
  { path: '/projects', name: 'projects', component: () => import('@/views/ProjectsView.vue'), meta: { title: 'Projects' } },
  {
    path: '/projects/:key',
    component: () => import('@/views/ProjectLayout.vue'),
    props: (route) => ({ projectKey: String(route.params.key) }),
    children: [
      { path: '', redirect: (to) => ({ name: 'board', params: to.params }) },
      { path: 'board', name: 'board', component: () => import('@/views/BoardView.vue'), meta: { title: 'Board', page: 'board' } },
      { path: 'backlog', name: 'backlog', component: () => import('@/views/BacklogView.vue'), meta: { title: 'Backlog', page: 'backlog' } },
      { path: 'tickets', name: 'tickets', component: () => import('@/views/TicketsView.vue'), meta: { title: 'Tickets', page: 'tickets' } },
    ],
  },
  {
    path: '/tickets/:id(\\d+)',
    name: 'ticket-detail',
    component: () => import('@/views/TicketDetailView.vue'),
    props: (route) => ({ id: Number(route.params.id) }),
    meta: { title: 'Ticket' },
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'Not found' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    // Filter changes on a page keep the scroll position; navigating to another page starts at the top.
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  const projects = useProjectsStore()

  if (to.name === 'home') {
    await projects.load()
    const key = projects.preferredKey()
    // With no projects (or the API down) the project list page explains what to do.
    return key ? { name: 'board', params: { key }, replace: true } : { name: 'projects', replace: true }
  }

  // /projects/bill/board works, and is rewritten to the project's real key.
  const key = to.params.key
  if (typeof key === 'string' && key !== key.toUpperCase()) {
    return { ...to, params: { ...to.params, key: key.toUpperCase() }, replace: true }
  }
  return true
})

router.afterEach((to, from) => {
  const projects = useProjectsStore()
  const page = to.meta.page as ProjectPage | undefined
  if (page && PROJECT_PAGES.includes(page)) projects.lastPage = page

  // A query change (filters, ?ticket=12, ?edit=1) stays on the same page and keeps its title, e.g. the
  // ticket's own title that the detail page sets. (The first navigation comes from START, with no match.)
  if (to.path === from.path && from.matched.length > 0) return
  const project = typeof to.params.key === 'string' ? projects.find(to.params.key)?.name : undefined
  document.title = [to.meta.title, project, 'Support Desk'].filter(Boolean).join(' · ')
})

export default router
