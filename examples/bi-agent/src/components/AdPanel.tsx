// Panel lateral del anuncio: cifras de la red y del CRM, serie diaria, fatiga y desglose.
import { useMemo, useState } from 'react'
import EChartFrame from './charts/EChartFrame'
import Drawer from './ui/drawer'
import { inputClass } from './session'
import { buildHorizontalBarOption, buildLineOption } from '@/lib/echarts-options.mjs'
import { count, dateRange, money, number } from '@/lib/format.mjs'
import { paramsOf, type AdDetail, type Breakdown, type Dimension } from '@/lib/desglose'
import { useJson } from '@/lib/useApi'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import type { AdNetwork } from '@/lib/model.mjs'

const SERIES: [keyof AdDetail['series'][number], string][] = [['spend', 'Inversión (US$)'], ['clicks', 'Clics'], ['platformLeads', 'Leads de la red'], ['crmLeads', 'Leads CRM'], ['impressions', 'Impresiones']]
const RANK: Record<string, string> = { ABOVE_AVERAGE: 'Por encima del promedio', AVERAGE: 'Promedio', BELOW_AVERAGE_35: 'Debajo del promedio (35 % inferior)', BELOW_AVERAGE_20: 'Debajo del promedio (20 % inferior)', BELOW_AVERAGE_10: 'Debajo del promedio (10 % inferior)' }

export default function AdPanel({ adRef, q, onClose }: { adRef: string; q: Record<string, string | undefined>; onClose: () => void }) {
  const [network, adId] = adRef.split(':') as [AdNetwork, string]
  const period = paramsOf(q, ['periodo', 'since', 'until'])
  const where = `red=${network}&anuncio=${encodeURIComponent(adId)}&${period}`
  const detail = useJson<AdDetail>(`/api/anuncio?${where}`)
  const row = useJson<Breakdown>(`/api/desglose?vista=anuncio&${where}&${paramsOf(q, ['base'])}`)
  const [metric, setMetric] = useState<(typeof SERIES)[number][0]>('spend')
  const [dim, setDim] = useState(network === 'meta' ? 'edad' : 'centro')
  const dimension = useJson<Dimension>(`/api/desglose-dimension?dim=${dim}&${where}`)
  const r = row.data?.rows.find((x) => x.adId === adId)
  const d = detail.data

  const seriesOption = useMemo(() => (d?.series.length ? buildLineOption(d.series.map((s) => ({ date: s.date.slice(5), [SERIES.find(([k]) => k === metric)![1]]: s[metric] ?? 0 })), 'date', [SERIES.find(([k]) => k === metric)![1]]) : null), [d, metric])
  // Fatiga: la frecuencia al alza con el CTR a la baja, en dos paneles con el mismo eje de tiempo (sin doble eje).
  const fatigue = useMemo(() => {
    if (!d || !d.series.some((s) => s.frequency != null)) return null
    const mk = (key: 'frequency' | 'ctr', name: string) => buildLineOption(d.series.map((s) => ({ date: s.date.slice(5), [name]: Number((s[key] ?? 0).toFixed(2)) })), 'date', [name])
    return [mk('frequency', 'Frecuencia'), mk('ctr', 'CTR %')]
  }, [d])
  const dimOption = useMemo(() => {
    const rows = dimension.data?.rows.slice(0, 10)
    if (!rows?.length) return null
    const key = dimension.data!.source === 'Meta' ? 'Impresiones' : 'Leads CRM'
    return buildHorizontalBarOption([...rows].reverse().map((x) => ({ etiqueta: x.label, [key]: dimension.data!.source === 'Meta' ? x.impressions ?? 0 : x.leads ?? 0 })), 'etiqueta', [key])
  }, [dimension.data])

  const question = `¿Por qué el anuncio «${d?.name ?? adId}» (${networkNames[network]}) tiene este costo por lead y estos calificados entre ${d?.period.since ?? ''} y ${d?.period.until ?? ''}?`
  return (
    <Drawer title={d?.name ?? 'Anuncio'} subtitle={`${networkNames[network]}${d ? ` · ${dateRange(d.period)}` : ''}`} onClose={onClose}>
      {(detail.error || row.error) && <p role="alert" className="text-destructive text-sm">{detail.error ?? row.error}</p>}
      {!d && !detail.error && <p className="text-muted-foreground text-sm">Cargando…</p>}
      {r && <dl className="grid grid-cols-3 gap-3 text-sm">
        {[['Inversión', money(r.pauta.spend)], ['CTR', r.pauta.ctr == null ? '—' : `${number(r.pauta.ctr, 2)} %`], ['CPM', money(r.pauta.cpm)], ['CPL de la red', money(r.pauta.cpl)], ['Frecuencia', number(r.pauta.frequency, 2)], ['Alcance', count(r.pauta.reach)],
          ['Leads CRM', count(r.crm.leads)], ['Calificados', count(r.crm.qualified)], ['$/calificado', money(r.crm.costPerQualified)], ['Solicitudes', count(r.crm.applied)], ['Matriculados', count(r.crm.enrolled)], ['$/matriculado', money(r.crm.costPerEnrolled)]]
          .map(([k, v]) => <div key={k}><dt className="text-muted-foreground text-xs">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
      </dl>}
      {r?.crm.provisional && <p className="text-muted-foreground text-xs">Parte de estas personas tiene menos de 45 días: matrículas y su costo son provisionales.</p>}
      {d?.creative && <div className="border-border rounded-lg border p-3 text-sm"><p className="font-medium">{d.creative.title}</p><p className="text-muted-foreground">{d.creative.body}</p><p className="text-muted-foreground mt-1 text-xs">Llamado a la acción: {d.creative.cta}</p></div>}
      {d?.quality && <div className="text-sm"><h3 className="mb-1 font-medium">Calidad según Meta</h3><ul className="text-muted-foreground space-y-0.5 text-xs">
        {[['Calidad', d.quality.quality_ranking], ['Interacción', d.quality.engagement_rate_ranking], ['Conversión', d.quality.conversion_rate_ranking]].map(([k, v]) => <li key={k}>{k}: <span className="text-foreground">{RANK[v] ?? v}</span></li>)}</ul></div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm font-medium" onClick={() => setQuery({ red: network, anuncio: adId, vista: 'lead', ad: undefined, lead: undefined, pagina: undefined })}>Ver {r ? count(r.crm.leads) : ''} leads</button>
        <a className="border-border hover:bg-subtle rounded-md border px-3 py-1.5 text-sm font-medium" href={`#/asistente?pregunta=${encodeURIComponent(question)}`}>Preguntar</a>
      </div>
      {fatigue && <div><h3 className="text-sm font-medium">Fatiga: frecuencia frente a CTR diario</h3><p className="text-muted-foreground text-xs">Frecuencia al alza con el CTR a la baja indica desgaste. Umbrales de referencia de la práctica, no oficiales.</p>
        <EChartFrame option={fatigue[0] as never} height={130} /><EChartFrame option={fatigue[1] as never} height={130} /></div>}
      {d && <div>
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Serie diaria</h3>
          <select aria-label="Métrica de la serie" className={`${inputClass} h-8 w-auto`} value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}>{SERIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {seriesOption ? <EChartFrame option={seriesOption as never} height={200} /> : <p className="text-muted-foreground text-sm">Sin datos en el periodo.</p>}
      </div>}
      <div>
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Desglose</h3>
          <select aria-label="Desglose" className={`${inputClass} h-8 w-auto`} value={dim} onChange={(e) => setDim(e.target.value)}>
            {network === 'meta' && <><option value="edad">Edad y sexo</option><option value="plataforma">Plataforma y dispositivo</option></>}<option value="centro">Centro del CRM</option><option value="programa">Programa</option></select></div>
        {dimension.error ? <p className="text-muted-foreground text-sm">{dimension.error}</p> : dimOption ? <EChartFrame option={dimOption as never} height={Math.max(180, (dimension.data?.rows.slice(0, 10).length ?? 1) * 28 + 40)} /> : <p className="text-muted-foreground text-sm">Sin datos.</p>}
        {dimension.data && <p className="text-muted-foreground text-xs">Fuente: {dimension.data.source}.</p>}
      </div>
    </Drawer>
  )
}
