import { useMemo } from 'react'
import { buildLineOption, buildPieOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type Data = { kpis: any; interactions: { name: string; value: number }[]; timeseries: { date: string; reach: number; impressions: number; }[] } | null

export default function InstagramOverviewView({ data }: { data: Data }) {
  const option = useMemo(() => {
    if (!data?.timeseries.length) return null
    return buildLineOption(data.timeseries, 'date', ['reach'], 'Alcance diario (Instagram Insights)')
  }, [data])

  const interactionsOption = useMemo(() => (data?.interactions.length ? buildPieOption(data.interactions, 'name', ['value'], 'Composición de interacciones (total_value)') : null), [data])

  if (!data) return null

  const kpis = [
    { label: 'Alcance total (reach)', value: Math.round(data.kpis.totalReach).toLocaleString() },
    { label: 'Visualizaciones (views)', value: Math.round(data.kpis.totalViews).toLocaleString() },
    { label: 'Toques en enlaces del perfil', value: Math.round(data.kpis.profileLinksTaps).toLocaleString() },
    { label: 'Seguidores', value: Math.round(data.kpis.followerCount).toLocaleString() },
    { label: 'Tasa de engagement', value: `${(data.kpis.engagementRate * 100).toFixed(2)}%` },
  ]

  return (
    <section className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="pb-2">
              <CardDescription>{kpi.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{kpi.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardContent>
          {option ? <EChartFrame option={option} height={360} /> : <p className="text-muted-foreground">Sin datos.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardContent>{interactionsOption ? <EChartFrame option={interactionsOption} height={360} /> : <p className="text-muted-foreground">Sin datos.</p>}</CardContent>
      </Card>
      </div>
    </section>
  )
}
