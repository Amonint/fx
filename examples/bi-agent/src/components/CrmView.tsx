import { useEffect, useMemo, useState } from 'react'
import { buildFunnelOption, buildHorizontalBarOption } from '../lib/echarts-options.mjs'
import { inputClass, useUser } from './session'
import { Panel } from './DashboardView'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Rank = { name: string | number; leads: number; enrollments: number }
type Cross = { campaign_name: string; networks: string | null; spend: number | null; platform_leads: number | null; cpl: number | null; crm_leads: number | null; enrollments: number | null; cost_per_enrollment: number | null; match: 'ambos' | 'solo_pauta' | 'solo_crm' }
type Data = {
  period: { since: string; until: string }
  stages: { leads: number; contacted: number; registered: number; enrolled: number; discarded: number }
  rankings: Record<'zona' | 'ciudad' | 'centro' | 'carrera', Rank[]>
  cross: Cross[]
  totals: { spend: number; enrollments: number; crmLeads: number; costPerEnrollment: number | null; costPerCrmLead: number | null }
  unmatched: { soloPauta: { campaigns: number; spend: number }; soloCrm: { campaigns: number; crm_leads: number } }
}

const PERIODS = [['last_30d', 'Últimos 30 días'], ['last_90d', 'Últimos 90 días'], ['last_6m', 'Últimos 6 meses'], ['this_month', 'Este mes'], ['last_month', 'Mes pasado'], ['maximum', 'Todo el histórico']]
const DIMENSIONS = [['zona', 'Zona'], ['ciudad', 'Ciudad'], ['centro', 'Centro'], ['carrera', 'Carrera']] as const
const MATCH = { ambos: ['Cruza', 'secondary'], solo_pauta: ['Solo pauta', 'destructive'], solo_crm: ['Solo CRM', 'outline'] } as const

const num = (v: number | null) => (v === null ? '—' : v.toLocaleString('es-EC'))
const usd = (v: number | null) => (v === null ? '—' : `US$ ${v.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const percent = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toLocaleString('es-EC', { maximumFractionDigits: 1 })} %` : '—')

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
        <p className="text-muted-foreground text-xs">{note}</p>
      </CardHeader>
    </Card>
  )
}

function Ranking({ rows, title, dimension }: { rows: Rank[]; title: string; dimension: string }) {
  // ECharts dibuja la primera categoría abajo: se invierte para que el mayor quede arriba.
  const option = useMemo(() => {
    if (!rows.length) return null
    const top = rows.slice(0, 10).reverse().map((r) => ({ name: dimension === 'zona' ? `Zona ${r.name}` : String(r.name), 'Leads en CRM': r.leads, Matrículas: r.enrollments }))
    return { ...buildHorizontalBarOption(top, 'name', ['Leads en CRM', 'Matrículas']), grid: { left: 8, right: 24, top: 36, bottom: 48, containLabel: true } }
  }, [rows, dimension])
  return <Panel title={`Matrícula por ${title.toLowerCase()}`} question="Ordenado por matrículas; hasta 10." option={option} height={360} />
}

export default function CrmView() {
  const user = useUser()
  const [preset, setPreset] = useState('last_90d')
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    setError('')
    fetch(`/api/crm?preset=${preset}`).then(async (r) => {
      const body = await r.json()
      if (current) r.ok ? setData(body) : setError(body.error)
    }).catch(() => current && setError('No se pudo conectar con el servidor.'))
    return () => { current = false }
  }, [preset])

  const funnel = useMemo(() => data?.stages.leads ? buildFunnelOption([
    { etapa: 'Leads', total: data.stages.leads },
    { etapa: 'Contactados', total: data.stages.contacted },
    { etapa: 'Inscritos', total: data.stages.registered },
    { etapa: 'Matriculados', total: data.stages.enrolled },
  ], 'etapa', ['total']) : null, [data])

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground flex items-center gap-2 text-2xl font-semibold tracking-tight">CRM y matrícula <Badge variant="outline">Datos de demostración</Badge></h1>
          <p className="text-muted-foreground mt-1 text-sm">Pauta cruzada con el CRM por nombre de campaña{data && ` · ${data.period.since} a ${data.period.until}`}.</p>
          {user?.role === 'viewer' && <p className="text-muted-foreground mt-1 text-sm">Ves solo las campañas de las redes y cuentas que tienes asignadas.</p>}
        </div>
        <label className="text-muted-foreground flex w-48 flex-col gap-1 text-xs">
          Periodo de ingreso del lead
          <select className={inputClass} value={preset} onChange={(e) => setPreset(e.target.value)}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
      </div>
      {error && <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Costo por matrícula" value={usd(data.totals.costPerEnrollment)} note={`${usd(data.totals.spend)} entre ${num(data.totals.enrollments)} matrículas, solo campañas que cruzan`} />
            <Kpi label="Matrículas" value={num(data.stages.enrolled)} note={`${percent(data.stages.enrolled, data.stages.leads)} de ${num(data.stages.leads)} leads en CRM`} />
            <Kpi label="Inversión sin cruce" value={usd(data.unmatched.soloPauta.spend)} note={`${num(data.unmatched.soloPauta.campaigns)} campañas de pauta sin registros en el CRM`} />
            <Kpi label="Leads sin pauta" value={num(data.unmatched.soloCrm.crm_leads)} note={`${num(data.unmatched.soloCrm.campaigns)} campañas del CRM sin inversión`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Embudo de matrícula" question={`Etapas acumuladas. Descartados: ${num(data.stages.discarded)}.`} option={funnel} height={360} />
            <Tabs defaultValue="zona">
              <TabsList>{DIMENSIONS.map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList>
              {DIMENSIONS.map(([k, l]) => <TabsContent key={k} value={k} className="pt-2"><Ranking rows={data.rankings[k]} title={l} dimension={k} /></TabsContent>)}
            </Tabs>
          </div>

          <Card>
            <CardHeader className="pb-0"><CardTitle className="text-base">Pauta contra CRM por campaña</CardTitle><CardDescription>Las filas sin cruce se muestran marcadas: revisa que el nombre de la campaña sea idéntico en la red y en el CRM.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              {data.cross.length ? (
                <Table>
                  <TableHeader><TableRow>{['Campaña', 'Cruce', 'Redes', 'Inversión', 'Leads red', 'CPL', 'Leads CRM', 'Matrículas', 'Costo por matrícula'].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>{data.cross.map((r) => (
                    <TableRow key={r.campaign_name}>
                      <TableCell className="font-medium whitespace-nowrap">{r.campaign_name}</TableCell>
                      <TableCell><Badge variant={MATCH[r.match][1]}>{MATCH[r.match][0]}</Badge></TableCell>
                      <TableCell>{r.networks ?? '—'}</TableCell>
                      {[usd(r.spend), num(r.platform_leads), usd(r.cpl), num(r.crm_leads), num(r.enrollments), usd(r.cost_per_enrollment)].map((v, i) => <TableCell key={i} className="tabular-nums whitespace-nowrap">{v}</TableCell>)}
                    </TableRow>
                  ))}</TableBody>
                </Table>
              ) : <p className="text-muted-foreground text-sm">Sin datos en este periodo.</p>}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  )
}
