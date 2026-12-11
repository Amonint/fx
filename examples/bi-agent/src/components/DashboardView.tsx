// Pestaña Rendimiento: todas las cifras salen de /api/overview, sin recalcular métricas en el navegador.
import { useMemo, useState } from 'react'
import { buildDualAxisLineOption, buildHorizontalBarOption } from '../lib/echarts-options.mjs'
import EChartFrame from './charts/EChartFrame'
import { inputClass } from './session'
import { Panel, showDetail } from './ui/panel'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, dateRange, money, percent } from '@/lib/format.mjs'
import type { Campaign, Match, Overview, Totals } from '@/lib/model.mjs'
import { useApi } from '@/lib/useApi'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const MATCH: Record<Match, string> = { ambos: 'Cruzada', solo_pauta: 'Sin CRM', solo_crm: 'Solo CRM' }
const network = (c: Campaign) => (c.network === 'varias' ? 'Varias redes' : c.network ? networkNames[c.network] : '—')
const MatchBadge = ({ match }: { match: Match }) => <Badge variant={match === 'ambos' ? 'secondary' : 'outline'}>{MATCH[match]}</Badge>

const narrowAxis = <T extends object>(option: T) => ({ ...option, xAxis: { type: 'value', splitNumber: 2, axisLabel: { hideOverlap: true } } })

const KPIS: [keyof Totals, string, (v: number | null) => string][] = [
  ['spend', 'Inversión', (v) => money(v)], ['platformLeads', 'Leads de la red', count], ['crmLeads', 'Leads CRM', count],
  ['enrolled', 'Matrículas', count], ['costPerCrmLead', 'Costo por lead CRM', (v) => money(v)], ['costPerEnrollment', 'Costo por matrícula', (v) => money(v)],
]
const change = (now: number | null, before: number | null) => (now === null || !before ? 'sin periodo anterior comparable' : `${now >= before ? '▲' : '▼'} ${percent(Math.abs(now - before), before)} vs. periodo anterior`)

function CampaignPanel({ campaign, query, period, onClose }: { campaign: Campaign; query: string; period: Overview['period']; onClose: () => void }) {
  const { data, error } = useApi<{ date: string; spend: number; crmLeads: number }[]>(`/api/networks-compare${query}&campaign=${encodeURIComponent(campaign.name)}`)
  const option = useMemo(() => (data?.length ? buildDualAxisLineOption(data.map((d) => ({ date: d.date, 'Inversión (US$)': Math.round(d.spend), 'Leads CRM': d.crmLeads })), 'date', ['Inversión (US$)', 'Leads CRM']) : null), [data])
  // El panel se abre sin DialogTrigger: hay que devolver el foco a mano a la campaña que lo abrió.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const question = `¿Cómo va la campaña «${campaign.name}» entre ${period.since} y ${period.until} y qué conviene revisar?`
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); opener?.focus() }} className="top-0 right-0 left-auto h-dvh max-h-dvh w-full max-w-lg translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] content-start rounded-none">
        <DialogHeader>
          <DialogTitle className="pr-6">{campaign.name}</DialogTitle>
          <DialogDescription>{network(campaign)} · {dateRange(period)} · {MATCH[campaign.match]}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {([['Inversión', money(campaign.spend)], ['CPL de la red', money(campaign.cpl)], ['Leads CRM', count(campaign.crmLeads)], ['Matrículas', count(campaign.enrolled)], ['Costo por lead CRM', money(campaign.costPerCrmLead)], ['Costo por matrícula', money(campaign.costPerEnrollment)]] as const)
            .map(([term, value]) => <div key={term}><dt className="text-muted-foreground text-xs">{term}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        <a href={`#/asistente?pregunta=${encodeURIComponent(question)}`} className="bg-primary text-primary-foreground justify-self-start rounded-md px-3 py-2 text-sm font-medium">Preguntar al asistente</a>
        <h3 className="text-sm font-medium">Tendencia diaria</h3>
        {error ? <p role="alert" className="text-destructive text-sm">{error}</p> : option ? <EChartFrame option={option as never} height={240} /> : <p className="text-muted-foreground text-sm">{data ? 'Sin datos en el periodo.' : 'Cargando…'}</p>}
        <h3 className="text-sm font-medium">Conjuntos y anuncios</h3>
        <p className="text-muted-foreground -mt-3 text-xs">El CRM solo registra la campaña: aquí no hay leads CRM ni matrículas.</p>
        {campaign.adsets.map((set) => (
          <div key={`${set.network}|${set.name}`} className="border-border rounded-lg border text-sm">
            <p className="bg-subtle flex justify-between gap-2 px-3 py-2 font-medium"><span className="min-w-0 break-words">{set.name}</span><span className="shrink-0 tabular-nums">{money(set.spend)}</span></p>
            <ul>{set.ads.map((ad) => <li key={ad.name} className="border-border flex justify-between gap-2 border-t px-3 py-1.5"><span className="min-w-0 break-words">{ad.name}</span><span className="text-muted-foreground shrink-0 tabular-nums">{money(ad.spend)} · CPL {money(ad.cpl)}</span></li>)}</ul>
          </div>
        ))}
        {!campaign.adsets.length && <p className="text-muted-foreground text-sm">Sin pauta: esta campaña solo existe en el CRM.</p>}
      </DialogContent>
    </Dialog>
  )
}

export default function DashboardView({ query, red, match }: { query: string; red?: string; match?: string }) {
  const { data, error } = useApi<Overview>(`/api/overview${query}${red ? `&red=${red}` : ''}`)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const trend = useMemo(() => (data?.trend.length ? buildDualAxisLineOption(data.trend.map((d) => ({ date: d.date, 'Inversión (US$)': Math.round(d.spend), 'Leads CRM': d.crmLeads })), 'date', ['Inversión (US$)', 'Leads CRM']) : null), [data])
  // En móvil los números del eje se montan: pocos cortes y sin etiquetas solapadas.
  const byNetwork = useMemo(() => (!red && data?.byNetwork.length ? narrowAxis(buildHorizontalBarOption([...data.byNetwork].reverse().map((n) => ({ red: n.name, 'Inversión (US$)': Math.round(n.spend) })), 'red', ['Inversión (US$)'])) : null), [data, red])

  if (error) return <p role="alert" className="text-destructive text-sm">No se pudieron cargar los datos: {error}</p>
  if (!data) return <p className="text-muted-foreground text-sm">Cargando…</p>

  const filter = match && match in MATCH ? match : undefined
  const rows = data.campaigns.filter((c) => (!filter || c.match === filter) && c.name.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')))
  const { coverage } = data
  // Sin ningún lead CRM no hay cruce: «—», no un cero que parezca mal resultado.
  const shown = (key: keyof Totals) => (!coverage.leadsTotal && (key === 'crmLeads' || key === 'enrolled') ? null : data.totals[key])
  const name = (c: Campaign) => <button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => setOpen(c.name)}>{c.name}</button>
  const selected = data.campaigns.find((c) => c.name === open)

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {KPIS.map(([key, label, show]) => (
          <Card key={key} className="relative">
            <button type="button" aria-label={`${label}: ver en la lista de campañas`} onClick={() => showDetail('campanas-lista')} className="hover:bg-subtle/40 absolute inset-0 rounded-[inherit]" />
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-xl tabular-nums sm:text-2xl">{show(shown(key))}</CardTitle>
              <p className="text-muted-foreground text-xs">{change(shown(key), data.previousTotals[key])}</p>
            </CardHeader>
          </Card>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        Cruzan con el CRM {money(coverage.spendMatched)} de {money(coverage.spendTotal)} ({percent(coverage.spendMatched, coverage.spendTotal)}). Los costos usan solo esas campañas.
        {red && data.campaigns.some((c) => c.network === 'varias') && ' Las campañas presentes en varias redes se cuentan completas.'}
      </p>
      <div className={cn('grid gap-4', byNetwork && 'lg:grid-cols-2')}>
        <Panel title="¿Cómo van la inversión y los leads?" question="Por día; los leads CRM por fecha de ingreso." option={trend} height={280} />
        {byNetwork && <Panel title="¿Dónde se invierte?" question="Inversión por red en el mismo periodo." option={byNetwork} height={280} />}
      </div>

      <Card id="campanas-lista" tabIndex={-1} className="scroll-mt-28">
        <CardHeader><CardTitle className="text-base">Campañas ({rows.length})</CardTitle><CardDescription>Toca una campaña para ver su tendencia y anuncios.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select aria-label="Cruce" className={cn(inputClass, 'h-8 w-auto')} value={filter ?? ''} onChange={(e) => setQuery({ cruce: e.target.value || undefined })}>
              <option value="">Cruce: todos</option>
              {Object.entries(MATCH).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input type="search" aria-label="Buscar campaña" placeholder="Buscar campaña" className={cn(inputClass, 'h-8 w-full sm:w-64')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {!rows.length && <p className="text-muted-foreground text-sm">Ninguna campaña cumple estos filtros.</p>}
          <ul className="space-y-2 md:hidden">
            {rows.map((c) => (
              <li key={c.name} className="border-border space-y-1 rounded-lg border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">{name(c)}<MatchBadge match={c.match} /></div>
                <p className="text-muted-foreground text-xs">{network(c)} · {money(c.spend)} · CPL {money(c.cpl)}</p>
                <p className="text-xs tabular-nums">Leads CRM {count(c.crmLeads)} · Matrículas {count(c.enrolled)} · Costo/mat. {money(c.costPerEnrollment)}</p>
              </li>
            ))}
          </ul>
          {rows.length > 0 && (
            <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow>{['Campaña', 'Red', 'Inversión', 'CPL', 'Leads CRM', 'Matrículas', 'Costo/mat.', 'Cruce'].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.name}>
                      <TableCell className="whitespace-normal">{name(c)}</TableCell>
                      <TableCell>{network(c)}</TableCell>
                      {[money(c.spend), money(c.cpl), count(c.crmLeads), count(c.enrolled), money(c.costPerEnrollment)].map((v, i) => <TableCell key={i} className="tabular-nums">{v}</TableCell>)}
                      <TableCell><MatchBadge match={c.match} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {selected && <CampaignPanel campaign={selected} query={query} period={data.period} onClose={() => setOpen(null)} />}
    </section>
  )
}
