import { useMemo } from 'react'
import { buildFunnelRateOption, buildPacingOption, buildSpendCplOption, buildTargetBarOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const money = (v: number) => `$${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const money2 = (v: number) => `$${Number(v || 0).toFixed(2)}`

type Period = { spend: number; leads: number; cpl: number; conversions: number } | null
type Data = {
  kpis: { totalSpend: number; totalLeads: number; cpl: number; targetCpl: number; ctr: number; conversions: number }
  timeseries: { date: string; campaignName: string; spend: number; leads: number }[]
  creativeRanking: { campaignName: string; spend: number; leads: number; targetCpl: number }[]
  commercial: { funnel: { stage: string; value: number }[]; campaigns: { spend: number; roas: number }[] }
  periodComparison: { previous: Period; current: Period }
} | null

function Delta({ cur, prev, invert = false }: { cur: number; prev?: number; invert?: boolean }) {
  if (!prev) return null
  const pct = ((cur - prev) / prev) * 100
  const good = invert ? pct <= 0 : pct >= 0
  return <span className={`ml-2 text-xs font-medium ${good ? 'text-emerald-600' : 'text-red-600'}`}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}% vs. 30 días previos</span>
}

export function Panel({ title, question, option, height = 320 }: { title: string; question: string; option: object | null; height?: number }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{question}</CardDescription>
      </CardHeader>
      <CardContent>{option ? <EChartFrame option={option as never} height={height} /> : <p className="text-muted-foreground text-sm">Sin datos para estos filtros.</p>}</CardContent>
    </Card>
  )
}

export default function DashboardView({ data }: { data: Data }) {
  const daily = useMemo(() => {
    if (!data?.timeseries.length) return []
    const by = new Map<string, { date: string; spend: number; leads: number }>()
    for (const r of data.timeseries) {
      const e = by.get(r.date) ?? { date: r.date, spend: 0, leads: 0 }
      e.spend += r.spend; e.leads += r.leads
      by.set(r.date, e)
    }
    return [...by.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [data])

  const spendCpl = useMemo(() => {
    if (!daily.length) return null
    // CPL de ventana móvil de 7 días: el CPL diario es demasiado ruidoso para decidir.
    const rows = daily.map((d, i) => {
      const w = daily.slice(Math.max(0, i - 6), i + 1)
      const sp = w.reduce((s, x) => s + x.spend, 0)
      const ld = w.reduce((s, x) => s + x.leads, 0)
      return { date: d.date, spend: Math.round(d.spend), cpl: ld ? Number((sp / ld).toFixed(2)) : 0 }
    })
    return buildSpendCplOption(rows, '')
  }, [daily])

  const pacing = useMemo(() => {
    if (!daily.length) return null
    let run = 0
    return buildPacingOption(daily.map((d) => ({ date: d.date, cumulative: Math.round((run += d.spend)) })), '')
  }, [daily])

  const byCampaign = useMemo(() => {
    if (!data?.creativeRanking.length) return null
    const map = new Map<string, { campaignName: string; spend: number; leads: number; targetCpl: number }>()
    for (const r of data.creativeRanking) {
      const e = map.get(r.campaignName) ?? { campaignName: r.campaignName, spend: 0, leads: 0, targetCpl: r.targetCpl }
      e.spend += r.spend
      e.leads += r.leads
      map.set(r.campaignName, e)
    }
    const rows = [...map.values()].map((e) => ({ ...e, cpl: e.leads ? Number((e.spend / e.leads).toFixed(2)) : 0 }))
    return buildTargetBarOption(rows, 'campaignName', 'cpl', 'targetCpl', '', money2)
  }, [data])

  const funnel = useMemo(() => (data?.commercial.funnel.length ? buildFunnelRateOption(data.commercial.funnel, '') : null), [data])

  if (!data) return null
  const { current: cur, previous: prev } = data.periodComparison
  const camps = data.commercial.campaigns
  const spendTotal = camps.reduce((s, c) => s + c.spend, 0)
  const roas = spendTotal ? camps.reduce((s, c) => s + c.roas * c.spend, 0) / spendTotal : 0

  const kpis = [
    { label: 'Inversión', value: money(data.kpis.totalSpend), delta: cur && <Delta cur={cur.spend} prev={prev?.spend} invert />, hint: '', bad: false },
    { label: 'Leads', value: Math.round(data.kpis.totalLeads).toLocaleString(), delta: cur && <Delta cur={cur.leads} prev={prev?.leads} />, hint: '', bad: false },
    { label: 'CPL', hint: `objetivo ${money2(data.kpis.targetCpl)}`, value: money2(data.kpis.cpl), delta: cur && <Delta cur={cur.cpl} prev={prev?.cpl} invert />, bad: data.kpis.targetCpl > 0 && data.kpis.cpl > data.kpis.targetCpl },
    { label: 'CTR', value: `${data.kpis.ctr.toFixed(2)}%`, delta: null, hint: '', bad: false },
    { label: 'ROAS', hint: 'equilibrio 1.0', value: roas.toFixed(2), delta: null, bad: roas < 1 },
    { label: 'Conversiones', value: Math.round(data.kpis.conversions).toLocaleString(), delta: cur && <Delta cur={cur.conversions} prev={prev?.conversions} />, hint: '', bad: false },
  ]

  return (
    <section className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardHeader className="pb-2">
              <CardDescription>{k.label}{k.hint ? ` (${k.hint})` : ''}</CardDescription>
              <CardTitle className={`text-2xl tabular-nums ${k.bad ? 'text-red-600' : ''}`}>{k.value}{k.delta}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Panel title="¿Gastamos de forma estable y a qué costo?" question="Inversión diaria (barras) y CPL de ventana móvil de 7 días (línea)." option={spendCpl} height={340} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="¿Vamos al ritmo esperado de inversión?" question="Acumulado real contra un gasto parejo todos los días." option={pacing} />
        <Panel title="¿Qué campañas cumplen el CPL objetivo?" question="Verde cumple, amarillo hasta +30%, rojo lo supera." option={byCampaign} />
      </div>
      <Panel title="¿Dónde se pierde la gente?" question="Cada etapa muestra el % que pasa desde la anterior." option={funnel} height={340} />
    </section>
  )
}
