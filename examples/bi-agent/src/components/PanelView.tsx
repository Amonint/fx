import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import DemoBadge from './DemoBadge'
import EChartFrame from './charts/EChartFrame'
import GoalsPanel from './GoalsPanel'
import Provisional from './Provisional'
import { useUser } from './session'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DailyReport } from '@/lib/dailyReport'
import { count, dateRange, dayLabel, money, percent, when } from '@/lib/format.mjs'
import { periodQuery, type Overview, type Route } from '@/lib/model.mjs'
import { useSources } from '@/lib/status'
import { useJson } from '@/lib/useApi'

const headline = (p: NonNullable<Overview['pace']>, final: string) => {
  const m = p.enrolled / (p.goalToDate || 1), g = p.spend / (p.budgetToDate || 1)
  const mat = m >= 0.97 ? `${final} en ritmo` : `${final} ${nf(p.goalToDate - p.enrolled)} por debajo del ritmo`
  return `${mat}; inversión ${g > 1.03 ? 'por encima del presupuesto a la fecha' : g < 0.9 ? 'por debajo del presupuesto a la fecha' : 'dentro del presupuesto a la fecha'}`
}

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

function Networks({ rows, final }: { rows: Overview['byNetwork']; final: string }) {
  const sources = useSources()
  const items = rows.map((n) => ({
    key: n.network, name: n.name, href: `#/campanas?red=${n.network === 'varias' ? 'todas' : n.network}`,
    cells: [
      ['Inversión', money(n.spend)], ['Leads CRM', n.crmLeads === null ? 'sin cruce' : count(n.crmLeads)], ['Costo/calificado', money(n.costPerQualified)], [`${final}*`, count(n.enrolled)], ['Datos al', when(sources.find((s) => s.id === n.network)?.dataThrough)],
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

const nf = (n: number) => count(Math.round(n))

// Barra de avance (bullet): lo real contra la meta, con una marca en lo esperado a la fecha.
function Bullet({ label, value, goal, expected, shown, goalText, href }: { label: string; value: number; goal: number; expected: number; shown: string; goalText: string; href: string }) {
  const pct = (n: number) => `${Math.min(100, (n / (goal || 1)) * 100)}%`
  return (
    <a href={href} className="border-border bg-surface hover:bg-subtle block space-y-2 rounded-xl border p-4 no-underline">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-foreground text-sm font-semibold">{label}</p><p className="text-muted-foreground text-xs">{goalText}</p></div>
      <p className="text-foreground text-2xl font-semibold tabular-nums">{shown}</p>
      <div className="bg-muted relative h-3 rounded-full" role="progressbar" aria-label={label} aria-valuenow={Math.round((value / (goal || 1)) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="bg-primary h-3 rounded-full" style={{ width: pct(value) }} />
        <div className="bg-foreground absolute -top-1 h-5 w-0.5" title="Lo esperado a la fecha" style={{ left: pct(expected) }} />
      </div>
      <p className="text-muted-foreground text-xs">La marca negra es lo esperado a la fecha si el ritmo fuera parejo.</p>
    </a>
  )
}

function weekChart(weeks: NonNullable<Overview['pace']>['weeks'], real: 'spend' | 'enrolled', line: 'budgetToDate' | 'goalToDate', realName: string, lineName: string) {
  return {
    grid: { left: 8, right: 12, top: 28, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis' }, legend: { top: 0, data: [realName, lineName] },
    xAxis: { type: 'category', data: weeks.map((w) => `S${w.week}`) }, yAxis: { type: 'value' },
    series: [
      { name: realName, type: 'line', showSymbol: false, areaStyle: { opacity: 0.12 }, data: weeks.map((w) => Math.round(w[real])) },
      { name: lineName, type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: weeks.map((w) => Math.round(w[line])) },
    ],
  }
}

function Pace({ pace, final }: { pace: NonNullable<Overview['pace']>; final: string }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {([['enrolled', 'goalToDate', `${final} acumuladas`, 'Meta en línea recta'], ['spend', 'budgetToDate', 'Inversión acumulada', 'Presupuesto en línea recta']] as const).map(([real, line, a, b]) => (
        <Card key={real}>
          <CardHeader><CardTitle className="text-base">{a} por semana</CardTitle></CardHeader>
          <CardContent><EChartFrame option={weekChart(pace.weeks, real, line, a.split(' ')[0], b) as never} height={220} /></CardContent>
        </Card>
      ))}
    </div>
  )
}

// Metas por dimensión: la dimensión, sus valores y la métrica salen de los datos (dim_meta) y de la configuración.
function Goals({ rows, labels }: { rows: Overview['goals']; labels: Overview['labels'] }) {
  if (!rows.length) return null
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{labels.final.plural} contra la meta, por dimensión</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {[...Map.groupBy(rows, (r) => r.dimension)].map(([dimension, list]) => (
          <div key={dimension}>
            <h3 className="text-foreground mb-2 text-sm font-semibold">{list[0].label}</h3>
            <ul className="space-y-1.5">{list.map((r) => (
              <li key={r.valor} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm md:grid-cols-[14rem_minmax(0,1fr)_12rem]">
                <span className="text-foreground truncate" title={r.valor}>{r.valor}</span>
                <span className="bg-muted relative hidden h-2 rounded-full md:block" role="img" aria-label={`${r.valor}: ${nf(r.actual)} de ${nf(r.objetivo)}`}>
                  <span className="bg-primary block h-2 rounded-full" style={{ width: `${Math.min(100, (r.actual / (r.objetivo || 1)) * 100)}%` }} />
                  <span className="bg-foreground absolute -top-0.5 h-3 w-0.5" style={{ left: `${Math.min(100, (r.esperado / (r.objetivo || 1)) * 100)}%` }} />
                </span>
                <span className="text-muted-foreground text-right text-xs tabular-nums">{nf(r.actual)} de {nf(r.objetivo)} · esperado {nf(r.esperado)}</span>
              </li>
            ))}</ul>
          </div>
        ))}
        <p className="text-muted-foreground text-xs">{labels.final.plural} registradas por su fecha dentro del periodo en curso; la marca es lo esperado a la fecha con ritmo parejo.</p>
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
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">{data?.pace ? headline(data.pace, data.labels.final.plural) : '¿Qué pasó y qué hago hoy?'}</h1>
          {data && <p className="text-muted-foreground mt-1 text-sm">Periodo {data.pace ? `${data.pace.periodo} (${dateRange({ since: data.pace.apertura, until: data.pace.cierre })})` : ''}. Cifras del {dateRange(data.period)}.</p>}
        </div>
        {data?.demo && <DemoBadge />}
      </div>
      {(error || report.error) && <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error ?? report.error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Cargando el panel…</p>}

      {data && <>
        {data.pace && <div className="grid gap-3 md:grid-cols-2">
          <Bullet label={`${data.labels.final.plural} registradas contra la meta`} value={data.pace.enrolled} goal={data.pace.goal} expected={data.pace.goalToDate} shown={`${nf(data.pace.enrolled)} de ${nf(data.pace.goal)}`} goalText={`esperado a la fecha: ${nf(data.pace.goalToDate)}`} href="#/campanas/embudo" />
          <Bullet label="Inversión contra el presupuesto" value={data.pace.spend} goal={data.pace.budget} expected={data.pace.budgetToDate} shown={`${money(data.pace.spend)} de ${money(data.pace.budget)}`} goalText={`esperado a la fecha: ${money(data.pace.budgetToDate)}`} href="#/campanas?red=todas" />
        </div>}
        {data.pace && <Pace pace={data.pace} final={data.labels.final.plural} />}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Tile href="#/campanas?red=todas" label="Inversión" value={money(data.totals.spend)} note={change(data.totals.spend, data.previousTotals.spend)} />
          <Tile href="#/campanas/embudo" label="Leads CRM" value={count(data.totals.crmLeads)} note={change(data.totals.crmLeads, data.previousTotals.crmLeads)} />
          <Tile href="#/campanas/embudo" label="Calificados" value={count(data.totals.qualified)} note={`${percent(data.totals.qualified, data.totals.crmLeads)} de los leads CRM`} />
          <Tile href="#/datos/cruce" label="Costo por lead calificado" value={money(data.totals.costPerQualified)} note="solo campañas que cruzan" />
          <Tile href="#/campanas/embudo" label={`${data.labels.final.plural} de los leads del periodo`} value={count(data.totals.enrolled)} provisional={data.maturity.provisional}
            note={data.maturity.provisional ? `cohortes con menos de ${data.maturity.days} días: pueden subir` : 'cohortes maduras'} />
        </div>
        <Tile href="#/campanas/embudo" label={`${data.labels.final.perPerson} (solo cohortes de ${data.maturity.days} días o más)`} value={money(data.maturity.totals?.costPerEnrollment)}
          note={data.maturity.range ? `leads del ${dateRange(data.maturity.range)}; sin comparar con otro periodo` : `ningún lead del periodo tiene ${data.maturity.days} días todavía`} />
        <Networks rows={data.byNetwork} final={data.labels.final.plural} />
        <Goals rows={data.goals} labels={data.labels} />
        <Coverage coverage={data.coverage} />
        <p className="text-muted-foreground text-xs">* {data.labels.final.plural} de cohortes con menos de {data.maturity.days} días son provisionales: todavía pueden subir. La barra de arriba cuenta las registradas en el periodo por su fecha; la cifra de leads del periodo cuenta a las personas que ingresaron en él: son criterios distintos y pueden diferir.</p>
      </>}

      <p className="text-sm"><a href="#/asistente?desde=panel" className="text-primary underline">Preguntar al asistente sobre este panel</a></p>
      <Card>
        <CardHeader><CardTitle className="text-base">Qué hacer hoy</CardTitle></CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3">
          {r?.recommendations.slice(0, 3).map((a) => (
            <a key={a.text} href={a.href} className="border-border hover:bg-subtle flex items-start gap-2 rounded-lg border p-3 text-sm no-underline">
              <span className="text-foreground flex-1">{a.text}</span><ArrowRight className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
            </a>
          ))}
          {r && !r.recommendations.length && <p className="text-muted-foreground text-sm">Nada que hacer con estos datos.</p>}
        </CardContent>
      </Card>

      {r && <p className="text-sm"><a href="#/campanas/alertas" className="text-primary underline">{r.alertCount} alertas activas: ver en Campañas</a></p>}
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
