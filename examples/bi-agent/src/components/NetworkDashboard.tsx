import { useEffect, useMemo, useState } from 'react'
import { buildAreaOption, buildBarOption, buildDualAxisLineOption, buildFunnelOption, buildHorizontalBarOption } from '../lib/echarts-options.mjs'
import { Panel } from './DashboardView'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Row = Record<string, string | number>
type PanelDef = { title: string; question: string; chart: string; xKey?: string; yKeys?: string[]; rows: Row[]; columns?: string[]; derived?: string[] }
type Kpi = { label: string; value: number; fmt: 'int' | 'money' | 'money2' | 'pct'; derived?: boolean }
type Payload = { network: string; account: string; currency: string; period: { from: string; to: string }; notes: string[]; kpis: Kpi[]; tabs: { id: string; label: string; panels: PanelDef[] }[] }

// Nombre de campo (API o calculado) -> etiqueta en español para series y cabeceras.
const LABELS: Record<string, string> = {
  spend: 'Gasto', impressions: 'Impresiones', clicks: 'Clics', reach: 'Alcance', conversion: 'Conversiones', conversions: 'Conversiones', engagements: 'Interacciones',
  leads: 'Leads', likes: 'Likes', retweets: 'Retweets', replies: 'Respuestas', follows: 'Seguidores ganados', views: 'Reproducciones', ctr: 'CTR %', cpc: 'CPC', cpm: 'CPM',
  engagementRate: 'Engagement %', name: 'Nombre', status: 'Estado', objective: 'Objetivo', group: 'Campaign group', adgroup: 'Adgroup', campaign: 'Campaña', date: 'Fecha', stage: 'Etapa',
}
const label = (k: string) => LABELS[k] ?? k
const relabel = (rows: Row[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [label(k), v])) as Row)

const fmt = (v: number, f: Kpi['fmt'], currency: string) => {
  if (f === 'pct') return `${v.toFixed(2)}%`
  if (f === 'money') return `${Math.round(v).toLocaleString()} ${currency}`
  if (f === 'money2') return `${v.toFixed(2)} ${currency}`
  return Math.round(v).toLocaleString()
}

function option(p: PanelDef) {
  const x = label(p.xKey ?? 'name')
  const y = (p.yKeys ?? []).map(label)
  p = { ...p, rows: relabel(p.rows) }
  switch (p.chart) {
    case 'area': return buildAreaOption(p.rows, x, y)
    case 'dual': return buildDualAxisLineOption(p.rows, x, y)
    case 'hbar': return buildHorizontalBarOption(p.rows, x, y)
    case 'funnel': return buildFunnelOption(p.rows, x, y)
    default: return buildBarOption(p.rows, x, y)
  }
}

function DataTable({ p }: { p: PanelDef }) {
  const cols = p.columns ?? Object.keys(p.rows[0] ?? {})
  return (
    <Card>
      <CardHeader className="pb-0"><CardTitle className="text-base">{p.title}</CardTitle><CardDescription>{p.question}</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow>{cols.map((c) => <TableHead key={c}>{label(c)}{p.derived?.includes(c) && <Badge variant="outline" className="ml-1">calculado</Badge>}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{p.rows.map((r, i) => <TableRow key={i}>{cols.map((c) => <TableCell key={c} className={typeof r[c] === 'number' ? 'tabular-nums' : ''}>{typeof r[c] === 'number' ? r[c].toLocaleString() : r[c]}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function PanelView({ p }: { p: PanelDef }) {
  const opt = useMemo(() => (p.rows.length && p.chart !== 'table' ? option(p) : null), [p])
  if (p.chart === 'table') return <DataTable p={p} />
  return <Panel title={p.title} question={p.question} option={opt} />
}

export default function NetworkDashboard({ network }: { network: string }) {
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch(`/api/network-dashboard?network=${network}`).then((r) => r.json()).then((d) => (d.error ? setError(d.error) : setData(d))).catch((e) => setError(e.message))
  }, [network])
  if (error) return <p className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return null
  return (
    <section className="space-y-6">
      <p className="text-muted-foreground text-sm">{data.account} · {data.period.from} a {data.period.to} · moneda {data.currency}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {data.kpis.map((k) => (
          <Card key={k.label}>
            <CardHeader className="pb-2">
              <CardDescription>{k.label}{k.derived && <Badge variant="outline" className="ml-1">calculado</Badge>}</CardDescription>
              <CardTitle className="text-xl tabular-nums">{fmt(k.value, k.fmt, data.currency)}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Tabs defaultValue={data.tabs[0].id}>
        <TabsList className="flex-wrap">{data.tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}</TabsList>
        {data.tabs.map((t) => (
          <TabsContent key={t.id} value={t.id} className="space-y-6 pt-4">
            {t.panels.map((p) => <PanelView key={p.title} p={p} />)}
          </TabsContent>
        ))}
      </Tabs>
      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </section>
  )
}
