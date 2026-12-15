import { useState, type FormEvent } from 'react'
import { useUser } from './session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { api, useApi, when } from '@/lib/useApi'
import { cn } from '@/lib/utils'

type Alert = { id: number; kind: string; severity: string; network: string; message: string; created_at: string; resolved_at: string | null }
type State = { open: Alert[]; resolved: Alert[]; thresholds: { cplMax: number; minSpendNoLeads: number } }

const KIND: Record<string, string> = { cpl: 'CPL sobre umbral', sin_leads: 'Anuncio sin leads', sync: 'Sincronización fallida' }
const tone: Record<string, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }
const input = 'border-border bg-background text-foreground w-32 rounded-lg border px-2 py-1.5 text-sm'
const href = (a: Alert) => (a.kind === 'sync' ? '#/datos/fuentes' : `#/campanas?red=${a.network}`)

function Row({ a }: { a: Alert }) {
  return (
    <a href={href(a)} className="hover:bg-subtle flex items-start gap-3 rounded-lg p-2 no-underline">
      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', a.resolved_at ? 'bg-muted text-muted-foreground' : tone[a.severity])}>{a.resolved_at ? 'resuelta' : a.severity}</span>
      <span className="min-w-0 flex-1"><span className="text-foreground block text-sm">{a.message}</span><span className="text-muted-foreground block text-xs">{KIND[a.kind]} · {a.resolved_at ? `resuelta ${when(a.resolved_at)}` : `desde ${when(a.created_at)}`}</span></span>
    </a>
  )
}

// Alertas agrupadas por tipo. `only` limita los tipos: Campañas muestra las de pauta (CPL y gasto sin leads).
export default function AlertsView({ only }: { only?: string[] }) {
  const user = useUser()
  const { data, setData, error, setError } = useApi<State>('/api/alerts')
  if (!data) return <p className="text-muted-foreground text-sm">{error ?? 'Cargando alertas…'}</p>

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      setData(await api<State>('/api/alerts', 'PUT', Object.fromEntries(new FormData(event.currentTarget))))
      setError(null)
      window.dispatchEvent(new Event('bi:alerts'))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const groups = [
    ...Object.entries(KIND).filter(([kind]) => !only || only.includes(kind)).map(([kind, label]) => ({ label, rows: data.open.filter((a) => a.kind === kind) })),
    { label: 'Resueltas', rows: data.resolved.filter((a) => !only || only.includes(a.kind)) },
  ].filter((g) => g.rows.length)

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs">Se calculan con los últimos 7 días cerrados, no con el periodo elegido, y se resuelven solas.</p>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {!data.open.some((a) => !only || only.includes(a.kind)) && <p className="text-muted-foreground text-sm">Sin alertas activas.</p>}
      {groups.map((g) => (
        <details key={g.label} className="border-border rounded-lg border">
          <summary className="text-foreground cursor-pointer px-3 py-2 text-sm font-medium">{g.label} ({g.rows.length})</summary>
          <div className="max-h-96 space-y-1 overflow-auto px-1 pb-2">{g.rows.map((a) => <Row key={a.id} a={a} />)}</div>
        </details>
      ))}
      {user?.role !== 'viewer' && (
        <form onSubmit={save} className="flex flex-wrap items-end gap-3">
          <label className="text-muted-foreground flex flex-col text-xs">CPL máximo (US$)<input name="cplMax" type="number" min="0.01" step="any" required defaultValue={data.thresholds.cplMax} className={input} /></label>
          <label className="text-muted-foreground flex flex-col text-xs">Gasto sin leads (US$)<input name="minSpendNoLeads" type="number" min="0.01" step="any" required defaultValue={data.thresholds.minSpendNoLeads} className={input} /></label>
          <Button type="submit" size="sm">Guardar umbrales</Button>
        </form>
      )}
    </div>
  )
}
