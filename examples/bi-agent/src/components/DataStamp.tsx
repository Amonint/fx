import { when } from '@/lib/format.mjs'
import type { Source } from '@/lib/model.mjs'
import { hasProblem } from '@/lib/status'

export default function DataStamp({ sources, attribution = 'último toque pagado' }: { sources: Source[]; attribution?: string }) {
  const connected = sources.filter((s) => s.status !== 'not_connected')
  const through = connected.map((s) => s.dataThrough).filter(Boolean).sort().at(-1) ?? null
  const ok = connected.filter((s) => !hasProblem(s)).length
  return (
    <p className="text-muted-foreground text-xs">
      Atribución: {attribution} · Datos hasta {when(through)} · Fuentes {ok}/{connected.length}{ok < connected.length ? ' !' : ''}
    </p>
  )
}
