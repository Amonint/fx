import AlertsView from './AlertsView'
import DailyReportView from './DailyReportView'
import HomeView from './HomeView'
import { PeriodPending, SectionNav } from './ui/panel'
import type { Route } from '@/lib/model.mjs'

export default function PanelView({ route }: { route: Route }) {
  const section = route.section === 'informe' || route.section === 'alertas' ? route.section : undefined
  return (
    <>
      <PeriodPending />
      <SectionNav label="Secciones del Panel" items={[[undefined, 'Resumen'], ['informe', 'Informe del día'], ['alertas', 'Alertas y metas']].map(([key, label]) => ({ href: key ? `#/panel/${key}` : '#/panel', label: label!, active: section === key }))} />
      {section === 'informe' ? <DailyReportView /> : section === 'alertas' ? <AlertsView /> : <HomeView />}
    </>
  )
}
