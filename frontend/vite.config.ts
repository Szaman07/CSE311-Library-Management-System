import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Built pages point at their files relative to themselves (./assets/...), so they work
  // in any folder, for example http://localhost/library/backend/public/library/.
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The page calls /api/... on this dev server; Vite forwards those calls to
    // Laravel on port 8000 (php artisan serve), so the browser never talks to another
    // origin (no CORS).
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
