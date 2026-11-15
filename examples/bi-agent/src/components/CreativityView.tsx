import { useMemo, useState } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import RecordsTable from './RecordsTable'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Row = { adName: string; adsetName: string; channel: string; spend: number; impressions: number; clicks: number; leads: number; cpl: number; targetCpl: number; alert: boolean }

const metrics = [
  { value: 'spend', label: 'Inversión' },
  { value: 'impressions', label: 'Impresiones' },
  { value: 'clicks', label: 'Clics' },
  { value: 'leads', label: 'Leads' },
  { value: 'cpl', label: 'CPL' },
] as const

export default function CreativityView({ rows }: { rows: Row[] }) {
  const [metric, setMetric] = useState<string>('spend')

  const top10 = useMemo(
    () => [...rows].sort((a, b) => Number(b[metric as keyof Row]) - Number(a[metric as keyof Row])).slice(0, 10),
    [rows, metric],
  )
  const option = useMemo(
    () => buildOption({ chart: 'horizontal-bar', rows: [...top10].reverse(), xKey: 'adName', yKeys: [metric], title: 'Top 10 anuncios' }),
    [top10, metric],
  )

  const columns = ['adName', 'adsetName', 'channel', 'spend', 'impressions', 'clicks', 'leads', 'cpl', 'targetCpl']

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
        <label htmlFor="creativity-metric">Ordenar por</label>
        <Select value={metric} onValueChange={setMetric}>
          <SelectTrigger id="creativity-metric" size="sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {metrics.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {top10.length > 0 && <EChartFrame option={option} height={360} />}
      <RecordsTable columns={columns} rows={rows} title="Ranking completo de anuncios" />
    </div>
  )
}
