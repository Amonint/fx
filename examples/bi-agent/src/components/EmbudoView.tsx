import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { inputClass, useUser } from './session'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, dateRange, percent } from '@/lib/format.mjs'
import { resolvePeriod } from '@/lib/period.mjs'
import { useHashRoute } from '@/lib/useHashRoute'
import { useJson } from '@/lib/useApi'
import { showDetail } from './ui/panel'
import Provisional from './Provisional'
import { ContactTimes, Heatmap, WithoutPaid } from './AnalisisPanels'
import { periodQuery } from '@/lib/model.mjs'

type Rank = { name: string | number; leads: number; contacted: number; qualified: number; registered: number; enrollments: number }
type Data = {
  stages: { leads: number; contacted: number; qualified: number; registered: number; enrolled: number; discarded: number }
  rankings: Record<'zona' | 'ciudad' | 'carrera' | 'centro', Rank[]>
  unmatched: { soloPauta: { campaigns: number }; soloCrm: { campaigns: number } }
}

const DIMENSIONS = [['zona', 'Zona'], ['ciudad', 'Ciudad'], ['carrera', 'Programa'], ['centro', 'Centro']] as const
const STAGES = [['leads', 'Leads'], ['contacted', 'Contactados'], ['qualified', 'Calificados'], ['registered', 'Inscritos'], ['enrolled', 'Matriculados']] as const

export default function EmbudoView() {
  const user = useUser()
  const { query } = useHashRoute()
  const [dimension, setDimension] = useState<(typeof DIMENSIONS)[number][0]>('zona')
  let period, invalid: string | null = null
  try { period = resolvePeriod(query.periodo, query) } catch (e) { invalid = (e as Error).message }
  const { data, error } = useJson<Data>(period ? `/api/crm?preset=custom&since=${period.since}&until=${period.until}` : null)
  const label = DIMENSIONS.find(([k]) => k === dimension)![1]

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-foreground text-xl font-semibold tracking-tight">¿Dónde se caen los interesados?</h2>
        <p className="text-muted-foreground mt-1 text-sm">Leads del CRM que ingresaron {period ? `del ${dateRange(period)}` : 'en el periodo'}, según la etapa a la que llegaron.</p>
        {user?.role === 'viewer' && <p className="text-muted-foreground mt-1 text-sm">Ves solo las campañas de las redes y cuentas que tienes asignadas.</p>}
      </div>
      {(invalid || error) && <p role="alert" className="text-destructive text-sm">{invalid ?? `No se pudieron cargar los datos: ${error}`}</p>}
      {!data && !invalid && !error && <p className="text-muted-foreground text-sm">Cargando admisiones…</p>}
      {data && <>
        <div className="space-y-2">
          <ol className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {STAGES.map(([key, name], i) => (
              <li key={key} className="border-border bg-surface relative rounded-xl border p-4">
                <button type="button" aria-label={`${name}: ver el desglose`} onClick={() => showDetail('admisiones-desglose')} className="hover:bg-subtle/40 absolute inset-0 rounded-xl" />
                <p className="text-muted-foreground text-xs">{name}</p>
                <p className="text-foreground text-2xl font-semibold tabular-nums">{count(data.stages[key])}</p>
                <p className="text-muted-foreground text-xs">{i ? `${percent(data.stages[key], data.stages[STAGES[i - 1][0]])} de ${STAGES[i - 1][1].toLowerCase()}` : 'ingresados'}</p>
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground text-sm">Descartados: {count(data.stages.discarded)} ({percent(data.stages.discarded, data.stages.leads)} de los leads).</p>
        </div>

        <Card id="admisiones-desglose" tabIndex={-1} className="scroll-mt-28">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">Matrícula por {label.toLowerCase()}</CardTitle>
            <label className="text-muted-foreground flex items-center gap-2 text-xs">Dimensión
              <select className={`${inputClass} w-auto`} value={dimension} onChange={(e) => setDimension(e.target.value as typeof dimension)}>{DIMENSIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </label>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-muted-foreground text-xs">Datos sintéticos. Cada persona cuenta una vez, con su primer programa; el asistente puede contar postulaciones por programa. «Inscr.» son quienes enviaron postulación.</p>
            {data.rankings[dimension].length ? (
              <div className="max-h-112 overflow-auto">
                <Table className="max-md:text-xs max-md:[&_td]:px-1 max-md:[&_th]:px-1">
                  <TableHeader><TableRow>{[label, 'Leads', 'Contact.', 'Calif.', 'Inscr.', 'Matríc.', 'Tasa'].map((h, i) => <TableHead key={h} className={i ? 'text-right' : ''}>{h}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>{data.rankings[dimension].map((r) => (
                    <TableRow key={r.name}>
                      <TableCell className="font-medium whitespace-normal">{dimension === 'zona' ? `Zona ${r.name}` : r.name}</TableCell>
                      {[count(r.leads), count(r.contacted), count(r.qualified), count(r.registered), count(r.enrollments), percent(r.enrollments, r.leads)].map((v, i) => <TableCell key={i} className="text-right tabular-nums whitespace-nowrap">{v}</TableCell>)}
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </div>
            ) : <p className="text-muted-foreground text-sm">Sin leads en este periodo.</p>}
          </CardContent>
        </Card>

        <p className="text-foreground flex flex-wrap items-center gap-x-3 text-sm">
          Sin cruce: {count(data.unmatched.soloPauta.campaigns)} campañas de pauta y {count(data.unmatched.soloCrm.campaigns)} del CRM.
          <a href="#/datos/cruce" className="text-primary inline-flex items-center gap-1 font-medium underline">Ver en Cruce<ArrowRight className="size-4" aria-hidden /></a>
        </p>
      </>}
      <p className="text-sm"><a href="#/asistente?desde=embudo" className="text-primary underline">Preguntar al asistente sobre el embudo</a></p>
      <CohortMatrix />
      <WithoutPaid query={periodQuery(query)} />
      <ContactTimes query={periodQuery(query)} />
      <Heatmap query={periodQuery(query)} />
    </section>
  )
}

type Cohorts = { maturityDays: number; stages: string[]; cohorts: { cohort: string; leads: number; provisional: boolean; stages: Record<string, { count: number; rate: number | null }> }[]; lost: { reason: string; people: number }[] }
const STAGE_NAMES: Record<string, string> = { contacted: 'Contactados', qualified: 'Calificados', applied: 'Postulantes', admitted: 'Admitidos', enrolled: 'Matriculados' }
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']

// Matriz de cohortes: cada fila es el mes en que ingresaron; las celdas de cohortes jóvenes van rayadas.
export function CohortMatrix() {
  const { data, error } = useJson<Cohorts>('/api/cohortes?meses=8')
  if (error) return <p role="alert" className="text-destructive text-sm">{error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando cohortes…</p>
  const lostTotal = data.lost.reduce((t, r) => t + r.people, 0)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Cohortes por mes de ingreso</CardTitle></CardHeader>
        <CardContent className="space-y-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground text-xs"><th scope="col" className="px-2 py-2 text-left font-medium">Cohorte</th><th scope="col" className="px-2 text-right font-medium">Leads</th>
              {data.stages.map((s) => <th key={s} scope="col" className="px-2 text-right font-medium">{STAGE_NAMES[s]}</th>)}</tr></thead>
            <tbody>{data.cohorts.map((c) => {
              const [y, m] = c.cohort.split('-')
              return (
                <tr key={c.cohort} className="border-border border-t">
                  <th scope="row" className="px-2 py-2 text-left font-medium">{MONTHS[Number(m) - 1]} {y}{c.provisional && <Provisional days={data.maturityDays} />}</th>
                  <td className="px-2 text-right tabular-nums">{count(c.leads)}</td>
                  {data.stages.map((s) => (
                    <td key={s} className="px-2 py-1 text-right tabular-nums" style={c.provisional ? { backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 4px, rgba(120,120,120,.18) 4px 6px)' } : undefined}>
                      {percent(c.stages[s].count, c.leads)}
                    </td>
                  ))}
                </tr>
              )
            })}</tbody>
          </table>
          <p className="text-muted-foreground text-xs">Porcentaje de los leads del mes que llegó a cada etapa. Las filas rayadas tienen menos de {data.maturityDays} días desde el cierre del mes: todavía pueden subir y no se comparan como caída.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Perdidos, por motivo</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">{data.lost.map((r) => <li key={r.reason} className="flex justify-between gap-3"><span>{r.reason}</span><span className="text-muted-foreground tabular-nums">{count(r.people)} personas · {percent(r.people, lostTotal)}</span></li>)}</ul>
          {!data.lost.length && <p className="text-muted-foreground text-sm">Sin personas perdidas.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
