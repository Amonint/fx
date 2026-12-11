import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'

// `--host` en desarrollo o preview expondría hasta los archivos del proyecto, y Vite los sirve sin pasar por el middleware.
const localOnly = {
  name: 'solo-localhost-sin-login',
  hooks: {
    'astro:config:done': ({ config }) => {
      const { host } = config.server
      if (process.env.BI_AUTH !== '1' && process.argv.some((a) => a === 'dev' || a === 'preview') && host && !['localhost', '127.0.0.1', '::1'].includes(host)) {
        throw new Error('Sin BI_AUTH=1 el servidor solo escucha en localhost. Actívalo o quita --host.')
      }
    },
  },
}

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react(), localOnly],
  vite: {
    plugins: [tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  },
})
