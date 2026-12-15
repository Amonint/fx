// Paneles de análisis del CRM por dimensión: tiempo al primer contacto, costo por calificado campaña x conjunto y
// personas sin pauta por fuente original. Las celdas llevan el número escrito: el color solo ayuda.
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { count, money, percent } from '@/lib/format.mjs'
import { NETWORK_NAMES } from '@/lib/model.mjs'
import { useJson } from '@/lib/useApi'

type Contact = { label: string; leads: number; contactedRate: number; within24Rate: number; avgHours: number | null; medianHours: number | null }
const hours = (h: number | null) => (h === null ? '—' : h < 48 ? `${Math.round(h)} h` : `${(h / 24).toLocaleString('es-EC', { maximumFractionDigits: 1 })} d`)

function ContactTable({ title, rows }: { title: string; rows: Contact[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="text-foreground mb-1 text-left text-sm font-semibold">{title}</caption>
        <thead><tr className="text-muted-foreground text-xs">{['', 'Leads', 'Contactados', 'En 24 h', 'Mediana', 'Promedio'].map((h, i) => <th key={h + i} scope="col" className={`px-2 py-1 font-medium ${i ? 'text-right' : 'text-left'}`}>{h || title}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.label} className="border-border border-t">
            <th scope="row" className="px-2 py-1 text-left font-medium">{r.label}</th>
            {[count(r.leads), percent(r.contactedRate, 1), percent(r.within24Rate, 1), hours(r.medianHours), hours(r.avgHours)].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{v}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

export function ContactTimes({ query }: { query: string }) {
  const { data, error } = useJson<{ centro: Contact[]; asesor: Contact[] }>(`/api/contactos${query}`)
  if (error) return <p role="alert" className="text-destructive text-sm">{error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando tiempos de contacto…</p>
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Tiempo al primer contacto</CardTitle></CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <ContactTable title="Por centro" rows={data.centro} />
        <ContactTable title="Por asesor" rows={data.asesor} />
        <p className="text-muted-foreground text-xs lg:col-span-2">Horas entre que la persona deja sus datos y el primer contacto registrado en HubSpot. Ordenado del más lento al más rápido. Quien nunca fue contactado no entra en la mediana ni el promedio.</p>
      </CardContent>
    </Card>
  )
}

type Cell = { network: string; campaign: string; adset: string; spend: number; qualified: number; leads: number; cost: number | null }

export function Heatmap({ query }: { query: string }) {
  const { data, error } = useJson<{ minQualified: number; cells: Cell[] }>(`/api/heatmap${query}`)
  if (error) return <p role="alert" className="text-destructive text-sm">{error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando el mapa de costos…</p>
  const costs = data.cells.map((c) => c.cost).filter((c): c is number => c !== null)
  const lo = Math.min(...costs), hi = Math.max(...costs)
  const campaigns = [...new Set(data.cells.map((c) => `${c.network}|${c.campaign}`))]
  const sets = [...new Set(data.cells.map((c) => c.adset))]
  const at = new Map(data.cells.map((c) => [`${c.network}|${c.campaign}|${c.adset}`, c]))
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Costo por lead calificado: campaña por conjunto</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-xs">
            <thead><tr><th scope="col" className="bg-surface sticky top-0 left-0 px-2 py-1 text-left font-medium">Campaña</th>{sets.map((s) => <th key={s} scope="col" className="bg-surface sticky top-0 px-2 py-1 text-right font-medium whitespace-nowrap">{s}</th>)}</tr></thead>
            <tbody>{campaigns.map((key) => {
              const [network, campaign] = key.split('|')
              return (
                <tr key={key} className="border-border border-t">
                  <th scope="row" className="bg-surface sticky left-0 px-2 py-1 text-left font-medium whitespace-nowrap">{campaign} <span className="text-muted-foreground font-normal">· {NETWORK_NAMES[network as keyof typeof NETWORK_NAMES]}</span></th>
                  {sets.map((s) => {
                    const c = at.get(`${key}|${s}`)
                    if (!c) return <td key={s} className="px-2 text-right">—</td>
                    const t = c.cost === null || hi === lo ? 0 : (c.cost - lo) / (hi - lo)
                    return (
                      <td key={s} className="px-2 py-1 text-right tabular-nums" style={c.cost === null ? undefined : { backgroundColor: `rgba(217, 20, 128, ${0.08 + t * 0.35})` }}
                        title={`${c.adset}: ${money(c.spend)} invertidos, ${count(c.qualified)} calificados`}>
                        {c.cost === null ? `muestra baja (${count(c.qualified)})` : money(c.cost)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}</tbody>
          </table>
        </div>
        <p className="text-muted-foreground text-xs">Cada celda dice el costo en números; el color más intenso es más caro. Con menos de {data.minQualified} calificados se indica «muestra baja» en vez de un costo poco fiable. «—» es que ese conjunto no pertenece a esa campaña.</p>
      </CardContent>
    </Card>
  )
}

export function WithoutPaid({ query }: { query: string }) {
  const { data } = useJson<{ withoutPaid: { source: string; label: string; people: number; qualified: number; enrolled: number }[] }>(`/api/crm-campanas${query}`)
  if (!data) return null
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Sin atribución a pauta, por fuente original en HubSpot</CardTitle></CardHeader>
      <CardContent>
        <ul className="space-y-1 text-sm">{data.withoutPaid.map((r) => <li key={r.source} className="flex justify-between gap-3"><span>{r.label}</span><span className="text-muted-foreground tabular-nums">{count(r.people)} personas · {count(r.qualified)} calificadas · {count(r.enrolled)} en la etapa final</span></li>)}</ul>
      </CardContent>
    </Card>
  )
}
