import { LogOut } from 'lucide-react'
import { logout, useUser } from './session'
import { networkNames, type Route } from '@/lib/useHashRoute'

const titles: Record<string, string> = {
  inicio: 'Inicio',
  informe: 'Informe del día',
  conexiones: 'Conexiones',
  agente: 'Agente IA',
  exportar: 'Exportar datos',
  integraciones: 'Integraciones',
  'agente-config': 'Configurar agente',
  envios: 'Envíos programados',
  comparativa: 'Comparativa entre redes',
  configuracion: 'Configuración',
  sincronizacion: 'Sincronización',
  alertas: 'Alertas',
  crm: 'CRM y matrícula',
  usuarios: 'Usuarios',
  memorias: 'Memorias',
}


function titleOf(route: Route) {
  if (route.name === 'reportes') return `Reportes · ${networkNames[route.network]}`
  if (route.name === 'proximamente') return route.label
  return titles[route.name]
}

export default function Topbar({ route }: { route: Route }) {
  const user = useUser()
  return (
    <header className="border-border bg-surface/95 sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between border-b px-6 backdrop-blur">
      <nav aria-label="Ruta" className="text-sm">
        <span className="text-muted-foreground">BI Agent</span>
        <span className="text-muted-foreground mx-2">/</span>
        <span className="text-foreground font-medium">{titleOf(route)}</span>
      </nav>
      <div className="flex items-center gap-3">
        {user && <span className="text-muted-foreground hidden text-sm sm:inline">{user.name}</span>}
        <span aria-hidden className="bg-purple-soft text-chart-2 flex size-8 items-center justify-center rounded-full text-xs font-semibold">{user?.name.slice(0, 2).toUpperCase() ?? 'BI'}</span>
        {user && <button type="button" onClick={logout} aria-label="Cerrar sesión" className="text-muted-foreground hover:bg-subtle hover:text-foreground rounded-lg p-2"><LogOut className="size-4" /></button>}
      </div>
    </header>
  )
}
