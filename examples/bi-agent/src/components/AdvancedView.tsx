import { useMemo, useState } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Targeting = {
  ageMin: number
  ageMax: number
  genders: string[]
  countries: string[]
  interests: { id: string; name: string }[]
  optimizationGoal: string
  billingEvent: string
  attributionSpec: { event_type: string; window_days: number }[]
  raw: unknown
} | null
type PeriodSummary = { spend: number; leads: number; cpl: number; conversions: number } | null
type PeriodComparison = { midpoint: string | null; previous: PeriodSummary; current: PeriodSummary }

const attributionEventLabel: Record<string, string> = { CLICK_THROUGH: 'Clic', VIEW_THROUGH: 'Vista' }
const genderLabel: Record<string, string> = { male: 'Hombres', female: 'Mujeres', unknown: 'Desconocido' }

const adTimeseriesMetrics = [
  { value: 'spend', label: 'Inversión' },
  { value: 'leads', label: 'Leads' },
  { value: 'frequency', label: 'Frecuencia' },
  { value: 'cpc', label: 'CPC' },
  { value: 'videoViews', label: 'Vistas de video' },
  { value: 'postEngagement', label: 'Interacción con la publicación' },
  { value: 'inlineLinkClicks', label: 'Clics al enlace' },
] as const

const adPlatformDimensions = [
  { value: 'devicePlatform', label: 'Dispositivo' },
  { value: 'publisherPlatform', label: 'Plataforma de publicación' },
] as const

function delta(current: number, previous: number) {
  if (!previous) return null
  return ((current - previous) / previous) * 100
}

function DeltaBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return null
  const positive = value >= 0
  const good = invert ? !positive : positive
  return (
    <Badge variant={good ? 'secondary' : 'destructive'} className="font-normal">
      {positive ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
    </Badge>
  )
}

export default function AdvancedView({
  selectedAdId,
  targeting,
  adAudience,
  adGeo,
  adPlatform,
  adTimeseries,
  periodComparison,
}: {
  selectedAdId?: string
  targeting: Targeting
  adAudience: { age: string; gender: string; impressions: number }[]
  adGeo: { country: string; region: string; spend: number; leads: number; reach: number }[]
  adPlatform: { devicePlatform: string; publisherPlatform: string; spend: number; leads: number; impressions: number; clicks: number }[]
  adTimeseries: { date: string; spend: number; impressions: number; clicks: number; leads: number; conversions: number; frequency: number; cpc: number; videoViews: number; postEngagement: number; inlineLinkClicks: number }[]
  periodComparison: PeriodComparison
}) {
  const [showRawJson, setShowRawJson] = useState(false)
  const [timeseriesMetric, setTimeseriesMetric] = useState<string>('spend')
  const [platformDimension, setPlatformDimension] = useState<string>('devicePlatform')
  const { previous, current } = periodComparison

  const timeseriesMetricLabel = adTimeseriesMetrics.find((m) => m.value === timeseriesMetric)?.label ?? timeseriesMetric
  const adTimeseriesOption = useMemo(() => {
    if (!adTimeseries.length) return null
    return buildOption({ chart: 'line', rows: adTimeseries, xKey: 'date', yKeys: [timeseriesMetric], title: `Evolución diaria del anuncio — ${timeseriesMetricLabel}` })
  }, [adTimeseries, timeseriesMetric, timeseriesMetricLabel])

  const platformDimensionLabel = adPlatformDimensions.find((d) => d.value === platformDimension)?.label ?? platformDimension
  const platformOption = useMemo(() => {
    if (!adPlatform.length) return null
    const key = platformDimension as 'devicePlatform' | 'publisherPlatform'
    const map = new Map<string, number>()
    for (const row of adPlatform) if (row[key]) map.set(row[key], (map.get(row[key]) || 0) + row.spend)
    const rows = [...map.entries()].map(([name, spend]) => ({ name, spend })).sort((a, b) => b.spend - a.spend).reverse()
    return buildOption({ chart: 'horizontal-bar', rows, xKey: 'name', yKeys: ['spend'], title: `Inversión del anuncio por ${platformDimensionLabel.toLowerCase()}` })
  }, [adPlatform, platformDimension, platformDimensionLabel])

  const ages = useMemo(() => [...new Set(adAudience.map((row) => row.age))].sort(), [adAudience])
  const genders = useMemo(() => [...new Set(adAudience.map((row) => genderLabel[row.gender] ?? row.gender))], [adAudience])
  const audiencePivoted = useMemo(
    () => ages.map((age) => {
      const entry: Record<string, unknown> = { age }
      for (const row of adAudience.filter((r) => r.age === age)) entry[genderLabel[row.gender] ?? row.gender] = row.impressions
      return entry
    }),
    [adAudience, ages],
  )
  const audienceOption = useMemo(
    () => buildOption({ chart: 'stacked-bar', rows: audiencePivoted, xKey: 'age', yKeys: genders, title: 'Impresiones del anuncio por edad y género' }),
    [audiencePivoted, genders],
  )
  const geoOption = useMemo(() => {
    if (!adGeo.length) return null
    const rows = [...adGeo].map((row) => ({ ...row, label: `${row.region} (${row.country})` })).sort((a, b) => b.spend - a.spend).slice(0, 5).reverse()
    return buildOption({ chart: 'horizontal-bar', rows, xKey: 'label', yKeys: ['spend'], title: 'Inversión del anuncio por región' })
  }, [adGeo])

  const cumulativeAdSpendOption = useMemo(() => {
    if (!adTimeseries.length) return null
    let running = 0
    const rows = [...adTimeseries].sort((a, b) => a.date.localeCompare(b.date)).map((row) => {
      running += row.spend
      return { date: row.date, cumulativeSpend: running }
    })
    return buildOption({ chart: 'area', rows, xKey: 'date', yKeys: ['cumulativeSpend'], title: 'Inversión acumulada del anuncio' })
  }, [adTimeseries])

  const reachByCityPieOption = useMemo(() => {
    if (!adGeo.length) return null
    const map = new Map<string, number>()
    for (const row of adGeo) map.set(row.region, (map.get(row.region) || 0) + row.reach)
    const rows = [...map.entries()].map(([region, reach]) => ({ region, reach }))
    return buildOption({ chart: 'pie', rows, xKey: 'region', yKeys: ['reach'], title: 'Participación de alcance por región' })
  }, [adGeo])

  return (
    <div className="space-y-6">
      {!selectedAdId && (
        <p className="text-muted-foreground">Selecciona un anuncio en la tab Creatividades para ver su targeting, audiencia y geografía aquí.</p>
      )}

      {selectedAdId && targeting && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Targeting configurado (AdSet.targeting)</CardTitle>
            <CardDescription>Campo real de la Marketing API (configuración de audiencia del anunciante), distinto de Ads Insights.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-4 text-sm">
              <p className="m-0"><span className="text-muted-foreground">Edad:</span> {targeting.ageMin}-{targeting.ageMax}</p>
              <div className="flex items-center gap-1"><span className="text-muted-foreground text-sm">Géneros:</span> {targeting.genders.map((g) => <Badge key={g} variant="outline">{genderLabel[g] ?? g}</Badge>)}</div>
              <div className="flex items-center gap-1"><span className="text-muted-foreground text-sm">Países:</span> {targeting.countries.map((c) => <Badge key={c} variant="outline">{c}</Badge>)}</div>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-muted-foreground text-sm">Intereses:</span>
              {targeting.interests.map((i) => <Badge key={i.id} variant="outline">{i.name}</Badge>)}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <p className="m-0"><span className="text-muted-foreground">Objetivo de optimización:</span> {targeting.optimizationGoal}</p>
              <p className="m-0"><span className="text-muted-foreground">Evento de facturación:</span> {targeting.billingEvent}</p>
              <div className="flex items-center gap-1">
                <span className="text-muted-foreground text-sm">Ventana de atribución (AdSet.attribution_spec, real):</span>
                {targeting.attributionSpec.map((spec, i) => (
                  <Badge key={i} variant="secondary">{attributionEventLabel[spec.event_type] ?? spec.event_type} {spec.window_days}d</Badge>
                ))}
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setShowRawJson((v) => !v)}>{showRawJson ? 'Ocultar JSON' : 'Ver JSON crudo'}</Button>
            {showRawJson && <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(targeting.raw, null, 2)}</pre>}
          </CardContent>
        </Card>
      )}

      {selectedAdId && adTimeseriesOption && (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Serie diaria del anuncio</CardTitle>
            <Select value={timeseriesMetric} onValueChange={setTimeseriesMetric}>
              <SelectTrigger size="sm" className="w-[220px]"><SelectValue /></SelectTrigger>
              <SelectContent>{adTimeseriesMetrics.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
          </CardHeader>
          <CardContent><EChartFrame option={adTimeseriesOption} height={320} /></CardContent>
        </Card>
      )}

      {selectedAdId && adAudience.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent><EChartFrame option={audienceOption} height={320} /></CardContent></Card>
          <Card><CardContent>{geoOption ? <EChartFrame option={geoOption} height={320} /> : <p className="text-muted-foreground">Sin datos geográficos.</p>}</CardContent></Card>
        </div>
      )}

      {selectedAdId && (cumulativeAdSpendOption || reachByCityPieOption) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent>{cumulativeAdSpendOption && <EChartFrame option={cumulativeAdSpendOption} height={320} />}</CardContent></Card>
          <Card><CardContent>{reachByCityPieOption && <EChartFrame option={reachByCityPieOption} height={320} />}</CardContent></Card>
        </div>
      )}

      {selectedAdId && adPlatform.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Dispositivo y plataforma de publicación del anuncio</CardTitle>
            <Select value={platformDimension} onValueChange={setPlatformDimension}>
              <SelectTrigger size="sm" className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>{adPlatformDimensions.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
            </Select>
          </CardHeader>
          <CardContent>{platformOption && <EChartFrame option={platformOption} height={320} />}</CardContent>
        </Card>
      )}

      {current && previous ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Comparación de periodo (últimos 30 días vs. 30 días previos)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Inversión</p>
              <p className="text-xl font-semibold tabular-nums">${current.spend.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
              <DeltaBadge value={delta(current.spend, previous.spend)} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Leads</p>
              <p className="text-xl font-semibold tabular-nums">{current.leads.toLocaleString()}</p>
              <DeltaBadge value={delta(current.leads, previous.leads)} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">CPL</p>
              <p className="text-xl font-semibold tabular-nums">${current.cpl.toFixed(2)}</p>
              <DeltaBadge value={delta(current.cpl, previous.cpl)} invert />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Conversiones</p>
              <p className="text-xl font-semibold tabular-nums">{current.conversions.toLocaleString()}</p>
              <DeltaBadge value={delta(current.conversions, previous.conversions)} />
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">Periodo anterior sin datos — no se calculan deltas para evitar comparaciones falsas.</p>
      )}
    </div>
  )
}
