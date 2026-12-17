import type { Route } from '@/lib/model.mjs'
import SaffraMoneyRiver from '@/components/ui/money-river'

// Demo estática del inicio: brief narrado del agente. No consulta la API ni muestra SQL.
// Cifras del día cerrado 15 dic 2026 y del cruce de los últimos 30 días que ya sirve el demo.
// Inicio usa la etiqueta neutra de conversiones.

const METRICS = [
  { label: 'Gasto total del día', value: 'US$ 2.610,74', note: '−21,1 % frente al día anterior' },
  { label: 'Contactos generados', value: '80', note: '−15,8 % frente al día anterior' },
  { label: 'Conversiones atribuidas', value: '6', note: '−14,3 % frente al día anterior' },
]

const ALERTS = [
  'CPL de US$ 19,31 en «MKT MEL 2026-1 HOMOLOGACION» (Meta Ads), sobre US$ 6,00, últimos 7 días cerrados.',
  'CPL de US$ 45,66 en «MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION» (Google Ads), sobre US$ 20,00, últimos 7 días cerrados.',
  'CPL de US$ 30,04 en «MKT MAD 2026-1 PREGRADO» (Meta Ads), sobre US$ 14,00, últimos 7 días cerrados.',
]

// Seguimientos clicables al final del brief, con el aspecto estático de las filas de Streaming Text.
const FOLLOW_UPS = [
  { label: 'Ver el tablero del periodo', href: '#/tablero' },
  { label: 'Revisar las campañas con alertas de CPL', href: '#/campanas' },
  { label: 'Ver el cruce de pauta y CRM en Datos', href: '#/datos/cruce' },
]

const SOURCE_HREF = '#/datos/fuentes'
// Chips del brief: llevan a las vistas reales del demo. Pauta en redes y Embudo y cohortes (CRM).
const PAUTA_HREF = '#/campanas/pauta'
const CRM_HREF = '#/campanas/embudo'
const CHIP = 'bg-inset text-ink-2 shadow-hairline hover:bg-hover hover:text-ink mr-1 ml-1.5 inline-flex h-4.5 translate-y-[-1px] items-center gap-1 rounded-[5px] pr-1.5 pl-1 align-middle font-mono text-[10.5px] transition-colors duration-150'

const ACTION_LINKS = ['#/campanas/pauta', '#/campanas/pauta', '#/datos/cruce', '#/datos/cruce', '#/datos/cruce']

const ACTIONS = [
  'Revisar «MKT MEL 2026-1 MAESTRIAS 1»: tiene el calificado más caro, US$ 903,65.',
  'Evaluar más presupuesto para «MKT MAD 2027-1 BUSQUEDA DERECHO», con el calificado más barato, US$ 13,36.',
  'Error de cruce: LinkedIn tiene US$ 7.259,36 invertidos en campañas sin ningún lead en el CRM.',
  'Error de cruce: TikTok tiene US$ 2.994,14 invertidos en campañas sin ningún lead en el CRM.',
  'Error de cruce: 407 contactos del CRM quedaron sin atribución a una red, en los últimos 30 días.',
]

// Flecha de retorno a la izquierda, igual que en las filas de seguimiento de Streaming Text.
function ReturnArrow({ className = '' }: { className?: string }) {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--ink-2)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={'shrink-0 ' + className}
      aria-hidden
    >
      <path d="M9 10l-5 5 5 5" />
      <path d="M20 4v7a4 4 0 0 1-4 4H4" />
    </svg>
  )
}

export default function HomeView(_props: { route: Route }) {
  return (
    <section className="w-full space-y-4">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Brief del agente</p>
          <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">
            Buenos días, este es tu cierre de pauta
          </h1>
          <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--text-note)]">
            <span>Fuente: pauta y CRM · corte del 16 dic 2026 · día cerrado 15 dic 2026</span>
          </p>
        </div>
        {/* KPIs del día en la esquina superior derecha, junto al saludo. */}
        <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[34rem]" aria-label="Indicadores del día">
          {METRICS.map((metric) => (
            <article key={metric.label} className="border-border bg-surface flex min-h-20 flex-col justify-between rounded-[4px] border px-4 py-3">
              <p className="text-muted-foreground text-xs">{metric.label}</p>
              <p className="text-foreground text-2xl font-semibold tabular-nums">{metric.value}</p>
              <p className="text-muted-foreground text-[length:var(--text-note)]">{metric.note}</p>
            </article>
          ))}
        </div>
      </header>

      <section className="border-border bg-surface rounded-[4px] border p-4" aria-label="Flujo de redes sociales a CRM y leads">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-foreground text-xs font-semibold tracking-wide uppercase">Vista rápida del sistema</h2>
          <p className="text-muted-foreground text-[length:var(--text-note)]">Redes sociales → CRM → leads · día cerrado</p>
        </div>
        <SaffraMoneyRiver />
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="grid gap-3 md:grid-cols-3">
          <article className="border-border bg-surface flex flex-col rounded-[4px] border p-5 md:col-span-2 md:row-span-3">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Lo que hizo el agente hoy</p>
            {/* Resumen del día completo desde el inicio, sin animación de escritura; el chip de fuente va dentro de la frase. */}
            <div className="text-ink mt-3 space-y-3 text-[13px] leading-relaxed sm:text-sm">
              <p>
                A corte de esta tarde, el agente cerró el 15 de diciembre y dejó el relato para la jefatura.
                Ayer se invirtieron US$ 2.610,74, un 21,1 % menos que el día anterior.
                <a href={PAUTA_HREF} className={CHIP}>
                  <span className="bg-primary inline-block size-2 rounded-[2px]" aria-hidden />
                  <span>pauta</span>
                </a>
                <a href={CRM_HREF} className={CHIP}>
                  <span className="inline-block size-2 rounded-[2px]" style={{ background: 'var(--chart-2)' }} aria-hidden />
                  <span>CRM</span>
                </a>
                Corte del 16 dic 2026, día cerrado 15 dic 2026.
              </p>
              <p>
                Las redes generaron 80 contactos, un 15,8 % menos. El CRM registró 120 contactos y se atribuyeron 6 conversiones, un 14,3 % menos que el día anterior.
              </p>
              <p>
                El costo por contacto de plataforma quedó en US$ 16,71. En lo que va del mes van US$ 44.460,91 invertidos y 1.468 contactos de plataforma.
              </p>
            </div>
            <div className="mt-5">
              <p className="text-ink-2 text-[12px] font-medium">Seguimientos</p>
              <div className="mt-0.5 flex flex-col">
                {FOLLOW_UPS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="border-line text-ink hover:bg-hover-2 -mx-1.5 flex items-center gap-2 border-b px-1.5 py-1.5 text-left text-[12.5px] transition-colors duration-100"
                  >
                    <ReturnArrow />
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
            <p className="text-muted-foreground mt-4 text-[length:var(--text-note)]">Fuente: pauta y CRM</p>
          </article>

          <section className="border-border bg-surface flex flex-col rounded-[4px] border p-4 md:row-span-3" aria-label="Acciones recomendadas">
            <h2 className="text-foreground text-xs font-semibold tracking-wide uppercase">Acciones recomendadas</h2>
            <p className="text-muted-foreground mt-1 mb-2 text-[length:var(--text-note)]">Brief de lo que conviene revisar. No se ejecuta de forma automática.</p>
            <ul className="flex flex-col">
              {ACTIONS.map((action, i) => (
                <li key={action}>
                  <a
                    href={ACTION_LINKS[i]}
                    className="border-line text-ink hover:bg-hover-2 -mx-1.5 flex items-start gap-2 border-b px-1.5 py-1.5 text-left text-[12.5px] leading-snug transition-colors duration-100"
                  >
                    <ReturnArrow className="mt-0.5" />
                    <span>{action}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-3">
          <section className="border-border bg-surface rounded-[4px] border p-3">
            <h2 className="text-foreground mb-2 text-xs font-semibold tracking-wide uppercase">Alertas</h2>
            <ul className="flex flex-col">
              {ALERTS.map((alert) => (
                <li key={alert}>
                  <a
                    href="#/campanas"
                    className="border-line text-ink hover:bg-hover-2 -mx-1.5 flex items-start gap-2 border-b px-1.5 py-1.5 text-left text-[12.5px] leading-snug transition-colors duration-100"
                  >
                    <ReturnArrow className="mt-0.5" />
                    <span><span className="text-muted-foreground text-[length:var(--text-note)]">alta</span> {alert}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-muted-foreground text-[length:var(--text-note)]"><a href={SOURCE_HREF} className="text-primary underline underline-offset-2">Fuente: hechos del periodo</a>. Atribución en Datos.</p>
        </aside>
      </div>

    </section>
  )
}
