/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // Override with VITE_API_PROXY=http://localhost:5081 to point at another API instance.
        target: process.env.VITE_API_PROXY ?? 'http://localhost:5080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
    poolOptions: {
      forks: {
        // Node 25 turns its own Web Storage on, and its localStorage getter gets in the way of jsdom's. Turn it off
        // where this Node knows the flag (older versions do not, and reject it).
        execArgv: process.allowedNodeEnvironmentFlags.has('--no-webstorage') ? ['--no-webstorage'] : [],
      },
    },
  },
})
