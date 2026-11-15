import { useMemo } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import RecordsTable from './RecordsTable'

type Row = { programName: string; channel: string; leads: number; conversions: number; costPerConversion: number }

export default function CommercialView({ rows }: { rows: Row[] }) {
  const byProgram = useMemo(() => {
    const map = new Map<string, { programName: string; leads: number; conversions: number }>()
    for (const row of rows) {
      const entry = map.get(row.programName) || { programName: row.programName, leads: 0, conversions: 0 }
      entry.leads += row.leads
      entry.conversions += row.conversions
      map.set(row.programName, entry)
    }
    return [...map.values()].sort((a, b) => b.leads - a.leads)
  }, [rows])

  const funnelRows = useMemo(
    () => [
      { stage: 'Leads', value: byProgram.reduce((sum, row) => sum + row.leads, 0) },
      { stage: 'Matrículas', value: byProgram.reduce((sum, row) => sum + row.conversions, 0) },
    ],
    [byProgram],
  )
  const option = useMemo(
    () => buildOption({ chart: 'funnel', rows: funnelRows, xKey: 'stage', yKeys: ['value'], title: 'Leads → Matrículas' }),
    [funnelRows],
  )

  if (!rows.length) return <p className="text-muted-foreground">No hay datos comerciales para este filtro.</p>

  return (
    <div className="space-y-4">
      <EChartFrame option={option} height={320} />
      <RecordsTable columns={['programName', 'channel', 'leads', 'conversions', 'costPerConversion']} rows={rows} title="Leads y matrículas por programa" />
    </div>
  )
}
