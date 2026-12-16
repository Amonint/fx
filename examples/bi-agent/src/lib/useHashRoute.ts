import { useEffect, useState } from 'react'
import { canonicalHash, keptAfter, parseHash, type Query, type Route } from './model.mjs'

export type { Route }
export { NETWORK_NAMES as networkNames } from './model.mjs'

// Último periodo y red vistos: los enlaces que no los traen los recuperan, así persisten en la URL.
let kept: Query = {}

// Redirige las rutas antiguas sin añadir una entrada al historial.
function read(): Route {
  const next = canonicalHash(window.location.hash, kept)
  if (next !== window.location.hash) window.history.replaceState(null, '', next)
  const route = parseHash(next)
  kept = keptAfter(kept, next)
  return route
}

export function navigate(path: string) {
  window.location.hash = path
}

// Cambia parámetros de la ruta actual; undefined los quita.
export function setQuery(changes: Query) {
  const [path, search = ''] = window.location.hash.split('?')
  const params = new URLSearchParams(search)
  for (const [key, value] of Object.entries(changes)) value ? params.set(key, value) : params.delete(key)
  window.location.hash = `${path}?${params}`
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => (typeof window === 'undefined' ? { area: 'inicio', query: {} } : read()))
  useEffect(() => {
    const sync = () => setRoute(read())
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return route
}
