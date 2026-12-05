import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '@/views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView, meta: { title: 'Dashboard' } },
    {
      path: '/tickets/:id(\\d+)',
      name: 'ticket-detail',
      component: () => import('@/views/TicketDetailView.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { title: 'Ticket' },
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'Not found' } },
  ],
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    // Filter changes on the dashboard keep the scroll position; navigating to another page starts at the top.
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

router.afterEach((to) => {
  document.title = `${to.meta.title ?? 'Support Desk'} · Support Desk`
})

export default router
