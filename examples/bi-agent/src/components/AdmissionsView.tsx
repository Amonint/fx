import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { inputClass, useUser } from './session'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, dateRange, percent } from '@/lib/format.mjs'
import { resolvePeriod } from '@/lib/period.mjs'
import { useHashRoute } from '@/lib/useHashRoute'
import { api } from '@/lib/useApi'
import { showDetail } from './ui/panel'

// Como useApi, pero al cambiar de periodo descarta la respuesta anterior si llega tarde. url null: no pide nada.
export function useJson<T>(url: string | null) {
  const [state, setState] = useState<{ url: string; data: T | null; error: string | null }>({ url: '', data: null, error: null })
  useEffect(() => {
    if (!url) return
    let current = true
    api<T>(url).then((data) => current && setState({ url, data, error: null })).catch((e: Error) => current && setState({ url, data: null, error: e.message }))
    return () => { current = false }
  }, [url])
  return state.url === url ? state : { url, data: null, error: null }
}

type Rank = { name: string | number; leads: number; contacted: number; qualified: number; registered: number; enrollments: number }
type Data = {
  stages: { leads: number; contacted: number; qualified: number; registered: number; enrolled: number; discarded: number }
  rankings: Record<'zona' | 'ciudad' | 'carrera' | 'centro', Rank[]>
  unmatched: { soloPauta: { campaigns: number }; soloCrm: { campaigns: number } }
}

const DIMENSIONS = [['zona', 'Zona'], ['ciudad', 'Ciudad'], ['carrera', 'Programa'], ['centro', 'Centro']] as const
const STAGES = [['leads', 'Leads'], ['contacted', 'Contactados'], ['qualified', 'Calificados'], ['registered', 'Inscritos'], ['enrolled', 'Matriculados']] as const

export default function AdmissionsView() {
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
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">¿Dónde se caen los interesados?</h1>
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
    </section>
  )
}
