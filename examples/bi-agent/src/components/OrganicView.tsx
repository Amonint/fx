// Orgánico (Instagram): no es pauta, no tiene gasto ni CPL. Se llega desde Datos › Fuentes.
import AudienceTab from './AudienceView'
import InstagramOverviewView from './InstagramOverviewView'
import ShareDialog from './ShareDialog'
import { useUser } from './session'
import { SectionNav } from './ui/panel'
import { periodQuery, type Route } from '@/lib/model.mjs'

export default function OrganicView({ route }: { route: Route }) {
  const user = useUser()
  const can = (network: string) => user?.role !== 'viewer' || user.scopes.some((s) => s.network === network)
  const query = periodQuery(route.query)
  const audience = route.section === 'audiencia'
  if (!can('instagram')) return <p role="alert" className="text-muted-foreground text-sm">No tienes permiso para ver Instagram.</p>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Orgánico</h1>
          <p className="text-muted-foreground mt-1 text-sm">Alcance e interacciones de Instagram, sin gasto. <a href="#/datos/fuentes" className="text-primary underline">Volver a Fuentes</a></p>
        </div>
        <ShareDialog label="Orgánico · Instagram" />
      </div>
      <SectionNav label="Vistas de Orgánico" items={[{ href: `#/organico?${query.replace(/^\?/, '')}`, label: 'Resumen', active: !audience }, { href: `#/organico/audiencia?${query.replace(/^\?/, '')}`, label: 'Audiencia', active: audience }]} />
      {audience ? <AudienceTab key={query} query={query} red="instagram" can={can} /> : <InstagramOverviewView key={query} query={query} />}
    </div>
  )
}
