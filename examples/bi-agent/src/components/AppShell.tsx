import { useUser } from './session'
import AccountDashboardView from './AccountDashboardView'
import { accounts } from './AccountsView'
import AgentView from './AgentView'
import AlertsView from './AlertsView'
import CrmView from './CrmView'
import MemoryView from './MemoryView'
import SyncView from './SyncView'
import UsersView from './UsersView'
import ComingSoon from './ComingSoon'
import ConnectionDetailView from './ConnectionDetailView'
import ConnectionsView from './ConnectionsView'
import DailyReportView from './DailyReportView'
import AgentSettingsView from './AgentSettingsView'
import HomeView from './HomeView'
import IntegrationsView from './IntegrationsView'
import ExportView from './ExportView'
import NetworksCompareView from './NetworksCompareView'
import SchedulesView from './SchedulesView'
import SettingsView from './SettingsView'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { navigate, networkNames, useHashRoute } from '@/lib/useHashRoute'

export default function AppShell() {
  const hashRoute = useHashRoute()
  const user = useUser()
  // Con el login apagado no hay usuarios: su ruta lleva a Inicio.
  const route = !user && hashRoute.name === 'usuarios' ? { name: 'inicio' as const } : hashRoute
  // El servidor es quien niega los datos; esto solo evita mostrar pantallas que no cargarían.
  const blocked = user?.role === 'viewer' && (['conexiones', 'integraciones', 'agente-config', 'envios', 'usuarios', 'sincronizacion'].includes(route.name)
    ? 'Esta sección es solo para administradores.'
    : route.name === 'reportes' && accounts.some((a) => a.network === route.network) && !user.scopes.some((s) => s.network === route.network) && 'No tienes permiso para ver esta red.')

  return (
    <div className="bg-app-bg flex min-h-screen">
      <Sidebar route={route} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar route={route} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">
          {blocked ? <p role="alert" className="border-border bg-surface text-muted-foreground rounded-xl border p-8 text-center text-sm">{blocked}</p> : <>
          {route.name === 'inicio' && <HomeView />}
          {route.name === 'informe' && <DailyReportView />}
          {route.name === 'conexiones' && (route.id ? <ConnectionDetailView id={route.id} /> : <ConnectionsView />)}
          {route.name === 'reportes' && (accounts.some((a) => a.network === route.network)
            ? <AccountDashboardView key={route.network} account={accounts.find((a) => a.network === route.network)!} />
            : <ComingSoon label={`Reporte de ${networkNames[route.network]}`} brand="whatsapp" />)}
          {route.name === 'comparativa' && <NetworksCompareView />}
          {route.name === 'agente' && (
            <section className="flex min-h-[calc(100vh-8.5rem)] w-full flex-col gap-6">
              <div>
                <h1 className="text-foreground text-2xl font-semibold tracking-tight">Agente IA</h1>
                <p className="text-muted-foreground mt-1 text-sm">Pregunta en lenguaje natural sobre tus cuentas conectadas.</p>
              </div>
              <AgentView accountChannel="Meta Ads (red: meta, account_id demo)" />
            </section>
          )}
          {route.name === 'exportar' && <ExportView />}
          {route.name === 'integraciones' && <IntegrationsView />}
          {route.name === 'agente-config' && <AgentSettingsView tab={route.tab} />}
          {route.name === 'envios' && <SchedulesView key={route.id ?? 'list'} isNew={route.id === 'nuevo'} />}
          {route.name === 'configuracion' && <SettingsView tab={route.tab} />}
          {route.name === 'sincronizacion' && <SyncView />}
          {route.name === 'alertas' && <AlertsView />}
          {route.name === 'crm' && <CrmView />}
          {route.name === 'usuarios' && <UsersView />}
          {route.name === 'memorias' && <MemoryView />}
          {route.name === 'proximamente' && <ComingSoon label={route.label} />}
          </>}
        </main>
      </div>
    </div>
  )
}
