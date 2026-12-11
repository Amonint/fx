import { useMemo } from 'react'
import { buildDualAxisLineOption, buildQuadrantScatterOption, buildRankingHeatmapOption, buildTargetBarOption } from '../lib/echarts-options.mjs'
import { Panel } from './DashboardView'
import RecordsTable from './RecordsTable'
import { Button } from '@/components/ui/button'

type Row = {
  adId: string; adName: string; adsetName: string; campaignName: string; spend: number; impressions: number; clicks: number; leads: number
  cpl: number; targetCpl: number; ctr: number; cpm: number; frequency: number; cpc: number; videoViews: number; postEngagement: number
  inlineLinkClicks: number; conversationsStarted: number; firstReplies: number; conversationsReplied: number; alert: boolean
  quality_ranking?: string
}

export default function CreativityView({
  rows,
  weekly,
  selectedAdId,
  onSelectAd,
  onGoToAdvanced,
}: {
  rows: Row[]
  weekly: { week: string; frequency: number; ctr: number }[]
  selectedAdId?: string
  onSelectAd?: (adId: string) => void
  onGoToAdvanced?: () => void
}) {
  const withLeads = useMemo(() => rows.filter((r) => r.leads > 0), [rows])

  const scatterOption = useMemo(() => (withLeads.length ? buildQuadrantScatterOption(withLeads, '') : null), [withLeads])

  const extremesOption = useMemo(() => {
    if (withLeads.length < 2) return null
    const sorted = [...withLeads].sort((a, b) => a.cpl - b.cpl)
    const pick = [...sorted.slice(0, 5), ...sorted.slice(-5)]
    const unique = [...new Map(pick.map((r) => [r.adId, r])).values()].map((r) => ({ ...r, adName: `${r.adName} · ${r.campaignName.replace(/^Leads_|^Retargeting_/, '')}`, cpl: Number(r.cpl.toFixed(2)) }))
    return buildTargetBarOption(unique, 'adName', 'cpl', 'targetCpl', '', (v: number) => `$${Number(v).toFixed(2)}`)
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

  const columns = [
    'adName', 'adsetName', 'campaignName', 'spend', 'impressions', 'clicks', 'leads', 'cpl', 'targetCpl', 'ctr', 'cpm',
    'frequency', 'cpc', 'videoViews', 'postEngagement', 'inlineLinkClicks', 'conversationsStarted', 'firstReplies', 'conversationsReplied',
  ]

  return (
    <div className="space-y-4">
      <div className="text-muted-foreground text-sm">
        {selectedAdId ? (
          <p className="m-0">
            Anuncio seleccionado: <span className="text-foreground font-mono">{rows.find((row) => row.adId === selectedAdId)?.adName ?? selectedAdId}</span>
            {onGoToAdvanced && <Button variant="link" size="sm" className="ml-2 h-auto p-0" onClick={onGoToAdvanced}>Ver targeting y atribución →</Button>}
          </p>
        ) : (
          <p className="m-0">Clic en una fila del ranking para ver su detalle en Avanzado.</p>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="¿Qué anuncios escalar y cuáles pausar?" question="Inversión contra CPL. Verde cumple el objetivo, amarillo hasta +30%, rojo lo supera. Líneas: objetivo y mediana de inversión." option={scatterOption} />
        <Panel title="¿Quiénes son los 5 mejores y 5 peores?" question="CPL por anuncio contra el objetivo de su campaña." option={extremesOption} />
        <Panel title="¿Hay desgaste de la creatividad?" question="Frecuencia al alza con CTR a la baja indica fatiga (serie semanal)." option={fatigueOption} />
        <Panel title="¿Cómo califica Meta a cada anuncio?" question="Calidad, interacción y conversión frente a competidores." option={rankingOption} height={Math.max(320, rows.length * 26 + 90)} />
      </div>
      <RecordsTable
        columns={columns}
        rows={rows}
        title="Ranking completo de anuncios"
        rowKey="adId"
        selectedKey={selectedAdId}
        onSelectRow={onSelectAd ? (row) => onSelectAd(String(row.adId)) : undefined}
      />
    </div>
  )
}
