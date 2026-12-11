import AdmissionsView from './AdmissionsView'
import AssistantView from './AssistantView'
import CampaignsView from './CampaignsView'
import DataView from './DataView'
import MobileNav from './MobileNav'
import PanelView from './PanelView'
import SettingsView from './SettingsView'
import Sidebar from './Sidebar'
import SourceBanner from './SourceBanner'
import Topbar from './Topbar'
import { useUser } from './session'
import { blockedReason, NETWORK_NAMES } from '@/lib/model.mjs'
import { hasProblem, useSources } from '@/lib/status'
import { setQuery, useHashRoute } from '@/lib/useHashRoute'

export default function AppShell() {
  const hashRoute = useHashRoute()
  const user = useUser()
  const sources = useSources()
  // Con el login apagado no hay usuarios que administrar.
  const route = !user && hashRoute.section === 'usuarios' ? { ...hashRoute, area: 'panel' as const, section: undefined } : hashRoute
  const blocked = blockedReason(user, route)
  const problems = sources.filter(hasProblem).length
  const red = NETWORK_NAMES[route.query.red as keyof typeof NETWORK_NAMES]
  // La red viaja entre áreas, pero estas muestran el total: se dice en pantalla.
  const unfiltered = route.area === 'panel' || route.area === 'admisiones' || (route.area === 'datos' && route.section === 'cruce')

  return (
    <div className="bg-app-bg flex min-h-screen">
      <Sidebar area={route.area} problems={problems} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar route={route} sources={sources} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-20 md:px-6 md:pb-6">
          {blocked ? <p role="alert" className="border-border bg-surface text-muted-foreground rounded-xl border p-8 text-center text-sm">{blocked}</p> : <>
            <SourceBanner sources={sources} area={route.area} canOpen={user?.role !== 'viewer'} />
            {red && unfiltered && <p className="text-muted-foreground mb-4 text-sm">Aquí se muestran todas las redes. El filtro {red} se mantiene en Campañas. <button type="button" className="text-primary underline" onClick={() => setQuery({ red: 'todas' })}>Quitar filtro</button></p>}
            {route.area === 'panel' && <PanelView route={route} />}
            {route.area === 'campanas' && <CampaignsView route={route} />}
            {route.area === 'admisiones' && <AdmissionsView />}
            {route.area === 'asistente' && <AssistantView />}
            {route.area === 'datos' && <DataView route={route} />}
            {route.area === 'ajustes' && <SettingsView tab={route.section} sub={route.sub} />}
          </>}
        </main>
      </div>
      <MobileNav area={route.area} problems={problems} />
    </div>
  )
}
