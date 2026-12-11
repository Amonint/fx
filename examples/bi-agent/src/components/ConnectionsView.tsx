import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import BrandLogo from './BrandLogo'
import ConnectDialog from './ConnectDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { navigate } from '@/lib/useHashRoute'
import { reconnect, useConnections, type ConnBrand, type ConnStatus } from '@/lib/connectionsStore'
import { cn } from '@/lib/utils'

export const statusUi: Record<ConnStatus, { label: string; cls: string }> = {
  active: { label: 'Conectado', cls: 'bg-purple-soft text-chart-2' },
  syncing: { label: 'Sincronizando', cls: 'bg-amber-soft text-foreground' },
  error: { label: 'Requiere atención', cls: 'bg-danger-soft text-destructive' },
}

const catalog: { brand: ConnBrand; name: string; kind: string; group: string; text: string; cta: string }[] = [
  { brand: 'meta', name: 'Meta Ads', kind: 'Publicidad', group: 'Publicidad', text: 'Inversión, alcance y resultados de tus campañas en Facebook, Instagram, Messenger y Audience Network.', cta: 'Agregar otra cuenta' },
  { brand: 'instagram', name: 'Instagram', kind: 'Redes sociales', group: 'Redes sociales', text: 'Reach, audiencia y contenido de tu perfil profesional.', cta: 'Agregar otra cuenta' },
  { brand: 'tiktok', name: 'TikTok Ads', kind: 'Publicidad', group: 'Publicidad', text: 'Inversión, clics y rendimiento de tus campañas y anuncios de TikTok.', cta: 'Agregar otra cuenta' },
  { brand: 'linkedin', name: 'LinkedIn Ads', kind: 'Publicidad', group: 'Publicidad', text: 'Campañas, creatividades y audiencia profesional de LinkedIn Campaign Manager.', cta: 'Agregar otra cuenta' },
  { brand: 'x', name: 'X Ads', kind: 'Publicidad', group: 'Publicidad', text: 'Promoted tweets, video y engagement de tus campañas en X.', cta: 'Agregar otra cuenta' },
  { brand: 'whatsapp', name: 'WhatsApp Business', kind: 'Mensajería', group: 'Mensajería', text: 'Conversaciones, plantillas y costos de tu línea de WhatsApp.', cta: 'Agregar otra cuenta' },
  { brand: 'db', name: 'Base de datos', kind: 'Bases de datos', group: 'Bases de datos', text: 'Conecta PostgreSQL, MySQL o BigQuery en modo solo lectura.', cta: 'Conectar base de datos' },
]
const soon = [{ brand: 'google' as const, name: 'Google Ads' }]
const groups = ['Todas', 'Publicidad', 'Redes sociales', 'Mensajería', 'Bases de datos']

export default function ConnectionsView() {
  const connections = useConnections()
  const [dialog, setDialog] = useState<ConnBrand | null>(null)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('Todas')
  const shown = catalog.filter((c) => (group === 'Todas' || c.group === group) && c.name.toLowerCase().includes(query.toLowerCase()))

  return (
    <section className="w-full space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Conexiones y fuentes</h1>
          <p className="text-muted-foreground mt-1 text-sm">Conecta tus plataformas, redes sociales y bases de datos. Las conexiones de esta demo son simuladas.</p>
        </div>
        <Button onClick={() => setDialog('meta')}><Plus className="size-4" />Conectar otra cuenta</Button>
      </div>

      <div className="space-y-3">
        <h2 className="text-foreground text-sm font-semibold">Tus conexiones</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {connections.map((c) => (
            <Card key={c.id}>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="bg-subtle flex size-9 items-center justify-center rounded-lg"><BrandLogo brand={c.brand} className="size-5" /></span>
                  <div className="min-w-0 flex-1"><p className="text-foreground truncate font-semibold">{c.name}</p><p className="text-muted-foreground truncate text-xs">{c.subtitle}</p></div>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusUi[c.status].cls)}>{statusUi[c.status].label}</span>
                </div>
                <p className="text-muted-foreground text-xs">{c.accounts} cuenta{c.accounts === 1 ? '' : 's'} · {c.records.toLocaleString()} registros · última sync {c.lastSync}</p>
                {c.error && <p className="bg-danger-soft text-destructive rounded-lg px-3 py-2 text-xs">{c.error}</p>}
                <div className="flex gap-2">
                  {c.status === 'error' && <Button size="sm" onClick={() => reconnect(c.id)}>Reconectar</Button>}
                  <Button size="sm" variant="outline" onClick={() => navigate(`/conexiones/${c.id}`)}>Configurar</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-foreground text-sm font-semibold">Agregar conexión</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="border-input flex min-w-56 items-center gap-2 rounded-lg border px-2.5 py-1.5"><Search className="text-muted-foreground size-4" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar fuente…" className="bg-transparent text-sm outline-none" /></label>
          {groups.map((g) => <button key={g} onClick={() => setGroup(g)} className={cn('rounded-full px-3 py-1 text-xs font-medium', group === g ? 'bg-primary text-primary-foreground' : 'bg-subtle text-muted-foreground')}>{g}</button>)}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {shown.map((c) => (
            <Card key={c.brand}>
              <CardContent className="flex h-full flex-col gap-3">
                <div className="flex items-center gap-2"><BrandLogo brand={c.brand} className="size-5" /><span className="text-foreground font-semibold">{c.name}</span></div>
                <span className="bg-subtle text-muted-foreground w-fit rounded-full px-2 py-0.5 text-xs">{c.kind}</span>
                <p className="text-muted-foreground flex-1 text-sm">{c.text}</p>
                <Button size="sm" variant="outline" onClick={() => setDialog(c.brand)}>{c.cta}</Button>
              </CardContent>
            </Card>
          ))}
          {!shown.length && <p className="text-muted-foreground text-sm">Sin resultados.</p>}
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {soon.map((s) => (
            <div key={s.brand} className="bg-surface border-border flex items-center gap-2 rounded-lg border px-3 py-2 opacity-70">
              <BrandLogo brand={s.brand} />
              <span className="text-sm font-medium">{s.name}</span><span className="text-muted-foreground ml-auto text-xs">Próximamente</span>
            </div>
          ))}
        </div>
      </div>
      <ConnectDialog brand={dialog} onClose={() => setDialog(null)} />
    </section>
  )
}
