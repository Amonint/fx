import { useMemo, useState } from 'react'
import { buildGroupedBarOption, buildHeatmapOption, buildOption, buildReferenceBarOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Panel } from './DashboardView'
import RecordsTable from './RecordsTable'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Campaign = { campaignName: string; leads: number; spend: number; cpl: number; conversions: number; roas: number; conversionRate: number; score: number; action: 'escalar' | 'optimizar' | 'pausar'; confidence: 'alta' | 'media' | 'baja'; conversationsStarted: number; firstReplies: number; conversationsReplied: number }
type Data = {
  kpis: { totalLeads: number; totalSpend: number; cpl: number; conversionRate: number; conversationsStarted: number; firstReplies: number; conversationsReplied: number }
  campaigns: Campaign[]
} | null
type OptimizationRow = { optimizationGoal: string; billingEvent: string; spend: number; leads: number; conversions: number; cpl: number; conversionRate: number }
type AdRow = { campaignName: string; adsetName: string; spend: number; leads: number }

const optimizationMetrics = [
  { value: 'cpl', label: 'CPL' },
  { value: 'conversionRate', label: 'Tasa de conversión' },
  { value: 'spend', label: 'Inversión' },
  { value: 'leads', label: 'Leads' },
] as const

const money = (v: number) => `$${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const actionVariant: Record<Campaign['action'], 'secondary' | 'outline' | 'destructive'> = { escalar: 'secondary', optimizar: 'outline', pausar: 'destructive' }

export default function CommercialView({ data, optimizationPerformance, adRows }: { data: Data; optimizationPerformance: OptimizationRow[]; adRows: AdRow[] }) {
  const [optimizationMetric, setOptimizationMetric] = useState<string>('cpl')

  const scoreOption = useMemo(() => {
    if (!data?.campaigns.length) return null
    const rows = [...data.campaigns].sort((a, b) => a.score - b.score).map((c) => ({ ...c, name: `${c.campaignName} · ${c.action}` }))
    return buildOption({ chart: 'horizontal-bar', rows, xKey: 'name', yKeys: ['score'], title: '' })
  }, [data])

  const stagesOption = useMemo(() => {
    if (!data?.campaigns.length) return null
    return buildGroupedBarOption(data.campaigns, 'campaignName', [
      { key: 'leads', name: 'Leads' }, { key: 'conversationsStarted', name: 'Conversaciones iniciadas' }, { key: 'conversions', name: 'Compras' },
    ], '')
  }, [data])

  const roasOption = useMemo(() => {
    if (!data?.campaigns.length) return null
    return buildReferenceBarOption(data.campaigns, 'campaignName', 'roas', 1, '')
  }, [data])

  const heatmapOption = useMemo(() => {
    if (!adRows.length) return null
    const map = new Map<string, { campaignName: string; adsetName: string; spend: number; leads: number }>()
    for (const r of adRows) {
      const key = `${r.campaignName}|${r.adsetName}`
      const e = map.get(key) ?? { campaignName: r.campaignName, adsetName: r.adsetName, spend: 0, leads: 0 }
      e.spend += r.spend
      e.leads += r.leads
      map.set(key, e)
    }
    const rows = [...map.values()].map((e) => ({ campaignName: e.campaignName, adsetName: e.adsetName, cpl: Number((e.spend / Math.max(e.leads, 1)).toFixed(2)) }))
    return buildHeatmapOption(rows, 'campaignName', ['cpl'], '')
  }, [adRows])

  const optimizationLabel = optimizationMetrics.find((m) => m.value === optimizationMetric)?.label ?? optimizationMetric
  const optimizationOption = useMemo(() => {
    if (!optimizationPerformance.length) return null
    const rows = [...optimizationPerformance].sort((a, b) => (b as unknown as Record<string, number>)[optimizationMetric] - (a as unknown as Record<string, number>)[optimizationMetric]).reverse()
    return buildOption({ chart: 'horizontal-bar', rows, xKey: 'optimizationGoal', yKeys: [optimizationMetric], title: '' })
  }, [optimizationPerformance, optimizationMetric])

  if (!data) return null

  const toScale = [...data.campaigns].filter((c) => c.action === 'escalar').sort((a, b) => b.score - a.score).slice(0, 5)
  const toPause = [...data.campaigns].filter((c) => c.action !== 'escalar').sort((a, b) => a.score - b.score).slice(0, 5)

  const kpis = [
    { label: 'Leads totales', value: Math.round(data.kpis.totalLeads).toLocaleString() },
    { label: 'Gasto total', value: money(data.kpis.totalSpend) },
    { label: 'Costo por lead', value: money(data.kpis.cpl) },
    { label: 'Tasa leads → conversión', value: `${(data.kpis.conversionRate * 100).toFixed(1)}%` },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardHeader className="pb-2">
              <CardDescription>{k.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{k.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">¿Qué campañas escalar?</CardTitle><CardDescription>Score comercial ≥ 70.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {toScale.length === 0 && <p className="text-muted-foreground text-sm">Ninguna campaña alcanza el umbral de escalar todavía.</p>}
            {toScale.map((c) => (
              <div key={c.campaignName} className="flex items-center justify-between text-sm">
                <span>{c.campaignName}</span>
                <Badge variant="secondary">score {c.score}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">¿Cuáles optimizar o pausar?</CardTitle><CardDescription>Score comercial menor a 70.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {toPause.map((c) => (
              <div key={c.campaignName} className="flex items-center justify-between text-sm">
                <span>{c.campaignName}</span>
                <Badge variant={actionVariant[c.action]}>{c.action} · score {c.score}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="¿Qué campaña merece más presupuesto?" question="Score comercial (40% costo, 35% conversión, 25% volumen) y acción sugerida." option={scoreOption} />
        <Panel title="¿Los leads se vuelven conversaciones y compras?" question="Leads, conversaciones iniciadas y compras por campaña." option={stagesOption} />
        <Panel title="¿Cuáles campañas recuperan lo invertido?" question="ROAS por campaña. Verde supera el equilibrio de 1.0." option={roasOption} />
        <Panel title="¿Qué conjuntos de anuncios son caros?" question="CPL por campaña y conjunto: más oscuro, más caro." option={heatmapOption} />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
          <div>
            <CardTitle className="text-base">¿Qué objetivo de optimización rinde mejor?</CardTitle>
            <CardDescription>{optimizationLabel} por objetivo de optimización del conjunto.</CardDescription>
          </div>
          <Select value={optimizationMetric} onValueChange={setOptimizationMetric}>
            <SelectTrigger size="sm" className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>{optimizationMetrics.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
          </Select>
        </CardHeader>
        <CardContent>{optimizationOption ? <EChartFrame option={optimizationOption as never} height={300} /> : <p className="text-muted-foreground text-sm">Sin datos.</p>}</CardContent>
      </Card>

      <RecordsTable
        title="Detalle comercial por campaña"
        columns={['campaignName', 'leads', 'spend', 'cpl', 'roas', 'conversionRate', 'conversationsStarted', 'firstReplies', 'conversationsReplied', 'score', 'confidence', 'action']}
        rows={data.campaigns.map((c) => ({ ...c, conversionRate: Number((c.conversionRate * 100).toFixed(1)), roas: Number(c.roas.toFixed(2)) }))}
      />
    </div>
  )
}
