import { useMemo } from 'react'
import { buildBarLineOption, buildPyramidOption, buildTargetBarOption } from '../lib/echarts-options.mjs'
import { Panel } from './DashboardView'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type AgeGenderRow = { age: string; gender: string; spend: number; impressions: number; clicks: number; reach: number; leads: number }
type GeoRow = { country: string; region: string; spend: number; leads: number; reach: number }
type PlacementRow = { placement: string; spend: number; leads: number; cpl: number; ctr: number }

const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(0)}%` : '0%')
const money2 = (v: number) => `$${Number(v || 0).toFixed(2)}`

export default function AudienceView({ rows, geoRows, placementRows, targetCpl }: { rows: AgeGenderRow[]; geoRows: GeoRow[]; placementRows: PlacementRow[]; targetCpl: number }) {
  const byAge = useMemo(() => {
    const map = new Map<string, { age: string; male: number; female: number; spend: number; leads: number }>()
    for (const r of rows) {
      const e = map.get(r.age) ?? { age: r.age, male: 0, female: 0, spend: 0, leads: 0 }
      if (r.gender === 'male') e.male += r.leads
      else if (r.gender === 'female') e.female += r.leads
      e.spend += r.spend
      e.leads += r.leads
      map.set(r.age, e)
    }
    return [...map.values()].sort((a, b) => a.age.localeCompare(b.age))
  }, [rows])

  const pyramid = useMemo(() => (byAge.length ? buildPyramidOption(byAge, '') : null), [byAge])

  const cplByAge = useMemo(() => {
    const data = byAge.filter((a) => a.leads > 0).map((a) => ({ age: a.age, cpl: Number((a.spend / a.leads).toFixed(2)), target: targetCpl }))
    return data.length ? buildTargetBarOption([...data].reverse(), 'age', 'cpl', 'target', '', money2) : null
  }, [byAge, targetCpl])

  const byRegion = useMemo(() => {
    const map = new Map<string, { region: string; spend: number; leads: number }>()
    for (const r of geoRows) {
      const e = map.get(r.region) ?? { region: r.region, spend: 0, leads: 0 }
      e.spend += r.spend
      e.leads += r.leads
      map.set(r.region, e)
    }
    return [...map.values()].sort((a, b) => b.spend - a.spend).slice(0, 8)
      .map((e) => ({ region: e.region, spend: Math.round(e.spend), cpl: e.leads ? Number((e.spend / e.leads).toFixed(2)) : 0 }))
  }, [geoRows])
  const geoOption = useMemo(() => (byRegion.length ? buildBarLineOption(byRegion, 'region', 'spend', 'cpl', 'Inversión', 'CPL', '') : null), [byRegion])

  const placementOption = useMemo(() => {
    const data = [...placementRows].filter((p) => p.leads > 0).sort((a, b) => b.spend - a.spend).slice(0, 10)
      .map((p) => ({ placement: p.placement.replace(' · ', ' / '), cpl: Number(p.cpl.toFixed(2)), target: targetCpl }))
    return data.length ? buildTargetBarOption(data, 'placement', 'cpl', 'target', '', money2) : null
  }, [placementRows, targetCpl])

  const insight = useMemo(() => {
    const totalLeads = byAge.reduce((s, a) => s + a.leads, 0)
    const best = [...byAge].filter((a) => a.leads > 0).sort((a, b) => a.spend / a.leads - b.spend / b.leads)[0]
    if (!best || !totalLeads) return null
    const women = byAge.reduce((s, a) => s + a.female, 0)
    return `El rango ${best.age} convierte más barato (CPL ${money2(best.spend / best.leads)}) y aporta ${pct(best.leads, totalLeads)} de los leads. Las mujeres generan ${pct(women, totalLeads)} de los leads.`
  }, [byAge])

  if (!rows.length) return <p className="text-muted-foreground">No hay datos de audiencia para este filtro.</p>

  return (
    <div className="space-y-4">
      {insight && (
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Lectura rápida</CardDescription>
            <CardTitle className="text-base font-medium">{insight}</CardTitle>
          </CardHeader>
          <CardContent />
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="¿Quién genera los leads?" question="Leads por rango de edad: hombres a la izquierda, mujeres a la derecha." option={pyramid} height={360} />
        <Panel title="¿Quién convierte barato?" question="CPL por edad frente al objetivo. Verde cumple, rojo lo supera." option={cplByAge} height={360} />
        <Panel title="¿Dónde rinde más la inversión?" question="Inversión (barras) y CPL (línea) en las regiones con más gasto." option={geoOption} />
        <Panel title="¿Qué ubicaciones conviene excluir?" question="CPL por plataforma y posición (las 10 con más inversión), contra el objetivo." option={placementOption} />
      </div>
    </div>
  )
}
