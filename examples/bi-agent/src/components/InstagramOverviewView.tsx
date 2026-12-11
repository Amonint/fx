import { useMemo, type ComponentProps } from 'react'
import { buildLineOption, buildPieOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import InstagramAudienceView from './InstagramAudienceView'
import InstagramContentView from './InstagramContentView'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { count, percent } from '@/lib/format.mjs'
import { useApi } from '@/lib/useApi'

type Data = {
  kpis: { totalReach: number; totalViews: number; profileLinksTaps: number; followerCount: number; engagementRate: number }
  interactions: { name: string; value: number }[]; timeseries: { date: string; reach: number }[]
  mediaRanking: ComponentProps<typeof InstagramContentView>['rows']; audienceDemographics: ComponentProps<typeof InstagramAudienceView>['rows']
}

// Pestaña Orgánico: sin gasto ni CPL, porque nada de esto es pauta.
export default function InstagramOverviewView({ query }: { query: string }) {
  const { data, error } = useApi<Data>(`/api/instagram-dashboard${query}`)
  const option = useMemo(() => {
    if (!data?.timeseries.length) return null
    return buildLineOption(data.timeseries.map((d) => ({ date: d.date, Alcance: d.reach })), 'date', ['Alcance'], 'Alcance diario')
  }, [data])

  const interactionsOption = useMemo(() => (data?.interactions.length ? buildPieOption(data.interactions, 'name', ['value'], 'Composición de interacciones') : null), [data])

  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>

  const kpis = [
    { label: 'Alcance', value: count(data.kpis.totalReach) },
    { label: 'Visualizaciones', value: count(data.kpis.totalViews) },
    { label: 'Toques en enlaces del perfil', value: count(data.kpis.profileLinksTaps) },
    { label: 'Seguidores (hoy)', value: count(data.kpis.followerCount) },
    { label: 'Tasa de engagement', value: percent(data.kpis.engagementRate, 1) },
  ]

  return (
    <section className="space-y-6">
      <p className="text-muted-foreground text-sm">Instagram orgánico. Seguidores y audiencia son la foto actual; lo demás respeta el periodo.</p>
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
      <InstagramContentView rows={data.mediaRanking} />
      <InstagramAudienceView rows={data.audienceDemographics} />
    </section>
  )
}
