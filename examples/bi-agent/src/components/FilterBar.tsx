import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Options = { zones: string[]; cities: string[]; programs: string[]; channels: string[] }
type Filters = { zone: string; city: string; program: string; channel: string }

export default function FilterBar({ options, filters, onChange, hideChannel }: { options: Options; filters: Filters; onChange: (filters: Filters) => void; hideChannel?: boolean }) {
  const field = (key: keyof Filters, label: string, values: string[]) => (
    <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground" key={key}>
      {label}
      <Select value={filters[key] || '__all__'} onValueChange={(value) => onChange({ ...filters, [key]: value === '__all__' ? '' : value })}>
        <SelectTrigger size="sm" className="min-w-40 normal-case font-normal">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Todas</SelectItem>
          {values.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )
  return (
    <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-card p-4">
      {field('zone', 'Zona', options.zones)}
      {field('city', 'Centro / Ciudad', options.cities)}
      {field('program', 'Programa', options.programs)}
      {!hideChannel && field('channel', 'Canal', options.channels)}
    </div>
  )
}
