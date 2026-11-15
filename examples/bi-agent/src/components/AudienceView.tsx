import { useMemo } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Card, CardContent } from '@/components/ui/card'

type Row = { gender: string; ageRange: string; impressions: number; clicks: number; leads: number }

const genderLabel: Record<string, string> = { male: 'Hombres', female: 'Mujeres' }

export default function AudienceView({ rows }: { rows: Row[] }) {
  const ageRanges = useMemo(() => [...new Set(rows.map((row) => row.ageRange))].sort(), [rows])
  const pivoted = useMemo(
    () => ageRanges.map((ageRange) => {
      const entry: Record<string, unknown> = { ageRange }
      for (const row of rows.filter((r) => r.ageRange === ageRange)) entry[genderLabel[row.gender] ?? row.gender] = row.leads
      return entry
    }),
    [rows, ageRanges],
  )
  const genders = useMemo(() => [...new Set(rows.map((row) => genderLabel[row.gender] ?? row.gender))], [rows])
  const option = useMemo(
    () => buildOption({ chart: 'stacked-bar', rows: pivoted, xKey: 'ageRange', yKeys: genders, title: 'Leads por edad y género' }),
    [pivoted, genders],
  )

  if (!rows.length) return <p className="text-muted-foreground">No hay datos de audiencia para este filtro.</p>

  return (
    <Card>
      <CardContent className="space-y-3">
        <EChartFrame option={option} height={360} />
      </CardContent>
    </Card>
  )
}
