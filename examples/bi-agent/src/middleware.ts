// Permisos en el servidor para todas las APIs: sesión, rol y recorte por red/cuenta de la petición.
import { defineMiddleware } from 'astro:middleware'
import { runWithAccess } from './lib/access.mjs'
import { authorize, COOKIE, refuseRemote } from './lib/auth.mjs'
import { ensureDemoAutomation } from './lib/demoAutomation.mjs'
import { startScheduler } from './lib/syncEngine.mjs'

export const onRequest = defineMiddleware((context, next) => {
  const { pathname } = context.url
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/api/health') return next()
  if (refuseRemote({ method: context.request.method, pathname: path, address: context.clientAddress, headers: context.request.headers })) {
    return Response.json({ error: 'Sin BI_AUTH=1 esta aplicación solo atiende desde el mismo equipo. Actívalo para publicarla.' }, { status: 403 })
  }
  // Fuera de runWithAccess: el programador trabaja con todos los datos.
  startScheduler({ before: ensureDemoAutomation })
  if (!pathname.startsWith('/api/')) return next()
  const result = authorize({ method: context.request.method, pathname: pathname.replace(/\/+$/, ''), token: context.cookies.get(COOKIE)?.value })
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
  ;(context.locals as { user?: unknown }).user = result.user
  return runWithAccess(result.access, () => next())
})
