import { ArrowRight } from 'lucide-react'
import DemoBadge from './DemoBadge'
import NetworkDayCard from './NetworkDayCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { DailyReport } from '@/lib/dailyReport'
import { dayLabel, useApi, when } from '@/lib/useApi'
import { navigate } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const tone: Record<string, string> = { alta: 'bg-danger-soft text-destructive', media: 'bg-amber-soft text-foreground', info: 'bg-brand-soft text-primary' }

export default function HomeView() {
  const { data, error } = useApi<DailyReport>('/api/daily-report')
  if (!data) return <p className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>{error ?? 'Preparando el informe del día…'}</p>
  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Buenos días</h1>
          <p className="text-muted-foreground mt-1 text-sm"><span className="inline-block first-letter:uppercase">{dayLabel(data.today)}</span> · datos del {data.date} · última sincronización {when(data.lastSyncedAt)}</p>
        </div>
        {data.demo && <DemoBadge />}
      </div>

      <Card><CardContent className="space-y-3">
        <h2 className="text-foreground text-sm font-semibold">Resumen ejecutivo del día</h2>
        <p className="text-foreground text-base font-medium">{data.summary[0]}</p>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">{data.summary.slice(1).map((t) => <li key={t}>{t}</li>)}</ul>
        <Button variant="outline" size="sm" onClick={() => navigate('/informe')}>Leer más<ArrowRight className="size-4" /></Button>
      </CardContent></Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{data.networks.map((n) => <NetworkDayCard key={n.network} n={n} />)}
        {data.instagram && <NetworkDayCard n={{ ...data.instagram, network: 'instagram', name: 'Instagram (orgánico)' }} />}</div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card><CardContent className="space-y-3">
          <h2 className="text-foreground text-sm font-semibold">Alertas activas ({data.alertCount})</h2>
          {data.alerts.slice(0, 5).map((a) => (
            <button key={a.id} onClick={() => navigate('/alertas')} className="hover:bg-subtle flex w-full items-start gap-2 rounded-lg p-2 text-left text-sm">
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', tone[a.severity])}>{a.severity}</span><span className="text-foreground flex-1">{a.message}</span>
            </button>
          ))}
          {!data.alertCount && <p className="text-muted-foreground text-sm">Sin alertas activas.</p>}
        </CardContent></Card>
        <Card><CardContent className="space-y-3">
          <h2 className="text-foreground text-sm font-semibold">Recomendaciones del día</h2>
          {data.recommendations.map((r) => (
            <a key={r.text} href={r.href} className="hover:bg-subtle flex w-full items-start gap-2 rounded-lg p-2 text-sm no-underline">
              <span className="text-foreground flex-1">{r.text}</span><ArrowRight className="text-muted-foreground mt-0.5 size-4" />
            </a>
          ))}
          {!data.recommendations.length && <p className="text-muted-foreground text-sm">Nada que recomendar hoy.</p>}
        </CardContent></Card>
      </div>
    </section>
  )
}
