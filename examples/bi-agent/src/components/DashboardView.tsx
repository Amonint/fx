import { useEffect, useMemo, useState } from 'react'
import { buildLineOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import FilterBar from './FilterBar'

const emptyOptions = { zones: [], cities: [], programs: [], channels: [] }

function formatCurrency(value: number) {
  return `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}

function pivotTimeseries(rows: { date: string; channel: string; spend: number }[]) {
  const channels = [...new Set(rows.map((row) => row.channel))]
  const byDate = new Map<string, Record<string, unknown>>()
  for (const row of rows) {
    const entry = byDate.get(row.date) || { date: row.date }
    entry[row.channel] = row.spend
    byDate.set(row.date, entry)
  }
  return { rows: [...byDate.values()], channels }
}

export default function DashboardView({ channel }: { channel?: string }) {
  const [options, setOptions] = useState(emptyOptions)
  const [filters, setFilters] = useState({ zone: '', city: '', program: '', channel: channel || '' })
  const [data, setData] = useState<{ kpis: any; timeseries: any[]; adTable: any[] } | null>(null)

  useEffect(() => {
    fetch('/api/dashboard').then((response) => response.json()).then(setOptions)
  }, [])

  useEffect(() => {
    fetch('/api/dashboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(filters) })
      .then((response) => response.json())
      .then(setData)
  }, [filters])

  const chartOption = useMemo(() => {
    if (!data?.timeseries.length) return null
    const { rows, channels } = pivotTimeseries(data.timeseries)
    return buildLineOption(rows, 'date', channels, 'Inversión por canal en el tiempo')
  }, [data])

  const kpis = data
    ? [
        { label: 'Inversión total', value: formatCurrency(data.kpis.totalSpend) },
        { label: 'Leads acumulados', value: Math.round(data.kpis.totalLeads).toLocaleString() },
        { label: 'CPL real', hint: `meta ${formatCurrency(data.kpis.targetCpl)}`, value: formatCurrency(data.kpis.cpl) },
        { label: 'Matrículas / Conversiones', value: Math.round(data.kpis.conversions).toLocaleString() },
      ]
    : []

  return (
    <section className="space-y-6">
      <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel={Boolean(channel)} />
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((kpi) => (
              <Card key={kpi.label}>
                <CardHeader className="pb-2">
                  <CardDescription>{kpi.label}{kpi.hint ? ` (${kpi.hint})` : ''}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">{kpi.value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>
          <Card className="mt-4">
            <CardContent>
              {chartOption ? <EChartFrame option={chartOption} height={360} /> : <p className="text-muted-foreground">Sin datos para estos filtros.</p>}
            </CardContent>
          </Card>
          <h3 className="mb-2">Optimización por arte de anuncio</h3>
          <Card>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Arte</TableHead>
                    <TableHead>Conjunto</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead>Gasto</TableHead>
                    <TableHead>Leads</TableHead>
                    <TableHead>CPL</TableHead>
                    <TableHead>Meta CPL</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.adTable.map((row) => (
                    <TableRow key={`${row.adName}-${row.adsetName}-${row.channel}`} className={row.alert ? 'bg-destructive/5' : ''}>
                      <TableCell>{row.adName}</TableCell>
                      <TableCell>{row.adsetName}</TableCell>
                      <TableCell>{row.channel}</TableCell>
                      <TableCell>{formatCurrency(row.spend)}</TableCell>
                      <TableCell>{row.leads}</TableCell>
                      <TableCell className={row.alert ? 'text-destructive' : ''}>{formatCurrency(row.cpl)}</TableCell>
                      <TableCell>{formatCurrency(row.targetCpl)}</TableCell>
                      <TableCell>{row.alert ? <Button size="sm" variant="destructive">Pausar</Button> : 'OK'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </section>
  )
}
