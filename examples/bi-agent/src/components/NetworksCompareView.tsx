import { useEffect, useMemo, useState } from 'react'
import { buildBarOption } from '../lib/echarts-options.mjs'
import { Panel } from './DashboardView'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Totals = Record<string, number | null>
type Ads = { network: string; name: string; currency: string; period: string; totals: Totals }
type Data = { ads: Ads[]; organic: { network: string; name: string; totals: Totals }[] }
const shortName: Record<string, string> = { meta: 'Meta', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X' }
const cols: [string, string][] = [['spend', 'Gasto (moneda propia)'], ['impressions', 'Impresiones'], ['clicks', 'Clics'], ['reach', 'Alcance'], ['engagements', 'Interacciones']]
const show = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString())

export default function NetworksCompareView() {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => { fetch('/api/networks-compare').then((r) => r.json()).then(setData) }, [])
  const option = (key: string, title: string) => (data ? buildBarOption(data.ads.filter((a) => a.totals[key] != null).map((a) => ({ red: shortName[a.network], [title]: a.totals[key] })), 'red', [title]) : null)
  const charts = useMemo(() => [['impressions', 'Impresiones'], ['clicks', 'Clics']].map(([k, t]) => ({ k, t, o: option(k, t) })), [data]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null
  return (
    <section className="w-full space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Comparativa entre redes</h1>
        <p className="text-muted-foreground mt-1 text-sm">Solo métricas que cada API entrega; «—» significa que la red no la ofrece. Cada red reporta en su moneda y en su propio periodo: el gasto no se suma ni se convierte.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">{charts.map((c) => <Panel key={c.k} title={`${c.t} por red`} question="Publicidad pagada (Ads)" option={c.o} height={280} />)}</div>
      <Card>
        <CardHeader className="pb-0"><CardTitle className="text-base">Publicidad (Ads)</CardTitle><CardDescription>Meta Marketing API, TikTok, LinkedIn y X Ads</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Red</TableHead><TableHead>Periodo</TableHead><TableHead>Moneda</TableHead>{cols.map(([, l]) => <TableHead key={l}>{l}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{data.ads.map((a) => <TableRow key={a.network}><TableCell className="font-medium">{a.name}</TableCell><TableCell>{a.period}</TableCell><TableCell>{a.currency}</TableCell>{cols.map(([k]) => <TableCell key={k} className="tabular-nums">{show(a.totals[k])}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-0"><CardTitle className="text-base">Orgánico</CardTitle><CardDescription>Instagram Graph API; no se mezcla con Ads</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Cuenta</TableHead><TableHead>Alcance</TableHead><TableHead>Visualizaciones</TableHead><TableHead>Interacciones</TableHead><TableHead>Seguidores</TableHead></TableRow></TableHeader>
            <TableBody>{data.organic.map((o) => <TableRow key={o.network}><TableCell className="font-medium">{o.name}</TableCell>{['reach', 'views', 'interactions', 'followers'].map((k) => <TableCell key={k} className="tabular-nums">{show(o.totals[k])}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  )
}
