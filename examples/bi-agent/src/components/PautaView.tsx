// Pauta en redes: una tabla por nivel (cuenta, campaña, conjunto, anuncio, lead) con las columnas de la red y las del CRM,
// migas de pan para subir y panel lateral para el anuncio y el lead. Todo sale de /api/desglose y /api/leads.
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import AdPanel from './AdPanel'
import LeadPanel from './LeadPanel'
import LeadsTable from './LeadsTable'
import Provisional from './Provisional'
import EChartFrame from './charts/EChartFrame'
import { inputClass } from './session'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { count, dateRange, money, number, percent } from '@/lib/format.mjs'
import { paramsOf, PATH_KEYS, SIN, LEVELS, type Breakdown, type Crumb, type Level, type Row } from '@/lib/desglose'
import { type Route } from '@/lib/model.mjs'
import { PROGRAMS } from '@/lib/universidad.mjs'
import { useJson } from '@/lib/useApi'
import AlertsView from './AlertsView'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const AD_NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x'] as const
const NEXT: Record<string, Level> = { root: 'campana', red: 'campana', cuenta: 'campana', campana: 'conjunto', conjunto: 'anuncio', anuncio: 'lead' }
const METHOD_LABEL: Record<string, string> = { ad_id: 'ID de anuncio', campaign_id: 'ID de campaña', utm_id: 'utm_id', nombre: 'nombre (débil)' }

type Column = {
  key: string; label: string; group: 'pauta' | 'crm' | 'rastreo'; get: (r: Row | Breakdown['total']) => number | null
  show: (r: Row | Breakdown['total']) => React.ReactNode; hint?: string; single?: boolean
}
const pauta = (r: Row | Breakdown['total']) => r.pauta
const crm = (r: Row | Breakdown['total']) => r.crm
// Matrículas y su costo de una cohorte que aún no madura se rayan: «provisional», no una caída.
const prov = (r: Row | Breakdown['total'], text: string) => <>{text}{crm(r).provisional && crm(r).enrolled > 0 && <Provisional />}</>

const COLUMNS: Column[] = [
  { key: 'spend', label: 'Inversión', group: 'pauta', get: (r) => pauta(r).spend, show: (r) => money(pauta(r).spend) },
  { key: 'impressions', label: 'Impresiones', group: 'pauta', get: (r) => pauta(r).impressions, show: (r) => count(pauta(r).impressions) },
  { key: 'reach', label: 'Alcance', group: 'pauta', get: (r) => pauta(r).reach, show: (r) => count(pauta(r).reach), hint: 'Suma de los alcances diarios. Solo Meta y TikTok lo reportan.' },
  { key: 'frequency', label: 'Frec.', group: 'pauta', get: (r) => pauta(r).frequency, show: (r) => number(pauta(r).frequency, 2), hint: 'Impresiones por persona alcanzada.' },
  { key: 'ctr', label: 'CTR', group: 'pauta', get: (r) => pauta(r).ctr, show: (r) => (pauta(r).ctr == null ? '—' : `${number(pauta(r).ctr, 2)} %`) },
  { key: 'cpc', label: 'CPC', group: 'pauta', get: (r) => pauta(r).cpc, show: (r) => money(pauta(r).cpc) },
  { key: 'cpm', label: 'CPM', group: 'pauta', get: (r) => pauta(r).cpm, show: (r) => money(pauta(r).cpm) },
  { key: 'platformLeads', label: 'Leads red', group: 'pauta', single: true, get: (r) => pauta(r).platformLeads, show: (r) => (pauta(r).platformLeads == null ? 'no reporta' : count(pauta(r).platformLeads)), hint: 'Cada red los define con su atribución: no se comparan entre redes.' },
  { key: 'cpl', label: 'CPL red', group: 'pauta', single: true, get: (r) => pauta(r).cpl, show: (r) => money(pauta(r).cpl) },
  { key: 'leads', label: 'Leads CRM', group: 'crm', get: (r) => crm(r).leads, show: (r) => count(crm(r).leads) },
  { key: 'contacted', label: 'Contactados', group: 'crm', get: (r) => crm(r).contactRate, show: (r) => `${count(crm(r).contacted)} · ${percent(crm(r).contacted, crm(r).leads)}`, hint: 'Cantidad y tasa de contacto.' },
  { key: 'qualified', label: 'Calificados', group: 'crm', get: (r) => crm(r).qualified, show: (r) => count(crm(r).qualified) },
  { key: 'cpq', label: '$/calificado', group: 'crm', get: (r) => crm(r).costPerQualified, show: (r) => money(crm(r).costPerQualified) },
  { key: 'applied', label: 'Solicitudes', group: 'crm', get: (r) => crm(r).applied, show: (r) => count(crm(r).applied) },
  { key: 'admitted', label: 'Admitidos', group: 'crm', get: (r) => crm(r).admitted, show: (r) => count(crm(r).admitted) },
  { key: 'enrolled', label: 'Matriculados', group: 'crm', get: (r) => crm(r).enrolled, show: (r) => prov(r, count(crm(r).enrolled)) },
  { key: 'cpe', label: '$/matriculado', group: 'crm', get: (r) => crm(r).costPerEnrolled, show: (r) => prov(r, money(crm(r).costPerEnrolled)) },
  { key: 'tracking', label: 'Rastreo', group: 'rastreo', get: (r) => crm(r).tracking?.share ?? null, hint: 'Cómo se cruzó la mayoría de las personas con este anuncio.',
    show: (r) => (crm(r).tracking ? `${METHOD_LABEL[crm(r).tracking!.method]} ${percent(crm(r).tracking!.share, 1)}` : '—') },
]
const GROUPS = { pauta: 'PAUTA, según la red (suma de días del periodo)', crm: 'CRM HUBSPOT, personas', rastreo: '' }

const SHARED = ['periodo', 'since', 'until', ...PATH_KEYS, 'nivel', 'programa', 'base'] as const

function Crumbs({ crumbs, vista }: { crumbs: Crumb[]; vista: Level }) {
  const jump = (index: number) => {
    const kept = crumbs.slice(0, index + 1)
    const changes: Record<string, string | undefined> = Object.fromEntries(PATH_KEYS.map((k) => [k, kept.find((c) => c.level === k)?.value]))
    setQuery({ ...changes, vista: NEXT[index < 0 ? 'root' : crumbs[index].level], ad: undefined, lead: undefined, pagina: undefined })
  }
  return (
    <nav aria-label="Ruta del desglose" className="flex flex-wrap items-center gap-1 text-sm">
      <button type="button" className={cn('rounded px-1 hover:underline', !crumbs.length ? 'text-foreground font-semibold' : 'text-primary')} onClick={() => jump(-1)}>Todas las redes</button>
      {crumbs.map((c, i) => (
        <span key={c.level} className="flex items-center gap-1">
          <ChevronRight className="text-muted-foreground size-3.5" aria-hidden />
          <button type="button" className={cn('max-w-64 truncate rounded px-1 hover:underline', i === crumbs.length - 1 && vista === NEXT[c.level] ? 'text-foreground font-semibold' : 'text-primary')} onClick={() => jump(i)} title={c.label}>{c.label}</button>
        </span>
      ))}
    </nav>
  )
}

// Dispersión: inversión frente a costo por calificado; el tamaño es la cantidad de matriculados.
function scatterOption(rows: Row[]) {
  const data = rows.filter((r) => !r.unidentified && r.crm.costPerQualified != null && r.pauta.spend > 0)
  if (data.length < 3) return null
  return {
    grid: { left: 64, right: 24, top: 24, bottom: 48 }, tooltip: { formatter: (p: { data: [number, number, number, string] }) => `${p.data[3]}<br/>Inversión ${money(p.data[0])}<br/>$/calificado ${money(p.data[1])}<br/>Matriculados ${p.data[2]}` },
    xAxis: { type: 'value', name: 'Inversión (US$)', nameLocation: 'middle', nameGap: 30, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value', name: 'Costo por calificado (US$)', nameLocation: 'middle', nameGap: 48 },
    series: [{ type: 'scatter', symbolSize: (d: number[]) => 8 + Math.sqrt(d[2]) * 4, itemStyle: { color: '#d91480', opacity: 0.75 }, data: data.map((r) => [r.pauta.spend, r.crm.costPerQualified, r.crm.enrolled, r.label]) }],
  }
}

export default function PautaView({ route, can }: { route: Route; can: (network: string) => boolean }) {
  const q = route.query
  const vista = (LEVELS.some(([l]) => l === q.vista) ? q.vista : 'campana') as Level
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const common = paramsOf(q, SHARED)
  const url = vista === 'lead' ? null : `/api/desglose?vista=${vista}&${common}`
  const { data, error } = useJson<Breakdown>(url)
  // La vista de leads no carga el desglose: la ruta se pide aparte para que el breadcrumb refleje el filtro activo.
  const leadCrumbs = useJson<{ crumbs: Crumb[] }>(vista === 'lead' ? `/api/leads?${common}&limite=1` : null)
  const crumbs = data?.crumbs ?? leadCrumbs.data?.crumbs ?? []
  const accounts = useJson<Breakdown>(q.red ? `/api/desglose?vista=cuenta&${paramsOf(q, ['periodo', 'since', 'until', 'red', 'base'])}` : null)
  const single = Boolean(q.red)
  const columns = COLUMNS.filter((c) => !c.single || single)

  const rows = useMemo(() => {
    if (!data) return []
    const term = search.trim().toLocaleLowerCase('es')
    let list = data.rows.filter((r) => !term || r.label.toLocaleLowerCase('es').includes(term))
    const col = sort && COLUMNS.find((c) => c.key === sort.key)
    if (col && sort) {
      const fixed = list.filter((r) => r.unidentified)
      list = [...list.filter((r) => !r.unidentified)].sort((a, b) => ((col.get(a) ?? -Infinity) - (col.get(b) ?? -Infinity)) * sort.dir).concat(fixed)
    }
    return list
  }, [data, search, sort])
  const option = useMemo(() => (data ? scatterOption(data.rows) : null), [data])

  const adParam = q.ad
  const panel = Boolean(adParam || q.lead)
  const place = (r: Row) => ({ red: r.network, cuenta: r.account ?? undefined })
  const drill = (r: Row) => {
    const reset = { ad: undefined, lead: undefined, pagina: undefined }
    if (vista === 'cuenta') setQuery({ ...place(r), campana: undefined, conjunto: undefined, anuncio: undefined, vista: 'campana', ...reset })
    else if (vista === 'campana') setQuery({ ...place(r), campana: r.campaignId ?? undefined, conjunto: undefined, anuncio: undefined, vista: 'conjunto', ...reset })
    else if (vista === 'conjunto') setQuery({ ...place(r), campana: r.campaignId ?? undefined, conjunto: r.adsetId ?? SIN, anuncio: undefined, vista: 'anuncio', ...reset })
    else if (r.adId) setQuery({ ad: `${r.network}:${r.adId}`, lead: undefined })
    else setQuery({ ...place(r), campana: r.campaignId ?? undefined, conjunto: r.adsetId ?? undefined, anuncio: SIN, vista: 'lead', ...reset })
  }
  const question = `¿Cómo va ${data?.crumbs.length ? `«${data.crumbs.map((c) => c.label).join(' › ')}»` : 'la pauta de todas las redes'} entre ${data?.period.since ?? ''} y ${data?.period.until ?? ''} (base ${q.base === 'evento' ? 'por evento' : 'por cohorte del lead'}) y qué conviene revisar?`
  const header = (c: Column) => {
    const active = sort?.key === c.key
    return (
      <th key={c.key} scope="col" aria-sort={active ? (sort!.dir === 1 ? 'ascending' : 'descending') : 'none'} className="px-2 py-2 text-right font-medium whitespace-nowrap" title={c.hint}>
        <button type="button" className="hover:text-foreground inline-flex items-center gap-0.5" onClick={() => setSort(active && sort!.dir === -1 ? { key: c.key, dir: 1 } : active ? null : { key: c.key, dir: -1 })}>
          {c.label}{active && (sort!.dir === 1 ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}
        </button>
      </th>
    )
  }
  const groupSpans = (['pauta', 'crm', 'rastreo'] as const).map((g) => [g, columns.filter((c) => c.group === g).length] as const).filter(([, n]) => n)
  const control = cn(inputClass, 'h-8 w-auto')

  return (
    <section className={cn('space-y-4', panel && 'lg:mr-[29rem]')}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">Red
          <select className={control} value={q.red ?? ''} onChange={(e) => setQuery({ red: e.target.value || 'todas', cuenta: undefined, campana: undefined, conjunto: undefined, anuncio: undefined, ad: undefined, lead: undefined, vista: undefined })}>
            <option value="">Todas</option>{AD_NETWORKS.filter(can).map((n) => <option key={n} value={n}>{networkNames[n]}</option>)}
          </select>
        </label>
        {q.red && accounts.data && accounts.data.rows.length > 1 && (
          <label className="flex items-center gap-2 text-sm">Cuenta
            <select className={control} value={q.cuenta ?? ''} onChange={(e) => setQuery({ cuenta: e.target.value || undefined, campana: undefined, conjunto: undefined, anuncio: undefined, ad: undefined, lead: undefined })}>
              <option value="">Todas</option>{accounts.data.rows.map((r) => <option key={r.key} value={r.account ?? ''}>{r.label}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">Nivel
          <select className={control} value={q.nivel ?? ''} onChange={(e) => setQuery({ nivel: e.target.value || undefined, programa: undefined })}>
            <option value="">Grado y posgrado</option><option value="grado">Grado</option><option value="posgrado">Posgrado</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">Programa
          <select className={control} value={q.programa ?? ''} onChange={(e) => setQuery({ programa: e.target.value || undefined })} title="Filtra solo las columnas del CRM: la pauta no se asigna a un programa.">
            <option value="">Todos</option>{PROGRAMS.filter((p: { nivel: string }) => !q.nivel || p.nivel === q.nivel).map((p: { id: string; programa: string }) => <option key={p.id} value={p.programa}>{p.programa}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">Base del CRM
          <select className={control} value={q.base ?? 'cohorte'} onChange={(e) => setQuery({ base: e.target.value === 'cohorte' ? undefined : e.target.value })}>
            <option value="cohorte">Cohorte del lead</option><option value="evento">Por evento (fecha de cada etapa)</option>
          </select>
        </label>
        {vista !== 'lead' && <input type="search" aria-label="Buscar en la tabla" placeholder="Buscar" className={cn(inputClass, 'h-8 w-40')} value={search} onChange={(e) => setSearch(e.target.value)} />}
        <a href={`#/asistente?desde=campanas&pregunta=${encodeURIComponent(question)}`} className="bg-primary text-primary-foreground ml-auto rounded-md px-3 py-1.5 text-sm font-medium">Preguntar</a>
      </div>
      <details open={route.section === 'alertas'} className="border-border bg-surface rounded-xl border">
        <summary className="text-foreground cursor-pointer px-4 py-2 text-sm font-semibold">Alertas de pauta: CPL sobre umbral y gasto sin leads</summary>
        <div className="px-4 pb-3"><AlertsView only={['cpl', 'sin_leads']} /></div>
      </details>
      <Crumbs crumbs={crumbs} vista={vista} />
      <div role="group" aria-label="Nivel de la tabla" className="flex flex-wrap gap-1">
        {LEVELS.map(([level, text]) => (
          <button key={level} type="button" aria-pressed={vista === level} onClick={() => setQuery({ vista: level, ad: undefined, lead: undefined, pagina: undefined })}
            className={cn('rounded-full border px-3 py-1 text-sm font-medium', vista === level ? 'border-primary bg-brand-soft text-primary' : 'border-border text-muted-foreground hover:bg-subtle')}>{text}</button>
        ))}
      </div>

      {vista === 'lead' ? <LeadsTable q={q} /> : <>
        {error && <p role="alert" className="text-destructive text-sm">No se pudo cargar el desglose: {error}</p>}
        {!data && !error && <p className="text-muted-foreground text-sm">Cargando…</p>}
        {data && <>
          <p className="text-muted-foreground text-xs">
            {dateRange(data.period)} · {data.base === 'evento' ? 'cada etapa del CRM por la fecha en que ocurrió' : `personas que entraron en el periodo; matrícula provisional si la cohorte tiene menos de ${data.maturityDays} días`}.
            {!single && ' Con «Todas» se ocultan los leads y el CPL de cada red: no son comparables entre redes.'}
            {q.programa && ' El programa filtra solo las columnas del CRM.'}
          </p>
          {/* Escritorio: tabla; móvil: tarjetas */}
          <div className="border-border bg-surface hidden overflow-x-auto rounded-xl border md:block">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-xs">
                <tr className="border-border border-b">
                  <th rowSpan={2} scope="col" className="bg-surface sticky left-0 z-10 min-w-52 px-3 py-2 text-left font-medium">{LEVELS.find(([l]) => l === vista)?.[1].replace(/s$/, '')}</th>
                  {groupSpans.map(([g, n]) => <th key={g} colSpan={n} scope="colgroup" className={cn('border-border px-2 py-1 text-left font-semibold tracking-wide', g !== 'pauta' && 'border-l')}>{GROUPS[g]}</th>)}
                </tr>
                <tr className="border-border border-b">{columns.map(header)}</tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-border hover:bg-subtle border-b last:border-0">
                    <th scope="row" className="bg-surface sticky left-0 z-10 px-3 py-2 text-left font-medium">
                      <button type="button" className={cn('max-w-72 text-left underline-offset-2 hover:underline', r.unidentified && 'text-muted-foreground italic')} onClick={() => drill(r)}>{r.label}</button>
                      <span className="text-muted-foreground block text-[11px] font-normal">{networkNames[r.network]}</span>
                    </th>
                    {columns.map((c) => <td key={c.key} className={cn('px-2 py-2 text-right whitespace-nowrap tabular-nums', c.key === 'leads' && 'border-border border-l', c.key === 'tracking' && 'border-border border-l text-xs')}>{r.unidentified && c.group === 'pauta' ? '·' : c.show(r)}</td>)}
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={columns.length + 1} className="text-muted-foreground px-3 py-6 text-center">Nada que mostrar con estos filtros.</td></tr>}
              </tbody>
              {rows.length > 0 && <tfoot><tr className="border-border bg-subtle border-t font-semibold">
                <th scope="row" className="bg-subtle sticky left-0 px-3 py-2 text-left">Total</th>
                {columns.map((c) => <td key={c.key} className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{c.key === 'tracking' ? '' : c.show(data.total)}</td>)}
              </tr></tfoot>}
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {rows.map((r) => (
              <li key={r.key} className="border-border bg-surface rounded-lg border p-3">
                <button type="button" className="text-left text-sm font-semibold underline-offset-2 hover:underline" onClick={() => drill(r)}>{r.label}</button>
                <p className="text-muted-foreground text-xs">{networkNames[r.network]}</p>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                  {[['Inversión', money(r.pauta.spend)], ['Calificados', count(r.crm.qualified)], ['$/calificado', money(r.crm.costPerQualified)]].map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
                </dl>
              </li>
            ))}
            {rows.length > 0 && <li className="bg-subtle rounded-lg p-3 text-xs font-semibold">Total: {money(data.total.pauta.spend)} · {count(data.total.crm.qualified)} calificados · {money(data.total.crm.costPerQualified)}</li>}
          </ul>
          <p className="text-muted-foreground text-xs">Clic en una fila para bajar al siguiente nivel; en un anuncio se abre su panel. «Sin … identificado» reúne a las personas atribuidas solo por campaña, para que los hijos sumen al padre. Matrícula rayada: cohorte provisional.</p>
          {option && (
            <Card>
              <CardHeader className="pb-0"><CardTitle className="text-base">¿Dónde la inversión rinde más calificados?</CardTitle><CardDescription>Cada punto es una fila: más abajo, menos costo por calificado; más grande, más matriculados.</CardDescription></CardHeader>
              <CardContent><EChartFrame option={option as never} height={300} /></CardContent>
            </Card>
          )}
        </>}
      </>}

      {adParam && <AdPanel adRef={adParam} q={q} onClose={() => setQuery({ ad: undefined })} />}
      {q.lead && <LeadPanel id={q.lead} onClose={() => setQuery({ lead: undefined })} />}
    </section>
  )
}
