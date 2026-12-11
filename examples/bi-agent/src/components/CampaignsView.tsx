// Un solo explorador: la red es un filtro (?red=) y todo lee el periodo común de la URL.
import AudienceTab from './AudienceView'
import CreativityTab from './CreativityView'
import DashboardView from './DashboardView'
import ExportDialog from './ExportDialog'
import InstagramOverviewView from './InstagramOverviewView'
import ShareDialog from './ShareDialog'
import { inputClass, useUser } from './session'
import { SectionNav } from './ui/panel'
import { periodQuery, type Route } from '@/lib/model.mjs'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const AD_NETWORKS = ['meta', 'tiktok', 'linkedin', 'x'] as const
const TABS = [[undefined, 'Rendimiento'], ['creatividades', 'Creatividades'], ['audiencia', 'Audiencia'], ['organico', 'Orgánico']] as const

export default function CampaignsView({ route }: { route: Route }) {
  const user = useUser()
  const can = (network: string) => user?.role !== 'viewer' || user.scopes.some((s) => s.network === network)
  const red = AD_NETWORKS.find((n) => n === route.query.red)
  // Instagram es orgánico: no tiene campañas ni CPL, solo Orgánico y la audiencia de sus seguidores.
  const instagram = route.query.red === 'instagram'
  const section = instagram ? (route.section === 'audiencia' ? 'audiencia' : 'organico') : TABS.find(([key]) => key === route.section)?.[0]
  const query = periodQuery(route.query)
  const href = (tab?: string) => {
    const keep = new URLSearchParams(query)
    if (red && tab !== 'organico') keep.set('red', red)
    if (instagram && tab === 'audiencia') keep.set('red', 'instagram')
    return `#/campanas${tab ? `/${tab}` : ''}?${keep}`
  }
  const label = red ? networkNames[red] : 'Todas las redes'
  // La clave remonta la pestaña al cambiar de filtro: una respuesta vieja no pisa a la nueva.
  const key = `${query}|${red}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Campañas</h1>
          <p className="text-muted-foreground mt-1 text-sm">¿Qué anuncios rinden hasta la matrícula? · datos de demostración</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {section !== 'organico' && !instagram && (
            <label className="flex items-center gap-2 text-sm">Red
              <select className={cn(inputClass, 'h-8 w-auto')} value={red ?? ''} onChange={(e) => setQuery({ red: e.target.value || undefined })}>
                <option value="">Todas</option>
                {AD_NETWORKS.filter(can).map((n) => <option key={n} value={n}>{networkNames[n]}</option>)}
              </select>
            </label>
          )}
          <ShareDialog label={`Campañas · ${section === 'organico' || instagram ? 'Instagram' : label}`} />
          {red === 'meta' ? <ExportDialog /> : <a href="#/datos/exportar" className="border-border hover:bg-muted rounded-md border px-3 py-1.5 text-sm font-medium">Exportar</a>}
        </div>
      </div>
      <SectionNav label="Vistas de Campañas" items={TABS.filter(([tab]) => tab !== 'organico' || can('instagram')).map(([tab, text]) => ({ href: href(tab), label: text, active: section === tab }))} />
      {section === 'organico' ? <InstagramOverviewView key={query} query={query} />
        : section === 'creatividades' ? <CreativityTab key={key} query={query} red={red} />
        : section === 'audiencia' ? <AudienceTab key={`${key}|${instagram}`} query={query} red={instagram ? 'instagram' : red} instagram={can('instagram')} />
        : <DashboardView key={key} query={query} red={red} match={route.query.cruce} />}
    </div>
  )
}
