import { useEffect, useState } from 'react'
import { loadFilterOptions, loadMetaDashboard } from '@/lib/metaAdsViewModel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Account } from './AccountsView'
import AdvancedView from './AdvancedView'
import BrandLogo from './BrandLogo'
import AudienceView from './AudienceView'
import CommercialView from './CommercialView'
import CreativityView from './CreativityView'
import DashboardView from './DashboardView'
import ExportDialog from './ExportDialog'
import FilterBar from './FilterBar'
import ShareDialog from './ShareDialog'
import InstagramAudienceView from './InstagramAudienceView'
import InstagramContentView from './InstagramContentView'
import NetworkDashboard from './NetworkDashboard'
import { networkNames } from '@/lib/useHashRoute'
import InstagramOverviewView from './InstagramOverviewView'

type Combo = { campaignName: string; adsetName: string; adName: string; adId: string }
type MetaFilters = { campaignName?: string; adsetName?: string; adName?: string }
type MetaData = {
  kpis: any
  timeseries: any[]
  creativeRanking: any[]
  audienceBreakdown: any[]
  geoBreakdown: any[]
  platformBreakdown: any[]
  optimizationPerformance: any[]
  commercial: any
  periodComparison: any
  adTargeting: any
  adAudience: any[]
  adGeo: any[]
  adPlatform: any[]
  adTimeseries: any[]
  weekly: any[]
  placementBreakdown: any[]
}

function MetaAccountDashboard({ account }: { account: Account }) {
  const [mainTab, setMainTab] = useState('resumen')
  const [combos, setCombos] = useState<Combo[]>([])
  const [filters, setFilters] = useState<MetaFilters>({})
  const [selectedAdId, setSelectedAdId] = useState<string | undefined>(undefined)
  const [data, setData] = useState<MetaData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadFilterOptions().then((options) => setCombos(options.combos)).catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    let cancelled = false
    setError(null)
    loadMetaDashboard(filters, selectedAdId)
      .then((d) => { if (!cancelled) setData(d as MetaData) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [filters, selectedAdId])

  return (
    <Tabs value={mainTab} onValueChange={setMainTab}>
      {error && <p className="text-destructive mb-2 text-sm">No se pudieron cargar los datos: {error}</p>}
      <TabsList className="flex-wrap">
        <TabsTrigger value="resumen">Resumen</TabsTrigger>
        <TabsTrigger value="creatividades">Creatividades</TabsTrigger>
        <TabsTrigger value="audiencia">Audiencia</TabsTrigger>
        <TabsTrigger value="comercial">Comercial</TabsTrigger>
        <TabsTrigger value="avanzado">Avanzado</TabsTrigger>
      </TabsList>
      <TabsContent value="resumen" className="space-y-6 pt-4">
        <div className="flex items-center justify-between gap-2">
          <FilterBar combos={combos} filters={filters} onChange={setFilters} />
          <ExportDialog campaignName={filters.campaignName} adsetName={filters.adsetName} adName={filters.adName} />
        </div>
        <DashboardView data={data} />
      </TabsContent>
      <TabsContent value="creatividades" className="space-y-6 pt-4">
        <FilterBar combos={combos} filters={filters} onChange={setFilters} />
        {data && (
          <CreativityView
            rows={data.creativeRanking}
            weekly={data.weekly}
            selectedAdId={selectedAdId}
            onSelectAd={setSelectedAdId}
            onGoToAdvanced={() => setMainTab('avanzado')}
          />
        )}
      </TabsContent>
      <TabsContent value="audiencia" className="space-y-6 pt-4">
        <FilterBar combos={combos} filters={filters} onChange={setFilters} />
        {data && <AudienceView rows={data.audienceBreakdown} geoRows={data.geoBreakdown} placementRows={data.placementBreakdown} targetCpl={data.kpis.targetCpl} />}
      </TabsContent>
      <TabsContent value="comercial" className="space-y-6 pt-4">
        <FilterBar combos={combos} filters={filters} onChange={setFilters} />
        {data && <CommercialView data={data.commercial} optimizationPerformance={data.optimizationPerformance} adRows={data.creativeRanking} />}
      </TabsContent>
      <TabsContent value="avanzado" className="space-y-6 pt-4">
        {data && (
          <AdvancedView
            selectedAdId={selectedAdId}
            targeting={data.adTargeting}
            adAudience={data.adAudience}
            adGeo={data.adGeo}
            adPlatform={data.adPlatform}
            adTimeseries={data.adTimeseries}
            periodComparison={data.periodComparison}
          />
        )}
      </TabsContent>
    </Tabs>
  )
}

function InstagramAccountDashboard() {
  const [mainTab, setMainTab] = useState('resumen')
  const [data, setData] = useState<{ kpis: any; interactions: any[]; timeseries: any[]; mediaRanking: any[]; audienceDemographics: any } | null>(null)

  useEffect(() => {
    fetch('/api/instagram-dashboard').then((response) => response.json()).then(setData)
  }, [])

  return (
    <Tabs value={mainTab} onValueChange={setMainTab}>
      <TabsList className="flex-wrap">
        <TabsTrigger value="resumen">Resumen</TabsTrigger>
        <TabsTrigger value="contenido">Contenido</TabsTrigger>
        <TabsTrigger value="audiencia">Audiencia</TabsTrigger>
      </TabsList>
      <TabsContent value="resumen" className="space-y-6 pt-4">
        <InstagramOverviewView data={data} />
      </TabsContent>
      <TabsContent value="contenido" className="space-y-6 pt-4">
        {data && <InstagramContentView rows={data.mediaRanking} />}
      </TabsContent>
      <TabsContent value="audiencia" className="space-y-6 pt-4">
        {data && <InstagramAudienceView rows={data.audienceDemographics} />}
      </TabsContent>
    </Tabs>
  )
}

export default function AccountDashboardView({ account }: { account: Account }) {
  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
       <div>
        <h1 className="text-foreground flex items-center gap-2 text-2xl font-semibold tracking-tight"><BrandLogo brand={account.network} className="size-6" />{account.name}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{networkNames[account.network]} · datos de demostración</p>
       </div>
       <ShareDialog label={`${account.name} · vista actual del reporte`} />
      </div>
      {account.network === 'meta' ? <MetaAccountDashboard account={account} /> : account.network === 'instagram' ? <InstagramAccountDashboard /> : <NetworkDashboard network={account.network} />}
    </div>
  )
}
