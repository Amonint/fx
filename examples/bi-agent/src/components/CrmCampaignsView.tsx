// Campañas de HubSpot (correo, WhatsApp, asesor, eventos): sin gasto en redes. Cruce inverso hacia los anuncios.
import { Fragment, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { count, percent } from '@/lib/format.mjs'
import { periodQuery, type Route } from '@/lib/model.mjs'
import { useJson } from '@/lib/useApi'

type Side = { people: number; qualifiedRate: number | null; appliedRate: number | null; enrolledRate: number | null; mature: number }
type Data = {
  maturityDays: number; warning: string
  campaigns: { id: string; name: string; channel: string; type: string; nivel: string | null; recipients: number; delivered: number; opened: number; replied: number; advanced: Side; notReceived: Side }[]
  withoutPaid: { source: string; label: string; people: number; qualified: number; enrolled: number }[]
}
type Origins = { origins: { networkName: string; campaign: string; adset: string | null; ad: string | null; people: number; qualified: number; enrolled: number }[] }

const CHANNEL: Record<string, string> = { correo: 'Correo', whatsapp: 'WhatsApp', asesor: 'Asesor', evento: 'Evento' }
const pct = (v: number | null) => (v === null ? '—' : percent(v, 1))

function Origins({ id, query }: { id: string; query: string }) {
  const { data, error } = useJson<Origins>(`/api/crm-campanas${query}${query ? '&' : '?'}id=${id}`)
  if (error) return <p role="alert" className="text-destructive text-sm">{error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>
  return (
    <div className="overflow-x-auto"><table className="w-full text-xs">
      <thead><tr className="text-muted-foreground">{['Red', 'Campaña', 'Conjunto', 'Anuncio', 'Personas', 'Calificados', 'Matrículas'].map((h, i) => <th key={h} scope="col" className={`py-1 font-medium ${i > 3 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
      <tbody>{data.origins.map((o, i) => (
        <tr key={i} className="border-border border-t"><td className="py-1">{o.networkName}</td><td>{o.campaign}</td><td>{o.adset ?? 'Sin conjunto identificado'}</td><td>{o.ad ?? 'Sin anuncio identificado'}</td>
          <td className="text-right tabular-nums">{count(o.people)}</td><td className="text-right tabular-nums">{count(o.qualified)}</td><td className="text-right tabular-nums">{count(o.enrolled)}</td></tr>
      ))}</tbody>
    </table></div>
  )
}

export default function CrmCampaignsView({ route }: { route: Route }) {
  const query = periodQuery(route.query)
  const { data, error } = useJson<Data>(`/api/crm-campanas${query}`)
  const [open, setOpen] = useState<string | null>(null)
  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar las campañas del CRM: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando campañas del CRM…</p>
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">Campañas de HubSpot sin gasto en redes: correo, WhatsApp, seguimiento de asesores y eventos. Personas que ingresaron en el periodo.</p>
      <p role="note" className="border-border bg-surface text-foreground rounded-lg border p-3 text-sm">{data.warning}</p>
      <Card>
        <CardHeader><CardTitle className="text-base">Quienes recibieron cada campaña contra quienes no</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground text-xs">{['Campaña', 'Canal', 'Destinatarios', 'Entregados', 'Abiertos', 'Respondieron', 'Postulan: recibieron', 'Postulan: no recibieron', `Matrícula (cohortes de ${data.maturityDays}+ días)`, ''].map((h, i) => <th key={h + i} scope="col" className={`px-2 py-2 font-medium ${i > 1 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
            <tbody>{data.campaigns.map((c) => (
              <Fragment key={c.id}>
                <tr className="border-border border-t">
                  <th scope="row" className="py-2 text-left font-medium">{c.name}{c.nivel && <span className="text-muted-foreground text-xs"> · {c.nivel}</span>}</th>
                  <td>{CHANNEL[c.channel] ?? c.channel}</td>
                  {[count(c.recipients), count(c.delivered), count(c.opened), count(c.replied), pct(c.advanced.appliedRate), pct(c.notReceived.appliedRate), `${pct(c.advanced.enrolledRate)} / ${pct(c.notReceived.enrolledRate)}`].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{v}</td>)}
                  <td className="text-right"><button type="button" aria-expanded={open === c.id} className="text-primary text-xs underline" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Ocultar anuncios' : 'Ver de qué anuncios vinieron'}</button></td>
                </tr>
                {open === c.id && <tr key={`${c.id}-o`}><td colSpan={10} className="bg-subtle/40 p-3"><Origins id={c.id} query={query} /></td></tr>}
              </Fragment>
            ))}</tbody>
          </table>
          <p className="text-muted-foreground mt-2 text-xs">Los grupos comparan personas del mismo nivel. Quien recibe una secuencia puede ser quien ya estaba más interesado: no es una prueba de causa. La matrícula de cohortes jóvenes es provisional.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Personas sin pauta, por fuente original en HubSpot</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">{data.withoutPaid.map((r) => <li key={r.source} className="flex justify-between gap-3"><span>{r.label}</span><span className="text-muted-foreground tabular-nums">{count(r.people)} personas · {count(r.qualified)} calificadas · {count(r.enrolled)} matrículas</span></li>)}</ul>
        </CardContent>
      </Card>
    </div>
  )
}
