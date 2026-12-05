import { createRouter, createWebHistory } from 'vue-router'
import TicketListView from '@/views/TicketListView.vue'
import TicketDetailView from '@/views/TicketDetailView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'tickets', component: TicketListView },
    { path: '/tickets/:id', name: 'ticket-detail', component: TicketDetailView, props: true },
  ],
})

export default router
