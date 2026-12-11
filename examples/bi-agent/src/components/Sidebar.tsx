import { BarChart3, Database, GraduationCap, LayoutDashboard, Megaphone, Settings, Sparkles, type LucideIcon } from 'lucide-react'
import { useUser } from './session'
import { AREAS, type AreaId } from '@/lib/model.mjs'
import { cn } from '@/lib/utils'

export const AREA_ICONS: Record<AreaId, LucideIcon> = { panel: LayoutDashboard, campanas: Megaphone, admisiones: GraduationCap, asistente: Sparkles, datos: Database, ajustes: Settings }
// El viewer no puede ver el estado de la sincronización: su entrada a Datos es el cruce.
export const areaHref = (id: AreaId, viewer: boolean) => (id === 'datos' && viewer ? '#/datos/cruce' : `#/${id}`)

export function ProblemBadge({ total, className }: { total: number; className?: string }) {
  return total ? <span className={cn('bg-destructive rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums', className)} aria-label={`${total} fuentes con problemas`}>{total}</span> : null
}

export default function Sidebar({ area, problems }: { area: AreaId; problems: number }) {
  const viewer = useUser()?.role === 'viewer'
  const link = ({ id, label }: { id: AreaId; label: string }) => {
    const Icon = AREA_ICONS[id]
    return (
      <a key={id} href={areaHref(id, viewer)} aria-current={area === id ? 'page' : undefined}
        className={cn('flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors', area === id ? 'bg-brand-soft text-primary' : 'text-muted-foreground hover:bg-subtle hover:text-foreground')}>
        <Icon className="size-4 shrink-0" />{label}
        {id === 'datos' && <ProblemBadge total={problems} className="ml-auto" />}
      </a>
    )
  }
  return (
    <aside className="border-border bg-surface sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between gap-4 overflow-y-auto border-r p-4 md:flex">
      <div className="flex flex-col gap-6">
        <a href="#/panel" className="flex items-center gap-2 px-2.5">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg"><BarChart3 className="size-4" /></span>
          <span className="text-foreground text-sm font-semibold">BI Admisiones</span>
        </a>
        <nav aria-label="Áreas" className="flex flex-col gap-1">{AREAS.filter((a) => a.id !== 'ajustes').map(link)}</nav>
      </div>
      {link(AREAS.find((a) => a.id === 'ajustes')!)}
    </aside>
  )
}
