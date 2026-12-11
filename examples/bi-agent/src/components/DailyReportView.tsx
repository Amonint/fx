import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ResearchReport, type ResearchReportSection } from '@/components/ui/research-report'
import { briefing, history, type Severity } from '@/lib/dailyBriefing'
import { navigate, networkNames, type Network } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const tone: Record<Severity, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }
const tile = 'bg-muted/60 hover:bg-muted rounded-[12px] p-3 no-underline transition-colors'
const sources = (Object.keys(networkNames) as Network[]).filter((n) => briefing.kpis.some((k) => k.network === n)).map((n) => ({ id: n, label: `Reporte de ${networkNames[n]}` }))

const sections: ResearchReportSection[] = [
  {
    id: 'redes',
    title: 'Rendimiento de ayer por red',
    content: (
      <div className="grid grid-cols-2 gap-2 whitespace-normal">
        {briefing.kpis.flatMap((k) => k.items.map((i) => (
          <a key={k.network + i.label} href={`#/reportes/${k.network}`} className={tile}>
            <span className="block text-xs leading-4">{networkNames[k.network]} · {i.label}</span>
            <span className="text-foreground block text-xl font-medium tabular-nums">{i.value}</span>
            <span className="block text-xs leading-4">{i.delta} vs. ayer</span>
          </a>
        )))}
      </div>
    ),
  },
  {
    id: 'mensual',
    title: 'Comparativa con meses anteriores',
    content: (
      <div className="space-y-4 whitespace-normal">
        <p>Noviembre lleva 22 días. Frente al mismo tramo de octubre, la eficiencia mejora en casi todas las métricas, aunque el volumen de alcance es algo menor.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-xs">
            <thead><tr className="text-muted-foreground"><th className="py-2 pr-3 font-medium">Métrica</th>{history.months.map((m) => <th key={m} className="px-2 py-2 text-right font-medium">{m}</th>)}</tr></thead>
            <tbody>{history.table.map((r) => (
              <tr key={r[0]} className="border-border border-t">
                <td className="text-foreground py-2 pr-3 font-medium">{r[0]}<span className="text-muted-foreground block font-normal">{r[5]}</span></td>
                {r.slice(1, 5).map((v, i) => <td key={i} className={cn('px-2 py-2 text-right tabular-nums', i === 3 && 'text-foreground font-semibold')}>{v}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: 'otras',
    title: 'Otras variables a vigilar',
    content: (
      <div className="grid grid-cols-2 gap-2 whitespace-normal">
        {history.other.map((o) => (
          <div key={o.label} className="bg-muted/60 rounded-[12px] p-3">
            <span className="block text-xs leading-4">{o.label}</span>
            <span className="text-foreground block text-xl font-medium tabular-nums">{o.value}</span>
            <span className="block text-xs leading-4">{o.note}</span>
          </div>
        ))}
      </div>
    ),
  },
  { id: 'hist', title: 'Lo que enseña el histórico', content: <p>Cuatro patrones de los últimos meses que condicionan lo que conviene hacer hoy.</p> },
  ...history.insights.map((i, n): ResearchReportSection => ({ id: `ins-${n}`, title: i.title, level: 3, content: <p>{i.text}</p> })),
  {
    id: 'alertas',
    title: 'Alertas y anomalías',
    content: (
      <div className="grid gap-2 whitespace-normal sm:grid-cols-3">
        {briefing.alerts.map((a) => (
          <a key={a.text} href={`#/reportes/${a.network}`} className={cn('rounded-[12px] p-3 no-underline', tone[a.severity])}>
            <span className="block text-[11px] font-semibold tracking-wide uppercase">{a.severity} · {networkNames[a.network]}</span>
            <span className="text-foreground mt-1 block text-sm leading-5">{a.text}</span>
          </a>
        ))}
      </div>
    ),
  },
  {
    id: 'riesgos',
    title: 'Riesgos y oportunidades',
    content: (
      <div className="grid gap-2 whitespace-normal sm:grid-cols-2">
        <div className="bg-danger-soft rounded-[12px] p-3"><span className="text-destructive block text-[11px] font-semibold tracking-wide uppercase">Riesgos</span><ul className="text-foreground mt-1 list-disc space-y-1.5 pl-4 text-sm leading-5">{history.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>
        <div className="bg-brand-soft rounded-[12px] p-3"><span className="text-primary block text-[11px] font-semibold tracking-wide uppercase">Oportunidades</span><ul className="text-foreground mt-1 list-disc space-y-1.5 pl-4 text-sm leading-5">{history.opportunities.map((r) => <li key={r}>{r}</li>)}</ul></div>
      </div>
    ),
  },
  {
    id: 'recs',
    title: 'Recomendaciones con base en el pasado',
    content: (
      <div className="grid gap-2 whitespace-normal">
        {[...briefing.recommendations, ...history.pastRecs].map((r, n) => (
          <a key={r.text} href={`#/reportes/${r.network}`} className={cn(tile, 'flex items-start gap-3')}>
            <span className="text-primary font-semibold tabular-nums">{n + 1}</span>
            <span className="text-foreground flex-1 text-sm leading-5">{r.text}</span>
            <ArrowRight className="mt-0.5 size-4" />
          </a>
        ))}
      </div>
    ),
  },
  { id: 'pronostico', title: 'Pronóstico de cierre de mes', content: <p>{history.forecast}</p> },
]

export default function DailyReportView() {
  const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <section className="w-full space-y-4">
      <Button variant="ghost" size="sm" onClick={() => navigate('/inicio')}><ArrowLeft className="size-4" />Volver a Inicio</Button>
      <ResearchReport
        className="w-full"
        viewportClassName="max-h-[calc(100vh-11rem)]"
        title={`Informe del día · ${today}`}
        badge={<span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">Actualizado hoy</span>}
        summaryTitle="Resumen ejecutivo"
        sourcesTitle="Reportes por red"
        summary={briefing.summary.join('\n\n')}
        sections={sections}
        sources={sources}
        onOpenSource={(n) => navigate(`/reportes/${n}`)}
      />
    </section>
  )
}
