import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import DemoBadge from './DemoBadge'
import EChartFrame from './charts/EChartFrame'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { count, dateRange, money, shortDate } from '@/lib/format.mjs'
import { NETWORK_NAMES } from '@/lib/model.mjs'
import { api, useApi } from '@/lib/useApi'
import { cn } from '@/lib/utils'

export type Goal = {
  id: number; network: string | null; campaign_name: string | null; metric: 'spend' | 'leads' | 'cpl'; target: number; since: string; until: string
  actual: number | null; expected: number; projection: number | null; requiredPerDay: number | null; neededSpend: number | null
  status: string; asOf: string | null; elapsed: number; totalDays: number; remaining: number; series: { date: string; value: number }[]; demo: boolean
}
type State = { goals: Goal[]; campaigns: { network: string; campaign_name: string }[] }

const NETWORKS: Record<string, string> = Object.fromEntries((['meta', 'google', 'tiktok', 'linkedin', 'x'] as const).map((n) => [n, NETWORK_NAMES[n]]))
const METRIC = { spend: 'Inversión', leads: 'Leads', cpl: 'CPL' }
const STATUS: Record<string, [string, string]> = {
  en_ritmo: ['En ritmo', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'], adelantado: ['Adelantada', 'bg-brand-soft text-primary'],
  atrasado: ['Atrasada', 'bg-amber-soft text-foreground'], excedido: ['Por encima', 'bg-danger-soft text-destructive'], sin_datos: ['Sin datos aún', 'bg-muted text-muted-foreground'],
}
const input = 'border-border bg-background text-foreground w-full rounded-lg border px-2 py-1.5 text-sm'
const show = (g: Goal, v: number | null) => (g.metric === 'leads' ? count(v) : money(v))

function chart(g: Goal) {
  const dates = Array.from({ length: g.totalDays }, (_, i) => new Date(Date.parse(`${g.since}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10))
  const actual = new Map(g.series.map((p) => [p.date, p.value]))
  const closed = g.asOf ? (actual.get(g.asOf) ?? g.actual ?? 0) : 0
  let last = 0
  return {
    grid: { left: 8, right: 8, top: 28, bottom: 4, containLabel: true },
    legend: { top: 0, data: ['Real', 'Ritmo parejo', 'Proyección'] },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: dates.map((d) => d.slice(5)), boundaryGap: false },
    yAxis: { type: 'value' },
    series: [
      { name: 'Real', type: 'line', showSymbol: false, areaStyle: { opacity: 0.15 }, data: dates.map((d) => (g.asOf && d <= g.asOf ? (last = actual.get(d) ?? last) : null)) },
      { name: 'Ritmo parejo', type: 'line', showSymbol: false, lineStyle: { type: 'dotted' }, data: dates.map((_, i) => Math.round((g.target * (i + 1)) / g.totalDays)) },
      { name: 'Proyección', type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: dates.map((d, i) => (g.asOf && g.projection !== null && d >= g.asOf && g.remaining ? Math.round(closed + ((g.projection - closed) * (i + 1 - g.elapsed)) / g.remaining) : null)) },
    ],
  }
}

function GoalCard({ g, onDelete }: { g: Goal; onDelete: () => void }) {
  const [label, tone] = STATUS[g.status]
  const ratio = g.actual === null ? 0 : Math.min(1, g.actual / g.target)
  const name = g.campaign_name ?? (g.network ? NETWORKS[g.network] : 'Todas las redes')
  return (
    <Card>
      <CardHeader>
        <CardDescription>{METRIC[g.metric]} · {g.network ? NETWORKS[g.network] : 'Todas las redes'} · {dateRange(g)}</CardDescription>
        <CardTitle className="flex flex-wrap items-center gap-2">{name}<span className={cn('rounded-full px-2 py-0.5 text-xs', tone)}>{label}</span>{g.demo && <DemoBadge label="Meta de demostración" />}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-baseline gap-2"><span className="text-foreground text-2xl font-semibold tabular-nums">{show(g, g.actual)}</span><span className="text-muted-foreground text-sm">de {show(g, g.target)}{g.metric === 'cpl' && ' como máximo'}</span></div>
        {g.metric !== 'cpl' && (
          <div className="bg-muted relative h-2 rounded-full" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="bg-primary h-2 rounded-full" style={{ width: `${ratio * 100}%` }} />
            <div className="bg-foreground absolute -top-1 h-4 w-0.5" title="Lo esperado a la fecha" style={{ left: `${Math.min(100, (g.expected / g.target) * 100)}%` }} />
          </div>
        )}
        <dl className="text-muted-foreground grid grid-cols-2 gap-2 text-xs">
          {g.metric === 'cpl'
            ? <div><dt>CPL de los últimos días</dt><dd className="text-foreground text-sm font-medium">{money(g.projection)}</dd></div>
            : (
              <>
                <div><dt>Esperado a la fecha</dt><dd className="text-foreground text-sm font-medium">{show(g, g.expected)}</dd></div>
                <div><dt>Proyección al cierre</dt><dd className="text-foreground text-sm font-medium">{show(g, g.projection)}</dd></div>
                <div><dt>{g.metric === 'spend' ? 'Inversión necesaria por día' : 'Leads necesarios por día'}</dt><dd className="text-foreground text-sm font-medium">{g.requiredPerDay === null ? 'Periodo cerrado' : show(g, g.metric === 'leads' ? Math.ceil(g.requiredPerDay) : g.requiredPerDay)}</dd></div>
                {g.neededSpend !== null && <div><dt>Inversión para lo que falta</dt><dd className="text-foreground text-sm font-medium">{money(g.neededSpend)}</dd></div>}
              </>
            )}
        </dl>
        {g.metric !== 'cpl' && <EChartFrame option={chart(g) as never} height={200} />}
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-xs">{g.asOf ? `Datos hasta el ${shortDate(g.asOf)} · día ${g.elapsed} de ${g.totalDays}` : 'El periodo aún no tiene días cerrados.'}</p>
          <Button variant="ghost" size="icon-sm" aria-label={`Eliminar meta de ${METRIC[g.metric]} ${name}`} onClick={onDelete}><Trash2 /></Button>
        </div>
      </CardContent>
    </Card>
  )
}

export default function GoalsPanel() {
  const { data, setData, error, setError } = useApi<State>('/api/goals')
  const [network, setNetwork] = useState('meta')
  if (!data) return <p className="text-muted-foreground text-sm">{error ?? 'Cargando metas…'}</p>

  async function change(request: Promise<State>) {
    try {
      setData(await request)
      setError(null)
      window.dispatchEvent(new Event('bi:alerts'))
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (await change(api<State>('/api/goals', 'POST', Object.fromEntries(new FormData(form))))) form.reset()
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">Proyección lineal: lo acumulado más el promedio de los últimos 7 días cerrados por los días que faltan.</p>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <Card>
        <CardHeader><CardTitle>Nueva meta</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <label className="text-muted-foreground text-xs">Métrica<select name="metric" className={input}><option value="leads">Leads</option><option value="spend">Inversión (US$)</option><option value="cpl">CPL máximo (US$)</option></select></label>
            <label className="text-muted-foreground text-xs">Red<select name="network" className={input} value={network} onChange={(e) => setNetwork(e.target.value)}><option value="">Todas</option>{Object.entries(NETWORKS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="text-muted-foreground text-xs">Campaña<select name="campaign_name" className={input}><option value="">Todas</option>{data.campaigns.filter((c) => !network || c.network === network).map((c) => <option key={`${c.network}|${c.campaign_name}`} value={c.campaign_name}>{c.campaign_name}</option>)}</select></label>
            <label className="text-muted-foreground text-xs">Objetivo<input name="target" type="number" min="0.01" step="any" required className={input} /></label>
            <label className="text-muted-foreground text-xs">Desde<input name="since" type="date" required className={input} /></label>
            <label className="text-muted-foreground text-xs">Hasta<input name="until" type="date" required className={input} /></label>
            <Button type="submit" className="sm:col-span-3 lg:col-span-6 lg:justify-self-start">Crear meta</Button>
          </form>
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.goals.map((g) => <GoalCard key={g.id} g={g} onDelete={() => { if (window.confirm('¿Eliminar esta meta?')) change(api<State>(`/api/goals?id=${g.id}`, 'DELETE')) }} />)}
      </div>
      {!data.goals.length && <p className="text-muted-foreground text-sm">Todavía no hay metas.</p>}
    </div>
  )
}
