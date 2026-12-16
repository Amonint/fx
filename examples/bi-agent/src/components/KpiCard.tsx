import Provisional from './Provisional'
import { percent } from '@/lib/format.mjs'

export default function KpiCard({
  href, label, value, now, before, note, provisional = false, compareLabel = 'periodo anterior',
}: {
  href: string; label: string; value: string; now: number | null; before: number | null; note?: string; provisional?: boolean; compareLabel?: string
}) {
  const delta = now == null || !before ? null : now - before
  const up = (delta ?? 0) >= 0
  return (
    <a href={href} className="border-border bg-surface hover:bg-subtle block rounded-[4px] border p-4 no-underline">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-foreground mt-1 flex items-baseline gap-2 text-xl font-semibold tabular-nums">
        {value}{provisional && <Provisional />}
        {delta == null
          ? <span className="text-muted-foreground text-xs font-normal">sin comparación</span>
          : <span className={`text-xs font-semibold ${up ? 'text-red-600' : 'text-emerald-600'}`}>{up ? '+' : ''}{percent(delta, before)} {up ? '▲' : '▼'}</span>}
      </p>
      <p className="text-muted-foreground mt-1 text-xs">{note ?? `vs. ${compareLabel}`}</p>
    </a>
  )
}
