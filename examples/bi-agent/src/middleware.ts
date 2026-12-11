// Permisos en el servidor para todas las APIs: sesión, rol y recorte por red/cuenta de la petición.
import { defineMiddleware } from 'astro:middleware'
import { runWithAccess } from './lib/access.mjs'
import { authorize, COOKIE } from './lib/auth.mjs'
import { ensureDemoAutomation } from './lib/demoAutomation.mjs'
import { startScheduler } from './lib/syncEngine.mjs'

export const onRequest = defineMiddleware((context, next) => {
  const { pathname } = context.url
  // Fuera de runWithAccess: el programador trabaja con todos los datos.
  startScheduler({ before: ensureDemoAutomation })
  if (!pathname.startsWith('/api/')) return next()
  const result = authorize({ method: context.request.method, pathname: pathname.replace(/\/+$/, ''), token: context.cookies.get(COOKIE)?.value })
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
  ;(context.locals as { user?: unknown }).user = result.user
  return runWithAccess(result.access, () => next())
})
