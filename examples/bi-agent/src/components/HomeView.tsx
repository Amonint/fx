import type { ReactNode } from 'react'
import AlertsView from './AlertsView'
import DataStamp from './DataStamp'
import { SectionNav } from './ui/panel'
import { periodQuery, type Route } from '@/lib/model.mjs'
import { shortDate } from '@/lib/format.mjs'
import { useSources } from '@/lib/status'
import { useJson } from '@/lib/useApi'
import type { DailyReport } from '@/lib/dailyReport'

type Facts = {
  facts: { id: string; type: string; title: string; query: string; numbers: Record<string, number | null>; networks?: string[] }[]
  alerts: { key?: string; message: string; severity: string; network: string }[]
  quiet: string[]
  labels: { final: { plural: string }; stages: Record<string, string> }
}

type Briefing = { briefing: string; paragraphs: string[]; date: string }

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-[4px] border p-3">
      <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">{title}</h2>
      {children}
    </section>
  )
}

export default function HomeView({ route }: { route: Route }) {
  const sources = useSources()
  const query = periodQuery(route.query)
  const facts = useJson<Facts>(`/api/facts${query}`)
  const report = useJson<DailyReport>(`/api/daily-report${query}`)
  const briefing = useJson<Briefing>(route.section === 'alertas' || route.section === 'acciones' ? null : `/api/briefing${query}`)
  const tab = route.section === 'alertas' || route.section === 'acciones' ? route.section : 'resumen'
  const f = facts.data
  const r = report.data
  const paragraphs = briefing.data?.paragraphs?.length ? briefing.data.paragraphs : r?.summary
  const actions = (r?.recommendations ?? []).slice(0, 5)
  const items = [
    { href: '#/inicio', label: 'Resumen', active: tab === 'resumen' },
    { href: '#/inicio/alertas', label: `Alertas${f?.alerts.length ? ` ${f.alerts.length}` : ''}`, active: tab === 'alertas' },
    { href: '#/inicio/acciones', label: 'Acciones', active: tab === 'acciones' },
  ]

  return (
    <section className="ops-console w-full space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">Inicio</h1>
          <p className="text-muted-foreground mt-0.5 text-[length:var(--text-note)]">Pauta y CRM · día cerrado{r?.date ? ` · ${shortDate(r.date)}` : ''}</p>
        </div>
      </div>
      <SectionNav label="Inicio" items={items} />
      <DataStamp sources={sources} />
      {(facts.error || report.error) && <p role="alert" className="text-destructive text-sm">{facts.error ?? report.error}</p>}

      {tab === 'alertas' && <AlertsView />}
      {tab === 'acciones' && (
        <Block title="Acciones">
          <p className="text-muted-foreground mb-2 text-[length:var(--text-note)]">No se ejecutan de forma automática.</p>
          {!actions.length && <p className="text-muted-foreground text-[length:var(--text-body)]">Sin acciones en este cierre.</p>}
          <ol className="list-decimal space-y-1.5 pl-5 text-[length:var(--text-body)]">{actions.map((a) => (
            <li key={a.text}><a className="text-primary underline" href={a.href}>{a.text}</a></li>
          ))}</ol>
        </Block>
      )}
      {tab === 'resumen' && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="space-y-3">
            <Block title="Resumen del día">
              {!paragraphs?.length && !briefing.error && <p className="text-muted-foreground text-[length:var(--text-body)]">Cargando el briefing…</p>}
              {paragraphs?.map((line) => <p key={line} className="text-foreground mb-2 text-[length:var(--text-body)] last:mb-0">{line}</p>)}
            </Block>
            <Block title="Hechos">
              <ul className="space-y-1.5 text-[length:var(--text-body)]">{f?.facts.filter((x) => x.type !== 'quiet' && x.type !== 'alert').map((x) => (
                <li key={x.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{x.title}</span>
                  <span className="ops-mono text-muted-foreground text-[length:var(--text-note)]">{x.query}</span>
                </li>
              ))}</ul>
            </Block>
            <Block title="Sin movimiento material">
              <p className="text-muted-foreground text-[length:var(--text-body)]">{f?.quiet.length ? f.quiet.join(' · ') : 'Sin canales en silencio, o aún no hay datos.'}</p>
            </Block>
          </div>
          <div className="space-y-3">
            <Block title="Alertas">
              {!f?.alerts.length && <p className="text-muted-foreground text-[length:var(--text-body)]">Sin alertas activas.</p>}
              <ul className="space-y-1.5 text-[length:var(--text-body)]">{f?.alerts.map((a) => (
                <li key={a.key ?? a.message}><span className="text-muted-foreground ops-mono text-[length:var(--text-note)]">{a.severity}</span> {a.message}</li>
              ))}</ul>
            </Block>
            <p className="text-muted-foreground text-[length:var(--text-note)]">Fuente: hechos del periodo. Atribución en Datos.</p>
          </div>
        </div>
      )}
    </section>
  )
}
