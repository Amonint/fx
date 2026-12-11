import { useMemo } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Combo = { campaignName: string; adsetName: string; adName: string; adId: string }
type Filters = { campaignName?: string; adsetName?: string; adName?: string }

export default function FilterBar({ combos, filters, onChange }: { combos: Combo[]; filters: Filters; onChange: (filters: Filters) => void }) {
  const campaigns = useMemo(() => [...new Set(combos.map((c) => c.campaignName))], [combos])
  const adsets = useMemo(
    () => [...new Set(combos.filter((c) => !filters.campaignName || c.campaignName === filters.campaignName).map((c) => c.adsetName))],
    [combos, filters.campaignName],
  )
  const ads = useMemo(
    () => [...new Set(combos.filter((c) => (!filters.campaignName || c.campaignName === filters.campaignName) && (!filters.adsetName || c.adsetName === filters.adsetName)).map((c) => c.adName))],
    [combos, filters.campaignName, filters.adsetName],
  )

  return (
    <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-card p-4">
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Campaña
        <Select
          value={filters.campaignName || '__all__'}
          onValueChange={(value) => onChange({ campaignName: value === '__all__' ? undefined : value })}
        >
          <SelectTrigger size="sm" className="min-w-40 normal-case font-normal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todas</SelectItem>
            {campaigns.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Conjunto de anuncios
        <Select
          value={filters.adsetName || '__all__'}
          onValueChange={(value) => onChange({ ...filters, adsetName: value === '__all__' ? undefined : value, adName: undefined })}
        >
          <SelectTrigger size="sm" className="min-w-40 normal-case font-normal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos</SelectItem>
            {adsets.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Anuncio
        <Select
          value={filters.adName || '__all__'}
          onValueChange={(value) => onChange({ ...filters, adName: value === '__all__' ? undefined : value })}
        >
          <SelectTrigger size="sm" className="min-w-40 normal-case font-normal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos</SelectItem>
            {ads.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
    </div>
  )
}
