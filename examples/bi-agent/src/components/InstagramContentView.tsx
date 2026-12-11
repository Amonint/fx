import { useMemo, useState } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import RecordsTable from './RecordsTable'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Row = { mediaId: string; mediaType: string; mediaProductType: string; caption: string; timestamp: string; reach: number; views: number; likes: number; comments: number; shares: number; saved: number; totalInteractions: number }

const metrics = [
  { value: 'totalInteractions', label: 'Interacciones totales' },
  { value: 'reach', label: 'Alcance' },
  { value: 'likes', label: 'Me gusta' },
  { value: 'comments', label: 'Comentarios' },
  { value: 'views', label: 'Visualizaciones' },
] as const

export default function InstagramContentView({ rows }: { rows: Row[] }) {
  const [metric, setMetric] = useState<string>('totalInteractions')

  const top10 = useMemo(
    () => [...rows].sort((a, b) => Number(b[metric as keyof Row] ?? 0) - Number(a[metric as keyof Row] ?? 0)).slice(0, 10),
    [rows, metric],
  )
  const option = useMemo(
    () => buildOption({ chart: 'horizontal-bar', rows: [...top10].reverse(), xKey: 'caption', yKeys: [metric], title: 'Top 10 publicaciones' }),
    [top10, metric],
  )

  const byMediaTypeOption = useMemo(() => {
    if (!rows.length) return null
    // Reels = media_type VIDEO + media_product_type REELS: se separan del video de feed.
    const label = (r: Row) => (r.mediaProductType === 'REELS' ? 'REELS' : r.mediaType)
    const map = new Map<string, { mediaType: string; engagement: number; reach: number }>()
    for (const row of rows) {
      const entry = map.get(label(row)) || { mediaType: label(row), engagement: 0, reach: 0 }
      entry.engagement += row.totalInteractions
      entry.reach += row.reach
      map.set(label(row), entry)
    }
    const data = [...map.values()].map((row) => ({ mediaType: row.mediaType, engagementRate: row.engagement / Math.max(row.reach, 1) }))
    return buildOption({ chart: 'bar', rows: data, xKey: 'mediaType', yKeys: ['engagementRate'], title: 'Engagement por tipo de publicación (calculado: interacciones / alcance)' })
  }, [rows])

  const columns = ['caption', 'mediaType', 'mediaProductType', 'reach', 'views', 'likes', 'comments', 'shares', 'saved', 'totalInteractions']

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
      <RecordsTable columns={columns} rows={rows} title="Todas las publicaciones" />
    </div>
  )
}
