import { useEffect, useState } from 'react'
import type { Source } from './model.mjs'

export const SOURCE_STATUS: Record<Source['status'], string> = { ok: 'Al día', stale: 'Sin actualizar hace más de 24 h', error: 'Falló la sincronización', not_connected: 'No conectado' }
export const hasProblem = (s: Source) => s.status === 'error' || s.status === 'stale'

// Un solo estado de las fuentes para barra superior, insignia de Datos y aviso. Se refresca cada minuto.
export function useSources() {
  const [sources, setSources] = useState<Source[]>([])
  useEffect(() => {
    const load = () => fetch('/api/sources').then((r) => (r.ok ? r.json() : null)).then((d) => d && setSources(d)).catch(() => {})
    load()
    const timer = setInterval(load, 60_000)
    window.addEventListener('hashchange', load)
    return () => { clearInterval(timer); window.removeEventListener('hashchange', load) }
  }, [])
  return sources
}
