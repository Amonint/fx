import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type PeriodSummary = { spend: number; leads: number; cpl: number; conversions: number } | null
type Advanced = {
  periodComparison: { midpoint: string | null; previous: PeriodSummary; current: PeriodSummary }
  targeting: { programName: string; interest: string; share: number }[]
}

const attributionWindows = [
  { value: 'click_7d', label: 'Clic 7 días' },
  { value: 'click_1d', label: 'Clic 1 día' },
  { value: 'view_7d', label: 'Vista 7 días' },
]

function delta(current: number, previous: number) {
  if (!previous) return null
  return ((current - previous) / previous) * 100
}

function DeltaBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return null
  const positive = value >= 0
  const good = invert ? !positive : positive
  return (
    <Badge variant={good ? 'secondary' : 'destructive'} className="font-normal">
      {positive ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
    </Badge>
  )
}

export default function AdvancedView({ advanced }: { advanced: Advanced }) {
  const [attributionWindow, setAttributionWindow] = useState('click_7d')
  const { previous, current } = advanced.periodComparison

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Ventana de atribución</CardTitle>
          <CardDescription>Metodología simulada — no afecta los números de este dashboard, solo referencia visual (como Meta Ads Insights).</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={attributionWindow} onValueChange={setAttributionWindow}>
            <SelectTrigger size="sm" className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {attributionWindows.map((w) => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {current && previous ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Comparación de periodo (primera vs. segunda mitad del rango)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Inversión</p>
              <p className="text-xl font-semibold tabular-nums">${current.spend.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
              <DeltaBadge value={delta(current.spend, previous.spend)} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Leads</p>
              <p className="text-xl font-semibold tabular-nums">{current.leads.toLocaleString()}</p>
              <DeltaBadge value={delta(current.leads, previous.leads)} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">CPL</p>
              <p className="text-xl font-semibold tabular-nums">${current.cpl.toFixed(2)}</p>
              <DeltaBadge value={delta(current.cpl, previous.cpl)} invert />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Matrículas</p>
              <p className="text-xl font-semibold tabular-nums">{current.conversions.toLocaleString()}</p>
              <DeltaBadge value={delta(current.conversions, previous.conversions)} />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Targeting por programa (simulado)</CardTitle>
          <CardDescription>Intereses de audiencia estimados — no proviene de la API de targeting de Meta en esta demo.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {advanced.targeting.length === 0 && <p className="text-muted-foreground text-sm">Sin datos de targeting para este filtro.</p>}
          {advanced.targeting.map((row) => (
            <Badge key={`${row.programName}-${row.interest}`} variant="outline" className="font-normal">
              {row.interest} · {(row.share * 100).toFixed(0)}%
            </Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
