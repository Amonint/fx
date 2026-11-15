import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const connectors = [
  { id: 'meta', name: 'Meta Ads', tooltip: 'Trae gasto, alcance y resultados de tus campañas de Facebook Ads.' },
  { id: 'instagram', name: 'Instagram', tooltip: 'Trae reach, audiencia e insights de tu página/perfil de Instagram.' },
  { id: 'tiktok', name: 'TikTok Ads', tooltip: 'Trae gasto, alcance y resultados de tus campañas de TikTok Ads.' },
  { id: 'linkedin', name: 'LinkedIn Ads', tooltip: 'Trae gasto, alcance y resultados de tus campañas de LinkedIn Ads.' },
  { id: 'google', name: 'Google Ads', tooltip: 'Trae gasto, alcance y resultados de tus campañas de Google Ads.' },
]

function useMockConnection() {
  const [status, setStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected')
  const [lastSync, setLastSync] = useState<Date | null>(null)
  const [records, setRecords] = useState(0)
  const run = () => {
    setStatus('connecting')
    setTimeout(() => {
      setStatus('connected')
      setLastSync(new Date())
      setRecords((value) => value + Math.round(500 + Math.random() * 4000))
    }, 900)
  }
  return { status, lastSync, records, run }
}

const statusDot: Record<string, string> = {
  disconnected: 'bg-muted-foreground/30',
  connecting: 'animate-pulse bg-[var(--chart-4)]',
  connected: 'bg-[var(--chart-2)]',
}

function ConnectorCard({ name, tooltip }: { name: string; tooltip?: string }) {
  const { status, lastSync, records, run } = useMockConnection()
  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2 pb-0">
        <span className={`size-2.5 rounded-full ${statusDot[status]}`} />
        <CardTitle title={tooltip}>{name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted-foreground">
          {status === 'connected' ? `Conectado · ${lastSync?.toLocaleTimeString()} · ${records.toLocaleString()} registros` : status === 'connecting' ? 'Conectando…' : 'Sin conectar'}
        </p>
        <Button onClick={run} disabled={status === 'connecting'} size="sm" className="self-start">
          {status === 'connected' ? 'Reconectar' : 'Conectar'}
        </Button>
      </CardContent>
    </Card>
  )
}

function WarehouseCard() {
  const { status, lastSync, records, run } = useMockConnection()
  const [schedule, setSchedule] = useState('06:00,12:00,18:00')
  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2 pb-0">
        <span className={`size-2.5 rounded-full ${statusDot[status]}`} />
        <CardTitle>Data Warehouse / SQL</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted-foreground">
          {status === 'connected' ? `Conectado · última sync ${lastSync?.toLocaleTimeString()} · ${records.toLocaleString()} registros` : status === 'connecting' ? 'Sincronizando…' : 'Sin conectar'}
        </p>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          Frecuencia de sincronización
          <select
            className="rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm font-normal normal-case"
            value={schedule}
            onChange={(event) => setSchedule(event.target.value)}
          >
            <option value="06:00,12:00,18:00">06:00, 12:00, 18:00</option>
            <option value="daily">Diaria</option>
            <option value="weekly">Semanal</option>
          </select>
        </label>
        <Button onClick={run} disabled={status === 'connecting'} size="sm" className="self-start">
          Sincronizar ahora
        </Button>
      </CardContent>
    </Card>
  )
}

export default function ConnectionsView({ onContinue }: { onContinue: () => void }) {
  return (
    <section className="w-full space-y-6">
      <h1 className="text-foreground text-2xl font-semibold tracking-tight">Conexiones & Fuentes</h1>
      <p className="text-muted-foreground">Conecta tus plataformas de pauta y tu repositorio corporativo. Las conexiones de esta demo son simuladas.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {connectors.map((connector) => <ConnectorCard key={connector.id} name={connector.name} tooltip={connector.tooltip} />)}
        <WarehouseCard />
      </div>
      <Button onClick={onContinue}>Ver cuentas →</Button>
    </section>
  )
}
