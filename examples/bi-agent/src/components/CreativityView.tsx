import { useEffect, useMemo, useState } from 'react'
import { buildDualAxisLineOption, buildQuadrantScatterOption, buildRankingHeatmapOption, buildTargetBarOption } from '../lib/echarts-options.mjs'
import AdvancedView from './AdvancedView'
import NetworkDashboard from './NetworkDashboard'
import { Panel } from './ui/panel'
import RecordsTable from './RecordsTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, money } from '@/lib/format.mjs'
import { loadMetaDashboard } from '@/lib/metaAdsViewModel'
import type { Overview } from '@/lib/model.mjs'
import { useApi } from '@/lib/useApi'
import { networkNames } from '@/lib/useHashRoute'

type Row = {
  adId: string; adName: string; adsetName: string; campaignName: string; spend: number; impressions: number; clicks: number; leads: number
  cpl: number; targetCpl: number; ctr: number; cpm: number; frequency: number; cpc: number; videoViews: number; postEngagement: number
  inlineLinkClicks: number; conversationsStarted: number; firstReplies: number; conversationsReplied: number; alert: boolean
  quality_ranking?: string
}

const RANKING: [keyof Row, string][] = [
  ['adName', 'Anuncio'], ['adsetName', 'Conjunto'], ['campaignName', 'Campaña'], ['spend', 'Inversión (US$)'], ['impressions', 'Impresiones'], ['clicks', 'Clics'],
  ['leads', 'Leads'], ['cpl', 'CPL (US$)'], ['targetCpl', 'CPL objetivo'], ['ctr', 'CTR %'], ['cpm', 'CPM'], ['frequency', 'Frecuencia'], ['cpc', 'CPC'],
  ['videoViews', 'Vistas de video'], ['postEngagement', 'Interacciones'], ['inlineLinkClicks', 'Clics al enlace'], ['conversationsStarted', 'Conversaciones'],
  ['firstReplies', 'Primeras respuestas'], ['conversationsReplied', 'Conversaciones respondidas'],
]

function MetaCreatives({
  rows,
  weekly,
  selectedAdId,
  onSelectAd,
}: {
  rows: Row[]
  weekly: { week: string; frequency: number; ctr: number }[]
  selectedAdId?: string
  onSelectAd?: (adId?: string) => void
}) {
  const withLeads = useMemo(() => rows.filter((r) => r.leads > 0), [rows])

  const scatterOption = useMemo(() => (withLeads.length ? buildQuadrantScatterOption(withLeads, '') : null), [withLeads])

  const extremesOption = useMemo(() => {
    if (withLeads.length < 2) return null
    const sorted = [...withLeads].sort((a, b) => a.cpl - b.cpl)
    const pick = [...sorted.slice(0, 5), ...sorted.slice(-5)]
    const unique = [...new Map(pick.map((r) => [r.adId, r])).values()].map((r) => ({ ...r, adName: `${r.adName} · ${r.campaignName.replace(/^Leads_|^Retargeting_/, '')}`, cpl: Number(r.cpl.toFixed(2)) }))
    return buildTargetBarOption(unique, 'adName', 'cpl', 'targetCpl', '', (v: number) => money(v))
  }, [withLeads])

  const fatigueOption = useMemo(() => {
    if (weekly.length < 2) return null
    const data = weekly.map((w) => ({ week: w.week, Frecuencia: Number(w.frequency.toFixed(2)), 'CTR %': Number(w.ctr.toFixed(2)) }))
    return buildDualAxisLineOption(data, 'week', ['Frecuencia', 'CTR %'], '')
  }, [weekly])

  const rankingOption = useMemo(() => {
    const ranked = rows.filter((r) => r.quality_ranking)
    return ranked.length ? buildRankingHeatmapOption(ranked, '') : null
  }, [rows])

  const table = useMemo(() => rows.map((r) => ({ adId: r.adId, ...Object.fromEntries(RANKING.map(([key, title]) => [title, r[key]])) })), [rows])

  return (
    <div className="space-y-4">
      <div className="text-muted-foreground text-sm">
        {selectedAdId ? (
          <p className="m-0">
            Anuncio seleccionado: <span className="text-foreground font-mono">{rows.find((row) => row.adId === selectedAdId)?.adName ?? selectedAdId}</span>
            {onSelectAd && <Button variant="link" size="sm" className="ml-2 h-auto p-0" onClick={() => onSelectAd(undefined)}>Quitar selección</Button>}
          </p>
        ) : (
          <p className="m-0">Clic en una fila del ranking para ver abajo su segmentación, audiencia y serie diaria.</p>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="¿Qué anuncios cumplen el CPL objetivo?" question="Inversión contra CPL. Verde cumple el objetivo, amarillo hasta +30%, rojo lo supera. Líneas: objetivo y mediana de inversión." option={scatterOption} />
        <Panel title="¿Quiénes son los 5 mejores y 5 peores?" question="CPL por anuncio contra el objetivo de su campaña." option={extremesOption} />
        <Panel title="¿Hay desgaste de la creatividad?" question="Frecuencia al alza con CTR a la baja indica fatiga (serie semanal)." option={fatigueOption} />
        <Panel title="¿Cómo califica Meta a cada anuncio?" question="Calidad, interacción y conversión frente a competidores." option={rankingOption} height={Math.max(320, rows.length * 26 + 90)} />
      </div>
      <RecordsTable
        columns={RANKING.map(([, title]) => title)}
        rows={table}
        title="Ranking completo de anuncios"
        rowKey="adId"
        selectedKey={selectedAdId}
        onSelectRow={onSelectAd ? (row) => onSelectAd(String(row.adId)) : undefined}
      />
    </div>
  )
}

type Detail = Awaited<ReturnType<typeof loadMetaDashboard>>
const COLUMNS = ['Anuncio', 'Campaña', 'Conjunto', 'Red', 'Inversión', 'Impresiones', 'Clics', 'Leads de la red', 'CPL']

function MetaTab({ period }: { period: { since: string; until: string } }) {
  const [adId, setAdId] = useState<string>()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stale = false
    loadMetaDashboard(period, adId).then((d) => !stale && (setData(d), setError(null))).catch((e: Error) => !stale && setError(e.message))
    return () => { stale = true }
  }, [period.since, period.until, adId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  return (
    <>
      <MetaCreatives rows={data.creativeRanking} weekly={data.weekly} selectedAdId={adId} onSelectAd={setAdId} />
      {adId && <AdvancedView targeting={data.adTargeting} adAudience={data.adAudience} adGeo={data.adGeo} adPlatform={data.adPlatform} adTimeseries={data.adTimeseries} />}
    </>
  )
}

export default function CreativityTab({ query, red }: { query: string; red?: string }) {
  const { data, error } = useApi<Overview>(`/api/overview${query}${red ? `&red=${red}` : ''}`)
  const [all, setAll] = useState(false)
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  if (red === 'meta') return <MetaTab period={data.period} />

  // Con una red elegida, de las campañas compartidas solo sus anuncios de esa red.
  const ads = data.campaigns.flatMap((c) => c.adsets.filter((s) => !red || s.network === red).flatMap((s) => s.ads.map((ad) => ({ ...ad, campaign: c.name, adset: s.name, network: networkNames[s.network] }))))
    .sort((a, b) => b.spend - a.spend)
  return (
    <section className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Anuncios ({ads.length})</CardTitle><CardDescription>Ordenados por inversión. El CRM solo registra la campaña, así que aquí no hay matrículas.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          <Table>
            <TableHeader><TableRow>{COLUMNS.map((c) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {ads.slice(0, all ? ads.length : 25).map((ad, i) => (
                <TableRow key={i}>{[ad.name, ad.campaign, ad.adset, ad.network, money(ad.spend), count(ad.impressions), count(ad.clicks), count(ad.platformLeads), money(ad.cpl)].map((v, j) => <TableCell key={j} className="tabular-nums">{v}</TableCell>)}</TableRow>
              ))}
            </TableBody>
          </Table>
          {ads.length > 25 && <Button variant="outline" size="sm" onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver los ${ads.length}`}</Button>}
          {!ads.length && <p className="text-muted-foreground text-sm">Sin anuncios en este periodo.</p>}
        </CardContent>
      </Card>
      {red === 'x' && <NetworkDashboard network="x" tabs={['video']} query={query} />}
    </section>
  )
}
