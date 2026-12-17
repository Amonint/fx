import { useState } from 'react'
import { SectionNav } from './ui/panel'
import { INFORMES_SECTIONS } from '@/lib/model.mjs'
import type { Route } from '@/lib/model.mjs'

// Informes de demostración ya redactados para la jefatura, con cifras estáticas de pauta y CRM
// de admisiones (estilo UTPL). Texto completo desde el inicio, sin animación de escritura.

type Report = { id: string; period: string; title: string; range: string; paragraphs: string[]; chips: string[] }

const REPORTS: Report[] = [
  {
    id: 'diario', period: 'Diario', title: 'Cierre diario de pauta y CRM · 15 dic 2026', range: 'Día cerrado 15 dic 2026',
    paragraphs: [
      'El 15 de diciembre la inversión en pauta fue de US$ 2.610,74, un 21,1 % menos que el día anterior. Las plataformas reportaron 80 contactos y el CRM registró 120 prospectos.',
      'Se atribuyeron 6 matrículas en el día. Facebook aportó 24 contactos, TikTok 28, Google Ads 16, Instagram 9 y Messenger 3; LinkedIn no registró contactos.',
      'Para la jefatura: revisar el CPL de las campañas de homologación en Meta Ads y el gasto de LinkedIn y TikTok sin prospectos atribuidos en el CRM.',
    ],
    chips: ['Pauta', 'CRM'],
  },
  {
    id: 'semanal', period: 'Semanal', title: 'Informe semanal de admisiones · 9 al 15 dic 2026', range: 'Semana del 9 al 15 dic 2026',
    paragraphs: [
      'En la semana ingresaron 1.036 prospectos al CRM y se formalizaron 34 matrículas. La inversión semanal fue de US$ 21.480,15, con un costo por prospecto de US$ 20,73.',
      'Meta Ads y Google Ads concentraron el 62 % de los prospectos calificados. Los referidos de estudiantes aportaron 97 prospectos, con la mejor conversión a matrícula.',
      'Quedan 67 solicitudes de beca con documentación pendiente; admisiones propone cerrar el seguimiento antes del viernes.',
    ],
    chips: ['Pauta', 'CRM', 'Becas'],
  },
  {
    id: 'mensual', period: 'Mensual', title: 'Informe mensual de admisiones · noviembre 2026', range: '1 al 30 nov 2026',
    paragraphs: [
      'Noviembre cerró con 4.215 prospectos, 1.180 postulantes calificados y 118 matrículas, frente a una meta mensual de 160.',
      'La Facultad de Ciencias Económicas y Empresariales lideró las matrículas del mes; la Modalidad Abierta y a Distancia quedó por debajo de lo esperado a la fecha.',
      'El costo por matrícula del mes fue de US$ 812,40. Se recomienda redistribuir presupuesto desde LinkedIn hacia Meta Ads y Google Ads.',
    ],
    chips: ['Pauta', 'CRM'],
  },
  {
    id: 'semestral', period: 'Semestral', title: 'Informe semestral de admisiones · ciclo abril – septiembre 2026', range: 'Ciclo abril – septiembre 2026',
    paragraphs: [
      'El ciclo cerró con 21.940 prospectos y 1.284 matrículas, un 96 % de la meta semestral de 1.340.',
      'Las redes sociales aportaron el 79 % de los prospectos; referidos, eventos y ferias de colegios aportaron el 21 % restante, con mayor conversión a matrícula.',
      'Se aprobaron 402 becas en el semestre. La conversión de prospecto a matrícula fue de 5,9 %.',
    ],
    chips: ['Pauta', 'CRM', 'Becas'],
  },
  {
    id: 'anual', period: 'Anual', title: 'Informe anual de admisiones · 2026', range: 'Enero – diciembre 2026 (corte 15 dic)',
    paragraphs: [
      'En 2026 se registraron 43.870 prospectos y 2.615 matrículas, con una inversión acumulada en pauta de US$ 1.184.260,00.',
      'La Facultad de Ciencias Sociales, Educación y Humanidades y la Facultad de Ingenierías y Arquitectura explican el mayor crecimiento anual de matrículas.',
      'Para 2027 se propone sostener la captación por referidos y eventos, y fijar metas de matrícula por facultad desde el inicio del ciclo.',
    ],
    chips: ['Pauta', 'CRM'],
  },
]

export function InformesNav({ current }: { current: 'biblioteca' | 'plantillas' | 'programados' }) {
  return (
    <SectionNav label="Informes" items={INFORMES_SECTIONS.map((item) => ({
      href: item.href, label: item.label, active: current === item.id,
    }))} />
  )
}

export default function InformesView(_props: { route: Route }) {
  const [sent, setSent] = useState<Record<string, boolean>>({})
  return (
    <section className="w-full space-y-4">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
        <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">Informes</h1>
        <p className="text-muted-foreground mt-1 text-sm">Informes de pauta y CRM de admisiones ya redactados para la jefatura.</p>
      </div>
      <InformesNav current="biblioteca" />
      <div className="grid gap-3 xl:grid-cols-2">
        {REPORTS.map((r) => (
          <article key={r.id} className="border-border bg-surface flex flex-col rounded-[4px] border p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{r.period}</p>
              <p className="text-muted-foreground text-[length:var(--text-note)]">{r.range}</p>
            </div>
            <h2 className="text-foreground mt-1 text-base font-semibold">{r.title}</h2>
            <div className="text-ink mt-3 space-y-2 text-[13px] leading-relaxed">
              {r.paragraphs.map((t, i) => (
                <p key={t}>
                  {t}
                  {i === 0 && r.chips.map((c) => (
                    <span key={c} className="bg-inset text-ink-2 shadow-hairline mr-1 ml-1.5 inline-flex h-4.5 translate-y-[-1px] items-center gap-1 rounded-[5px] pr-1.5 pl-1 align-middle font-mono text-[10.5px]">
                      <span className="bg-primary inline-block size-2 rounded-[2px]" aria-hidden />
                      {c}
                    </span>
                  ))}
                </p>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button type="button" onClick={() => setSent((s) => ({ ...s, [r.id]: true }))}
                className="bg-primary text-primary-foreground rounded-[4px] px-3 py-1.5 text-sm font-medium hover:opacity-90">
                Enviar
              </button>
              {sent[r.id] && <span role="status" className="text-muted-foreground text-[length:var(--text-note)]">Marcado para envío a la jefatura (demostración, no se envía correo).</span>}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
