import { useCallback, useEffect, useState } from 'react'

export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, { method, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Error ${response.status}`)
  return data as T
}

export function useApi<T>(url: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => api<T>(url).then((d) => { setData(d); setError(null) }).catch((e: Error) => setError(e.message)), [url])
  useEffect(() => { reload() }, [reload])
  return { data, setData, error, setError, reload }
}

export const money = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `$${Number(v).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' } as Intl.NumberFormatOptions)}`)
export const count = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString('es', { useGrouping: 'always' } as Intl.NumberFormatOptions))
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('es-EC', { timeZone: 'America/Guayaquil', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
export const dayLabel = (iso: string) => new Date(`${iso}T12:00:00-05:00`).toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: 'numeric', month: 'long' })
