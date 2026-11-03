import { createLogger, defineConfig, type Plugin, type ViteDevServer, type PreviewServer } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react-swc'
import path from 'node:path'

const viteLogger = createLogger()
// Keep standalone client apps inside their own shell on deep links and refresh.
function clientSiteRoutes(): Plugin {
  const config = JSON.parse(readFileSync(new URL('./config/site-tracker.json', import.meta.url), 'utf8'))
  const bases: string[] = config.sites
    .filter((site: { slug: string; preserveRouting?: boolean }) => site.preserveRouting && /^[a-z0-9-]+$/.test(site.slug))
    .map((site: { slug: string }) => `/client-sites/${site.slug}/`)
  const install = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use((request, response, next) => {
      if (!request.url || !['GET', 'HEAD'].includes(request.method || '')) return next()
      const url = new URL(request.url, 'http://preview.local')
      const base = bases.find(base => url.pathname === base.slice(0, -1) || url.pathname.startsWith(base))
      if (!base) return next()
      if (url.pathname === base.slice(0, -1)) {
        response.writeHead(302, { Location: base + url.search })
        response.end()
        return
      }
      if (request.headers.accept?.includes('text/html') && !path.posix.extname(url.pathname)) {
        request.url = `${base}index.html${url.search}`
      }
      next()
    })
  }
  return { name: 'client-site-routes', configureServer: install, configurePreviewServer: install }
}
const LOG_EMOJI = /\p{Extended_Pictographic}/gu
const VITE_DECORATIONS = ['➜', '✓', '✔', '✗', '✘', '❯'] as const

function withoutEmoji(message: string) {
  let cleanMessage = message
    .replace(LOG_EMOJI, '')
    .replaceAll('\uFE0F', '')
    .replaceAll('\u200D', '')

  for (const decoration of VITE_DECORATIONS) {
    cleanMessage = cleanMessage.replaceAll(decoration, '')
  }

  return cleanMessage
}

const baseInfo = viteLogger.info.bind(viteLogger)
const baseWarn = viteLogger.warn.bind(viteLogger)
const baseWarnOnce = viteLogger.warnOnce.bind(viteLogger)
const baseError = viteLogger.error.bind(viteLogger)

viteLogger.info = (message, options) => baseInfo(withoutEmoji(message), options)
viteLogger.warn = (message, options) => baseWarn(withoutEmoji(message), options)
viteLogger.warnOnce = (message, options) => baseWarnOnce(withoutEmoji(message), options)
viteLogger.error = (message, options) => baseError(withoutEmoji(message), options)

// https://vite.dev/config/
export default defineConfig({
  customLogger: viteLogger,
  plugins: [react(), clientSiteRoutes()],
  server: {
    port: Number(process.env.PORT) || 5173,
    strictPort: false,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@/components": path.resolve(__dirname, "./src/components"),
      "@/pages": path.resolve(__dirname, "./src/pages"),
      "@/lib": path.resolve(__dirname, "./src/lib"),
      "@/hooks": path.resolve(__dirname, "./src/hooks"),
      "@config": path.resolve(__dirname, "./config"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion'],
          gsap: ['gsap'],
          smoothScroll: ['lenis', 'gsap/ScrollTrigger'],
        },
      },
    },
  },
})
