import { BarChart3, Database, FileText, Home, LayoutDashboard, Megaphone, Settings, Sparkles, type LucideIcon } from 'lucide-react'
import { useUser } from './session'
import { AREAS, INFORMES_SECTIONS, PRIMARY_AREAS, type AreaId } from '@/lib/model.mjs'
import { PRODUCT_NAME } from '@/lib/tenant.mjs'
import { cn } from '@/lib/utils'

export const AREA_ICONS: Record<AreaId, LucideIcon> = {
  inicio: Home, tablero: LayoutDashboard, campanas: Megaphone, informes: FileText, organico: Megaphone,
  asistente: Sparkles, datos: Database, configuracion: Settings,
}
export const areaHref = (id: AreaId, viewer: boolean) => (id === 'datos' && viewer ? '#/datos/cruce' : `#/${id}`)

export function ProblemBadge({ total, className }: { total: number; className?: string }) {
  return total ? <span className={cn('bg-destructive rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums', className)} aria-label={`${total} fuentes con problemas`}>{total}</span> : null
}

export default function Sidebar({ area, section, problems }: { area: AreaId; section?: string; problems: number }) {
  const viewer = useUser()?.role === 'viewer'
  const link = ({ id, label }: { id: AreaId; label: string }) => {
    const Icon = AREA_ICONS[id]
    const current = area === id && (id !== 'informes' || !section)
    return (
      <a key={id} href={areaHref(id, viewer)} aria-current={current ? 'page' : undefined}
        className={cn('flex items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-sm font-medium transition-colors', area === id ? 'bg-subtle text-foreground' : 'text-muted-foreground hover:bg-subtle hover:text-foreground')}>
        <Icon className="size-4 shrink-0" />{label}
        {id === 'datos' && <ProblemBadge total={problems} className="ml-auto" />}
      </a>
    )
  }
  const informes = (
    <div key="informes" className="flex flex-col">
      {link({ id: 'informes', label: 'Informes' })}
      <div className="border-border ml-4 mt-0.5 flex flex-col gap-0.5 border-l pl-2">
        {INFORMES_SECTIONS.filter((item) => !item.admin || !viewer).map((item) => {
          const active = area === 'informes' && (item.id === 'biblioteca' ? !section : section === item.id)
          return (
            <a key={item.id} href={item.href} aria-current={active ? 'page' : undefined}
              className={cn('rounded-[4px] px-2.5 py-1.5 text-sm', active ? 'bg-subtle text-foreground font-medium' : 'text-muted-foreground hover:bg-subtle hover:text-foreground')}>
              {item.label}
            </a>
          )
        })}
      </div>
    </div>
  )
  return (
    <aside className="border-border bg-surface sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between gap-4 overflow-y-auto border-r p-4 md:flex">
      <div className="flex flex-col gap-6">
        <a href="#/inicio" className="flex items-center gap-2 px-2.5">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-[4px]"><BarChart3 className="size-4" /></span>
          <span className="text-foreground text-sm font-semibold">{PRODUCT_NAME}</span>
        </a>
        <nav aria-label="Áreas" className="flex flex-col gap-1">{PRIMARY_AREAS.map((a) => a.id === 'informes' ? informes : link(a))}</nav>
      </div>
      <nav aria-label="Administración" className="flex flex-col gap-1">{AREAS.filter((a) => !PRIMARY_AREAS.includes(a)).map(link)}</nav>
    </aside>
  )
}
