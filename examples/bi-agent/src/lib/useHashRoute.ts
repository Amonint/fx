import { useEffect, useState } from 'react'

export type Network = 'meta' | 'instagram' | 'whatsapp' | 'tiktok' | 'linkedin' | 'x'
const networks: Network[] = ['meta', 'instagram', 'whatsapp', 'tiktok', 'linkedin', 'x']
// Meta Ads agrupa Facebook, Instagram, Messenger y Audience Network (publisher_platform); es un agrupador real, no solo Facebook.
export const networkNames: Record<Network, string> = { meta: 'Meta Ads', instagram: 'Instagram', whatsapp: 'WhatsApp', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads' }

export type Route =
  | { name: 'inicio' }
  | { name: 'informe' }
  | { name: 'conexiones'; id?: string }
  | { name: 'reportes'; network: Network }
  | { name: 'comparativa' }
  | { name: 'agente' }
  | { name: 'exportar' }
  | { name: 'integraciones' }
  | { name: 'agente-config'; tab?: string }
  | { name: 'envios'; id?: string }
  | { name: 'configuracion'; tab?: string }
  | { name: 'sincronizacion' }
  | { name: 'alertas' }
  | { name: 'crm' }
  | { name: 'usuarios' }
  | { name: 'memorias' }
  | { name: 'proximamente'; label: string }

export function parseHash(hash: string): Route {
  const [first, second] = hash.replace(/^#\/?/, '').split('?')[0].split('/')
  if (first === 'informe') return { name: 'informe' }
  if (first === 'conexiones') return { name: 'conexiones', id: second }
  if (first === 'reportes') return { name: 'reportes', network: networks.find((n) => n === second) ?? 'meta' }
  if (first === 'comparativa') return { name: 'comparativa' }
  if (first === 'agente') return { name: 'agente' }
  if (first === 'exportar') return { name: 'exportar' }
  if (first === 'integraciones') return { name: 'integraciones' }
  if (first === 'agente-config') return { name: 'agente-config', tab: second }
  if (first === 'envios') return { name: 'envios', id: second }
  if (first === 'configuracion') return { name: 'configuracion', tab: second }
  if (first === 'sincronizacion' || first === 'alertas' || first === 'crm' || first === 'usuarios' || first === 'memorias') return { name: first }
  return { name: 'inicio' }
}

export function navigate(path: string) {
  window.location.hash = path
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>({ name: 'inicio' })
  useEffect(() => {
    const sync = () => setRoute(parseHash(window.location.hash))
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return route
}
