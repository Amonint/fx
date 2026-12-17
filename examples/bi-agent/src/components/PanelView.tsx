import { useState } from 'react'
import DataStamp from './DataStamp'
import GoalsPanel from './GoalsPanel'
import EChartFrame from './charts/EChartFrame'
import { TreemapChart, type TreemapNode } from '@/components/ui/treemap-chart'
import { useUser } from './session'
import { useSources } from '@/lib/status'
import type { Route } from '@/lib/model.mjs'

// Tablero estático con cifras curadas de admisiones de una universidad en Ecuador (estilo UTPL),
// ciclo octubre 2026 – febrero 2027, corte al 15 dic 2026. No consulta la API.

const nf = (n: number) => new Intl.NumberFormat('es-EC').format(n)
const money = (n: number) => 'US$ ' + new Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
const pct = (a: number, b: number) => new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format((a / b) * 100) + ' %'

const KPIS = [
  { label: 'Inversión en pauta', value: money(199327.95), note: '+58,8 % frente al periodo anterior', href: '#/campanas/pauta' },
  { label: 'Prospectos registrados en el CRM', value: nf(8621), note: '+23,5 % frente al periodo anterior', href: '#/campanas/embudo' },
  { label: 'Postulantes', value: nf(2400), note: '27,8 % de los prospectos', href: '#/campanas/embudo' },
  { label: 'Costo por prospecto', value: money(23.12), note: 'inversión / prospectos del CRM', href: '#/campanas/pauta' },
  { label: 'Matrículas', value: nf(283), note: 'de una meta de 550 en el ciclo', href: '#/campanas/embudo' },
]

const FUNNEL = [
  ['Prospectos', 8621], ['Contactados', 6098], ['Postulantes calificados', 2400], ['Admitidos', 438], ['Matriculados', 192],
] as const

const FACULTIES = [
  { name: 'Facultad de Ciencias Económicas y Empresariales', actual: 74, goal: 140 },
  { name: 'Facultad de Ciencias Jurídicas y Políticas', actual: 52, goal: 95 },
  { name: 'Facultad de Ciencias Sociales, Educación y Humanidades', actual: 61, goal: 120 },
  { name: 'Facultad de Ingenierías y Arquitectura', actual: 58, goal: 115 },
  { name: 'Modalidad Abierta y a Distancia (posgrados)', actual: 38, goal: 80 },
]

const CAMPAIGNS = [
  { name: 'Admisiones pregrado presencial · oct 2026', channel: 'Meta Ads', leads: 1842, spend: 31250.4, enrolled: 61 },
  { name: 'Búsqueda posgrados · maestrías 2027', channel: 'Google Ads', leads: 1115, spend: 5856.35, enrolled: 30 },
  { name: 'Modalidad abierta y a distancia · nacional', channel: 'TikTok Ads', leads: 957, spend: 18760.34, enrolled: 19 },
  { name: 'Posgrados ejecutivos · profesionales', channel: 'LinkedIn Ads', leads: 252, spend: 52421.91, enrolled: 10 },
  { name: 'Captación nacional · video', channel: 'X Ads', leads: 3213, spend: 77893.7, enrolled: 42 },
]

const CHANNELS = [
  { name: 'Redes sociales (pauta)', leads: 6904, enrolled: 151 },
  { name: 'Referidos de estudiantes y alumni', leads: 812, enrolled: 24 },
  { name: 'Eventos, ferias y visitas a colegios', leads: 541, enrolled: 11 },
  { name: 'Sitio web y canales orgánicos', leads: 364, enrolled: 6 },
]

const SCHOLARSHIPS = [
  { label: 'Solicitudes de beca recibidas', value: 318 },
  { label: 'En seguimiento por admisiones', value: 124 },
  { label: 'Con documentación pendiente', value: 67 },
  { label: 'Becas aprobadas', value: 81 },
  { label: 'Solicitudes no otorgadas', value: 46 },
]

const WEEKS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9']
const ENROLLED_CUM = [18, 41, 69, 98, 132, 171, 208, 247, 283]
const GOAL_CUM = [31, 61, 92, 122, 153, 184, 214, 245, 275]

const TREEMAP: TreemapNode[] = [
  {
    label: 'Pauta en redes',
    children: [
      { label: 'Redes sociales (pauta)', value: 6904 },
    ],
  },
  {
    label: 'Captación propia',
    children: [
      { label: 'Referidos de estudiantes y alumni', value: 812 },
      { label: 'Eventos, ferias y visitas a colegios', value: 541 },
      { label: 'Sitio web y canales orgánicos', value: 364 },
    ],
  },
]

const card = 'border-border bg-surface rounded-[4px] border p-3'
const h2 = 'text-foreground mb-2 text-xs font-semibold tracking-wide uppercase'

function weekChart() {
  return {
    grid: { left: 8, right: 12, top: 28, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis' }, legend: { top: 0, data: ['Matrículas acumuladas', 'Meta prorrateada'] },
    xAxis: { type: 'category', data: WEEKS }, yAxis: { type: 'value' },
    series: [
      { name: 'Matrículas acumuladas', type: 'line', showSymbol: false, areaStyle: { opacity: 0.08 }, data: ENROLLED_CUM },
      { name: 'Meta prorrateada', type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: GOAL_CUM },
    ],
  }
}

function facultyChart() {
  return {
    grid: { left: 8, right: 24, top: 28, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis' }, legend: { top: 0, data: ['Matrículas', 'Meta'] },
    xAxis: { type: 'value' },
    yAxis: { type: 'category', inverse: true, data: FACULTIES.map((f) => f.name.replace('Facultad de ', '')) },
    series: [
      { name: 'Matrículas', type: 'bar', data: FACULTIES.map((f) => f.actual) },
      { name: 'Meta', type: 'bar', data: FACULTIES.map((f) => f.goal) },
    ],
  }
}

export default function PanelView(_props: { route: Route }) {
  const user = useUser()
  const sources = useSources()
  const [tab, setTab] = useState<'resumen' | 'facultad' | 'canal' | 'campana' | 'metas'>('resumen')
  const canEdit = user?.role !== 'viewer'
  const prospects = CHANNELS.reduce((s, c) => s + c.leads, 0)
  const enrolled = FACULTIES.reduce((s, f) => s + f.actual, 0)

  return (
    <section className="ops-console w-full space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">Admisiones: {nf(enrolled)} matrículas de 550 · inversión {money(199327.95)} (36% del presupuesto)</h1>
          <p className="text-muted-foreground mt-0.5 text-[length:var(--text-note)]">Ciclo octubre 2026 – febrero 2027. Corte al 15 dic 2026, comparado con el ciclo anterior.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setTab('metas')} className="bg-primary text-primary-foreground shrink-0 rounded-[4px] px-3 py-1.5 text-sm font-medium hover:opacity-90">
            Crear nueva meta
          </button>
        )}
      </div>

      <nav aria-label="Secciones del tablero" className="border-border flex flex-wrap gap-x-1 border-b">
        {([['resumen', 'Resumen'], ['facultad', 'Por facultad'], ['canal', 'Por canal'], ['campana', 'Por campaña'], ['metas', 'Metas']] as const).filter(([id]) => id !== 'metas' || canEdit).map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}
            className={'border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ' + (tab === id ? 'border-primary text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent')}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'metas' && canEdit ? <div className={card}><GoalsPanel /></div> : tab === 'facultad' ? <>
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className={card}>
            <h2 className={h2}>Matrículas por facultad</h2>
            <EChartFrame option={facultyChart() as never} height={280} />
          </section>
          <section className={card}>
            <h2 className={h2}>Matrículas contra la meta, por facultad</h2>
            <ul className="space-y-1">{FACULTIES.map((f) => (
              <li key={f.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[length:var(--text-body)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
                <span className="text-foreground truncate" title={f.name}>{f.name}</span>
                <span className="bg-muted relative hidden h-2 rounded-[4px] md:block"><span className="bg-primary block h-2 rounded-[4px]" style={{ width: Math.min(100, (f.actual / f.goal) * 100) + '%' }} /></span>
                <span className="ops-mono text-muted-foreground text-right text-[length:var(--text-note)] tabular-nums">{nf(f.actual)} de {nf(f.goal)}</span>
              </li>
            ))}</ul>
          </section>
        </div>
        <DataStamp sources={sources} />
      </> : tab === 'canal' ? <>
        <section className={card}>
          <h2 className={h2}>Prospectos por canal de captación</h2>
          <TreemapChart
            data={TREEMAP}
            title="Prospectos por canal de captación"
            caption="ciclo octubre 2026 – febrero 2027"
            valueLabel="Prospectos"
            height={320}
            format={(n) => nf(n)}
            ofTotalLabel="Del total"
            ofGroupLabel={(group) => `De ${group}`}
            tableLabels={{ group: 'Grupo', item: 'Canal', value: 'Prospectos', share: 'Participación', total: 'Total' }}
            className="max-w-none rounded-[4px] border-0 bg-transparent p-0 shadow-none"
          />
        </section>
        <section className={card}>
          <h2 className={h2}>Canales de captación</h2>
          <table className="ops-table">
            <thead><tr>{['Canal', 'Prospectos', 'Matrículas', 'Conversión'].map((h, i) => <th key={h} scope="col" className={i ? 'text-right' : 'text-left'}>{h}</th>)}</tr></thead>
            <tbody>{CHANNELS.map((c) => (
              <tr key={c.name}>
                <th scope="row" className="text-left font-normal">{c.name}</th>
                <td>{nf(c.leads)}</td>
                <td>{nf(c.enrolled)}</td>
                <td>{pct(c.enrolled, c.leads)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        <DataStamp sources={sources} />
      </> : tab === 'campana' ? <>
        <section className={card}>
          <h2 className={h2}>Prospectos de captación por campaña</h2>
          <table className="ops-table">
            <thead><tr>{['Campaña', 'Canal', 'Prospectos', 'Costo por prospecto', 'Matrículas'].map((h, i) => <th key={h} scope="col" className={i > 1 ? 'text-right' : 'text-left'}>{h}</th>)}</tr></thead>
            <tbody>{CAMPAIGNS.map((c) => (
              <tr key={c.name}>
                <th scope="row" className="text-left font-normal">{c.name}</th>
                <td className="text-left">{c.channel}</td>
                <td>{nf(c.leads)}</td>
                <td>{money(c.spend / c.leads)}</td>
                <td>{nf(c.enrolled)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        <DataStamp sources={sources} />
      </> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {KPIS.map((k) => (
            <a key={k.label} href={k.href} className="border-border bg-surface hover:bg-subtle block rounded-[4px] border p-4 no-underline">
              <p className="text-muted-foreground text-xs">{k.label}</p>
              <p className="text-foreground mt-1 text-2xl font-semibold tabular-nums">{k.value}</p>
              <p className="text-muted-foreground mt-1 text-[length:var(--text-note)]">{k.note}</p>
            </a>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <section className={card}>
            <h2 className={h2}>Conversión de prospecto a matrícula</h2>
            <p className="text-foreground text-3xl font-semibold tabular-nums">{pct(192, prospects)}</p>
            <p className="text-muted-foreground mt-1 text-[length:var(--text-note)]">192 matrículas de la cohorte sobre {nf(prospects)} prospectos. Admitidos que formalizaron matrícula: {pct(192, 438)}.</p>
          </section>
          <section className={card + ' lg:col-span-2'}>
            <h2 className={h2}>Matrículas acumuladas por semana</h2>
            <EChartFrame option={weekChart() as never} height={200} />
          </section>
        </div>

        <section className={card}>
          <h2 className={h2}>Embudo de admisiones</h2>
          <div className="space-y-1.5">
            {FUNNEL.map(([name, n], i) => (
              <div key={name} className="grid grid-cols-[9.5rem_minmax(0,1fr)_5rem] items-center gap-2 text-[length:var(--text-body)]">
                <span className="truncate">{name}</span>
                <span className="bg-muted h-2 rounded-[4px]"><span className="bg-primary block h-2 rounded-[4px]" style={{ width: (n / FUNNEL[0][1]) * 100 + '%' }} /></span>
                <span className="ops-mono text-right tabular-nums">{nf(n)}{i ? <span className="text-muted-foreground"> {pct(n, FUNNEL[0][1])}</span> : null}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={card}>
          <h2 className={h2}>Seguimiento de becas</h2>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {SCHOLARSHIPS.map((s) => (
              <div key={s.label} className="border-border rounded-[4px] border p-3">
                <dt className="text-muted-foreground text-[length:var(--text-note)]">{s.label}</dt>
                <dd className="text-foreground text-xl font-semibold tabular-nums">{nf(s.value)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <DataStamp sources={sources} />
      </>}
    </section>
  )
}
