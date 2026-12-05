import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import { useTicketsStore } from './stores/tickets'
// Self-hosted variable fonts: no request leaves the app, and the design is the same offline.
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './style.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Leaving a page sends deletes still inside their Undo window instead of losing them.
// Filter changes on the same page (query only) don't count as leaving.
router.beforeEach((to, from) => {
  if (to.path !== from.path) void useTicketsStore().flushPendingDeletes()
})
// Closing or reloading the tab, or typing another address, ends the Undo window too: without this the
// timer dies with the page and a confirmed delete never reaches the server. The requests use keepalive.
window.addEventListener('pagehide', () => void useTicketsStore().flushPendingDeletes())
app.mount('#app')
