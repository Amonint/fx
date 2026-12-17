import { useEffect, useId, useRef, useState } from 'react'
import { Bell, LogOut } from 'lucide-react'
import PeriodPicker from './PeriodPicker'
import { logout, useUser } from './session'
import { AREAS, HIDDEN_AREAS, type Route } from '@/lib/model.mjs'
import { cn } from '@/lib/utils'

type Notice = {
  id: string
  severity: 'alta' | 'media' | 'info'
  title: string
  body: string
  href: string
  when: string
}

// Notificaciones de demostración con cifras del demo; tono corporativo, sin etiquetarlas como ficticias.
const NOTICES: Notice[] = [
  {
    id: 'cpl-homologacion',
    severity: 'alta',
    title: 'CPL sobre el umbral',
    body: '«MKT MEL 2026-1 HOMOLOGACION» (Meta Ads) cerró en US$ 19,31 frente a un objetivo de US$ 6,00 en los últimos 7 días.',
    href: '#/campanas/pauta?red=meta',
    when: 'hace 35 min',
  },
  {
    id: 'cpl-maestria',
    severity: 'alta',
    title: 'CPL de búsqueda elevado',
    body: '«MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION» (Google Ads) está en US$ 45,66, más del doble del umbral de US$ 20,00.',
    href: '#/campanas/pauta?red=google',
    when: 'hace 1 h',
  },
  {
    id: 'cruce-linkedin',
    severity: 'alta',
    title: 'Gasto sin cruce en CRM',
    body: 'LinkedIn acumula US$ 7.259,36 en campañas sin ningún lead atribuido en el CRM.',
    href: '#/datos/cruce',
    when: 'hace 2 h',
  },
  {
    id: 'sync-tiktok',
    severity: 'media',
    title: 'Sincronización recuperada',
    body: 'TikTok Ads falló a las 06:00 y ya volvió a quedar al día a las 12:00. Revisa el historial si necesitas el detalle.',
    href: '#/datos/fuentes',
    when: 'hace 4 h',
  },
  {
    id: 'brief-listo',
    severity: 'info',
    title: 'Cierre del día listo',
    body: 'El brief del 15 dic 2026 ya está disponible en Inicio: US$ 2.610,74 de inversión y 6 conversiones atribuidas.',
    href: '#/inicio',
    when: 'hace 6 h',
  },
]

const tone: Record<Notice['severity'], string> = {
  alta: 'bg-danger-soft text-destructive',
  media: 'bg-amber-soft text-foreground',
  info: 'bg-brand-soft text-primary',
}

function Alerts() {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={`${NOTICES.length} notificaciones`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="text-muted-foreground hover:bg-subtle hover:text-foreground flex items-center gap-1 rounded-lg p-2"
      >
        <Bell className="size-4" />
        <span className="bg-destructive rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums">{NOTICES.length}</span>
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notificaciones"
          className="border-border bg-surface absolute top-full right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-[4px] border shadow-sm"
        >
          <div className="border-border flex items-center justify-between border-b px-3 py-2">
            <p className="text-foreground text-sm font-semibold">Notificaciones</p>
            <a href="#/inicio/alertas" className="text-primary text-xs font-medium underline-offset-2 hover:underline" onClick={() => setOpen(false)}>
              Ver todas
            </a>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {NOTICES.map((n) => (
              <li key={n.id} className="border-border border-b last:border-b-0">
                <a
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className="hover:bg-subtle flex gap-2.5 px-3 py-2.5 no-underline"
                >
                  <span className={cn('mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase', tone[n.severity])}>
                    {n.severity}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-foreground block text-sm font-medium">{n.title}</span>
                    <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">{n.body}</span>
                    <span className="text-muted-foreground mt-1 block text-[11px]">{n.when}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default function Topbar({ route }: { route: Route }) {
  const user = useUser()
  // Datos usa el periodo en Cruce y Exportar; Fuentes, Envíos e Integraciones no dependen de fechas.
  const withPeriod = route.area === 'datos' ? route.section === 'cruce' || (route.section === 'exportar' && !route.sub) : route.area !== 'configuracion' && route.area !== 'informes'
  return (
    <header className="border-border bg-surface/95 sticky top-0 z-40 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 backdrop-blur md:px-6">
      <p className="text-foreground text-sm font-semibold">
        {[...AREAS, ...HIDDEN_AREAS].find((a) => a.id === route.area)?.label}
      </p>
      <div className="order-last w-full empty:hidden md:order-none md:mr-auto md:w-auto">{withPeriod && <PeriodPicker query={route.query} />}</div>
      <div className="flex items-center gap-2">
        <Alerts />
        {user && <span className="text-muted-foreground hidden text-sm lg:inline">{user.name}</span>}
        <span aria-hidden className="bg-purple-soft text-chart-2 hidden size-8 items-center justify-center rounded-full text-xs font-semibold sm:flex">{user?.name.slice(0, 2).toUpperCase() ?? 'BI'}</span>
        {user && <button type="button" onClick={logout} aria-label="Cerrar sesión" className="text-muted-foreground hover:bg-subtle hover:text-foreground rounded-lg p-2"><LogOut className="size-4" /></button>}
      </div>
    </header>
  )
}
