import { ArrowRight } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { Card, CardContent } from '@/components/ui/card'
import type { DailyReport } from '@/lib/dailyReport'
import { count, money } from '@/lib/useApi'

export const delta = (v: number | null) => (v === null ? 'sin comparación' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}% vs. día anterior`)

type Instagram = NonNullable<DailyReport['instagram']> & { network: 'instagram'; name: string }

export default function NetworkDayCard({ n }: { n: DailyReport['networks'][number] | Instagram }) {
  // Instagram es orgánico (sin inversión ni CPL) y X no reporta leads: en su lugar se muestran clics y CTR.
  const items = n.network === 'instagram'
    ? [['Alcance', count(n.reach), delta(n.reachChange)], ['Interacciones', count(n.interactions), delta(n.interactionsChange)]]
    : n.leads === null
    ? [['Inversión', money(n.spend), delta(n.spendChange)], ['Clics', count(n.clicks), `CTR ${(n.ctr ?? 0).toFixed(2)}%`]]
    : [['Inversión', money(n.spend), delta(n.spendChange)], ['Leads', count(n.leads), delta(n.leadsChange)], ['CPL', money(n.cpl), delta(n.cplChange)]]
  return (
    <a href={`#/reportes/${n.network}`} className="group block focus-visible:outline-2">
      <Card className="group-hover:bg-subtle h-full transition-colors">
        <CardContent className="space-y-3">
          <div className="text-foreground flex items-center gap-2"><BrandLogo brand={n.network} className="size-5" /><span className="font-semibold">{n.name}</span></div>
          <div className="grid grid-cols-3 gap-2">{items.map(([label, value, note]) => <div key={label}><p className="text-muted-foreground text-xs">{label}</p><p className="text-foreground text-lg font-semibold tabular-nums">{value}</p><p className="text-muted-foreground text-xs">{note}</p></div>)}</div>
          <p className="text-primary flex items-center gap-1 text-xs font-medium">Ver reporte<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></p>
        </CardContent>
      </Card>
    </a>
  )
}
