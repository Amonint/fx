import { useState } from 'react'
import { useJson } from './AdmissionsView'
import { inputClass, useUser } from './session'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, dateRange, money } from '@/lib/format.mjs'

type Cross = { campaign_name: string; networks: string | null; spend: number | null; platform_leads: number | null; cpl: number | null; crm_leads: number | null; enrollments: number | null; cost_per_enrollment: number | null; match: 'ambos' | 'solo_pauta' | 'solo_crm' }
type Data = {
  period: { since: string; until: string }
  cross: Cross[]
  totals: { spend: number; enrollments: number; costPerEnrollment: number | null }
  unmatched: { soloPauta: { campaigns: number; spend: number }; soloCrm: { campaigns: number; crm_leads: number } }
}

const PERIODS = [['last_30d', 'Últimos 30 días'], ['last_90d', 'Últimos 90 días'], ['last_6m', 'Últimos 6 meses'], ['this_month', 'Este mes'], ['last_month', 'Mes pasado'], ['maximum', 'Todo el histórico']]
const MATCH = { ambos: ['Cruza', 'secondary'], solo_pauta: ['Solo pauta', 'destructive'], solo_crm: ['Solo CRM', 'outline'] } as const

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

export default function CrmView() {
  const user = useUser()
  const [preset, setPreset] = useState('last_90d')
  const { data, error } = useJson<Data>(`/api/crm?preset=${preset}`)

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground flex items-center gap-2 text-2xl font-semibold tracking-tight">Cruce de pauta y CRM <Badge variant="outline">Datos de demostración</Badge></h1>
          <p className="text-muted-foreground mt-1 text-sm">Pauta cruzada con el CRM por nombre de campaña{data && ` · ${dateRange(data.period)}`}.</p>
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
          <div className="grid gap-4 sm:grid-cols-3">
            <Kpi label="Costo por matrícula" value={money(data.totals.costPerEnrollment)} note={`${money(data.totals.spend)} entre ${count(data.totals.enrollments)} matrículas, solo campañas que cruzan`} />
            <Kpi label="Inversión sin cruce" value={money(data.unmatched.soloPauta.spend)} note={`${count(data.unmatched.soloPauta.campaigns)} campañas de pauta sin registros en el CRM`} />
            <Kpi label="Leads sin pauta" value={count(data.unmatched.soloCrm.crm_leads)} note={`${count(data.unmatched.soloCrm.campaigns)} campañas del CRM sin inversión`} />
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
                      {[money(r.spend), count(r.platform_leads), money(r.cpl), count(r.crm_leads), count(r.enrollments), money(r.cost_per_enrollment)].map((v, i) => <TableCell key={i} className="tabular-nums whitespace-nowrap">{v}</TableCell>)}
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
