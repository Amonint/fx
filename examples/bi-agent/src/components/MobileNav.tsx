import { useUser } from './session'
import { AREA_ICONS, areaHref, ProblemBadge } from './Sidebar'
import { PRIMARY_AREAS, type AreaId } from '@/lib/model.mjs'
import { cn } from '@/lib/utils'

// Barra inferior en móvil: las cinco entradas caben sin menú desplegable. La altura (h-14) la usa index.css.
export default function MobileNav({ area, problems }: { area: AreaId; problems: number }) {
  const viewer = useUser()?.role === 'viewer'
  return (
    <nav aria-label="Áreas" className="border-border bg-surface fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-5 border-t md:hidden">
      {PRIMARY_AREAS.map(({ id, label }) => {
        const Icon = AREA_ICONS[id]
        return (
          <a key={id} href={areaHref(id, viewer)} aria-current={area === id ? 'page' : undefined}
            className={cn('relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium', area === id ? 'bg-brand-soft text-primary' : 'text-muted-foreground')}>
            <Icon className="size-4" />{label}
            {id === 'datos' && <ProblemBadge total={problems} className="absolute top-1 right-2" />}
          </a>
        )
      })}
    </nav>
  )
}
