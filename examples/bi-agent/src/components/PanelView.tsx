import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useJson } from './AdmissionsView'
import AlertsView from './AlertsView'
import DemoBadge from './DemoBadge'
import GoalsPanel from './GoalsPanel'
import Provisional from './Provisional'
import { useUser } from './session'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DailyReport } from '@/lib/dailyReport'
import { count, dateRange, dayLabel, money, percent, when } from '@/lib/format.mjs'
import { periodQuery, type Overview, type Route } from '@/lib/model.mjs'
import { useSources } from '@/lib/status'

const change = (now: number | null, before: number | null) => (now === null || !before ? 'sin comparación' : `${now >= before ? '+' : ''}${percent(now - before, before)} vs. periodo anterior`)

// Bloque plegable: el contenido se monta solo al abrirlo (las gráficas necesitan ancho).
function Block({ title, open: wanted, children }: { title: string; open: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(wanted)
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!wanted) return
    setOpen(true)
    ref.current?.scrollIntoView({ block: 'start' })
  }, [wanted])
  return (
    <details ref={ref} open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="border-border bg-surface scroll-mt-28 rounded-xl border">
      <summary className="text-foreground cursor-pointer px-4 py-3 text-base font-semibold">{title}</summary>
      {open && <div className="px-4 pb-4">{children}</div>}
    </details>
  )
}

// Cada cifra lleva a su detalle; el periodo y la red viajan solos en el enlace.
function Tile({ href, label, value, note, className = '', provisional = false }: { href: string; label: string; value: string; note: string; className?: string; provisional?: boolean }) {
  return (
    <a href={href} className={`border-border bg-surface hover:bg-subtle block rounded-xl border p-3 no-underline ${className}`}>
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-foreground text-xl font-semibold tabular-nums">{value}{provisional && <Provisional />}</p>
      <p className="text-muted-foreground text-xs">{note}</p>
    </a>
  )
}

function Coverage({ coverage: c }: { coverage: Overview['coverage'] }) {
  return (
    <Card><CardContent className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-foreground text-sm font-semibold">Cobertura del cruce: {percent(c.spendMatched, c.spendTotal)} de la inversión</h2>
        <a href="#/datos/cruce" className="text-primary inline-flex items-center gap-1 text-sm font-medium underline">{money(c.spendTotal - c.spendMatched)} sin cruzar<ArrowRight className="size-4" aria-hidden /></a>
      </div>
      <progress className="accent-primary h-2 w-full" max={c.spendTotal || 1} value={c.spendMatched} aria-label="Inversión con cruce en el CRM" />
      <p className="text-muted-foreground text-xs">Personas: {count(c.leadsMatched)} de {count(c.leadsTotal)} leads del CRM ({percent(c.leadsMatched, c.leadsTotal)}) vienen de una campaña con pauta. Cruce débil (solo por nombre): {count(c.leadsWeak)}. Sin atribución: {count(c.leadsUnattributed)}.</p>
    </CardContent></Card>
  )
}

function Networks({ rows }: { rows: Overview['byNetwork'] }) {
  const sources = useSources()
  const items = rows.map((n) => ({
    key: n.network, name: n.name, href: `#/campanas?red=${n.network === 'varias' ? 'todas' : n.network}`,
    cells: [
      ['Inversión', money(n.spend)], ['Leads CRM', n.crmLeads === null ? 'sin cruce' : count(n.crmLeads)], ['Costo/calificado', money(n.costPerQualified)], ['Matrículas*', count(n.enrolled)], ['Datos al', when(sources.find((s) => s.id === n.network)?.dataThrough)],
    ],
  }))
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Por red</CardTitle></CardHeader>
      <CardContent>
        {!items.length && <p className="text-muted-foreground text-sm">Sin pauta en este periodo.</p>}
        {items.length > 0 && <table className="hidden w-full text-sm md:table">
          <thead><tr className="text-muted-foreground text-xs">{['Red', ...items[0].cells.map(([h]) => h)].map((h, i) => <th key={h} scope="col" className={`py-2 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
          <tbody>{items.map((n) => (
            <tr key={n.key} className="border-border border-t">
              <th scope="row" className="py-2 text-left font-medium"><a className="text-primary underline" href={n.href}>{n.name}</a></th>
              {n.cells.map(([h, v]) => <td key={h} className="text-foreground py-2 text-right tabular-nums">{v}</td>)}
            </tr>
          ))}</tbody>
        </table>}
        <ul className="space-y-2 md:hidden">{items.map((n) => (
          <li key={n.key} className="border-border rounded-lg border p-3">
            <a className="text-primary text-sm font-semibold underline" href={n.href}>{n.name}</a>
            <dl className="mt-2 grid grid-cols-2 gap-2">{n.cells.map(([h, v]) => <div key={h}><dt className="text-muted-foreground text-xs">{h}</dt><dd className="text-foreground text-sm tabular-nums">{v}</dd></div>)}</dl>
          </li>
        ))}</ul>
      </CardContent>
    </Card>
  )
}

export default function PanelView({ route }: { route: Route }) {
  const user = useUser()
  const query = periodQuery(route.query)
  const { data, error } = useJson<Overview>(`/api/overview${query}`)
  const report = useJson<DailyReport>(`/api/daily-report${query}`)
  const r = report.data

  return (
    <section className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">¿Qué pasó y qué hago hoy?</h1>
        {data?.demo && <DemoBadge />}
      </div>
      {(error || report.error) && <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error ?? report.error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Cargando el panel…</p>}

      {data && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Tile href="#/campanas?red=todas" label="Inversión" value={money(data.totals.spend)} note={change(data.totals.spend, data.previousTotals.spend)} />
          <Tile href="#/campanas/embudo" label="Leads CRM" value={count(data.totals.crmLeads)} note={change(data.totals.crmLeads, data.previousTotals.crmLeads)} />
          <Tile href="#/campanas/embudo" label="Calificados" value={count(data.totals.qualified)} note={`${percent(data.totals.qualified, data.totals.crmLeads)} de los leads CRM`} />
          <Tile href="#/datos/cruce" label="Costo por lead calificado" value={money(data.totals.costPerQualified)} note="solo campañas que cruzan" />
          <Tile href="#/campanas/embudo" label="Matrículas" value={count(data.totals.enrolled)} provisional={data.maturity.provisional}
            note={data.maturity.provisional ? `cohortes con menos de ${data.maturity.days} días: pueden subir` : 'cohortes maduras'} />
        </div>
        <Tile href="#/campanas/embudo" label={`Costo por matrícula (solo cohortes de ${data.maturity.days} días o más)`} value={money(data.maturity.totals?.costPerEnrollment)}
          note={data.maturity.range ? `leads del ${dateRange(data.maturity.range)}; sin comparar con otro periodo` : `ningún lead del periodo tiene ${data.maturity.days} días todavía`} />
        <Coverage coverage={data.coverage} />
        <Networks rows={data.byNetwork} />
        <p className="text-muted-foreground text-xs">* Las matrículas de cohortes con menos de {data.maturity.days} días son provisionales: todavía pueden subir.</p>
      </>}

      <Card>
        <CardHeader><CardTitle className="text-base">Qué hacer hoy</CardTitle></CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3">
          {r?.recommendations.map((a) => (
            <a key={a.text} href={a.href} className="border-border hover:bg-subtle flex items-start gap-2 rounded-lg border p-3 text-sm no-underline">
              <span className="text-foreground flex-1">{a.text}</span><ArrowRight className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
            </a>
          ))}
          {r && !r.recommendations.length && <p className="text-muted-foreground text-sm">Nada que hacer con estos datos.</p>}
        </CardContent>
      </Card>

      <Block title={`Alertas${r ? ` (${r.alertCount})` : ''}`} open={route.section === 'alertas'}><AlertsView /></Block>
      {user?.role !== 'viewer' && <Block title="Metas y ritmo" open={false}><GoalsPanel /></Block>}
      <Block title="Informe de ayer" open={route.section === 'informe'}>
        {r ? <div className="space-y-2 text-sm">
          <p className="text-muted-foreground text-xs"><span className="inline-block first-letter:uppercase">{dayLabel(r.today)}</span> · datos del {dayLabel(r.date)} · última sincronización {when(r.lastSyncedAt)} · no cambia con el periodo</p>
          <ul className="text-foreground list-disc space-y-1 pl-5">{r.summary.map((t) => <li key={t}>{t}</li>)}</ul>
          {r.instagram && <p className="text-muted-foreground">Instagram orgánico: alcance {count(r.instagram.reach)} e interacciones {count(r.instagram.interactions)}.</p>}
        </div> : <p className="text-muted-foreground text-sm">Generando el informe…</p>}
      </Block>
    </section>
  )
}
