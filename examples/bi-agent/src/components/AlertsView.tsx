import { useState, type FormEvent } from 'react'
import DemoBadge from './DemoBadge'
import GoalsPanel from './GoalsPanel'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, useApi, when } from '@/lib/useApi'
import { cn } from '@/lib/utils'

type Alert = { id: number; kind: string; severity: string; network: string; message: string; created_at: string; resolved_at: string | null }
type State = { open: Alert[]; resolved: Alert[]; thresholds: { cplMax: number; minSpendNoLeads: number } }

const KIND: Record<string, string> = { cpl: 'CPL sobre umbral', sin_leads: 'Anuncio sin leads', sync: 'Sincronización fallida' }
const tone: Record<string, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }
const input = 'border-border bg-background text-foreground w-32 rounded-lg border px-2 py-1.5 text-sm'
const href = (a: Alert) => (a.kind === 'sync' ? '#/sincronizacion' : `#/reportes/${a.network}`)

function Row({ a }: { a: Alert }) {
  return (
    <a href={href(a)} className="hover:bg-subtle flex items-start gap-3 rounded-lg p-2 no-underline">
      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', a.resolved_at ? 'bg-muted text-muted-foreground' : tone[a.severity])}>{a.resolved_at ? 'resuelta' : a.severity}</span>
      <span className="min-w-0 flex-1"><span className="text-foreground block text-sm">{a.message}</span><span className="text-muted-foreground block text-xs">{KIND[a.kind]} · {a.resolved_at ? `resuelta ${when(a.resolved_at)}` : `desde ${when(a.created_at)}`}</span></span>
    </a>
  )
}

function Alerts() {
  const { data, setData, error, setError } = useApi<State>('/api/alerts')
  const [filter, setFilter] = useState('')
  if (!data) return <p className="text-muted-foreground text-sm">{error ?? 'Cargando alertas…'}</p>
  const shown = data.open.filter((a) => !filter || a.kind === filter)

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

  return (
    <div className="space-y-4">
      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {Object.entries(KIND).map(([kind, label]) => (
          <button key={kind} aria-pressed={filter === kind} onClick={() => setFilter(filter === kind ? '' : kind)} className="text-left">
            <Card className={cn('hover:bg-subtle', filter === kind && 'ring-primary ring-2')}><CardContent><p className="text-muted-foreground text-xs">{label}</p><p className="text-foreground text-3xl font-semibold tabular-nums">{data.open.filter((a) => a.kind === kind).length}</p></CardContent></Card>
          </button>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Activas ({shown.length})</CardTitle><CardDescription>Se recalculan con los datos de los últimos 7 días y se resuelven solas.</CardDescription></CardHeader>
        <CardContent className="max-h-112 space-y-1 overflow-auto">{shown.length ? shown.map((a) => <Row key={a.id} a={a} />) : <p className="text-muted-foreground text-sm">Sin alertas activas.</p>}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Resueltas</CardTitle></CardHeader>
        <CardContent className="max-h-72 space-y-1 overflow-auto">{data.resolved.length ? data.resolved.map((a) => <Row key={a.id} a={a} />) : <p className="text-muted-foreground text-sm">Todavía no hay alertas resueltas.</p>}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Umbrales</CardTitle><CardDescription>El umbral general se usa cuando la campaña no tiene meta de CPL ni objetivo propio.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={save} className="flex flex-wrap items-end gap-3">
            <label className="text-muted-foreground flex flex-col text-xs">CPL máximo (USD)<input name="cplMax" type="number" min="0.01" step="any" required defaultValue={data.thresholds.cplMax} className={input} /></label>
            <label className="text-muted-foreground flex flex-col text-xs">Gasto sin leads (USD)<input name="minSpendNoLeads" type="number" min="0.01" step="any" required defaultValue={data.thresholds.minSpendNoLeads} className={input} /></label>
            <Button type="submit" size="sm">Guardar umbrales</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function AlertsView() {
  return (
    <section className="w-full space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Alertas y ritmo</h1>
          <p className="text-muted-foreground mt-1 text-sm">Lo que necesita atención y cómo van las metas.</p>
        </div>
        <DemoBadge />
      </div>
      <Tabs defaultValue="alertas">
        <TabsList><TabsTrigger value="alertas">Alertas</TabsTrigger><TabsTrigger value="metas">Metas y ritmo</TabsTrigger></TabsList>
        <TabsContent value="alertas" className="pt-4"><Alerts /></TabsContent>
        <TabsContent value="metas" className="pt-4"><GoalsPanel /></TabsContent>
      </Tabs>
    </section>
  )
}
