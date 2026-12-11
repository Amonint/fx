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

// El formato vive en format.mjs.
export { money, count, when, dayLabel } from './format.mjs'
