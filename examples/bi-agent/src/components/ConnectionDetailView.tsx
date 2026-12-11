import { ArrowLeft } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { statusUi } from './ConnectionsView'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { reconnect, removeConnection, syncNow, useConnections } from '@/lib/connectionsStore'
import { navigate } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const history = [['hoy, 06:00', 'Automática', '1.204', 'Completada'], ['ayer, 18:00', 'Automática', '1.180', 'Completada'], ['ayer, 12:00', 'Manual', '—', 'Con error'], ['ayer, 06:00', 'Automática', '1.162', 'Completada']]

export default function ConnectionDetailView({ id }: { id: string }) {
  const c = useConnections().find((x) => x.id === id)
  if (!c) return <section className="space-y-3"><p className="text-muted-foreground text-sm">Esta conexión ya no existe.</p><Button variant="outline" onClick={() => navigate('/conexiones')}>Volver a conexiones</Button></section>

  return (
    <section className="w-full space-y-6">
      <Button variant="ghost" size="sm" onClick={() => navigate('/conexiones')}><ArrowLeft className="size-4" />Conexiones</Button>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="bg-subtle flex size-11 items-center justify-center rounded-xl"><BrandLogo brand={c.brand} className="size-6" /></span>
          <div><h1 className="text-foreground text-2xl font-semibold tracking-tight">{c.name}</h1><p className="text-muted-foreground text-sm">{c.subtitle}</p></div>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusUi[c.status].cls)}>{statusUi[c.status].label}</span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => syncNow(c.id)}>Sincronizar ahora</Button>
          <Button variant="outline" onClick={() => reconnect(c.id)}>Reconectar</Button>
          <Button variant="outline" className="text-destructive" onClick={() => { removeConnection(c.id); navigate('/conexiones') }}>Desconectar</Button>
        </div>
      </div>
      {c.error && <p className="bg-danger-soft text-destructive rounded-lg px-4 py-3 text-sm">{c.error}</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[['Estado', statusUi[c.status].label], ['Última sincronización', c.lastSync], ['Próxima sincronización', 'hoy, 12:00'], ['Registros', c.records.toLocaleString()]].map(([k, v]) => (
          <Card key={k}><CardContent><p className="text-muted-foreground text-xs">{k}</p><p className="text-foreground mt-1 text-lg font-semibold">{v}</p></CardContent></Card>
        ))}
      </div>
      <div className="space-y-2">
        <h2 className="text-foreground text-sm font-semibold">Historial de sincronizaciones</h2>
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Tipo</TableHead><TableHead>Registros</TableHead><TableHead>Resultado</TableHead></TableRow></TableHeader>
            <TableBody>{history.map((r) => <TableRow key={r[0]}>{r.map((cell, i) => <TableCell key={i} className={cell === 'Con error' ? 'text-destructive' : ''}>{cell}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </CardContent></Card>
      </div>
    </section>
  )
}
