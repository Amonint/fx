import type { Route } from '@/lib/model.mjs'

// Demo estática del inicio: brief narrado del agente. No consulta la API ni muestra SQL.
// Cifras del día cerrado 15 dic 2026 y del cruce de los últimos 30 días que ya sirve el demo.
// Inicio usa la etiqueta neutra de conversiones.

const METRICS = [
  { label: 'Gasto total del día', value: 'US$ 2.610,74', note: '−21,1 % frente al día anterior' },
  { label: 'Contactos generados', value: '80', note: '−15,8 % frente al día anterior' },
  { label: 'Conversiones atribuidas', value: '6', note: '−14,3 % frente al día anterior' },
]

const FUNNEL = [
  { stage: 'Redes sociales', value: '80', detail: 'contactos reportados por las plataformas', width: '100%' },
  { stage: 'CRM', value: '120', detail: 'contactos registrados en el CRM', width: '72%' },
  { stage: 'Leads', value: '6', detail: 'conversiones atribuidas', width: '28%' },
]

const ALERTS = [
  'CPL de US$ 19,31 en «MKT MEL 2026-1 HOMOLOGACION» (Meta Ads), sobre US$ 6,00, últimos 7 días cerrados.',
  'CPL de US$ 45,66 en «MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION» (Google Ads), sobre US$ 20,00, últimos 7 días cerrados.',
  'CPL de US$ 30,04 en «MKT MAD 2026-1 PREGRADO» (Meta Ads), sobre US$ 14,00, últimos 7 días cerrados.',
]

const ACTIONS = [
  'Revisar «MKT MEL 2026-1 MAESTRIAS 1»: tiene el calificado más caro, US$ 903,65.',
  'Evaluar más presupuesto para «MKT MAD 2027-1 BUSQUEDA DERECHO», con el calificado más barato, US$ 13,36.',
  'Error de cruce: LinkedIn tiene US$ 7.259,36 invertidos en campañas sin ningún lead en el CRM.',
  'Error de cruce: TikTok tiene US$ 2.994,14 invertidos en campañas sin ningún lead en el CRM.',
  'Error de cruce: 407 contactos del CRM quedaron sin atribución a una red, en los últimos 30 días.',
]

export default function HomeView(_props: { route: Route }) {
  return (
    <section className="w-full space-y-4">
      <header className="space-y-2">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Brief del agente</p>
        <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">
          Buenos días, este es tu cierre de pauta
        </h1>
        <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--text-note)]">
          <span>Actualizado hace minutos</span>
          <span>Fuente: pauta y CRM · corte del 16 dic 2026 · día cerrado 15 dic 2026</span>
        </p>
      </header>

      <section className="border-border bg-surface rounded-[4px] border p-4" aria-label="Flujo de redes sociales a CRM y leads">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-foreground text-xs font-semibold tracking-wide uppercase">Vista rápida del sistema</h2>
          <p className="text-muted-foreground text-[length:var(--text-note)]">Redes sociales → CRM → leads · día cerrado</p>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {FUNNEL.map((step) => (
            <li key={step.stage} className="space-y-2">
              <p className="text-muted-foreground text-xs">{step.stage}</p>
              <div className="bg-subtle h-3 rounded-[4px]">
                <div className="bg-primary h-3 rounded-[4px]" style={{ width: step.width }} />
              </div>
              <p className="text-foreground text-2xl font-semibold tabular-nums">{step.value}</p>
              <p className="text-muted-foreground text-[length:var(--text-note)]">{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="grid gap-3 md:grid-cols-3">
          <article className="border-border bg-surface flex flex-col justify-between rounded-[4px] border p-5 md:col-span-2 md:row-span-3">
            <div>
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Lo que hizo el agente hoy</p>
              <div className="text-foreground mt-3 space-y-3 text-[length:var(--text-body)] leading-relaxed">
                <p>
                  A corte de esta tarde, el agente cerró el 15 de diciembre y dejó el relato para la jefatura.
                  Ayer se invirtieron US$ 2.610,74, un 21,1 % menos que el día anterior.
                </p>
                <p>
                  Las redes generaron 80 contactos, un 15,8 % menos. El CRM registró 120 contactos y se atribuyeron 6 conversiones, un 14,3 % menos que el día anterior.
                </p>
                <p>
                  El costo por contacto de plataforma quedó en US$ 16,71. En lo que va del mes van US$ 44.460,91 invertidos y 1.468 contactos de plataforma.
                </p>
              </div>
            </div>
            <p className="text-muted-foreground mt-6 text-[length:var(--text-note)]">
              Generado por el agente · actualizado hace minutos · fuente: pauta y CRM
            </p>
          </article>

          {METRICS.map((metric) => (
            <article key={metric.label} className="border-border bg-surface flex min-h-28 flex-col justify-between rounded-[4px] border p-4">
              <p className="text-muted-foreground text-xs">{metric.label}</p>
              <p className="text-foreground text-2xl font-semibold tabular-nums">{metric.value}</p>
              <p className="text-muted-foreground text-[length:var(--text-note)]">{metric.note}</p>
            </article>
          ))}
        </div>

        <aside className="space-y-3">
          <section className="border-border bg-surface rounded-[4px] border p-3">
            <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">Alertas</h2>
            <ul className="space-y-1.5 text-[length:var(--text-body)]">
              {ALERTS.map((alert) => (
                <li key={alert}>
                  <span className="text-muted-foreground text-[length:var(--text-note)]">alta</span> {alert}
                </li>
              ))}
            </ul>
          </section>
          <p className="text-muted-foreground text-[length:var(--text-note)]">Fuente: hechos del periodo. Atribución en Datos.</p>
        </aside>
      </div>

      <section className="border-border bg-surface rounded-[4px] border p-4">
        <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">Acciones recomendadas</h2>
        <p className="text-muted-foreground mb-3 text-[length:var(--text-note)]">Brief de lo que conviene revisar. No se ejecuta de forma automática.</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-[length:var(--text-body)]">
          {ACTIONS.map((action) => <li key={action}>{action}</li>)}
        </ol>
      </section>
    </section>
  )
}
