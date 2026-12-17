import AlertsView from './AlertsView'
import AssistantView from './AssistantView'
import CampaignsView from './CampaignsView'
import DataView from './DataView'
import HomeView from './HomeView'
import InformesView from './InformesView'
import MobileNav from './MobileNav'
import SchedulesView from './SchedulesView'
import TemplatesView from './TemplatesView'
import OrganicView from './OrganicView'
import PanelView from './PanelView'
import SettingsView from './SettingsView'
import Sidebar from './Sidebar'
import SourceBanner from './SourceBanner'
import Topbar from './Topbar'
import { useUser } from './session'
import { blockedReason, NETWORK_NAMES } from '@/lib/model.mjs'
import { hasProblem, useSources } from '@/lib/status'
import { setQuery, useHashRoute } from '@/lib/useHashRoute'

const MAIN_BASE = 'w-full flex-1 px-4 pt-6 pb-20 md:px-6 md:pb-6'

export default function AppShell() {
  const hashRoute = useHashRoute()
  const user = useUser()
  const sources = useSources()
  // Con el login apagado no hay usuarios que administrar.
  const route = !user && hashRoute.section === 'usuarios' ? { ...hashRoute, area: 'tablero' as const, section: undefined } : hashRoute
  const blocked = blockedReason(user, route)
  const problems = sources.filter(hasProblem).length
  const red = NETWORK_NAMES[route.query.red as keyof typeof NETWORK_NAMES]
  // La red viaja entre áreas, pero estas muestran el total: se dice en pantalla.
  const unfiltered = route.area === 'tablero' || (route.area === 'datos' && route.section === 'cruce')

  return (
    <div className="bg-app-bg flex min-h-screen">
      <Sidebar area={route.area} section={route.section} problems={problems} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar route={route} />
        {/* Inicio ocupa todo el ancho disponible junto a la barra lateral; el resto conserva el ancho máximo centrado. */}
        <main className={route.area === 'inicio' ? MAIN_BASE : MAIN_BASE + ' mx-auto max-w-7xl'}>
          {blocked ? <p role="alert" className="border-border bg-surface text-muted-foreground rounded-xl border p-8 text-center text-sm">{blocked}</p> : <>
            <SourceBanner sources={sources} area={route.area} canOpen={user?.role !== 'viewer'} />
            {red && unfiltered && <p className="text-muted-foreground mb-4 text-sm">Aquí se muestran todas las redes. El filtro {red} se mantiene en Campañas. <button type="button" className="text-primary underline" onClick={() => setQuery({ red: 'todas' })}>Quitar filtro</button></p>}
            {route.area === 'inicio' && route.section === 'alertas' && (
              <section className="w-full space-y-3">
                <h1 className="text-foreground text-[length:var(--text-title)] font-semibold tracking-tight">Alertas</h1>
                <AlertsView />
              </section>
            )}
            {route.area === 'inicio' && route.section !== 'alertas' && <HomeView route={route} />}
            {route.area === 'tablero' && <PanelView route={route} />}
            {route.area === 'campanas' && <CampaignsView route={route} />}
            {route.area === 'informes' && route.section === 'plantillas' && <TemplatesView route={route} />}
            {route.area === 'informes' && route.section === 'programados' && <SchedulesView isNew={route.sub === 'nuevo'} />}
            {route.area === 'informes' && route.section !== 'plantillas' && route.section !== 'programados' && <InformesView route={route} />}
            {route.area === 'organico' && <OrganicView route={route} />}
            {route.area === 'asistente' && <AssistantView />}
            {route.area === 'datos' && <DataView route={route} />}
            {route.area === 'configuracion' && <SettingsView tab={route.section} sub={route.sub} />}
          </>}
        </main>
      </div>
      <MobileNav area={route.area} problems={problems} />
    </div>
  )
}
