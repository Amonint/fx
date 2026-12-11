import { useSyncExternalStore } from 'react'

export type ConnBrand = 'meta' | 'instagram' | 'whatsapp' | 'tiktok' | 'linkedin' | 'x' | 'db'
export type ConnStatus = 'active' | 'syncing' | 'error'
export type Connection = { id: string; brand: ConnBrand; name: string; subtitle: string; status: ConnStatus; accounts: number; records: number; lastSync: string; error?: string }

// ponytail: in-memory demo store (connections are simulated); swap for an API-backed store when real OAuth lands.
let connections: Connection[] = [
  { id: 'meta-oderbiz', brand: 'meta', name: 'Meta Ads', subtitle: 'Oderbiz Business · Meta', status: 'active', accounts: 3, records: 48257, lastSync: 'hoy, 06:00' },
  { id: 'ig-oderbiz', brand: 'instagram', name: 'Instagram', subtitle: '@oderbiz · Perfil profesional', status: 'syncing', accounts: 1, records: 9422, lastSync: 'hoy, 06:00' },
  { id: 'wa-oderbiz', brand: 'whatsapp', name: 'WhatsApp Business', subtitle: 'Oderbiz Mensajería · Cloud API', status: 'error', accounts: 1, records: 17410, lastSync: 'ayer, 18:00', error: 'El token de acceso de WhatsApp venció. Reconecta la cuenta para seguir sincronizando.' },
  { id: 'tt-oderbiz', brand: 'tiktok', name: 'TikTok Ads', subtitle: 'Oderbiz · TikTok for Business', status: 'active', accounts: 1, records: 6310, lastSync: 'hoy, 06:00' },
  { id: 'li-oderbiz', brand: 'linkedin', name: 'LinkedIn Ads', subtitle: 'Oderbiz S.A. · Campaign Manager', status: 'active', accounts: 1, records: 3880, lastSync: 'hoy, 06:00' },
  { id: 'x-oderbiz', brand: 'x', name: 'X Ads', subtitle: '@oderbiz · X Ads', status: 'active', accounts: 1, records: 2150, lastSync: 'hoy, 06:00' },
]
const listeners = new Set<() => void>()
const set = (next: Connection[]) => { connections = next; listeners.forEach((l) => l()) }

export const useConnections = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => connections, () => connections)

export const addConnection = (c: Omit<Connection, 'id' | 'status' | 'lastSync'>) => {
  const id = `${c.brand}-${Date.now()}`
  set([...connections, { ...c, id, status: 'active', lastSync: 'ahora' }])
  return id
}
export const reconnect = (id: string) => set(connections.map((c) => (c.id === id ? { ...c, status: 'active', error: undefined, lastSync: 'ahora' } : c)))
export const syncNow = (id: string) => set(connections.map((c) => (c.id === id ? { ...c, status: 'active', lastSync: 'ahora', records: c.records + Math.round(300 + Math.random() * 900) } : c)))
export const removeConnection = (id: string) => set(connections.filter((c) => c.id !== id))
