import CrmView from './CrmView'
import ExportView from './ExportView'
import IntegrationsView from './IntegrationsView'
import SchedulesView from './SchedulesView'
import SyncView from './SyncView'
import { useUser } from './session'
import { SectionNav } from './ui/panel'
import { blockedReason, parseHash, type Route } from '@/lib/model.mjs'

const SECTIONS = [['fuentes', 'Fuentes'], ['cruce', 'Cruce'], ['exportar', 'Exportar y Power BI'], ['envios', 'Envíos']]

export default function DataView({ route }: { route: Route }) {
  const user = useUser()
  const { section = 'fuentes', sub } = route
  const integrations = section === 'exportar' && sub === 'integraciones'
  return (
    <>
      <SectionNav label="Secciones de Datos" items={SECTIONS.map(([key, label]) => ({ href: `#/datos/${key}`, label, active: section === key })).filter((i) => !blockedReason(user, parseHash(i.href)))} />
      {section === 'cruce' ? <CrmView />
        : section === 'envios' ? <SchedulesView key={sub ?? 'list'} isNew={sub === 'nuevo'} />
        : section === 'exportar' ? <>
          {!blockedReason(user, parseHash('#/datos/exportar/integraciones')) && <p className="mb-4 text-sm">
            <a className="text-primary font-medium underline" href={integrations ? '#/datos/exportar' : '#/datos/exportar/integraciones'}>{integrations ? 'Exportar datos' : 'Power BI e integraciones'}</a>
          </p>}
          {integrations ? <IntegrationsView /> : <ExportView />}
        </>
        : <SyncView />}
    </>
  )
}
