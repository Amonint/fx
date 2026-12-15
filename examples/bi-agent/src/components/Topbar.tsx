import { useEffect, useState } from 'react'
import { Bell, LogOut } from 'lucide-react'
import PeriodPicker from './PeriodPicker'
import { logout, useUser } from './session'
import { AREAS, HIDDEN_AREAS, type Route, type Source } from '@/lib/model.mjs'
import { hasProblem } from '@/lib/status'
import { cn } from '@/lib/utils'

// Alertas activas; se refresca cada minuto y cuando una pantalla avisa que cambiaron.
function Alerts() {
  const [total, setTotal] = useState(0)
  useEffect(() => {
    const load = () => fetch('/api/alerts').then((r) => (r.ok ? r.json() : null)).then((d) => setTotal(d?.open.length ?? 0)).catch(() => {})
    load()
    const timer = setInterval(load, 60_000)
    window.addEventListener('bi:alerts', load)
    return () => { clearInterval(timer); window.removeEventListener('bi:alerts', load) }
  }, [])
  return (
    <a href="#/campanas/alertas" aria-label={`${total} alertas activas`} className="text-muted-foreground hover:bg-subtle hover:text-foreground flex items-center gap-1 rounded-lg p-2">
      <Bell className="size-4" />
      {total > 0 && <span className="bg-destructive rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums">{total}</span>}
    </a>
  )
}

export default function Topbar({ route, sources }: { route: Route; sources: Source[] }) {
  const user = useUser()
  const connected = sources.filter((s) => s.status !== 'not_connected')
  const ok = connected.filter((s) => !hasProblem(s)).length
  // Datos usa el periodo en Cruce y Exportar; Fuentes, Envíos e Integraciones no dependen de fechas.
  const withPeriod = route.area === 'datos' ? route.section === 'cruce' || (route.section === 'exportar' && !route.sub) : route.area !== 'ajustes'
  const status = cn('rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap', ok < connected.length ? 'bg-amber-soft text-foreground' : 'bg-subtle text-muted-foreground')
  return (
    <header className="border-border bg-surface/95 sticky top-0 z-40 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 backdrop-blur md:px-6">
      <p className="text-foreground text-sm font-semibold">
        <span className="md:hidden">BI Admisiones · </span>{[...AREAS, ...HIDDEN_AREAS].find((a) => a.id === route.area)?.label}
      </p>
      <div className="order-last w-full empty:hidden md:order-none md:mr-auto md:w-auto">{withPeriod && <PeriodPicker query={route.query} />}</div>
      <div className="flex items-center gap-2">
        {connected.length > 0 && (user?.role === 'viewer'
          ? <span className={status}>Fuentes {ok}/{connected.length}</span>
          : <a href="#/datos/fuentes" className={status}>Fuentes {ok}/{connected.length}</a>)}
        <Alerts />
        {user && <span className="text-muted-foreground hidden text-sm lg:inline">{user.name}</span>}
        <span aria-hidden className="bg-purple-soft text-chart-2 hidden size-8 items-center justify-center rounded-full text-xs font-semibold sm:flex">{user?.name.slice(0, 2).toUpperCase() ?? 'BI'}</span>
        {user && <button type="button" onClick={logout} aria-label="Cerrar sesión" className="text-muted-foreground hover:bg-subtle hover:text-foreground rounded-lg p-2"><LogOut className="size-4" /></button>}
      </div>
    </header>
  )
}
