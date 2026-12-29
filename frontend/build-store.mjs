import { build } from 'vite'
import { writeFile } from 'node:fs/promises'

const api = process.env.STORE_API_URL || '/api/v1'
if (!api.endsWith('/api/v1')) throw new Error('STORE_API_URL must end in /api/v1')
if (api.startsWith('http:') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(api + '/')) {
  throw new Error('STORE_API_URL must use HTTPS outside localhost')
}
if (!api.startsWith('/') && !api.startsWith('https://') && !api.startsWith('http://')) {
  throw new Error('STORE_API_URL must be a relative path or an HTTPS URL')
}

await build({
  configFile: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../docs',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'src/StoreOrders.jsx', name: 'OrderDesk', formats: ['iife'], fileName: () => 'admin.js' },
  },
})

await writeFile(
  new URL('../docs/config.js', import.meta.url),
  `window.storeConfig = { demo: location.protocol === 'file:' || new URLSearchParams(location.search).has('demo'), api: ${JSON.stringify(api)} }\n`,
)
