import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin, type PreviewServer, type ViteDevServer } from 'vite'
import { defineConfig } from 'vitest/config'
import { GET } from './api/openweather.ts'
import { seoPlugin } from './config/seo.ts'

// Vercel serves api/ in production; run the same handler locally so `npm run dev` needs no Vercel CLI.
function localApi(): Plugin {
  const serve = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use('/api/openweather', async (request, response) => {
      const result = await GET(new Request(new URL(request.originalUrl ?? '/', 'http://localhost')))
      response.writeHead(result.status, Object.fromEntries(result.headers))
      response.end(await result.text())
    })
  }
  return { name: 'local-api', configureServer: serve, configurePreviewServer: serve }
}

export default defineConfig(({ mode }) => {
  // No VITE_ prefix: the key reaches this Node process but never the browser bundle.
  Object.assign(process.env, loadEnv(mode, process.cwd(), 'OPENWEATHER_'))
  return {
    plugins: [react(), tailwindcss(), seoPlugin(), localApi()],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'tests/api/**/*.test.ts'],
      clearMocks: true,
      restoreMocks: true,
    },
  }
})
