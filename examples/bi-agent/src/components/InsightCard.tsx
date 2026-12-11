import { useMemo } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

function formatValue(value: unknown) {
  return typeof value === 'number' ? value.toLocaleString('es-EC') : String(value ?? '')
}

export default function InsightCard({
  value,
  metric,
  subtitle,
  trend,
}: {
  value: number | string
  metric: string
  subtitle?: string
  trend?: { rows: Record<string, unknown>[]; xKey: string; yKey: string }
}) {
  const trendOption = useMemo(
    () =>
      trend
        ? buildOption({
          chart: 'line',
          rows: trend.rows,
          xKey: trend.xKey,
          yKeys: [trend.yKey],
          title: '',
          sparkline: true,
        })
        : null,
    [trend],
  )

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-2xl font-bold tabular-nums">{formatValue(value)}</CardTitle>
        <CardDescription>{metric}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        {trendOption && <div className="h-16"><EChartFrame option={trendOption} height={64} /></div>}
      </CardContent>
    </Card>
  )
}
