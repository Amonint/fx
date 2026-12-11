import { ArrowLeft, ArrowRight } from 'lucide-react'
import DemoBadge from './DemoBadge'
import NetworkDayCard from './NetworkDayCard'
import EChartFrame from './charts/EChartFrame'
import { Button } from '@/components/ui/button'
import { ResearchReport, type ResearchReportSection } from '@/components/ui/research-report'
import { buildDualAxisLineOption } from '@/lib/echarts-options.mjs'
import type { DailyReport, Totals } from '@/lib/dailyReport'
import { count, dayLabel, money, useApi, when } from '@/lib/useApi'
import { navigate, networkNames, type Network } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const tone: Record<string, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }
const tile = 'bg-muted/60 rounded-[12px] p-3'
const STATUS: Record<string, string> = { en_ritmo: 'En ritmo', adelantado: 'Adelantada', atrasado: 'Atrasada', excedido: 'Por encima', sin_datos: 'Sin datos' }
const ROWS: [string, keyof Totals, (v: number | null) => string][] = [
  ['Inversión', 'spend', money], ['Impresiones', 'impressions', count], ['Clics', 'clicks', count], ['Leads', 'leads', count], ['CPL', 'cpl', money], ['CTR', 'ctr', (v) => (v === null ? '—' : `${v.toFixed(2)}%`)],
]

function Comparison({ headers, columns }: { headers: string[]; columns: Totals[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead><tr className="text-muted-foreground"><th className="py-2 pr-3 font-medium">Métrica</th>{headers.map((h) => <th key={h} className="px-2 py-2 text-right font-medium">{h}</th>)}</tr></thead>
        <tbody>{ROWS.map(([label, key, format]) => (
          <tr key={key} className="border-border border-t">
            <td className="text-foreground py-2 pr-3 font-medium">{label}</td>
            {columns.map((c, i) => <td key={i} className="text-foreground px-2 py-2 text-right tabular-nums">{format(c[key])}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function sections(data: DailyReport): ResearchReportSection[] {
  return [
    { id: 'redes', title: 'Rendimiento de ayer por red', content: <div className="grid gap-2 whitespace-normal sm:grid-cols-2">{data.networks.map((n) => <NetworkDayCard key={n.network} n={n} />)}</div> },
    { id: 'comparativa', title: 'Ayer frente al día anterior', content: <div className="whitespace-normal"><Comparison headers={['Día anterior', 'Ayer']} columns={[data.dayBefore, data.day]} /></div> },
    { id: 'mensual', title: 'Mes en curso frente al mismo tramo del mes anterior', content: <div className="whitespace-normal"><Comparison headers={['Mes anterior', 'Este mes']} columns={[data.lastMonth, data.month]} /></div> },
    {
      id: 'tendencia', title: 'Últimos 30 días',
      content: <div className="whitespace-normal"><EChartFrame option={buildDualAxisLineOption(data.trend.map((r) => ({ Fecha: r.date, Inversión: Math.round(r.spend), Leads: r.leads ?? 0 })), 'Fecha', ['Inversión', 'Leads']) as never} height={260} /></div>,
    },
    {
      id: 'crm', title: 'CRM y matrícula',
      content: (
        <div className="grid grid-cols-2 gap-2 whitespace-normal sm:grid-cols-4">
          {[['Leads CRM ayer', data.crm.day.leads], ['Matrículas ayer', data.crm.day.enrollments], ['Leads CRM del mes', data.crm.month.leads], ['Matrículas del mes', data.crm.month.enrollments]].map(([label, value]) => (
            <a key={label} href="#/crm" className={cn(tile, 'no-underline')}><span className="block text-xs">{label}</span><span className="text-foreground block text-xl font-medium tabular-nums">{count(value as number)}</span></a>
          ))}
        </div>
      ),
    },
    {
      id: 'campanas', title: 'Campañas por CPL (7 días)',
      content: (
        <ol className="grid gap-1 whitespace-normal">
          {data.campaigns.map((c) => <li key={`${c.network}|${c.campaign_name}`} className={cn(tile, 'flex items-center gap-3')}><span className="text-foreground flex-1 text-sm">{c.campaign_name} <span className="text-muted-foreground text-xs">{networkNames[c.network as Network]}</span></span><span className="text-muted-foreground text-xs tabular-nums">{count(c.leads)} leads</span><span className="text-foreground text-sm font-semibold tabular-nums">{money(c.cpl)}</span></li>)}
        </ol>
      ),
    },
    ...(data.goals.length ? [{
      id: 'ritmo', title: 'Ritmo contra meta',
      content: (
        <div className="grid gap-2 whitespace-normal sm:grid-cols-2">
          {data.goals.map((g) => {
            const format = g.metric === 'leads' ? count : money
            return <a key={g.id} href="#/alertas" className={cn(tile, 'no-underline')}><span className="block text-xs">{g.label}</span><span className="text-foreground block text-lg font-medium tabular-nums">{format(g.actual)} de {format(g.target)}</span><span className="block text-xs">{STATUS[g.status]} · proyección {format(g.projection)}</span></a>
          })}
        </div>
      ),
    }] : []),
    {
      id: 'alertas', title: `Alertas activas (${data.alertCount})`,
      content: (
        <div className="grid gap-2 whitespace-normal sm:grid-cols-2">
          {data.alerts.map((a) => <a key={a.id} href="#/alertas" className={cn('rounded-[12px] p-3 no-underline', tone[a.severity])}><span className="block text-[11px] font-semibold tracking-wide uppercase">{a.severity}</span><span className="text-foreground mt-1 block text-sm leading-5">{a.message}</span></a>)}
          {!data.alertCount && <p>Sin alertas activas.</p>}
        </div>
      ),
    },
    {
      id: 'recs', title: 'Recomendaciones',
      content: (
        <div className="grid gap-2 whitespace-normal">
          {data.recommendations.map((r, n) => <a key={r.text} href={r.href} className={cn(tile, 'hover:bg-muted flex items-start gap-3 no-underline')}><span className="text-primary font-semibold tabular-nums">{n + 1}</span><span className="text-foreground flex-1 text-sm leading-5">{r.text}</span><ArrowRight className="mt-0.5 size-4" /></a>)}
        </div>
      ),
    },
  ]
}

export default function DailyReportView() {
  const { data, error } = useApi<DailyReport>('/api/daily-report')
  if (!data) return <p className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>{error ?? 'Generando el informe…'}</p>
  const sources = data.networks.map((n) => ({ id: n.network, label: `Reporte de ${n.name}` }))
  return (
    <section className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/inicio')}><ArrowLeft className="size-4" />Volver a Inicio</Button>
        {data.demo && <DemoBadge />}
      </div>
      <ResearchReport
        className="w-full"
        viewportClassName="max-h-[calc(100vh-11rem)]"
        title={`Informe del día · ${dayLabel(data.today)}`}
        badge={<span className="bg-brand-soft text-primary rounded-full px-3 py-1 text-xs font-medium">Datos hasta el {data.date} · sincronizado {when(data.lastSyncedAt)}</span>}
        summaryTitle="Resumen ejecutivo"
        sourcesTitle="Reportes por red"
        summary={data.summary.join('\n\n')}
        sections={sections(data)}
        sources={sources}
        onOpenSource={(n) => navigate(`/reportes/${n}`)}
      />
    </section>
  )
}
