import { inputClass } from './session'
import { dateRange } from '@/lib/format.mjs'
import type { Query } from '@/lib/model.mjs'
import { addDays, DEFAULT_PERIOD, ecuadorToday, PERIODS, previousPeriod, resolvePeriod } from '@/lib/period.mjs'
import { setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

// El periodo vive en la URL (?periodo=…): lo comparten todas las áreas.
export default function PeriodPicker({ query }: { query: Query }) {
  const preset = query.periodo ?? DEFAULT_PERIOD
  const yesterday = addDays(ecuadorToday(), -1)
  let period, error = ''
  try { period = resolvePeriod(preset, query) } catch (e) { error = (e as Error).message }
  const change = (value: string) => {
    if (value !== 'custom') return setQuery({ periodo: value, since: undefined, until: undefined })
    const { since, until } = period ?? resolvePeriod(DEFAULT_PERIOD)
    setQuery({ periodo: value, since, until })
  }
  const control = cn(inputClass, 'h-8 w-auto')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Periodo" className={control} value={preset} onChange={(e) => change(e.target.value)}>
        {!PERIODS.some(([v]) => v === preset) && <option value={preset}>Periodo desconocido</option>}
        {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {preset === 'custom' && (['since', 'until'] as const).map((key) => (
        <input key={key} type="date" aria-label={key === 'since' ? 'Desde' : 'Hasta'} className={control} max={yesterday} value={query[key] ?? ''} onChange={(e) => setQuery({ [key]: e.target.value })} />
      ))}
      {period ? <span className="text-muted-foreground text-xs">{dateRange(period)}<span className="hidden xl:inline"> · vs. {dateRange(previousPeriod(period))}</span></span>
        : <span role="alert" className="text-destructive text-xs">{error}</span>}
    </div>
  )
}
