import type { Route } from '@/lib/model.mjs'

// Demo estática del inicio AI-first. No consulta la API ni muestra SQL.
// Las cifras son las del día cerrado 15 dic 2026 que ya sirve el demo.
// «Conversiones» es la etiqueta neutra del tenant: Inicio no nombra el rubro.

const METRICS = [
  { label: 'Gasto total del día', value: 'US$ 2.610,74', note: '−21,1 % frente al día anterior' },
  { label: 'Contactos generados', value: '80', note: '−15,8 % frente al día anterior' },
  { label: 'Conversiones atribuidas', value: '6', note: '−14,3 % frente al día anterior' },
]

const TIMELINE = [
  { time: '07:10', text: 'Cerró el 15 de diciembre y reunió la inversión de pauta.' },
  { time: '07:18', text: 'Cruzó el gasto con los contactos y las conversiones del CRM.' },
  { time: '07:24', text: 'Dejó lista la recomendación del cierre para la jefatura.' },
]

export default function HomeView(_props: { route: Route }) {
  return (
    <section className="w-full space-y-4">
      <header className="space-y-2">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Generado por el agente</p>
        <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">
          Buenos días, este es tu cierre de pauta
        </h1>
        <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--text-note)]">
          <span>Actualizado hace minutos</span>
          <span>Fuente: pauta y CRM · día cerrado 15 dic 2026</span>
        </p>
      </header>

      <div className="grid gap-3 md:grid-cols-3">
        <article className="border-border bg-surface flex flex-col justify-between rounded-[4px] border p-5 md:col-span-2 md:row-span-3">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Recomendación del agente</p>
            <h2 className="text-foreground mt-3 text-xl font-semibold tracking-tight">
              «MKT MAD 2027-1 BUSQUEDA DERECHO» logra el calificado más barato
            </h2>
            <p className="text-foreground mt-3 max-w-2xl text-[length:var(--text-body)] leading-relaxed">
              El costo por calificado de esa campaña es US$ 13,36. El agente propone evaluar darle más presupuesto en el siguiente cierre.
            </p>
          </div>
          <p className="text-muted-foreground mt-6 text-[length:var(--text-note)]">
            Fuente: cierre de pauta y CRM · actualizado hace minutos
          </p>
        </article>

        {METRICS.map((metric) => (
          <article key={metric.label} className="border-border bg-surface flex aspect-square flex-col justify-between rounded-[4px] border p-4 md:aspect-auto md:min-h-28">
            <p className="text-muted-foreground text-xs">{metric.label}</p>
            <p className="text-foreground text-2xl font-semibold tabular-nums">{metric.value}</p>
            <p className="text-muted-foreground text-[length:var(--text-note)]">{metric.note}</p>
          </article>
        ))}
      </div>

      <section className="border-border bg-surface rounded-[4px] border p-4">
        <h2 className="text-foreground mb-3 text-xs font-semibold tracking-wide uppercase">Lo que el agente resolvió hoy</h2>
        <ol className="space-y-3">
          {TIMELINE.map((item) => (
            <li key={item.time} className="grid grid-cols-[3.5rem_1fr] gap-3 text-[length:var(--text-body)]">
              <span className="text-muted-foreground tabular-nums">{item.time}</span>
              <span className="text-foreground">{item.text}</span>
            </li>
          ))}
        </ol>
      </section>
    </section>
  )
}
