import { ArrowRight } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { briefing, type Severity } from '@/lib/dailyBriefing'
import { navigate, networkNames } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const sev: Record<Severity, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }

export default function HomeView() {
  const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Buenos días</h1>
          <p className="text-muted-foreground mt-1 text-sm"><span className="first-letter:uppercase inline-block">{today}</span> · tu informe rápido del día</p>
        </div>
      </div>

      <Card><CardContent className="space-y-3">
          <h2 className="text-sm font-semibold">Resumen ejecutivo del día</h2>
          <p className="text-foreground text-base font-medium">{briefing.summary[0]}</p>
          <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
            {briefing.summary.slice(1).map((t) => <li key={t}>{t}</li>)}
          </ul>
          <Button variant="outline" size="sm" onClick={() => navigate('/informe')}>Leer más<ArrowRight className="size-4" /></Button>
      </CardContent></Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {briefing.kpis.map((k) => (
          <a key={k.network} href={`#/reportes/${k.network}`} className="group block focus-visible:outline-2">
          <Card className="group-hover:bg-subtle transition-colors">
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2"><BrandLogo brand={k.network} className="size-5" /><span className="font-semibold">{networkNames[k.network]}</span><span className="text-muted-foreground ml-auto text-xs">{k.ads ? 'Ads' : 'Orgánico'}</span></div>
              <div className="grid grid-cols-2 gap-3">{k.items.map((i) => <div key={i.label}><p className="text-muted-foreground text-xs">{i.label}</p><p className="text-foreground text-xl font-semibold">{i.value}</p><p className="text-muted-foreground text-xs">{i.delta} vs. ayer</p></div>)}</div>
              <p className="text-primary flex items-center gap-1 text-xs font-medium">Ver reporte de {networkNames[k.network]}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></p>
            </CardContent>
          </Card>
          </a>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card><CardContent className="space-y-3">
          <h2 className="text-sm font-semibold">Alertas y anomalías</h2>
          {briefing.alerts.map((a) => (
            <button key={a.text} onClick={() => navigate(`/reportes/${a.network}`)} className="hover:bg-subtle flex w-full items-start gap-2 rounded-lg p-2 text-left text-sm">
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', sev[a.severity])}>{a.severity}</span><span className="flex-1">{a.text}</span>
            </button>
          ))}
        </CardContent></Card>
        <Card><CardContent className="space-y-3">
          <h2 className="text-sm font-semibold">Recomendaciones del día</h2>
          {briefing.recommendations.map((r) => (
            <button key={r.text} onClick={() => navigate(`/reportes/${r.network}`)} className="hover:bg-subtle flex w-full items-start gap-2 rounded-lg p-2 text-left text-sm">
              <span className="flex-1">{r.text}</span><ArrowRight className="text-muted-foreground mt-0.5 size-4" />
            </button>
          ))}
        </CardContent></Card>
      </div>
    </section>
  )
}
