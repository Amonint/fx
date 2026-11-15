import { useEffect, useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AdvancedView from './AdvancedView'
import AgentView from './AgentView'
import AudienceView from './AudienceView'
import CommercialView from './CommercialView'
import CreativityView from './CreativityView'
import DashboardView from './DashboardView'
import FilterBar from './FilterBar'

const emptyOptions = { zones: [], cities: [], programs: [], channels: [] }

type DashboardData = {
  kpis: any
  timeseries: any[]
  adTable: any[]
  creativeRanking: any[]
  audienceBreakdown: any[]
  funnel: any[]
  advanced: { periodComparison: any; targeting: any[] }
}

export default function AccountDashboardView({ channel }: { channel: string }) {
  const [mainTab, setMainTab] = useState('resumen')
  const [options, setOptions] = useState(emptyOptions)
  const [filters, setFilters] = useState({ zone: '', city: '', program: '', channel })
  const [data, setData] = useState<DashboardData | null>(null)

  useEffect(() => {
    fetch('/api/dashboard').then((response) => response.json()).then(setOptions)
  }, [])

  useEffect(() => {
    fetch('/api/dashboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(filters) })
      .then((response) => response.json())
      .then(setData)
  }, [filters])

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Dashboard de Cuenta
        </h1>
        <p className="text-muted-foreground font-mono text-sm mt-1" title={channel}>
          {channel}
        </p>
      </div>

      <Tabs value={mainTab} onValueChange={setMainTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="creatividades">Creatividades</TabsTrigger>
          <TabsTrigger value="audiencia">Audiencia</TabsTrigger>
          <TabsTrigger value="comercial">Comercial</TabsTrigger>
          <TabsTrigger value="avanzado">Avanzado</TabsTrigger>
          <TabsTrigger value="ai">AI</TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="space-y-6 pt-4">
          <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel />
          <DashboardView data={data} />
        </TabsContent>
        <TabsContent value="creatividades" className="space-y-6 pt-4">
          <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel />
          {data && <CreativityView rows={data.creativeRanking} />}
        </TabsContent>
        <TabsContent value="audiencia" className="space-y-6 pt-4">
          <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel />
          {data && <AudienceView rows={data.audienceBreakdown} />}
        </TabsContent>
        <TabsContent value="comercial" className="space-y-6 pt-4">
          <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel />
          {data && <CommercialView rows={data.funnel} />}
        </TabsContent>
        <TabsContent value="avanzado" className="space-y-6 pt-4">
          <FilterBar options={options} filters={filters} onChange={setFilters} hideChannel />
          {data && <AdvancedView advanced={data.advanced} />}
        </TabsContent>
        <TabsContent value="ai" className="space-y-6 pt-4">
          <AgentView accountChannel={channel} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
