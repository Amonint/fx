import DataStamp from './DataStamp'
import KpiCard from './KpiCard'
import EChartFrame from './charts/EChartFrame'
import GoalsPanel from './GoalsPanel'
import { useUser } from './session'
import { count, dateRange, money, percent } from '@/lib/format.mjs'
import { periodQuery, type Overview, type Route } from '@/lib/model.mjs'
import { useSources } from '@/lib/status'
import { useJson } from '@/lib/useApi'

const nf = (n: number) => count(Math.round(n))

function headline(p: NonNullable<Overview['pace']>, final: string) {
  const spendPct = Math.round((p.spend / (p.budget || 1)) * 100)
  return `${final}: ${nf(p.enrolled)} / ${nf(p.goal)} · inversión ${money(p.spend)} (${spendPct}% del presupuesto)`
}

function Bullet({ label, value, goal, expected, shown, goalText, href }: { label: string; value: number; goal: number; expected: number; shown: string; goalText: string; href: string }) {
  const pct = (n: number) => `${Math.min(100, (n / (goal || 1)) * 100)}%`
  return (
    <a href={href} className="border-border bg-surface hover:bg-subtle block space-y-2 rounded-[4px] border p-3 no-underline">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-foreground text-[length:var(--text-body)] font-semibold">{label}</p><p className="text-muted-foreground ops-mono text-[length:var(--text-note)]">{goalText}</p></div>
      <p className="text-foreground text-[length:var(--text-kpi)] font-semibold tabular-nums">{shown}</p>
      <div className="bg-muted relative h-2 rounded-[4px]" role="progressbar" aria-label={label} aria-valuenow={Math.round((value / (goal || 1)) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="bg-primary h-2 rounded-[4px]" style={{ width: pct(value) }} />
        <div className="bg-foreground absolute -top-1 h-4 w-px" title="Esperado a la fecha" style={{ left: pct(expected) }} />
      </div>
      <p className="text-muted-foreground text-[length:var(--text-note)]">Marca: esperado a la fecha (prorrateo lineal).</p>
    </a>
  )
}

function weekChart(weeks: NonNullable<Overview['pace']>['weeks'], real: 'spend' | 'enrolled', line: 'budgetToDate' | 'goalToDate', realName: string, lineName: string) {
  return {
    grid: { left: 8, right: 12, top: 28, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis' }, legend: { top: 0, data: [realName, lineName] },
    xAxis: { type: 'category', data: weeks.map((w) => `S${w.week}`) }, yAxis: { type: 'value' },
    series: [
      { name: realName, type: 'line', showSymbol: false, areaStyle: { opacity: 0.08 }, data: weeks.map((w) => Math.round(w[real])) },
      { name: lineName, type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: weeks.map((w) => Math.round(w[line])) },
    ],
  }
}

function Pace({ pace, final }: { pace: NonNullable<Overview['pace']>; final: string }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {([['enrolled', 'goalToDate', `${final} acumuladas`, 'Meta prorrateada'], ['spend', 'budgetToDate', 'Inversión acumulada', 'Presupuesto prorrateado']] as const).map(([real, line, a, b]) => (
        <section key={real} className="border-border bg-surface rounded-[4px] border p-3">
          <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">{a} por semana</h2>
          <EChartFrame option={weekChart(pace.weeks, real, line, a.split(' ')[0], b) as never} height={200} />
        </section>
      ))}
    </div>
  )
}

function Funnel({ funnel, labels }: { funnel: Overview['funnel']; labels: Overview['labels'] }) {
  const rows = [
    [labels.stages.leads, funnel.leads],
    [labels.stages.contacted, funnel.contacted],
    [labels.stages.qualified, funnel.qualified],
    [labels.stages.applied, funnel.registered],
    [labels.stages.enrolled, funnel.enrolled],
  ] as const
  const max = rows[0][1] || 1
  return (
    <section className="border-border bg-surface rounded-[4px] border p-3">
      <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">Embudo del periodo</h2>
      <div className="space-y-1.5">
        {rows.map(([name, n], i) => (
          <div key={name} className="grid grid-cols-[7.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-[length:var(--text-body)]">
            <span className="truncate">{name}</span>
            <span className="bg-muted h-2 rounded-[4px]"><span className="bg-primary block h-2 rounded-[4px]" style={{ width: `${Math.min(100, (n / max) * 100)}%` }} /></span>
            <span className="ops-mono text-right tabular-nums">{count(n)}{i ? <span className="text-muted-foreground"> {percent(n, rows[0][1])}</span> : null}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function Networks({ rows, labels }: { rows: Overview['byNetwork']; labels: Overview['labels'] }) {
  const items = rows.map((n) => ({
    key: n.network, name: n.name, href: `#/campanas?red=${n.network === 'varias' ? 'todas' : n.network}`,
    cells: [
      ['Inversión', money(n.spend)],
      [labels.stages.leads, n.crmLeads === null ? '—' : count(n.crmLeads)],
      [`Costo/${labels.stages.qualified.toLowerCase().replace(/s$/, '')}`, money(n.costPerQualified)],
      [labels.final.plural, count(n.enrolled)],
    ],
  }))
  return (
    <section className="border-border bg-surface rounded-[4px] border p-3">
      <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">Resultado por canal</h2>
      {!items.length && <p className="text-muted-foreground text-[length:var(--text-body)]">Sin pauta en este periodo.</p>}
      {items.length > 0 && <table className="ops-table hidden md:table">
        <thead><tr>{['Canal', ...items[0].cells.map(([h]) => h)].map((h, i) => <th key={h} scope="col" className={i ? 'text-right' : 'text-left'}>{h}</th>)}</tr></thead>
        <tbody>{items.map((n) => (
          <tr key={n.key}>
            <th scope="row"><a className="text-primary underline" href={n.href}>{n.name}</a></th>
            {n.cells.map(([h, v]) => <td key={h}>{v}</td>)}
          </tr>
        ))}</tbody>
      </table>}
      <ul className="space-y-2 md:hidden">{items.map((n) => (
        <li key={n.key} className="border-border rounded-[4px] border p-3">
          <a className="text-primary text-[length:var(--text-body)] font-semibold underline" href={n.href}>{n.name}</a>
          <dl className="mt-2 grid grid-cols-2 gap-2">{n.cells.map(([h, v]) => <div key={h}><dt className="text-muted-foreground text-[length:var(--text-note)]">{h}</dt><dd className="ops-mono text-foreground text-[length:var(--text-body)] tabular-nums">{v}</dd></div>)}</dl>
        </li>
      ))}</ul>
    </section>
  )
}

function Goals({ rows, labels }: { rows: Overview['goals']; labels: Overview['labels'] }) {
  if (!rows.length) return null
  return (
    <section className="border-border bg-surface rounded-[4px] border p-3">
      <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">{labels.final.plural} contra la meta, por dimensión</h2>
      <div className="space-y-3">
        {[...Map.groupBy(rows, (r) => r.dimension)].map(([dimension, list]) => (
          <div key={dimension}>
            <h3 className="text-foreground mb-1.5 text-[length:var(--text-body)] font-semibold">{list[0].label}</h3>
            <ul className="space-y-1">{list.map((r) => (
              <li key={r.valor} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[length:var(--text-body)] md:grid-cols-[14rem_minmax(0,1fr)_12rem]">
                <span className="text-foreground truncate" title={r.valor}>{r.valor}</span>
                <span className="bg-muted relative hidden h-2 rounded-[4px] md:block" role="img" aria-label={`${r.valor}: ${nf(r.actual)} de ${nf(r.objetivo)}`}>
                  <span className="bg-primary block h-2 rounded-[4px]" style={{ width: `${Math.min(100, (r.actual / (r.objetivo || 1)) * 100)}%` }} />
                  <span className="bg-foreground absolute -top-0.5 h-3 w-px" style={{ left: `${Math.min(100, (r.esperado / (r.objetivo || 1)) * 100)}%` }} />
                </span>
                <span className="ops-mono text-muted-foreground text-right text-[length:var(--text-note)] tabular-nums">{nf(r.actual)} de {nf(r.objetivo)} · esperado {nf(r.esperado)}</span>
              </li>
            ))}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function PanelView({ route }: { route: Route }) {
  const user = useUser()
  const sources = useSources()
  const query = periodQuery(route.query)
  const { data, error } = useJson<Overview>(`/api/overview${query}`)
  const L = data?.labels

  return (
    <section className="ops-console w-full space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">{data?.pace && L ? headline(data.pace, L.final.plural) : 'Tablero'}</h1>
          {data && <p className="text-muted-foreground mt-0.5 text-[length:var(--text-note)]">Ciclo {data.pace ? `${data.pace.periodo} (${dateRange({ since: data.pace.apertura, until: data.pace.cierre })})` : ''}. Periodo {dateRange(data.period)}.</p>}
        </div>
      </div>
      {error && <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>}
      {!data && !error && <p className="text-muted-foreground text-[length:var(--text-body)]">Cargando el tablero…</p>}

      {data && L && <>
        {data.pace && <div className="grid gap-3 md:grid-cols-2">
          <Bullet label={`${L.final.plural} contra la meta`} value={data.pace.enrolled} goal={data.pace.goal} expected={data.pace.goalToDate} shown={`${nf(data.pace.enrolled)} de ${nf(data.pace.goal)}`} goalText={`esperado a la fecha: ${nf(data.pace.goalToDate)}`} href="#/campanas/embudo" />
          <Bullet label="Inversión contra el plan" value={data.pace.spend} goal={data.pace.budget} expected={data.pace.budgetToDate} shown={`${money(data.pace.spend)} de ${money(data.pace.budget)}`} goalText={`esperado a la fecha: ${money(data.pace.budgetToDate)}`} href="#/campanas?red=todas" />
        </div>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiCard href="#/campanas?red=todas" label="Inversión" value={money(data.totals.spend)} now={data.totals.spend} before={data.previousTotals.spend} />
          <KpiCard href="#/campanas/embudo" label={L.stages.leads} value={count(data.totals.crmLeads)} now={data.totals.crmLeads} before={data.previousTotals.crmLeads} />
          <KpiCard href="#/campanas/embudo" label={L.stages.qualified} value={count(data.totals.qualified)} now={data.totals.qualified} before={data.previousTotals.qualified} note={`${percent(data.totals.qualified, data.totals.crmLeads)} de ${L.stages.leads.toLowerCase()}`} />
          <KpiCard href="#/campanas" label={`Costo por ${L.stages.qualified.toLowerCase().replace(/s$/, '')}`} value={money(data.totals.costPerQualified)} now={data.totals.costPerQualified} before={data.previousTotals.costPerQualified} />
          <KpiCard href="#/campanas/embudo" label={L.final.plural} value={count(data.totals.enrolled)} now={data.totals.enrolled} before={data.previousTotals.enrolled} provisional={data.maturity.provisional}
            note={data.maturity.provisional ? `cohortes < ${data.maturity.days} d (provisional)` : 'cohortes maduras'} />
        </div>
        {data.pace && <Pace pace={data.pace} final={L.final.plural} />}
        <div className="grid gap-3 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Funnel funnel={data.funnel} labels={L} />
          <Networks rows={data.byNetwork} labels={L} />
        </div>
        <Goals rows={data.goals} labels={L} />
        <p className="text-muted-foreground text-[length:var(--text-note)]">{L.final.plural} en cohortes con menos de {data.maturity.days} días son provisionales. Atribución del gasto: Datos.</p>
        <DataStamp sources={sources} />
        {user?.role !== 'viewer' && <details className="border-border bg-surface rounded-[4px] border">
          <summary className="text-foreground cursor-pointer px-3 py-2 text-[length:var(--text-body)] font-semibold">Editar metas</summary>
          <div className="px-3 pb-3"><GoalsPanel /></div>
        </details>}
      </>}
    </section>
  )
}
