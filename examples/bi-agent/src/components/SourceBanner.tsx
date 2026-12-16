import { TriangleAlert } from 'lucide-react'
import { when } from '@/lib/format.mjs'
import type { AreaId, Source } from '@/lib/model.mjs'
import { hasProblem, SOURCE_STATUS } from '@/lib/status'

// Aviso sobre los totales: solo las fuentes con problema que se usan en el área abierta.
export default function SourceBanner({ sources, area, canOpen }: { sources: Source[]; area: AreaId; canOpen: boolean }) {
  const bad = sources.filter((s) => hasProblem(s) && s.usedIn.includes(area))
  if (!bad.length) return null
  return (
    <div role="status" className="bg-amber-soft text-foreground mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span>{bad.map((s) => `${s.name}: ${SOURCE_STATUS[s.status].toLowerCase()} (datos al ${when(s.dataThrough)})`).join(' · ')}. Totales parciales.</span>
      {canOpen && <a href="#/datos/fuentes" className="font-medium underline">Ver fuente</a>}
    </div>
  )
}
