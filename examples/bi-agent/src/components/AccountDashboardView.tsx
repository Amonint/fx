import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AgentView from './AgentView'
import DashboardView from './DashboardView'

export default function AccountDashboardView({ channel }: { channel: string }) {
  const [mainTab, setMainTab] = useState('resumen')

  return (
    <div className="w-full space-y-6">
      <nav className="text-sm text-muted-foreground">
        <span>Cuentas / </span>
        <span className="font-mono text-xs">{channel}</span>
      </nav>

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
          <TabsTrigger value="ai">AI</TabsTrigger>
        </TabsList>
        <TabsContent value="resumen" className="space-y-6 pt-4">
          <DashboardView channel={channel} />
        </TabsContent>
        <TabsContent value="ai" className="space-y-6 pt-4">
          <AgentView accountChannel={channel} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
