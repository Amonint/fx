import { useEffect, useMemo, useState } from 'react'
import { buildBarLineOption, buildPyramidOption, buildTargetBarOption } from '../lib/echarts-options.mjs'
import InstagramAudienceView from './InstagramAudienceView'
import NetworkDashboard from './NetworkDashboard'
import { Panel } from './ui/panel'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { money, percent } from '@/lib/format.mjs'
import { loadMetaDashboard } from '@/lib/metaAdsViewModel'
import { resolvePeriod } from '@/lib/period.mjs'
import { useApi } from '@/lib/useApi'

type AgeGenderRow = { age: string; gender: string; spend: number; impressions: number; clicks: number; reach: number; leads: number }
type GeoRow = { country: string; region: string; spend: number; leads: number; reach: number }
type PlacementRow = { placement: string; spend: number; leads: number; cpl: number; ctr: number }


function MetaAudience({ rows, geoRows, placementRows, targetCpl }: { rows: AgeGenderRow[]; geoRows: GeoRow[]; placementRows: PlacementRow[]; targetCpl: number }) {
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
    return data.length ? buildTargetBarOption([...data].reverse(), 'age', 'cpl', 'target', '', money) : null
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
    return data.length ? buildTargetBarOption(data, 'placement', 'cpl', 'target', '', money) : null
  }, [placementRows, targetCpl])

  const insight = useMemo(() => {
    const totalLeads = byAge.reduce((s, a) => s + a.leads, 0)
    const best = [...byAge].filter((a) => a.leads > 0).sort((a, b) => a.spend / a.leads - b.spend / b.leads)[0]
    if (!best || !totalLeads) return null
    const women = byAge.reduce((s, a) => s + a.female, 0)
    return `El rango ${best.age} convierte más barato (CPL ${money(best.spend / best.leads)}) y aporta ${percent(best.leads, totalLeads)} de los leads. Las mujeres generan ${percent(women, totalLeads)} de los leads.`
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
        <Panel title="¿Qué ubicaciones conviene excluir?" question="CPL por plataforma y posición (las 10 con más inversión), contra el objetivo." option={placementOption} height={440} />
      </div>
    </div>
  )
}

function MetaTab({ query }: { query: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadMetaDashboard>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const params = Object.fromEntries(new URLSearchParams(query))
    try {
      loadMetaDashboard(resolvePeriod(params.periodo, params)).then(setData).catch((e: Error) => setError(e.message))
    } catch (e) { setError((e as Error).message) }
  }, [query])
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  return <MetaAudience rows={data.audienceBreakdown} geoRows={data.geoBreakdown} placementRows={data.placementBreakdown} targetCpl={data.targetCpl} />
}

// Los seguidores son la foto de hoy: van solos, sin barras del periodo al lado.
function InstagramTab({ query }: { query: string }) {
  const { data, error } = useApi<{ audienceDemographics: Parameters<typeof InstagramAudienceView>[0]['rows'] }>(`/api/instagram-dashboard${query}`)
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  return (
    <section className="space-y-4">
      <p className="text-muted-foreground text-sm">Seguidores de Instagram a día de hoy. Instagram no los entrega por fechas, así que el periodo no los cambia.</p>
      <InstagramAudienceView rows={data.audienceDemographics} />
    </section>
  )
}

export default function AudienceTab({ query, red, can }: { query: string; red?: string; can: (network: string) => boolean }) {
  if (red === 'instagram') return <InstagramTab query={query} />
  if (red === 'meta') return <MetaTab query={query} />
  if (red === 'linkedin') return <NetworkDashboard network="linkedin" tabs={['audiencia']} query={query} />
  // Solo se ofrecen las redes con audiencia que el usuario puede ver.
  const options = [['meta', 'Meta Ads (edad, género, región y ubicación)'], ['linkedin', 'LinkedIn Ads (país y región)'], ['instagram', 'Seguidores de Instagram']].filter(([n]) => can(n))
  return (
    <div className="text-muted-foreground space-y-2 text-sm">
      <p>{red ? 'Esta red no entrega datos de audiencia en la demo.' : 'Cada red describe su audiencia de forma distinta y no se pueden sumar.'}{options.length ? ' Elige:' : ' Tus redes no entregan audiencia.'}</p>
      <ul className="list-disc pl-5">{options.map(([network, text]) => <li key={network}><a className="underline" href={`#/campanas/audiencia${query}&red=${network}`}>{text}</a></li>)}</ul>
    </div>
  )
}
