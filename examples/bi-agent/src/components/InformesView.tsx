import { SectionNav } from './ui/panel'
import { Card, CardContent } from '@/components/ui/card'
import { INFORMES_SECTIONS, periodQuery, type Route } from '@/lib/model.mjs'
import { useJson } from '@/lib/useApi'
import type { DailyReport } from '@/lib/dailyReport'

export function InformesNav({ current }: { current: 'biblioteca' | 'plantillas' | 'programados' }) {
  return (
    <SectionNav label="Informes" items={INFORMES_SECTIONS.map((item) => ({
      href: item.href, label: item.label, active: current === item.id,
    }))} />
  )
}

export default function InformesView({ route }: { route: Route }) {
  const report = useJson<DailyReport>(`/api/daily-report${periodQuery(route.query)}`)
  const templates = useJson<{ templates: { id: string; name: string; description: string; network: string }[] }>('/api/templates')
  const r = report.data
  const saved = templates.data?.templates ?? []

  return (
    <section className="w-full space-y-4">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
        <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">Biblioteca</h1>
        <p className="text-muted-foreground mt-1 text-sm">Informe del último día cerrado. Las cifras salen de pauta y CRM; no se editan aquí.</p>
      </div>
      <InformesNav current="biblioteca" />
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card><CardContent className="space-y-2 text-sm">
            <p className="font-medium">Diario · {r?.date ?? '…'}</p>
            <p className="text-muted-foreground">Corresponde al último día cerrado en America/Guayaquil. Semanal y mensual se arman desde una plantilla.</p>
            <a href="#/informes/plantillas" className="text-primary text-sm underline">Ver plantillas</a>
          </CardContent></Card>
          <Card><CardContent className="space-y-2 text-sm">
            <p className="font-medium">Guardados</p>
            {!saved.length && !templates.error && <p className="text-muted-foreground">Sin plantillas todavía.</p>}
            {templates.error && <p role="alert" className="text-destructive">{templates.error}</p>}
            <ul className="space-y-1">{saved.map((t) => (
              <li key={t.id}><a className="text-primary underline" href={`#/informes/plantillas/${t.id}`}>{t.name}</a></li>
            ))}</ul>
          </CardContent></Card>
        </div>
        <Card><CardContent className="space-y-3">
          <h2 className="text-foreground text-sm font-semibold">Informe del día cerrado</h2>
          {report.error && <p role="alert" className="text-destructive text-sm">{report.error}</p>}
          {r?.summary.map((line) => <p key={line} className="text-sm">{line}</p>)}
          <h3 className="text-foreground text-sm font-semibold">Recomendaciones</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">{r?.recommendations.map((a) => <li key={a.text}>{a.text}</li>)}</ul>
        </CardContent></Card>
      </div>
    </section>
  )
}
