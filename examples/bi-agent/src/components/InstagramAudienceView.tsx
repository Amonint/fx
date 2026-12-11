import { useMemo } from 'react'
import { buildOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { Card, CardContent } from '@/components/ui/card'

// follower_demographics se pide con un breakdown a la vez: age, gender, country o city. No se cruzan.
type Row = { value: string; followers: number }
type Demographics = Record<'age' | 'gender' | 'country' | 'city', Row[]>

export default function InstagramAudienceView({ rows }: { rows: Demographics }) {
  const ageOption = useMemo(
    () => buildOption({ chart: 'bar', rows: [...rows.age].sort((a, b) => a.value.localeCompare(b.value)), xKey: 'value', yKeys: ['followers'], title: 'Seguidores por edad (Instagram)' }),
    [rows],
  )
  const countryOption = useMemo(
    () => buildOption({ chart: 'horizontal-bar', rows: rows.country.slice(0, 5).reverse(), xKey: 'value', yKeys: ['followers'], title: 'Top países por seguidores (Instagram)' }),
    [rows],
  )

  const genderOption = useMemo(() => buildOption({ chart: 'pie', rows: rows.gender, xKey: 'value', yKeys: ['followers'], title: 'Seguidores por género (F / M / U)' }), [rows])
  const cityOption = useMemo(() => buildOption({ chart: 'horizontal-bar', rows: rows.city.slice(0, 5).reverse(), xKey: 'value', yKeys: ['followers'], title: 'Top ciudades por seguidores (Instagram)' }), [rows])

  if (!rows.age.length) return <p className="text-muted-foreground">No hay datos de audiencia.</p>

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-3">
          <EChartFrame option={ageOption} height={360} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <EChartFrame option={countryOption} height={360} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3"><EChartFrame option={genderOption} height={360} /></CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3"><EChartFrame option={cityOption} height={360} /></CardContent>
      </Card>
    </div>
  )
}
