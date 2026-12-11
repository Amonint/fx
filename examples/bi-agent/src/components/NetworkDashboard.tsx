// Paneles propios de una red (video de X, geografía de LinkedIn) para el periodo común.
import { useMemo } from 'react'
import { buildFunnelOption, buildHorizontalBarOption } from '../lib/echarts-options.mjs'
import { Panel } from './ui/panel'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { money, number } from '@/lib/format.mjs'
import { useApi } from '@/lib/useApi'

type Row = Record<string, string | number>
type PanelDef = { title: string; question: string; chart: string; xKey?: string; yKeys?: string[]; rows: Row[]; columns?: string[]; derived?: string[] }
type Payload = { notes: string[]; tabs: { id: string; panels: PanelDef[] }[] }

// Nombre de campo (API o calculado) -> etiqueta en español para series y cabeceras.
const LABELS: Record<string, string> = {
  spend: 'Gasto', impressions: 'Impresiones', clicks: 'Clics', engagements: 'Interacciones', likes: 'Me gusta', retweets: 'Retweets', replies: 'Respuestas',
  engagementRate: 'Engagement %', name: 'Nombre', status: 'Estado', views: 'Reproducciones', stage: 'Etapa',
}
const label = (k: string) => LABELS[k] ?? k
const cell = (column: string, v: string | number) => (typeof v !== 'number' ? v : column === 'spend' ? money(v) : number(v, Number.isInteger(v) ? 0 : 2))

function option(p: PanelDef) {
  const x = label(p.xKey ?? 'name'), y = (p.yKeys ?? []).map(label)
  const rows = p.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [label(k), v])) as Row)
  if (p.chart === 'funnel') return buildFunnelOption(rows, x, y)
  // Siempre horizontales: en móvil los nombres largos no caben bajo barras verticales.
  return { ...buildHorizontalBarOption(rows, x, y), xAxis: { type: 'value', splitNumber: 2, axisLabel: { hideOverlap: true } } }
}

function NetworkPanel({ p }: { p: PanelDef }) {
  const chart = useMemo(() => (p.rows.length && p.chart !== 'table' ? option(p) : null), [p])
  if (p.chart !== 'table') return <Panel title={p.title} question={p.question} option={chart} />
  const columns = p.columns ?? Object.keys(p.rows[0] ?? {})
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{p.title}</CardTitle><CardDescription>{p.question}</CardDescription></CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow>{columns.map((c) => <TableHead key={c}>{label(c)}{p.derived?.includes(c) && <Badge variant="outline" className="ml-1">calculado</Badge>}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{p.rows.map((r, i) => <TableRow key={i}>{columns.map((c) => <TableCell key={c} className="tabular-nums">{cell(c, r[c])}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

export default function NetworkDashboard({ network, tabs, query }: { network: string; tabs: string[]; query: string }) {
  const { data, error } = useApi<Payload>(`/api/network-dashboard${query}&network=${network}`)
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  return (
    <section className="space-y-4">
      {data.tabs.filter((t) => tabs.includes(t.id)).flatMap((t) => t.panels).map((p) => <NetworkPanel key={p.title} p={p} />)}
      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </section>
  )
}
