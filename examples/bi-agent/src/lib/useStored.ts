import { useCallback, useEffect, useState } from 'react'

export function readStored<T>(key: string, initial: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : initial } catch { return initial }
}
export function writeStored<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ponytail: storage blocked, state stays in memory only */ }
}

// Reads after mount (SSR-safe), writes through on every set.
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial)
  useEffect(() => setValue(readStored(key, initial)), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      writeStored(key, resolved)
      return resolved
    })
  }, [key])
  return [value, set] as const
}
