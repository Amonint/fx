import MappingEditor from './MappingEditor'
import DemoBadge from './DemoBadge'
import ExportView from './ExportView'
import IntegrationsView from './IntegrationsView'
import SchedulesView from './SchedulesView'
import SyncView from './SyncView'
import { useUser } from './session'
import { SectionNav } from './ui/panel'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, dateRange, money, percent } from '@/lib/format.mjs'
import { blockedReason, NETWORK_NAMES, parseHash, periodQuery, type Campaign, type Overview, type Query, type Route } from '@/lib/model.mjs'
import { useApi } from '@/lib/useApi'

const SECTIONS = [['fuentes', 'Fuentes'], ['cruce', 'Cruce'], ['exportar', 'Exportar y Power BI'], ['envios', 'Envíos']]

// Campañas sin pareja: qué lado tiene el nombre, cuánto pesa y por qué no cruza.
// En móvil quedan campaña (con red y motivo debajo) y la cifra; el resto de columnas aparece desde sm.
type Column = { label: string; value: (c: Campaign) => string; wide?: boolean }
function Unmatched({ title, description, rows, columns, detail }: { title: string; description: string; rows: Campaign[]; columns: Column[]; detail: (c: Campaign) => string }) {
  return (
    <Card>
      <CardHeader className="pb-0"><CardTitle className="text-base">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
      <CardContent>
        {!rows.length ? <p className="text-muted-foreground text-sm">Ninguna en este periodo.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Campaña</TableHead>{columns.map((col) => <TableHead key={col.label} className={col.wide ? 'hidden sm:table-cell' : undefined}>{col.label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{rows.map((c) => (
              <TableRow key={c.name}>
                <TableCell className="font-medium whitespace-normal">{c.name}<span className="text-muted-foreground block text-xs font-normal sm:hidden">{detail(c)}</span></TableCell>
                {columns.map((col) => <TableCell key={col.label} className={col.wide ? 'hidden whitespace-normal sm:table-cell' : 'tabular-nums whitespace-nowrap'}>{col.value(c)}</TableCell>)}
              </TableRow>
            ))}</TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

const networkNames = (c: Campaign) => c.networks.map((n) => NETWORK_NAMES[n]).join(', ')

// Solo lectura: el CRM se cruza por IDs (ad_id, campaign_id, utm_id) y, como último recurso, por nombre (ingest.mjs).
function CrossView({ query }: { query: Query }) {
  const viewer = useUser()?.role === 'viewer'
  const { data, error } = useApi<Overview>(`/api/overview${periodQuery(query)}`)
  const solo = (match: Campaign['match']) => data?.campaigns.filter((c) => c.match === match) ?? []
  const pauta = solo('solo_pauta').sort((a, b) => (b.spend ?? 0) - (a.spend ?? 0))
  const crm = solo('solo_crm').sort((a, b) => (b.crmLeads ?? 0) - (a.crmLeads ?? 0))
  const cover = data?.coverage

  return (
    <section className="w-full space-y-6">
      <div className="space-y-2">
        <h1 className="text-foreground flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">Cruce pauta y CRM {data?.demo && <DemoBadge />}</h1>
        <p className="text-muted-foreground text-sm">Cada persona del CRM se cruza con la pauta por ID de anuncio, de campaña o utm_id; el nombre es el último recurso y se marca como débil. Estas campañas no tienen pareja; la lista es de solo lectura. Datos sintéticos.</p>
        {viewer && <p className="text-muted-foreground text-sm">Ves solo las campañas de las redes y cuentas que tienes asignadas.</p>}
      </div>
      {error && <p role="alert" className="text-destructive text-sm">No se pudo cargar el cruce: {error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Cargando…</p>}
      {data && cover && !error && (
        <>
          <p className="bg-subtle text-foreground rounded-lg px-3 py-2 text-sm">
            Cruzan <b>{money(cover.spendMatched)}</b> de {money(cover.spendTotal)} invertidos ({percent(cover.spendMatched, cover.spendTotal)}) y <b>{count(cover.leadsMatched)}</b> de {count(cover.leadsTotal)} leads del CRM ({percent(cover.leadsMatched, cover.leadsTotal)}). {dateRange(data.period)}. Cruce débil (solo por nombre): {count(cover.leadsWeak)} personas. Sin atribución: {count(cover.leadsUnattributed)} personas.
          </p>
          <Card>
            <CardHeader className="pb-0"><CardTitle className="text-base">Gasto que no se puede rastrear</CardTitle><CardDescription>Por red y motivo.</CardDescription></CardHeader>
            <CardContent>
              {!cover.untraceable.length ? <p className="text-muted-foreground text-sm">Todo el gasto del periodo se puede rastrear.</p> : (
                <ul className="divide-border divide-y text-sm">{cover.untraceable.map((u) => (
                  <li key={`${u.network}-${u.reason}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span><b>{u.network.split(',').map((n) => NETWORK_NAMES[n as keyof typeof NETWORK_NAMES]).join(', ')}</b> <span className="text-muted-foreground">· {u.reason}</span></span>
                    <span className="tabular-nums">{money(u.spend)}</span>
                  </li>
                ))}</ul>
              )}
            </CardContent>
          </Card>
          <Unmatched title={`Pauta sin CRM (${pauta.length})`} description={`${money(cover.spendTotal - cover.spendMatched)} invertidos en campañas sin ningún lead del CRM.`} rows={pauta}
            detail={(c) => `${networkNames(c)} · ${c.reason ?? ''}`}
            columns={[{ label: 'Red', value: networkNames, wide: true }, { label: 'Inversión', value: (c) => money(c.spend) }, { label: 'Motivo', value: (c) => c.reason ?? '', wide: true }]} />
          <Unmatched title={`CRM sin pauta (${crm.length})`} description="Campañas propias del CRM, sin inversión en redes." rows={crm}
            detail={(c) => `${count(c.enrolled)} matrículas · sin inversión en pauta`}
            columns={[{ label: 'Leads CRM', value: (c) => count(c.crmLeads) }, { label: 'Matrículas', value: (c) => count(c.enrolled), wide: true }, { label: 'Motivo', value: (c) => c.reason ?? '', wide: true }]} />
          {data.unattributed && <p className="text-muted-foreground text-sm">Aparte: {count(data.unattributed.crmLeads)} leads no tienen anuncio al que atribuirlos (offline, tráfico directo o sin identificadores). No son una campaña.</p>}
        </>
      )}
    </section>
  )
}

export default function DataView({ route }: { route: Route }) {
  const user = useUser()
  const { section = 'fuentes', sub, query } = route
  const integrations = section === 'exportar' && sub === 'integraciones'
  return (
    <>
      <SectionNav label="Secciones de Datos" items={SECTIONS.map(([key, label]) => ({ href: `#/datos/${key}`, label, active: section === key })).filter((i) => !blockedReason(user, parseHash(i.href)))} />
      {section === 'cruce' ? <><CrossView query={query} />{user?.role !== 'viewer' && <MappingEditor />}</>
        : section === 'envios' ? <SchedulesView key={sub ?? 'list'} isNew={sub === 'nuevo'} />
        : section === 'exportar' ? <>
          {!blockedReason(user, parseHash('#/datos/exportar/integraciones')) && <p className="mb-4 text-sm">
            <a className="text-primary font-medium underline" href={integrations ? '#/datos/exportar' : '#/datos/exportar/integraciones'}>{integrations ? 'Exportar datos' : 'Power BI e integraciones'}</a>
          </p>}
          {integrations ? <IntegrationsView /> : <ExportView query={query} />}
        </>
        : <SyncView />}
    </>
  )
}
