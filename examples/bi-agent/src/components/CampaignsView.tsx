// Un solo explorador: la red es un filtro (?red=) y todo lee el periodo común de la URL.
import CrmCampaignsView from './CrmCampaignsView'
import EmbudoView from './EmbudoView'
import PautaView from './PautaView'
import ExportDialog from './ExportDialog'
import AudienceTab from './AudienceView'
import InstagramOverviewView from './InstagramOverviewView'
import ShareDialog from './ShareDialog'
import { inputClass, useUser } from './session'
import { SectionNav } from './ui/panel'
import { periodQuery, type Route } from '@/lib/model.mjs'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const AD_NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x'] as const
const TABS = [['pauta', 'Pauta en redes'], ['embudo', 'Embudo y cohortes'], ['crm', 'Campañas CRM'], ['organico', 'Orgánico']] as const

export default function CampaignsView({ route }: { route: Route }) {
  const user = useUser()
  const can = (network: string) => user?.role !== 'viewer' || user.scopes.some((s) => s.network === network)
  const red = AD_NETWORKS.find((n) => n === route.query.red)
  // Instagram es orgánico: no tiene campañas ni CPL, solo Orgánico y la audiencia de sus seguidores.
  const instagram = route.query.red === 'instagram'
  const section = instagram ? (route.section === 'audiencia' ? 'audiencia' : 'organico') : ['organico', 'embudo', 'crm'].includes(route.section ?? '') ? route.section! : 'pauta'
  const query = periodQuery(route.query)
  const href = (tab?: string) => {
    const keep = new URLSearchParams(query)
    if (red && tab !== 'organico') keep.set('red', red)
    if (instagram) keep.set('red', tab === 'audiencia' ? 'instagram' : 'todas')
    return `#/campanas/${tab ?? 'pauta'}?${keep}`
  }
  const label = red ? networkNames[red] : 'Todas las redes'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Campañas</h1>
          <p className="text-muted-foreground mt-1 text-sm">¿Qué cuenta, campaña, conjunto y anuncio trae personas que avanzan? · datos de demostración</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareDialog label={`Campañas · ${section === 'organico' || instagram ? 'Instagram' : label}`} />
          {red === 'meta' ? <ExportDialog /> : <a href="#/datos/exportar" className="border-border hover:bg-muted rounded-md border px-3 py-1.5 text-sm font-medium">Exportar</a>}
        </div>
      </div>
      <SectionNav label="Vistas de Campañas" items={TABS.filter(([tab]) => (tab !== 'organico' || can('instagram')) && (tab !== 'crm' || user?.role !== 'viewer')).map(([tab, text]) => ({ href: href(tab), label: text, active: section === tab }))} />
      {section === 'embudo' ? <EmbudoView />
        : section === 'crm' ? <CrmCampaignsView route={route} />
        : section === 'organico' ? <InstagramOverviewView key={query} query={query} />
        : section === 'audiencia' ? <AudienceTab key={query} query={query} red="instagram" can={can} />
        : <PautaView route={route} can={can} />}
    </div>
  )
}
