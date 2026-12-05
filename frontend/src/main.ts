import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import { useTicketsStore } from './stores/tickets'
import './style.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Leaving a page sends deletes still inside their Undo window instead of losing them.
// Filter changes on the same page (query only) don't count as leaving.
router.beforeEach((to, from) => {
  if (to.path !== from.path) void useTicketsStore().flushPendingDeletes()
})
app.mount('#app')
