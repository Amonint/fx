import { useEffect, useMemo, useState } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import InsightCard from './InsightCard'
import RecordsTable from './RecordsTable'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const chartOptions = ['line', 'bar', 'area', 'pie', 'stacked-bar', 'horizontal-bar', 'dual-axis-line', 'scatter', 'funnel', 'heatmap', 'treemap', 'table']

type Report = {
  chart: string
  columns: { name: string }[]
  rows: Record<string, unknown>[]
  title: string
  xKey?: string
  yKeys?: string[]
  warnings?: string[]
  rowCount?: number
  truncated?: boolean
}

function formatValue(value: unknown) {
  return typeof value === 'number' ? value.toLocaleString() : String(value ?? '')
}

export default function BiChart({ report }: { report: Report }) {
  const [type, setType] = useState(report.chart)
  useEffect(() => setType(report.chart), [report])

  const columns = report.columns.map(({ name }) => name)
  const xKey = report.xKey ?? columns[0]
  const yKeys = report.yKeys?.length ? report.yKeys : columns.filter((key) => report.rows.some((row) => typeof row[key] === 'number'))
  const data = useMemo(() => report.rows.map((row) => ({ ...row })), [report.rows])
  const option = useMemo(() => buildOption({ chart: type, rows: data, xKey, yKeys, title: report.title }), [type, data, xKey, yKeys, report.title])
  const meta = report.rowCount && report.rowCount > data.length
    ? <p className="text-sm text-muted-foreground">Showing {data.length.toLocaleString()} of {report.rowCount.toLocaleString()} rows.</p>
    : null

  if (!data.length) return <><p className="text-muted-foreground">No rows matched this question.</p>{meta}</>
  if (type === 'kpi') return (
    <>
      <InsightCard
        value={formatValue(data[0][yKeys[0]])}
        metric={yKeys[0]}
      />
      {meta}
    </>
  )
  if (type === 'table') return (
    <>
      <RecordsTable columns={columns} rows={data} title={report.title} />
      {meta}
      {report.warnings?.map((warning) => <p className="text-sm text-muted-foreground" key={warning}>{warning}</p>)}
    </>
  )

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
          <label htmlFor="chart-type">Visualization</label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="chart-type" size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {chartOptions.map((option) => <SelectItem key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {option && <EChartFrame option={option} height={360} />}
        {report.warnings?.map((warning) => <p className="text-sm text-muted-foreground" key={warning}>{warning}</p>)}
      </CardContent>
    </Card>
  )
}
