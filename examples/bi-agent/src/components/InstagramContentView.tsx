import { useMemo, useState } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import RecordsTable from './RecordsTable'
import { shortDate } from '@/lib/format.mjs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Row = { mediaId: string; mediaType: string; mediaProductType: string; caption: string; timestamp: string; reach: number; views: number; likes: number; comments: number; shares: number; saved: number; totalInteractions: number }

const metrics = [
  { value: 'totalInteractions', label: 'Interacciones totales' },
  { value: 'reach', label: 'Alcance' },
  { value: 'likes', label: 'Me gusta' },
  { value: 'comments', label: 'Comentarios' },
  { value: 'views', label: 'Visualizaciones' },
] as const
const TYPES: Record<string, string> = { IMAGE: 'Imagen', VIDEO: 'Video', CAROUSEL_ALBUM: 'Carrusel' }

export default function InstagramContentView({ rows }: { rows: Row[] }) {
  const [metric, setMetric] = useState<string>('totalInteractions')

  const top10 = useMemo(
    () => [...rows].sort((a, b) => Number(b[metric as keyof Row] ?? 0) - Number(a[metric as keyof Row] ?? 0)).slice(0, 10),
    [rows, metric],
  )
  const label = metrics.find((m) => m.value === metric)!.label
  const option = useMemo(
    () => ({ ...buildOption({ chart: 'horizontal-bar', rows: [...top10].reverse().map((r) => ({ caption: `${shortDate(r.timestamp.slice(0, 10))} · ${r.caption}`, [label]: r[metric as keyof Row] })), xKey: 'caption', yKeys: [label], title: 'Top 10 publicaciones' }),
      // Los textos largos se recortan para que en móvil quede sitio a las barras.
      yAxis: { type: 'category', data: [...top10].reverse().map((r) => `${shortDate(r.timestamp.slice(0, 10))} · ${r.caption}`), axisLabel: { width: 130, overflow: 'truncate' } },
      xAxis: { type: 'value', splitNumber: 2, axisLabel: { hideOverlap: true } },
    }),
    [top10, metric, label],
  )

  const byMediaTypeOption = useMemo(() => {
    if (!rows.length) return null
    // Reels = media_type VIDEO + media_product_type REELS: se separan del video de feed.
    const type = (r: Row) => (r.mediaProductType === 'REELS' ? 'Reels' : TYPES[r.mediaType] ?? r.mediaType)
    const map = new Map<string, { engagement: number; reach: number }>()
    for (const row of rows) {
      const entry = map.get(type(row)) ?? { engagement: 0, reach: 0 }
      entry.engagement += row.totalInteractions
      entry.reach += row.reach
      map.set(type(row), entry)
    }
    const data = [...map].map(([tipo, e]) => ({ tipo, 'Engagement %': Number(((e.engagement / Math.max(e.reach, 1)) * 100).toFixed(1)) }))
    return buildOption({ chart: 'bar', rows: data, xKey: 'tipo', yKeys: ['Engagement %'], title: 'Engagement por tipo (calculado)' })
  }, [rows])

  const table = rows.map((r) => ({
    'Publicación': r.caption, Fecha: shortDate(r.timestamp.slice(0, 10)), Tipo: r.mediaProductType === 'REELS' ? 'Reels' : TYPES[r.mediaType] ?? r.mediaType,
    Alcance: r.reach, Visualizaciones: r.views, 'Me gusta': r.likes, Comentarios: r.comments, Compartidos: r.shares, Guardados: r.saved, Interacciones: r.totalInteractions,
  }))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
        <label htmlFor="ig-metric">Ordenar por</label>
        <Select value={metric} onValueChange={setMetric}>
          <SelectTrigger id="ig-metric" size="sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {metrics.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {top10.length > 0 && <EChartFrame option={option} height={360} />}
        {byMediaTypeOption && <EChartFrame option={byMediaTypeOption} height={360} />}
      </div>
      <RecordsTable columns={Object.keys(table[0] ?? {})} rows={table} title="Todas las publicaciones" />
    </div>
  )
}
